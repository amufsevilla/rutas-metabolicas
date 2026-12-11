// Visor del mural de rutas. Solo mueve (CSS transform) imagenes de teselas WebP.
// Datos: assets/mural/zonas.json (zonas clicables) e assets/mural/info.json (popups).

// Constantes de la hoja: las escribe tools/mural/render.py en assets/mural/hoja.json (fuente unica).
let W = 22000, H = 15000, TILE = 512, NIVELES = [0.125, 0.25, 0.5, 1, 2];
let KMAX = 3;   // zoom maximo: 1,5x el nivel mas detallado (2 px por unidad)
const BASE = 'assets/mural/';

const $ = (id) => document.getElementById(id);
const vp = $('viewport');
const world = $('world');
const hl = $('hl');
const popup = $('popup');
const popupCuerpo = $('popup-cuerpo');
const tarjeta = $('tarjeta');
const tarjetaImg = $('tarjeta-img');
const tarjetaTxt = $('tarjeta-txt');

let ZONAS = [];
let INFO = null;
let ZONA_ID = new Map();
let fitK = 0.2;
const view = { k: 0.2, x: 0, y: 0 };
const capas = [];
const teselas = new Map();   // "nivel/x_y" -> <img>
let hoverZona = null;
let tarjetaSrc = '';
const cacheImg = new Map();
const medidas = [];          // duraciones de applyView (ms), para pruebas

// ---------------------------------------------------------------- utilidades DOM
function el(tag, props, ...hijos) {
  const n = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
      else if (k === 'text') n.textContent = v;
      else if (v !== undefined && v !== null) n.setAttribute(k, v);
    }
  }
  for (const h of hijos.flat()) if (h !== null && h !== undefined) n.append(h);
  return n;
}

function aviso(texto) {
  const a = $('aviso');
  a.textContent = texto;
  a.style.display = 'block';
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => { a.style.display = 'none'; }, 2200);
}

// ---------------------------------------------------------------- niveles y teselas
function nivelPara(k) {
  const need = k * (window.devicePixelRatio || 1);
  for (let i = 0; i < NIVELES.length; i++) if (NIVELES[i] >= need - 1e-6) return i;
  return NIVELES.length - 1;
}

function prepararCapas() {
  NIVELES.forEach((s, i) => {
    const d = el('div', { class: 'capa' });
    d.style.zIndex = String(i + 1);
    world.prepend(d);
    capas[i] = d;
  });
}

function anadirVisibles(z, necesarias) {
  const s = NIVELES[z];
  const vw = vp.clientWidth, vh = vp.clientHeight;
  const x0 = -view.x / view.k, y0 = -view.y / view.k;
  const x1 = x0 + vw / view.k, y1 = y0 + vh / view.k;
  const cw = Math.round(W * s), ch = Math.round(H * s);
  const cols = Math.ceil(cw / TILE), rows = Math.ceil(ch / TILE);
  const tx0 = Math.max(0, Math.floor(x0 * s / TILE) - 1), tx1 = Math.min(cols - 1, Math.floor(x1 * s / TILE) + 1);
  const ty0 = Math.max(0, Math.floor(y0 * s / TILE) - 1), ty1 = Math.min(rows - 1, Math.floor(y1 * s / TILE) + 1);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const key = z + '/' + tx + '_' + ty;
      necesarias.add(key);
      if (teselas.has(key)) continue;
      const wpx = Math.min(TILE, cw - tx * TILE), hpx = Math.min(TILE, ch - ty * TILE);
      const img = el('img', { class: 'tesela', alt: '', decoding: 'async', draggable: 'false' });
      img.style.left = (tx * TILE / s) + 'px';
      img.style.top = (ty * TILE / s) + 'px';
      img.style.width = (wpx / s) + 'px';
      img.style.height = (hpx / s) + 'px';
      img.src = BASE + 'tiles/' + z + '/' + tx + '_' + ty + '.webp';
      capas[z].append(img);
      teselas.set(key, img);
    }
  }
}

