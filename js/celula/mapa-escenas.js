// Escenas del mapa (datos puros, coordenadas de mundo 1200 x 800).
// Nodo: { id, tipo: 'ruta' | 'familia' | 'estructura', x, y, comp, etiqueta, corto?, forma?, icono?, masDe?, descripcion? }
//   - 'ruta' referencia data/*.json por id; 'familia' es el chip de color de la familia;
//     'estructura' es un complejo, un transportador o una caja de intermediarios (no es ruta).
//   - corto: rotulo abreviado para el movil (cabe a 12 px en la vista entera).
//   - forma: 'caja' (por defecto), 'pildora', 'blob' (complejo 3D), 'circulo' (Krebs).
//   - masDe: id de familia cuyo pie "+N rutas mas" cuelga de este nodo (familias sin chip propio).
// Flujo: { de, a, color?, etiqueta? } dibujado SOLIDO (pasos de una via o aporte fisico).
// Las relaciones de data/relaciones.json entre dos nodos colocados se dibujan PUNTEADAS.
// `extra`: enlaces del mapa que no vienen de data/relaciones.json (se dibujan punteados).
// `principal`: pares visibles en reposo (el resto aparece al seleccionar o pasar el raton).
//   Cada par principal lleva una pastilla con el metabolito compartido (dato de la relacion).

import { CELULA, BANDA, MITO, ETIQUETAS, MUNDO } from "./organulos.js";

