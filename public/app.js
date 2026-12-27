import { layout, PdfWriter } from './pdf.js';

const $ = (id) => document.getElementById(id);
const LABELS = {
  size: { a4: 'A4', photo: 'Come la foto' },
  margin: { none: 'senza margine', small: 'margine piccolo', large: 'margine grande' },
  quality: { high: 'qualità alta', medium: 'qualità media', low: 'file leggero' },
};
// px = lato lungo massimo. 3508 px su A4 equivalgono a 300 dpi.
const QUALITY = { high: { px: 3508, q: 0.9 }, medium: { px: 2200, q: 0.8 }, low: { px: 1400, q: 0.65 } };
const THUMB = 480;

const opt = { size: 'a4', orient: 'auto', margin: 'small', quality: 'high' };
try { Object.assign(opt, JSON.parse(localStorage.getItem('opzioni'))); } catch { /* valori predefiniti */ }

let pages = []; // { file, thumb, w, h, rot, el, btn, canvas, num }
let selected = null;
let busy = false;
let pdf = null;

/* ---------- immagini ---------- */

// Disegna la sorgente ruotata su un canvas nuovo, su fondo bianco (per i PNG trasparenti).
function draw(src, rot, maxPx) {
  const k = Math.min(1, maxPx / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * k)), h = Math.max(1, Math.round(src.height * k));
  const c = document.createElement('canvas');
  [c.width, c.height] = rot % 180 ? [h, w] : [w, h];
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.translate(c.width / 2, c.height / 2);
  g.rotate(rot * Math.PI / 180);
  g.drawImage(src, -w / 2, -h / 2, w, h);
  return c;
}

const toJpeg = (canvas, q) => new Promise((ok, ko) =>
  canvas.toBlob((b) => (b ? ok(b) : ko(new Error('JPEG non creato'))), 'image/jpeg', q));

async function addFiles(files) {
  files = [...files];
  if (!files.length || busy) return;
  setBusy(true);
  let failed = 0;
  try {
    for (const [i, file] of files.entries()) {
      if (files.length > 1) toast(`Apro le foto: ${i + 1} di ${files.length}`, true);
      try {
        const bmp = await createImageBitmap(file); // applica già l'orientamento EXIF
        const page = { file, w: bmp.width, h: bmp.height, rot: 0, thumb: draw(bmp, 0, THUMB) };
        bmp.close();
        makeTile(page);
        pages.push(page);
        render();
      } catch { failed++; }
    }
  } finally { setBusy(false); }
  if (failed) toast(failed === 1
    ? 'Una foto non è stata aggiunta: formato non supportato o file illeggibile.'
    : `${failed} foto non sono state aggiunte: formato non supportato o file illeggibile.`);
  else toast('');
}

/* ---------- interfaccia ---------- */

let toastTimer;
function toast(text, sticky) {
  clearTimeout(toastTimer);
  if (text) $('toast').textContent = text;
  $('toast').classList.toggle('on', !!text);
  if (text && !sticky) toastTimer = setTimeout(() => $('toast').classList.remove('on'), 5000);
}

function setBusy(v) {
  busy = v;
  $('main').inert = $('bar').inert = $('tools').inert = v;
}

function makeTile(p) {
  p.el = document.createElement('li');
  p.el.className = 'tile';
  p.btn = document.createElement('button');
  const stage = document.createElement('span');
  stage.className = 'stage';
  p.canvas = document.createElement('canvas');
  p.num = document.createElement('span');
  p.num.className = 'num';
  stage.append(p.canvas);
  p.btn.append(stage, p.num);
  p.el.append(p.btn);
  p.btn.addEventListener('click', () => {
    if (performance.now() < ignoreClickUntil) return;
    selected = selected === p ? null : p;
    render();
  });
  p.btn.addEventListener('pointerdown', (e) => armDrag(e, p));
  p.btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

// L'anteprima usa la stessa layout() del PDF: quello che si vede è quello che esce.
function preview(p) {
  const key = [p.rot, opt.size, opt.orient, opt.margin].join();
  if (p.key === key) return;
  p.key = key;
  const img = draw(p.thumb, p.rot, THUMB);
  const b = layout(img.width, img.height, opt);
  const k = THUMB / Math.max(b.W, b.H);
  p.canvas.width = Math.round(b.W * k);
  p.canvas.height = Math.round(b.H * k);
  const g = p.canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, p.canvas.width, p.canvas.height);
  g.drawImage(img, b.x * k, b.y * k, b.w * k, b.h * k);
}

