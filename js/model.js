// Construye el modelo de grafo a partir de temas y relaciones.
// Fuentes de aristas: relaciones.json y conexiones de cada ruta.
// Aristas colgantes (ids inexistentes) se descartan sin error.

import { TEMAS } from "./config.js";
import { normKey, str } from "./util.js";

// "Glucosa + ATP", "A, B", "A; B", "A / B" -> lista de metabolitos.
// El separador "+" exige espacios a ambos lados para no romper "NAD+".
export function splitMetabolitos(text) {
  return str(text)
    .split(/\s\+\s|;|,\s|\s\/\s/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function buildModel({ temas, relaciones }) {
  const rutas = [];
  const usedIds = new Set();

  for (const tema of temas) {
    for (const ruta of tema.rutas) {
      let id = ruta.id;
      let suffix = 2;
      while (usedIds.has(id)) id = `${ruta.id}-${suffix++}`;
      usedIds.add(id);
      ruta.id = id;
      rutas.push(ruta);
    }
  }

  const byId = new Map(rutas.map((r) => [r.id, r]));
  const edgeMap = new Map();
  let dangling = 0;

  const addEdge = ({ de, a, metabolito = "", tipo, nota = "", origen }) => {
    if (!byId.has(de) || !byId.has(a)) {
      dangling++;
      return;
    }
    if (de === a) return;
    const pair = [de, a].sort().join("||");
    const key = `${pair}|${normKey(metabolito)}`;
    const prev = edgeMap.get(key);
    if (prev) {
      // Una relacion explicita sustituye a una conexion implicita equivalente.
      if (prev.tipo === "conexion" && tipo !== "conexion") prev.tipo = tipo;
      if (!prev.nota && nota) prev.nota = nota;
      return;
    }
    edgeMap.set(key, {
      id: key,
      source: de,
      target: a,
      metabolito,
      tipo,
      nota,
      origen,
      pairIndex: 0,
      pairTotal: 1,
    });
  };

  for (const rel of relaciones) {
    addEdge({ de: rel.de, a: rel.a, metabolito: rel.metabolito, tipo: rel.tipo, nota: rel.nota, origen: "relacion" });
  }
  for (const ruta of rutas) {
    for (const c of ruta.conexiones) {
      addEdge({ de: ruta.id, a: c.ruta_id, metabolito: c.via, tipo: "conexion", origen: "conexion" });
    }
  }

  const edges = [...edgeMap.values()];

  // Indices para separar aristas que unen el mismo par de rutas (curvas).
  const pairs = new Map();
  for (const e of edges) {
    const p = [e.source, e.target].sort().join("||");
    pairs.set(p, (pairs.get(p) ?? []).concat(e));
  }
  for (const group of pairs.values()) {
    group.forEach((e, i) => {
      e.pairIndex = i;
      e.pairTotal = group.length;
    });
  }

  // Metabolitos: productores, consumidores y aristas donde aparecen.
  const metabolitos = new Map();
  const touch = (label) => {
    const key = normKey(label);
    if (!key) return null;
    let m = metabolitos.get(key);
    if (!m) {
      m = { key, nombre: label.trim(), producen: new Set(), consumen: new Set(), edges: new Set(), rutas: new Set() };
      metabolitos.set(key, m);
    }
    return m;
  };

  for (const ruta of rutas) {
    ruta.metKeys = new Set();
    for (const paso of ruta.pasos) {
      for (const s of splitMetabolitos(paso.sustrato)) {
        const m = touch(s);
        if (!m) continue;
        m.consumen.add(ruta.id);
        m.rutas.add(ruta.id);
        ruta.metKeys.add(m.key);
      }
      for (const p of splitMetabolitos(paso.producto)) {
        const m = touch(p);
        if (!m) continue;
        m.producen.add(ruta.id);
        m.rutas.add(ruta.id);
        ruta.metKeys.add(m.key);
      }
    }
  }
  for (const e of edges) {
    const m = touch(e.metabolito);
    if (!m) continue;
    m.edges.add(e.id);
    m.rutas.add(e.source);
    m.rutas.add(e.target);
  }

  for (const ruta of rutas) {
    ruta.searchText = normKey(
      [ruta.nombre, ruta.resumen, ruta.localizacion, ...ruta.pasos.flatMap((p) => [p.enzima, p.sustrato, p.producto])].join(" ")
    );
  }

  const temasInfo = temas
    .slice()
    .sort((a, b) => a.numero - b.numero)
    .map((t) => ({
      numero: t.numero,
      titulo: t.titulo,
      corto: TEMAS[t.numero]?.corto ?? t.titulo,
      count: rutas.filter((r) => r.tema === t.numero).length,
    }));

  const tiposCount = {};
  for (const e of edges) tiposCount[e.tipo] = (tiposCount[e.tipo] ?? 0) + 1;

  return {
    temas: temasInfo,
    rutas,
    byId,
    edges,
    metabolitos,
    tiposCount,
    stats: {
      rutas: rutas.length,
      relaciones: relaciones.length,
      aristas: edges.length,
      dangling,
      metabolitos: metabolitos.size,
    },
  };
}

// Recorrido: rutas que producen/consumen un metabolito y sus aristas.
export function recorridoFor(model, key) {
  const m = model.metabolitos.get(key);
  if (!m) return null;
  return {
    key,
    nombre: m.nombre,
    producen: m.producen,
    consumen: m.consumen,
    edges: m.edges,
    rutas: m.rutas,
  };
}
