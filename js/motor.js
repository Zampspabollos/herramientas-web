/* Motor de conversión CSV → XLSX. Lee por bloques, así que aguanta ficheros grandes. Sin red, sin IA. */
(() => {
  const MAX_ROWS = 1048575; // filas de datos por hoja (el límite de Excel menos la cabecera)
  const MAX_CELL = 32767;

  const norm = (s) => {
    const raw = String(s).trim().toLowerCase();
    return raw.normalize('NFD').replace(/[^\p{L}\p{N}#]/gu, '') || raw;
  };

  /* ---------- Lectura ---------- */

  class CsvParser {
    constructor(delim, onRow) { this.d = delim.charCodeAt(0); this.onRow = onRow; this.f = ''; this.row = []; this.st = 0; this.wasQ = false; this.cr = false; }
    field() { this.row.push(this.f); this.f = ''; this.wasQ = false; }
    endRow() { this.field(); const r = this.row; this.row = []; this.onRow(r); }
    feed(t) {
      const n = t.length, d = this.d;
      let i = 0;
      while (i < n) {
        if (this.st === 1) { // dentro de comillas
          const j = t.indexOf('"', i);
          if (j < 0) { this.f += t.slice(i); return; }
          this.f += t.slice(i, j); i = j + 1; this.st = 2;
        } else if (this.st === 2) { // justo tras una comilla: ¿escapada o de cierre?
          if (t.charCodeAt(i) === 34) { this.f += '"'; this.st = 1; i++; } else this.st = 0;
        } else {
          const c = t.charCodeAt(i);
          if (c === 10 && this.cr) { this.cr = false; i++; continue; }
          this.cr = false;
          if (c === 34 && !this.wasQ && this.f === '') { this.st = 1; this.wasQ = true; i++; }
          else if (c === d) { this.field(); i++; }
          else if (c === 10 || c === 13) { this.cr = c === 13; this.endRow(); i++; }
          else {
            let j = i + 1;
            while (j < n) { const k = t.charCodeAt(j); if (k === d || k === 10 || k === 13) break; j++; }
            this.f += t.slice(i, j); i = j;
          }
        }
      }
    }
    end() { if (this.f !== '' || this.row.length || this.wasQ) this.endRow(); }
  }

  // Trocea una línea clave=valor respetando comillas ("k=v","k=v" · k="v",k=v · k=v k="v")
  function splitKv(line, delim) {
    const out = [];
    let q = false, start = 0;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '\\' && q && line[i + 1] === '"' && i + 2 < line.length && line[i + 2] !== delim) i++;
      else if (c === '"') q = !q;
      else if (c === delim && !q) { out.push(line.slice(start, i)); start = i + 1; }
    }
    out.push(line.slice(start));
    return out;
  }
  const KV = /^"?(?:<\d+>)?([A-Za-z_][\w.\-]*)=/;
  function kvObject(line, delim) {
    const o = Object.create(null);
    for (let cell of splitKv(line, delim)) {
      cell = cell.trim();
      if (cell.length > 1 && cell[0] === '"' && cell.endsWith('"')) cell = cell.slice(1, -1).replace(/""/g, '"');
      cell = cell.replace(/^<\d+>/, '');
      const eq = cell.indexOf('=');
      if (eq < 1) continue;
      let v = cell.slice(eq + 1);
      if (v.length > 1 && v[0] === '"' && v.endsWith('"')) v = v.slice(1, -1).replace(/\\"/g, '"');
      o[cell.slice(0, eq).trim()] = v;
    }
    return o;
  }
  class KvParser {
    constructor(delim, onRow) { this.d = delim; this.onRow = onRow; this.rest = ''; }
    feed(t) {
      const lines = (this.rest + t).split(/\r?\n/);
      this.rest = lines.pop();
      for (const l of lines) if (l.trim()) this.onRow(kvObject(l, this.d));
    }
    end() { if (this.rest.trim()) this.onRow(kvObject(this.rest, this.d)); this.rest = ''; }
  }

  async function readText(blob, enc, onText, onProgress, fatal = enc === 'utf-8') {
    const dec = new TextDecoder(enc, { fatal });
    const reader = blob.stream().getReader();
    let seen = 0, last = Date.now();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        seen += value.length;
        onText(dec.decode(value, { stream: true }));
        if (Date.now() - last > 60) { // deja respirar a la interfaz
          onProgress?.(seen / blob.size);
          await new Promise((r) => setTimeout(r));
          last = Date.now();
        }
      }
      onText(dec.decode());
    } finally { reader.cancel().catch(() => {}); }
  }
  async function streamRows(file, fmt, onRow, onProgress) {
    const p = fmt.kind === 'kv' ? new KvParser(fmt.delim, onRow) : new CsvParser(fmt.delim, onRow);
    await readText(file, fmt.enc, (t) => p.feed(t), onProgress);
    p.end();
  }

  /* ---------- Detección de formato ---------- */

  const aliasSet = (perfil) => perfil.cols.map((c) => c.from.map(norm));
  function score(headers, perfil) {
    const hs = new Set(headers.map(norm));
    return aliasSet(perfil).filter((a) => a.some((x) => hs.has(x))).length;
  }
  const isBlank = (row) => row.every((c) => !c.trim());

  async function detect(file, perfil, enc) {
    let text = '';
    await readText(file.slice(0, 262144), enc, (t) => { text += t; }, null, false);
    if (file.size > 262144) text = text.slice(0, text.lastIndexOf('\n') + 1 || undefined);
    // Clave=valor: se miran varias líneas porque Excel puede haber añadido encima una cabecera «Column1, Column2…»
    const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
    let kv = null;
    for (const line of lines) for (const d of [',', ';', '\t', ' ']) {
      const cells = splitKv(line, d).filter((c) => c.trim() && c.trim() !== '""'), hits = cells.filter((c) => KV.test(c.trim())).length;
      if (hits >= 4 && hits >= cells.length * 0.5 && (!kv || hits > kv.hits)) kv = { kind: 'kv', delim: d, hits };
    }
    if (kv) return { enc, kind: 'kv', delim: kv.delim };
    // Prueba cada separador y se queda con la fila que más se parezca a una cabecera conocida
    let best = null;
    for (const delim of [',', ';', '\t', '|']) {
      const rows = [];
      const p = new CsvParser(delim, (r) => rows.push(r));
      p.feed(text); p.end();
      rows.slice(0, 30).forEach((r, i) => {
        if (isBlank(r)) return;
        const s = score(r, perfil), cols = r.filter((c) => c.trim()).length;
        if (!best || s > best.s || (s === best.s && cols > best.cols)) best = { s, cols, delim, headerRow: i };
      });
    }
    return best && { enc, score: best.s, kind: 'csv', delim: best.delim, headerRow: best.headerRow };
  }

  const wrapCsv = (row, index) => (k) => { // primer valor no vacío entre columnas con ese nombre
    for (const i of index.get(k) || []) if (row[i] !== undefined && row[i].trim()) return row[i];
    return '';
  };

  const encoding = (b) => (b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8');

  /** Tipo de fichero por sus columnas: { type, sure }. */
  async function identify(file) {
    const enc = encoding(new Uint8Array(await file.slice(0, 4).arrayBuffer()));
    let best = { type: Object.keys(PERFILES)[0], n: 0 };
    for (const type of Object.keys(PERFILES)) {
      const fmt = await detect(file, PERFILES[type], enc);
      if (fmt?.kind === 'kv') return { type: 'forti-logs', sure: true }; // clave=valor: solo lo usan los logs de Forti
      if (fmt && fmt.score > best.n) best = { type, n: fmt.score };
    }
    return { type: best.type, sure: best.n >= 4 };
  }

  /** Recorre el fichero entero una vez: formato, columnas, nº de filas y muestra. */
  async function analyze(file, perfilId, onProgress) {
    if (!file.size) throw new Error('El archivo está vacío.');
    const perfil = PERFILES[perfilId];
    const bom = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (bom[0] === 0x50 && bom[1] === 0x4b) throw new Error('Es un Excel o un ZIP, no un CSV. Expórtalo como CSV.');
    let enc = encoding(bom);
    for (;;) {
      const fmt = await detect(file, perfil, enc);
      if (!fmt) throw new Error('No se han encontrado datos en el archivo.');
      const info = { fmt, headers: [], rows: 0, sample: [] };
      const seen = new Map();
      try {
        await eachRecord(file, info, (get, all) => {
          info.rows++;
          if (info.sample.length < 200) info.sample.push({ get, all });
        }, onProgress, seen);
      } catch (e) {
        if (enc === 'utf-8' && e instanceof TypeError) { enc = 'windows-1252'; continue; } // CSV antiguo de Windows
        throw e;
      }
      if (!info.rows) throw new Error('El archivo tiene cabecera, pero ninguna fila de datos.');
      // ¿Se ha subido en el apartado equivocado?
      const scores = Object.keys(PERFILES).map((id) => [id, score(info.headers, PERFILES[id])]).sort((a, b) => b[1] - a[1]);
      info.match = scores.find((s) => s[0] === perfilId)[1];
      info.suggest = scores[0][1] >= info.match + 2 ? scores[0][0] : null;
      return info;
    }
  }

  async function eachRecord(file, info, cb, onProgress, seen) {
    const { fmt } = info;
    if (fmt.kind === 'kv') {
      const names = new Map(); // clave original → normalizada
      await streamRows(file, fmt, (o) => {
        const m = new Map();
        for (const k in o) {
          let n = names.get(k);
          if (n === undefined) { n = norm(k); names.set(k, n); if (seen && !seen.has(n)) { seen.set(n, k); info.headers.push(k); } }
          if (!m.has(n)) m.set(n, o[k]);
        }
        if (m.size) cb((k) => m.get(k) || '', null);
      }, onProgress);
      return;
    }
    let i = -1, index = null, header = '', width = 0;
    await streamRows(file, fmt, (r) => {
      i++;
      if (i < fmt.headerRow) return;
      if (i === fmt.headerRow) {
        index = new Map(); header = r.join('\u0001'); width = r.length;
        r.forEach((h, j) => {
          if (!h.trim()) return;
          const n = norm(h);
          if (index.has(n)) index.get(n).push(j); else { index.set(n, [j]); if (seen) info.headers.push(h.trim()); }
        });
        return;
      }
      if (isBlank(r) || r.join('\u0001') === header) return;
      while (r.length < width) r.push(''); // filas recortadas, p. ej. títulos de sección
      cb(wrapCsv(r, index), r);
    }, onProgress);
  }

  /** Columnas de la plantilla que existen de verdad en este fichero. */
  function resolve(cols, headers) {
    const hs = new Set(headers.map(norm));
    return cols.map((c) => ({ ...c, keys: c.from.map(norm).filter((k) => hs.has(k)) })).filter((c) => c.keys.length);
  }

  /** Todas las columnas pedidas, en su orden: las que el fichero no trae quedan vacías. */
  function layout(cols, headers) {
    const found = new Map(resolve(cols, headers).map((c) => [c.key, c]));
    return found.size ? cols.map((c) => found.get(c.key) || { ...c, keys: [] }) : [];
  }

  /* ---------- Valores ---------- */

  const PROTO = { 1: 'ICMP', 2: 'IGMP', 6: 'TCP', 17: 'UDP', 41: 'IPv6', 47: 'GRE', 50: 'ESP', 51: 'AH', 58: 'ICMPv6', 89: 'OSPF', 112: 'VRRP', 132: 'SCTP' };
  const GOOD = /^(accept|accepted|allow|allowed|permit|pass|passthrough|aceptar|permitir)$/i;
  const BAD = /^(deny|denied|drop|dropped|reject|rejected|block|blocked|prevent|denegar|bloquear)$/i;
  const DISABLED = /^(disabled?|off|false|no|deshabilitad[ao]|desactivad[ao])$/i;
  const MONTHS = { jan: 1, ene: 1, feb: 2, mar: 3, apr: 4, abr: 4, may: 5, jun: 6, jul: 7, aug: 8, ago: 8, sep: 9, oct: 10, nov: 11, dec: 12, dic: 12 };
  const CLOCK = /(?:^|T|,?\s+)(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:\s?([ap])\.?m\.?)?(Z)?$/i;

  // 2026-12-22 · 22/12/2026 (día/mes/año) · Dec 22, 2026 · 22 Dec 26 → [año, mes, día]
  function ymd(d) {
    let m;
    if ((m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(d))) return [+m[1], +m[2], +m[3]];
    if ((m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(d))) return [+m[3], +m[2], +m[1]];
    if ((m = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/i.exec(d))) return [+m[3], MONTHS[m[1].toLowerCase()], +m[2]];
    if ((m = /^(\d{1,2}) ([a-z]{3})[a-z]*\.?,? (\d{4}|\d{2})$/i.exec(d))) return [+m[3] + (m[3].length === 2 ? 2000 : 0), MONTHS[m[2].toLowerCase()], +m[1]];
    return null;
  }
  function temporal(v) {
    const t = CLOCK.exec(v), day = (t ? v.slice(0, t.index) : v).trim();
    if (!day && !t) return null;
    let n = 0;
    if (day) {
      const [y, mo, d] = ymd(day) || [];
      if (!y || !mo || y < 1901) return null;
      const ms = Date.UTC(y, mo - 1, d), x = new Date(ms);
      if (x.getUTCMonth() !== mo - 1 || x.getUTCDate() !== d) return null;
      n = ms / 864e5 + 25569;
    }
    if (t) {
      let hh = +t[1];
      if (hh > 23 || +t[2] > 59 || +(t[3] || 0) > 59) return null;
      if (t[4]) { if (hh < 1 || hh > 12) return null; hh = (hh % 12) + (/p/i.test(t[4]) ? 12 : 0); }
      n += (hh * 3600 + +t[2] * 60 + +(t[3] || 0)) / 86400;
    }
    return { n: +n.toFixed(9), s: !t ? 'date' : !day ? 'time' : t[5] ? 'dtz' : t[3] ? 'dt' : 'dtm' }; // dtm: sin segundos
  }
  const local = (v) => v.replace(/(:\d{2}(?:\.\d+)?)\s?[+-]\d{2}:?\d{2}$/, '$1'); // hora local del log, sin desfase

  // Separa la fecha o la hora de un valor que puede traer las dos
  function half(v, want) {
    const t = temporal(local(v));
    if (t) {
      const day = Math.floor(t.n), sec = Math.round((t.n - day) * 86400);
      if (want === 'date') return t.s === 'time' ? { v: '', s: 'text' } : { v, n: day, s: 'date' };
      return t.s === 'date' ? { v: '', s: 'text' } : { v, n: +(sec / 86400).toFixed(9), s: t.s === 'dtz' ? 'timez' : 'time' };
    }
    const m = /\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:\s?[ap]\.?m\b\.?)?/i.exec(v); // otros formatos: se parten como texto
    if (want === 'hour') return { v: m ? m[0] : '', s: 'text' };
    return { v: m ? (v.slice(0, m.index) + v.slice(m.index + m[0].length)).replace(/^[\s,T-]+|[\s,T-]+$/g, '') : v, s: 'text' };
  }

  /** Devuelve { v, s, n? }: texto a mostrar, estilo y, si procede, valor numérico. */
  function cell(col, raw, perfil) {
    const v = raw.trim();
    if (!v) return { v: '', s: 'text' };
    switch (col.type) {
      case 'num': case 'bytes':
        return /^(0|[1-9]\d{0,14})$/.test(v) ? { v, n: +v, s: col.type } : { v, s: 'text' };
      case 'time': { const t = temporal(local(v)); return t ? { v, ...t } : { v, s: 'text' }; }
      case 'date': case 'hour': return half(v, col.type);
      case 'port': {
        const p = /^\d{1,5}$/.test(v) ? v : (/\b(?:tcp|udp|sctp)[/_-](\d{1,5})\b/i.exec(v) || [])[1];
        return p ? { v: p, n: +p, s: 'num' } : { v: '', s: 'text' };
      }
      case 'proto': return { v: PROTO[v] || v, s: 'text' };
      case 'action': return { v, s: GOOD.test(v) ? 'good' : BAD.test(v) ? 'bad' : 'text' };
      case 'list':
        return { v: v.split(perfil.commaList ? /\s*[;,\n]\s*/ : /\s*[;\n]\s*/).filter(Boolean).join(perfil.join || '\n'), s: 'text' };
      default: return { v, s: 'text' };
    }
  }

  /** Convierte un registro en celdas. Detecta secciones y reglas deshabilitadas. */
  function record(rec, cols, perfil) {
    if (perfil.wrap && rec.all && rec.all.length >= 4) {
      const full = rec.all.filter((c) => c.trim());
      const typed = /section/i.test(rec.get('type'));
      if (full.length === 1 || typed) {
        return { kind: 'section', cells: [{ v: ((typed && (rec.get('name') || rec.get('title'))) || full[0]).trim(), s: 'section' }] };
      }
    }
    const cells = cols.map((c) => {
      for (const k of c.keys) { const v = rec.get(k); if (v) { const x = cell(c, v, perfil); if (x.v) return x; } }
      return { v: '', s: 'text' };
    });
    if (perfil.wrap) {
      const st = (rec.get('status') || rec.get('estado') || rec.get('enabled')).trim();
      if (DISABLED.test(st)) { for (const c of cells) c.s = 'off'; return { kind: 'off', cells }; }
    }
    return { kind: 'row', cells };
  }

  /* ---------- Escritura XLSX ---------- */

  // eslint-disable-next-line no-control-regex
  const BADXML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
  const esc = (s) => s.replace(BADXML, '').replace(/_x(?=[0-9A-Fa-f]{4}_)/g, '_x005F_x')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const letter = (i) => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
  const inkFor = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#1a1a1a' : '#ffffff';
  };

  const STYLES = ['none', 'header', 'text', 'num', 'bytes', 'date', 'time', 'dt', 'dtz', 'good', 'bad', 'off', 'section', 'timez', 'dtm'];
  const SID = Object.fromEntries(STYLES.map((s, i) => [s, i]));
  const US = '[$-409]mmm d, yyyy h:mm'; // «Dec 22, 2026 1:02:21 PM», también en un Excel en español
  // Un juego completo de estilos por tema (color de cabecera + ajuste de línea), uno detrás de otro
  function stylesXml(themes) {
    const rgb = (h) => 'FF' + h.slice(1).toUpperCase();
    const font = (c, extra = '') => `<font>${extra}<sz val="10"/><color rgb="${rgb(c)}"/><name val="Calibri"/><family val="2"/></font>`;
    const fill = (c) => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb(c)}"/><bgColor indexed="64"/></patternFill></fill>`;
    const side = (n) => `<${n} style="thin"><color rgb="FFD5DAD8"/></${n}>`;
    const xf = (fmt, f, fi, b, h, w) => `<xf numFmtId="${fmt}" fontId="${f}" fillId="${fi}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment ${h ? `horizontal="${h}" ` : ''}vertical="center"${w ? ' wrapText="1"' : ''}/></xf>`;
    const xfs = themes.flatMap(({ wrap }, t) => {
      const x = (fmt, f, fi, h, w = wrap) => xf(fmt, f, fi, 1, h, w);
      return [
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
        x(0, t ? 5 + t : 1, t ? 5 + t : 2, 'center', true), x(49, 0, 0, 'left'), x(1, 0, 0, 'center'), x(3, 0, 0, 'right'),
        x(164, 0, 0, 'center'), x(165, 0, 0, 'center'), x(166, 0, 0, 'center'), x(167, 0, 0, 'center'),
        x(49, 2, 3, 'center'), x(49, 3, 4, 'center'), x(0, 5, 0, 'left'), x(49, 4, 5, 'left', false), x(168, 0, 0, 'center'), x(169, 0, 0, 'center'),
      ];
    });
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="6"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="hh:mm:ss"/><numFmt numFmtId="166" formatCode="${US}:ss AM/PM"/><numFmt numFmtId="167" formatCode="${US}:ss AM/PM&quot; UTC&quot;"/><numFmt numFmtId="168" formatCode="hh:mm:ss&quot; UTC&quot;"/><numFmt numFmtId="169" formatCode="${US} AM/PM"/></numFmts>`
      + `<fonts count="${5 + themes.length}">${font('#1c2321')}${font(inkFor(themes[0].color), '<b/>')}${font('#17603b', '<b/>')}${font('#a12622', '<b/>')}${font('#1c2321', '<b/>')}${font('#8a9390', '<i/><strike/>')}${themes.slice(1).map((t) => font(inkFor(t.color), '<b/>')).join('')}</fonts>`
      + `<fills count="${5 + themes.length}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill(themes[0].color)}${fill('#dff1e6')}${fill('#fae1df')}${fill('#e3e8e6')}${themes.slice(1).map((t) => fill(t.color)).join('')}</fills>`
      + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${side('left')}${side('right')}${side('top')}${side('bottom')}<diagonal/></border></borders>`
      + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  }

  function sheetName(name, used) {
    const base = name.replace(/[\\/?*[\]:\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[' ]+|[' ]+$/g, '') || 'Hoja';
    for (let i = 1; ; i++) {
      const suffix = i > 1 ? ` (${i})` : '';
      const n = base.slice(0, 31 - suffix.length).replace(/[\ud800-\udbff]$/, '').replace(/[' ]+$/, '') + suffix;
      const k = n.toLowerCase();
      if (!used.has(k) && k !== 'history') { used.add(k); return n; }
    }
  }

  class Sheet {
    constructor(name, cols, perfil, theme) {
      Object.assign(this, { name, cols, perfil, sid: theme * STYLES.length, n: 0, buf: [], parts: [], letters: cols.map((_, i) => letter(i)) });
      this.add({ kind: 'header', cells: cols.map((c) => ({ v: c.title, s: 'header' })) });
    }
    add(rec) {
      const r = ++this.n;
      let x = '', lines = 1;
      for (let i = 0; i < this.cols.length; i++) {
        const c = rec.cells[i] || { v: '', s: rec.kind === 'section' ? 'section' : 'text' };
        const ref = `<c r="${this.letters[i]}${r}" s="${this.sid + SID[c.s]}"`;
        if (c.v === '') x += ref + '/>';
        else if (c.n !== undefined) x += `${ref}><v>${c.n}</v></c>`;
        else x += `${ref} t="inlineStr"><is><t xml:space="preserve">${esc(c.v.slice(0, MAX_CELL))}</t></is></c>`;
        if (this.perfil.wrap && rec.kind !== 'section' && rec.kind !== 'header') {
          let l = 0;
          for (const p of c.v.split('\n')) l += Math.max(1, Math.ceil((p.length * 1.08) / this.cols[i].width));
          if (l > lines) lines = l;
        }
      }
      const ht = rec.kind === 'header' ? 24 : rec.kind === 'section' ? 20 : this.perfil.wrap ? Math.min(409, lines * 13.5 + 5) : 0;
      this.buf.push(`<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${x}</row>`);
      if (this.buf.length >= 2000) this.flush();
    }
    flush() { this.parts.push(new Blob([this.buf.join('')])); this.buf = []; }
    blob(active) {
      this.flush();
      const last = this.letters.at(-1);
      const ref = `A1:${last}${this.n}`;
      return new Blob([
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="${ref}"/><sheetViews><sheetView showGridLines="0"${active ? ' tabSelected="1"' : ''} workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>`,
        this.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join(''),
        '</cols><sheetData>', ...this.parts,
        `</sheetData><autoFilter ref="${ref}"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`,
      ]);
    }
  }

  // Ajusta el ancho a la cabecera y a la muestra, entre límites razonables
  function fitWidths(cols, sample, perfil) {
    const recs = sample.map((s) => record(s, cols, perfil)).filter((r) => r.kind !== 'section');
    return cols.map((c, i) => {
      let w = c.title.length + 5; // hueco para el botón del filtro
      for (const r of recs) for (const p of r.cells[i].v.split('\n')) w = Math.max(w, p.length + 3);
      if (c.type === 'time' && recs.some((r) => /^dt/.test(r.cells[i].s))) w = Math.max(w, 29);
      return { ...c, width: Math.min(w, Math.max(c.width * 1.6, c.title.length + 5)) };
    });
  }

  /** items: [{ file, info, name, type, cols, color }], cada uno con su plantilla → { blob, sheets } */
  async function convert(items, onProgress) {
    const used = new Set(), sheets = [], themes = [];
    const total = items.reduce((a, it) => a + it.file.size, 0);
    let done = 0;
    for (const it of items) {
      const perfil = PERFILES[it.type];
      let theme = themes.findIndex((t) => t.color === it.color && t.wrap === perfil.wrap);
      if (theme < 0) theme = themes.push({ color: it.color, wrap: perfil.wrap }) - 1;
      const cols = fitWidths(layout(it.cols, it.info.headers), it.info.sample, perfil);
      if (!cols.length) throw new Error(`«${it.file.name}» no tiene ninguna de las columnas elegidas.`);
      let sh = new Sheet(sheetName(it.name, used), cols, perfil, theme);
      sheets.push(sh);
      await eachRecord(it.file, it.info, (get, all) => {
        if (sh.n > MAX_ROWS) { sh.flush(); sh = new Sheet(sheetName(it.name, used), cols, perfil, theme); sheets.push(sh); }
        sh.add(record({ get, all }, cols, perfil));
      }, (p) => onProgress?.((done + p * it.file.size) / total * 0.7));
      done += it.file.size;
    }
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const P = 'http://schemas.openxmlformats.org/package/2006';
    const M = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
    const entries = [
      ['[Content_Types].xml', `${X}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${M}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${M}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${M}.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${sheets.map((s, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(s.name.replace(/'/g, "''"))}'!$A$1:$${s.letters.at(-1)}$${s.n}</definedName>`).join('')}${sheets.map((s, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${esc(s.name.replace(/'/g, "''"))}'!$1:$1</definedName>`).join('')}</definedNames></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${P}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', stylesXml(themes)],
      ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, s.blob(i === 0)]),
    ];
    const blob = await makeZip(entries, { extendedTimestamp: false }, `${M}.sheet`, (p) => onProgress?.(0.7 + p * 0.3));
    return { blob, sheets: sheets.map((s) => ({ name: s.name, rows: s.n - 1 })) };
  }

  /** entries: [[nombre, Blob|string]] */
  async function makeZip(entries, options, mime, onProgress) {
    const w = new zip.ZipWriter(new zip.BlobWriter(mime), { useWebWorkers: false, level: 6, ...options });
    const blobs = entries.map(([n, d]) => [n, d instanceof Blob ? d : new Blob([d])]);
    const total = blobs.reduce((a, [, b]) => a + b.size, 0) || 1;
    let done = 0;
    for (const [n, b] of blobs) {
      await w.add(n, new zip.BlobReader(b), { onprogress: (p) => { onProgress?.((done + p) / total); } });
      done += b.size;
      onProgress?.(done / total);
    }
    return w.close();
  }

  globalThis.Motor = { analyze, identify, convert, resolve, layout, record, makeZip, norm, inkFor, sheetName, CsvParser, kvObject, temporal };
})();
