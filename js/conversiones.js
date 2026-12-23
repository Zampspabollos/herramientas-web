/* Apartado: Conversiones CSV a Excel */
(() => {
  const ids = Object.keys(PERFILES);
  const TODOS = 'todos'; // pestaña que admite los cuatro tipos y los junta en un Excel
  let tab = TODOS, root = null;

  /* ----- plantilla personalizada, guardada en el navegador ----- */
  const defaults = (id) => ({ color: PERFILES[id].color, cols: PERFILES[id].cols.map((c) => ({ ...c, on: !c.off })) });
  const state = Object.fromEntries(ids.map((id) => [id, { files: [], name: `${PERFILES[id].file}-${hoy()}`, sheet: 0, cfg: load(id), open: false, busy: null }]));
  state[TODOS] = { files: [], name: `firewall-${hoy()}`, sheet: 0, open: false, busy: null };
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
    const recs = files.map((file) => ({ file, name: file.name.replace(/\.(csv|txt|log)$/i, ''), type: id }));
    st.files.push(...recs); draw();
    for (const r of recs) {
      try {
        if (id === TODOS) { const t = await Motor.identify(r.file); r.type = t.type; r.unsure = !t.sure; }
        r.info = await Motor.analyze(r.file, r.type);
      } catch (e) { r.error = errorLegible(e); }
      draw();
    }
  }
  async function setType(r, type) {
    r.type = type; r.unsure = false; r.info = r.error = null; draw();
    let info = null, error = null;
    try { info = await Motor.analyze(r.file, type); } catch (e) { error = errorLegible(e); }
    if (r.type !== type) return; // se ha vuelto a cambiar mientras leía
    r.info = info; r.error = error; draw();
  }
  function move(rec, to) {
    if (tab === TODOS) return setType(rec, to);
    state[tab].files = state[tab].files.filter((f) => f !== rec);
    tab = to; addFiles([rec.file], to);
  }
  async function create() {
    const id = tab, st = state[id], items = ready(id);
    const name = nombreFichero(st.name, 'xlsx');
    if (!name) return avisar('Escribe un nombre para el Excel.');
    st.busy = 0; st.error = null; draw();
    try {
      const { blob, sheets } = await Motor.convert(items.map((f) => ({ ...f, cols: active(f.type), color: state[f.type].cfg.color })), (p) => {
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
    const usable = ok.length && ok.every((f) => Motor.resolve(active(f.type), f.info.headers).length);
    const type = tab === TODOS ? ok[Math.min(st.sheet, ok.length - 1)]?.type : tab; // plantilla que se ve y se edita
    return [
      h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Tipo de fichero' }, [TODOS, ...ids].map((id) => h('button', {
        role: 'tab', 'aria-selected': String(id === tab), 'data-f': 'tab' + id, onclick: () => { tab = id; draw(); },
      }, id === TODOS ? 'Todos juntos' : PERFILES[id].label, state[id].files.length ? h('span', { class: 'n' }, state[id].files.length) : null))),
      h('div', { class: 'stack' },
        zonaSubida({ compact: st.files.length > 0, accept: '.csv,.txt,.log', onFiles: (f) => addFiles(f), text: tab === TODOS ? 'o arrastra aquí logs y reglas de Forti y Check Point: cada CSV será una hoja con su formato' : `o arrastra aquí uno o varios CSV de ${PERFILES[tab].label.toLowerCase().replace('forti', 'Forti').replace('check point', 'Check Point')}` }),
        st.files.length ? fileList(st) : null,
        ok.length ? preview(st, ok) : null,
        type ? columns(st, ok.filter((f) => f.type === type), type) : null,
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
      const used = r.info && Motor.resolve(active(r.type), r.info.headers).length;
      return h('li', { class: tab === TODOS ? 'mix' : '' },
        h('div', { class: 'name' }, r.file.name, h('br'), h('small', {}, r.error ? tamano(r.file.size) : r.info
          ? `${numero(r.info.rows)} filas · ${used} de ${r.info.headers.length} columnas` : `Leyendo… ${tamano(r.file.size)}`)),
        tab === TODOS ? h('select', { 'aria-label': `Tipo de ${r.file.name}`, disabled: st.busy !== null || (!r.info && !r.error), 'data-f': 'type' + i, onchange: (e) => setType(r, e.target.value) },
          ids.map((id) => h('option', { value: id, selected: id === r.type }, PERFILES[id].label))) : null,
        h('input', { type: 'text', value: r.name, maxLength: 31, disabled: !!r.error, 'aria-label': `Nombre de la hoja de ${r.file.name}`, title: 'Nombre de la hoja en el Excel', 'data-f': 'sheet' + i, onchange: (e) => { r.name = e.target.value; draw(); } }),
        h('button', { class: 'icon', title: 'Quitar', 'aria-label': `Quitar ${r.file.name}`, disabled: st.busy !== null, onclick: () => { st.files = st.files.filter((f) => f !== r); draw(); } }, '✕'),
        r.error ? h('div', { class: 'note err' }, r.error)
          : r.info && r.unsure ? h('div', { class: 'note' }, 'No reconozco bien este archivo. Comprueba que el tipo elegido es el correcto.')
          : r.info?.suggest ? h('div', { class: 'note' }, `Este archivo parece de ${PERFILES[r.info.suggest].label}. `, h('button', { class: 'link', onclick: () => move(r, r.info.suggest) }, tab === TODOS ? 'Cambiar el tipo' : 'Moverlo allí'))
            : r.info && !used ? h('div', { class: 'note err' }, 'No tiene ninguna de las columnas elegidas. Añádelas en «Columnas y formato».') : null);
    }));
  }

  // Mismos formatos que las celdas del Excel (stylesXml en motor.js)
  function show(c) {
    if (c.n === undefined || c.s === 'num') return c.v;
    if (c.s === 'bytes') return numero(c.n);
    const d = new Date(Math.round((c.n - 25569) * 86400) * 1000), iso = d.toISOString();
    if (c.s === 'date') return iso.slice(0, 10);
    if (c.s === 'time' || c.s === 'timez') return iso.slice(11, 19) + (c.s === 'timez' ? ' UTC' : '');
    const us = (o) => d.toLocaleString('en-US', { timeZone: 'UTC', ...o });
    return `${us({ month: 'short', day: 'numeric', year: 'numeric' })} ${us({ hour: 'numeric', minute: '2-digit', second: c.s === 'dtm' ? undefined : '2-digit' })}${c.s === 'dtz' ? ' UTC' : ''}`;
  }
  function preview(st, ok) {
    st.sheet = Math.min(st.sheet, ok.length - 1);
    const f = ok[st.sheet], perfil = PERFILES[f.type], { color } = state[f.type].cfg;
    const cols = Motor.layout(active(f.type), f.info.headers);
    const head = `background:${color};color:${Motor.inkFor(color)}`;
    const shown = f.info.sample.slice(0, 50);
    return h('section', { class: 'stack', style: 'gap:8px' },
      h('div', { class: 'head' }, h('h2', {}, 'Así quedará'), h('small', {}, f.info.rows > shown.length ? `Primeras ${shown.length} de ${numero(f.info.rows)} filas` : `${f.info.rows} filas`)),
      h('div', { class: 'preview' }, !cols.length ? null :
        h('div', { class: 'scroll', tabIndex: 0, role: 'region', 'aria-label': 'Vista previa' }, h('table', { class: 'grid' },
          h('thead', {}, h('tr', {}, cols.map((c) => h('th', { style: head }, c.title)))),
          h('tbody', { class: perfil.wrap ? 'wrap' : '' }, shown.map((s) => {
            const r = Motor.record(s, cols, perfil);
            return h('tr', {}, r.kind === 'section' ? h('td', { class: 'section', colSpan: cols.length }, r.cells[0].v)
              : r.cells.map((c) => h('td', { class: c.s, title: c.v.length > 40 ? c.v : null }, show(c))));
          })))),
        ok.length > 1 ? h('div', { class: 'sheets' }, ok.map((x, i) => h('button', { 'aria-pressed': String(i === st.sheet), 'data-f': 'sh' + i, onclick: () => { st.sheet = i; draw(); } }, x.name || 'Hoja'))) : null));
  }

  function columns(st, ok, id) {
    const { cfg } = state[id], { cols } = cfg;
    const has = new Set(ok.flatMap((f) => f.info.headers.map(Motor.norm)));
    const known = new Set(cols.flatMap((c) => c.from.map(Motor.norm)));
    const others = [...new Map(ok.flatMap((f) => f.info.headers).map((x) => [Motor.norm(x), x])).entries()].filter(([k]) => !known.has(k)).map(([, x]) => x);
    const change = (fn) => { fn(); save(id); draw(); };
    const swap = (i, j) => change(() => { [cols[i], cols[j]] = [cols[j], cols[i]]; });
    return h('details', { open: st.open, ontoggle: (e) => { st.open = e.target.open; } },
      h('summary', {}, 'Columnas y formato' + (tab === TODOS ? ` de ${PERFILES[id].label}` : '')),
      h('div', {},
        h('small', {}, 'Marca las columnas que quieres conservar, cámbiales el título y ordénalas. Se guarda en este navegador para la próxima vez.'),
        h('ol', { class: 'cols' }, cols.map((c, i) => {
          const miss = ok.length && !c.from.some((x) => has.has(Motor.norm(x)));
          return h('li', { class: miss ? 'miss' : '' },
            h('input', { type: 'checkbox', checked: c.on, 'aria-label': `Incluir ${c.title}`, 'data-f': 'on' + c.key, onchange: (e) => change(() => { c.on = e.target.checked; }) }),
            h('input', { type: 'text', value: c.title, 'aria-label': 'Título de la columna', title: `En el CSV: ${c.from.join(', ')}`, 'data-f': 'ti' + c.key, onchange: (e) => change(() => { c.title = e.target.value; }) }),
            miss ? h('small', {}, c.on ? 'no está: saldrá vacía' : 'no está') : null,
            h('button', { class: 'icon', title: 'Subir', 'aria-label': `Subir ${c.title}`, disabled: i === 0, 'data-f': 'up' + c.key, onclick: () => swap(i, i - 1) }, '↑'),
            h('button', { class: 'icon', title: 'Bajar', 'aria-label': `Bajar ${c.title}`, disabled: i === cols.length - 1, 'data-f': 'dn' + c.key, onclick: () => swap(i, i + 1) }, '↓'));
        })),
        others.length ? h('div', { class: 'stack', style: 'gap:8px' }, h('h2', {}, 'Columnas que se eliminan'), h('small', {}, 'Pulsa una para conservarla en el Excel.'),
          h('div', { class: 'chips' }, others.map((x) => h('button', { onclick: () => change(() => cols.push(custom(id, x))) }, x)))) : null,
        h('div', { class: 'head' },
          h('label', { class: 'suffix' }, 'Color de la cabecera', h('input', { type: 'color', value: cfg.color, onchange: (e) => change(() => { cfg.color = e.target.value; }) })),
          h('button', { class: 'link', onclick: () => { state[id].cfg = defaults(id); try { localStorage.removeItem('plantilla:' + id); } catch { /* nada guardado */ } draw(); } }, 'Volver al formato original'))));
  }

  HERRAMIENTAS.push({
    id: 'csv-excel', title: 'Conversiones CSV a Excel',
    render() { root = h('div'); queueMicrotask(draw); return root; },
    onFiles: (f) => addFiles(f),
  });
})();
