// Indice de compuestos: une variantes (siglas, nombres y CID de quimica.json) en una
// sola entidad y recoge en que pasos de que rutas aparece como sustrato, producto o
// cofactor. Se construye una vez al arrancar. Todo sale de los datos; nada se inventa.
//
// Entidad: { id, nombre, sigla, acronimo, en, cid, img, w, h, esquema, rutas, temas,
//            producidoEn, consumidoEn, cofactorEn, relaciones, pasos }

import { analizaPaso, claveCompuesto } from "./pathway.js";
import { attachHoverCards } from "./hovercard.js";
import { capitalizar } from "./util.js";

// Nombre para mostrar: mayuscula inicial y CoA en su forma habitual.
export function presentable(texto) {
  const s = String(texto ?? "").trim();
  return capitalizar(s)
    .replace(/coash/gi, "CoA-SH")
    .replace(/coa/gi, "CoA");
}

export function buildCompuestos(model) {
  attachHoverCards();
  const quimica = model.quimica ?? {};
  const acronimos = quimica.acronimos ?? {};

  // ---- Union-find sobre claves: siglas, nombres, claves de quimica y "cid:N". ----
  const padre = new Map();
  const buscar = (x) => {
    if (!padre.has(x)) padre.set(x, x);
    let r = x;
    while (padre.get(r) !== r) r = padre.get(r);
    padre.set(x, r);
    return r;
  };
  const unir = (a, b) => {
    const ra = buscar(a);
    const rb = buscar(b);
    if (ra !== rb) padre.set(rb, ra);
  };

  // Registros de presentacion: se fusionan al final, cuando las raices ya son estables.
  const registros = [];
  const sinDatos = () => ({ nombres: [], sigla: "", acronimo: "", en: "", cid: null, img: null, enlace: "", w: undefined, h: undefined, esquema: false });

  for (const [id, v] of Object.entries(acronimos)) {
    const claves = [claveCompuesto(id), claveCompuesto(v.sigla), claveCompuesto(v.nombre)].filter(Boolean);
    if (v.cid) claves.push(`cid:${v.cid}`);
    if (!claves.length) continue;
    claves.slice(1).forEach((c) => unir(claves[0], c));
    buscar(claves[0]);
    registros.push({ clave: claves[0], datos: { ...sinDatos(), nombres: [v.nombre], sigla: v.sigla ?? "", acronimo: v.nombre, en: v.en ?? "", cid: v.cid ?? null } });
  }

  for (const [key, v] of Object.entries(quimica)) {
    if (key === "acronimos" || key === "reactome" || !v || typeof v !== "object") continue;
    const clave = claveCompuesto(key);
    if (!clave) continue;
    buscar(clave);
    if (v.cid) unir(clave, `cid:${v.cid}`);
    registros.push({ clave, datos: { ...sinDatos(), nombres: [key], en: v.en ?? "", cid: v.cid ?? null, img: v.img ?? null, enlace: v.enlace ?? "", w: v.w, h: v.h, esquema: v.fuente === "schematic" } });
  }

  // Fusion por raiz final: primer valor no vacio de cada campo gana.
  const info = new Map();
  for (const { clave, datos } of registros) {
    const r = buscar(clave);
    const prev = info.get(r) ?? sinDatos();
    const next = { ...prev, nombres: [...prev.nombres, ...datos.nombres] };
    for (const campo of ["sigla", "acronimo", "en", "cid", "img", "enlace"]) {
      if (!prev[campo] && datos[campo]) next[campo] = datos[campo];
    }
    if (!prev.w && datos.w) { next.w = datos.w; next.h = datos.h; }
    next.esquema = prev.esquema || datos.esquema;
    info.set(r, next);
  }

  // ---- Entidades: una por raiz. Se crean tambien para nombres solo de pasos. ----
  const entidades = new Map(); // raiz -> entidad
  const usados = new Set();
  const slug = (texto) => String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  function entidadDe(nombre, sigla) {
    const claves = [claveCompuesto(nombre), sigla ? claveCompuesto(sigla) : ""].filter(Boolean);
    if (!claves.length) return null;
    // Si la sigla ya es conocida, manda su grupo; si no, el nombre.
    let raiz = null;
    for (const c of claves) {
      if (padre.has(c)) { raiz = buscar(c); break; }
    }
    if (!raiz) {
      raiz = claves[0];
      buscar(raiz);
    }
    let e = entidades.get(raiz);
    if (e) return e;
    const datos = info.get(raiz) ?? { nombres: [], sigla: "", acronimo: "", en: "", cid: null, img: null, w: undefined, h: undefined, esquema: false };
    // Nombre visible: el completo del acronimo, o la forma mas corta de quimica, o el del paso.
    const nombreVisible = datos.acronimo
      || [...datos.nombres].sort((a, b) => a.length - b.length)[0]
      || nombre;
    const base = slug(datos.sigla || nombreVisible) || slug(nombre) || raiz;
    let id = base;
    for (let n = 2; usados.has(id); n++) id = `${base}-${n}`;
    usados.add(id);
    e = {
      id,
      raiz,
      nombre: presentable(nombreVisible),
      sigla: datos.sigla || "",
      acronimo: datos.acronimo || "",
      en: datos.en || "",
      cid: datos.cid || null,
      img: datos.img || null,
      enlace: datos.enlace || "",
      w: datos.w,
      h: datos.h,
      esquema: !!datos.esquema,
      claves: new Set(datos.nombres.map(claveCompuesto)),
      terminos: new Set(),
      pasos: [],
      rutas: new Set(),
      temas: new Set(),
      producidoEn: [],
      consumidoEn: [],
      cofactorEn: [],
      relaciones: [],
    };
    for (const c of [claveCompuesto(nombre), ...e.claves, sigla ? claveCompuesto(sigla) : ""]) if (c) e.claves.add(c);
    entidades.set(raiz, e);
    return e;
  }

  // Compuesto de un paso -> entidad (sin crear basura para cadenas vacias).
  const porClave = new Map(); // clave de nombre -> entidad (cache)
  function entidadPaso(nombre, sigla) {
    const k = claveCompuesto(nombre) || claveCompuesto(sigla);
    if (!k) return null;
    if (porClave.has(k)) return porClave.get(k);
    const e = entidadDe(nombre, sigla);
    if (e) porClave.set(k, e);
    return e;
  }

  // ---- Recorrido de las rutas: pasos, flujos y cofactores. ----
  const pasosCount = { total: 0 };
  for (const ruta of model.rutas) {
    const analisis = ruta.pasos.map((p) => analizaPaso(p, ruta, quimica));
    const ref = (c) => ({ nombre: c.nombre, sigla: c.sigla ?? "" });
    analisis.forEach((a, i) => {
      pasosCount.total++;
      const registro = {
        rutaId: ruta.id,
        nombre: ruta.nombre,
        tema: ruta.tema,
        n: a.n,
        enzima: a.enz,
        sust: a.sust.map(ref),
        prod: a.prod.map(ref),
        // Flujo: de donde viene la materia y a donde va (primer compuesto de cada lado).
        viene: (i > 0 ? analisis[i - 1].prod : []).map(ref),
        va: (i + 1 < analisis.length ? analisis[i + 1].sust : []).map(ref),
      };
      const vistos = new Set();
      const sustKeys = new Set(a.sust.map((c) => claveCompuesto(c.nombre)));
      const prodKeys = new Set(a.prod.map((c) => claveCompuesto(c.nombre)));

      for (const c of a.sust) {
        const e = entidadPaso(c.nombre, c.sigla);
        if (!e) continue;
        e.consumidoEn.push({ ...registro, rol: "sustrato" });
        e.pasos.push({ rol: "sustrato", ...registro });
        e.rutas.add(ruta.id); e.temas.add(ruta.tema);
        vistos.add(e.id);
      }
      for (const c of a.prod) {
        const e = entidadPaso(c.nombre, c.sigla);
        if (!e) continue;
        e.producidoEn.push({ ...registro, rol: "producto" });
        e.pasos.push({ rol: "producto", ...registro });
        e.rutas.add(ruta.id); e.temas.add(ruta.tema);
        vistos.add(e.id);
      }
      // Cofactores y moleculas energeticas: etiquetas del paso con su direccion.
      const cof = [
        ...a.chips.map((c) => ({ nombre: c.nombre, sigla: c.sigla, d: c.d ?? null })),
        ...a.sustCof.map((c) => ({ nombre: c.nombre, sigla: c.sigla ?? "", d: "in" })),
        ...a.prodCof.map((c) => ({ nombre: c.nombre, sigla: c.sigla ?? "", d: "out" })),
      ];
      for (const c of cof) {
        const k = claveCompuesto(c.nombre) || claveCompuesto(c.sigla);
        if (!k || sustKeys.has(k) || prodKeys.has(k)) continue;
        const e = entidadPaso(c.nombre || c.sigla, c.sigla);
        if (!e || vistos.has(e.id)) continue;
        vistos.add(e.id);
        e.cofactorEn.push({ ...registro, rol: "cofactor", d: c.d });
        e.pasos.push({ rol: "cofactor", d: c.d, ...registro });
        e.rutas.add(ruta.id); e.temas.add(ruta.tema);
      }
    });
  }

  // ---- Relaciones entre rutas (relaciones.json y conexiones) por metabolito. ----
  const porClaveEntidad = new Map();
  for (const e of entidades.values()) for (const k of e.claves) if (!porClaveEntidad.has(k)) porClaveEntidad.set(k, e);
  for (const edge of model.edges) {
    const k = claveCompuesto(edge.metabolito);
    const e = k ? porClaveEntidad.get(k) : null;
    if (e) e.relaciones.push(edge);
  }

  // ---- Indice de busqueda: cualquier nombre o sigla -> id de entidad. ----
  const porNombre = new Map();
  for (const e of entidades.values()) {
    for (const c of e.claves) if (!porNombre.has(c)) porNombre.set(c, e.id);
    if (e.sigla) porNombre.set(claveCompuesto(e.sigla), e.id);
    e.terminos = new Set([e.nombre, e.sigla, e.acronimo, e.en].filter((t) => t && t.length >= 3));
  }
  const porId = new Map([...entidades.values()].map((e) => [e.id, e]));

  const todas = [...entidades.values()];
  // Catalogo: en alguna ruta y con estructura o en dos o mas rutas.
  const lista = todas.filter((e) => e.rutas.size > 0 && (e.cid || e.img || e.rutas.size >= 2));

  for (const e of todas) {
    e.nRutas = e.rutas.size;
    e.nTemas = e.temas.size;
  }

  const indice = {
    entidades: todas,
    porId,
    stats: {
      compuestos: lista.length,
      conEstructura: lista.filter((e) => e.cid || e.img).length,
      masDeDosRutas: lista.filter((e) => e.rutas.size >= 2).length,
      pasos: pasosCount.total,
    },
    // Busca por cualquier nombre, sigla o id. Devuelve la entidad o null.
    buscar(texto) {
      if (!texto) return null;
      const id = String(texto);
      if (porId.has(id)) return porId.get(id);
      const k = claveCompuesto(id);
      const hit = porNombre.get(k);
      return hit ? porId.get(hit) : null;
    },
  };
  return indice;
}