const addTile = document.createElement('li');
addTile.className = 'tile add';
addTile.innerHTML = '<button><b aria-hidden="true">+</b>Aggiungi foto</button>';
addTile.firstChild.addEventListener('click', () => $('file').click());

function render() {
  if (!pages.includes(selected)) selected = null;
  const any = pages.length > 0;
  $('empty').hidden = any;
  $('work').hidden = !any;
  $('bar').hidden = !any || !!selected;
  $('tools').hidden = !selected;
  // Sposta nel DOM solo ciò che è cambiato, così il focus non si perde.
  const wanted = [...pages.map((p) => p.el), addTile];
  for (const el of [...$('grid').children]) if (!wanted.includes(el)) el.remove();
  wanted.forEach((el, i) => { if ($('grid').children[i] !== el) $('grid').insertBefore(el, $('grid').children[i] ?? null); });
  pages.forEach((p, i) => {
    preview(p);
    p.num.textContent = i + 1;
    p.btn.classList.toggle('selected', p === selected);
    p.btn.setAttribute('aria-pressed', p === selected);
    p.btn.setAttribute('aria-label', `Pagina ${i + 1} di ${pages.length}`);
  });
  if (selected) {
    const i = pages.indexOf(selected);
    $('tools').querySelector('[data-act=prev]').disabled = i === 0;
    $('tools').querySelector('[data-act=next]').disabled = i === pages.length - 1;
  }
  $('summary').textContent = `${LABELS.size[opt.size]}, ${LABELS.margin[opt.margin]}, ${LABELS.quality[opt.quality]}`;
}

function move(p, to) {
  pages.splice(pages.indexOf(p), 1);
  pages.splice(to, 0, p);
  render();
}

$('tools').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (!act || !selected) return;
  const p = selected, i = pages.indexOf(p);
  if (act === 'prev') move(p, i - 1);
  if (act === 'next') move(p, i + 1);
  if (act === 'rotate') p.rot = (p.rot + 90) % 360;
  if (act === 'delete') { pages.splice(i, 1); selected = null; }
  if (act === 'close') selected = null;
  render();
  if (selected) p.el.scrollIntoView({ block: 'nearest' });
});

/* ---------- trascinamento: tieni premuto, poi sposta ---------- */

let drag = null;
let ignoreClickUntil = 0;

function armDrag(e, p) {
  if (busy || drag || e.button) return;
  drag = { p, id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, ghost: null };
  drag.timer = setTimeout(startDrag, 350);
}

function startDrag() {
  const ghost = document.createElement('canvas'), src = drag.p.canvas, cr = src.getBoundingClientRect();
  ghost.width = src.width; ghost.height = src.height;
  ghost.getContext('2d').drawImage(src, 0, 0);
  ghost.className = 'ghost';
  ghost.style.width = `${cr.width}px`;
  drag.dx = drag.x0 - cr.left; drag.dy = drag.y0 - cr.top;
  drag.ghost = ghost;
  document.body.append(ghost);
  drag.p.el.classList.add('dragging');
  selected = null;
  render();
  navigator.vibrate?.(15);
  dragFrame();
}

function dragFrame() {
  if (!drag?.ghost) return;
  drag.ghost.style.transform = `translate(${drag.x - drag.dx}px,${drag.y - drag.dy}px) scale(1.05)`;
  if (drag.y < 90) scrollBy(0, -10);
  else if (drag.y > innerHeight - 130) scrollBy(0, 10);
  const over = document.elementFromPoint(drag.x, drag.y)?.closest('.tile');
  const to = pages.findIndex((p) => p.el === over);
  if (to >= 0 && pages[to] !== drag.p && over !== drag.last) move(drag.p, to);
  drag.last = over; // evita rimbalzi quando le pagine scorrono sotto il dito
  requestAnimationFrame(dragFrame);
}

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  clearTimeout(drag.timer);
  if (drag.ghost) {
    drag.ghost.remove();
    drag.p.el.classList.remove('dragging');
    ignoreClickUntil = performance.now() + 100;
  }
  drag = null;
}

addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  drag.x = e.clientX; drag.y = e.clientY;
  if (!drag.ghost && Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > 10) endDrag(e);
});
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);
$('grid').addEventListener('touchmove', (e) => { if (drag?.ghost) e.preventDefault(); }, { passive: false });

/* ---------- scelta foto e impostazioni ---------- */

$('pick').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async () => {
  const files = [...$('file').files];
  $('file').value = '';
  await addFiles(files);
});

