// Modelo de datos del mapa: carga de rutas y relaciones (solo lectura de data/),
// familias, indices, conexiones entre rutas y busqueda. Sin DOM: se prueba en node.
import { clasificarRegulacion, explicacionCorta } from "./mapa-regulacion.js";

export const FAMILIAS = [
  { id: "carbohidratos", nombre: "Carbohidratos", color: "#f2a13b" },
  { id: "proteinas", nombre: "Proteínas", color: "#4db8e6" },
  { id: "lipidos", nombre: "Lípidos", color: "#e9d15a" },
  { id: "nucleotidos", nombre: "Nucleótidos", color: "#a998f5" },
  { id: "colesterol", nombre: "Colesterol", color: "#48c79a" },
  { id: "hormonas", nombre: "Hormonas esteroideas", color: "#f0708f" },
  { id: "energia", nombre: "Energía y general", color: "#aeb9c9" },
];

const ENERGIA = new Set([
  "catabolismo", "anabolismo", "ciclo-de-krebs", "ciclo-krebs", "cadena-respiratoria",
  "ciclo-q", "fosforilacion-oxidativa", "cadena-transportadora-fosforilacion-oxidativa",
  "lanzadera-glicerol-3-fosfato", "lanzadera-malato-aspartato", "lanzadera-malato",
  "termogenesis-tejido-adiposo-marron", "sintesis-glucosa-6-fosfato",
  "descarboxilacion-oxidativa-piruvato", "anaplerosis-piruvato-carboxilasa",
  "sintesis-hemo", "degradacion-hemo", "interconexion-krebs-urea",
]);
const HORMONAS = new Set([
  "biosintesis-hormonas-esteroideas", "cortisol", "aldosterona", "androgenos", "estrogenos",
  "mecanismo-accion-hormonas-esteroideas", "eliminacion-hormonas-esteroideas",
]);
const CARBOHIDRATOS_T17 = new Set(["via-pentosas-fosfato-nadph"]);

// Familia de una ruta: por id explicito y, si no, por tema de la asignatura.
export function familiaDe(ruta) {
  const id = ruta.id;
  if (ENERGIA.has(id)) return "energia";
  if (HORMONAS.has(id)) return "hormonas";
  if (CARBOHIDRATOS_T17.has(id)) return "carbohidratos";
  switch (Number(ruta.tema)) {
    case 14: case 15: case 16: return "carbohidratos";
    case 17: return "lipidos";
    case 18: return "proteinas";
    case 19: return "nucleotidos";
    case 20: return "colesterol";
    default: return "energia";
  }
}

// Carga los datos (fetch relativo a la raiz del sitio). Devuelve el modelo.
export async function cargarModelo(base = "") {
  const temas = [13, 14, 15, 16, 17, 18, 19, 20];
  const respuestas = await Promise.all([
    ...temas.map((t) => fetch(`${base}data/tema${t}.json`).then((r) => r.json())),
    fetch(`${base}data/relaciones.json`).then((r) => r.json()),
  ]);
  const rutas = [];
  temas.forEach((t, i) => {
    for (const r of respuestas[i].rutas) rutas.push({ ...r, tema: t, familia: familiaDe({ ...r, tema: t }) });
  });
  return construirModelo(rutas, respuestas[temas.length].relaciones);
}

