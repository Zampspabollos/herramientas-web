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
const { analyze, convert, resolve, record, makeZip, sheetName, temporal } = Motor;
const ej = (n) => new File([fs.readFileSync(path.join(__dirname, 'ejemplos', n))], n);
const f = (data, name = 'x.csv') => new File([data], name);
const rows = (id, info) => {
  const cols = resolve(PERFILES[id].cols, info.headers);
  return info.sample.map((s) => { const r = record(s, cols, PERFILES[id]); return r.kind === 'section' ? r : Object.assign(r, Object.fromEntries(cols.map((c, i) => [c.key, r.cells[i]]))); });
};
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
  assert.equal(r.src.v, '10.0.0.5'); assert.equal(r.proto.v, 'TCP'); assert.equal(r.action.s, 'good');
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
  assert.equal(rs[1].src.v, 'LAN_Oficina\nLAN_VPN');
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
});
test('un Excel con una hoja por CSV, nombres válidos y sin columnas sobrantes', async () => {
  const items = [];
  for (const n of ['forti-logs-1.csv', 'forti-logs-2.csv']) items.push({ file: ej(n), info: await analyze(ej(n), 'forti-logs'), name: 'Mismo nombre [larguísimo] para las dos hojas' });
  const { blob, sheets: s } = await convert('forti-logs', items, { cols: PERFILES['forti-logs'].cols, color: '#1f3a4d' });
  assert.equal(s.length, 2); assert.notEqual(s[0].name, s[1].name); assert.ok(s.every((x) => x.name.length <= 31));
  const x = await sheets(blob);
  assert.ok(!/logid|vdom/i.test(x['xl/worksheets/sheet1.xml'])); assert.match(x['xl/worksheets/sheet1.xml'], /<v>45413<\/v>/);
});
test('las fórmulas del CSV quedan como texto', async () => {
  const file = f('Name,Source,Destination,Action,Comments\nr,a,b,Accept,=1+1\n');
  const { blob } = await convert('cp-reglas', [{ file, info: await analyze(file, 'cp-reglas'), name: 'a' }], { cols: PERFILES['cp-reglas'].cols, color: '#5a2346' });
  assert.match((await sheets(blob))['xl/worksheets/sheet1.xml'], /inlineStr"><is><t xml:space="preserve">=1\+1/);
});
test('más filas que el límite de Excel pasan a otra hoja', { timeout: 120000 }, async () => {
  const file = f('Name,Source,Destination,Action\n' + 'r,a,b,Accept\n'.repeat(1048580));
  const { sheets: s } = await convert('cp-reglas', [{ file, info: await analyze(file, 'cp-reglas'), name: 'a' }], { cols: PERFILES['cp-reglas'].cols, color: '#5a2346' });
  assert.deepEqual(s.map((x) => x.rows), [1048575, 5]);
});
test('ZIP con contraseña: sin ella no se abre', async () => {
  for (const o of [{ password: 'S3creta!', encryptionStrength: 3 }, { password: 'S3creta!', zipCrypto: true }]) {
    const b = await makeZip([['a.png', new Blob(['datos'])]], o, 'application/zip');
    const get = async (password) => { const [e] = await new zip.ZipReader(new zip.BlobReader(b), { useWebWorkers: false }).getEntries(); assert.ok(e.encrypted); return e.getData(new zip.TextWriter(), { password }); };
    assert.equal(await get('S3creta!'), 'datos'); await assert.rejects(get('mala'));
  }
});

test('formato pedido para los logs: columnas, orden y valores', async () => {
  const run = async (id, file) => {
    const info = await analyze(file, id), cols = resolve(PERFILES[id].cols.filter((c) => !c.off), info.headers);
    return { titles: cols.map((c) => c.title), rows: info.sample.map((s) => record(s, cols, PERFILES[id]).cells) };
  };
  const want = (n) => ['Fecha', 'Hora', 'Acción', 'IP destino', 'Puerto destino', n, 'Paquetes recibidos', 'Paquetes enviados', 'IP origen', 'Puerto origen'];
  const a = await run('forti-logs', ej('forti-logs-1.csv'));
  assert.deepEqual(a.titles, want('Nombre de la política'));
  assert.deepEqual(a.rows[0].map((c) => c.v), ['2024-05-01', '10:12:33', 'accept', '8.8.8.8', '443', 'Salida Internet', '1840', '120', '10.0.0.5', '51515']);
  const b = await run('forti-logs', ej('forti-logs-2.csv')); // fecha y hora en una sola columna
  assert.equal(b.rows[0][0].n, 45414); assert.equal(b.rows[0][1].n, +(28801 / 86400).toFixed(9));
  const c = await run('cp-logs', ej('cp-logs.csv'));
  assert.deepEqual(c.titles, want('Nombre de la regla'));
  assert.equal(c.rows[0][0].n, 45413); assert.equal(c.rows[0][1].s, 'timez');
  assert.equal(c.rows[0][6].n, 1840); assert.equal(c.rows[0][7].n, 120);
  const d = await run('cp-logs', f('Time,Action,Source,Destination,Service\n"1 May 24, 10:12:33 PM",Drop,a,b,https (TCP/443)\n2024-05-01T23:30:00+02:00,Accept,a,b,echo-request\n'));
  assert.deepEqual(d.rows[0].map((x) => x.v), ['1 May 24', '10:12:33 PM', 'Drop', 'b', '443', 'a']);
  assert.equal(d.rows[1][0].n, 45413); assert.equal(d.rows[1][1].s, 'time'); assert.equal(d.rows[1][4].v, '');
  const e = await run('cp-logs', f('Date,Time,Action,Source,Destination\n2024-05-01,10:00:00,Drop,a,b\n'));
  assert.equal(e.rows[0][0].n, 45413); assert.equal(e.rows[0][1].v, '10:00:00');
});

test('exportación real de FortiAnalyzer: Column1…, celdas vacías y cualquier separador', async () => {
  // Misma estructura que un log real, con datos anonimizados
  const L = 'itime=1797946452|date="2026-12-22"|time="14:34:12"|devid="FG0000"|vd="root"|type="traffic"|action="accept"|app="udp_53"|apps="[]"||||devname="FW-1"|dstcity="Reserved"|dstintf="VLAN_1"|dstip="192.0.2.10"||dstport=53||||duration=180|ebtime="[]"|eventtime=1797946451488881890||policyid=20|policyname="REGLA_1 CHG0001"|policytype="policy"|proto=17|rcvdbyte=406||rcvdpkt=1||sentbyte=78||sentpkt=2||service="udp_53"|srcip="198.51.100.61"|srcport=27552|threats="[]"|tz="+0100"'.split('|');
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
    const cols = resolve(PERFILES['forti-logs'].cols.filter((c) => !c.off), info.headers);
    assert.equal(info.fmt.kind, 'kv', name); assert.equal(info.rows, name.startsWith('huecos') ? 2 : 1, name); assert.equal(info.suggest, null, name);
    assert.deepEqual(record(info.sample.at(-1), cols, PERFILES['forti-logs']).cells.map((c) => c.v),
      ['2026-12-22', '14:34:12', 'accept', '192.0.2.10', '53', 'REGLA_1 CHG0001', '1', '2', '198.51.100.61', '27552'], name);
  }
});