export const ESCENA_CELULA = {
  id: "celula",
  ancho: MUNDO.ancho,
  alto: MUNDO.alto,
  nivel: 1,
  // Celula (contorno de la membrana plasmatica) y area total (celula + banda exterior de sangre y tejidos).
  celula: { x: CELULA.x0, y: CELULA.y0, w: CELULA.x1 - CELULA.x0, h: CELULA.y1 - CELULA.y0, rx: CELULA.r },
  area: { w: MUNDO.ancho, h: MUNDO.alto, bandaY: BANDA.y0 },
  // Mitocondria: elipse exterior (centro y radios en unidades de mundo). Formas en organulos.js.
  mitocondria: { x: MITO.cx, y: MITO.cy, rx: MITO.rx, ry: MITO.ry },
  // Rotulos de los compartimentos (texto, ancla y clase CSS): obstaculos para las cadenas.
  zonas: ETIQUETAS,
  familias: [
    { id: "carbohidratos", x: 150, y: 110 },
    { id: "energia", x: 600, y: 120 },
    { id: "lipidos", x: 1050, y: 108 },
    { id: "proteinas", x: 150, y: 330 },
    { id: "colesterol", x: 1050, y: 292 },
    { id: "nucleotidos", x: 150, y: 560 },
  ],
  nodos: [
    { id: "glucolisis", tipo: "ruta", x: 150, y: 215, comp: "citoplasma", etiqueta: "Glucólisis", corto: "Glucólisis" },
    { id: "transaminacion", tipo: "ruta", x: 150, y: 420, comp: "citoplasma", etiqueta: "Metabolismo de aminoácidos", corto: "Aminoác." },
    { id: "purinas-de-novo-imp", tipo: "ruta", x: 150, y: 668, comp: "citoplasma", etiqueta: "Biosíntesis de nucleótidos", corto: "Nucleót." },
    { id: "pirimidinas-de-novo-ump", tipo: "ruta", x: 420, y: 700, comp: "citoplasma", etiqueta: "Pirimidinas (UMP)", corto: "Pirimid." },
    { id: "biosintesis-aminoacidos", tipo: "ruta", x: 780, y: 700, comp: "citoplasma", etiqueta: "Biosíntesis de aminoácidos", corto: "Sint. aa" },
    { id: "ciclo-urea", tipo: "ruta", x: 990, y: 690, comp: "matriz", etiqueta: "Ciclo de la urea", corto: "Urea" },
    { id: "activacion-acidos-grasos", tipo: "ruta", x: 810, y: 215, comp: "citoplasma", etiqueta: "Activación de ácidos grasos", corto: "Ác. grasos" },
    { id: "sintesis-palmitato-acido-graso-sintasa", tipo: "ruta", x: 1050, y: 225, comp: "citoplasma", etiqueta: "Síntesis de palmitato", corto: "Palmit." },
    { id: "sintesis-colesterol", tipo: "ruta", x: 1050, y: 368, comp: "citoplasma", etiqueta: "Síntesis de colesterol", corto: "Colest." },
    { id: "biosintesis-hormonas-esteroideas", tipo: "ruta", x: 1050, y: 528, comp: "citoplasma", etiqueta: "Hormonas esteroideas", corto: "Hormonas", masDe: "hormonas" },
    { id: "descarboxilacion-oxidativa-piruvato", tipo: "ruta", x: 600, y: 300, comp: "matriz", etiqueta: "Piruvato → acetil-CoA", corto: "Piruvato" },
    { id: "beta-oxidacion-mitocondrial", tipo: "ruta", x: 385, y: 400, comp: "matriz", etiqueta: "β-oxidación", corto: "β-oxid." },
    { id: "ciclo-krebs", tipo: "ruta", x: 600, y: 400, comp: "matriz", etiqueta: "Ciclo de Krebs", corto: "Krebs", icono: "ciclo" },
    { id: "fosforilacion-oxidativa", tipo: "ruta", x: 825, y: 400, comp: "membrana-interna", etiqueta: "Fosforilación oxidativa", corto: "Fosforil." },
    { id: "cadena-respiratoria", tipo: "ruta", x: 600, y: 520, comp: "membrana-interna", etiqueta: "Cadena respiratoria", corto: "Cadena" },
  ],
  // Flujo solido: pasos de una via (incluye los pares que tambien son relacion: se dibujan solidos).
  flujo: [
    { de: "ciclo-krebs", a: "fosforilacion-oxidativa" },
    { de: "beta-oxidacion-mitocondrial", a: "ciclo-krebs", etiqueta: "acetil-CoA" },
    { de: "activacion-acidos-grasos", a: "beta-oxidacion-mitocondrial", color: "lipido" },
    { de: "sintesis-colesterol", a: "ciclo-krebs", color: "lipido" },
  ],
  // Enlaces entre rutas que no estan en data/relaciones.json (metabolito tomado de la propia escena).
  extra: [
    { de: "ciclo-krebs", a: "biosintesis-aminoacidos", metabolito: "intermediarios", principal: true },
    { de: "ciclo-krebs", a: "sintesis-colesterol", metabolito: "citrato" },
    { de: "ciclo-urea", a: "ciclo-krebs", metabolito: "fumarato", principal: true },
  ],
  // Relaciones visibles en reposo (el resto aparece al seleccionar un nodo).
  principal: [
    ["glucolisis", "descarboxilacion-oxidativa-piruvato"],
    ["descarboxilacion-oxidativa-piruvato", "ciclo-krebs"],
    ["ciclo-krebs", "cadena-respiratoria"],
    ["cadena-respiratoria", "fosforilacion-oxidativa"],
    ["ciclo-krebs", "transaminacion"],
    ["biosintesis-aminoacidos", "ciclo-urea"],
    ["purinas-de-novo-imp", "pirimidinas-de-novo-ump"],
    ["sintesis-colesterol", "biosintesis-hormonas-esteroideas"],
  ],
  leyenda: "Flechas sólidas: flujo dentro de una vía. Punteadas: conexión entre rutas.",
};

