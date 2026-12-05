// Cadenas de las 132 rutas: datos y geometria PURAS (sin DOM; se prueban en node con una copia .mjs).
// - zonaDe(): compartimento de cada ruta (texto de localizacion + overrides con evidencia de los apuntes).
// - cadenaDe(): compuestos (pasos + 1) y flechas con su enzima y cofactores.
// - regionesNivel1/2(): regiones de la celula y del nivel 2 donde se colocan las cadenas.
// - disposicion(c, lod): geometria local de una cadena en cada nivel de detalle (centro = 0,0).
// - empaquetar(): colocacion determinista sin solapes (caja del nivel 0 y 1) por region.
// - lod(k): nivel de detalle por escala de la camara (umbrales en LOD_UMBRAL).
import { capitalizar } from "../util.js";

// ----- Utilidades de texto (locales: sin importar el DOM) -----
export function normKey(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const RELLENO = /^(no (esta |estan )?(indicad[oa]s?|especificad[oa]s?|disponible)|ninguno|ninguna|n\/?a|-+|—|sin datos?)/i;
// Campo de paso sin dato ("No indicada en el texto", "Ninguno indicado") -> ""
export function campoLimpio(texto) {
  const s = String(texto ?? "").replace(/\s*\((?:[^()]*\s)?no (?:esta |estan )?(?:indicad|especificad)[a-záéíóúñ]*(?:\s[^()]*)?\)/gi, "").replace(/\s{2,}/g, " ").trim();
  if (!s || RELLENO.test(normKey(s))) return "";
  return s;
}

// Partes de un compuesto: "DHAP y gliceraldehído-3-fosfato" -> ["DHAP", "gliceraldehído-3-fosfato"]
export function partesCompuesto(valor) {
  const s0 = campoLimpio(valor);
  if (!s0) return [];
  const s = s0.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").replace(/^[\s.;:]+|[\s.;:]+$/g, "");
  const out = [];
  for (const raw of s.split(/\s\+\s|,\s+|;\s*|\sy\s|\so\s|\s→\s/)) {
    const p = raw.trim().replace(/^[\s.;:]+|[\s.;:]+$/g, "").replace(/^(\d+|dos|tres)\s+/i, "").replace(/^mol[eé]culas?\s+de\s+/i, "");
    if (p) out.push(p);
  }
  return out;
}

// Nombre visible de un compuesto: primera parte sin parentesis (y, si hay dos, las dos).
export function nombreCompuesto(valor) {
  const partes = partesCompuesto(valor);
  if (!partes.length) return "";
  const mostrar = partes.length > 1 ? `${partes[0]} + ${partes[1]}` : partes[0];
  // capitalizar() deja tal cual los nombres que empiezan por letra griega (α-cetoglutarato): sin ella
  // toUpperCase() la convertia en la mayuscula griega Α, que se lee como una A latina
  return capitalizar(mostrar);
}

// Abrevia texto a max caracteres (con puntos suspensivos).
export function acorta(texto, max) {
  const s = String(texto ?? "");
  return s.length > max ? `${s.slice(0, Math.max(1, max - 1)).trimEnd()}…` : s;
}

// ----- Zonas (compartimento) -----
export const ZONA_OVERRIDE = {
  // Tema 17: la beta-oxidacion ocurre en la mitocondria (matriz).
  "beta-oxidacion-mitocondrial": "matriz",
  "beta-oxidacion": "matriz",
  // Tema 17: oxidacion de cadenas muy largas y alfa-oxidacion: peroxisomales.
  "oxidacion-peroxisomal-acidos-grasos-muy-largos": "peroxisoma",
  "alfa-oxidacion-acido-fitanico": "peroxisoma",
  // Tema 15: la gluconeogenesis transcurre en citoplasma.
  gluconeogenesis: "citosol",
  // Tema 14 / 18: anaplerosis con piruvato carboxilasa en la matriz.
  "anaplerosis-piruvato-carboxilasa": "matriz",
  // Tema 14: el ciclo de Krebs ocurre en la matriz.
  "ciclo-de-krebs": "matriz",
  // Tema 17: la via de las pentosas (NADPH) aporta a la lipogenesis citosolica.
  "via-pentosas-fosfato-nadph": "citosol",
  // Tema 17: fosfolipasas A2/C actuan sobre fosfolipidos de membrana plasmatica.
  "liberacion-acido-araquidonico-pla2": "plasma",
  "liberacion-acido-araquidonico-plc": "plasma",
  // Tema 17: los tromboxanos se producen en las plaquetas (fuera de la celula).
  "biosintesis-tromboxanos": "tejido",
  // Tema 19: las reacciones de la sintesis de pirimidinas (salvo la DHODH) son citosolicas.
  "ump-a-utp-ctp": "citosol",
  // Tema 20: las hormonas esteroideas se sintetizan en glandulas (tejido).
  estrogenos: "tejido",
  "eliminacion-hormonas-esteroideas": "tejido",
  // Tema 16: la DT1 es la destruccion autoinmunitaria de las celulas beta (islotes).
  "diabetes-tipo-1": "tejido",
  // Tema 20: la sintesis de colesterol es citosolica (mevalonato, escualeno); la HMG-CoA reductasa
  // esta en el retículo. Se dibuja en el citosol: su localizacion del texto menciona tejidos.
  "sintesis-colesterol": "citosol",
  // Tema 20: las hormonas esteroideas se sintetizan en corteza suprarrenal, testiculos y ovarios.
  "biosintesis-hormonas-esteroideas": "tejido",
};

const SUBCELULAR = [
  ["mem-interna", /membrana (mitocondrial )?interna|crestas|cadena transportadora/],
  ["mem-externa", /membrana (mitocondrial )?externa/],
  ["espacio-ims", /espacio intermembrana/],
  ["plasma", /membrana plasmatica|membrana de (los )?enterocitos/],
  ["matriz", /matriz|mitocondri/],
  ["peroxisoma", /peroxisom/],
  ["lisosoma", /lisosom|endosom/],
  ["reticulo", /reticulo|\brer\b|\bre liso/],
  ["nucleo", /\bnucleo\b/],
  ["citosol", /citosol|citoplasm/],
];
const TEJIDO = /higado|musculo|tejido|adiposo|rinon|sangre|plasma sanguineo|intestin|pancreas|estomago|boca|bazo|medula|cerebro|nervioso|eritrocit|retina|arteria|organismo|corteza|suprarrenal|gonada|testic|ovari|macrofag|enterocit|islotes|sistemica|piel|cristalino|sistema/;

// Zona de una ruta: override por id; despues clausulas de la localizacion; si no, tejido.
export function zonaDe(localizacion, id) {
  if (id && ZONA_OVERRIDE[id]) return ZONA_OVERRIDE[id];
  const texto = normKey(localizacion);
  if (!texto) return "sin-ubicacion";
  for (const clausula of texto.split(/;|\sy\s/).map((c) => c.trim()).filter(Boolean)) {
    for (const [zona, re] of SUBCELULAR) if (re.test(clausula)) return zona;
  }
  if (TEJIDO.test(texto)) return "tejido";
  return "sin-ubicacion";
}

export const ZONA_TITULO = {
  plasma: "Membrana plasmática",
  citosol: "Citosol",
  nucleo: "Núcleo",
  reticulo: "Retículo endoplasmático",
  peroxisoma: "Peroxisoma",
  lisosoma: "Lisosoma y endosomas",
  "mem-externa": "Membrana externa mitocondrial",
  "espacio-ims": "Espacio intermembrana",
  "mem-interna": "Membrana interna mitocondrial",
  matriz: "Matriz mitocondrial",
  tejido: "Tejidos y órganos",
  "sin-ubicacion": "Ubicación no indicada",
};

// Zonas mitocondriales: solo estas se dibujan en el nivel 2 (la membrana y la matriz).
export const ZONAS_MITO = new Set(["matriz", "mem-interna", "mem-externa", "espacio-ims"]);

// Region preferida por zona (en orden). La primera region con sitio libre gana.
export const PREFERENCIA = {
  matriz: ["matriz", "mem-int", "citosol"],
  "mem-interna": ["mem-int", "matriz", "citosol"],
  "mem-externa": ["mem-int", "matriz", "citosol"],
  "espacio-ims": ["mem-int", "matriz", "citosol"],
  citosol: ["citosol", "tejido", "plasma"],
  peroxisoma: ["citosol", "tejido"],
  lisosoma: ["citosol", "tejido"],
  "sin-ubicacion": ["citosol", "tejido"],
  nucleo: ["nucleo", "citosol"],
  reticulo: ["reticulo", "citosol"],
  plasma: ["plasma", "citosol"],
  tejido: ["tejido", "citosol"],
};

// ----- Cadena de una ruta -----
// nodos: pasos + 1 compuestos (sustrato del primer paso y producto de cada paso).
// flechas: un paso cada una (enzima, cofactores). Siempre n = pasos.length + 1 nodos.
export function cadenaDe(ruta, familia = "energia", color = "#aeb9c9") {
  const pasos = ruta.pasos ?? [];
  const nombres = [];
  const formula = (valor, i) => nombreCompuesto(valor) || `Compuesto ${i + 1}`;
  if (pasos.length) nombres.push(formula(pasos[0].sustrato, 0));
  else nombres.push(ruta.nombre || "Ruta");
  pasos.forEach((p, i) => nombres.push(formula(p.producto, i + 1)));
  const bases = [];
  if (pasos.length) bases.push(partesCompuesto(pasos[0].sustrato)[0] || "");
  else bases.push(ruta.nombre || "");
  pasos.forEach((p) => bases.push(partesCompuesto(p.producto)[0] || ""));
  // full: nombre del compuesto sin abreviar (el rotulo de la pastilla lo recorta; el globo lo muestra entero)
  const nodos = nombres.map((nombre, i) => ({ nombre, base: bases[i], i, full: nombre }));
  const flechas = pasos.map((p, i) => {
    const enzima = campoLimpio(p.enzima);
    const cofRaw = campoLimpio(p.cofactores);
    const cof = String(p.cofactores ?? "");
    const chips = [];
    if (/\bATP\b/.test(cof)) chips.push("ATP");
    if (/NADPH/.test(cof)) chips.push("NADPH");
    else if (/NADH/.test(cof)) chips.push("NADH");
    if (/FADH/.test(cof)) chips.push("FADH₂");
    return { enzima, chips, nota: campoLimpio(p.nota), cof: cofRaw, paso: i + 1 };
  });
  const enzimas = new Set(flechas.map((f) => f.enzima).filter(Boolean));
  return {
    id: ruta.id,
    nombre: ruta.nombre,
    familia,
    color,
    zona: zonaDe(ruta.localizacion, ruta.id),
    localizacion: ruta.localizacion || "",
    nodos,
    flechas,
    n: nodos.length,
    enzimas: enzimas.size,
    regulacion: ruta.regulacionClasif ?? { activa: [], inhibe: [] },
    pasos: pasos.length,
    tema: ruta.tema ?? "",
  };
}

// ----- Escala y nivel de detalle -----
// Umbrales de escala (k de la camara): LOD0 < 1,5 <= LOD1 < 2,0 <= LOD2 < 2,6 <= LOD3.
export const LOD_UMBRAL = [1.5, 2.0, 2.6];
// Funcion pura y monotona: a mayor zoom, mayor nivel de detalle (0..3).
export function lod(k) {
  if (!(k > 0)) return 0;
  if (k < LOD_UMBRAL[0]) return 0;
  if (k < LOD_UMBRAL[1]) return 1;
  if (k < LOD_UMBRAL[2]) return 2;
  return 3;
}

// Tamano de fuente en unidades de mundo por nivel. Texto solo si FS * k >= 11,5 px.
export const FS = [16.5, 9, 6.2, 6.2];
export const MIN_PX = 11.5;
const CW = 0.56;   // ancho medio de un caracter en fraccion del tamano de fuente
export function anchoTexto(texto, fs) { return String(texto).length * CW * fs; }
export function textoVisible(nivel, k) { return FS[nivel] * k >= MIN_PX; }

// Geometria local (centro 0,0) de la cadena en un nivel de detalle.
// Devuelve { nodos:[{x,y,w,h,t,i}], flechas:[{x1,y1,x2,y2,e,chips,i}], titulo:{x,y,t}, caja:{x0,y0,x1,y1} }
export function disposicion(c, nivel, { clave = false } = {}) {
  const n = c.n;
  if (nivel === 0) {
    // Marco de nodos: origen arriba a la izquierda; la caja incluye 4 u. de margen y la etiqueta.
    const cols = Math.min(n, 12), filas = Math.ceil(n / 12), p = 9;
    const nodos = c.nodos.map((nd, i) => ({ x: (i % 12) * p, y: Math.floor(i / 12) * 11, w: 4, h: 4, i }));
    const flechas = nodos.slice(1).map((b, j) => ({ x1: nodos[j].x, y1: nodos[j].y, x2: b.x, y2: b.y, i: j }));
    const W = (cols - 1) * p, H = (filas - 1) * 11;
    const caja = { x0: -4, y0: -4, x1: W + 4, y1: H + 4 };
    let etiq = null;
    if (clave) {
      const t = acorta(c.nombre, 18);
      const ex = W / 2, tw = anchoTexto(t, FS[0]);
      etiq = { x: ex, y: H + 12, t };
      caja.x0 = Math.min(caja.x0, ex - tw / 2 - 2);
      caja.x1 = Math.max(caja.x1, ex + tw / 2 + 2);
      caja.y1 = H + 16;
    }
    return centrar(nodos, flechas, etiq, caja);
  }
  if (nivel === 1) {
    // Titulo (nombre truncado + enzimas) y fila de compuestos: 8 por fila, paso 15 u.
    const cols = Math.min(n, 8), filas = Math.ceil(n / 8), p = 13;
    const titulo = (c.clave && NOMBRE_CORTO[c.id] || acorta(c.nombre, 13)) + (c.enzimas ? ` · ${c.enzimas}` : "");
    const tw = anchoTexto(titulo, FS[1]);
    const ancho = Math.max(cols * p + 4, tw + 6);
    const alto = 11 + filas * p + 2;
    const x0 = -ancho / 2, y0 = -alto / 2;
    const nodos = c.nodos.map((nd, i) => ({ x: x0 + 6 + (i % 8) * p, y: y0 + 13 + Math.floor(i / 8) * p, w: 6, h: 6, i }));
    const flechas = nodos.slice(1).map((b, j) => ({ x1: nodos[j].x, y1: nodos[j].y, x2: b.x, y2: b.y, i: j }));
    return centrar(nodos, flechas, { x: 0, y: y0 + 8, t: titulo }, { x0, y0, x1: x0 + ancho, y1: y0 + alto }, { nodeOff: 3 });
  }
  // Niveles 2 y 3: cadena en filas de tarjetas (nivel 3: imagen + nombre; nivel 2: pastillas).
  if (nivel === 2) return disposicionPastillas(c);
  return disposicionTarjetas(c);
}

// Centra la geometria local: traslada nodos, flechas y etiquetas para que la caja quede centrada.
function centrar(nodos, flechas, etiq, caja, opt = {}) {
  const cx = (caja.x0 + caja.x1) / 2, cy = (caja.y0 + caja.y1) / 2;
  const off = opt.nodeOff ?? 0;
  const N = nodos.map((nd) => ({ ...nd, x: nd.x - cx, y: nd.y - cy }));
  const F = flechas.map((f) => ({ ...f, x1: f.x1 - cx, y1: f.y1 - cy, x2: f.x2 - cx, y2: f.y2 - cy }));
  // nodos LOD1 usan la posicion de su centro; off se aplica al dibujar (radio)
  void off;
  return {
    nodos: N,
    flechas: F,
    titulo: etiq ? { x: etiq.x - cx, y: etiq.y - cy, t: etiq.t } : null,
    caja: { x0: caja.x0 - cx, y0: caja.y0 - cy, x1: caja.x1 - cx, y1: caja.y1 - cy },
  };
}

function disposicionPastillas(c) {
  const fs = FS[2];
  const maxAncho = 170;
  const nodos = [];
  const flechas = [];
  let x = 0, y = 0, fila = 0;
  const filas = [];
  // Flujo: cada pastilla con su numero de paso; el hueco entre pastillas guarda el enzima
  c.nodos.forEach((nd, i) => {
    const t = `${i + 1}. ${acorta(nd.nombre, 18)}`;
    const w = anchoTexto(t, fs) + 8;
    const gap = i === 0 ? 0 : (c.flechas[i - 1].chips.length ? 30 : 16);
    if (i > 0 && x + gap + w > maxAncho) {
      fila++;
      x = 0;
      y = fila * 26;
      filas.push(fila);
    } else if (i > 0) {
      x += gap;
    }
    nodos.push({ x, y, w, h: 12, t, i });
    x += w;
  });
  for (let i = 1; i < nodos.length; i++) {
    const a = nodos[i - 1], b = nodos[i];
    const mismaFila = a.y === b.y;
    if (mismaFila) flechas.push({ x1: a.x + a.w, y1: a.y + 6, x2: b.x, y2: b.y + 6, e: c.flechas[i - 1].enzima, chips: c.flechas[i - 1].chips, i: i - 1 });
    else flechas.push({ x1: a.x + a.w / 2, y1: a.y + 12, x2: b.x + b.w / 2, y2: b.y, e: c.flechas[i - 1].enzima, chips: c.flechas[i - 1].chips, i: i - 1, salto: true });
  }
  const xs = nodos.map((nd) => [nd.x, nd.x + nd.w]).flat();
  const ys = nodos.map((nd) => [nd.y, nd.y + nd.h]).flat();
  const x0 = Math.min(...xs) - 4, x1 = Math.max(...xs) + 4;
  const y0 = -18, y1 = Math.max(...ys) + 4;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return {
    nodos: nodos.map((nd) => ({ ...nd, x: nd.x - cx, y: nd.y - cy })),
    flechas: flechas.map((f) => ({ ...f, x1: f.x1 - cx, y1: f.y1 - cy, x2: f.x2 - cx, y2: f.y2 - cy })),
    titulo: { x: x0 - cx + 4, y: -12 - cy, t: acorta(c.nombre, 30) },
    caja: { x0: x0 - cx, y0: y0 - cy, x1: x1 - cx, y1: y1 - cy },
  };
}

// Nivel 3: tarjetas de estructura (imagen 40 u.) con el nombre debajo y la enzima sobre la flecha.
export const TARJETA = { lado: 40, paso: 64, fila: 86, cols: 5 };
function disposicionTarjetas(c) {
  const { lado, paso, fila, cols } = TARJETA;
  const n = c.n;
  const nodos = [];
  const flechas = [];
  for (let i = 0; i < n; i++) {
    const col = i % cols, r = Math.floor(i / cols);
    nodos.push({ x: col * paso, y: r * fila + 14, w: lado, h: lado, t: acorta(c.nodos[i].nombre, 24), i });
  }
  for (let i = 1; i < n; i++) {
    const a = nodos[i - 1], b = nodos[i];
    const mismaFila = a.y === b.y;
    const f = c.flechas[i - 1];
    if (mismaFila) flechas.push({ x1: a.x + lado + 3, y1: a.y + lado / 2, x2: b.x - 3, y2: b.y + lado / 2, e: f.enzima, chips: f.chips, i: i - 1 });
    else flechas.push({ x1: a.x + lado / 2, y1: a.y + lado + 16, x2: b.x + lado / 2, y2: b.y - 2, e: f.enzima, chips: f.chips, i: i - 1, salto: true });
  }
  const filas = Math.ceil(n / cols);
  const ancho = Math.min(n, cols) * paso - (paso - lado);
  const alto = filas * fila + 4;
  const x0 = 0, y0 = 0;
  const cx = (x0 + ancho) / 2, cy = (y0 + alto) / 2 + 12;
  return {
    nodos: nodos.map((nd) => ({ ...nd, x: nd.x - cx, y: nd.y - cy })),
    flechas: flechas.map((f) => ({ ...f, x1: f.x1 - cx, y1: f.y1 - cy, x2: f.x2 - cx, y2: f.y2 - cy })),
    titulo: { x: -cx, y: -cy - 14, t: acorta(c.nombre, 40) },
    caja: { x0: -cx - 4, y0: -cy - 26, x1: ancho - cx + 4, y1: alto - cy + 4 },
  };
}

// Caja (local) de una cadena en un nivel. Para empaquetar: caja de los niveles 0 y 1 (la mayor).
export function cajaNivel(c, nivel) { return disposicion(c, nivel, { clave: c.clave }).caja; }
export function cajaEmpaquetado(c) {
  // Caja simetrica (centrada en el origen) que contiene los niveles 0 y 1: su centro es el ancla.
  const a = disposicion(c, 0, { clave: c.clave }).caja;
  const b = disposicion(c, 1).caja;
  const hw = Math.max(-a.x0, a.x1, -b.x0, b.x1);
  const hh = Math.max(-a.y0, a.y1, -b.y0, b.y1);
  return { x0: -hw, y0: -hh, x1: hw, y1: hh };
}

// ----- Regiones y colocacion -----
// Membranas y contornos de la celula (coordenadas de mundo 1200 x 800; ver mapa-escenas.js).
export const MITO = { cx: 600, cy: 400, rx: 330, ry: 185 };     // membrana externa (contorno)
export const MATRIZ = { cx: 600, cy: 400, rx: 280, ry: 152 };   // interior de la membrana interna
export const NUCLEO = { cx: 250, cy: 600, rx: 120, ry: 78 };
export const RETICULO = { cx: 1000, cy: 610, rx: 140, ry: 84 };
const CELULA = { x0: 40, y0: 40, x1: 1160, y1: 760, r: 170 };

function enElipse(e, x, y, s = 1) {
  const dx = (x - e.cx) / (e.rx * s), dy = (y - e.cy) / (e.ry * s);
  return dx * dx + dy * dy <= 1;
}
function enCelula(x, y) {
  if (x < CELULA.x0 || x > CELULA.x1 || y < CELULA.y0 || y > CELULA.y1) return false;
  const r = CELULA.r;
  const cxs = [CELULA.x0 + r, CELULA.x1 - r], cys = [CELULA.y0 + r, CELULA.y1 - r];
  if (x < cxs[0] && y < cys[0]) return (x - cxs[0]) ** 2 + (y - cys[0]) ** 2 <= r * r;
  if (x > cxs[1] && y < cys[0]) return (x - cxs[1]) ** 2 + (y - cys[0]) ** 2 <= r * r;
  if (x < cxs[0] && y > cys[1]) return (x - cxs[0]) ** 2 + (y - cys[1]) ** 2 <= r * r;
  if (x > cxs[1] && y > cys[1]) return (x - cxs[1]) ** 2 + (y - cys[1]) ** 2 <= r * r;
  return true;
}

const enRect = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

// Rotulos del arte y del mapa que no pueden quedar tapados (cajas de mundo).
export const RESERVA_NIVEL1 = [
  { x0: 528, y0: 44, x1: 672, y1: 72 },    // "Membrana plasmática"
  { x0: 540, y0: 750, x1: 660, y1: 774 },  // "Citoplasma"
  { x0: 446, y0: 610, x1: 754, y1: 652 },  // pildora "Mitocondria · ver zoom"
  { x0: 196, y0: 500, x1: 304, y1: 520 },  // "Núcleo"
  { x0: 880, y0: 498, x1: 1120, y1: 516 }, // "Retículo endoplasmático"
  { x0: 56, y0: 684, x1: 340, y1: 702 },   // "Tejidos y órganos"
];

// Regiones de la celula (nivel 1). dentro(x,y) es la pertenencia; caja acota la busqueda.
export function regionesNivel1() {
  const reserva = RESERVA_NIVEL1;
  const libre = (x, y) => !reserva.some((r) => enRect(r, x, y));
  return [
    { id: "matriz", caja: { x0: 330, y0: 300, x1: 870, y1: 500 },
      dentro: (x, y) => enElipse(MATRIZ, x, y) && y >= 300 && y <= 500 && libre(x, y) },
    { id: "mem-int", caja: { x0: 330, y0: 240, x1: 870, y1: 560 },
      dentro: (x, y) => enElipse(MATRIZ, x, y) && (y < 300 || y > 500) && libre(x, y) },
    { id: "plasma", caja: { x0: CELULA.x0, y0: CELULA.y0 + 4, x1: CELULA.x1, y1: 120 },
      dentro: (x, y) => enCelula(x, y) && y >= 44 && y <= 120 && libre(x, y) },
    { id: "nucleo", caja: { x0: NUCLEO.cx - NUCLEO.rx, y0: NUCLEO.cy - NUCLEO.ry, x1: NUCLEO.cx + NUCLEO.rx, y1: NUCLEO.cy + NUCLEO.ry },
      dentro: (x, y) => enElipse(NUCLEO, x, y) && libre(x, y) },
    { id: "reticulo", caja: { x0: RETICULO.cx - RETICULO.rx, y0: RETICULO.cy - RETICULO.ry, x1: RETICULO.cx + RETICULO.rx, y1: RETICULO.cy + RETICULO.ry },
      dentro: (x, y) => enElipse(RETICULO, x, y) && libre(x, y) },
    { id: "tejido", caja: { x0: CELULA.x0, y0: 684, x1: CELULA.x1, y1: 756 },
      dentro: (x, y) => enCelula(x, y) && y >= 684 && y <= 756 && !enElipse(RETICULO, x, y, 1.02) && !enElipse(MITO, x, y, 1.06) && libre(x, y) },
    { id: "citosol", caja: { x0: CELULA.x0, y0: 104, x1: CELULA.x1, y1: 696 },
      dentro: (x, y) => enCelula(x, y) && y >= 104 && y <= 696 && !enElipse(MITO, x, y, 1.06) && !enElipse(NUCLEO, x, y, 1.05) && !enElipse(RETICULO, x, y, 1.05) && libre(x, y) },
  ];
}

// Regiones del nivel 2 (membrana y matriz). Las cajas de los complejos y rotulos son reservas.
export function regionesNivel2(extra = []) {
  const reserva = [
    ...extra,
    { x0: 30, y0: 160, x1: 130, y1: 180 },     // "Citosol"
    { x0: 980, y0: 224, x1: 1170, y1: 244 },   // "Membrana externa"
    { x0: 30, y0: 494, x1: 230, y1: 516 },     // "Matriz mitocondrial"
    { x0: 690, y0: 214, x1: 830, y1: 266 },    // citocromo c (espacio intermembrana)
  ];
  const libre = (x, y) => !reserva.some((r) => enRect(r, x, y));
  return [
    { id: "mem-int", caja: { x0: 30, y0: 296, x1: 1170, y1: 336 }, dentro: (x, y) => x >= 30 && x <= 1170 && y >= 296 && y <= 336 && libre(x, y) },
    { id: "matriz", caja: { x0: 30, y0: 336, x1: 1170, y1: 780 }, dentro: (x, y) => x >= 30 && x <= 1170 && y >= 336 && y <= 780 && libre(x, y) },
    { id: "espacio", caja: { x0: 30, y0: 208, x1: 1170, y1: 236 }, dentro: (x, y) => x >= 30 && x <= 1170 && y >= 208 && y <= 236 && libre(x, y) },
  ];
}

// Preferencias por zona en el nivel 2 (solo cadenas mitocondriales).
export const PREFERENCIA2 = {
  matriz: ["matriz", "mem-int"],
  "mem-interna": ["mem-int", "matriz"],
  "mem-externa": ["espacio", "mem-int"],
  "espacio-ims": ["espacio", "mem-int", "matriz"],
};

// Colocacion determinista (orden: caja mayor primero, luego id). Devuelve Map id -> {x,y,region}
// y la lista de no colocadas. Rejilla de busqueda: paso `paso` unidades (la caja se mantiene dentro de la region).
export function empaquetar(items, regiones, prefer, { paso = 4, holgura = 2, bloqueos = [] } = {}) {
  const porId = new Map(regiones.map((r) => [r.id, r]));
  const colocadas = new Map();
  const ocupadas = [];
  const orden = [...items].sort((a, b) => b.area - a.area || (a.id < b.id ? -1 : 1));
  const sin = [];
  for (const it of orden) {
    const { w, h } = it;
    let hecho = false;
    for (const rid of prefer(it)) {
      const reg = porId.get(rid);
      if (!reg) continue;
      const c = reg.caja;
      const hw = w / 2 + holgura, hh = h / 2 + holgura;
      const xs0 = Math.ceil((c.x0 + hw) / paso) * paso;
      const ys0 = Math.ceil((c.y0 + hh) / paso) * paso;
      for (let y = ys0; y <= c.y1 - hh && !hecho; y += paso) {
        for (let x = xs0; x <= c.x1 - hw; x += paso) {
          if (!dentroCaja(reg, x, y, hw, hh)) continue;
          // La caja entera no puede pisar un bloqueo (complejos, rotulos de la escena)
          if (bloqueos.some((r) => x - hw < r.x1 + holgura && x + hw > r.x0 - holgura && y - hh < r.y1 + holgura && y + hh > r.y0 - holgura)) continue;
          const bloquea = ocupadas.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 + holgura && Math.abs(o.y - y) < (o.h + h) / 2 + holgura);
          if (bloquea) continue;
          colocadas.set(it.id, { x, y, region: rid });
          ocupadas.push({ x, y, w, h });
          hecho = true;
          break;
        }
      }
      if (hecho) break;
    }
    if (!hecho) sin.push(it.id);
  }
  return { colocadas, sin };
}

