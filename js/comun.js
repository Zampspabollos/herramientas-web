/* Utilidades compartidas por todos los apartados. */
globalThis.HERRAMIENTAS = []; // cada apartado se registra aquí: { id, title, render(), onFiles(files), onPaste? }

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k in el && k !== 'list' && !k.includes('-')) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
function avisar(msg) {
  const a = document.getElementById('aviso');
  a.textContent = msg; a.classList.add('on');
  clearTimeout(avisar.t); avisar.t = setTimeout(() => a.classList.remove('on'), 5000);
}
function descargar(blob, name) {
  const url = URL.createObjectURL(blob);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const nombreFichero = (s, ext) => {
  const base = s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim().replace(new RegExp(`\\.${ext}$`, 'i'), '').replace(/[. ]+$/, '');
  return base && `${base}.${ext}`;
};
const tamano = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`);
const numero = (n) => n.toLocaleString('es-ES');
const errorLegible = (e) => (e && (e.name === 'NotReadableError' || e.name === 'NotFoundError')
  ? 'No se puede leer un archivo: se ha movido o modificado desde que lo añadiste. Quítalo y vuelve a añadirlo.'
  : (e && e.message) || 'Ha ocurrido un error.');
const hoy = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-'); };

function zonaSubida({ text, accept, compact, onFiles }) {
  const input = h('input', { type: 'file', multiple: true, accept, hidden: true, onchange: () => { onFiles([...input.files]); input.value = ''; } });
  return h('div', { class: 'drop' + (compact ? ' compact' : '') },
    h('button', { class: 'btn', type: 'button', onclick: () => input.click() }, compact ? 'Añadir más' : 'Elegir archivos'), h('span', {}, text), input);
}
