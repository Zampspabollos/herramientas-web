/* Apartado: Conversiones CSV a Excel */
(() => {
  const ids = Object.keys(PERFILES);
  let tab = ids[0], root = null;

  /* ----- plantilla personalizada, guardada en el navegador ----- */
  const defaults = (id) => ({ color: PERFILES[id].color, cols: PERFILES[id].cols.map((c) => ({ ...c, on: !c.off })) });
  const state = Object.fromEntries(ids.map((id) => [id, { files: [], name: `${PERFILES[id].file}-${hoy()}`, sheet: 0, cfg: load(id), open: false, busy: null }]));
  function load(id) {
    const base = defaults(id);
    try {
      const saved = JSON.parse(localStorage.getItem('plantilla:' + id));
      if (!saved || (saved.v || 1) !== (PERFILES[id].version || 1)) return base; // plantilla nueva: manda la de serie
      const cols = [];
      for (const s of saved.cols) {
        const def = base.cols.find((c) => c.key === s.key);
        if (def) cols.push({ ...def, title: s.title, on: s.on });
        else if (s.custom) cols.push(custom(id, s.custom, s.title, s.on));
      }
      for (const c of base.cols) if (!cols.some((x) => x.key === c.key)) cols.push(c); // columnas nuevas de perfiles.js
      return { color: /^#[0-9a-f]{6}$/i.test(saved.color) ? saved.color : base.color, cols };
    } catch { return base; }
  }
  function custom(id, header, title = header, on = true) {
    return { key: 'x:' + Motor.norm(header), custom: header, title, on, type: PERFILES[id].wrap ? 'list' : 'text', width: 20, from: [header] };
  }
  function save(id) {
    const { color, cols } = state[id].cfg;
    try { localStorage.setItem('plantilla:' + id, JSON.stringify({ v: PERFILES[id].version || 1, color, cols: cols.map(({ key, title, on, custom: c }) => ({ key, title, on, custom: c })) })); } catch { /* sin almacenamiento: vale para esta sesión */ }
  }
  const active = (id) => state[id].cfg.cols.filter((c) => c.on).map((c) => ({ ...c, title: c.title.trim() || c.from[0] }));
  const ready = (id) => state[id].files.filter((f) => f.info);

  /* ----- archivos ----- */
  async function addFiles(files, id = tab) {
    const st = state[id];
    const recs = files.map((file) => ({ file, name: file.name.replace(/\.(csv|txt|log)$/i, ''), progress: 0 }));
    st.files.push(...recs); draw();
    for (const r of recs) {
      try { r.info = await Motor.analyze(r.file, id); } catch (e) { r.error = errorLegible(e); }
      draw();
    }
  }
  function move(rec, to) {
    state[tab].files = state[tab].files.filter((f) => f !== rec);
    tab = to; addFiles([rec.file], to);
  }
  async function create() {
    const id = tab, st = state[id], items = ready(id);
    const name = nombreFichero(st.name, 'xlsx');
    if (!name) return avisar('Escribe un nombre para el Excel.');
    st.busy = 0; st.error = null; draw();
    try {
      const { blob, sheets } = await Motor.convert(id, items, { cols: active(id), color: st.cfg.color }, (p) => {
        st.busy = p; const bar = root?.querySelector('progress'); if (bar && tab === id) bar.value = p;
      });
      descargar(blob, name);
      avisar(`${name} creado: ${sheets.length} ${sheets.length === 1 ? 'hoja' : 'hojas'}, ${numero(sheets.reduce((a, s) => a + s.rows, 0))} filas.`);
    } catch (e) { st.error = errorLegible(e); }
    st.busy = null; draw();
  }

  /* ----- vista ----- */
  function draw() {
    if (!root?.isConnected) return;
    const focus = document.activeElement?.dataset?.f;
    root.replaceChildren(...view());
    if (focus) root.querySelector(`[data-f="${CSS.escape(focus)}"]`)?.focus();
  }

  function view() {
    const st = state[tab], ok = ready(tab), pending = st.files.some((f) => !f.info && !f.error);
    const usable = ok.length && ok.every((f) => Motor.resolve(active(tab), f.info.headers).length);
    return [
      h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Tipo de fichero' }, ids.map((id) => h('button', {
        role: 'tab', 'aria-selected': String(id === tab), 'data-f': 'tab' + id, onclick: () => { tab = id; draw(); },
      }, PERFILES[id].label, state[id].files.length ? h('span', { class: 'n' }, state[id].files.length) : null))),
      h('div', { class: 'stack' },
        zonaSubida({ compact: st.files.length > 0, accept: '.csv,.txt,.log', onFiles: (f) => addFiles(f), text: `o arrastra aquí uno o varios CSV de ${PERFILES[tab].label.toLowerCase().replace('forti', 'Forti').replace('check point', 'Check Point')}` }),
        st.files.length ? fileList(st) : null,
        ok.length ? preview(st, ok) : null,
        columns(st, ok),
        ok.length ? h('div', { class: 'bar' },
          h('label', { class: 'field' }, 'Nombre del Excel', h('span', { class: 'suffix' },
            h('input', { type: 'text', value: st.name, 'data-f': 'xname', oninput: (e) => { st.name = e.target.value; } }), h('span', { class: 'mute' }, '.xlsx'))),
          h('button', { class: 'btn primary', disabled: !usable || pending || st.busy !== null, 'data-f': 'go', onclick: create },
            st.busy !== null ? 'Creando…' : ok.length > 1 ? `Crear Excel con ${ok.length} hojas` : 'Crear Excel')) : null,
        st.busy !== null ? h('progress', { max: 1, value: st.busy, 'aria-label': 'Progreso' }) : null,
        st.error ? h('div', { class: 'note err', role: 'alert' }, st.error) : null),
    ];
  }

  function fileList(st) {
    return h('ul', { class: 'files' }, st.files.map((r, i) => {
      const used = r.info && Motor.resolve(active(tab), r.info.headers).length;
      return h('li', {},
        h('div', { class: 'name' }, r.file.name, h('br'), h('small', {}, r.error ? tamano(r.file.size) : r.info
          ? `${numero(r.info.rows)} filas · ${used} de ${r.info.headers.length} columnas` : `Leyendo… ${tamano(r.file.size)}`)),
        h('input', { type: 'text', value: r.name, maxLength: 31, disabled: !!r.error, 'aria-label': `Nombre de la hoja de ${r.file.name}`, title: 'Nombre de la hoja en el Excel', 'data-f': 'sheet' + i, onchange: (e) => { r.name = e.target.value; draw(); } }),
        h('button', { class: 'icon', title: 'Quitar', 'aria-label': `Quitar ${r.file.name}`, disabled: st.busy !== null, onclick: () => { st.files = st.files.filter((f) => f !== r); draw(); } }, '✕'),
        r.error ? h('div', { class: 'note err' }, r.error)
          : r.info?.suggest ? h('div', { class: 'note' }, `Este archivo parece de ${PERFILES[r.info.suggest].label}. `, h('button', { class: 'link', onclick: () => move(r, r.info.suggest) }, 'Moverlo allí'))
            : r.info && !used ? h('div', { class: 'note err' }, 'No tiene ninguna de las columnas elegidas. Añádelas en «Columnas y formato».') : null);
    }));
  }

  const ES = { date: (d) => d.slice(0, 10).split('-').reverse().join('/'), time: (d) => d.slice(11, 19) };
  function show(c) {
    if (c.n === undefined) return c.v;
    if (c.s === 'bytes') return numero(c.n);
    if (c.s === 'num') return c.v;
    const iso = new Date(Math.round((c.n - 25569) * 86400) * 1000).toISOString();
    return c.s === 'date' ? ES.date(iso) : c.s === 'time' ? ES.time(iso) : c.s === 'timez' ? `${ES.time(iso)} UTC` : `${ES.date(iso)} ${ES.time(iso)}${c.s === 'dtz' ? ' UTC' : ''}`;
  }
  function preview(st, ok) {
    st.sheet = Math.min(st.sheet, ok.length - 1);
    const f = ok[st.sheet], perfil = PERFILES[tab], cols = Motor.resolve(active(tab), f.info.headers);
    if (!cols.length) return null;
    const head = `background:${st.cfg.color};color:${Motor.inkFor(st.cfg.color)}`;
    const shown = f.info.sample.slice(0, 50);
    return h('section', { class: 'stack', style: 'gap:8px' },
      h('div', { class: 'head' }, h('h2', {}, 'Así quedará'), h('small', {}, f.info.rows > shown.length ? `Primeras ${shown.length} de ${numero(f.info.rows)} filas` : `${f.info.rows} filas`)),
      h('div', { class: 'preview' },
        h('div', { class: 'scroll', tabIndex: 0, role: 'region', 'aria-label': 'Vista previa' }, h('table', { class: 'grid' },
          h('thead', {}, h('tr', {}, cols.map((c) => h('th', { style: head }, c.title)))),
          h('tbody', { class: perfil.wrap ? 'wrap' : '' }, shown.map((s) => {
            const r = Motor.record(s, cols, perfil);
            return h('tr', {}, r.kind === 'section' ? h('td', { class: 'section', colSpan: cols.length }, r.cells[0].v)
              : r.cells.map((c) => h('td', { class: c.s, title: c.v.length > 40 ? c.v : null }, show(c))));
          })))),
        ok.length > 1 ? h('div', { class: 'sheets' }, ok.map((x, i) => h('button', { 'aria-pressed': String(i === st.sheet), 'data-f': 'sh' + i, onclick: () => { st.sheet = i; draw(); } }, x.name || 'Hoja'))) : null));
  }

  function columns(st, ok) {
    const id = tab, { cols } = st.cfg;
    const has = new Set(ok.flatMap((f) => f.info.headers.map(Motor.norm)));
    const known = new Set(cols.flatMap((c) => c.from.map(Motor.norm)));
    const others = [...new Map(ok.flatMap((f) => f.info.headers).map((x) => [Motor.norm(x), x])).entries()].filter(([k]) => !known.has(k)).map(([, x]) => x);
    const change = (fn) => { fn(); save(id); draw(); };
    const swap = (i, j) => change(() => { [cols[i], cols[j]] = [cols[j], cols[i]]; });
    return h('details', { open: st.open, ontoggle: (e) => { st.open = e.target.open; } },
      h('summary', {}, 'Columnas y formato'),
      h('div', {},
        h('small', {}, 'Marca las columnas que quieres conservar, cámbiales el título y ordénalas. Se guarda en este navegador para la próxima vez.'),
        h('ol', { class: 'cols' }, cols.map((c, i) => {
          const miss = ok.length && !c.from.some((x) => has.has(Motor.norm(x)));
          return h('li', { class: miss ? 'miss' : '' },
            h('input', { type: 'checkbox', checked: c.on, 'aria-label': `Incluir ${c.title}`, 'data-f': 'on' + c.key, onchange: (e) => change(() => { c.on = e.target.checked; }) }),
            h('input', { type: 'text', value: c.title, 'aria-label': 'Título de la columna', title: `En el CSV: ${c.from.join(', ')}`, 'data-f': 'ti' + c.key, onchange: (e) => change(() => { c.title = e.target.value; }) }),
            miss ? h('small', {}, 'no está') : null,
            h('button', { class: 'icon', title: 'Subir', 'aria-label': `Subir ${c.title}`, disabled: i === 0, 'data-f': 'up' + c.key, onclick: () => swap(i, i - 1) }, '↑'),
            h('button', { class: 'icon', title: 'Bajar', 'aria-label': `Bajar ${c.title}`, disabled: i === cols.length - 1, 'data-f': 'dn' + c.key, onclick: () => swap(i, i + 1) }, '↓'));
        })),
        others.length ? h('div', { class: 'stack', style: 'gap:8px' }, h('h2', {}, 'Columnas que se eliminan'), h('small', {}, 'Pulsa una para conservarla en el Excel.'),
          h('div', { class: 'chips' }, others.map((x) => h('button', { onclick: () => change(() => cols.push(custom(id, x))) }, x)))) : null,
        h('div', { class: 'head' },
          h('label', { class: 'suffix' }, 'Color de la cabecera', h('input', { type: 'color', value: st.cfg.color, onchange: (e) => change(() => { st.cfg.color = e.target.value; }) })),
          h('button', { class: 'link', onclick: () => { st.cfg = defaults(id); try { localStorage.removeItem('plantilla:' + id); } catch { /* nada guardado */ } draw(); } }, 'Volver al formato original'))));
  }

  HERRAMIENTAS.push({
    id: 'csv-excel', title: 'Conversiones CSV a Excel',
    render() { root = h('div'); queueMicrotask(draw); return root; },
    onFiles: (f) => addFiles(f),
  });
})();