export function construirModelo(rutas, relaciones) {
  const porId = new Map(rutas.map((r) => [r.id, r]));
  for (const r of rutas) {
    r.regulacionClasif = clasificarRegulacion(r.regulacion);
    r.regulacionCorta = explicacionCorta(r.regulacionClasif);
  }
  const relacionesDe = new Map();
  for (const e of relaciones) {
    for (const id of [e.de, e.a]) {
      if (!relacionesDe.has(id)) relacionesDe.set(id, []);
      relacionesDe.get(id).push(e);
    }
  }
  const familias = FAMILIAS.map((f) => ({ ...f, rutas: rutas.filter((r) => r.familia === f.id).map((r) => r.id) }));
  return {
    rutas,
    porId,
    relaciones,
    familias,
    colorDe: (id) => (FAMILIAS.find((f) => f.id === id) || FAMILIAS[FAMILIAS.length - 1]).color,
    conexionesDe(id) {
      return relacionesDe.get(id) || [];
    },
    // Frase en castellano para una relacion vista desde la ruta `id`.
    fraseConexion(e, id) {
      const otro = e.de === id ? e.a : e.de;
      const nombre = porId.get(otro)?.nombre || otro;
      const m = e.metabolito;
      if (e.tipo === "regulacion" || e.tipo === "hormonal" || e.tipo === "enfermedad") {
        return e.de === id ? `Regula a ${nombre} (${m})` : `Regulada por ${nombre} (${m})`;
      }
      if (e.de === id) return `Aporta ${m} a ${nombre}`;
      return `Recibe ${m} de ${nombre}`;
    },
    buscar(texto, limite = 12) {
      const q = normaliza(texto);
      if (!q) return [];
      const hits = [];
      for (const r of rutas) {
        const campo = normaliza(`${r.nombre} ${r.id}`);
        if (campo.includes(q)) hits.push({ tipo: "ruta", id: r.id, texto: r.nombre, pista: `Ruta · ${nombreFamilia(r.familia)}`, prioridad: campo.startsWith(q) ? 0 : 1 });
      }
      for (const t of TERMINOS) {
        const campo = normaliza(`${t.texto} ${t.pistas || ""}`);
        if (campo.includes(q)) hits.push({ ...t, prioridad: normaliza(t.texto).startsWith(q) ? 0 : 1 });
      }
      hits.sort((a, b) => a.prioridad - b.prioridad || a.texto.localeCompare(b.texto, "es"));
      return hits.slice(0, limite);
    },
  };
}

export function nombreFamilia(id) {
  return (FAMILIAS.find((f) => f.id === id) || { nombre: "General" }).nombre;
}

export function normaliza(s) {
  return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

// Terminos no-ruta que se pueden buscar: compartimentos, estructuras y ejemplos de inhibidores.
// `nodo` indica el nodo del mapa (nivel 1 o 2) al que lleva la busqueda.
export const TERMINOS = [
  { tipo: "compartimento", texto: "Membrana plasmática", pistas: "compartimento membrana", nivel: 1, nodo: "membrana-plasmatica" },
  { tipo: "compartimento", texto: "Citoplasma", pistas: "compartimento citosol", nivel: 1, nodo: "citoplasma" },
  { tipo: "compartimento", texto: "Matriz mitocondrial", pistas: "compartimento mitocondria", nivel: 2, nodo: "matriz" },
  { tipo: "compartimento", texto: "Membrana interna mitocondrial", pistas: "compartimento cristas", nivel: 2, nodo: "membrana-interna" },
  { tipo: "compartimento", texto: "Espacio intermembrana", pistas: "compartimento", nivel: 2, nodo: "espacio-intermembrana" },
  { tipo: "estructura", texto: "Complejo I (NADH deshidrogenasa)", pistas: "CI cadena respiratoria rotenona", nivel: 2, nodo: "ci" },
  { tipo: "estructura", texto: "Complejo II (succinato deshidrogenasa)", pistas: "CII FADH2", nivel: 2, nodo: "cii" },
  { tipo: "estructura", texto: "Complejo III (citocromo bc1)", pistas: "CIII antimicina A", nivel: 2, nodo: "ciii" },
  { tipo: "estructura", texto: "Complejo IV (citocromo c oxidasa)", pistas: "CIV oxígeno", nivel: 2, nodo: "civ" },
  { tipo: "estructura", texto: "ATP sintasa", pistas: "fosforilacion oxidativa ATP H+", nivel: 2, nodo: "atp-sintasa" },
  { tipo: "estructura", texto: "Coenzima Q (ubiquinona)", pistas: "CoQ ubiquinona", nivel: 2, nodo: "coq" },
  { tipo: "estructura", texto: "Citocromo c", pistas: "cit c", nivel: 2, nodo: "cytc" },
  { tipo: "inhibidor", texto: "Rotenona (inhibe el complejo I)", pistas: "inhibidor complejo I", nivel: 2, nodo: "ci" },
  { tipo: "inhibidor", texto: "Antimicina A (inhibe el complejo III)", pistas: "inhibidor complejo III", nivel: 2, nodo: "ciii" },
  { tipo: "inhibidor", texto: "Oligomicina (inhibe la ATP sintasa)", pistas: "inhibidor ATP sintasa", nivel: 2, nodo: "atp-sintasa" },
];
