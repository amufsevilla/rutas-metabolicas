// Cadenas de las 132 rutas: datos y geometria PURAS (sin DOM; se prueban en node con una copia .mjs).
// - zonaDe(): compartimento de cada ruta (texto de localizacion + overrides con evidencia de los apuntes).
// - cadenaDe(): compuestos (pasos + 1) y flechas con su enzima y cofactores.
// - regionesNivel1/2(): regiones de la celula y del nivel 2 donde se colocan las cadenas.
// - geometriaCadena(c): geometria FIJA de una cadena en unidades de mundo (no depende del zoom).
// - empaquetar(): colocacion determinista sin solapes (caja fija de cada cadena) por region.
// - TIERS / bandasDetalle(d): niveles de detalle segun el espaciado en pantalla d = s * k.
import { capitalizar } from "../util.js";
import { TAXONOMIA, ubicacionDe } from "./ubicaciones.js";
import { CAJA_COMPARTIMENTO, dentroCompartimento, cajasEtiquetas, anclaFantasma, CELULA, BANDA, BANDA_ZONAS, FRANJA_PM } from "./organulos.js";
import { ESCENA_MITOCONDRIA } from "./mapa-escenas.js";

// ----- Utilidades de texto (locales: sin importar el DOM) -----
// Funciones puras de texto: se memorizan (los mismos textos se normalizan una y otra vez al armar las cadenas)
const MEMO_MAX = 20000;
const memoNormKey = new Map();
export function normKey(valor) {
  const clave = String(valor ?? "");
  let r = memoNormKey.get(clave);
  if (r === undefined) {
    r = clave.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    if (memoNormKey.size < MEMO_MAX) memoNormKey.set(clave, r);
  }
  return r;
}