function actualizarTeselas() {
  const zc = nivelPara(view.k);
  const necesarias = new Set();
  anadirVisibles(zc, necesarias);
  if (zc > 0) anadirVisibles(zc - 1, necesarias);   // nivel inferior siempre visible de respaldo
  for (const [key, img] of teselas) {
    if (!necesarias.has(key)) { img.remove(); teselas.delete(key); }
  }
}

// ---------------------------------------------------------------- vista
function limitar() {
  const vw = vp.clientWidth, vh = vp.clientHeight;
  const minK = fitK, maxK = KMAX;   // no se aleja mas de la vista completa
  view.k = Math.min(maxK, Math.max(minK, view.k));
  const margen = 80;
  view.x = Math.min(vw - margen, Math.max(margen - W * view.k, view.x));
  view.y = Math.min(vh - margen, Math.max(margen - H * view.k, view.y));
}

function aplicarVista() {
  const t0 = performance.now();
  world.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.k + ')';
  actualizarTeselas();
  if (medidas.length < 20000) medidas.push(performance.now() - t0);
}

function zoomEn(px, py, factor) {
  const nk = Math.min(KMAX, Math.max(fitK, view.k * factor));
  const f = nk / view.k;
  view.x = px - (px - view.x) * f;
  view.y = py - (py - view.y) * f;
  view.k = nk;
  limitar();
  aplicarVista();
}

function ajustarTodo() {
  const vw = vp.clientWidth, vh = vp.clientHeight;
  const arriba = $('barra').offsetHeight + 16;   // la barra flotante no tapa la hoja
  fitK = Math.min(vw / W, (vh - arriba) / H) * 0.98;
  view.k = fitK;
  view.x = (vw - W * view.k) / 2;
  view.y = arriba + (vh - arriba - H * view.k) / 2;
  aplicarVista();
}

// al entrar se ve la celula (las rutas conectadas); las ampliaciones quedan a un zoom de distancia
function abrirEnCelula() {
  const vw = vp.clientWidth, vh = vp.clientHeight;
  const arriba = $('barra').offsetHeight + 16;
  view.k = Math.max(fitK, Math.min((vw - 16) / 12000, (vh - arriba - 8) / 7000));
  view.x = vw / 2 - 6000 * view.k;
  view.y = arriba + (vh - arriba) / 2 - 3500 * view.k;
  aplicarVista();
}

let animacion = 0;
function volarA(zona, encajar) {
  cancelAnimationFrame(animacion);
  const vw = vp.clientWidth, vh = vp.clientHeight;
  // encajar: la zona (un panel) llena toda la pantalla, dejando libre la barra superior
  const arriba = encajar ? 66 : 0;
  const kt = encajar
    ? Math.min(KMAX, (vw - 16) / zona.w, (vh - arriba - 8) / zona.h)
    : Math.min(KMAX, Math.min(view.k * 2.5, (vw * 0.4) / Math.max(zona.w, 1)));
  const kf = Math.max(kt, fitK);
  const tx = vw / 2 - (zona.x + zona.w / 2) * kf;
  const ty = arriba + (vh - arriba) / 2 - (zona.y + zona.h / 2) * kf;
  const k0 = view.k, x0 = view.x, y0 = view.y;
  const t0 = performance.now(), dur = 320;
  const paso = (t) => {
    const u = Math.min(1, (t - t0) / dur);
    const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    view.k = Math.exp(Math.log(k0) + (Math.log(kf) - Math.log(k0)) * e);
    view.x = x0 + (tx - x0) * e;
    view.y = y0 + (ty - y0) * e;
    limitar();
    aplicarVista();
    if (u < 1) animacion = requestAnimationFrame(paso);
  };
  animacion = requestAnimationFrame(paso);
}

