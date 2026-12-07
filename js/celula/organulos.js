// Geometria de la celula (nivel 1) en coordenadas de mundo 1200 x 900. Pura: sin DOM.
// Cada compartimento (ubicaciones.js) es la union de una o varias formas; las cadenas se colocan
// dentro de ellas (cadenas-datos.js) y los fantasmas marcan los compartimentos secundarios.
// Formas: elipses (convexas: si las 4 esquinas de una caja caen dentro, la caja entera cabe),
// la celula (rectangulo redondeado), la banda de fuera de la celula (rectangulos) y la membrana
// plasmatica (franja rectangular dentro de la celula).

// Celula mas alta que antes (y1 900): el citosol libre debe alojar las cadenas citosolicas en filas.
export const MUNDO = { ancho: 1200, alto: 1172 };
export const CELULA = { x0: 40, y0: 24, x1: 1160, y1: 900, r: 170 };
// Banda exterior (sangre y tejidos), ajustada al contenido (cadenas-datos.js: RANURA.banda).
export const BANDA = { y0: 936, y1: 1156 };
// Franja de la membrana plasmatica (receptores, transportes): dentro de la celula, bajo su borde.
// Empieza en y 40 (dentro de la celula; incluye el rotulo) y sus cadenas van bajo el rotulo.
export const FRANJA_PM = { x0: 170, x1: 1030, y0: 40, y1: 136 };
// Subzonas de la banda exterior: sangre (extracelular) y tejidos. 'sin-ubicacion' solo reserva (sin cadenas).
export const BANDA_ZONAS = {
  extracelular: { x0: 40, x1: 400, y1: 1058 },   // su altura: la de sus filas (no toda la banda)
  tejidos: { x0: 420, x1: 1160 },
  "sin-ubicacion": { x0: 1120, x1: 1160 },
};

// Mitocondria: membrana externa (contorno), espacio intermembrana (anillo), membrana interna
// (anillo con crestas en los polos) y matriz (elipse central).
export const MITO = { cx: 600, cy: 400, rx: 300, ry: 186 };
export const MEMB_INTERNA = { rx: 284, ry: 172 };
export const MATRIZ = { cx: 600, cy: 400, rx: 252, ry: 104 };

// Nucleo y retículo rugoso: el RER rodea el nucleo con un anillo de laminillas (RUGOSO_ANILLO) y tiene
// una lamina propia (RUGOSO, lobulo superior) donde se alojan sus cadenas.
export const NUCLEO = { cx: 170, cy: 450, rx: 92, ry: 88 };
export const RUGOSO = { cx: 150, cy: 262, rx: 86, ry: 58 };
export const RUGOSO_ANILLO = { cx: 170, cy: 450, rx: 112, ry: 106, w: 16 };
export const GOLGI = { cx: 165, cy: 610, rx: 58, ry: 34 };
// Lisosoma: fuera de la mitocondria (su halo queda a >= 50 u. del borde exterior).
export const LISOSOMA = { cx: 300, cy: 236, rx: 52, ry: 32 };
// Peroxisomas (pequenos, redondos). Cada uno aloja las cadenas que se indican en el mapa de ubicaciones.
export const PEROXISOMAS = [
  { id: "peroxisoma-1", cx: 1010, cy: 270, rx: 88, ry: 88 },   // 2 cadenas: oxidacion muy larga y alfa-oxidacion
  { id: "peroxisoma-2", cx: 300, cy: 680, rx: 60, ry: 60 },    // 1 cadena: desaminacion oxidativa
  { id: "peroxisoma-3", cx: 830, cy: 680, rx: 66, ry: 66 },    // 1 cadena: acidos biliares
];
// Retículo endoplasmico liso: dos parches (el central y el inferior).
export const LISO = [
  { id: "liso-1", cx: 1020, cy: 500, rx: 130, ry: 130 },
  { id: "liso-2", cx: 580, cy: 700, rx: 180, ry: 42 },
];

