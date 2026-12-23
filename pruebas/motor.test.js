// Ejecutar con: node --test pruebas/motor.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
for (const f of ['lib/zip.min.js', 'js/perfiles.js', 'js/motor.js']) {
  if (f.startsWith('lib')) globalThis.zip = require(path.join(root, f));
  else vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
}
const { analyze, identify, convert, resolve, layout, record, makeZip, sheetName, temporal } = Motor;
const ej = (n) => new File([fs.readFileSync(path.join(__dirname, 'ejemplos', n))], n);
const f = (data, name = 'x.csv') => new File([data], name);
const rows = (id, info) => {
  const cols = resolve(PERFILES[id].cols, info.headers);
  return info.sample.map((s) => { const r = record(s, cols, PERFILES[id]); return r.kind === 'section' ? r : Object.assign(r, Object.fromEntries(cols.map((c, i) => [c.key, r.cells[i]]))); });
};
const con = (type, items, cols = PERFILES[type].cols) => convert(items.map((it) => ({ ...it, type, cols, color: PERFILES[type].color })));
async function sheets(blob) {
  const r = new zip.ZipReader(new zip.BlobReader(blob), { useWebWorkers: false });
  const out = {};
  for (const e of await r.getEntries()) out[e.filename] = await e.getData(new zip.TextWriter());
  return out;
}

