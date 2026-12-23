/* Apartado: Comprimir imágenes */
(() => {
  const EXT = /\.(jpe?g|png|gif|webp|bmp|svg|tiff?|heic|heif|avif|ico|raw|dng|cr2|nef|arw)$/i;
  let items = [], root, list, msg, go, bar, clear, zone;
  const form = { name: '', pass: '', mode: 'aes', busy: false };

  function add(files) {
    if (form.busy) return;
    const good = files.filter((f) => f.type.startsWith('image/') || EXT.test(f.name));
    items.push(...good.map((file) => ({ file, name: file.name, url: URL.createObjectURL(file) })));
    if (good.length < files.length) avisar(`${files.length - good.length} archivo(s) no son imágenes y no se han añadido.`);
    draw();
  }
  function remove(it) { URL.revokeObjectURL(it.url); items = items.filter((x) => x !== it); draw(); }

  function entries() { // nombres repetidos: foto.png, foto (2).png
    const used = new Set();
    return items.map(({ file, name }) => {
      const dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
      let n = name;
      for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base} (${i})${ext}`;
      used.add(n.toLowerCase());
      return [n, file];
    });
  }
  // Sin nombre escrito, el ZIP se llama como la (primera) imagen
  const porDefecto = () => (items.length && nombreFichero(items[0].name.replace(/(.)\.[^.]+$/, '$1'), 'zip')) || 'imagenes.zip';

  async function create(e) {
    e.preventDefault();
    const name = nombreFichero(form.name, 'zip') || porDefecto();
    const fail = (t, f) => { msg.hidden = false; msg.textContent = t; if (f) root.querySelector(f).focus(); };
    msg.hidden = true;
    if (!items.length) return fail('Añade al menos una imagen.');
    if (!form.pass) return fail('Escribe una contraseña.', '#zpass');
    // eslint-disable-next-line no-control-regex
    if (form.mode === 'zc' && /[^\x20-\x7e]/.test(form.pass)) return fail('Con el cifrado compatible, usa una contraseña sin tildes, ñ ni símbolos especiales: algunos programas no la reconocerían.', '#zpass');
    form.busy = true; draw();
    try {
      const n = items.length;
      const blob = await Motor.makeZip(entries(), form.mode === 'aes' ? { password: form.pass, encryptionStrength: 3 } : { password: form.pass, zipCrypto: true }, 'application/zip', (p) => { bar.value = p; });
      descargar(blob, name);
      avisar(`${name} creado con ${n} ${n === 1 ? 'imagen' : 'imágenes'} (${tamano(blob.size)}).`);
    } catch (err) { fail(errorLegible(err)); }
    form.busy = false; draw();
  }

  function draw() {
    if (!root) return;
    const next = zonaSubida({ compact: items.length > 0, accept: 'image/*,.heic,.heif', onFiles: add, text: 'o arrástralas aquí, o pega una captura con Ctrl+V' });
    zone.replaceWith(next); zone = next;
    list.replaceChildren(...items.map((it) => h('li', {},
      h('div', { class: 'pic' }, h('img', { src: it.url, alt: '', onerror: (e) => e.target.replaceWith('Sin vista previa') })),
      h('div', { class: 'cap', title: it.name }, it.name), h('small', {}, tamano(it.file.size)),
      h('button', { class: 'icon', type: 'button', title: 'Quitar', 'aria-label': `Quitar ${it.name}`, disabled: form.busy, onclick: () => remove(it) }, '✕'))));
    root.querySelector('#zname').placeholder = items.length ? porDefecto().slice(0, -4) : '';
    clear.hidden = !items.length;
    clear.firstChild.textContent = `${items.length} ${items.length === 1 ? 'imagen' : 'imágenes'} · ${tamano(items.reduce((a, i) => a + i.file.size, 0))}`;
    go.disabled = form.busy; go.textContent = form.busy ? 'Comprimiendo…' : 'Crear ZIP';
    bar.hidden = !form.busy; if (!form.busy) bar.value = 0;
  }

  function render() {
    const pass = h('input', { type: 'password', id: 'zpass', autocomplete: 'new-password', value: form.pass, oninput: (e) => { form.pass = e.target.value; } });
    const eye = h('button', { class: 'btn', type: 'button', 'aria-pressed': 'false', onclick: () => {
      const on = pass.type === 'password'; pass.type = on ? 'text' : 'password'; eye.textContent = on ? 'Ocultar' : 'Mostrar'; eye.setAttribute('aria-pressed', String(on));
    } }, 'Mostrar');
    const opt = (v, t, d) => h('label', { class: 'opt' }, h('input', { type: 'radio', name: 'modo', checked: form.mode === v, onchange: () => { form.mode = v; } }), h('span', {}, t, h('small', {}, d)));
    zone = h('div'); list = h('ul', { class: 'thumbs' });
    msg = h('div', { class: 'note err', role: 'alert', hidden: true });
    go = h('button', { class: 'btn primary', type: 'submit' }); bar = h('progress', { max: 1, value: 0, 'aria-label': 'Progreso' });
    clear = h('div', { class: 'head' }, h('span', { class: 'mute' }, ''), h('button', { class: 'link', type: 'button', onclick: () => { if (!form.busy) { items.forEach((i) => URL.revokeObjectURL(i.url)); items = []; draw(); } } }, 'Quitar todas'));
    root = h('form', { class: 'stack', noValidate: true, onsubmit: create }, zone, clear, list,
      h('div', { class: 'form' },
        h('label', { class: 'field' }, 'Nombre del ZIP', h('span', { class: 'suffix' }, h('input', { type: 'text', id: 'zname', value: form.name, autocomplete: 'off', oninput: (e) => { form.name = e.target.value; } }), h('span', { class: 'mute' }, '.zip')),
          h('small', {}, 'Opcional: si lo dejas vacío, se usa el nombre de la imagen (la primera, si hay varias).')),
        h('div', { class: 'field' }, h('label', { class: 'field', htmlFor: 'zpass' }, 'Contraseña'), h('span', { class: 'suffix' }, pass, eye), h('small', {}, 'Guárdala: si la pierdes, no se puede recuperar.')),
        h('fieldset', {}, h('legend', {}, 'Cifrado'),
          opt('aes', 'Seguro (AES-256)', 'Se abre con 7-Zip o WinRAR.'),
          opt('zc', 'Compatible con Windows', 'Se abre con doble clic, pero el cifrado es débil. No lo uses para algo sensible.'))),
      h('small', {}, 'La contraseña protege el contenido; los nombres de las imágenes se ven sin ella.'),
      h('div', {}, go), bar, msg);
    draw();
    return root;
  }

  HERRAMIENTAS.push({
    id: 'imagenes', title: 'Comprimir imágenes', render, onFiles: add,
    onPaste: (files) => add(files.map((f, i) => new File([f], f.name && f.name !== 'image.png' ? f.name : `captura-${items.length + i + 1}.png`, { type: f.type }))),
  });
})();