// Comprueba las 4 esquinas y el centro de la caja con la pertenencia de la region.
function dentroCaja(reg, x, y, hw, hh) {
  const pts = [[x - hw, y - hh], [x + hw, y - hh], [x - hw, y + hh], [x + hw, y + hh], [x, y - hh], [x, y + hh], [x - hw, y], [x + hw, y]];
  return pts.every(([px, py]) => reg.dentro(px, py));
}

// Preferencias de un item (zona de la cadena) para el nivel 1 y el nivel 2.
export function preferenciaNivel1(zona) { return PREFERENCIA[zona] ?? PREFERENCIA["sin-ubicacion"]; }
export function preferenciaNivel2(zona) { return PREFERENCIA2[zona] ?? []; }

// Distancia de un metabolito a un compuesto de la cadena: coincidencia de la palabra clave.
export function clave(texto) {
  const palabras = normKey(texto).replace(/[()]/g, " ").split(/[^a-z0-9ñ+-]+/).filter((p) => p.length >= 4);
  return palabras[0] ?? normKey(texto);
}

// Rutas que se nombran en el mapa (las de los nodos de la celula en la version anterior).
export const CLAVE_RUTAS = new Set([
  "glucolisis", "transaminacion", "purinas-de-novo-imp", "pirimidinas-de-novo-ump", "biosintesis-aminoacidos",
  "ciclo-urea", "activacion-acidos-grasos", "sintesis-palmitato-acido-graso-sintasa", "sintesis-colesterol",
  "biosintesis-hormonas-esteroideas", "descarboxilacion-oxidativa-piruvato", "beta-oxidacion-mitocondrial",
  "ciclo-krebs", "fosforilacion-oxidativa", "cadena-respiratoria",
]);

