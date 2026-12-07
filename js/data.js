// Carga tolerante de data/tema13..20.json y data/relaciones.json.
// Un fichero ausente o mal formado no tumba la app: se registra y se omite.

import { DATA_BASE, TEMA_NUMBERS, TEMAS, TIPO_KEYS } from "./config.js";
import { str, strList, normKey } from "./util.js";

async function readJson(url) {
  // Cache por defecto: la precarga (index.html) se reutiliza y las visitas repetidas no vuelven a descargar
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// Devuelve { temas: [{numero,titulo,rutas}], relaciones: [...], warnings: [] }
export async function loadData(base = DATA_BASE) {
  const sources = TEMA_NUMBERS.map((n) => ({
    label: `tema${n}.json`,
    kind: "tema",
    numero: n,
    promise: readJson(`${base}tema${n}.json`),
  }));
  sources.push({
    label: "relaciones.json",
    kind: "relaciones",
    promise: readJson(`${base}relaciones.json`),
  });

  const results = await Promise.allSettled(sources.map((s) => s.promise));

  const warnings = [];
  const missing = [];
  const temas = [];
  let relaciones = [];

  results.forEach((result, i) => {
    const source = sources[i];
    if (result.status === "rejected") {
      // relaciones.json es opcional: su ausencia no es un aviso.
      if (source.kind === "tema") missing.push(source.label);
      return;
    }
    try {
      if (source.kind === "tema") {
        temas.push(normalizeTema(result.value, source.numero));
      } else {
        relaciones = normalizeRelaciones(result.value?.relaciones);
      }
    } catch (error) {
      warnings.push(`${source.label} tiene un formato inesperado (${error.message}).`);
    }
  });

  if (missing.length) {
    warnings.unshift(`Sin datos todavía para: ${missing.join(", ")}.`);
  }

  return { temas, relaciones, warnings };
}

export function normalizeTema(raw, fallbackNumero) {
  const numero = Number(raw?.tema) || fallbackNumero;
  const rutasRaw = Array.isArray(raw?.rutas) ? raw.rutas : [];
  const rutas = rutasRaw
    .filter((r) => r && typeof r === "object")
    .map((r, i) => normalizeRuta(r, numero, i));
  return {
    numero,
    titulo: str(raw?.titulo) || TEMAS[numero]?.corto || `Tema ${numero}`,
    rutas,
  };
}

function normalizePaso(p, i) {
  return {
    n: Number(p?.n) || i + 1,
    sustrato: str(p?.sustrato),
    enzima: str(p?.enzima),
    producto: str(p?.producto),
    cofactores: strList(p?.cofactores),
    nota: str(p?.nota),
  };
}

function normalizeRuta(r, tema, i) {
  const pasos = (Array.isArray(r.pasos) ? r.pasos : [])
    .filter((p) => p && typeof p === "object")
    .map(normalizePaso);
  return {
    id: str(r.id) || `t${tema}-${i + 1}`,
    tema,
    nombre: str(r.nombre) || str(r.id) || `Ruta ${i + 1}`,
    localizacion: str(r.localizacion),
    resumen: str(r.resumen),
    balance: str(r.balance),
    pasos,
    regulacion: strList(r.regulacion),
    enfermedades: strList(r.enfermedades),
    conexiones: (Array.isArray(r.conexiones) ? r.conexiones : [])
      .filter((c) => c && typeof c === "object")
      .map((c) => ({ ruta_id: str(c.ruta_id), via: str(c.via) }))
      .filter((c) => c.ruta_id),
  };
}

export function normalizeRelaciones(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r) => r && typeof r === "object")
    .map((r) => {
      const tipo = normKey(r.tipo);
      return {
        de: str(r.de),
        a: str(r.a),
        metabolito: str(r.metabolito),
        tipo: TIPO_KEYS.includes(tipo) ? tipo : "conexion",
        nota: str(r.nota),
      };
    })
    .filter((r) => r.de && r.a);
}
