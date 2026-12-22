/* Navegación y arrastrar/pegar archivos en cualquier punto de la página. */
(() => {
  const main = document.getElementById('main'), menu = document.getElementById('menu');
  let current;
  function route() {
    current = HERRAMIENTAS.find((t) => '#' + t.id === location.hash) || HERRAMIENTAS[0];
    document.title = `${current.title} · Herramientas`;
    menu.replaceChildren(...HERRAMIENTAS.map((t) => h('a', { href: '#' + t.id, 'aria-current': t === current ? 'page' : null }, t.title)));
    main.replaceChildren(h('h1', {}, current.title), current.render());
  }
  addEventListener('hashchange', route);
  let depth = 0;
  const hasFiles = (e) => e.dataTransfer?.types.includes('Files');
  const drag = () => document.body.classList.toggle('dragging', depth > 0);
  addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; drag(); } });
  addEventListener('dragleave', (e) => { if (hasFiles(e)) { depth = Math.max(0, depth - 1); drag(); } });
  addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; drag(); if (e.dataTransfer.files.length) current.onFiles([...e.dataTransfer.files]); });
  addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length && current.onPaste) { e.preventDefault(); current.onPaste(f); } });
  route();
})();