const RELLENO = /^(no (esta |estan )?(indicad[oa]s?|especificad[oa]s?|disponible)|ninguno|ninguna|n\/?a|-+|—|sin datos?)/i;
const memoCampo = new Map();
// Campo de paso sin dato ("No indicada en el texto", "Ninguno indicado") -> ""
export function campoLimpio(texto) {
  const clave = String(texto ?? "");
  let r = memoCampo.get(clave);
  if (r !== undefined) return r;
  const s = clave.replace(/\s*\((?:[^()]*\s)?no (?:esta |estan )?(?:indicad|especificad)[a-záéíóúñ]*(?:\s[^()]*)?\)/gi, "").replace(/\s{2,}/g, " ").trim();
  r = !s || RELLENO.test(normKey(s)) ? "" : s;
  if (memoCampo.size < MEMO_MAX) memoCampo.set(clave, r);
  return r;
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
// Compartimento primario de cada ruta: tabla ubicaciones.js (con evidencia de los apuntes o 'estandar').
// La cadena se coloca dentro de su primario; las secundarias se marcan con un fantasma (cadenas-capa.js).
export function zonaDe(_localizacion, id) { return ubicacionDe(id).primaria; }

export const ZONA_TITULO = Object.fromEntries(TAXONOMIA.map((t) => [t.id, t.nombre]));

// Zonas mitocondriales: solo estas se dibujan en el nivel 2 (membrana y matriz).
export const ZONAS_MITO = new Set(["mitocondria-matriz", "mitocondria-membrana-interna", "mitocondria-membrana-externa", "mitocondria-espacio-intermembrana"]);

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
    secundarias: ubicacionDe(ruta.id).secundarias,
    evidencia: ubicacionDe(ruta.id).evidencia,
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

// ----- Geometria fija de cada cadena y niveles de detalle por zoom -----
// Cada cadena tiene UNA geometria en unidades de mundo que no cambia con el zoom: sus compuestos en filas
// de hasta FILA_MAX, con espaciado s (espaciado()). El zoom solo cambia el detalle que se dibuja, segun el
// espaciado en pantalla d = s * k de cada cadena (TIERS), con fundido cruzado (bandasDetalle).
export const S_MAX = 12;          // espaciado de detalle maximo (uds. de mundo): solo decide los niveles de zoom
export const FILA_MAX = 12;        // compuestos por fila; la fila siguiente vuelve a la izquierda (como el nivel 3)
const FILA_DETALLE = 5;            // compuestos por fila del calculo de detalle (niveles de zoom)
const PIE = 8;                    // semialto del pie de cada compuesto (uds.): punto y margen
const BANDA_TIT = 14;             // franja superior de cada cadena para su titulo (uds.)
const PASO_FILA = 14;             // separacion vertical entre filas de compuestos (uds.)
const SX_MAX = 1e9;               // separacion horizontal: sin tope (la cadena llena su ranura estirada)
const LLENO = 0.9;                // fraccion del ancho de la ranura que ocupan los compuestos (con su pie)
const LLENO_ALTO = 0.9;           // fraccion del alto de la ranura que ocupa el contenido (titulo, filas y pies)
// Ranuras: caja de cada cadena (uds. de mundo) por region y clase de tamano (A: <=4 compuestos, B: 5-7, C: >=8).
// El ancho W es la ranura de partida; en una fila, los tramos libres se reparten y la cadena usa su ancho real.
// H es la referencia del espaciado de detalle (espaciadoDetalle); el alto real sale de alturaCadena().
export const RANURA = {
  citosol: { H: 34, W: { A: 72, B: 84, C: 96 }, gap: 2 },
  membrana: { H: 48, W: { A: 64, B: 64, C: 64 }, gap: 6 },
  banda: { H: 40, W: { A: 76, B: 84, C: 96 }, gap: 6 },
  organulo: { H: 34, W: { A: 56, B: 64, C: 72 }, gap: 4 },
};
export const claseDe = (n) => (n <= 4 ? "A" : n <= 7 ? "B" : "C");
const filasDe = (c) => Math.ceil(c.n / FILA_MAX);
export function regionRanura(zona) {
  if (zona === "citosol") return "citosol";
  if (zona === "membrana-plasmatica") return "membrana";
  if (zona === "extracelular" || zona === "tejidos" || zona === "sin-ubicacion") return "banda";
  return "organulo";
}
// Familias del citosol en el orden de la cuadricula (bloques contiguos) y sus rotulos
export const ORDEN_FAMILIAS = ["carbohidratos", "lipidos", "proteinas", "nucleotidos", "colesterol", "energia", "hormonas"];
export const NOMBRE_FAMILIA = {
  carbohidratos: "Carbohidratos", lipidos: "Lípidos", proteinas: "Proteínas", nucleotidos: "Nucleótidos",
  colesterol: "Colesterol", energia: "Energía y general", hormonas: "Hormonas esteroideas",
};
const ALTURA_ROTULO = 10;         // franja sobre una fila para el rotulo de familia
// Niveles de detalle: umbral de d (px) y nombre para el indicador de zoom.
export const TIERS = [
  { d: 0, nombre: "Orgánulos" },     // 0: solo la marca de cada cadena (organulos en primer plano)
  { d: 1.5, nombre: "Rutas" },       // 1: compuestos como puntos y linea de la ruta
  { d: 9, nombre: "Rutas" },         // 2: numero de pasos de la cadena
  { d: 13, nombre: "Rutas" },        // 3: titulos de las cadenas clave
  { d: 18, nombre: "Rutas" },        // 4: titulos de todas las cadenas
  { d: 24, nombre: "Pasos" },        // 5: numeros de paso y pastillas cortas
  { d: 40, nombre: "Compuestos" },   // 6: nombres completos y enzimas sobre las flechas
  { d: 70, nombre: "Estructuras" },  // 7: estructuras y cofactores
  { d: 110, nombre: "Estructuras" }, // 8: insignias de regulacion y enlace a la ruta
];
// Fundido cruzado: cada nivel crece y decrece en un 10 % del tramo a cada lado de su umbral (suave).
const rampa = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Opacidad (0..1) de cada nivel para un espaciado en pantalla d (px). Solo un nivel pleno a la vez salvo en el fundido.
export function bandasDetalle(d) {
  return TIERS.map((t, i) => {
    const lo = t.d;
    const hi = TIERS[i + 1] ? TIERS[i + 1].d : Infinity;
    const wl = i === 0 ? 0 : 0.1 * (lo - TIERS[i - 1].d);
    const subida = i === 0 ? 1 : rampa(d, lo - wl, lo + wl);
    const bajada = Number.isFinite(hi) ? rampa(d, hi - 0.1 * (hi - lo), hi + 0.1 * (hi - lo)) : 0;
    return subida * (1 - bajada);
  });
}
// Nivel dominante (indice) para un espaciado d: el de mayor opacidad.
export function nivelDominante(d) {
  const a = bandasDetalle(d);
  let best = 0;
  a.forEach((v, i) => { if (v >= a[best]) best = i; });
  return best;
}

// Ancho medio de un caracter (fraccion del tamano de fuente); estimacion para rotulos y pastillas
const CW = 0.56;
export function anchoTexto(texto, fs) { return String(texto).length * CW * fs; }

// Espaciado de detalle (uds. de mundo): decide los niveles de zoom (TIERS). Igual que antes: mayor que quepa en la
// ranura de referencia (y no mas de S_MAX). No es el espaciado real de los compuestos (ver geometriaCadena.sx).
export function espaciado(c) {
  const R = ranuraDe(c);
  const ref = RANURA[regionRanura(c.zona)];
  // Mismo calculo que antes del rediseño de filas (5 por fila): los niveles de zoom no cambian
  const cols = Math.min(c.n, FILA_DETALLE), filas = Math.ceil(c.n / FILA_DETALLE);
  return Math.min(S_MAX, (R.W - 16) / Math.max(1, cols - 1), (0.8 * ref.H - 4) / ((filas - 1) * 1.4 + 1.2));
}
// Alto de una cadena (uds.): franja del titulo, filas de compuestos y pies; la ranura es su alto / LLENO_ALTO.
export function alturaCadena(c) {
  const minimo = RANURA.citosol.H;   // una fila de compuestos cabe en la altura de referencia (todas las regiones)
  return Math.max(minimo, Math.ceil((BANDA_TIT + (filasDe(c) - 1) * PASO_FILA + 2 * PIE) / LLENO_ALTO));
}
// Ranura de la cadena (region y clase de tamano): { H, gap, W } en uds. de mundo.
export function ranuraDe(c) {
  const r = RANURA[regionRanura(c.zona)];
  // Una cadena de un solo compuesto ocupa una ranura estrecha (su caja es el propio compuesto)
  return { H: alturaCadena(c), gap: r.gap, W: c.n <= 1 ? 2 * PIE / 0.8 : r.W[claseDe(c.n)] };
}
// Ancho maximo al que puede estirarse la ranura de una cadena en su fila
export function anchoMaximo(c) { return c.n <= 1 ? ranuraDe(c).W : Infinity; }
// Titulo de la cadena (el rotulo lo recorta el dibujo; el completo va en el globo).
export function tituloDe(c) { return NOMBRE_CORTO[c.id] || acorta(c.nombre, 26); }

// Geometria de una cadena en unidades de mundo (origen = centro de su ranura). Con (W, H) de la ranura en la que
// se coloca (p.w de la fila); sin argumentos, la ranura de partida (cacheada en c.geo). Los compuestos van en
// filas de hasta FILA_MAX: separacion horizontal sx = la que llena el ancho de la ranura (y no pasa de SX_MAX), y
// vertical PASO_FILA. El contenido ocupa >= LLENO del ancho y LLENO_ALTO del alto de su ranura.
export function geometriaCadena(c, W, H) {
  if (W === undefined && c.geo) return c.geo;
  const R = ranuraDe(c);
  const w = W ?? R.W, h = H ?? R.H;
  const cols = Math.min(c.n, FILA_MAX);
  const filas = filasDe(c);
  const sx = cols > 1 ? Math.min(SX_MAX, (LLENO * (w - 2 * PIE)) / (cols - 1)) : 0;
  const hC = BANDA_TIT + (filas - 1) * PASO_FILA + 2 * PIE;
  const top = -hC / 2;
  const x0 = -((cols - 1) * sx) / 2;
  const nodos = c.nodos.map((nd, i) => {
    const r = Math.floor(i / FILA_MAX), col = i % FILA_MAX;
    return { i, x: x0 + col * sx, y: top + BANDA_TIT + PIE + r * PASO_FILA, t: nd.nombre };
  });
  const flechas = [];
  for (let i = 1; i < nodos.length; i++) {
    const a = nodos[i - 1], b = nodos[i];
    const f = c.flechas[i - 1] || {};
    flechas.push({ i: i - 1, x1: a.x, y1: a.y, x2: b.x, y2: b.y, salto: a.y !== b.y, e: f.enzima, chips: f.chips || [], paso: i });
  }
  const caja = { x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2 };
  // Caja del contenido (compuestos con su pie y franja del titulo): llena la ranura en >= 75 % (ver tests)
  const bbox = { w: (cols - 1) * sx + 2 * PIE, h: hC };
  const geo = { s: espaciado(c), sx, fila: PASO_FILA, nodos, flechas, titulo: { x: 0, y: top + BANDA_TIT / 2, t: tituloDe(c) }, caja, W: w, H: h, bbox };
  if (W === undefined) c.geo = geo;
  return geo;
}

export function cajaEmpaquetado(c) { return geometriaCadena(c).caja; }

// ----- Regiones y colocacion -----
const enRect = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

// Regiones del nivel 1: una por compartimento (la forma o union de formas de organulos.js).
export function regionesNivel1() {
  return TAXONOMIA.filter((t) => CAJA_COMPARTIMENTO[t.id]).map((t) => ({
    id: t.id, caja: CAJA_COMPARTIMENTO[t.id], dentro: (x, y) => dentroCompartimento(t.id, x, y),
  }));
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
  "mitocondria-matriz": ["matriz", "mem-int"],
  "mitocondria-membrana-interna": ["mem-int", "matriz"],
  "mitocondria-membrana-externa": ["espacio", "mem-int"],
  "mitocondria-espacio-intermembrana": ["espacio", "mem-int", "matriz"],
};

// Colocacion determinista (orden: caja mayor primero, luego id). Devuelve Map id -> {x,y,region}
// y la lista de no colocadas. Rejilla de busqueda: paso `paso` unidades (la caja se mantiene dentro de la region).
export function empaquetar(items, regiones, prefer, { paso = 4, holgura = 2, bloqueos = [] } = {}) {
  const porId = new Map(regiones.map((r) => [r.id, r]));
  const colocadas = new Map();
  // Ocupadas por rejilla de celdas (por el centro de cada caja): la comprobacion de solape solo mira las celdas
  // que pueden contener una caja que choque (mismo resultado que recorrer todas, sin el coste cuadratico).
  const LADO = 64;
  const maxW = items.reduce((m, it) => Math.max(m, it.w), 0), maxH = items.reduce((m, it) => Math.max(m, it.h), 0);
  const celdas = new Map();
  const clave = (cx, cy) => cx * 100003 + cy;
  const hayOcupada = (x, y, w, h) => {
    const rx = (w + maxW) / 2 + holgura, ry = (h + maxH) / 2 + holgura;
    for (let cx = Math.floor((x - rx) / LADO); cx <= Math.floor((x + rx) / LADO); cx++) {
      for (let cy = Math.floor((y - ry) / LADO); cy <= Math.floor((y + ry) / LADO); cy++) {
        const l = celdas.get(clave(cx, cy));
        if (!l) continue;
        for (const o of l) if (Math.abs(o.x - x) < (o.w + w) / 2 + holgura && Math.abs(o.y - y) < (o.h + h) / 2 + holgura) return true;
      }
    }
    return false;
  };
  const guarda = (o) => {
    const k = clave(Math.floor(o.x / LADO), Math.floor(o.y / LADO));
    let l = celdas.get(k);
    if (!l) celdas.set(k, (l = []));
    l.push(o);
  };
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
          if (hayOcupada(x, y, w, h)) continue;
          colocadas.set(it.id, { x, y, region: rid });
          guarda({ x, y, w, h });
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

// Colocacion por filas (citosol, membrana y bandas). Cada fila es una franja horizontal de altura H y todas sus
// cadenas comparten la misma y. En cada tramo libre de la fila (sin organulos, rotulos ni bordes) las cadenas
// se reparten a partes iguales: ancho = (tramo - huecos) / n, siempre >= su ranura. Una familia nueva abre su
// rotulo en una franja de ALTURA_ROTULO sobre la fila. items: [{ id, n, familia }] en orden de colocacion.
// Determinista. Devuelve { pos: Map id -> {x, y, w, h, region}, rotulos: [{fam, x, y}], sin: [ids] }.
export function colocarFilas(items, region, ranura, { y0, y1, x0, x1, bloqueos = [], rotulos = true, m = 4 }) {
  const { gap } = ranura;
  // Las cajas (ranura + margen m) deben caer dentro de la region: el tramo libre se recorta m a cada lado
  const libreP = (x, y) => region.dentro(x, y) && region.dentro(x + m, y) && region.dentro(x - m, y) && region.dentro(x, y + m) && region.dentro(x, y - m);
  const bloqueado = (a, b, c, d) => bloqueos.some((r) => a < r.x1 + 3 && r.x0 < c + 3 && b < r.y1 + 3 && r.y0 < d + 3);
  // Tramos libres de la fila [Y, Y+h): cada cadena de la fila tiene el alto de su propia ranura (la fila, el mayor)
  const cacheTr = new Map();
  const tramos = (Y, h) => {
    const clave = `${Y}|${h}`;
    if (cacheTr.has(clave)) return cacheTr.get(clave);
    const out = [];
    let a = null;
    for (let x = x0; x <= x1; x += 2) {
      let ok = !bloqueado(x, Y, x + 2, Y + h);
      for (let t = 0; t <= h && ok; t += h / 4) ok = libreP(x, Y + t);
      if (ok && a === null) a = x;
      if (!ok && a !== null) { if (x - a >= 40 + 2 * m) out.push([a + m, x - m]); a = null; }
    }
    if (a !== null && x1 - a >= 40 + 2 * m) out.push([a + m, x1 - m]);
    cacheTr.set(clave, out);
    return out;
  };
  // Una fila solo recibe cadenas de UNA familia (la siguiente familia empieza en una fila nueva): asi las
  // familias son bloques contiguos (ninguna fila de otra familia queda entre dos filas de la misma).
  // Devuelve { items: [{it, x, w}], h } con h = el alto de la fila (el mayor de sus cadenas), o null.
  const filaEn = (Y, pend) => {
    if (!pend.length) return null;
    const fam = pend[0].familia;
    // Y de la misma altura (la cadena mas alta de la fila fijaria la franja libre de todas)
    const hRun = alturaCadena(pend[0]);
    let run = pend.length;
    if (rotulos) { run = 0; while (run < pend.length && pend[run].familia === fam && alturaCadena(pend[run]) === hRun) run++; }
    else { run = 0; while (run < pend.length && alturaCadena(pend[run]) === hRun) run++; }
    const cola = pend.slice(0, run);
    // Altura de la fila: la mayor de las cadenas que caben (se prueba con la de la primera, la mas probable)
    let h = alturaCadena(cola[0]);
    const out = [];
    for (const [a, b] of tramos(Y, h)) {
      let n = 0, need = 0;
      while (out.length + n < cola.length) {
        const nuevo = need + ranura.W[claseDe(cola[out.length + n].n)] + (n ? gap : 0);
        if (nuevo > b - a) break;
        need = nuevo; n++;
      }
      if (!n) continue;
      // Reparto a partes iguales, sin pasar del ancho maximo de cada cadena; el grupo queda centrado en el tramo
      const cola_n = cola.slice(out.length, out.length + n);
      const eq = (b - a - (n - 1) * gap) / n;
      const ws = cola_n.map((it) => Math.min(eq, anchoMaximo(it)));
      const usado = ws.reduce((t, v) => t + v, 0) + (n - 1) * gap;
      let x = a + (b - a - usado) / 2;
      for (let i = 0; i < n; i++) { out.push({ it: cola_n[i], x, w: ws[i] }); x += ws[i] + gap; }
    }
    if (!out.length) return null;
    const hFila = Math.max(...out.map((f) => alturaCadena(f.it)));
    if (hFila > h) {
      // Alguna cadena es mas alta que la primera: la fila necesita el alto completo (se comprueba de nuevo)
      if (!tramos(Y, hFila).length || Y + hFila > y1) return null;
      const libres = tramos(Y, hFila);
      const ok = out.every((f) => libres.some(([a, b]) => f.x >= a - 0.5 && f.x + f.w <= b + 0.5));
      if (!ok) return null;
    }
    return { items: out, h: hFila };
  };
  const pos = new Map();
  const rot = [];
  const vistos = new Set();
  const pend = items.slice();
  let Y = y0;
  while (pend.length && Y + 20 <= y1) {
    let Yt = Y;
    let fila = filaEn(Y, pend);
    if (rotulos && fila && fila.items.some((f) => !vistos.has(f.it.familia))) {
      Yt = Y + ALTURA_ROTULO;
      fila = filaEn(Yt, pend);
    }
    if (!fila || Yt + fila.h > y1) {
      // Si la familia no cabe en esta fila (tramos estrechos), se pasa a la fila siguiente sin mezclar familias
      Y += 2;
      continue;
    }
    const yc = Yt + fila.h / 2;
    for (const f of fila.items) {
      if (rotulos && !vistos.has(f.it.familia)) { vistos.add(f.it.familia); rot.push({ fam: f.it.familia, x: f.x, y: Yt - 3 }); }
      pos.set(f.it.id, { x: f.x + f.w / 2, y: yc, w: f.w, h: alturaCadena(f.it), region: region.id });
    }
    pend.splice(0, fila.items.length);
    Y = Yt + fila.h + gap;
  }
  return { pos, rotulos: rot, sin: pend.map((it) => it.id) };
}

// Comprueba las 4 esquinas y el centro de la caja con la pertenencia de la region.
function dentroCaja(reg, x, y, hw, hh) {
  const pts = [[x - hw, y - hh], [x + hw, y - hh], [x - hw, y + hh], [x + hw, y + hh], [x, y - hh], [x, y + hh], [x - hw, y], [x + hw, y]];
  return pts.every(([px, py]) => reg.dentro(px, py));
}

// Preferencias de un item (zona de la cadena) para el nivel 1 y el nivel 2.
export function preferenciaNivel1(zona) { return [zona]; }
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

// Modelo de cadenas: cadenas, colocacion (niveles 1 y 2), relaciones entre cadenas con su punto de union.
// rutas: modelo.rutas (con familia y regulacionClasif); relaciones: data/relaciones.json.
// Reservas del nivel 2 (complejos, rotulos y gradiente de H+ de la escena mitocondrial): las cadenas no las pisan
export function reservasNivel2() {
  return [
    ...ESCENA_MITOCONDRIA.nodos.filter((n) => n.tipo === "estructura").map((n) => {
      const w = n.w ?? 130, h = n.h ?? 56;
      return { x0: n.x - w / 2 - 8, x1: n.x + w / 2 + 8, y0: n.y - h / 2 - 8, y1: n.y + h / 2 + 8 };
    }),
    ...(ESCENA_MITOCONDRIA.zonas || []).map((z) => ({ x0: z.anclaje === "end" ? z.x - 170 : z.x - 6, x1: z.anclaje === "end" ? z.x + 6 : z.x + 170, y0: z.y - 16, y1: z.y + 6 })),
    ...(ESCENA_MITOCONDRIA.protones || []).map((p) => ({ x0: p.x - 6, x1: p.x + 60, y0: Math.min(p.y1, p.y2) - 6, y1: Math.max(p.y1, p.y2) + 6 })),
  ];
}

// Huella (FNV-1a) de lo que la colocacion usa: id, zona, familia, tamano, fantasmas y reservas. Si coincide con la de
// layout-estatico.js, la colocacion precalculada es la que daria el empaquetador (tests/check_celula.py lo comprueba).
export function huellaColocacion(lista, reservas2 = []) {
  const texto = JSON.stringify([lista.map((c) => {
    const b = cajaEmpaquetado({ ...c, geo: undefined });   // geometria por defecto (sin la cacheada tras colocar)
    return [c.id, c.zona, c.familia, !!c.clave, c.n, c.pasos, c.secundarias || [], b.x1 - b.x0, b.y1 - b.y0];
  }), reservas2]);
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
}

// Colocacion precalculada (layout-estatico.js, objeto COLOCACION): mismas posiciones que colocarEnVivo, sin empaquetar
function colocacionPrecalculada(porId, datos) {
  const pos1 = new Map();
  for (const [id, p] of datos.pos1) {
    pos1.set(id, { ...p });
    // Solo las cadenas de filas (con ancho) tienen geometria en su ranura real (ver colocarEnVivo)
    if (p.w !== undefined) porId.get(id).geo = geometriaCadena(porId.get(id), p.w, p.h);
  }
  for (const c of porId.values()) if (!c.geo) geometriaCadena(c);   // geometria por defecto del resto (como colocarEnVivo)
  return {
    pos1,
    sin1: datos.sin1.slice(),
    pos2: new Map(datos.pos2.map(([id, p]) => [id, { ...p }])),
    sin2: datos.sin2.slice(),
    rotulosFam: datos.rotulosFam.map((r) => ({ ...r })),
    fantasmas: datos.fantasmas.map((f) => ({ ...f })),
    precalculada: true,
  };
}

// Modelo de cadenas. precalculado: objeto COLOCACION de layout-estatico.js (se usa si su huella coincide con los
// datos; null o false calcula la colocacion en vivo).
export function construirCadenas({ rutas, relaciones, colorFamilia = () => "#aeb9c9", reservas2 = [], precalculado = null }) {
  const lista = rutas.map((r) => {
    const c = cadenaDe(r, r.familia, colorFamilia(r.familia));
    c.clave = CLAVE_RUTAS.has(r.id);
    return c;
  });
  const porId = new Map(lista.map((c) => [c.id, c]));
  const col = precalculado && precalculado.huella === huellaColocacion(lista, reservas2)
    ? colocacionPrecalculada(porId, precalculado)
    : colocarEnVivo(lista, porId, reservas2);
  const rels = relaciones
    .filter((e) => porId.has(e.de) && porId.has(e.a) && e.de !== e.a)
    .map((e, i) => ({ i, de: e.de, a: e.a, metabolito: e.metabolito || "", tipo: e.tipo || "" }));
  const zonas = new Set(lista.map((c) => c.zona));
  return { lista, porId, pos1: col.pos1, sin1: col.sin1, pos2: col.pos2, sin2: col.sin2, relaciones: rels, fantasmas: col.fantasmas, zonas, rotulosFam: col.rotulosFam, precalculada: col.precalculada };
}

// Colocacion en vivo (empaquetador): niveles 1 y 2 y fantasmas
function colocarEnVivo(lista, porId, reservas2) {
  const itemsDe = (conjunto) => conjunto.map((c) => {
    const b = cajaEmpaquetado(c);
    return { id: c.id, w: b.x1 - b.x0, h: b.y1 - b.y0, area: (b.x1 - b.x0) * (b.y1 - b.y0), zona: c.zona };
  });
  // La banda "Sin ubicacion" solo se dibuja si alguna cadena cae en ella (y su rotulo solo reserva sitio entonces)
  const sinUbicacion = lista.some((c) => c.zona === "sin-ubicacion");
  // Grupos por filas: citosol (con rotulos de familia), membrana plasmatica y las dos subzonas de la banda exterior
  const porFam = (conjunto) => [...conjunto].sort((a, b) => ORDEN_FAMILIAS.indexOf(a.familia) - ORDEN_FAMILIAS.indexOf(b.familia)
    || (alturaCadena(a) - alturaCadena(b)) || ("CBA".indexOf(claseDe(b.n)) - "CBA".indexOf(claseDe(a.n))) || (a.id < b.id ? -1 : 1));
  const etiqR = cajasEtiquetas({ sinUbicacion });
  // Solo los rotulos que estan en el citosol bloquean sus filas (los de un organulo caen dentro de el)
  const etiqCit = etiqR.filter((b) => dentroCompartimento("citosol", (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2));
  const dentroDe = (comp) => ({ id: comp, dentro: (x, y) => dentroCompartimento(comp, x, y) });
  const grupos = [
    { zona: "citosol", reg: dentroDe("citosol"), y0: CELULA.y0 + 4, y1: CELULA.y1 - 4, x0: CELULA.x0 + 4, x1: CELULA.x1 - 4, rotulos: true },
    { zona: "membrana-plasmatica", reg: dentroDe("membrana-plasmatica"), y0: FRANJA_PM.y0 + 34, y1: FRANJA_PM.y1 - 4, x0: FRANJA_PM.x0 + 4, x1: FRANJA_PM.x1 - 4, rotulos: false },
    { zona: "extracelular", reg: dentroDe("extracelular"), y0: BANDA.y0 + 30, y1: BANDA_ZONAS.extracelular.y1 - 6, x0: BANDA_ZONAS.extracelular.x0 + 4, x1: BANDA_ZONAS.extracelular.x1 - 4, rotulos: false },
    { zona: "tejidos", reg: dentroDe("tejidos"), y0: BANDA.y0 + 30, y1: BANDA.y1 - 6, x0: BANDA_ZONAS.tejidos.x0 + 4, x1: BANDA_ZONAS.tejidos.x1 - 4, rotulos: false },
  ];
  const pos1 = new Map();
  const rotulosFam = [];
  let sin1 = [];
  const enGrupo = new Set();
  for (const g of grupos) {
    const items = porFam(lista.filter((c) => c.zona === g.zona));
    if (!items.length) continue;
    items.forEach((c) => enGrupo.add(c.id));
    const bloqueos = g.zona === "citosol" ? etiqCit : [];
    const r = colocarFilas(items, g.reg, RANURA[regionRanura(g.zona)], { y0: g.y0, y1: g.y1, x0: g.x0, x1: g.x1, bloqueos, rotulos: g.rotulos });
    for (const [id, p] of r.pos) {
      pos1.set(id, p);
      // Geometria de la cadena en su ranura real (ancho de la fila): los compuestos llenan la ranura
      porId.get(id).geo = geometriaCadena(porId.get(id), p.w, p.h);
    }
    rotulosFam.push(...r.rotulos);
    sin1 = sin1.concat(r.sin);
  }
  // Resto (organulos): colocacion greedy en la caja de cada compartimento
  const resto = lista.filter((c) => !enGrupo.has(c.id));
  const r1 = empaquetar(itemsDe(resto), regionesNivel1(), (it) => preferenciaNivel1(it.zona), { bloqueos: etiqR });
  for (const [id, p] of r1.colocadas) pos1.set(id, p);
  sin1 = sin1.concat(r1.sin);
  const mito = lista.filter((c) => ZONAS_MITO.has(c.zona));
  const r2 = empaquetar(itemsDe(mito), regionesNivel2(reservas2), (it) => preferenciaNivel2(it.zona), { bloqueos: reservas2 });
  const fantasmas = colocarFantasmas(lista, pos1);
  return { pos1, sin1, pos2: r2.colocadas, sin2: r2.sin, fantasmas, rotulosFam, precalculada: false };
}

// Fantasmas (compartimentos secundarios): un punto libre dentro del compartimento, sin pisar cartas
// ni rotulos, separado de otros fantasmas. Si no hay sitio, se usa el borde (anclaFantasma).
export function colocarFantasmas(lista, pos1) {
  const cajas = [];
  for (const c of lista) {
    const p = pos1.get(c.id); if (!p) continue;
    const hw = (p.w ?? cajaEmpaquetado(c).x1 - cajaEmpaquetado(c).x0) / 2, hh = (p.h ?? cajaEmpaquetado(c).y1 - cajaEmpaquetado(c).y0) / 2;
    cajas.push({ x0: p.x - hw - 10, x1: p.x + hw + 10, y0: p.y - hh - 10, y1: p.y + hh + 10 });
  }
  const etiq = cajasEtiquetas();
  // Rejillas de celdas para las comprobaciones de punto (mismo resultado que recorrer las listas completas)
  const LADO = 64;
  const rejillaCajas = (lista2, margen) => {
    const m = new Map();
    for (const b of lista2) {
      for (let cx = Math.floor((b.x0 - margen) / LADO); cx <= Math.floor((b.x1 + margen) / LADO); cx++) {
        for (let cy = Math.floor((b.y0 - margen) / LADO); cy <= Math.floor((b.y1 + margen) / LADO); cy++) {
          const k = cx * 100003 + cy;
          if (!m.has(k)) m.set(k, []);
          m.get(k).push(b);
        }
      }
    }
    return m;
  };
  const indCajas = rejillaCajas(cajas, 0), indEtiq = rejillaCajas(etiq, 16);
  const enCelda = (m, x, y) => m.get(Math.floor(x / LADO) * 100003 + Math.floor(y / LADO)) || [];
  const pisa = (x, y) => enCelda(indCajas, x, y).some((b) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) || enCelda(indEtiq, x, y).some((b) => x > b.x0 - 16 && x < b.x1 + 16 && y > b.y0 - 16 && y < b.y1 + 16);
  const usadosIdx = new Map();
  const cercaUsado = (x, y) => {
    const cx0 = Math.floor((x - 26) / LADO), cx1 = Math.floor((x + 26) / LADO), cy0 = Math.floor((y - 26) / LADO), cy1 = Math.floor((y + 26) / LADO);
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
      const l = usadosIdx.get(cx * 100003 + cy);
      if (l && l.some((u) => Math.hypot(u.x - x, u.y - y) < 26)) return true;
    }
    return false;
  };
  const usadosAdd = (pt) => {
    const k = Math.floor(pt.x / LADO) * 100003 + Math.floor(pt.y / LADO);
    if (!usadosIdx.has(k)) usadosIdx.set(k, []);
    usadosIdx.get(k).push(pt);
  };
  const out = [];
  for (const c of lista) {
    (c.secundarias || []).forEach((comp, k) => {
      const caja = CAJA_COMPARTIMENTO[comp];
      let hallado = null;
      if (caja) {
        const ok = (x, y) => [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].every(([dx, dy]) => dentroCompartimento(comp, x + dx, y + dy))
          && !pisa(x, y) && !cercaUsado(x, y);
        search: for (let y = caja.y0 + 10; y <= caja.y1 - 10; y += 6) for (let x = caja.x0 + 10; x <= caja.x1 - 10; x += 6) {
          if (ok(x, y)) { hallado = { x, y }; break search; }
        }
      }
      const pt = hallado ?? anclaFantasma(comp, k);
      usadosAdd(pt);
      out.push({ id: c.id, comp, x: Math.round(pt.x), y: Math.round(pt.y) });
    });
  }
  return out;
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
