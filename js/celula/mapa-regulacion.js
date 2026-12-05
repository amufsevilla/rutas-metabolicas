// Clasificador de regulacion por palabras clave.
// Entrada: el texto `regulacion` de una ruta (array de frases, como en data/tema*.json).
// Salida: { activa: [frases], inhibe: [frases], sinDatos: boolean }.
// Regla: cada frase se parte en oraciones (".", ";"). Una oracion es "inhibe" si contiene
// inhib*, retroinhib*, reprim* o disminuy*; es "activa" si contiene activ*, estimul*,
// aument*, induc*, potenci*, favorec*, increment* o los simbolos ↑ / ⇑.
// Una oracion puede contar en ambas listas (p. ej. "activa X e inhibe Y").
// Limitaciones: no detecta negaciones ("no inhibe"); el texto del tema se usa tal cual.

const INHIBE = /\b(inhib\w*|retroinhib\w*|reprim\w*|disminuy\w*)/i;
const ACTIVA = /(\bactiv\w*|\bestimul\w*|\baument\w*|\binduc\w*|\bpotenci\w*|\bfavorec\w*|\bincrement\w*|[↑⇑])/i;

export function oraciones(frase) {
  return String(frase || "")
    .split(/[.;]\s+|[.;]$/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function clasificarRegulacion(textos) {
  const activa = [];
  const inhibe = [];
  for (const frase of Array.isArray(textos) ? textos : [textos]) {
    for (const oracion of oraciones(frase)) {
      if (INHIBE.test(oracion)) inhibe.push(oracion);
      if (ACTIVA.test(oracion)) activa.push(oracion);
    }
  }
  return { activa, inhibe, sinDatos: activa.length === 0 && inhibe.length === 0 };
}

// Una linea para la insignia: la primera oracion de cada tipo, recortada.
export function explicacionCorta(clasificacion, max = 140) {
  const partes = [];
  if (clasificacion.activa.length) partes.push(clasificacion.activa[0]);
  if (clasificacion.inhibe.length) partes.push(clasificacion.inhibe[0]);
  const texto = partes.join(" · ");
  if (texto.length <= max) return texto;
  return texto.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}