// Nombre corto y completo (sin puntos suspensivos) de las cadenas con rotulo en la vista general.
export const NOMBRE_CORTO = {
  glucolisis: "Glucólisis",
  transaminacion: "Transaminación",
  "purinas-de-novo-imp": "Purinas",
  "pirimidinas-de-novo-ump": "Pirimidinas",
  "biosintesis-aminoacidos": "Aminoácidos",
  "ciclo-urea": "Ciclo de la urea",
  "activacion-acidos-grasos": "Ácidos grasos",
  "sintesis-palmitato-acido-graso-sintasa": "Síntesis de lípidos",
  "sintesis-colesterol": "Colesterol",
  "biosintesis-hormonas-esteroideas": "Hormonas esteroideas",
  "descarboxilacion-oxidativa-piruvato": "Piruvato",
  "beta-oxidacion-mitocondrial": "β-oxidación",
  "ciclo-krebs": "Ciclo de Krebs",
  "fosforilacion-oxidativa": "Fosforilación oxidativa",
  "cadena-respiratoria": "Cadena respiratoria",
};

// Conexiones visibles en reposo (las demas solo al seleccionar una cadena). Pares que existen en data/relaciones.json.
export const PRINCIPALES = [
  ["glucolisis", "descarboxilacion-oxidativa-piruvato"],
  ["descarboxilacion-oxidativa-piruvato", "ciclo-krebs"],
  ["beta-oxidacion-mitocondrial", "ciclo-krebs"],
  ["activacion-acidos-grasos", "beta-oxidacion-mitocondrial"],
  ["ciclo-krebs", "cadena-respiratoria"],
  ["cadena-respiratoria", "fosforilacion-oxidativa"],
  ["ciclo-krebs", "transaminacion"],
  ["biosintesis-aminoacidos", "ciclo-urea"],
  ["ciclo-urea", "ciclo-krebs"],
  ["purinas-de-novo-imp", "pirimidinas-de-novo-ump"],
  ["sintesis-colesterol", "biosintesis-hormonas-esteroideas"],
];
const CLAVES_PRINCIPALES = new Set(PRINCIPALES.map(([a, b]) => [a, b].sort().join("|")));
export function esPrincipal(de, a) { return CLAVES_PRINCIPALES.has([de, a].sort().join("|")); }

