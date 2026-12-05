// Capa de cadenas (SVG + imagenes HTML): dibuja las cadenas de las rutas en el nivel de detalle
// que corresponde a la escala de la camara (lod(k)). Solo dibuja lo que cae en el encuadre.
// Las imagenes de estructura (LOD3) son <img> en una capa superpuesta que sigue a la camara.
import { lod, disposicion, FS, textoVisible, anchoTexto, nodoDeMetabolito, imagenDe, LOD_UMBRAL, ZONAS_MITO, TARJETA, NOMBRE_CORTO, esPrincipal, resolverNiveles, acorta } from "./cadenas-datos.js";
import { el } from "./mapa-arte.js";

const KMAX_CADENA = 4.2;
const TIT3 = 7.5;      // titulo de la cadena en el nivel 3 (en unidades de mundo)
const MARGEN = 30;     // margen de encuadre (px de pantalla) para el culling

export function crearCapaCadenas({ cad, overlay, quimica = {}, manifiesto = {}, alSeleccionar = () => {} }) {
  const estado = { escena: "celula", sel: null, off: new Set(), k: 1, lod: 0, w: 1, h: 1, visibles: 0, rels: 0, tx: 0, ty: 0 };
  let grupo = null;
  let grupoRel = null;
  let grupoNodos = null;
  const cacheGeo = new Map();
  let ultimoPunto = null;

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
    grupoRel = el("g", { class: "cad-rel" });
    grupoNodos = el("g", { class: "cad-nodos" });
    grupo = el("g", { class: "capa-cadenas" }, [el("defs", {}, [marca]), grupoRel, grupoNodos]);
    grupo.addEventListener("pointerdown", (e) => { ultimoPunto = { x: e.clientX, y: e.clientY }; });
    grupo.addEventListener("click", (e) => {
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
    const w = anchoTexto(t, FS[0]);
    return { t, x0: p.x + G.titulo.x - w / 2, x1: p.x + G.titulo.x + w / 2, y0: p.y + G.titulo.y - FS[0], y1: p.y + G.titulo.y + 4 };
  }
  // Titulos de nivel 0 que caben: los de la clave en orden de prioridad, sin pisar otro rotulo
  function titulosVisibles(lista, k) {
    const ok = new Set();
    if (!textoVisible(0, k)) return ok;
    const acept = [];
    for (const c of lista) {
      if (!c.clave) continue;
      const r = cajaRotulo(c, posDe(c.id));
      if (!r) continue;
      if (acept.some((b) => r.x0 < b.x1 + 3 && b.x0 < r.x1 + 3 && r.y0 < b.y1 + 3 && b.y0 < r.y1 + 3)) continue;
      acept.push(r);
      ok.add(c.id);
    }
    return ok;
  }

  function dibujarCadena(c, nivel, p, k, conTitulo = true, esFoco = false) {
    const G = geo(c, nivel);
    const col = c.color;
    const sel = estado.sel === c.id;
    const g = el("g", {
      class: `cad cad-n${nivel}${sel ? " sel" : ""}${c.clave ? " clave" : ""}`,
      "data-id": c.id, "data-familia": c.familia, "data-lod": nivel,
      transform: `translate(${p.x} ${p.y})`,
      role: "img", "aria-label": `${c.nombre}: ${c.n} compuestos, ${c.pasos} pasos, ${c.enzimas} enzimas. Doble clic para acercarse`,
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
        g.append(el("text", { x: G.titulo.x, y: G.titulo.y, "font-size": FS[0], "text-anchor": "middle", class: "cad-etq", text: NOMBRE_CORTO[c.id] || acorta(c.nombre, 18) }));
      }
    } else if (nivel === 1) {
      if (G.titulo && textoVisible(1, k)) g.append(el("text", { x: G.titulo.x, y: G.titulo.y, "font-size": FS[1], "text-anchor": "middle", class: "cad-tit", fill: col, text: G.titulo.t }));
      g.append(...G.flechas.map((f) => el("line", { x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2, class: "cad-flecha", "marker-end": "url(#punta-cad)" })));
      g.append(...G.nodos.map((q) => el("circle", { cx: q.x, cy: q.y, r: "3", class: "cad-punto", fill: col })));
    } else if (nivel === 2) {
      if (G.titulo && textoVisible(2, k)) g.append(el("text", { x: G.titulo.x, y: G.titulo.y, "font-size": FS[2], "font-weight": "700", "text-anchor": "start", class: "cad-tit", fill: col, text: G.titulo.t }));
      g.append(...G.flechas.map((f) => el("line", { x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2, class: "cad-flecha", "marker-end": "url(#punta-cad)" })));
      for (const q of G.nodos) {
        g.append(el("rect", { x: q.x, y: q.y, width: q.w, height: q.h, rx: "3", class: "cad-pastilla", stroke: col }));
        g.append(el("text", { x: q.x + q.w / 2, y: q.y + q.h / 2 + 2.2, "font-size": FS[2], "text-anchor": "middle", class: "cad-txt", text: q.t }));
      }
      for (const f of G.flechas) if (f.chips.length) {
        const t = f.chips.length > 1 ? `${f.chips[0]}+` : f.chips[0];
        const mx = (f.x1 + f.x2) / 2, my = f.y1 - 6;
        g.append(el("text", { x: mx, y: my, "font-size": FS[2], "text-anchor": "middle", class: "cad-chip", text: t }));
      }
    } else {
      // Nivel 3: titulo, tarjetas (imagen en la capa HTML o nombre), enzimas sobre flechas.
      // El titulo se recorta para que quepan las insignias y el enlace dentro del panel
      const reg0 = c.regulacion;
      const enlaceT = "Ver ruta completa ↗";
      const sitioReg = (reg0.activa.length ? 10 : 0) + (reg0.inhibe.length ? 10 : 0);
      const limite = G.caja.x1 - 4 - anchoTexto(enlaceT, TIT3) - 8 - sitioReg;
      let tituloNivel3 = G.titulo ? G.titulo.t : "";
      while (G.titulo && G.titulo.x + anchoTexto(tituloNivel3, TIT3) > limite && tituloNivel3.length > 6) tituloNivel3 = tituloNivel3.slice(0, -2).trimEnd();
      if (G.titulo && tituloNivel3 !== G.titulo.t) tituloNivel3 = tituloNivel3.replace(/\s*$/, "") + "…";
      if (G.titulo && TIT3 * k >= 11.5) {
        g.append(el("text", { x: G.titulo.x, y: G.titulo.y, "font-size": TIT3, "text-anchor": "start", class: "cad-tit", fill: col, text: tituloNivel3 }));
      }
      const lado = TARJETA.lado;
      for (const q of G.nodos) {
        g.append(el("rect", { x: q.x, y: q.y, width: lado, height: lado, rx: "4", class: "cad-carta", stroke: col }));
        const lineas = partir(q.t, 13);
        lineas.forEach((t, j) => g.append(el("text", { x: q.x + lado / 2, y: q.y + lado + 7 + j * 6.4, "font-size": FS[3], "text-anchor": "middle", class: "cad-txt", text: t })));
      }
      for (const f of G.flechas) {
        const mx = (f.x1 + f.x2) / 2;
        if (f.salto) {
          g.append(el("path", { d: `M${f.x1} ${f.y1} L${f.x2} ${f.y2}`, class: "cad-flecha", fill: "none", "marker-end": "url(#punta-cad)" }));
        } else {
          g.append(el("line", { x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2, class: "cad-flecha", "marker-end": "url(#punta-cad)" }));
        }
        if (f.e && !f.salto) g.append(el("text", { x: mx, y: f.y1 - TARJETA.lado / 2 - 4, "font-size": FS[3], "text-anchor": "middle", class: "cad-enz", text: acortaEnz(f.e) }));
        // Flecha que salta de fila: la enzima va a mitad del trazo, sobre el hueco entre filas
        if (f.e && f.salto) g.append(el("text", { x: mx + 4, y: (f.y1 + f.y2) / 2, "font-size": FS[3], "text-anchor": "start", class: "cad-enz", text: acortaEnz(f.e) }));
        if (f.chips.length && !f.salto) g.append(el("text", { x: mx, y: f.y1 + 12, "font-size": FS[3], "text-anchor": "middle", class: "cad-chip", text: f.chips.join(" · ") }));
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
    const m = MARGEN / v.k;
    const vx0 = -v.tx / v.k - m, vy0 = -v.ty / v.k - m;
    const vx1 = (w - v.tx) / v.k + m, vy1 = (h - v.ty) / v.k + m;
    const visibles = [];
    for (const c of listaEscena()) {
      if (estado.off.has(c.familia)) continue;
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
    const titulos = titulosVisibles(dibujadas.filter((c) => niveles.get(c.id) === 0).sort((a, b) => (a.id < b.id ? -1 : 1)), v.k);
    const nodos = [...resto, ...enFoco].map((c) => dibujarCadena(c, niveles.get(c.id), posDe(c.id), v.k, titulos.has(c.id), c.id === foco));
    // Conexiones entre cadenas (relaciones de data/relaciones.json); punto de union = compuesto si coincide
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
      const trazo = el("path", { d, class: `rel${hi ? " hi" : ""}`, fill: "none", "marker-end": "url(#punta-rel)", "data-de": r.de, "data-a": r.a });
      rels.push(trazo);
      const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
      const cerca = Math.hypot(mx * v.k + v.tx - cw, my * v.k + v.ty - ch) <= RADIO_PASTILLA;
      if (textoVisible(1, v.k) && (hi || (nivel >= 2 && cerca))) {
        const t = pastillaTexto(r.metabolito);
        const tw = anchoTexto(t, FS[1]) + 6;
        rels.push(el("g", { class: `rel-pastilla${hi ? " hi" : ""}`, "data-de": r.de, "data-a": r.a, "data-metabolito": r.metabolito }, [
          el("rect", { x: mx - tw / 2, y: my - 6, width: tw, height: 12, rx: "6", class: "rel-pill-caja" }),
          el("text", { x: mx, y: my + 3, "font-size": FS[1], "text-anchor": "middle", class: "rel-pill-txt", text: t }),
        ]));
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

  // Punto de vuelo a una cadena (centro de su caja de nivel 3 y escala minima de nivel 3).
  function objetivo(id, w = estado.w, h = estado.h) {
    const c = cad.porId.get(id);
    const p = c && posDe(id);
    if (!c || !p) return null;
    const b = geo(c, 3).caja;
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    let k = Math.min(w / (bw * 1.12), h / (bh * 1.2));
    k = Math.max(LOD_UMBRAL[2] + 0.05, Math.min(KMAX_CADENA, k));
    return { cx: p.x + (b.x0 + b.x1) / 2, cy: p.y + (b.y0 + b.y1) / 2 - 45 / k, k };
  }

  function seleccionar(id) {
    estado.sel = id || null;
    // Vuelve a dibujar con la camara actual: el enfoque cambia el nivel de las cadenas vecinas
    if (grupo) actualizar({ k: estado.k, tx: estado.tx, ty: estado.ty }, estado.w, estado.h);
  }

  function setFamilias(off) {
    estado.off = new Set(off);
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
    setEscena,
    objetivo,
    get escena() { return estado.escena; },
    estado: () => ({ ...estado, off: [...estado.off] }),
    ids: () => listaEscena().map((c) => c.id),
    visibles: () => (grupoNodos ? [...grupoNodos.querySelectorAll("g.cad")].map((g) => g.dataset.id) : []),
    posDe,
    resumen() {
      return { escena: estado.escena, lod: estado.lod, k: estado.k, visibles: estado.visibles, rels: estado.rels, total: listaEscena().length, sel: estado.sel };
    },
    ZONAS_MITO,
  };
}