test('logs forti clave=valor (comas, comillas) y con cabecera', async () => {
  const a = await analyze(ej('forti-logs-1.csv'), 'forti-logs');
  assert.equal(a.fmt.kind, 'kv'); assert.equal(a.rows, 4);
  const [r, , r3] = rows('forti-logs', a);
  assert.equal(r.src.v, '10.0.0.5'); assert.equal(r.proto.n, 6); assert.equal(r.action.s, 'good');
  assert.equal(r3.msg.v, 'Bloqueado, por "geo"');
  const b = await analyze(ej('forti-logs-2.csv'), 'forti-logs');
  assert.equal(b.fmt.kind, 'csv'); assert.equal(b.fmt.delim, ';'); assert.equal(b.rows, 2);
  assert.equal(rows('forti-logs', b)[1].action.s, 'bad');
});
test('log crudo separado por espacios y con prefijo syslog', async () => {
  const a = await analyze(f('<189>date=2024-05-01 time=10:00:00 devname="FW 1" srcip=1.1.1.1 dstip=2.2.2.2 msg="hola que tal"\n'), 'forti-logs');
  const [r] = rows('forti-logs', a);
  assert.equal(r.date.s, 'date'); assert.equal(r.dev.v, 'FW 1'); assert.equal(r.msg.v, 'hola que tal');
});
test('una clave que aparece muy tarde no se pierde', async () => {
  const l = 'date=2024-05-01,time=10:00:00,srcip=1.1.1.1,dstip=2.2.2.2';
  const a = await analyze(f(Array(5000).fill(l).join('\n') + '\n' + l + ',user="ana"'), 'forti-logs');
  assert.ok(a.headers.includes('user')); assert.equal(a.rows, 5001);
});
test('reglas: secciones, listas, deshabilitadas y nº 1.10 intacto', async () => {
  const a = await analyze(ej('cp-reglas.csv'), 'cp-reglas');
  const rs = rows('cp-reglas', a);
  assert.equal(rs[0].kind, 'section'); assert.equal(rs[0].cells[0].v, 'Acceso a servidores');
  assert.equal(rs[1].src.v, 'LAN_Oficina;LAN_VPN');
  assert.equal(rs[2].num.v, '1.10'); assert.equal(rs[2].num.n, undefined);
  const b = await analyze(ej('forti-reglas.csv'), 'forti-reglas');
  const fr = rows('forti-reglas', b);
  assert.equal(b.fmt.headerRow, 2); assert.equal(fr[0].service.v, 'HTTP\nHTTPS'); assert.equal(fr[1].kind, 'off');
});
test('codificaciones: Windows-1252 y UTF-16, y texto multilínea', async () => {
  const t = 'Name,Source,Destination,Action,Comments\nRegla ñ,a,b,Accept,"línea 1\nlínea 2"\n';
  for (const buf of [Buffer.from(t, 'latin1'), Buffer.concat([Buffer.from([255, 254]), Buffer.from(t, 'utf16le')]), Buffer.from('\ufeff' + t)]) {
    const [r] = rows('cp-reglas', await analyze(f(buf), 'cp-reglas'));
    assert.equal(r.name.v, 'Regla ñ'); assert.equal(r.com.v, 'línea 1\nlínea 2');
  }
});
test('avisa si el fichero parece de otro apartado y rechaza lo que no es CSV', async () => {
  assert.equal((await analyze(ej('cp-logs.csv'), 'forti-reglas')).suggest, 'cp-logs');
  assert.equal((await analyze(ej('cp-logs.csv'), 'cp-logs')).suggest, null);
  await assert.rejects(analyze(f('PK\u0003\u0004xx'), 'cp-logs'), /Excel/);
  await assert.rejects(analyze(f(''), 'cp-logs'), /vacío/);
});
test('fechas imposibles se dejan como texto', () => {
  assert.equal(temporal('2024-02-31'), null); assert.equal(temporal('25:00:00'), null); assert.equal(temporal(''), null);
  assert.equal(temporal('2024-05-01T10:12:33Z').s, 'dtz'); assert.equal(temporal('2024-05-01').n, 45413);
  assert.equal(temporal('31/02/2026'), null); assert.equal(temporal('12/22/2026 14:22'), null); assert.equal(temporal('Foo 22, 2026'), null); assert.equal(temporal('13:00 PM'), null);
  const t = temporal('2026-12-22 13:02:21').n;
  for (const v of ['Dec 22, 2026 1:02:21 PM', '22/12/2026 13:02:21', '22 Dec 26, 1:02:21 PM']) assert.equal(temporal(v).n, t, v);
  assert.equal(temporal('22/12/2026 14:22').s, 'dtm'); assert.equal(temporal('Dec 22, 2026 12:00:00 AM').n, temporal('2026-12-22').n);
});
test('un Excel con una hoja por CSV, nombres válidos y sin columnas sobrantes', async () => {
  const items = [];
  for (const n of ['forti-logs-1.csv', 'forti-logs-2.csv']) items.push({ file: ej(n), info: await analyze(ej(n), 'forti-logs'), name: 'Mismo nombre [larguísimo] para las dos hojas' });
  const { blob, sheets: s } = await con('forti-logs', items);
  assert.equal(s.length, 2); assert.notEqual(s[0].name, s[1].name); assert.ok(s.every((x) => x.name.length <= 31));
  const x = await sheets(blob);
  assert.ok(!/logid|vdom/i.test(x['xl/worksheets/sheet1.xml'])); assert.match(x['xl/worksheets/sheet1.xml'], /<v>45413<\/v>/);
});
test('las fórmulas del CSV quedan como texto', async () => {
  const file = f('Name,Source,Destination,Action,Comments\nr,a,b,Accept,=1+1\n');
  const { blob } = await con('cp-reglas', [{ file, info: await analyze(file, 'cp-reglas'), name: 'a' }]);
  assert.match((await sheets(blob))['xl/worksheets/sheet1.xml'], /inlineStr"><is><t xml:space="preserve">=1\+1/);
});
test('más filas que el límite de Excel pasan a otra hoja', { timeout: 120000 }, async () => {
  const file = f('Name,Source,Destination,Action\n' + 'r,a,b,Accept\n'.repeat(1048580));
  const { sheets: s } = await con('cp-reglas', [{ file, info: await analyze(file, 'cp-reglas'), name: 'a' }]);
  assert.deepEqual(s.map((x) => x.rows), [1048575, 5]);
});
test('ZIP con contraseña: sin ella no se abre', async () => {
  for (const o of [{ password: 'S3creta!', encryptionStrength: 3 }, { password: 'S3creta!', zipCrypto: true }]) {
    const b = await makeZip([['a.png', new Blob(['datos'])]], o, 'application/zip');
    const get = async (password) => { const [e] = await new zip.ZipReader(new zip.BlobReader(b), { useWebWorkers: false }).getEntries(); assert.ok(e.encrypted); return e.getData(new zip.TextWriter(), { password }); };
    assert.equal(await get('S3creta!'), 'datos'); await assert.rejects(get('mala'));
  }
});

// Formato pedido por el usuario; datos anonimizados
async function salida(id, file) {
  const info = await analyze(file, id), cols = layout(PERFILES[id].cols.filter((c) => !c.off), info.headers);
  assert.equal(info.suggest, null);
  return { titles: cols.map((c) => c.title), rows: info.sample.map((s) => record(s, cols, PERFILES[id])), info, cols };
}
const vals = (r) => r.cells.map((c) => c.v);
const csv = (rs, d) => f(rs.map((r) => r.map((c) => (/["\n]/.test(c) || c.includes(d) ? `"${c.replace(/"/g, '""')}"` : c)).join(d)).join('\r\n'));

test('reglas forti: formato pedido, con cabecera Column1… y secciones', async () => {
  const H = 'Policy|ID|From|To|Source|Destination|Schedule|Service|Action|IP Pool|NAT|Type|Security Profiles|Log|Bytes'.split('|');
  const R = ['CHG1 CHG2 (325)', '325', 'zone1', 'zone1', 'h_a', 'h_b\nh_c', 'always', 'tcp_1\ntcp_2', 'ACCEPT', '', 'Disabled', 'Standard', 'cert\nperfil', 'All', '2.35 MB'];
  for (const d of [',', ';', '\t']) for (const corta of [true, false]) {
    const sec = corta ? ['Bloque A & B'] : ['Bloque A & B', ...Array(14).fill('')];
    const { titles, rows: rs } = await salida('forti-reglas', csv([H.map((_, i) => `Column${i + 1}`), H, Array(15).fill(''), sec, R], d));
    assert.deepEqual(titles, ['Policy', 'From', 'To', 'Source', 'Destination', 'Schedule', 'Service', 'Action', 'Security Profiles', 'Bytes']);
    assert.equal(rs.length, 2); assert.equal(rs[0].kind, 'section'); assert.equal(rs[0].cells[0].v, 'Bloque A & B');
    assert.deepEqual(vals(rs[1]), ['CHG1 CHG2 (325)', 'zone1', 'zone1', 'h_a', 'h_b\nh_c', 'always', 'tcp_1\ntcp_2', 'ACCEPT', 'cert\nperfil', '2.35 MB']);
  }
});
test('reglas check point: mismas columnas y listas con punto y coma', async () => {
  const H = ['No.', 'Type', 'Name', 'Source', 'Destination', 'VPN', 'Services & Applications', 'Action', 'Track', 'Install On', 'Uid'];
  const R = ['30', 'Rule', 'CHG1', 'h_a;h_b', 'INTERNET', 'Any', 'http;https', 'Accept', 'Log', 'GW', 'aaaa-1'];
  const { titles, rows: rs } = await salida('cp-reglas', csv([H, R], ','));
  assert.deepEqual(titles, H); assert.deepEqual(vals(rs[0]), R); assert.equal(rs[0].cells[0].n, 30);
});
test('logs check point: formato pedido, con zonas y columnas ausentes vacías', async () => {
  const H = 'Time,NAT Additional Rule Number,Destination,nat_rule_uid,Rule,Interface Direction,Policy Rule UID,Type,Interface,NAT Rule Number,Policy Date,Service ID,Action,ID,Interface Name,Layer Name,Destination Country,member_id,Source Port,Product Family,Blade,Sequence Number,Source Zone,Source,Policy Name,id_generated_by_indexer,Destination Zone,Database Tag,Log Server Origin,Service,Source Country,Origin,Marker,Destination Port,Protocol,logid,first,Policy Management,Destination Domain Name,tcp_flags,tcp_packet_out_of_state\ufeff'.split(',');
  const R = '22/12/2026 14:22,0,h_d (192.0.2.60),nat-1,984,inbound,uid-1,Connection,bond2.1,9,20/12/2026 12:20,tcp_135,Accept,id-1,bond2.1,Capa,Internal,1_1,34759,Access,Firewall,198,External,h_s (192.0.2.35),PKG,FALSE,Internal,{x},GW (192.0.2.6),tcp_135,Internal,GW,@A@,135,TCP (6) (6),0,TRUE,GW,,,'.split(',');
  const { titles, rows: rs, info } = await salida('cp-logs', csv([H, R], ','));
  assert.deepEqual(titles, ['Time', 'ID', 'Source', 'Source Zone', 'Destination', 'Destination Zone', 'Destination Port', 'Service ID', 'Action', 'Source Port', 'Blade', 'Sequence Number', 'Access Rule Name', 'Rule', 'Policy Name', 'Protocol', 'icmp_type', 'nat_rule_uid', 'icmp', 'NAT Rule Number', 'icmp_code', 'tcp_flags', 'tcp_packet_out_of_state', 'Index Time']);
  assert.deepEqual(vals(rs[0]), ['22/12/2026 14:22', 'id-1', 'h_s (192.0.2.35)', 'External', 'h_d (192.0.2.60)', 'Internal', '135', 'tcp_135', 'Accept', '34759', 'Firewall', '198', '', '984', 'PKG', 'TCP (6) (6)', '', 'nat-1', '', '9', '', '', '', '']);
  assert.equal(rs[0].cells[0].s, 'dtm');
  const file = csv([H, R], ',');
  const x = await sheets((await con('cp-logs', [{ file, info, name: 'a' }], PERFILES['cp-logs'].cols.filter((c) => !c.off))).blob);
  assert.match(x['xl/worksheets/sheet1.xml'], /Index Time/); assert.match(x['xl/styles.xml'], /\[\$-409\]mmm d, yyyy h:mm:ss AM\/PM/);
});
test('logs forti: fecha y hora en una sola columna se separan', async () => {
  const { rows: rs } = await salida('forti-logs', ej('forti-logs-2.csv'));
  assert.equal(rs[0].cells[0].n, 45414); assert.equal(rs[0].cells[1].n, +(28801 / 86400).toFixed(9));
});

test('exportación real de FortiAnalyzer: Column1…, celdas vacías y cualquier separador', async () => {
  // Misma estructura que un log real, con datos anonimizados
  const L = 'itime=1797946452|date="2026-12-22"|time="14:34:12"|devid="FG0000"|vd="root"|type="traffic"|action="accept"|app="udp_53"|apps="[]"||||devname="FW-1"|dstcity="Reserved"|dstintf="VLAN_1"|sessionid=1933365959|srcintf="VLAN_2"|dstip="192.0.2.10"||dstport=53||||duration=180|ebtime="[]"|eventtime=1797946451488881890||policyid=20|policyname="REGLA_1 CHG0001"|policytype="policy"|proto=17|rcvdbyte=406||rcvdpkt=1||sentbyte=78||sentpkt=2||service="udp_53"|srcip="198.51.100.61"|srcport=27552|threats="[]"|tz="+0100"'.split('|');
  const head = L.map((_, i) => 'Column' + (i + 1));
  const q = (c) => (c.includes('"') ? `"${c.replace(/"/g, '""')}"` : c);
  const sparse = L.map((c) => (/^(date|time|srcip|dstip|action)=/.test(c) ? c : '')); // fila con muchos huecos
  const variants = { tab: [head, L].map((r) => r.join('\t')), espacios: [head, L].map((r) => r.join('    ')) };
  for (const d of [',', ';']) {
    variants['crudo' + d] = [L.join(d)];
    variants['excel' + d] = [head.join(d), L.map(q).join(d)];
    variants['huecos' + d] = [head.join(d), sparse.map(q).join(d), L.map(q).join(d)];
  }
  for (const [name, lines] of Object.entries(variants)) {
    const info = await analyze(f(lines.join('\r\n') + '\r\n'), 'forti-logs');
    const cols = layout(PERFILES['forti-logs'].cols.filter((c) => !c.off), info.headers);
    assert.deepEqual(cols.map((c) => c.title), ['Date', 'Time', 'Action', 'dstintf', 'src IP', 'DstIP', 'dstport', 'App', 'PolicyID', 'Policy Name', 'proto', 'rcvdbyte', 'rcvdpkt', 'sentbyte', 'Service', 'sessionid', 'srcintf', 'srcport']);
    assert.equal(info.fmt.kind, 'kv', name); assert.equal(info.rows, name.startsWith('huecos') ? 2 : 1, name); assert.equal(info.suggest, null, name);
    assert.deepEqual(record(info.sample.at(-1), cols, PERFILES['forti-logs']).cells.map((c) => c.v),
      ['2026-12-22', '14:34:12', 'accept', 'VLAN_1', '198.51.100.61', '192.0.2.10', '53', 'udp_53', '20', 'REGLA_1 CHG0001', '17', '406', '1', '78', 'udp_53', '1933365959', 'VLAN_2', '27552'], name);
  }
});

test('tipos mezclados: reconoce cada CSV y hace un Excel con una hoja y un formato por fichero', async () => {
  const want = { 'forti-logs-1.csv': 'forti-logs', 'forti-reglas.csv': 'forti-reglas', 'cp-logs.csv': 'cp-logs', 'cp-reglas.csv': 'cp-reglas', 'forti-logs-2.csv': 'forti-logs' };
  const items = [];
  for (const [n, type] of Object.entries(want)) {
    assert.deepEqual(await identify(ej(n)), { type, sure: true }, n);
    items.push({ file: ej(n), info: await analyze(ej(n), type), name: n, type, cols: PERFILES[type].cols.filter((c) => !c.off), color: PERFILES[type].color });
  }
  assert.equal((await identify(f('a,b\n1,2\n'))).sure, false);
  const { blob, sheets: s } = await convert(items);
  assert.deepEqual(s.map((x) => x.name), Object.keys(want));
  const x = await sheets(blob), st = x['xl/styles.xml'];
  for (const k of ['font', 'fill', 'xf']) { // los contadores y las referencias cuadran
    const [, n, body] = new RegExp(`<${k === 'xf' ? 'cellXfs' : k + 's'} count="(\\d+)">(.*?)</${k === 'xf' ? 'cellXfs' : k + 's'}>`).exec(st);
    assert.equal(body.match(new RegExp(`<${k}[ >]`, 'g')).length, +n, k);
  }
  const header = (i) => /<c r="A1" s="(\d+)"/.exec(x[`xl/worksheets/sheet${i}.xml`])[1];
  assert.equal(new Set([1, 2, 3, 4].map(header)).size, 4); assert.equal(header(1), header(5));
});