// ---------------------------------------------------------------- zonas
function zonaEn(wx, wy) {
  let mejor = null, area = Infinity;
  for (const z of ZONAS) {
    if (z.tipo === 'panel') continue;   // el fondo de una ampliacion no es clicable: cierra lo abierto
    if (wx >= z.x && wx <= z.x + z.w && wy >= z.y && wy <= z.y + z.h) {
      const a = z.w * z.h;
      if (a < area) { area = a; mejor = z; }
    }
  }
  return mejor;
}

function mostrarHl(z) {
  if (!z) { hl.style.display = 'none'; return; }
  hl.style.display = 'block';
  hl.style.left = z.x + 'px';
  hl.style.top = z.y + 'px';
  hl.style.width = z.w + 'px';
  hl.style.height = z.h + 'px';
  hl.style.borderWidth = (3 / view.k) + 'px';
}

function imagenCache(src) {
  if (!cacheImg.has(src)) {
    const i = new Image();
    i.src = src;
    cacheImg.set(src, i);
  }
  return cacheImg.get(src);
}

function clave(z) { return z.id.split(':').slice(1).join(':'); }

function ver(z, cx, cy) {
  hoverZona = z;
  if (!z || !z.tipo) { tarjeta.style.display = 'none'; return; }
  const c = z.tipo === 'compuesto' && INFO.compuestos[clave(z)];
  if (c && c.imagen) {
    if (tarjetaSrc !== c.imagen) { tarjetaImg.src = c.imagen; tarjetaSrc = c.imagen; }
    tarjetaTxt.textContent = z.nombre;
    tarjeta.style.display = 'block';
    tarjeta.style.left = Math.min(cx + 18, window.innerWidth - 210) + 'px';
    tarjeta.style.top = Math.min(cy + 18, window.innerHeight - 230) + 'px';
  } else {
    tarjeta.style.display = 'none';
  }
}

// ---------------------------------------------------------------- popups
function cerrarPopup() { popup.style.display = 'none'; }

function chipRuta(rid) {
  const nombre = INFO.rutas[rid] ? INFO.rutas[rid].nombre : rid;
  const zona = ZONA_ID.get('ruta:' + rid);
  return el('button', {
    type: 'button', class: 'chip',
    on: { click: () => { if (zona) { volarA(zona); cerrarPopup(); } else location.href = 'index.html#ruta=' + encodeURIComponent(rid); } }
  }, nombre);
}

function enlace(texto, href) {
  return el('a', { href, target: '_blank', rel: 'noopener' }, texto);
}

function bloque(titulo, cuerpo) {
  return el('div', null, el('h3', { text: titulo }), cuerpo);
}

function lista(items) {
  return el('ul', null, items.map((t) => el('li', { text: t })));
}

function popupCompuesto(z) {
  const key = clave(z);
  const c = INFO.compuestos[key] || { rutas: [] };
  const kids = [el('h2', { text: z.nombre })];
  if (c.en) kids.push(el('div', { class: 'meta', text: 'Nombre en inglés: ' + c.en }));
  if (c.cid) kids.push(el('div', { class: 'meta' }, 'PubChem CID ', enlace(String(c.cid), 'https://pubchem.ncbi.nlm.nih.gov/compound/' + c.cid)));
  if (c.imagen) kids.push(el('img', { class: 'estructura', src: c.imagen, alt: 'Estructura de ' + z.nombre }));
  kids.push(bloque('Rutas en el mural', el('div', null, (c.rutas || []).map(chipRuta))));
  kids.push(el('div', { class: 'acciones' }, enlace('Abrir compuesto en la app', 'index.html#compuesto=' + encodeURIComponent(key))));
  return kids;
}