function enE(e, x, y, s = 1) {
  // Descarte rapido por la caja de la elipse (fuera de la caja no puede estar dentro): evita el calculo completo
  if (Math.abs(x - e.cx) > e.rx * s || Math.abs(y - e.cy) > e.ry * s) return false;
  const dx = (x - e.cx) / (e.rx * s), dy = (y - e.cy) / (e.ry * s);
  return dx * dx + dy * dy <= 1;
}
const enR = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
const MITO_E = { cx: MITO.cx, cy: MITO.cy, rx: MITO.rx, ry: MITO.ry };
const MEMB_E = { cx: MITO.cx, cy: MITO.cy, rx: MEMB_INTERNA.rx, ry: MEMB_INTERNA.ry };
const MAT_E = { cx: MITO.cx, cy: MITO.cy, rx: MATRIZ.rx, ry: MATRIZ.ry };
const ANILLO_EXT = { cx: RUGOSO_ANILLO.cx, cy: RUGOSO_ANILLO.cy, rx: RUGOSO_ANILLO.rx + RUGOSO_ANILLO.w / 2, ry: RUGOSO_ANILLO.ry + RUGOSO_ANILLO.w / 2 };
const ANILLO_INT = { cx: RUGOSO_ANILLO.cx, cy: RUGOSO_ANILLO.cy, rx: RUGOSO_ANILLO.rx - RUGOSO_ANILLO.w / 2, ry: RUGOSO_ANILLO.ry - RUGOSO_ANILLO.w / 2 };

export function enCelula(x, y) {
  const { x0, y0, x1, y1, r } = CELULA;
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cxs = [x0 + r, x1 - r], cys = [y0 + r, y1 - r];
  if (x < cxs[0] && y < cys[0]) return (x - cxs[0]) ** 2 + (y - cys[0]) ** 2 <= r * r;
  if (x > cxs[1] && y < cys[0]) return (x - cxs[1]) ** 2 + (y - cys[0]) ** 2 <= r * r;
  if (x < cxs[0] && y > cys[1]) return (x - cxs[0]) ** 2 + (y - cys[1]) ** 2 <= r * r;
  if (x > cxs[1] && y > cys[1]) return (x - cxs[1]) ** 2 + (y - cys[1]) ** 2 <= r * r;
  return true;
}

// Los organulos que quitan sitio al citosol (margen 3 u.).
const OCUPAN_CITOSOL = [
  { e: MITO_E }, { e: { cx: NUCLEO.cx, cy: NUCLEO.cy, rx: NUCLEO.rx, ry: NUCLEO.ry } },
  { e: { cx: RUGOSO_ANILLO.cx, cy: RUGOSO_ANILLO.cy, rx: RUGOSO_ANILLO.rx + RUGOSO_ANILLO.w / 2, ry: RUGOSO_ANILLO.ry + RUGOSO_ANILLO.w / 2 } },
  { e: { cx: RUGOSO.cx, cy: RUGOSO.cy, rx: RUGOSO.rx, ry: RUGOSO.ry } },
  { e: { cx: GOLGI.cx, cy: GOLGI.cy, rx: GOLGI.rx, ry: GOLGI.ry } },
  { e: { cx: LISOSOMA.cx, cy: LISOSOMA.cy, rx: LISOSOMA.rx, ry: LISOSOMA.ry } },
  ...PEROXISOMAS.map((p) => ({ e: p })), ...LISO.map((p) => ({ e: p })),
];

// Pertenencia a cada compartimento (union de formas). Mismas ids que TAXONOMIA en ubicaciones.js.
export function dentroCompartimento(comp, x, y) {
  switch (comp) {
    case "citosol":
      return enCelula(x, y) && !enR(FRANJA_PM, x, y) && !OCUPAN_CITOSOL.some((o) => enE(o.e, x, y, 1));
    case "membrana-plasmatica": return enCelula(x, y) && enR(FRANJA_PM, x, y);
    case "mitocondria-matriz": return enE(MAT_E, x, y);
    case "mitocondria-membrana-interna": return enE(MEMB_E, x, y) && !enE(MAT_E, x, y);
    case "mitocondria-espacio-intermembrana": return enE(MITO_E, x, y) && !enE(MEMB_E, x, y);
    case "mitocondria-membrana-externa": return false;   // membrana externa: solo se dibuja (sin cadenas)
    case "peroxisoma": return PEROXISOMAS.some((p) => enE(p, x, y));
    case "reticulo-endoplasmico-rugoso": return enE(RUGOSO, x, y) || (enE(ANILLO_EXT, x, y) && !enE(ANILLO_INT, x, y));
    case "reticulo-endoplasmico-liso": return LISO.some((p) => enE(p, x, y));
    case "golgi": return enE(GOLGI, x, y);
    case "nucleo": return enE(NUCLEO, x, y);
    case "lisosoma": return enE(LISOSOMA, x, y);
    case "extracelular": return enR({ x0: BANDA_ZONAS.extracelular.x0, x1: BANDA_ZONAS.extracelular.x1, y0: BANDA.y0, y1: BANDA_ZONAS.extracelular.y1 }, x, y);
    case "tejidos": return enR({ x0: BANDA_ZONAS.tejidos.x0, x1: BANDA_ZONAS.tejidos.x1, y0: BANDA.y0, y1: BANDA.y1 }, x, y);
    case "sin-ubicacion": return enR({ x0: BANDA_ZONAS["sin-ubicacion"].x0, x1: BANDA_ZONAS["sin-ubicacion"].x1, y0: BANDA.y0, y1: BANDA.y1 }, x, y);
    default: return false;
  }
}