export const ESCENA_MITOCONDRIA = {
  id: "mitocondria",
  ancho: 1200,
  alto: 800,
  nivel: 2,
  // Membrana externa (arriba, y=200) e interna (y=292): bandas onduladas de ancho completo.
  membranas: { externa: 200, interna: 292, ondas: 9 },
  familias: [],
  zonas: [
    { texto: "Citosol", x: 36, y: 168, anclaje: "start", clase: "zona-cit" },
    { texto: "Membrana externa", x: 1060, y: 236, anclaje: "end", clase: "zona-mem" },
    { texto: "Matriz mitocondrial", x: 40, y: 506, anclaje: "start", clase: "zona-mit" },
  ],
  nodos: [
    { id: "glucolisis", tipo: "ruta", x: 250, y: 108, comp: "citoplasma", etiqueta: "Glucólisis (piruvato)", corto: "Glucólisis" },
    { id: "activacion-acidos-grasos", tipo: "ruta", x: 600, y: 108, comp: "citoplasma", etiqueta: "Ácidos grasos activados", corto: "Ác. grasos" },
    { id: "transaminacion", tipo: "ruta", x: 1000, y: 108, comp: "citoplasma", etiqueta: "Catabolismo de aminoácidos", corto: "Aminoácidos" },
    { id: "ci", tipo: "estructura", forma: "blob", x: 170, y: 292, w: 150, h: 92, comp: "membrana-interna", etiqueta: "CI", descripcion: "Complejo I (NADH deshidrogenasa): recibe electrones del NADH y bombea H⁺. Lo inhibe la rotenona." },
    { id: "coq", tipo: "estructura", forma: "pildora", x: 400, y: 292, w: 124, h: 46, comp: "membrana-interna", etiqueta: "CoQ", descripcion: "Coenzima Q (ubiquinona): transporta electrones de CI y CII a CIII." },
    { id: "ciii", tipo: "estructura", forma: "blob", x: 610, y: 292, w: 150, h: 92, comp: "membrana-interna", etiqueta: "CIII", descripcion: "Complejo III (citocromo bc1): pasa electrones a citocromo c y bombea H⁺. Lo inhibe la antimicina A." },
    { id: "cytc", tipo: "estructura", forma: "pildora", x: 760, y: 240, w: 124, h: 46, comp: "espacio-intermembrana", etiqueta: "Cit c", corto: "Cit c", descripcion: "Citocromo c: lleva electrones de CIII a CIV en el espacio intermembrana." },
    { id: "civ", tipo: "estructura", forma: "blob", x: 915, y: 292, w: 150, h: 92, comp: "membrana-interna", etiqueta: "CIV", descripcion: "Complejo IV (citocromo c oxidasa): reduce O₂ a H₂O y bombea H⁺." },
    { id: "atp-sintasa", tipo: "estructura", forma: "blob", x: 1040, y: 402, w: 150, h: 92, comp: "membrana-interna", etiqueta: "ATP sintasa", corto: "ATPasa", descripcion: "ATP sintasa: el flujo de H⁺ a favor de gradiente produce ATP a partir de ADP y Pi." },
    { id: "cii", tipo: "estructura", forma: "blob", x: 380, y: 420, w: 150, h: 92, comp: "membrana-interna", etiqueta: "CII", descripcion: "Complejo II (succinato deshidrogenasa): recibe electrones del FADH2 (ciclo de Krebs)." },
    { id: "descarboxilacion-oxidativa-piruvato", tipo: "ruta", x: 400, y: 525, comp: "matriz", etiqueta: "Piruvato → acetil-CoA", corto: "Piruvato" },
    { id: "nadh", tipo: "estructura", forma: "caja", x: 340, y: 636, w: 210, h: 62, comp: "matriz", etiqueta: "NADH · FADH₂", corto: "NADH·FADH₂" },
    { id: "beta-oxidacion-mitocondrial", tipo: "ruta", x: 330, y: 740, comp: "matriz", etiqueta: "β-oxidación", corto: "β-oxid." },
    { id: "ciclo-krebs", tipo: "ruta", x: 640, y: 590, w: 240, h: 240, forma: "circulo", comp: "matriz", etiqueta: "Ciclo de Krebs", corto: "Krebs", icono: "ciclo" },
    { id: "intermediarios", tipo: "estructura", forma: "caja", x: 880, y: 632, w: 200, h: 60, comp: "matriz", etiqueta: "Intermediarios biosintéticos", corto: "Interm." },
    { id: "sintesis-palmitato-acido-graso-sintasa", tipo: "ruta", x: 1100, y: 510, w: 170, h: 62, comp: "citoplasma", etiqueta: "Síntesis de lípidos", corto: "Lípidos" },
    { id: "biosintesis-aminoacidos", tipo: "ruta", x: 1100, y: 600, w: 170, h: 62, comp: "citoplasma", etiqueta: "Síntesis de aminoácidos", corto: "Aminoác." },
    { id: "purinas-de-novo-imp", tipo: "ruta", x: 1100, y: 690, w: 170, h: 62, comp: "citoplasma", etiqueta: "Síntesis de nucleótidos", corto: "Nucleót." },
  ],
  // Flujo solido dentro de la cadena y de la matriz.
  flujo: [
    { de: "ciclo-krebs", a: "nadh", etiqueta: "NADH" },
    { de: "nadh", a: "ci" },
    { de: "cii", a: "coq", etiqueta: "FADH₂" },
    { de: "ci", a: "coq" },
    { de: "coq", a: "ciii" },
    { de: "ciii", a: "cytc" },
    { de: "cytc", a: "civ" },
    { de: "civ", a: "atp-sintasa", etiqueta: "H⁺" },
    { de: "beta-oxidacion-mitocondrial", a: "ciclo-krebs" },
    { de: "ciclo-krebs", a: "intermediarios" },
    { de: "intermediarios", a: "sintesis-palmitato-acido-graso-sintasa" },
    { de: "intermediarios", a: "biosintesis-aminoacidos" },
    { de: "intermediarios", a: "purinas-de-novo-imp" },
  ],
  principal: [
    ["glucolisis", "descarboxilacion-oxidativa-piruvato"],
    ["ciclo-krebs", "transaminacion"],
    ["descarboxilacion-oxidativa-piruvato", "ciclo-krebs"],
  ],
  // Gradiente de protones: flechas H⁺ hacia el espacio intermembrana.
  protones: [
    { x: 128, y1: 438, y2: 352 },
    { x: 608, y1: 448, y2: 352 },
  ],
  // Textos de los paneles inferiores del nivel 2 (estaticos, de la pagina de ejemplos).
  conexionesPrincipales: [
    { texto: "Conecta con glucólisis (piruvato)", id: "glucolisis" },
    { texto: "Integra β-oxidación y catabolismo de aminoácidos", id: "beta-oxidacion-mitocondrial" },
    { texto: "Produce ATP (ATP sintasa)", id: "atp-sintasa" },
    { texto: "Aporta intermediarios a rutas biosintéticas", id: "ciclo-krebs" },
  ],
  regulacionEjemplos: [
    "↑ ADP / AMP activa la cadena respiratoria y la fosforilación oxidativa.",
    "↑ Ca²⁺ estimula las deshidrogenasas del ciclo de Krebs.",
    "ATP inhibe la cadena respiratoria y el ciclo de Krebs (retroinhibición).",
    "Rotenona inhibe el complejo I; antimicina A inhibe el complejo III.",
  ],
};