function popupEnzima(z) {
  const r = INFO.rutas[z.ruta];
  const p = r && r.pasos[Number(z.paso)];   // paso 0-based en el mural; 'n' de los datos empieza en 1
  const kids = [el('h2', { text: z.nombre })];
  if (p) {
    kids.push(bloque('Reacción', el('p', { text: p.sustrato + ' → ' + p.producto })));
    if (p.cofactores) kids.push(bloque('Cofactores', el('p', { text: p.cofactores })));
    if (p.nota) kids.push(bloque('Nota', el('p', { text: p.nota })));
  }
  const regs = ZONAS.filter((q) => q.tipo === 'regulacion' && q.ruta === z.ruta && String(q.paso) === String(z.paso));
  if (regs.length) kids.push(bloque('Regulación', lista(regs.map((q) => q.texto))));
  kids.push(el('div', { class: 'acciones' },
    enlace('Ver paso en la ruta', z.href),
    enlace('Ver ruta completa', 'index.html#ruta=' + encodeURIComponent(z.ruta))));
  return kids;
}

function popupRuta(z) {
  const r = INFO.rutas[z.ruta];
  const kids = [el('h2', { text: z.nombre })];
  if (!r) return kids.concat(el('p', { text: 'Sin datos.' }));
  kids.push(el('div', { class: 'meta', text: 'Tema ' + r.tema + (r.localizacion ? ' · ' + r.localizacion : '') }));
  if (r.resumen) kids.push(el('p', { text: r.resumen }));
  if (r.pasos.length) kids.push(bloque('Pasos', el('ol', null, r.pasos.map((p) =>
    el('li', { text: p.sustrato + ' → ' + p.producto + (p.enzima ? ' (' + p.enzima + ')' : '') })))));
  if (r.balance) kids.push(bloque('Balance', el('p', { text: r.balance })));
  if (r.regulacion.length) kids.push(bloque('Regulación', lista(r.regulacion)));
  if (r.enfermedades.length) kids.push(bloque('Enfermedades', lista(r.enfermedades)));
  if (r.conexiones.length) kids.push(bloque('Conexiones', el('div', null, r.conexiones.map((c) => chipRuta(c.ruta_id)))));
  kids.push(el('div', { class: 'acciones' }, enlace('Abrir ruta en la app', 'index.html#ruta=' + encodeURIComponent(z.ruta))));
  return kids;
}

function popupRegulacion(z) {
  const enz = ZONAS.find((q) => q.tipo === 'enzima' && q.ruta === z.ruta && String(q.paso) === String(z.paso));
  const kids = [el('h2', { text: z.nombre }), el('p', { text: z.texto }),
    el('div', { class: 'meta', text: z.texto ? '' : '' })];
  if (enz) kids.push(el('div', { class: 'acciones' }, el('button', { type: 'button', class: 'chip', on: { click: () => { volarA(enz); cerrarPopup(); } } }, 'Ir a la enzima: ' + enz.nombre)));
  return kids;
}

function popupOrganulo(z) {
  const ids = (INFO.regiones && INFO.regiones[z.rutas_region]) || [];
  return [el('h2', { text: z.nombre }),
    el('p', { text: 'Membrana mitocondrial del mural: las rutas de esta zona ocurren en la mitocondria.' }),
    bloque('Rutas de esta zona', el('div', null, ids.map(chipRuta)))];
}

function popupPanel(z) {
  return [el('h2', { text: z.nombre }),
    el('p', { text: 'Panel de ampliación: rutas y pasos que no están en la celda original. Use el menú "Ir a panel" para saltar a otro.' })];
}

function abrirPopup(z, cx, cy) {
  if (!z) { cerrarPopup(); return; }
  let kids = [];
  if (z.tipo === 'panel') kids = popupPanel(z);
  else if (z.tipo === 'compuesto') kids = popupCompuesto(z);
  else if (z.tipo === 'enzima') kids = popupEnzima(z);
  else if (z.tipo === 'ruta') kids = popupRuta(z);
  else if (z.tipo === 'regulacion') kids = popupRegulacion(z);
  else if (z.tipo === 'organulo') kids = popupOrganulo(z);
  popupCuerpo.replaceChildren(...kids);
  popup.style.display = 'block';
  const ancho = popup.offsetWidth, alto = popup.offsetHeight;
  popup.style.left = Math.max(8, Math.min(cx + 14, window.innerWidth - ancho - 8)) + 'px';
  popup.style.top = Math.max(8, Math.min(cy + 14, window.innerHeight - alto - 8)) + 'px';
}