// Texto normalizado (sin acentos, minusculas) con mapa a posiciones del original.
export function normalizaConMapa(texto) {
  const norm = [];
  const mapa = [];
  let i = 0;
  for (const ch of String(texto)) {
    const n = ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    for (const c of n) {
      norm.push(c);
      mapa.push(i);
    }
    i += ch.length;
  }
  return { norm: norm.join(""), mapa, original: String(texto) };
}

// Fragmentos de los apuntes donde aparece el compuesto (nombre o sigla, palabra completa).
// Son citas literales del campo, recortadas a unos 200 caracteres.
export function apuntesDe(entidad, model) {
  const terminos = [...entidad.terminos]
    .map((t) => claveCompuesto(t) && t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim())
    .filter((t) => t && t.length >= 3);
  if (!terminos.length) return [];
  const re = new RegExp(`(?<![a-z0-9])(${[...new Set(terminos)].map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![a-z0-9])`);
  const out = [];
  const pone = (ruta, campo, texto) => {
    if (!texto) return;
    const m = normalizaConMapa(texto);
    const hit = re.exec(m.norm);
    if (!hit) return;
    const ini = m.mapa[hit.index];
    const finIdx = hit.index + hit[0].length - 1;
    const fin = m.mapa[finIdx] + 1;
    const orig = m.original;
    let a = Math.max(0, ini - 80);
    let b = Math.min(orig.length, fin + 110);
    if (a > 0) { const sp = orig.indexOf(" ", a); if (sp > 0 && sp < ini) a = sp + 1; }
    if (b < orig.length) { const sp = orig.lastIndexOf(" ", b); if (sp > fin) b = sp; }
    let frag = orig.slice(a, b).trim();
    if (frag.length > 200) frag = `${frag.slice(0, 199).trimEnd()}…`;
    out.push({
      rutaId: ruta.id,
      ruta: ruta.nombre,
      tema: ruta.tema,
      campo,
      texto: `${a > 0 ? "…" : ""}${frag}${b < orig.length ? "…" : ""}`,
    });
  };
  for (const ruta of model.rutas) {
    pone(ruta, "resumen", ruta.resumen);
    ruta.regulacion.forEach((r) => pone(ruta, "regulación", r));
    ruta.enfermedades.forEach((r) => pone(ruta, "enfermedades", r));
    ruta.pasos.forEach((p) => pone(ruta, `nota del paso ${p.n}`, p.nota));
  }
  return out;
}
