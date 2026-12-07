// Capa de cadenas: dibuja las 132 cadenas en pantalla (SVG superpuesto al mapa, coordenadas px).
// La geometria de cada cadena es FIJA en unidades de mundo (cadenas-datos.js: geometriaCadena). El zoom
// solo cambia el detalle, segun el espaciado en pantalla d = s * k de cada cadena (TIERS, con fundido
// cruzado en bandasDetalle). Los textos se colocan por prioridad y solo se dibujan si no pisan otro
// texto, un punto de otra cadena ni un rotulo de compartimento: no hay solapes por construccion.
// Sin seleccion no se dibuja ninguna conexion. Con una cadena seleccionada, sus conexiones se trazan
// como rutas ortogonales (tramos horizontales y verticales, esquinas redondeadas) por canales libres.
// Las imagenes de estructura son <img> en la capa superpuesta #capa-mol (naturalWidth > 0 al cargar).
import { geometriaCadena, espaciado, bandasDetalle, nivelDominante, TIERS, anchoTexto, NOMBRE_CORTO, NOMBRE_FAMILIA, acorta, nodoDeMetabolito, imagenDe, ZONA_TITULO, regionRanura } from "./cadenas-datos.js";
import { el } from "./mapa-arte.js";
import { datosTip } from "./tooltip.js";
import { CAPA_DE_ZONA, cajasEtiquetas } from "./organulos.js";

const FS = 11.5;            // tamano minimo del texto del mapa (px): por debajo solo se dibujan puntos
const FS_TIT_MAX = 22;      // tamano maximo del titulo de la cadena (px)
const PUNTA_PX = 10;        // punta de las conexiones entre cadenas (px, fija)
const GROSOR_CONEXION = 1.5; // grosor de las conexiones (px)
const RADIO_ESQUINA = 6;    // radio de las esquinas de las conexiones (px)
const CELDA = 96;           // lado de la rejilla de colisiones (px): celdas grandes, pocas por rotulo (el resultado no depende del tamano)
const MARGEN = 30;          // margen de culling (px)
const ALFA_MIN = 0.02;      // por debajo de esta opacidad un elemento no se dibuja
const CW_TIT = 0.56;        // ancho medio de un caracter (fraccion del tamano de fuente) para recortar titulos
const RELACIONES_REF = 1.8; // espaciado minimo (uds. de mundo, = S_BASE): referencia del indicador de nivel
const LINEA = 13;           // separacion entre lineas de un mismo rotulo (px): la caja de cada linea mide 0,8 FS + 2,5 (ver nuevoItem)

// Rejilla de colisiones para los textos (px). Tipos: "p" puntos de nodos (dueno = id de su cadena; sus
// propios textos los ignoran), "t" textos colocados, "e" rotulos de compartimento.
// Solo se indexan las celdas de la zona visible (con margen de tres pantallas): una caja gigante (un rotulo
// con el zoom alto) no ocupa miles de celdas fuera de la vista. Las cajas que se consultan (siempre dentro de la
// zona de culling) encuentran todas sus colisiones; las celdas fuera de la zona nunca tienen candidatos.
function rejilla(w = 0, h = 0) {
  // Claves enteras pequenas (Smi, sin numeros en coma flotante): el hash solo reparte cajas entre celdas;
  // una colision no cambia el resultado, porque choca() compara las cajas reales.
  const m = new Map();
  const M = 3 * Math.max(w, h, 1);
  const cx0 = Math.floor(-M / CELDA), cx1 = Math.floor((w + M) / CELDA);
  const cy0 = Math.floor(-M / CELDA), cy1 = Math.floor((h + M) / CELDA);
  // Rango de celdas de una caja (sin crear listas: esta rejilla se usa miles de veces por cuadro)
  const rango = (b) => [Math.max(cx0, Math.floor(b.x0 / CELDA)), Math.min(cx1, Math.floor(b.x1 / CELDA)),
    Math.max(cy0, Math.floor(b.y0 / CELDA)), Math.min(cy1, Math.floor(b.y1 / CELDA))];
  return {
    add(b) {
      const [x0, x1, y0, y1] = rango(b);
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          const c = ((x * 73856093) ^ (y * 19349663)) | 0;
          let l = m.get(c);
          if (!l) m.set(c, (l = []));
          l.push(b);
        }
      }
    },
    choca(b, dueno, margen = 1) {
      const [x0, x1, y0, y1] = rango(b);
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          const l = m.get(((x * 73856093) ^ (y * 19349663)) | 0);
          if (!l) continue;
          for (const o of l) {
            if (o.kind === "p" && o.id === dueno) continue;
            if (b.x0 < o.x1 + margen && o.x0 < b.x1 + margen && b.y0 < o.y1 + margen && o.y0 < b.y1 + margen) return true;
          }
        }
      }
      return false;
    },
  };
}

// Segmento axis-aligned contra una caja (con margen): true si lo cruza
function segmentoCorta(a, b, r, m = 2) {
  const x0 = Math.min(a.x, b.x) - m, x1 = Math.max(a.x, b.x) + m;
  const y0 = Math.min(a.y, b.y) - m, y1 = Math.max(a.y, b.y) + m;
  return x1 > r.x0 && x0 < r.x1 && y1 > r.y0 && y0 < r.y1;
}