// ---------------------------------------------------------------- busqueda
function prepararBusqueda() {
  const dl = $('sugerencias');
  const vistos = new Map();
  for (const z of ZONAS) {
    if (!['compuesto', 'enzima', 'ruta'].includes(z.tipo)) continue;
    const etiqueta = z.tipo === 'enzima' ? z.nombre : z.nombre;
    if (!vistos.has(etiqueta + '|' + z.tipo)) vistos.set(etiqueta + '|' + z.tipo, z);
  }
  for (const [k, z] of vistos) {
    const etiqueta = z.nombre;
    dl.append(el('option', { value: etiqueta, label: z.tipo }));
  }
  const idx = new Map();
  for (const z of vistos.values()) idx.set(z.nombre.toLowerCase(), z);
  const buscar = () => {
    const q = $('buscar').value.trim().toLowerCase();
    if (!q) return;
    const z = idx.get(q) || [...idx.values()].find((v) => v.nombre.toLowerCase().includes(q));
    if (z) { volarA(z); aviso('Ir a: ' + z.nombre); } else aviso('Sin resultados');
  };
  $('buscar').addEventListener('change', buscar);
  $('buscar').addEventListener('keydown', (e) => { if (e.key === 'Enter') buscar(); });
}

// menu de paneles: salta a cada ampliacion (y a la celda original)
function prepararPaneles() {
  const sel = $('paneles');
  if (!sel) return;
  const celda = { x: 200, y: 480, w: 11600, h: 6020, nombre: 'Celda original' };
  sel.append(el('option', { value: 'celda', text: 'Celda original' }));
  for (const z of ZONAS) {
    if (z.tipo === 'panel') sel.append(el('option', { value: z.id, text: z.nombre.replace('Ampliación: ', '') }));
  }
  sel.addEventListener('change', () => {
    const v = sel.value;
    sel.value = '';
    if (v === 'celda') { cerrarPopup(); volarA(celda, true); return; }
    const z = ZONA_ID.get(v);
    if (z) { cerrarPopup(); volarA(z, true); }
  });
}