// Resolucion de niveles por foco + contexto (pura).
// items: [{ id, sel, cajaDe(nivel) -> {x0,y0,x1,y1} en mundo }]. nivel: nivel de detalle de la camara.
// - Base: cada cadena reserva su caja de nivel 0 (sin etiqueta de nivel) o 1; las cajas de base no se solapan
//   entre si (empaquetado). Solo se expande a un nivel mayor si cabe en el hueco libre.
// - Foco: la cadena seleccionada va a su nivel pedido; las vecinas cuya caja de base pisa la suya se ocultan.
// Devuelve { niveles: Map id -> nivel, ocultas: Set id }.
export function resolverNiveles(items, nivel, margen = 2) {
  const base = nivel >= 1 ? 1 : 0;
  const solapa = (a, b) => a.x0 < b.x1 + margen && b.x0 < a.x1 + margen && a.y0 < b.y1 + margen && b.y0 < a.y1 + margen;
  const orden = [...items].sort((a, b) => (b.sel - a.sel) || (b.clave - a.clave) || (a.id < b.id ? -1 : 1));
  const niveles = new Map();
  const cajas = new Map();
  const ocultas = new Set();
  for (const it of orden) { niveles.set(it.id, base); cajas.set(it.id, it.cajaDe(base)); }
  const foco = orden.find((it) => it.sel);
  if (foco) {
    const n = nivel;
    niveles.set(foco.id, n);
    cajas.set(foco.id, foco.cajaDe(n));
    for (const it of orden) {
      if (it === foco) continue;
      if (solapa(cajas.get(it.id), cajas.get(foco.id))) { ocultas.add(it.id); cajas.delete(it.id); }
    }
  }
  for (const it of orden) {
    if (ocultas.has(it.id) || (foco && it === foco) || nivel <= base) continue;
    for (let n = nivel; n > base; n--) {
      const c = it.cajaDe(n);
      let libre = true;
      for (const [id, b] of cajas) if (id !== it.id && solapa(b, c)) { libre = false; break; }
      if (libre) { niveles.set(it.id, n); cajas.set(it.id, c); break; }
    }
  }
  return { niveles, ocultas };
}

