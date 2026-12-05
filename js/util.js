// Utilidades DOM y de texto. Sin dependencias.

const SVG_NS = "http://www.w3.org/2000/svg";

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = String(value);
    else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2), value);
    } else if (key === "style" && typeof value === "object") {
      for (const [prop, v] of Object.entries(value)) {
        if (prop.startsWith("--")) node.style.setProperty(prop, v);
        else node.style[prop] = v;
      }
    } else node.setAttribute(key, value === true ? "" : String(value));
  }
  appendChildren(node, children);
  return node;
}

export function appendChildren(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    node.setAttribute(key, value === true ? "" : String(value));
  }
  return node;
}

// Clave comparable: sin acentos, minusculas, espacios colapsados.
export function normKey(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Texto plano seguro: arrays se unen, null/undefined pasan a "".
export function str(value) {
  if (value == null) return "";
  if (Array.isArray(value)) return value.map(str).filter(Boolean).join("; ");
  return String(value).trim();
}

export function strList(value) {
  if (value == null) return [];
  if (Array.isArray(value)) return value.map(str).filter(Boolean);
  const s = str(value);
  return s ? [s] : [];
}

// Corta en el limite de palabra (nunca a mitad de palabra) y anade "…".
export function truncate(text, max) {
  const s = String(text ?? "");
  if (s.length <= max) return s;
  const corte = s.slice(0, max + 1).replace(/\s+\S*$/, "").replace(/[\s,;:]+$/, "");
  return `${corte || s.slice(0, max - 1)}…`;
}

// Mayuscula inicial. Una letra griega inicial (α, β…) no se pasa a mayuscula: su
// mayuscula (Α, Β…) se confunde con una A o B latina.
const INICIAL_GRIEGA = /^[Ͱ-Ͽ]/;
export function capitalizar(texto) {
  const s = String(texto ?? "");
  if (INICIAL_GRIEGA.test(s)) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Quita frases de metadatos del texto fuente ("listada en el texto", "segun el texto",
// "Tema N" sueltos entre parentesis) y normaliza espacios y puntuacion.
const FRASES_FUENTE = [
  /,?\s*(?:ruta\s+)?listad[ao]s?\s+(?:entre|en|dentro de)\s+[^.;]*?(?:texto|tema\s*\d+)[^.;]*/gi,
  /,?\s*(?:seg[uú]n|en)\s+el\s+texto[^.;]*/gi,
  /\s*\(\s*tema\s*\d+\s*\)/gi,
];
export function cleanText(value) {
  let s = str(value);
  if (!s) return "";
  for (const re of FRASES_FUENTE) s = s.replace(re, "");
  s = s.replace(/^[\s.,;:]+/, "").replace(/\s{2,}/g, " ").replace(/\s+([.,;:])/g, "$1").replace(/\.{2,}$/, ".").trim();
  return capitalizar(s);
}

// Primera(s) frase(s) de un texto hasta max caracteres; si no cabe, corte de palabra.
export function resumenFrase(value, max) {
  const s = cleanText(value);
  if (s.length <= max) return s;
  const frases = s.match(/[^.!?]+[.!?]+/g) ?? [];
  let out = "";
  for (const f of frases) {
    if ((out + f).trim().length > max) break;
    out += f;
  }
  return out.trim() ? out.trim() : truncate(s, max);
}

// Campo de un paso: vacio si el texto dice que no hay dato ("No indicada en el texto").
// Texto de relleno que significa "sin dato": se trata como vacio en toda la web.
const SIN_DATO = /^(no (esta |estan )?(indicad[oa]s?|especificad[oa]s?|disponible)|ninguno|ninguna|n\/?a|-+|—|\.+|sin datos?)|^(no indicad[oa]|no especificad[oa])/;
export function cleanField(value) {
  const s = str(value);
  if (!s) return "";
  const plano = s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  if (SIN_DATO.test(plano)) return "";
  // Relleno dentro de un texto: "(enzima no especificada)" se quita sin dejar parentesis vacios.
  const limpio = s.replace(/\s*\((?:[^()]*\s)?no (?:esta |estan )?(?:indicad|especificad)[a-záéíóúñ]*(?:\s[^()]*)?\)/gi, "").replace(/\s{2,}/g, " ").trim();
  return cleanText(limpio);
}
// Lista de textos sin vacios ni rellenos.
export function listaLimpia(items) {
  return (Array.isArray(items) ? items : []).map((t) => cleanField(t)).filter(Boolean);
}

// Nombre corto de metabolito para chips: sin parentesis finales y truncado.
export function cleanMetabolito(value, max = 36) {
  const full = str(value);
  const sinParentesis = full.replace(/\s*\([^)]*\)\s*$/, "").trim();
  return truncate(sinParentesis || full, max);
}

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

export function safeStorageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Progreso de estudio por ruta: maximo de enzimas reveladas (n) sobre el total (m).
const PROGRESO_KEY = "rutas-progreso-estudio";
export function leeProgresoRuta(id) {
  try {
    const todo = JSON.parse(window.localStorage.getItem(PROGRESO_KEY) || "{}");
    const v = todo[id];
    return v && Number.isFinite(v.n) && Number.isFinite(v.m) ? v : null;
  } catch {
    return null;
  }
}
export function guardaProgresoRuta(id, n, m) {
  try {
    const todo = JSON.parse(window.localStorage.getItem(PROGRESO_KEY) || "{}");
    const prev = todo[id];
    todo[id] = { n: Math.max(n, prev?.n ?? 0), m };
    window.localStorage.setItem(PROGRESO_KEY, JSON.stringify(todo));
  } catch {
    /* almacenamiento bloqueado: el progreso no se guarda */
  }
}

export function safeStorageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* almacenamiento bloqueado: se ignora */
  }
}