// ---------------------------------------------------------------- eventos
function configurarEventos() {
  const ptrs = new Map();
  let arrastre = null, pellizco = null, movido = 0, tInicio = 0, pendiente = 0;

  $('btn-mas').addEventListener('click', () => zoomEn(vp.clientWidth / 2, vp.clientHeight / 2, 2));
  $('btn-menos').addEventListener('click', () => zoomEn(vp.clientWidth / 2, vp.clientHeight / 2, 1 / 2));
  $('btn-reset').addEventListener('click', () => { cerrarPopup(); ajustarTodo(); });
  $('btn-pant').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => aviso('Pantalla completa no disponible'));
  });
  $('popup').querySelector('.cerrar').addEventListener('click', cerrarPopup);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cerrarPopup();
    if (e.key === '+' || e.key === '=') zoomEn(vp.clientWidth / 2, vp.clientHeight / 2, 1.8);
    if (e.key === '-') zoomEn(vp.clientWidth / 2, vp.clientHeight / 2, 1 / 1.8);
    if (e.key === '0') ajustarTodo();
  });

  vp.addEventListener('wheel', (e) => {
    e.preventDefault();
    const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.12 : 0.0045));
    const r = vp.getBoundingClientRect();
    zoomEn(e.clientX - r.left, e.clientY - r.top, f);
  }, { passive: false });

  vp.addEventListener('pointerdown', (e) => {
    vp.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) {
      arrastre = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
      movido = 0;
      tInicio = performance.now();
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const r = vp.getBoundingClientRect();
      pellizco = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top };
      arrastre = null;
    }
  });

  vp.addEventListener('pointermove', (e) => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2 && pellizco) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const r = vp.getBoundingClientRect();
      const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
      if (pellizco.d > 0 && d > 0) {
        view.x += mx - pellizco.mx;
        view.y += my - pellizco.my;
        zoomEn(mx, my, d / pellizco.d);
      }
      pellizco = { d, mx, my };
      movido += 10;
      return;
    }
    if (ptrs.size === 1 && arrastre) {
      const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
      movido = Math.max(movido, Math.hypot(dx, dy));
      if (movido > 5) {
        vp.classList.add('arrastrando');
        view.x = arrastre.vx + dx;
        view.y = arrastre.vy + dy;
        limitar();
        aplicarVista();
        cerrarTarjeta();
      }
      return;
    }
    if (ptrs.size === 0) {
      // pasar el cursor: resaltar zona y mostrar tarjeta
      const cx = e.clientX, cy = e.clientY;
      pendiente = { cx, cy };
      if (!pendiente.raf) {
        pendiente.raf = requestAnimationFrame(() => {
          const p = pendiente; pendiente = 0;
          const r = vp.getBoundingClientRect();
          const wx = (p.cx - r.left - view.x) / view.k, wy = (p.cy - r.top - view.y) / view.k;
          const z = zonaEn(wx, wy);
          const cambio = z !== hoverZona;
          vp.classList.toggle('sobre-zona', !!z);
          if (cambio) { mostrarHl(z); ver(z, p.cx, p.cy); }
          else if (z && z.tipo === 'compuesto') ver(z, p.cx, p.cy);
        });
      }
    }
  });

  const fin = (e) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size === 0 && arrastre) {
      const esClic = movido <= 5 && performance.now() - tInicio < 600;
      vp.classList.remove('arrastrando');
      if (esClic) {
        const r = vp.getBoundingClientRect();
        const wx = (e.clientX - r.left - view.x) / view.k, wy = (e.clientY - r.top - view.y) / view.k;
        const z = zonaEn(wx, wy);
        if (z && z.tipo === 'ruta') volarA(z);   // clic en el titulo de una ruta: vuelo hasta ella
        abrirPopup(z, e.clientX, e.clientY);
      }
      arrastre = null;
    }
    if (ptrs.size < 2) pellizco = null;
  };
  vp.addEventListener('pointerup', fin);
  vp.addEventListener('pointercancel', fin);
  vp.addEventListener('pointerleave', () => { mostrarHl(null); cerrarTarjeta(); hoverZona = null; });

  window.addEventListener('resize', () => { const k = view.k; ajustarTodo(); if (k > fitK) aplicarVista(); });
}

function cerrarTarjeta() { tarjeta.style.display = 'none'; }

// ---------------------------------------------------------------- arranque
async function iniciar() {
  const hoja = await fetch(BASE + 'hoja.json').then((r) => r.json());
  W = hoja.ancho; H = hoja.alto; TILE = hoja.tile; NIVELES = hoja.niveles;
  const [zonas, info] = await Promise.all([
    fetch(BASE + 'zonas.json').then((r) => r.json()),
    fetch(BASE + 'info.json').then((r) => r.json()),
  ]);
  ZONAS = zonas;
  INFO = info;
  for (const z of ZONAS) if (!ZONA_ID.has(z.id)) ZONA_ID.set(z.id, z);
  // el alto real de la cabecera AMUF coloca el visor justo debajo
  const cab = document.querySelector('header.top');
  const medirCab = () => document.documentElement.style.setProperty('--alto-cab', cab.offsetHeight + 'px');
  medirCab();
  window.addEventListener('resize', medirCab);
  prepararCapas();
  configurarEventos();
  prepararBusqueda();
  prepararPaneles();
  ajustarTodo();
  abrirEnCelula();
  window.muralPruebas = { medidas, view, zonaEn: (x, y) => zonaEn(x, y), volarA: (z) => volarA(z), zoomEn, ZONAS };
}

iniciar().catch((err) => {
  console.error('mural: no se pudo cargar', err);
  aviso('No se pudo cargar el mural');
});