// Modelo de cadenas: cadenas, colocacion (niveles 1 y 2), relaciones entre cadenas con su punto de union.
// rutas: modelo.rutas (con familia y regulacionClasif); relaciones: data/relaciones.json.
export function construirCadenas({ rutas, relaciones, colorFamilia = () => "#aeb9c9", reservas2 = [] }) {
  const lista = rutas.map((r) => {
    const c = cadenaDe(r, r.familia, colorFamilia(r.familia));
    c.clave = CLAVE_RUTAS.has(r.id);
    return c;
  });
  const porId = new Map(lista.map((c) => [c.id, c]));
  const itemsDe = (conjunto) => conjunto.map((c) => {
    const b = cajaEmpaquetado(c);
    return { id: c.id, w: b.x1 - b.x0, h: b.y1 - b.y0, area: (b.x1 - b.x0) * (b.y1 - b.y0), zona: c.zona };
  });
  const r1 = empaquetar(itemsDe(lista), regionesNivel1(), (it) => preferenciaNivel1(it.zona));
  const mito = lista.filter((c) => ZONAS_MITO.has(c.zona));
  const r2 = empaquetar(itemsDe(mito), regionesNivel2(reservas2), (it) => preferenciaNivel2(it.zona), { bloqueos: reservas2 });
  const rels = relaciones
    .filter((e) => porId.has(e.de) && porId.has(e.a) && e.de !== e.a)
    .map((e, i) => ({ i, de: e.de, a: e.a, metabolito: e.metabolito || "", tipo: e.tipo || "" }));
  return { lista, porId, pos1: r1.colocadas, sin1: r1.sin, pos2: r2.colocadas, sin2: r2.sin, relaciones: rels };
}

// Punto (local a la cadena) de union de una relacion: compuesto que nombra el metabolito, si lo hay.
export function nodoDeMetabolito(c, metabolito) {
  const k = normKey(clave(metabolito));
  if (!k) return -1;
  return c.nodos.findIndex((nd) => normKey(nd.base || nd.nombre).includes(k));
}

// Imagen de un compuesto: assets/mol/<cid>.png (quimica.json) o imagen local del manifiesto.
export function imagenDe(base, quimica = {}, manifiesto = {}) {
  const k = normKey(base);
  if (!k) return null;
  const hit = quimica[k];
  if (hit && typeof hit === "object" && hit.cid) return `assets/mol/${hit.cid}.png`;
  const extra = manifiesto?.items?.[k];
  if (extra?.file) return extra.file;
  return null;
}