// Variantes para el movil (lienzo estrecho): mismo contenido y mismas relaciones, pero el mundo
// es mas alto (1500 unidades) para que los rotulos no se pisen al encajar la escena en el ancho.
// Un nodo cambia solo su posicion y, si hace falta, su rotulo corto ('|' parte el rotulo en lineas).
const sobre = (base, cambios) => base.map((n) => (cambios[n.id] ? { ...n, ...cambios[n.id] } : n));
// Movil: rutas que no se dibujan en reposo para que el mapa no se apriete. Siguen en su familia
// (lista "+N rutas más") y en la busqueda; el resto del mapa queda con unas 10 piezas clave.
const FUERA_MOVIL_CELULA = new Set(["transaminacion", "pirimidinas-de-novo-ump", "purinas-de-novo-imp", "sintesis-colesterol", "ciclo-urea", "biosintesis-aminoacidos"]);
const FUERA_MOVIL_MITOCONDRIA = new Set(["transaminacion", "biosintesis-aminoacidos"]);

export const ESCENA_CELULA_MOVIL = {
  ...ESCENA_CELULA,
  ancho: 1200,
  alto: 1500,
  celula: { x: 20, y: 20, w: 1160, h: 1460, rx: 200 },
  mitocondria: { x: 600, y: 760, rx: 390, ry: 350 },
  zonas: [
    { texto: "Membrana plasmática", x: 600, y: 58, anclaje: "middle", clase: "zona-mem" },
    { texto: "Citoplasma", x: 600, y: 1462, anclaje: "middle", clase: "zona-cit" },
  ],
  familias: [
    { id: "carbohidratos", x: 190, y: 170 },
    { id: "energia", x: 600, y: 170 },
    { id: "lipidos", x: 1010, y: 170 },
    { id: "proteinas", x: 190, y: 560 },
    { id: "colesterol", x: 1010, y: 560 },
    { id: "nucleotidos", x: 190, y: 880 },
  ],
  nodos: sobre(ESCENA_CELULA.nodos.filter((n) => !FUERA_MOVIL_CELULA.has(n.id)), {
    "glucolisis": { x: 190, y: 340, corto: "Glucólisis" },
    "activacion-acidos-grasos": { x: 600, y: 340, corto: "Ácidos grasos|activados" },
    "sintesis-palmitato-acido-graso-sintasa": { x: 1010, y: 340, corto: "Síntesis de|lípidos" },
    "transaminacion": { x: 190, y: 760, corto: "Aminoácidos|(catabolismo)" },
    "sintesis-colesterol": { x: 1010, y: 760, corto: "Síntesis de|colesterol" },
    "biosintesis-hormonas-esteroideas": { x: 1010, y: 950, corto: "Hormonas|esteroideas" },
    "purinas-de-novo-imp": { x: 160, y: 1100, corto: "Síntesis de|nucleótidos" },
    "ciclo-urea": { x: 1040, y: 1130, corto: "Ciclo de|la urea" },
    "pirimidinas-de-novo-ump": { x: 460, y: 1290, corto: "Pirimidinas|(UMP)" },
    "biosintesis-aminoacidos": { x: 790, y: 1290, corto: "Síntesis de|aminoácidos" },
    "descarboxilacion-oxidativa-piruvato": { x: 600, y: 590, corto: "Piruvato|→ acetil-CoA" },
    "beta-oxidacion-mitocondrial": { x: 250, y: 770, corto: "β-oxidación" },
    "ciclo-krebs": { x: 600, y: 900, corto: "Krebs" },
    "fosforilacion-oxidativa": { x: 915, y: 770, corto: "Fosforilación" },
    "cadena-respiratoria": { x: 600, y: 1040, corto: "Cadena|respiratoria" },
  }),
};