// Ruta ortogonal entre dos cajas (px): H-V-H o V-H-V por el canal libre que menos obstaculos cruce.
// obst: cajas que la ruta no debe cruzar (cadenas y rotulos ajenos). desp: desplazamiento del canal (agrupa paralelas).
function rutaOrtogonal(A, B, obst, desp = 0) {
  const cA = { x: (A.x0 + A.x1) / 2, y: (A.y0 + A.y1) / 2 };
  const cB = { x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2 };
  const candX = [], candY = [];
  for (const o of obst) { candX.push(o.x0 - 8, o.x1 + 8); candY.push(o.y0 - 8, o.y1 + 8); }
  const mx = (cA.x + cB.x) / 2 + desp, my = (cA.y + cB.y) / 2 + desp;
  const cerca = (lista, c) => lista.slice().sort((p, q) => Math.abs(p - c) - Math.abs(q - c)).slice(0, 40);
  const opciones = [];
  const sx = cB.x >= cA.x ? A.x1 : A.x0, ex = cB.x >= cA.x ? B.x0 : B.x1;
  const sy = cB.y >= cA.y ? A.y1 : A.y0, ey = cB.y >= cA.y ? B.y0 : B.y1;
  for (const x of [...cerca(candX, mx), mx]) opciones.push([{ x: sx, y: cA.y }, { x, y: cA.y }, { x, y: cB.y }, { x: ex, y: cB.y }]);
  for (const y of [...cerca(candY, my), my]) opciones.push([{ x: cA.x, y: sy }, { x: cA.x, y }, { x: cB.x, y }, { x: cB.x, y: ey }]);
  let mejor = null, mejorN = Infinity, mejorL = Infinity;
  for (const p of opciones) {
    let n = 0;
    for (let i = 0; i < p.length - 1; i++) for (const o of obst) if (segmentoCorta(p[i], p[i + 1], o)) n++;
    const L = Math.abs(p[0].x - p[3].x) + Math.abs(p[0].y - p[3].y);
    if (n < mejorN || (n === mejorN && L < mejorL)) { mejor = p; mejorN = n; mejorL = L; }
  }
  return mejor;
}