// Caja (bbox) de un compartimento: para acotar la busqueda de colocacion.
export const CAJA_COMPARTIMENTO = {
  citosol: { x0: 40, y0: 24, x1: 1160, y1: 900 },
  "membrana-plasmatica": { ...FRANJA_PM },
  "mitocondria-matriz": { x0: 348, y0: 296, x1: 852, y1: 504 },
  "mitocondria-membrana-interna": { x0: 328, y0: 228, x1: 872, y1: 572 },
  "mitocondria-espacio-intermembrana": { x0: 300, y0: 214, x1: 900, y1: 586 },
  "mitocondria-membrana-externa": { x0: 300, y0: 214, x1: 900, y1: 586 },
  peroxisoma: { x0: 240, y0: 182, x1: 1098, y1: 706 },
  "reticulo-endoplasmico-rugoso": { x0: 64, y0: 204, x1: 236, y1: 320 },
  "reticulo-endoplasmico-liso": { x0: 400, y0: 370, x1: 1150, y1: 742 },
  golgi: { x0: 107, y0: 576, x1: 223, y1: 644 },
  nucleo: { x0: 78, y0: 358, x1: 262, y1: 542 },
  lisosoma: { x0: 248, y0: 204, x1: 352, y1: 268 },
  extracelular: { x0: BANDA_ZONAS.extracelular.x0, y0: BANDA.y0, x1: BANDA_ZONAS.extracelular.x1, y1: BANDA_ZONAS.extracelular.y1 },
  tejidos: { x0: BANDA_ZONAS.tejidos.x0, y0: BANDA.y0, x1: BANDA_ZONAS.tejidos.x1, y1: BANDA.y1 },
  "sin-ubicacion": { x0: BANDA_ZONAS["sin-ubicacion"].x0, y0: BANDA.y0, x1: BANDA_ZONAS["sin-ubicacion"].x1, y1: BANDA.y1 },
};

// Forma(s) que dibuja cada compartimento de la celula (para el arte, el ghost y la geometria de prueba).
export function formasDe(comp) {
  switch (comp) {
    case "mitocondria-matriz": return [{ tipo: "elipse", ...MAT_E }];
    case "mitocondria-membrana-interna": return [{ tipo: "elipse", ...MEMB_E }];
    case "mitocondria-espacio-intermembrana": return [{ tipo: "elipse", ...MITO_E }];
    case "mitocondria-membrana-externa": return [{ tipo: "elipse", ...MITO_E }];
    case "peroxisoma": return PEROXISOMAS.map((p) => ({ tipo: "elipse", ...p }));
    case "reticulo-endoplasmico-rugoso": return [{ tipo: "elipse", ...RUGOSO }];
    case "reticulo-endoplasmico-liso": return LISO.map((p) => ({ tipo: "elipse", ...p }));
    case "golgi": return [{ tipo: "elipse", ...GOLGI }];
    case "nucleo": return [{ tipo: "elipse", ...NUCLEO }];
    case "lisosoma": return [{ tipo: "elipse", ...LISOSOMA }];
    case "membrana-plasmatica": return [{ tipo: "rect", ...FRANJA_PM }];
    case "citosol": return [{ tipo: "rect", x0: CELULA.x0, y0: CELULA.y0, x1: CELULA.x1, y1: CELULA.y1 }];
    case "extracelular": case "tejidos": case "sin-ubicacion": {
      const z = comp === "sin-ubicacion" ? BANDA_ZONAS["sin-ubicacion"] : BANDA_ZONAS[comp];
      return [{ tipo: "rect", x0: z.x0, x1: z.x1, y0: BANDA.y0, y1: z.y1 ?? BANDA.y1 }];
    }
    default: return [];
  }
}

