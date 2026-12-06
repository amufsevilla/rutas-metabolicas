// Capa de cadenas (SVG + imagenes HTML): dibuja las cadenas de las rutas en el nivel de detalle
// que corresponde a la escala de la camara (lod(k)). Solo dibuja lo que cae en el encuadre.
// Las imagenes de estructura (LOD3) son <img> en una capa superpuesta que sigue a la camara.
// Rotulos: cada texto que puede cortarse lleva data-tip (texto completo, ver tooltip.js) y una zona
// de toque transparente >= 24 px (44 tactil) recortada al lienzo visible.
import { ZONA_TITULO, lod, disposicion, FS, textoVisible, anchoTexto, nodoDeMetabolito, imagenDe, LOD_UMBRAL, ZONAS_MITO, TARJETA, NOMBRE_CORTO, esPrincipal, resolverNiveles, acorta } from "./cadenas-datos.js";
import { el } from "./mapa-arte.js";
import { datosTip, toquePx } from "./tooltip.js";
import { CAPA_DE_ZONA, cajasEtiquetas } from "./organulos.js";

const KMAX_CADENA = 4.2;
const TIT3 = 7.5;      // titulo de la cadena en el nivel 3 (en unidades de mundo)
const MARGEN = 30;     // margen de encuadre (px de pantalla) para el culling
const ENLACE3 = "Ver ruta completa ↗";
const PUNTA_PX = 10;   // punta de las conexiones entre cadenas: tamano en pantalla (px), sea cual sea el zoom
// Candidatos de la pastilla de metabolito sobre su conexion: fraccion del trazo y desplazamiento lateral (u. de mundo)
const TS_PASTILLA = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88];
const DS_PASTILLA = [0, 10, -10, 20, -20, 30, -30, 42, -42, 56, -56];

// Cofactor de un paso en el nivel 2: a la derecha de la flecha, en el hueco entre filas si el paso salta de fila
// o centrado sobre la flecha en la misma fila (siempre en el hueco libre entre pastillas)
function chipNivel2(f) {
  const t = f.chips.length > 1 ? `${f.chips[0]}+` : f.chips[0];
  if (f.salto) return { t, x: (f.x1 + f.x2) / 2 + 5, y: (f.y1 + f.y2) / 2 + 2.2, anchor: "start" };
  return { t, x: (f.x1 + f.x2) / 2, y: f.y1 - 2.5, anchor: "middle" };
}

// Fila del titulo en el nivel 3 (titulo recortado, insignias y enlace), en coordenadas locales de la cadena.
// tope: borde derecho permitido (local); por defecto, el de la caja. En pantallas estrechas se pasa el ancho visible.
function filaNivel3(c, G, tope = Infinity) {
  const reg = c.regulacion;
  const sitioReg = (reg.activa.length ? 10 : 0) + (reg.inhibe.length ? 10 : 0);
  const limite = Math.min(G.caja.x1 - 4, tope) - anchoTexto(ENLACE3, TIT3) - 8 - sitioReg;
  let t = G.titulo ? G.titulo.t : "";
  while (G.titulo && G.titulo.x + anchoTexto(t, TIT3) > limite && t.length > 6) t = t.slice(0, -2).trimEnd();
  if (G.titulo && t !== G.titulo.t) t = t.replace(/\s*$/, "") + "…";
  const x0 = G.titulo ? G.titulo.x : 0;
  return { t, x0, x1: x0 + anchoTexto(t, TIT3) + 8 + sitioReg + 4 + anchoTexto(ENLACE3, TIT3) };
}