$('openOptions').addEventListener('click', () => {
  for (const [k, v] of Object.entries(opt)) $('options').querySelector(`[name=${k}][value=${v}]`).checked = true;
  $('orientField').disabled = opt.size === 'photo';
  $('options').showModal();
});
$('options').addEventListener('change', (e) => {
  opt[e.target.name] = e.target.value;
  $('orientField').disabled = opt.size === 'photo';
  try { localStorage.setItem('opzioni', JSON.stringify(opt)); } catch { /* non essenziale */ }
  render();
});

/* ---------- creazione del PDF ---------- */

const fmtSize = (b) => (b < 1e6 ? `${Math.ceil(b / 1e3)} KB` : `${(b / 1e6).toFixed(1).replace('.', ',')} MB`);

$('create').addEventListener('click', async () => {
  if (busy) return;
  setBusy(true);
  let current = 0;
  try {
    const { px, q } = QUALITY[opt.quality];
    const writer = new PdfWriter();
    // Una foto alla volta, per non esaurire la memoria del telefono.
    for (const p of pages) {
      $('create').textContent = `Pagina ${++current} di ${pages.length}`;
      const bmp = await createImageBitmap(p.file);
      const c = draw(bmp, p.rot, px);
      bmp.close();
      writer.addPage(await toJpeg(c, q), c.width, c.height, layout(c.width, c.height, opt));
      c.width = c.height = 0;
    }
    pdf = writer.finish();
    const d = new Date(), z = (v) => String(v).padStart(2, '0');
    $('name').value = `Foto ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}`;
    $('resInfo').textContent = `${pages.length} ${pages.length === 1 ? 'pagina' : 'pagine'}, ${fmtSize(pdf.size)}`;
    $('share').hidden = !navigator.canShare?.({ files: [pdfFile()] });
    $('result').showModal();
    $('save').focus();
  } catch (err) {
    console.error(err);
    toast(`Non riesco a leggere la foto a pagina ${current}. Eliminala o aggiungila di nuovo, poi riprova.`);
  } finally {
    $('create').textContent = 'Crea PDF';
    setBusy(false);
  }
});

function pdfFile() {
  const name = $('name').value.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').trim() || 'Foto';
  return new File([pdf], `${name}.pdf`, { type: 'application/pdf' });
}

$('save').addEventListener('click', () => {
  const f = pdfFile(), url = URL.createObjectURL(f), a = document.createElement('a');
  a.href = url;
  a.download = f.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  $('resInfo').textContent = 'Lo trovi nella cartella Download del telefono.';
});
$('share').addEventListener('click', async () => {
  try { await navigator.share({ files: [pdfFile()] }); }
  catch (e) { if (e.name !== 'AbortError') $('resInfo').textContent = 'Condivisione non riuscita. Salva il PDF e condividilo dalla cartella Download.'; }
});
$('back').addEventListener('click', () => $('result').close());
$('restart').addEventListener('click', () => { pages = []; $('result').close(); render(); scrollTo(0, 0); });
$('result').addEventListener('close', () => { pdf = null; });

/* ---------- installazione, offline, condivisione dalla galleria ---------- */

// Il pulsante c'è sempre finché l'app non è installata: se il browser non offre
// la propria finestra di installazione, mostra le istruzioni.
let installEvent = null;
$('install').hidden = matchMedia('(display-mode: standalone)').matches;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
addEventListener('appinstalled', () => { $('install').hidden = true; });
$('install').addEventListener('click', () => {
  if (!installEvent) return $('guide').showModal();
  installEvent.prompt();
  installEvent = null; // si può usare una volta sola
});

// "ready" arriva solo quando tutti i file sono stati salvati sul telefono.
if (navigator.serviceWorker) {
  const firstTime = !navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {
    if (firstTime) toast('Download non completato. Riapri l\'app con internet attivo.');
  });
  navigator.serviceWorker.ready.then(() => {
    if (firstTime && !busy) toast('App scaricata: ora funziona anche senza internet.');
    navigator.storage?.persist?.(); // chiede al browser di non liberare questi file
  });
}

// Foto arrivate da Galleria > Condividi > Pidieffamelo (vedi sw.js)
async function takeShared() {
  if (!('caches' in window) || !(await caches.has('condivise'))) return;
  const cache = await caches.open('condivise');
  const files = [];
  for (const req of await cache.keys()) files.push(await (await cache.match(req)).blob());
  await caches.delete('condivise');
  history.replaceState(null, '', './');
  await addFiles(files);
}

render();
takeShared();