// Punto de anclaje de un fantasma (marca de compartimento secundario) en el borde de la forma.
// k: indice del fantasma dentro del compartimento (para no apilarlos).
export function anclaFantasma(comp, k = 0) {
  const ang = (-50 - 38 * k) * Math.PI / 180;
  const f = formasDe(comp)[0];
  if (!f) return { x: 600, y: 450 };
  if (f.tipo === "elipse") {
    const s = comp === "mitocondria-membrana-interna" ? 0.95 : 0.98;
    return { x: f.cx + f.rx * s * Math.cos(ang), y: f.cy + f.ry * s * Math.sin(ang) };
  }
  if (comp === "citosol") return { x: 60, y: 420 + 46 * k };
  if (comp === "membrana-plasmatica") return { x: FRANJA_PM.x0 + 30 + 90 * k, y: FRANJA_PM.y1 - 8 };   // al pie de la franja (el rotulo esta encima)
  return { x: f.x0 + 30 + 60 * k, y: BANDA.y1 - 12 };   // banda exterior: al pie, bajo los rotulos
}

// Etiquetas del arte: texto, ancla y tamano. Son obstaculos para la colocacion de cadenas.
export const ETIQUETAS = [
  { texto: "Membrana plasmática", x: 600, y: 62, anclaje: "middle", clase: "zona-mem", fs: 16 },
  { texto: "Citosol", x: 905, y: 206, anclaje: "middle", clase: "zona-cit", fs: 15 },
  { texto: "Matriz mitocondrial", x: 600, y: 500, anclaje: "middle", clase: "zona-mit", fs: 12 },
  { texto: "Espacio intermembrana", x: 600, y: 603, anclaje: "middle", clase: "zona-mit", fs: 11 },
  { texto: "Núcleo", x: 170, y: 520, anclaje: "middle", clase: "zona-org", fs: 14 },
  { texto: "Retículo rugoso", x: 150, y: 226, anclaje: "middle", clase: "zona-org", fs: 10 },
  { texto: "Retículo liso", x: 1020, y: 415, anclaje: "middle", clase: "zona-org", fs: 12 },
  { texto: "Aparato de Golgi", x: 165, y: 620, anclaje: "middle", clase: "zona-org", fs: 10 },
  { texto: "Lisosoma", x: 300, y: 290, anclaje: "middle", clase: "zona-org", fs: 10 },
  { texto: "Peroxisoma", x: 1010, y: 318, anclaje: "middle", clase: "zona-org", fs: 10 },
  { texto: "Peroxisoma", x: 300, y: 684, anclaje: "middle", clase: "zona-org", fs: 10 },
  { texto: "Peroxisoma", x: 830, y: 684, anclaje: "middle", clase: "zona-org", fs: 10 },
  { texto: "Sangre (extracelular)", x: 220, y: 958, anclaje: "middle", clase: "zona-fuera", fs: 12 },
  { texto: "Tejidos y señalización", x: 790, y: 958, anclaje: "middle", clase: "zona-fuera", fs: 12 },
  { texto: "Sin ubicación", x: 1140, y: 958, anclaje: "middle", clase: "zona-fuera", fs: 10, comp: "sin-ubicacion" },
];

// Cajas (mundo) de las etiquetas: reservadas para que las cadenas no las tapen.
// sinUbicacion: si la banda 'Sin ubicacion' esta dibujada (solo con cadenas alli); si no, su rotulo no ocupa sitio.
export function cajasEtiquetas({ sinUbicacion = true, factor = 0.56, alto = 1 } = {}) {
  const cajas = ETIQUETAS.filter((e) => sinUbicacion || e.comp !== "sin-ubicacion").map((e) => {
    const w = e.texto.length * factor * e.fs + 6;
    const x0 = e.anclaje === "middle" ? e.x - w / 2 : e.x;
    return { x0, x1: x0 + w, y0: e.y - e.fs * alto, y1: e.y + 4 };
  });
  // Boton 'Mitocondria · ver zoom' (pildora sobre la mitocondria, dibujada en mapa-vista.js)
  cajas.push({ x0: MITO.cx - 150, x1: MITO.cx + 150, y0: MITO.cy - MITO.ry - 40, y1: MITO.cy - MITO.ry + 2 });
  return cajas;
}

// Capa del panel (Capas y filtros) a la que pertenece cada compartimento: el interruptor oculta sus cadenas.
export const CAPA_DE_ZONA = {
  citosol: "citoplasmaticas",
  "membrana-plasmatica": "membranas",
  "mitocondria-matriz": "mitocondriales",
  "mitocondria-membrana-interna": "mitocondriales",
  "mitocondria-espacio-intermembrana": "mitocondriales",
  "mitocondria-membrana-externa": "mitocondriales",
  peroxisoma: "peroxisomas",
  "reticulo-endoplasmico-rugoso": "reticulo",
  "reticulo-endoplasmico-liso": "reticulo",
  golgi: "reticulo",
  nucleo: "nucleo",
  lisosoma: "lisosomas",
  extracelular: "tejidos",
  tejidos: "tejidos",
  "sin-ubicacion": "tejidos",
};