// margenes(): { l, r, t, b } en px del lienzo ocupados por controles (se excluyen al encuadrar una cadena)
export function crearCapaCadenas({ cad, overlay, quimica = {}, manifiesto = {}, alSeleccionar = () => {}, nombreFamilia = (f) => f, margenes = () => ({ l: 0, r: 0, t: 0, b: 0 }) }) {
  const estado = { escena: "celula", sel: null, off: new Set(), k: 1, lod: 0, w: 1, h: 1, visibles: 0, rels: 0, tx: 0, ty: 0, vis: null, gesto: false, pendiente: false };
  // Linea secundaria del rotulo de una ruta: pasos, familia y tema
  const subRuta = (c) => [`${c.pasos} ${c.pasos === 1 ? "paso" : "pasos"}`, nombreFamilia(c.familia), c.tema ? `Tema ${c.tema}` : "", `Ubicación: ${ZONA_TITULO[c.zona] || c.zona}`].filter(Boolean).join(" · ");
  let grupo = null;
  let grupoRel = null;
  let grupoNodos = null;
  let marcaRel = null;   // punta de las conexiones: tamano fijo en pantalla (se ajusta al zoom en actualizar)
  const cacheGeo = new Map();
  let ultimoPunto = null;
  // Capas del panel (true = visibles). Las cadenas de una capa oculta no se dibujan (ni sus fantasmas).
  const capas = { mitocondriales: true, citoplasmaticas: true, membranas: true, regulacion: true, peroxisomas: true, reticulo: true, nucleo: true, lisosomas: true, tejidos: true };
  const capaVisible = (zona) => capas[CAPA_DE_ZONA[zona]] !== false;
  // Fantasmas: marca en cada compartimento secundario de una ruta; pulsarla selecciona la ruta real
  const fantasmas = [];
  function construirFantasmas() {
    const g = el("g", { class: "cad-fantasmas" });
    for (const f of cad.fantasmas || []) {
      const c = cad.porId.get(f.id);
      if (!c) continue;
      const nom = ZONA_TITULO[f.comp] || f.comp;
      const fg = el("g", {
        class: "fantasma", "data-id": c.id, "data-comp": f.comp, role: "button", tabindex: "0",
        "data-tip": `También ocurre en: ${nom}`, "aria-label": `${c.nombre}: también ocurre en ${nom}. Abrir la ruta`,
      }, [
        el("circle", { cx: f.x, cy: f.y, r: 9, class: "fantasma-anillo", stroke: c.color }),
        el("path", { d: `M${f.x - 4} ${f.y + 1.5} l2.6 -2.6 M${f.x + 1.4} ${f.y - 1.5} l2.6 -2.6`, class: "fantasma-enlace", fill: "none", stroke: c.color }),
      ]);
      g.append(fg);
      fantasmas.push({ el: fg, zona: c.zona, comp: f.comp, fam: c.familia });
    }
    return g;
  }
  function aplicarFantasmas() {
    for (const f of fantasmas) {
      const vis = estado.escena === "celula" && capaVisible(f.zona) && capaVisible(f.comp) && !estado.off.has(f.fam);
      if (f.vis !== vis) { f.vis = vis; f.el.style.display = vis ? "" : "none"; }
    }
  }

  // ----- Datos por escena -----
  const posDe = (id) => (estado.escena === "mitocondria" ? cad.pos2 : cad.pos1).get(id) || null;
  const listaEscena = () => (estado.escena === "mitocondria" ? cad.lista.filter((c) => cad.pos2.has(c.id)) : cad.lista);
  function geo(c, nivel) {
    const clave = `${c.id}|${nivel}`;
    let g = cacheGeo.get(clave);
    if (!g) {
      g = disposicion(c, nivel, { clave: c.clave });
      cacheGeo.set(clave, g);
    }
    return g;
  }

  // ----- Montaje en #mundo -----
  function montar(padre) {
    const marca = el("marker", { id: "punta-cad", viewBox: "0 0 10 10", refX: "9", refY: "5", markerUnits: "userSpaceOnUse", markerWidth: "4", markerHeight: "4", orient: "auto" }, [
      el("path", { d: "M0,0 L10,5 L0,10 z", class: "punta-cad" }),
    ]);
    // Punta de las conexiones: userSpaceOnUse con tamano = PUNTA_PX / k (se actualiza en actualizar)
    marcaRel = el("marker", { id: "punta-rel-cad", viewBox: "0 0 10 10", refX: "10", refY: "5", markerUnits: "userSpaceOnUse", markerWidth: String(PUNTA_PX), markerHeight: String(PUNTA_PX), orient: "auto" }, [
      el("path", { d: "M0,0 L10,5 L0,10 z", class: "punta punta-rel" }),
    ]);
    grupoRel = el("g", { class: "cad-rel" });
    grupoNodos = el("g", { class: "cad-nodos" });
    grupo = el("g", { class: "capa-cadenas" }, [el("defs", {}, [marca, marcaRel]), construirFantasmas(), grupoRel, grupoNodos]);
    grupo.addEventListener("pointerdown", (e) => { ultimoPunto = { x: e.clientX, y: e.clientY }; });
    grupo.addEventListener("click", (e) => {
      const f = e.target.closest?.("g.fantasma");
      if (f) { if (!(ultimoPunto && Math.hypot(e.clientX - ultimoPunto.x, e.clientY - ultimoPunto.y) > 6)) alSeleccionar(f.dataset.id); return; }
      const g = e.target.closest?.("g.cad");
      if (!g || e.target.closest?.("a")) return;
      if (ultimoPunto && Math.hypot(e.clientX - ultimoPunto.x, e.clientY - ultimoPunto.y) > 6) return;
      alSeleccionar(g.dataset.id);
    });
    padre.appendChild(grupo);
    return grupo;
  }

  // ----- Pintado por nivel de detalle -----
  // Niveles y ocultas: resolverNiveles (cadenas-datos.js). Base por empaquetado; expansion solo a hueco libre;
  // la cadena en foco se expande y oculta a las vecinas que pisa.
  function caja(c, nivel, p) {
    const b = geo(c, nivel).caja;
    return { x0: p.x + b.x0, y0: p.y + b.y0, x1: p.x + b.x1, y1: p.y + b.y1 };
  }
  // Rotulo de la vista general: caja de texto (mundo) para descartar los que se pisan
  function cajaRotulo(c, p) {
    const G = geo(c, 0);
    if (!G.titulo) return null;
    const t = NOMBRE_CORTO[c.id] || acorta(c.nombre, 18);
    const w = anchoTexto(t, FS[0]) * 1.15;   // ancho real (negrita) frente a la estimacion del empaquetado
    return { t, x0: p.x + G.titulo.x - w / 2, x1: p.x + G.titulo.x + w / 2, y0: p.y + G.titulo.y - FS[0], y1: p.y + G.titulo.y + 4 };
  }
  // Titulos de nivel 0 que caben: los de la clave en orden de prioridad, sin pisar otro rotulo
  // Las etiquetas de compartimento (rotulos del arte) son reservas: un titulo nunca se dibuja sobre ellas.
  // Para los titulos se usa el ancho real de la fuente en negrita (mas ancho que la estimacion del empaquetado)
  const etiquetas = cajasEtiquetas({ sinUbicacion: cad.zonas.has("sin-ubicacion"), factor: 0.66, alto: 1.3 });
  // Tambien evita los puntos (compuestos) de las cadenas dibujadas: un rotulo no tapa una cadena.
  function titulosVisibles(lista, k, dibujadas = []) {
    const ok = new Set();
    if (!textoVisible(0, k)) return ok;
    const acept = etiquetas.map((b) => ({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 }));
    const puntos = [];   // compuestos de cada cadena (con su dueno): el rotulo de otra cadena no los puede tapar
    for (const c of dibujadas) {
      const p = posDe(c.id);
      if (!p) continue;
      for (const q of geo(c, 0).nodos) puntos.push({ id: c.id, x0: p.x + q.x - 4, x1: p.x + q.x + 4, y0: p.y + q.y - 4, y1: p.y + q.y + 4 });
    }
    for (const c of lista) {
      if (!c.clave) continue;
      const r = cajaRotulo(c, posDe(c.id));
      if (!r) continue;
      const cruza = (b) => r.x0 < b.x1 + 3 && b.x0 < r.x1 + 3 && r.y0 < b.y1 + 3 && b.y0 < r.y1 + 3;
      if (acept.some(cruza) || puntos.some((b) => b.id !== c.id && cruza(b))) continue;
      acept.push(r);
      ok.add(c.id);
    }
    return ok;
  }

  // Zona local de un rotulo de texto (anclaje SVG: start, middle o end) a partir de su linea base
  function zonaTexto(x, y, t, fs, anclaje = "middle") {
    const w = anchoTexto(t, fs);
    const x0 = anclaje === "middle" ? x - w / 2 : anclaje === "end" ? x - w : x;
    return { x0, x1: x0 + w, y0: y - fs * 0.85, y1: y + fs * 0.25 };
  }
  // Rotulo con su zona de toque: el texto y, encima, un rectangulo transparente de >= 24 px (44 tactil)
  // centrado en la zona. Se recorta al lienzo visible: lo que queda fuera del borde no responde.
  // origen: traslacion del grupo (coordenadas locales -> mundo); k: escala de la camara.
  function conPista(nodo, zona, datos, origen, k) {
    const minW = toquePx() / k;
    const cx = (zona.x0 + zona.x1) / 2 + origen.x, cy = (zona.y0 + zona.y1) / 2 + origen.y;
    const hw = Math.max(zona.x1 - zona.x0, minW) / 2, hh = Math.max(zona.y1 - zona.y0, minW) / 2;
    let a = cx - hw, b = cx + hw, c = cy - hh, d = cy + hh;
    const v = estado.vis;
    if (v) { a = Math.max(a, v.x0); b = Math.min(b, v.x1); c = Math.max(c, v.y0); d = Math.min(d, v.y1); }
    if (b <= a || d <= c) return [nodo];
    return [nodo, el("rect", { x: a - origen.x, y: c - origen.y, width: b - a, height: d - c, class: "tip-hit", ...datos })];
  }

  function dibujarCadena(c, nivel, p, k, conTitulo = true, esFoco = false) {
    const G = geo(c, nivel);
    const col = c.color;
    const sel = estado.sel === c.id;
    const datosRuta = datosTip(c.nombre, subRuta(c));
    const g = el("g", {
      class: `cad cad-n${nivel}${sel ? " sel" : ""}${c.clave ? " clave" : ""}`,
      "data-id": c.id, "data-familia": c.familia, "data-lod": nivel,
      transform: `translate(${p.x} ${p.y})`,
      role: "group", "aria-label": `${c.nombre}: ${c.n} compuestos, ${c.pasos} pasos, ${c.enzimas} enzimas. Doble clic para acercarse`,
    }, [el("title", { text: `${c.nombre} · ${c.n} compuestos, ${c.pasos} pasos` })]);
    // Area de toque minima de 44 px en pantalla (tambien en el movil con la escena entera)
    const bc = G.caja;
    const minW = 44 / k;
    const hw = Math.max(bc.x1 - bc.x0, minW), hh = Math.max(bc.y1 - bc.y0, minW);
    const hx = (bc.x0 + bc.x1) / 2, hy = (bc.y0 + bc.y1) / 2;
    g.append(el("rect", { x: hx - hw / 2, y: hy - hh / 2, width: hw, height: hh, class: "cad-hit" }));
    if (esFoco && nivel >= 2) {
      // Fondo opaco detras de la cadena en foco (sin el, las vecinas se leen a traves del texto)
      g.append(el("rect", { x: G.caja.x0 - 5, y: G.caja.y0 - 5, width: G.caja.x1 - G.caja.x0 + 10, height: G.caja.y1 - G.caja.y0 + 10, rx: "8", class: "cad-panel", stroke: col }));
    }
    if (nivel === 0) {
      g.append(el("path", { d: G.nodos.map((q, i) => `${i ? "L" : "M"}${q.x} ${q.y}`).join(""), class: "cad-linea", fill: "none", stroke: col, "stroke-width": "2.2" }));
      g.append(...G.nodos.map((q) => el("circle", { cx: q.x, cy: q.y, r: "3.4", class: "cad-punto", fill: col })));
      if (conTitulo && c.clave && G.titulo && textoVisible(0, k)) {
        const t = NOMBRE_CORTO[c.id] || acorta(c.nombre, 18);
        const tx = el("text", { x: G.titulo.x, y: G.titulo.y, "font-size": FS[0], "text-anchor": "middle", class: "cad-etq", text: t, ...datosRuta });
        g.append(...conPista(tx, zonaTexto(G.titulo.x, G.titulo.y, t, FS[0]), datosRuta, p, k));
      }
    } else if (nivel === 1) {
      if (G.titulo && textoVisible(1, k)) {
        const tx = el("text", { x: G.titulo.x, y: G.titulo.y, "font-size": FS[1], "text-anchor": "middle", class: "cad-tit", fill: col, text: G.titulo.t, ...datosRuta });
        g.append(...conPista(tx, zonaTexto(G.titulo.x, G.titulo.y, G.titulo.t, FS[1]), datosRuta, p, k));
      }
      g.append(...G.flechas.map((f) => el("line", { x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2, class: "cad-flecha", "marker-end": "url(#punta-cad)" })));
      g.append(...G.nodos.map((q) => el("circle", { cx: q.x, cy: q.y, r: "3", class: "cad-punto", fill: col })));
    } else if (nivel === 2) {
      if (G.titulo && textoVisible(2, k)) {
        const tx = el("text", { x: G.titulo.x, y: G.titulo.y, "font-size": FS[2], "font-weight": "700", "text-anchor": "start", class: "cad-tit", fill: col, text: G.titulo.t, ...datosRuta });
        g.append(...conPista(tx, zonaTexto(G.titulo.x, G.titulo.y, G.titulo.t, FS[2], "start"), datosRuta, p, k));
      }
      g.append(...G.flechas.map((f) => el("line", { x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2, class: "cad-flecha", "marker-end": "url(#punta-cad)" })));
      for (const q of G.nodos) {
        // Compuesto completo (el rotulo de la pastilla lo abrevia); miniatura si es esencial
        const nd = c.nodos[q.i] || {};
        const dp = datosTip(nd.full || nd.nombre, q.i === 0 ? `Sustrato de ${c.nombre}` : `Producto del paso ${q.i}`, nd.full || nd.nombre);
        g.append(el("rect", { x: q.x, y: q.y, width: q.w, height: q.h, rx: "3", class: "cad-pastilla", stroke: col, ...dp }));
        const tx = el("text", { x: q.x + q.w / 2, y: q.y + q.h / 2 + 2.2, "font-size": FS[2], "text-anchor": "middle", class: "cad-txt", text: q.t, ...dp });
        g.append(...conPista(tx, { x0: q.x, y0: q.y, x1: q.x + q.w, y1: q.y + q.h }, dp, p, k));
      }
      // Cofactores: junto a la flecha, en hueco libre (nunca sobre una pastilla de paso)
      for (const f of G.flechas) if (f.chips.length) {
        const raw = c.flechas[f.i] || {};
        const ch = chipNivel2(f);
        const dc = datosTip(raw.cof || f.chips.join(" · "), `Cofactores del paso ${raw.paso ?? f.i + 1}`);
        const tx = el("text", { x: ch.x, y: ch.y, "font-size": FS[2], "text-anchor": ch.anchor, class: "cad-chip", text: ch.t, ...dc });
        g.append(...conPista(tx, zonaTexto(ch.x, ch.y, ch.t, FS[2], ch.anchor), dc, p, k));
      }
    } else {
      // Nivel 3: titulo, tarjetas (imagen en la capa HTML o nombre), enzimas sobre flechas.
      // El titulo se recorta para que quepan las insignias y el enlace dentro del panel
      const enlaceT = ENLACE3;
      // El titulo cabe en el ancho visible a esta escala (en pantallas estrechas no se corta por ambos lados)
      const tituloNivel3 = filaNivel3(c, G, (G.titulo ? G.titulo.x : 0) + (0.92 * estado.w) / k).t;
      if (G.titulo && TIT3 * k >= 11.5) {
        const tx = el("text", { x: G.titulo.x, y: G.titulo.y, "font-size": TIT3, "text-anchor": "start", class: "cad-tit", fill: col, text: tituloNivel3, ...datosRuta });
        g.append(...conPista(tx, zonaTexto(G.titulo.x, G.titulo.y, tituloNivel3, TIT3, "start"), datosRuta, p, k));
      }
      const lado = TARJETA.lado;
      for (const q of G.nodos) {
        const nd = c.nodos[q.i] || {};
        // La tarjeta y su nombre llevan el nombre completo (la imagen queda encima sin capturar el puntero)
        const dn = datosTip(nd.full || nd.nombre, q.i === 0 ? `Sustrato de ${c.nombre}` : `Producto del paso ${q.i}`, nd.full || nd.nombre);
        g.append(el("rect", { x: q.x, y: q.y, width: lado, height: lado, rx: "4", class: "cad-carta", stroke: col, ...dn }));
        if (!imagenDe(nd.base, quimica, manifiesto)) {
          // Sin imagen de estructura: loseta con el nombre y un glifo generico de cadena carbonada (no una caja vacia)
          partir(q.t, 11).forEach((t, j) => g.append(el("text", { x: q.x + lado / 2, y: q.y + 10 + j * 7, "font-size": FS[3], "text-anchor": "middle", class: "cad-txt cad-losa", text: t, ...dn })));
          const yb = q.y + lado - 10, pts = [];
          for (let j = 0; j <= 5; j++) pts.push(`${(q.x + 7 + j * (lado - 14) / 5).toFixed(1)},${(j % 2 ? yb - 6 : yb).toFixed(1)}`);
          g.append(el("polyline", { points: pts.join(" "), class: "cad-glifo", fill: "none", stroke: col }));
        } else {
          const lineas = partir(q.t, 13);
          lineas.forEach((t, j) => g.append(el("text", { x: q.x + lado / 2, y: q.y + lado + 7 + j * 6.4, "font-size": FS[3], "text-anchor": "middle", class: "cad-txt", text: t, ...dn })));
        }
      }
      for (const f of G.flechas) {
        const raw = c.flechas[f.i] || {};
        const mx = (f.x1 + f.x2) / 2;
        if (f.salto) {
          g.append(el("path", { d: `M${f.x1} ${f.y1} L${f.x2} ${f.y2}`, class: "cad-flecha", fill: "none", "marker-end": "url(#punta-cad)" }));
        } else {
          g.append(el("line", { x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2, class: "cad-flecha", "marker-end": "url(#punta-cad)" }));
        }
        // Enzima: nombre completo (paso.enzima), paso y cofactores en la linea secundaria
        const de = datosTip(f.e || "", `Paso ${raw.paso ?? f.i + 1} de ${c.pasos}${raw.cof ? ` · Cofactores: ${raw.cof}` : ""}`);
        if (f.e && !f.salto) {
          const t = acortaEnz(f.e), ty = f.y1 - TARJETA.lado / 2 - 4;
          const tx = el("text", { x: mx, y: ty, "font-size": FS[3], "text-anchor": "middle", class: "cad-enz", text: t, ...de });
          g.append(...conPista(tx, zonaTexto(mx, ty, t, FS[3]), de, p, k));
        }
        // Flecha que salta de fila: la enzima va a mitad del trazo, sobre el hueco entre filas
        if (f.e && f.salto) {
          const t = acortaEnz(f.e), ty = (f.y1 + f.y2) / 2;
          const tx = el("text", { x: mx + 4, y: ty, "font-size": FS[3], "text-anchor": "start", class: "cad-enz", text: t, ...de });
          g.append(...conPista(tx, zonaTexto(mx + 4, ty, t, FS[3], "start"), de, p, k));
        }
        if (f.chips.length && !f.salto) {
          const t = f.chips.join(" · "), dc = datosTip(raw.cof || t, `Cofactores del paso ${raw.paso ?? f.i + 1}`);
          const tx = el("text", { x: mx, y: f.y1 + 12, "font-size": FS[3], "text-anchor": "middle", class: "cad-chip", text: t, ...dc });
          g.append(...conPista(tx, zonaTexto(mx, f.y1 + 12, t, FS[3]), dc, p, k));
        }
      }
      // Insignias de regulacion y enlace a la pagina de la ruta (en la fila del titulo)
      let x = G.titulo.x + anchoTexto(tituloNivel3, TIT3) + 8;
      const reg = c.regulacion;
      if (reg.activa.length) { g.append(el("text", { x: x + 3, y: G.titulo.y, "font-size": TIT3, "text-anchor": "middle", class: "cad-reg-act", text: "+", title: "Regulación activadora" })); x += 10; }
      if (reg.inhibe.length) { g.append(el("text", { x: x + 3, y: G.titulo.y, "font-size": TIT3, "text-anchor": "middle", class: "cad-reg-inh", text: "−", title: "Regulación inhibidora" })); x += 10; }
      const enlace = el("a", { href: `index.html#ruta=${encodeURIComponent(c.id)}`, class: "cad-enlace" }, [
        el("text", { x: x + 4, y: G.titulo.y, "font-size": TIT3, "text-anchor": "start", text: enlaceT }),
      ]);
      g.append(enlace);
    }
    return g;
  }

  function acortaEnz(t) {
    const s = String(t);
    return s.length > 14 ? `${s.slice(0, 13).trimEnd()}…` : s;
  }

  // Parte un nombre en hasta dos lineas de `max` caracteres.
  function partir(t, max) {
    const s = String(t);
    if (s.length <= max) return [s];
    const corte = s.lastIndexOf(" ", max);
    const a = corte > 3 ? s.slice(0, corte) : s.slice(0, max);
    const resto = s.slice(a.length).trim();
    return [a, resto.length > max ? `${resto.slice(0, max - 1)}…` : resto];
  }

  // ----- Actualizacion (camara) -----
  // v: { k, tx, ty } de la vista; w, h: tamano del lienzo en px.
  // En reposo solo se dibujan las conexiones principales; al seleccionar una cadena, las suyas.
  // Las pastillas de metabolito solo aparecen en nivel 2+ y cerca del centro (<= 200 px), o en la cadena en foco.
  const RADIO_PASTILLA = 200;
  function actualizar(v, w, h) {
    estado.k = v.k;
    estado.w = w;
    estado.h = h;
    estado.tx = v.tx;
    estado.ty = v.ty;
    const nivel = lod(v.k);
    estado.lod = nivel;
    if (!grupo) return;
    overlay.style.transform = `matrix(${v.k}, 0, 0, ${v.k}, ${v.tx}, ${v.ty})`;  // CSS: separadores con coma
    // Modo interaccion (rueda, pinza, arrastre): solo se mueve el grupo (transform de #mundo); el dibujo
    // completo se hace al asentarse la camara (setGesto(false)).
    if (estado.gesto) { estado.pendiente = true; return; }
    const m = MARGEN / v.k;
    const vx0 = -v.tx / v.k - m, vy0 = -v.ty / v.k - m;
    const vx1 = (w - v.tx) / v.k + m, vy1 = (h - v.ty) / v.k + m;
    // Lienzo visible en mundo (sin margen): las zonas de toque se recortan a el
    estado.vis = { x0: -v.tx / v.k, y0: -v.ty / v.k, x1: (w - v.tx) / v.k, y1: (h - v.ty) / v.k };
    const visibles = [];
    aplicarFantasmas();
    for (const c of listaEscena()) {
      if (estado.off.has(c.familia)) continue;
      if (!capaVisible(c.zona)) continue;
      const p = posDe(c.id);
      if (!p) continue;   // sin hueco en el empaquetado: no se dibuja (la prueba de colocacion lo exige en 0)
      const b = geo(c, nivel).caja;
      if (p.x + b.x1 < vx0 || p.x + b.x0 > vx1 || p.y + b.y1 < vy0 || p.y + b.y0 > vy1) continue;
      visibles.push(c);
    }
    const sel = estado.sel;
    // Foco: la cadena seleccionada o, en nivel 2+, la que contiene el centro de la vista (lupa)
    let foco = sel;
    if (!foco && nivel >= 2) {
      const cxW = (w / 2 - v.tx) / v.k, cyW = (h / 2 - v.ty) / v.k;
      // La que contiene el centro y cuyo centro queda mas cerca de el
      let mejor = null, md = Infinity;
      for (const c of visibles) {
        const b = caja(c, nivel, posDe(c.id));
        if (!(b.x0 <= cxW && cxW <= b.x1 && b.y0 <= cyW && cyW <= b.y1)) continue;
        const d = Math.hypot((b.x0 + b.x1) / 2 - cxW, (b.y0 + b.y1) / 2 - cyW);
        if (d < md) { md = d; mejor = c; }
      }
      foco = mejor ? mejor.id : null;
    }
    const { niveles, ocultas } = resolverNiveles(visibles.map((c) => ({
      id: c.id, sel: c.id === foco, clave: c.clave, cajaDe: (n) => caja(c, n, posDe(c.id)),
    })), nivel);
    const dibujadas = visibles.filter((c) => !ocultas.has(c.id));
    const ids = new Set(dibujadas.map((c) => c.id));
    const enFoco = dibujadas.filter((c) => c.id === foco);
    const resto = dibujadas.filter((c) => c.id !== foco);
    const titulos = titulosVisibles(dibujadas.filter((c) => niveles.get(c.id) === 0).sort((a, b) => (a.id < b.id ? -1 : 1)), v.k, dibujadas.filter((c) => niveles.get(c.id) === 0));
    const nodos = [...resto, ...enFoco].map((c) => dibujarCadena(c, niveles.get(c.id), posDe(c.id), v.k, titulos.has(c.id), c.id === foco));
    // Obstaculos de las pastillas de metabolito: rotulos y pastillas de paso de las cadenas dibujadas
    // (y las etiquetas de compartimento: una pastilla de metabolito no las tapa)
    const obst = etiquetas.map((b) => ({ ...b }));
    for (const c of dibujadas) obst.push(...obstaculosDe(c, niveles.get(c.id), posDe(c.id), c.id === foco));
    // Conexiones entre cadenas (relaciones de data/relaciones.json); punto de union = compuesto si coincide
    marcaRel.setAttribute("markerWidth", String(PUNTA_PX / v.k));
    marcaRel.setAttribute("markerHeight", String(PUNTA_PX / v.k));
    const cw = w / 2, ch = h / 2;
    const rels = [];
    for (const r of cad.relaciones) {
      if (!ids.has(r.de) || !ids.has(r.a)) continue;
      const hi = !!sel && (r.de === sel || r.a === sel);
      if (!hi && !esPrincipal(r.de, r.a)) continue;
      const A = cad.porId.get(r.de), B = cad.porId.get(r.a);
      const pa = puntoUnion(A, posDe(r.de), r.metabolito, nivel);
      const pb = puntoUnion(B, posDe(r.a), r.metabolito, nivel);
      if (Math.max(pa.x, pb.x) < vx0 || Math.min(pa.x, pb.x) > vx1 || Math.max(pa.y, pb.y) < vy0 || Math.min(pa.y, pb.y) > vy1) continue;
      const d = `M${pa.x} ${pa.y} L${pb.x} ${pb.y}`;
      const trazo = el("path", { d, class: `rel${hi ? " hi" : ""}`, fill: "none", "marker-end": "url(#punta-rel-cad)", "vector-effect": "non-scaling-stroke", "data-de": r.de, "data-a": r.a });
      rels.push(trazo);
      const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
      const cerca = Math.hypot(mx * v.k + v.tx - cw, my * v.k + v.ty - ch) <= RADIO_PASTILLA;
      if (textoVisible(1, v.k) && (hi || (nivel >= 2 && cerca))) {
        const t = pastillaTexto(r.metabolito);
        const tw = anchoTexto(t, FS[1]) + 6;
        // Pastilla en hueco libre a lo largo de la conexion; si no cabe, no se dibuja (sin tapar rotulos)
        const sitio = ubicarPastilla(pa, pb, tw, 12, obst);
        if (sitio) {
          obst.push(sitio.r);
          const dr = datosTip(r.metabolito || t, A && B ? `${A.nombre} → ${B.nombre}` : "");
          const tx = el("text", { x: sitio.cx, y: sitio.cy + 3, "font-size": FS[1], "text-anchor": "middle", class: "rel-pill-txt", text: t, ...dr });
          rels.push(el("g", { class: `rel-pastilla${hi ? " hi" : ""}`, "data-de": r.de, "data-a": r.a, "data-metabolito": r.metabolito }, [
            el("rect", { x: sitio.cx - tw / 2, y: sitio.cy - 6, width: tw, height: 12, rx: "6", class: "rel-pill-caja" }),
            ...conPista(tx, { x0: sitio.cx - tw / 2, x1: sitio.cx + tw / 2, y0: sitio.cy - 6, y1: sitio.cy + 6 }, dr, { x: 0, y: 0 }, v.k),
          ]));
        }
      }
    }
    grupoRel.replaceChildren(...rels);
    grupoNodos.replaceChildren(...nodos);
    grupo.classList.toggle("con-sel", !!sel);
    estado.visibles = dibujadas.length;
    estado.rels = rels.length;
    pintarImagenes(dibujadas, niveles);
  }

  function pastillaTexto(t) {
    const s = String(t || "");
    return s.length > 16 ? `${s.slice(0, 15).trimEnd()}…` : s;
  }

  // Cajas (mundo) que una cadena ocupa con sus rotulos: en nivel 2, pastillas, titulo y cofactores; en el resto, su caja
  function obstaculosDe(c, nivel, p, esFoco) {
    if (nivel !== 2) return [caja(c, nivel, p)];
    if (esFoco) { const b = caja(c, nivel, p); return [{ x0: b.x0 - 5, y0: b.y0 - 5, x1: b.x1 + 5, y1: b.y1 + 5 }]; }
    const G = geo(c, nivel);
    const out = G.nodos.map((q) => ({ x0: p.x + q.x, y0: p.y + q.y, x1: p.x + q.x + q.w, y1: p.y + q.y + q.h }));
    if (G.titulo) {
      const z = zonaTexto(G.titulo.x, G.titulo.y, G.titulo.t, FS[2], "start");
      out.push({ x0: p.x + z.x0, x1: p.x + z.x1, y0: p.y + z.y0, y1: p.y + z.y1 });
    }
    for (const f of G.flechas) if (f.chips.length) {
      const ch = chipNivel2(f);
      const z = zonaTexto(ch.x, ch.y, ch.t, FS[2], ch.anchor);
      out.push({ x0: p.x + z.x0, x1: p.x + z.x1, y0: p.y + z.y0, y1: p.y + z.y1 });
    }
    return out;
  }

  // Pastilla de metabolito (w x h): el primer hueco libre a lo largo de su conexion (centro, luego hacia los
  // extremos, luego desplazada a un lado) que no pisa ningun rotulo ni pastilla. null si no hay hueco.
  function ubicarPastilla(pa, pb, w, h, obst) {
    const dx = pb.x - pa.x, dy = pb.y - pa.y, L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L;
    for (const t of TS_PASTILLA) for (const d of DS_PASTILLA) {
      const cx = pa.x + dx * t + nx * d, cy = pa.y + dy * t + ny * d;
      const r = { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 };
      if (obst.some((o) => r.x0 < o.x1 + 2 && o.x0 < r.x1 + 2 && r.y0 < o.y1 + 2 && o.y0 < r.y1 + 2)) continue;
      return { cx, cy, r };
    }
    return null;
  }

  // Punto de union de una relacion: el compuesto que nombra el metabolito (LOD2+) o el centro.
  function puntoUnion(c, p, metabolito, nivel) {
    if (nivel >= 2) {
      const idx = nodoDeMetabolito(c, metabolito);
      if (idx >= 0) {
        const q = geo(c, nivel).nodos[idx];
        return nivel === 3 ? { x: p.x + q.x + TARJETA.lado / 2, y: p.y + q.y + TARJETA.lado / 2 } : { x: p.x + q.x + q.w / 2, y: p.y + q.y + q.h / 2 };
      }
    }
    return { x: p.x, y: p.y };
  }

  // Imagenes de estructura (nivel 3) en la capa HTML superpuesta: <img> reales (naturalWidth > 0 al cargar).
  function pintarImagenes(visibles, niveles) {
    const imgs = [];
    for (const c of visibles) {
      if (niveles.get(c.id) !== 3) continue;
      const p = posDe(c.id);
      const G = geo(c, 3);
      G.nodos.forEach((q, i) => {
        const base = c.nodos[i]?.base;
        const src = imagenDe(base, quimica, manifiesto);
        if (!src) return;
        // <img> de HTML (no SVG): la prueba exige naturalWidth y el texto alternativo
        const im = document.createElement("img");
        im.className = "cad-mol";
        im.src = src;
        im.alt = c.nodos[i].nombre;
        im.draggable = false;
        im.style.left = `${p.x + q.x}px`;
        im.style.top = `${p.y + q.y}px`;
        im.style.width = `${TARJETA.lado}px`;
        im.style.height = `${TARJETA.lado}px`;
        im.addEventListener("error", () => im.remove());
        imgs.push(im);
      });
    }
    overlay.replaceChildren(...imgs);
  }

  // Punto de vuelo a una cadena: su caja de nivel 3 encuadrada en el area libre del lienzo (sin los margenes
  // de controles: barra de contexto y zoom, miniatura). Si la caja no cabe en ancho a la escala minima de
  // nivel 3, el encuadre se centra en la fila del titulo (titulo, insignias y enlace quedan visibles).
  function objetivo(id, w = estado.w, h = estado.h, margen = margenes()) {
    const c = cad.porId.get(id);
    const p = c && posDe(id);
    if (!c || !p) return null;
    const G = geo(c, 3);
    const b = G.caja;
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    const fw = Math.max(40, w - margen.l - margen.r), fh = Math.max(40, h - margen.t - margen.b);
    const kMin = LOD_UMBRAL[2] + 0.05;
    let k = Math.min(fw / (bw * 1.04), fh / (bh * 1.08));
    k = Math.max(kMin, Math.min(KMAX_CADENA, k));
    const fila = filaNivel3(c, G, (G.titulo ? G.titulo.x : 0) + (0.92 * fw) / k);
    const libreX = (margen.l + (w - margen.r)) / 2, libreY = (margen.t + (h - margen.b)) / 2;
    // Eje X: si la caja no cabe en ancho, se centra la fila del titulo (titulo, insignias y enlace)
    const cabeX = bw * k * 1.04 <= fw;
    const ax = cabeX ? (b.x0 + b.x1) / 2 : (fila.x0 + fila.x1) / 2;
    // Eje Y: si la caja no cabe en alto (tres filas a la escala minima), el titulo se alinea bajo el borde superior
    const cabeY = bh * k * 1.04 <= fh;
    const ay = cabeY ? (b.y0 + b.y1) / 2 : (G.titulo ? G.titulo.y : (b.y0 + b.y1) / 2);
    const tY = cabeY ? libreY : margen.t + 22;
    return {
      cx: p.x + ax + (w / 2 - libreX) / k,
      cy: p.y + ay + (h / 2 - tY) / k,
      k,
    };
  }

  function seleccionar(id) {
    estado.sel = id || null;
    // Vuelve a dibujar con la camara actual: el enfoque cambia el nivel de las cadenas vecinas
    if (grupo) actualizar({ k: estado.k, tx: estado.tx, ty: estado.ty }, estado.w, estado.h);
  }

  function setFamilias(off) {
    estado.off = new Set(off);
  }

  // Capas del panel (mitocondriales, citoplasmaticas, peroxisomas, reticulo, nucleo, lisosomas, tejidos, membranas)
  function setCapas(valores) {
    for (const k of Object.keys(capas)) if (k in valores) capas[k] = !!valores[k];
  }

  // Gesto activo (rueda, pinza o arrastre): capa reducida (sin fantasmas, pastillas ni halos) y sin
  // repintar los nodos. Al terminar (setGesto(false)) se hace el dibujo completo de la camara actual.
  function setGesto(on) {
    on = !!on;
    if (estado.gesto === on) return;
    estado.gesto = on;
    if (grupo) grupo.classList.toggle("gesto", on);
    if (!on && estado.pendiente && grupo) { estado.pendiente = false; actualizar({ k: estado.k, tx: estado.tx, ty: estado.ty }, estado.w, estado.h); }
  }

  function setEscena(nombre) {
    estado.escena = nombre === "mitocondria" ? "mitocondria" : "celula";
  }

  // Lista de cadenas de la escena actual (ids), para la busqueda y el menu.
  return {
    montar,
    actualizar,
    seleccionar,
    setFamilias,
    setCapas,
    setEscena,
    setGesto,
    objetivo,
    get escena() { return estado.escena; },
    estado: () => ({ ...estado, off: [...estado.off], vis: undefined }),
    ids: () => listaEscena().map((c) => c.id),
    zonas: () => cad.zonas,
    visibles: () => (grupoNodos ? [...grupoNodos.querySelectorAll("g.cad")].map((g) => g.dataset.id) : []),
    posDe,
    resumen() {
      return { escena: estado.escena, lod: estado.lod, k: estado.k, visibles: estado.visibles, rels: estado.rels, total: listaEscena().length, sel: estado.sel };
    },
    ZONAS_MITO,
  };
}