export const ESCENA_MITOCONDRIA_MOVIL = {
  ...ESCENA_MITOCONDRIA,
  alto: 1500,
  membranas: { externa: 330, interna: 520, ondas: 9 },
  zonas: [
    { texto: "Citosol", x: 36, y: 262, anclaje: "start", clase: "zona-cit" },
    { texto: "Membrana externa", x: 1180, y: 312, anclaje: "end", clase: "zona-mem" },
    { texto: "Matriz mitocondrial", x: 36, y: 1130, anclaje: "start", clase: "zona-mit" },
  ],
  nodos: sobre(ESCENA_MITOCONDRIA.nodos.filter((n) => !FUERA_MOVIL_MITOCONDRIA.has(n.id)), {
    "glucolisis": { x: 330, y: 150, corto: "Glucólisis" },
    "activacion-acidos-grasos": { x: 690, y: 150, corto: "Ácidos grasos" },
    "transaminacion": { x: 1000, y: 150, corto: "Aminoácidos" },
    "ci": { x: 190, y: 425 },
    "coq": { x: 420, y: 425 },
    "ciii": { x: 640, y: 425 },
    "cytc": { x: 830, y: 380 },
    "civ": { x: 1010, y: 425 },
    "atp-sintasa": { x: 1010, y: 540, corto: undefined },
    "cii": { x: 400, y: 600 },
    "descarboxilacion-oxidativa-piruvato": { x: 680, y: 700, corto: "Piruvato|→ acetil-CoA" },
    "nadh": { x: 200, y: 800, corto: undefined },
    "beta-oxidacion-mitocondrial": { x: 250, y: 1010, corto: "β-oxidación" },
    "ciclo-krebs": { x: 640, y: 960, w: 260, h: 260 },
    "intermediarios": { x: 1010, y: 880, corto: "Intermediarios", w: undefined, h: undefined },
    // Tres destinos en diagonal desde 'intermediarios' para que ninguna flecha pase por otro rotulo
    "sintesis-palmitato-acido-graso-sintasa": { x: 800, y: 1215, corto: "Síntesis de|lípidos", w: undefined, h: undefined },
    "biosintesis-aminoacidos": { x: 930, y: 1320, corto: "Síntesis de|aminoácidos", w: undefined, h: undefined },
    "purinas-de-novo-imp": { x: 1040, y: 1420, corto: "Síntesis de|nucleótidos", w: undefined, h: undefined },
  }),
  protones: [
    { x: 300, y1: 620, y2: 480 },
    { x: 760, y1: 640, y2: 470 },
  ],
};

// Mapa de situacion: la ubicacion de cada nivel (migas).
export const MIGAS = {
  celula: ["Mapa metabólico", "Célula eucariota (vista general)"],
  mitocondria: ["Mapa general", "Célula eucariota", "Mitocondria (zoom)"],
};