// Trazo SVG de una polilinea axis-aligned con esquinas redondeadas (radio r)
function trazoRedondeado(p, r = RADIO_ESQUINA) {
  let d = `M${p[0].x} ${p[0].y}`;
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y) || 1, l2 = Math.hypot(c.x - b.x, c.y - b.y) || 1;
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const p1 = { x: b.x + ((a.x - b.x) / l1) * rr, y: b.y + ((a.y - b.y) / l1) * rr };
    const p2 = { x: b.x + ((c.x - b.x) / l2) * rr, y: b.y + ((c.y - b.y) / l2) * rr };
    d += ` L${p1.x.toFixed(2)} ${p1.y.toFixed(2)} Q${b.x} ${b.y} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  const f = p[p.length - 1];
  return `${d} L${f.x} ${f.y}`;
}

// Partir un nombre en hasta dos lineas de `max` caracteres.
// Titulo de una cadena que cabe en `ancho` px (fuente fs): completo, recortado con '…' o null si no cabe
// al menos 4 caracteres (entonces no se dibuja; el nombre sigue en el globo y en la ventana de la ruta).
function ajustaTitulo(t, fs, ancho) {
  const avail = ancho - 4;
  const por = (n) => anchoTexto(n, fs) * 1.08;
  if (por(t) <= avail) return t;
  let n = Math.floor(avail / (CW_TIT * fs * 1.08)) - 1;
  while (n >= 4 && por(t.slice(0, n).trimEnd() + "…") > avail) n--;
  return n >= 4 ? t.slice(0, n).trimEnd() + "…" : null;
}

// Partir un texto en lineas de hasta `max` caracteres. Solo corta entre palabras o tras un guion (nunca dentro de
// una palabra): una palabra mas larga que la linea ocupa su propia linea. Si no caben `lineas`, la ultima acaba en '…'.
const MAX_LINEAS = 3;
function partir(t, max, lineas = MAX_LINEAS) {
  const trozos = String(t).match(/[^ -]+[ -]?|[ -]+/g) || [String(t)];
  const out = [];
  let cur = "";
  for (const tr of trozos) {
    if (cur.trim() && (cur + tr).trimEnd().length > max) { out.push(cur.trimEnd()); cur = tr; }
    else cur += tr;
  }
  if (cur.trim()) out.push(cur.trimEnd());
  if (out.length <= lineas) return out;
  const corto = out.slice(0, lineas);
  corto[lineas - 1] = `${corto[lineas - 1]}…`;   // la ultima linea indica que sigue (el nombre completo va en el globo)
  return corto;
}
const recorta = (t, max) => (String(t).length > max ? `${String(t).slice(0, Math.max(1, max - 1)).trimEnd()}…` : String(t));
// Recorte de una pastilla: hasta la ultima palabra (o guion) que quepa, con '…'. Nunca corta una palabra; null si
// ni la primera cabe.
function recortaPalabras(t, max) {
  const s = String(t);
  if (s.length <= max) return s;
  const trozos = s.match(/[^ -]+[ -]?/g) || [s];
  let out = "";
  for (const tr of trozos) {
    if ((out + tr).trimEnd().length + 1 > max) break;
    out += tr;
  }
  out = out.trimEnd();
  return out ? `${out}…` : null;
}

export function crearCapaCadenas({ cad, overlay, quimica = {}, manifiesto = {}, alSeleccionar = () => {}, nombreFamilia = (f) => f, margenes = () => ({ l: 0, r: 0, t: 0, b: 0 }) }) {
  const estado = { escena: "celula", sel: null, off: new Set(), k: 1, tx: 0, ty: 0, w: 1, h: 1, lod: 0, tier: 0, nivel: "Orgánulos", visibles: 0, rels: 0, gesto: false };
  // Linea secundaria del rotulo de una ruta: pasos, familia y tema
  const subRuta = (c) => [`${c.pasos} ${c.pasos === 1 ? "paso" : "pasos"}`, nombreFamilia(c.familia), c.tema ? `Tema ${c.tema}` : "", `Ubicación: ${ZONA_TITULO[c.zona] || c.zona}`].filter(Boolean).join(" · ");
  const datosRuta = (c) => datosTip(c.nombre, subRuta(c));
  const datosEnz = (c, f) => {
    const raw = c.flechas[f.i] || {};
    return datosTip(f.e || "", `Paso ${raw.paso ?? f.i + 1} de ${c.pasos}${raw.cof ? ` · Cofactores: ${raw.cof}` : ""}`);
  };
  let grupo = null;
  const imgCache = new Map();   // <img> de estructura reutilizadas entre cuadros (ver seccion 4 de actualizar)
  let grupoFant = null;
  let grupoRel = null;
  let grupoNodos = null;
  // Capas del panel (true = visibles). Las cadenas de una capa oculta no se dibujan (ni sus fantasmas).
  const capas = { mitocondriales: true, citoplasmaticas: true, membranas: true, regulacion: true, peroxisomas: true, reticulo: true, nucleo: true, lisosomas: true, tejidos: true };
  const capaVisible = (zona) => capas[CAPA_DE_ZONA[zona]] !== false;
  // Etiquetas de compartimento (mundo): obstaculos fijos de los textos
  const etiquetasMundo = cajasEtiquetas({ sinUbicacion: cad.zonas.has("sin-ubicacion"), factor: 0.66, alto: 1.3 });
  // Fantasmas: marca en cada compartimento secundario de una ruta; pulsarla selecciona la ruta real
  const fantasmas = [];
  function construirFantasmas() {
    const g = el("g", { class: "cad-fantasmas" });
    for (const f of cad.fantasmas || []) {
      const c = cad.porId.get(f.id);
      if (!c) continue;
      const nom = ZONA_TITULO[f.comp] || f.comp;
      // Elemento creado una vez; solo entra en el DOM cuando se ve (ver actualizar, seccion 6)
      const fg = el("g", {
        class: "fantasma", "data-id": c.id, "data-comp": f.comp, role: "button", tabindex: "0",
        "data-tip": `También ocurre en: ${nom}`, "aria-label": `${c.nombre}: también ocurre en ${nom}. Abrir la ruta`,
      }, [
        el("circle", { r: 5, class: "fantasma-anillo", stroke: c.color }),
        el("path", { d: "M-3 1 l2 -2 M1 -1 l2 -2", class: "fantasma-enlace", fill: "none", stroke: c.color }),
      ]);
      fantasmas.push({ el: fg, f, zona: c.zona, comp: f.comp, fam: c.familia });
    }
    return g;
  }

  // ----- Datos por escena -----
  const posDe = (id) => (estado.escena === "mitocondria" ? cad.pos2 : cad.pos1).get(id) || null;
  const listaEscena = () => (estado.escena === "mitocondria" ? cad.lista.filter((c) => cad.pos2.has(c.id)) : cad.lista);

  // Centro en pantalla de una cadena (su area de toque) y vecina visible mas cercana en una direccion
  const centroDe = (g) => {
    const r = (g.querySelector(".cad-hit") || g).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  function siguienteCadena(cur, key) {
    const c0 = centroDe(cur);
    const horiz = key === "ArrowLeft" || key === "ArrowRight";
    let mejor = null, mejorS = Infinity;
    for (const g of grupoNodos.querySelectorAll("g.cad")) {
      if (g === cur) continue;
      const c = centroDe(g);
      const dx = c.x - c0.x, dy = c.y - c0.y;
      const ok = key === "ArrowRight" ? dx > 1 : key === "ArrowLeft" ? dx < -1 : key === "ArrowDown" ? dy > 1 : dy < -1;
      if (!ok) continue;
      const principal = horiz ? Math.abs(dx) : Math.abs(dy), perp = horiz ? Math.abs(dy) : Math.abs(dx);
      const s = principal + 2 * perp;
      if (s < mejorS) { mejorS = s; mejor = g; }
    }
    return mejor;
  }

  // ----- Montaje (capa SVG superpuesta al mapa) -----
  function montar(padre) {
    const marca = el("marker", { id: "punta-cad", viewBox: "0 0 10 10", refX: "9", refY: "5", markerUnits: "userSpaceOnUse", markerWidth: "5", markerHeight: "5", orient: "auto" }, [
      el("path", { d: "M0,0 L10,5 L0,10 z", class: "punta-cad" }),
    ]);
    const marcaRel = el("marker", { id: "punta-rel-cad", viewBox: "0 0 10 10", refX: "10", refY: "5", markerUnits: "userSpaceOnUse", markerWidth: String(PUNTA_PX), markerHeight: String(PUNTA_PX), orient: "auto" }, [
      el("path", { d: "M0,0 L10,5 L0,10 z", class: "punta punta-rel" }),
    ]);
    grupoFant = construirFantasmas();
    grupoRel = el("g", { class: "cad-rel" });
    grupoNodos = el("g", { class: "cad-nodos" });
    grupo = el("g", { class: "capa-cadenas" }, [el("defs", {}, [marca, marcaRel]), grupoFant, grupoRel, grupoNodos]);
    let ultimo = null;
    grupo.addEventListener("pointerdown", (e) => { ultimo = { x: e.clientX, y: e.clientY }; });
    // Enter o Espacio sobre una cadena enfocada: la selecciona (abre su ventana)
    grupo.addEventListener("keydown", (e) => {
      // Flechas: foco a la cadena visible mas cercana en esa direccion (las flechas sin cadena siguen
      // desplazando el mapa, por el manejador del lienzo)
      if (e.key.startsWith("Arrow") && e.target.closest?.("g.cad")) {
        const sig = siguienteCadena(e.target.closest("g.cad"), e.key);
        if (sig) {
          e.preventDefault();
          e.stopPropagation();
          e.target.closest("g.cad").setAttribute("tabindex", "-1");
          sig.setAttribute("tabindex", "0");
          sig.focus({ preventScroll: true });
        }
        return;
      }
      if (e.key !== "Enter" && e.key !== " ") return;
      const g = e.target.closest?.("g.cad");
      if (!g) return;
      e.preventDefault();
      alSeleccionar(g.dataset.id);
    });
    grupo.addEventListener("click", (e) => {
      const f = e.target.closest?.("g.fantasma");
      const movio = ultimo && Math.hypot(e.clientX - ultimo.x, e.clientY - ultimo.y) > 6;
      if (f) { if (!movio) alSeleccionar(f.dataset.id); return; }
      const g = e.target.closest?.("g.cad");
      if (!g || e.target.closest?.("a")) return;
      if (movio) return;
      alSeleccionar(g.dataset.id);
    });
    padre.appendChild(grupo);
    return grupo;
  }

  // ----- Pintado (camara) -----
  // Coordenadas de pantalla: px = mundo * k + t. Se redibuja entero en cada cambio de camara; solo se
  // procesan las cadenas visibles (culling). Los textos se colocan por prioridad (las claves primero).
  // Nivel de detalle para un zoom k (depende de la seleccion: la cadena seleccionada fija la referencia)
  function nivelPara(k) {
    const sel = estado.sel;
    const selC = sel ? cad.porId.get(sel) : null;
    const dRef = selC && posDe(sel) ? espaciado(selC) * k : RELACIONES_REF * k;
    return nivelDominante(dRef);
  }

  // Zona dibujada alrededor de la pantalla (px): una pantalla a cada lado, y 30 px como minimo. Asi un
  // paneo corto no obliga a redibujar (el mapa usa la misma medida para saber si una vista queda cubierta).
  const margenCobertura = (w, h) => Math.max(MARGEN, 0.5 * Math.max(w, h));

  function actualizar(v, w, h) {
    const k = v.k, tx = v.tx, ty = v.ty;
    estado.k = k; estado.tx = tx; estado.ty = ty; estado.w = w; estado.h = h;
    if (!grupo) return;
    overlay.style.transform = "";
    // Foco de teclado sobre una cadena: se conserva al redibujar (el elemento se recrea)
    const enfocada = document.activeElement?.closest?.("g.cad")?.dataset.id || null;
    const sel = estado.sel;
    const nivelRef = nivelPara(k);
    estado.lod = nivelRef;
    estado.tier = nivelRef;
    estado.nivel = TIERS[nivelRef] ? TIERS[nivelRef].nombre : "";
    const mc = margenCobertura(w, h);   // culling: la zona cubierta (ver margenCobertura)

    // 1) Cadenas visibles y su geometria en pantalla
    const vis = [];
    for (const c of listaEscena()) {
      if (estado.off.has(c.familia) || !capaVisible(c.zona)) continue;
      const p = posDe(c.id);
      if (!p) continue;
      const G = geometriaCadena(c);
      // Caja de la cadena: su ranura (o el ancho repartido en la fila, p.w) centrada en su posicion
      const hw = (p.w ?? G.W) / 2, hh = G.H / 2;
      const x0 = (p.x - hw) * k + tx, x1 = (p.x + hw) * k + tx;
      const y0 = (p.y - hh) * k + ty, y1 = (p.y + hh) * k + ty;
      if (x1 < -mc || x0 > w + mc || y1 < -mc || y0 > h + mc) continue;
      const d = espaciado(c) * k;       // espaciado de detalle (niveles de zoom)
      const dx = (G.sx || d / k) * k;   // espaciado real en pantalla: ancho disponible para los rotulos
      const a = bandasDetalle(d);
      // Las estructuras y cofactores no desaparecen al llegar al nivel 8 (se suman las insignias y el enlace)
      a[7] = Math.max(a[7], a[8]);
      const pts = G.nodos.map((q) => ({ x: (p.x + q.x) * k + tx, y: (p.y + q.y) * k + ty }));
      vis.push({ c, p, G, d, dx, a, pts, sel: c.id === sel, caja: { x0, y0, x1, y1 }, cx: p.x * k + tx, cy: p.y * k + ty, grupo: null, items: [], dirs: [] });
    }

    // 2) Obstaculos: puntos de los nodos y rotulos de compartimento
    const rej = rejilla(w, h);
    for (const b of etiquetasMundo) rej.add({ x0: b.x0 * k + tx, x1: b.x1 * k + tx, y0: b.y0 * k + ty, y1: b.y1 * k + ty, kind: "e", id: "" });
    const rPunto = (d) => Math.max(2, Math.min(4.5, d * 0.25));
    for (const e of vis) {
      const r = rPunto(e.d);
      for (const q of e.pts) rej.add({ x0: q.x - r - 1, x1: q.x + r + 1, y0: q.y - r - 1, y1: q.y + r + 1, kind: "p", id: e.c.id });
    }

    // 3) Elementos por nivel de detalle (cada uno con su alfa). Los textos se colocan despues, por prioridad.
    const nuevoItem = (e, pr, box, els) => e.items.push({ pr, box, els, e });
    const marcasPuestas = [];
    for (const e of vis) {
      const { c, a, pts, G, d, dx } = e;
      const col = c.color;
      const r = rPunto(d);
      // Base: lineas y puntos de los compuestos (desde el nivel 1)
      const baseOp = Math.max(0, 1 - a[0]);
      if (baseOp > ALFA_MIN) {
        const lineasSinPunta = [];
        for (const f of G.flechas) {
          const A = { x: (e.p.x + f.x1) * k + tx, y: (e.p.y + f.y1) * k + ty };
          const B = { x: (e.p.x + f.x2) * k + tx, y: (e.p.y + f.y2) * k + ty };
          if (f.salto) {
            // Paso que cambia de fila: tramo vertical, horizontal por el hueco entre filas, vertical de entrada
            const my = (A.y + B.y) / 2;
            e.dirs.push(el("path", { d: trazoRedondeado([A, { x: A.x, y: my }, { x: B.x, y: my }, B], 3), class: "cad-flecha", fill: "none", "marker-end": d >= 24 ? "url(#punta-cad)" : null, opacity: baseOp }));
          } else if (d >= 24) {
            e.dirs.push(el("line", { x1: A.x, y1: A.y, x2: B.x, y2: B.y, class: "cad-flecha", "marker-end": "url(#punta-cad)", opacity: baseOp }));
          } else {
            lineasSinPunta.push(`M${A.x} ${A.y}L${B.x} ${B.y}`);
          }
        }
        // Con espaciado pequeno (sin puntas) las flechas y los puntos de una cadena son una sola ruta cada uno:
        // muchos menos elementos DOM que recrear y pintar (vista general: ~1000 circulos y lineas)
        if (lineasSinPunta.length) e.dirs.push(el("path", { d: lineasSinPunta.join(""), class: "cad-flecha", fill: "none", opacity: baseOp }));
        if (pts.length) e.dirs.push(el("path", { d: pts.map((q) => `M${q.x - r} ${q.y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join(""), class: "cad-punto", fill: col, opacity: baseOp }));
      }
      // Nivel 0: marca de la cadena (un punto de su color de familia en el centro de la caja)
      // (una marca se omite si pisaria la de otra cadena: a escala de vista general las cajas quedan muy juntas)
      if (a[0] > ALFA_MIN && !marcasPuestas.some((m) => Math.hypot(m.x - e.cx, m.y - e.cy) < 6)) {
        marcasPuestas.push({ x: e.cx, y: e.cy });
        e.dirs.push(el("circle", { cx: e.cx, cy: e.cy, r: 2.5, class: "cad-marca", fill: col, opacity: a[0] }));
      }
      // Nivel 2: numero de pasos de la cadena, bajo la caja
      if (a[2] > ALFA_MIN) {
        const t = `${c.pasos} ${c.pasos === 1 ? "paso" : "pasos"}`;
        const y = e.caja.y1 + 13, x = e.cx, wT = anchoTexto(t, FS);
        nuevoItem(e, 2, { x0: x - wT / 2, x1: x + wT / 2, y0: y - FS, y1: y + 3 }, [el("text", { x, y, "font-size": FS, "text-anchor": "middle", class: "cad-etq-pasos", text: t, opacity: a[2] })]);
      }
      // Niveles 3-4: titulo sobre la caja (las claves primero). Persiste en los niveles de detalle mayores
      // (el detalle no baja al acercarse): el nombre de la cadena no desaparece al llegar al nivel 6
      const aTit = Math.max(c.clave ? a[3] : 0, a[4], a[5], a[6], a[7], a[8]);
      const fs = Math.max(FS, Math.min(FS_TIT_MAX, FS + 2 * Math.log2(Math.max(1, k))));
      // El titulo no puede salirse de la franja de su cadena (su caja en pantalla): se recorta con puntos
      // suspensivos (el globo muestra el nombre completo) o se omite si no cabe al menos 4 caracteres.
      e.tit = aTit > ALFA_MIN ? ajustaTitulo(G.titulo.t, fs, e.caja.x1 - e.caja.x0) : null;
      if (e.tit) {
        const t = e.tit;
        const y = e.caja.y0 + fs * 0.95, x = e.cx;
        const wT = anchoTexto(t, fs) * 1.08;
        const box = { x0: x - wT / 2, x1: x + wT / 2, y0: y - fs, y1: y + fs * 0.25 };
        e.tituloBox = box;
        nuevoItem(e, c.clave ? 0 : 3, box, [el("text", { x, y, "font-size": fs, "text-anchor": "middle", class: "cad-tit", fill: col, text: t, opacity: aTit, ...datosRuta(c) })]);
      }
      // Nivel 5: pastillas cortas (o el numero de paso si no cabe el nombre)
      if (a[5] > ALFA_MIN) {
        G.nodos.forEach((q, i) => {
          const pt = pts[i];
          const pw = Math.min(dx * 0.84, 190), ph = 16;
          const nd = c.nodos[i] || {};
          const maxC = Math.floor((pw - 8) / 6.2);
          const t = maxC >= 4 ? (recortaPalabras(nd.nombre, maxC) ?? String(i + 1)) : String(i + 1);
          const box = { x0: pt.x - pw / 2, x1: pt.x + pw / 2, y0: pt.y - ph / 2, y1: pt.y + ph / 2 };
          const dn = datosTip(nd.full || nd.nombre, i === 0 ? `Sustrato de ${c.nombre}` : `Producto del paso ${i}`, nd.full || nd.nombre);
          nuevoItem(e, 1, box, [
            el("rect", { x: box.x0, y: box.y0, width: pw, height: ph, rx: ph / 2, class: "cad-pastilla", stroke: col, opacity: a[5] }),
            el("text", { x: pt.x, y: pt.y + 4, "font-size": FS, "text-anchor": "middle", class: "cad-txt", text: t, opacity: a[5], ...dn }),
          ]);
        });
      }
      // Niveles 6-8: nombre completo bajo cada compuesto y enzima sobre cada flecha. Persisten al acercarse
      // (el detalle no baja): en los niveles 7-8 el nombre va bajo la estructura. Cada texto cabe en su
      // hueco (la distancia entre compuestos en pantalla, d): sin solapes entre nombres ni entre enzimas.
      const hasta = Math.max(a[6], a[7], a[8]);
      if (hasta > ALFA_MIN) {
        const sz = Math.max(30, Math.min(110, 0.62 * d));
        const bajo = Math.max(13, Math.round(sz / 2 + 9));   // la estructura (si la hay) ocupa hasta sz/2 bajo el nodo
        const anchoMax = Math.min(14, Math.max(4, Math.floor((dx - 6) / (CW_TIT * FS))));
        G.nodos.forEach((q, i) => {
          const pt = pts[i];
          partir(c.nodos[i]?.nombre || q.t, anchoMax).forEach((t, j) => {
            const y = pt.y + bajo + j * LINEA, wT = anchoTexto(t, FS);
            nuevoItem(e, 2, { x0: pt.x - wT / 2, x1: pt.x + wT / 2, y0: y - FS * 0.8, y1: y + 2.5 }, [el("text", { x: pt.x, y, "font-size": FS, "text-anchor": "middle", class: "cad-txt", text: t, opacity: hasta })]);
          });
        });
        // Enzima sobre cada flecha, tambien en los pasos que cambian de fila (tramo entre filas): el texto
        // ocupa el tramo entre sus dos compuestos (d px de ancho) y se parte en dos lineas si hace falta
        G.flechas.forEach((f) => {
          if (!f.e) return;
          const A = pts[f.i], B = pts[f.i + 1];
          const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
          const ancho = f.salto ? Math.abs(B.x - A.x) : dx;
          const cabe = Math.max(4, Math.floor((ancho - 6) / (CW_TIT * FS)));
          const lineas = partir(f.e, cabe, 2);
          // Desde el nivel 7 las estructuras cubren los nodos (HTML sobre el SVG): el rotulo va encima de ellas
          const yRef = a[7] > ALFA_MIN ? Math.min(A.y, B.y) - sz / 2 - 6 : my - 7;
          lineas.forEach((t, j) => {
            const y = yRef - (lineas.length - 1 - j) * LINEA, wT = anchoTexto(t, FS);
            nuevoItem(e, 2, { x0: mx - wT / 2, x1: mx + wT / 2, y0: y - FS * 0.8, y1: y + 2.5 }, [el("text", { x: mx, y, "font-size": FS, "text-anchor": "middle", class: "cad-enz", text: t, opacity: hasta, ...datosEnz(c, f) })]);
          });
        });
      }
      // Nivel 7: cofactores junto a cada flecha (la estructura va en la capa HTML)
      if (a[7] > ALFA_MIN) {
        G.flechas.forEach((f) => {
          if (!f.chips.length) return;
          const A = pts[f.i], B = pts[f.i + 1];
          const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2 + 14;
          const t = f.chips.join(" · "), wT = anchoTexto(t, FS);
          nuevoItem(e, 2, { x0: mx - wT / 2, x1: mx + wT / 2, y0: my - FS, y1: my + 3 }, [el("text", { x: mx, y: my, "font-size": FS, "text-anchor": "middle", class: "cad-chip", text: t, opacity: a[7] })]);
        });
      }
      // Nivel 8: insignias de regulacion en la fila del titulo y enlace a la pagina de la ruta
      if (a[8] > ALFA_MIN) {
        const reg = c.regulacion;
        // Justo a la derecha de la caja del titulo (la misma medida que su rectangulo de colision)
        let x = e.cx + (e.tit ? (anchoTexto(e.tit, fs) * 1.08) / 2 : 0) + 6;
        const y = e.caja.y0 + fs * 0.95;
        if (reg.activa.length) { nuevoItem(e, 0, { x0: x - 4, x1: x + 8, y0: y - fs, y1: y + 3 }, [el("text", { x: x + 2, y, "font-size": fs, "text-anchor": "middle", class: "cad-reg-act", text: "+", title: "Regulación activadora", opacity: a[8] })]); x += 16; }
        if (reg.inhibe.length) { nuevoItem(e, 0, { x0: x - 4, x1: x + 8, y0: y - fs, y1: y + 3 }, [el("text", { x: x + 2, y, "font-size": fs, "text-anchor": "middle", class: "cad-reg-inh", text: "−", title: "Regulación inhibidora", opacity: a[8] })]); }
        const enl = "Ver ruta completa ↗", yb = e.caja.y1 + 26, wE = anchoTexto(enl, FS);
        const link = el("a", { href: `index.html#ruta=${encodeURIComponent(c.id)}`, class: "cad-enlace" }, [el("text", { x: e.cx, y: yb, "font-size": FS, "text-anchor": "middle", text: enl, opacity: a[8] })]);
        nuevoItem(e, 1, { x0: e.cx - wE / 2, x1: e.cx + wE / 2, y0: yb - FS, y1: yb + 3 }, [link]);
      }
    }

    // 4) Imagenes de estructura (nivel 7 y 8): capa HTML, con la opacidad de su nivel
    // Las <img> se reutilizan entre cuadros (clave: cadena + paso + archivo): recrearlas en cada cambio de
    // camara obliga al navegador a decodificarlas otra vez (tareas largas al hacer zoom).
    const imgs = [];
    const usadas = new Set();
    for (const e of vis) {
      if (e.a[7] <= ALFA_MIN) continue;
      const sz = Math.max(30, Math.min(110, 0.62 * e.d));
      e.pts.forEach((q, i) => {
        const nd = e.c.nodos[i] || {};
        const src = imagenDe(nd.base, quimica, manifiesto);
        // Sin imagen (o si no carga): losa con el nombre del compuesto, nunca un hueco en blanco
        const clave = `${e.c.id}|${i}|${src || "-"}`;
        let im = imgCache.get(clave);
        if (!im) {
          if (src) {
            im = document.createElement("img");
            im.className = "cad-mol";
            im.src = src;
            im.alt = nd.nombre;
            im.draggable = false;
            im.decoding = "async";   // la decodificacion no bloquea el hilo principal (tareas largas al hacer zoom)
            im.addEventListener("error", () => {
              const losa = document.createElement("div");
              losa.className = "cad-mol cad-losa";
              losa.textContent = nd.nombre;
              losa.title = nd.nombre;
              losa.style.cssText = im.style.cssText;
              if (im.isConnected) im.replaceWith(losa);
              imgCache.set(clave, losa);
            });
          } else {
            im = document.createElement("div");
            im.className = "cad-mol cad-losa";
            im.textContent = nd.nombre;
            im.title = nd.nombre;
          }
          imgCache.set(clave, im);
        }
        im.style.left = `${q.x - sz / 2}px`;
        im.style.top = `${q.y - sz / 2 - 4}px`;
        im.style.width = `${sz}px`;
        im.style.height = `${sz}px`;
        im.style.opacity = String(e.a[7]);
        if (im.classList.contains("cad-losa")) im.style.fontSize = `${Math.max(5, Math.round(sz * 0.13))}px`;
        usadas.add(clave);
        imgs.push(im);
      });
    }
    for (const clave of [...imgCache.keys()]) if (!usadas.has(clave)) imgCache.delete(clave);
    overlay.replaceChildren(...imgs);

    // 5) Grupos de cada cadena; los textos se colocan por prioridad (menor pr primero, orden estable)
    // Tabulador: una sola parada (roving tabindex) en la cadena enfocada, la seleccionada o la primera visible;
    // las demas se alcanzan con las flechas. Asi el tabulador no recorre 132 paradas y nunca queda atrapado.
    const rov = vis.some((e) => e.c.id === (enfocada || sel)) ? (enfocada || sel) : (vis[0] ? vis[0].c.id : null);
    for (const e of vis) {
      const gEl = el("g", {
        class: `cad cad-n${nivelDominante(e.d)}${e.sel ? " sel" : ""}${e.c.clave ? " clave" : ""}`,
        tabindex: e.c.id === rov ? "0" : "-1", "data-id": e.c.id, "data-familia": e.c.familia, "data-lod": nivelDominante(e.d), "data-d": e.d.toFixed(2),
        role: "group", "aria-label": `${e.c.nombre}: ${e.c.n} compuestos, ${e.c.pasos} pasos, ${e.c.enzimas} enzimas. Doble clic para acercarte`,
      });
      // Area de toque minima: 22 px con puntero y 44 px en el movil (lienzo estrecho)
      const minT = w < 700 ? 22 : 11;
      const hw = Math.max((e.caja.x1 - e.caja.x0) / 2, minT), hh = Math.max((e.caja.y1 - e.caja.y0) / 2, minT);
      // Ranura (caja de la cadena): cuadricula visible al alejar; el area de toque es la misma caja
      if (regionRanura(e.c.zona) !== "organulo") gEl.append(el("rect", { x: e.caja.x0, y: e.caja.y0, width: e.caja.x1 - e.caja.x0, height: e.caja.y1 - e.caja.y0, rx: 5, class: "cad-ranura" }));
      // El globo del nombre va en el area de toque (antes un <title> hijo por cadena: 132 elementos mas)
      gEl.append(el("rect", { x: e.cx - hw, y: e.cy - hh, width: hw * 2, height: hh * 2, class: "cad-hit", ...datosTip(`${e.c.nombre} · ${e.c.n} compuestos, ${e.c.pasos} pasos`) }));
      gEl.append(...e.dirs);
      e.grupo = gEl;
    }
    const colocadas = [];
    // Envolvente de cada cadena (caja + titulo): ningun rotulo de otra cadena puede pisarla
    for (const e of vis) {
      const tb = e.tituloBox;
      e.envolvente = tb ? { x0: Math.min(e.caja.x0, tb.x0), y0: Math.min(e.caja.y0, tb.y0), x1: Math.max(e.caja.x1, tb.x1), y1: Math.max(e.caja.y1, tb.y1) } : e.caja;
    }
    const pisaEnvolvente = (b, dueno) => vis.some((o) => o !== dueno && b.x0 < o.envolvente.x1 + 1 && o.envolvente.x0 < b.x1 + 1 && b.y0 < o.envolvente.y1 + 1 && o.envolvente.y0 < b.y1 + 1);
    // Rotulos de familia del citosol (desde el nivel de los titulos): prioridad 1, sin dueno de cadena
    const grupoFam = el("g", { class: "cad-familias" });
    if (nivelRef >= 3) {
      for (const r of cad.rotulosFam || []) {
        if (estado.off.has(r.fam) || !capaVisible("citosol")) continue;
        const t = NOMBRE_FAMILIA[r.fam] || r.fam, fsF = FS + 0.5;
        const x = r.x * k + tx, y = r.y * k + ty;
        const wF = anchoTexto(t, fsF) * 1.08;
        const box = { x0: x - 2, x1: x + wF + 2, y0: y - fsF, y1: y + 3 };
        grupoFam.append(el("text", { x, y, "font-size": fsF, class: "cad-fam", text: t }));
        rej.add({ ...box, kind: "t", id: "fam" });
        colocadas.push(box);
      }
    }
    const todos = vis.flatMap((e) => e.items).sort((a, b) => a.pr - b.pr);
    for (const it of todos) {
      if (it.box) {
        if (rej.choca(it.box, it.e.c.id) || pisaEnvolvente(it.box, it.e)) continue;
        rej.add({ ...it.box, kind: "t", id: it.e.c.id });
        colocadas.push(it.box);
      }
      it.e.grupo.append(...it.els);
    }

    // 6) Conexiones de la cadena seleccionada (ninguna en reposo): rutas ortogonales entre cajas
    const rels = [];
    const porId = new Map(vis.map((e) => [e.c.id, e]));
    if (sel && porId.has(sel)) {
      const S = porId.get(sel);
      const obst = [...vis.filter((e) => e !== S).map((e) => e.caja), ...colocadas];
      let idx = 0;
      for (const r of cad.relaciones) {
        if (r.de !== sel && r.a !== sel) continue;
        const otro = porId.get(r.de === sel ? r.a : r.de);
        if (!otro) continue;
        const A = r.de === sel ? S : otro, B = r.de === sel ? otro : S;
        const obstR = obst.filter((o) => o !== otro.caja);
        const desp = (idx % 3 - 1) * 4;   // conexiones paralelas: canales separados 4 px
        idx++;
        const p = rutaOrtogonal(A.caja, B.caja, obstR, desp);
        // Sin cruce: si toda opcion corta una caja ajena, la conexion no se dibuja (nunca atraviesa otra cadena)
        if (!p || p.some((_, i) => i < p.length - 1 && obstR.some((o) => segmentoCorta(p[i], p[i + 1], o)))) continue;
        rels.push(el("path", { d: trazoRedondeado(p), class: "rel hi", fill: "none", "vector-effect": "non-scaling-stroke", "marker-end": "url(#punta-rel-cad)", "data-de": r.de, "data-a": r.a, "data-metabolito": r.metabolito || "" }));
        if (r.metabolito) {
          const m = p[1], n = p[2];
          const mx = (m.x + n.x) / 2, my = (m.y + n.y) / 2;
          const t = recorta(r.metabolito, 16), tw = anchoTexto(t, FS) + 8;
          const box = { x0: mx - tw / 2, x1: mx + tw / 2, y0: my - 8, y1: my + 8 };
          if (!rej.choca(box, "rel")) {
            rej.add({ ...box, kind: "t", id: "rel" });
            colocadas.push(box);
            rels.push(el("g", { class: "rel-pastilla hi", "data-de": r.de, "data-a": r.a, "data-metabolito": r.metabolito }, [
              el("rect", { x: box.x0, y: box.y0, width: tw, height: 16, rx: 8, class: "rel-pill-caja" }),
              el("text", { x: mx, y: my + 4, "font-size": FS, "text-anchor": "middle", class: "rel-pill-txt", text: t }),
            ]));
          }
        }
      }
    }
    grupoRel.replaceChildren(...rels.filter((x) => x.tagName === "path"));
    grupoNodos.replaceChildren(...vis.map((e) => e.grupo).sort((a, b) => (a.classList ? 0 : 0)));
    // Pastillas de relacion (si las hay) sobre las cadenas
    grupoNodos.append(...rels.filter((x) => x.tagName !== "path"));
    grupoNodos.append(grupoFam);

    // Fantasmas: marca por compartimento secundario (solo con detalle: nivel 4 o mas)
    const fantasmasVis = [];
    for (const f of fantasmas) {
      const c = cad.porId.get(f.el.dataset.id);
      const p = c && posDe(c.id);
      const visible = estado.escena === "celula" && p && capaVisible(f.zona) && capaVisible(f.comp) && !estado.off.has(f.fam) && nivelRef >= 4;
      if (!visible) continue;
      f.el.setAttribute("transform", `translate(${f.f.x * k + tx} ${f.f.y * k + ty})`);
      fantasmasVis.push(f.el);
    }
    grupoFant.replaceChildren(...fantasmasVis);
    grupo.classList.toggle("con-sel", !!sel);
    if (enfocada) grupoNodos.querySelector(`g.cad[data-id="${CSS.escape(enfocada)}"]`)?.focus({ preventScroll: true });
    estado.visibles = vis.length;
    estado.rels = rels.filter((x) => x.tagName === "path").length;
  }

  // Punto de vuelo a una cadena: caja encuadrada al 60 % del area libre (sin los margenes de controles)
  function objetivo(id, w = estado.w, h = estado.h, margen = margenes()) {
    const c = cad.porId.get(id);
    const p = c && posDe(id);
    if (!c || !p) return null;
    const G = geometriaCadena(c);
    const bw = p.w ?? G.W, bh = G.H;
    const fw = Math.max(40, w - margen.l - margen.r), fh = Math.max(40, h - margen.t - margen.b);
    const k = Math.min(0.6 * fw / bw, 0.6 * fh / bh);
    const libreX = (margen.l + (w - margen.r)) / 2, libreY = (margen.t + (h - margen.b)) / 2;
    return { cx: p.x + (w / 2 - libreX) / k, cy: p.y + (h / 2 - libreY) / k, k };
  }

  function seleccionar(id) {
    estado.sel = id || null;
    if (grupo) actualizar({ k: estado.k, tx: estado.tx, ty: estado.ty }, estado.w, estado.h);
  }

  function setFamilias(off) { estado.off = new Set(off); }

  // Capas del panel (mitocondriales, citoplasmaticas, peroxisomas, reticulo, nucleo, lisosomas, tejidos, membranas)
  function setCapas(valores) {
    for (const k of Object.keys(capas)) if (k in valores) capas[k] = !!valores[k];
  }

  // El gesto (rueda, pinza, arrastre) ya no cambia el dibujo: solo se marca para los paneles
  function setGesto(on) { estado.gesto = !!on; }

  function setEscena(nombre) {
    estado.escena = nombre === "mitocondria" ? "mitocondria" : "celula";
  }

  return {
    montar,
    actualizar,
    margenCobertura,
    nivelPara,
    gesto: () => estado.gesto,
    seleccionar,
    setFamilias,
    setCapas,
    setEscena,
    setGesto,
    objetivo,
    get escena() { return estado.escena; },
    estado: () => ({ ...estado, off: [...estado.off] }),
    ids: () => listaEscena().map((c) => c.id),
    zonas: () => cad.zonas,
    visibles: () => (grupoNodos ? [...grupoNodos.querySelectorAll("g.cad")].map((g) => g.dataset.id) : []),
    posDe,
    // Geometria fija en mundo de una cadena (nodos con sus coordenadas): no depende del zoom
    geometriaMundo(id) {
      const c = cad.porId.get(id);
      const p = c && posDe(id);
      if (!c || !p) return null;
      return geometriaCadena(c).nodos.map((q) => ({ x: p.x + q.x, y: p.y + q.y }));
    },
    resumen() {
      return { escena: estado.escena, lod: estado.lod, tier: estado.tier, nivel: estado.nivel, k: estado.k, visibles: estado.visibles, rels: estado.rels, total: listaEscena().length, sel: estado.sel };
    },
  };
}
