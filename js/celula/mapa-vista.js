// Vista SVG del mapa: dibujo de escenas (arte + nodos + flechas enrutadas), pan/zoom por
// punteros y teclado, seleccion con resaltado de conexiones, capas, tejido, miniatura real.
// Modo movil (lienzo < 700 px): textos de 42 unidades de mundo (12-13 px con la escena entera),
// rotulos cortos y sin pastillas secundarias. Las etiquetas de texto son obstaculos del enrutado.
import { FAMILIAS } from "./mapa-modelo.js";
import { ESCENA_CELULA, ESCENA_MITOCONDRIA, ESCENA_CELULA_MOVIL, ESCENA_MITOCONDRIA_MOVIL } from "./mapa-escenas.js";
import { enrutar, puntoBorde } from "./mapa-enrutado.js";
import { el, lineas, dibujarDefs, dibujarCelula, dibujarOrganulos, dibujarMitocondriaN1, dibujarMembranasN2, dibujarBlob, dibujarPildora, iconoCiclo } from "./mapa-arte.js";
import { datosTip, areaToque } from "./tooltip.js";

const NS = "http://www.w3.org/2000/svg";
const ESCENAS = { celula: ESCENA_CELULA, mitocondria: ESCENA_MITOCONDRIA };
const ESCENAS_MOVIL = { celula: ESCENA_CELULA_MOVIL, mitocondria: ESCENA_MITOCONDRIA_MOVIL };
const COMP_OCULTA = {
  mitocondriales: new Set(["matriz", "membrana-interna", "espacio-intermembrana"]),
  citoplasmaticas: new Set(["citoplasma"]),
};
// Tamano minimo del texto del mapa en unidades de mundo (solo el dibujo de los nodos del nivel 2).
export const TEXTO_MUNDO = 19;
export const K_LEGIBLE = 0.66;
// Movil: texto de 42 unidades; con la escena entera (k ~ 0,30) queda en ~12,5 px.
export const TEXTO_MOVIL = 42;
export const ANCHO_MOVIL = 700;
// Zoom: el minimo es el encaje de la celula entera; el maximo, 100 veces ese encaje (escala logaritmica).
export const ZOOM_MAX_REL = 100;
// Rueda: exp(-deltaY * 0.0015) por evento (~1,16x por muesca de 100); ritmo continuo acelera el paso.
const FACTOR_RUEDA = 0.0015;
const MARGEN_OBST = 6;

export function crearVista({ svg, modelo, alCambiar = () => {}, alFueraMapa = () => {}, base = "", cadenas = null, zonas = null }) {
  const estado = {
    escena: "celula",
    sel: null,
    hover: null,
    familiasOff: new Set(),
    expandidas: new Set(),
    capas: { mitocondriales: true, citoplasmaticas: true, membranas: true, regulacion: true, peroxisomas: true, reticulo: true, nucleo: true, lisosomas: true, tejidos: true },
    tejido: null,
    vista: { k: 1, tx: 0, ty: 0 },
    manual: false,
    movil: false,
    explicacion: null,   // { ruta, tipo, frase } al pulsar una insignia de regulacion
  };
  const nodos = new Map();   // id -> { def, g, x, y, w, h, familia, tipo, forma }
  const aristas = [];        // { de, a, tipo, g, principal, geo }
  let pies = [];             // { fam, x, y, w, h }: pies "+N rutas mas"
  let zonasTexto = [];       // cajas de los rotulos de zona (obstaculos del enrutado)
  let mundo = null;
  let capaFondo, capaAristas, capaNodos;
  let kMin = 0.4;
  let arrastrado = false;
  let escenaActual = ESCENAS.celula;

  const defs = el("defs");
  dibujarDefs(defs);
  svg.appendChild(defs);

  function limpiar() {
    while (svg.childNodes.length > 1) svg.removeChild(svg.lastChild);
    mundo = el("g", { id: "mundo" });
    capaFondo = el("g", { class: "capa-fondo" });
    capaAristas = el("g", { class: "capa-aristas" });
    capaNodos = el("g", { class: "capa-nodos" });
    mundo.append(capaFondo, capaAristas, capaNodos);
    svg.appendChild(mundo);
    // La capa de cadenas va en coordenadas de pantalla: se monta sobre el lienzo, no dentro de #mundo
    if (cadenas) cadenas.montar(svg);
    nodos.clear();
    aristas.length = 0;
    pies = [];
    zonasTexto = [];
  }

  // Tamano del lienzo, en cache: medirlo (getBoundingClientRect) fuerza un recalculo de estilo y disposicion
  // del mapa completo en cada evento de rueda. Se invalida al cambiar la ventana.
  let medida = null;
  window.addEventListener("resize", () => { medida = null; });
  function tamano() {
    if (!medida) {
      const r = svg.getBoundingClientRect();
      medida = { w: r.width || 1, h: r.height || 1, left: r.left, top: r.top };
    }
    return medida;
  }

  // Modo movil segun el ancho del lienzo. Devuelve true si cambia.
  function aplicarModo() {
    const movil = tamano().w < ANCHO_MOVIL;
    const cambio = movil !== estado.movil;
    estado.movil = movil;
    svg.classList.toggle("movil", movil);
    return cambio;
  }

  function medirTexto(textoEl) {
    try { return textoEl.getBBox(); } catch { return { x: 0, y: 0, width: 120, height: 40 }; }
  }

  // ----- Fondo y zonas -----
  function dibujarFondo(esc) {
    const movil = estado.movil;
    // La banda 'Sin ubicacion' (y su rotulo) solo existe si hay cadenas en ella
    const sinUbic = zonas ? zonas.has("sin-ubicacion") : cadenas ? cadenas.zonas().has("sin-ubicacion") : true;
    if (esc.nivel === 1) {
      capaFondo.appendChild(dibujarCelula(esc.celula));
      capaFondo.appendChild(dibujarOrganulos({ sinUbicacion: sinUbic }));
      capaFondo.appendChild(dibujarMitocondriaN1(esc.mitocondria));
    } else {
      capaFondo.appendChild(dibujarMembranasN2(esc));
      // Gradiente de protones: flechas H⁺ desde la matriz hacia el espacio intermembrana
      for (const p of esc.protones || []) {
        capaFondo.appendChild(el("path", { d: `M${p.x} ${p.y1} L${p.x} ${p.y2}`, class: "arista-proton", fill: "none", "marker-end": "url(#punta-proton)" }));
        capaFondo.appendChild(el("text", { x: p.x + 16, y: (p.y1 + p.y2) / 2 + 6, class: "etq-proton", text: "H⁺" }));
      }
    }
    const rotulosZona = [];
    for (const z of esc.zonas) {
      if (z.comp === "sin-ubicacion" && !sinUbic) continue;
      const t = el("text", { x: z.x, y: z.y, "text-anchor": z.anclaje, class: `zona ${z.clase}`, text: z.texto });
      capaFondo.appendChild(t);
      rotulosZona.push(t);
    }
    // Se miden despues de insertarlos todos: una sola disposicion del arte en vez de una por rotulo (cada medida es independiente)
    for (const t of rotulosZona) {
      const bb = medirTexto(t);
      zonasTexto.push({ x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, w: bb.width + 14, h: bb.height + 8 });
    }
    if (esc.nivel === 1) {
      const m = esc.mitocondria;
      const pw = movil ? 600 : 300;
      const ph = movil ? 66 : 38;
      const zoom = el("g", { class: "nodo nodo-zoom", tabindex: "0", role: "button", "data-accion": "mitocondria", transform: `translate(${m.x} ${m.y - m.ry - (movil ? 80 : 26)})`, "aria-label": "Abrir la mitocondria en zoom" }, [
        el("rect", { x: -pw / 2, y: -ph / 2, width: pw, height: ph, rx: ph / 2, class: "pildora-zoom" }),
        el("text", { x: 0, y: movil ? 14 : 6, "text-anchor": "middle", class: "txt-zoom", text: "Mitocondria · ver zoom ▸" }),
      ]);
      capaNodos.appendChild(zoom);
      zoom.addEventListener("click", () => irA("mitocondria"));
      zoom.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); irA("mitocondria"); } });
    }
  }

  // ----- Nodos -----
  function crearNodo(def, { familia, chip = false }) {
    const id = def.id;
    const tipo = def.tipo;
    const movil = estado.movil;
    const forma = chip ? "chip" : (def.forma || "caja");
    const color = modelo.colorDe(familia || "energia");
    const clases = ["nodo", `nodo-${chip ? "familia" : tipo}`, `forma-${forma}`];
    if (def.comp) clases.push(`comp-${def.comp}`);
    const g = el("g", {
      class: clases.join(" "), "data-id": id, "data-familia": familia || "", "data-comp": def.comp || "",
      tabindex: "0", role: "button", "aria-label": def.etiqueta, ...datosTip(def.etiqueta, def.descripcion || ""),
    });
    const texto = movil && def.corto && !chip ? def.corto : def.etiqueta;
    const etiq = el("text", { class: forma === "blob" ? "etiq etiq-blob" : "etiq", "text-anchor": "middle" });
    const txts = chip ? [texto] : movil ? texto.split("|") : lineas(texto, forma === "blob" ? 12 : 16);
    const lh = movil ? 46 : forma === "blob" ? 26 : 23;
    txts.forEach((t, i) => {
      etiq.appendChild(el("tspan", { x: 0, dy: i === 0 ? `${-((txts.length - 1) * lh) / 2 + (movil ? 15 : 7)}px` : `${lh}px`, text: t }));
    });
    g.appendChild(el("rect", { class: "zona-toque" }));
    g.appendChild(el("title", { text: def.etiqueta + (def.descripcion ? `: ${def.descripcion}` : "") }));
    const caja = el("rect", { class: "caja" + (forma === "caja" || forma === "chip" ? "" : " caja-invisible"), rx: chip ? 19 : forma === "caja" ? 14 : 0 });
    caja.style.setProperty("--fam", color);
    g.appendChild(caja);
    if (forma === "blob") g.appendChild(dibujarBlob({ ...def, w: def.w, h: def.h }, "blob-n"));
    else if (forma === "pildora") g.appendChild(dibujarPildora({ ...def, w: def.w, h: def.h }));
    else if (forma === "circulo") g.appendChild(el("circle", { r: (def.w || 240) / 2, class: "circulo-n", fill: "url(#g-matriz)" }));
    g.appendChild(etiq);
    if (def.icono === "ciclo") g.appendChild(iconoCiclo(12, "icono-ciclo"));
    capaNodos.appendChild(g);

    // Insignias de regulacion: una ruta con activacion y con inhibicion las lleva en esquinas opuestas
    const reg = tipo === "ruta" ? modelo.porId.get(id)?.regulacionClasif : null;
    const dosInsignias = !!reg && reg.activa.length > 0 && reg.inhibe.length > 0;
    const conInsignia = !!reg && (reg.activa.length > 0 || reg.inhibe.length > 0);

    // Medida: caja a partir del texto real (o la indicada por la escena para formas especiales)
    const bb = medirTexto(etiq);
    const hMin = movil ? 66 : 46;
    let w;
    let h;
    if (chip) {
      w = Math.max(movil ? 170 : 124, Math.ceil(bb.width) + 40);
      h = movil ? 66 : 40;
    } else if (forma === "caja" && !def.w) {
      const extra = def.icono === "ciclo" ? 30 : 0;
      w = Math.max(movil ? 140 : 150, Math.ceil(bb.width) + 34 + extra);
      h = Math.max(hMin, txts.length * lh + 18);
    } else {
      w = def.w ? (movil ? Math.max(def.w, Math.ceil(bb.width) + 24) : def.w) : Math.max(150, Math.ceil(bb.width) + 34);
      h = def.h ? (movil ? Math.max(def.h, 66) : def.h) : Math.max(hMin, txts.length * lh + 18);
    }
    if (dosInsignias && !chip && forma === "caja") w = Math.max(w, movil ? 176 : 150);
    const ex = def.icono === "ciclo" ? 15 : 0;
    etiq.setAttribute("transform", `translate(${ex} 0)`);
    if (def.icono === "ciclo") {
      const ic = g.querySelector(".icono-ciclo");
      ic.setAttribute("transform", `translate(${-w / 2 + 26} 0)`);
    }
    if (forma === "circulo") {
      // el circulo de Krebs ocupa su caja cuadrada
      w = def.w || 240;
      h = w;
    }
    caja.setAttribute("x", -w / 2);
    caja.setAttribute("y", -h / 2);
    caja.setAttribute("width", w);
    caja.setAttribute("height", h);
    // Area tactil: 44 px o mas en movil (con k ~ 0,30 son 160 unidades)
    const toque = g.querySelector(".zona-toque");
    const tw = movil ? Math.max(w, 160) : Math.max(w, 84);
    const th = movil ? Math.max(h, 160) : Math.max(h, 68);
    toque.setAttribute("x", -tw / 2);
    toque.setAttribute("y", -th / 2);
    toque.setAttribute("width", tw);
    toque.setAttribute("height", th);
    g.setAttribute("transform", `translate(${def.x} ${def.y})`);

    // Insignias de regulacion (+ / -): la de activacion en la esquina superior izquierda y la de
    // inhibicion en la superior derecha; en el movil van encima de la caja. Pulsables.
    if (conInsignia) {
      const insignias = [];
      if (reg.activa.length) insignias.push(["act", "+", "Activación", reg.activa[0]]);
      if (reg.inhibe.length) insignias.push(["inh", "−", "Inhibición", reg.inhibe[0]]);
      for (const [tipoB, signo, nombre, frase] of insignias) {
        // Movil: insignia visible de ~18 px (radio 30 unidades con k ~ 0,3); el area de toque sigue en 60
        const r0 = movil ? 30 : 12;
        const derecha = tipoB === "inh" && dosInsignias;
        let cx = derecha ? w / 2 - (movil ? 26 : 6) : -w / 2 + (movil ? 26 : 6);
        let cy = movil ? -h / 2 - 26 : -h / 2;
        // Circulo (Krebs): las insignias van sobre la circunferencia, a 45 grados
        if (forma === "circulo" && !movil) {
          const rc = w / 2 - 6;
          cx = (derecha ? 1 : -1) * rc * Math.SQRT1_2;
          cy = -rc * Math.SQRT1_2;
        }
        // Area de toque de 32 px o mas (radio 16 px) bajo el dibujo; transparente
        const rToque = movil ? 60 : 26;
        const ins = el("g", { class: `insignia insignia-${tipoB}`, "aria-hidden": "true" }, [
          el("circle", { cx, cy, r: rToque, class: "insignia-toque" }),
          el("circle", { cx, cy, r: r0 }),
          el("text", { x: cx, y: cy + (movil ? 13 : 6), "text-anchor": "middle", text: signo }),
          el("title", { text: `${nombre}: ${frase}` }),
        ]);
        const explicar = () => seleccionar(id, { ruta: id, tipo: nombre, frase });
        ins.addEventListener("click", (e) => { e.stopPropagation(); if (!arrastrado) explicar(); });
        g.appendChild(ins);
      }
    }
    const info = { def, g, x: def.x, y: def.y, w, h, familia, tipo, forma: chip ? "chip" : forma, chip, insignia: conInsignia };
    nodos.set(id, info);
    return info;
  }

  // Pie "+N rutas mas" para una familia (chip o nodo ancla).
  function pieFamilia(familia, x, y) {
    const fam = modelo.familias.find((x2) => x2.id === familia);
    const extra = filasFamilia(familia).length;
    const abierta = estado.expandidas.has(familia);
    const texto = extra ? (abierta ? "Ocultar lista" : `+${extra} rutas más`) : "Sin rutas adicionales";
    const pie = el("g", { class: "fam-mas", tabindex: extra ? "0" : "-1", role: "button", "data-fam": familia, "aria-label": `${extra} rutas más de ${fam.nombre}`, ...datosTip(`${fam.nombre}: ${fam.rutas.length} rutas`, extra ? `${extra} rutas fuera del mapa` : "Todas sus rutas están en el mapa") }, [
      el("text", { x: 0, y: 0, "text-anchor": "middle", class: "fam-mas-txt", text: texto }),
    ]);
    pie.setAttribute("transform", `translate(${x} ${y})`);
    capaNodos.appendChild(pie);
    const anchoPie = texto.length * (estado.movil ? 22 : 10.5) + 14;
    pies.push({ fam: familia, x, y, w: anchoPie, h: estado.movil ? 46 : 26 });
    if (extra) {
      pie.addEventListener("click", () => alternarExpansion(familia));
      pie.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); alternarExpansion(familia); } });
    }
  }

  function filasFamilia(familia) {
    const enMapa = new Set(escenaActual.nodos.map((n) => n.id));
    return modelo.familias.find((f) => f.id === familia).rutas.filter((id) => !enMapa.has(id));
  }

  // ----- Lista de rutas de una familia, dibujada junto a su pie -----
  // Columna de chips: se prueban cuatro posiciones (derecha, izquierda, abajo, arriba) y se
  // baja la columna hasta que no pise ningun nodo, pie, rotulo ni otra lista.
  function obstaculosCaja() {
    const out = [];
    for (const info of nodos.values()) {
      if (info.g.style.display === "none") continue;
      out.push({ x: info.x, y: info.y, w: info.w + 2 * MARGEN_OBST, h: info.h + 2 * MARGEN_OBST });
    }
    for (const p of pies) out.push({ x: p.x, y: p.y, w: p.w + 2 * MARGEN_OBST, h: p.h + 2 * MARGEN_OBST });
    for (const z of zonasTexto) out.push(z);
    return out;
  }

  function choca(r, obst) {
    return obst.some((o) => r.x0 < o.x + o.w / 2 && r.x1 > o.x - o.w / 2 && r.y0 < o.y + o.h / 2 && r.y1 > o.y - o.h / 2);
  }

  function colocarLista(fam) {
    const pie = pies.find((p) => p.fam === fam);
    if (!pie || estado.familiasOff.has(fam)) return;
    const movil = estado.movil;
    const rutas = filasFamilia(fam).slice(0, movil ? 6 : 10);
    if (!rutas.length) return;
    const cw = movil ? 340 : 236;
    const ch = movil ? 56 : 32;
    const sep = movil ? 8 : 6;
    const alto = rutas.length * (ch + sep) - sep;
    const obst = obstaculosCaja();
    const cands = [];
    for (let s = 0; s < 40; s++) {
      const d = s * 20;
      cands.push({ cx: pie.x + pie.w / 2 + 14 + cw / 2, y0: pie.y - alto / 2 + d });
      cands.push({ cx: pie.x - pie.w / 2 - 14 - cw / 2, y0: pie.y - alto / 2 + d });
      cands.push({ cx: pie.x, y0: pie.y + pie.h / 2 + 14 + d });
      cands.push({ cx: pie.x, y0: pie.y - pie.h / 2 - 14 - alto - d });
    }
    let mejor = null;
    for (const c of cands) {
      const rects = rutas.map((_, i) => ({ x0: c.cx - cw / 2, x1: c.cx + cw / 2, y0: c.y0 + i * (ch + sep), y1: c.y0 + i * (ch + sep) + ch }));
      const n = rects.filter((r) => choca(r, obst)).length;
      if (n === 0) { mejor = { c, rects }; break; }
      if (!mejor || n < mejor.n) mejor = { c, rects, n };
    }
    const grupo = el("g", { class: "lista-fam", "data-fam": fam, "aria-label": `Rutas de ${modelo.familias.find((f) => f.id === fam).nombre}` });
    rutas.forEach((id, i) => {
      const r = mejor.rects[i];
      const nombre = modelo.porId.get(id).nombre;
      const corto = nombre.length > (movil ? 16 : 24) ? nombre.slice(0, movil ? 15 : 23) + "…" : nombre;
      const cy = (r.y0 + r.y1) / 2;
      // Nombre completo en el rotulo (el chip lo abrevia si no cabe)
      const dt = datosTip(nombre, `${modelo.familias.find((f) => f.id === fam).nombre} · Ver la ruta`);
      const item = el("g", { class: "chip-lista", tabindex: "0", role: "button", "data-ruta": id, "aria-label": `${nombre}. Ver la ruta`, ...dt }, [
        el("title", { text: nombre }),
        el("rect", { x: r.x0, y: r.y0, width: cw, height: ch, rx: ch / 2, class: "chip-lista-caja" }),
        el("text", { x: (r.x0 + r.x1) / 2, y: cy + (movil ? 15 : 6), "text-anchor": "middle", class: "chip-lista-txt", text: corto, ...dt }),
      ]);
      const elegir = () => alFueraMapa(id);
      item.addEventListener("click", elegir);
      item.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegir(); } });
      grupo.appendChild(item);
      // Los chips cuentan como obstaculos para las siguientes listas
      obst.push({ x: (r.x0 + r.x1) / 2, y: cy, w: cw + 2 * MARGEN_OBST, h: ch + 2 * MARGEN_OBST });
    });
    capaNodos.appendChild(grupo);
  }

  // ----- Aristas y pastillas -----
  const CLAVE = (a, b) => `${a}|${b}`;

  function esPrincipal(esc, de, a) {
    return esc.principal.some(([x, y]) => x === de && y === a);
  }

  // Posicion de una pastilla sobre el trazado: prueba fracciones a lo largo del trazo y elige la
  // primera que no pise nodos (con su circulo de Krebs), rotulos de zona ni otras pastillas, con un
  // margen de 6 unidades. Si el trazo es corto, la pastilla se separa perpendicularmente hasta 112.
  function ubicarPastilla(puntos, w, h, obst) {
    const n = puntos.length - 1;
    let mejor = null;
    let mejorN = Infinity;
    const m = MARGEN_OBST;
    for (const off of [0, -30, 30, -56, 56, -84, 84, -112, 112]) {
      for (const f of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82, 0.1, 0.9]) {
        const i = Math.round(f * n);
        const p = puntos[i];
        const a = puntos[Math.max(0, i - 1)];
        const b = puntos[Math.min(n, i + 1)];
        const tx = b.x - a.x;
        const ty = b.y - a.y;
        const len = Math.hypot(tx, ty) || 1;
        const q = { x: p.x - (ty / len) * off, y: p.y + (tx / len) * off };
        const r = { x0: q.x - w / 2 - m, x1: q.x + w / 2 + m, y0: q.y - h / 2 - m, y1: q.y + h / 2 + m };
        const k = obst.filter((o) => choca(r, [o])).length;
        if (k === 0) return q;
        if (k < mejorN) { mejorN = k; mejor = q; }
      }
    }
    return mejor;
  }

  function textoPastilla(p) {
    if (p.etiqueta) return p.etiqueta;
    if (p.tipo === "relacion" && p.principal && p.metabolito) {
      const m = p.metabolito.trim();
      return m.length > 18 ? m.slice(0, 17) + "…" : m;
    }
    return null;
  }

  function dibujarAristas(esc) {
    const placed = new Set(esc.nodos.map((n) => n.id).concat(esc.familias.map((f) => `fam-${f.id}`)));
    // Flujo solido explicito y relaciones entre nodos colocados
    const solidas = new Set(esc.flujo.map((f) => CLAVE(f.de, f.a)));
    const rel = modelo.relaciones.filter((e) => placed.has(e.de) && placed.has(e.a) && e.de !== e.a);
    const pendientes = [];
    for (const f of esc.flujo) {
      if (!nodos.has(f.de) || !nodos.has(f.a)) continue;
      pendientes.push({ de: f.de, a: f.a, tipo: "flujo", etiqueta: f.etiqueta, color: f.color, principal: true });
    }
    const vistos = new Set(solidas);
    // Enlaces 'extra' que son principales o traen metabolito propio (prevalecen sobre la relacion de datos)
    const extraPorClave = new Map((esc.extra || []).map((x) => [CLAVE(x.de, x.a), x]));
    for (const e of rel) {
      const k = CLAVE(e.de, e.a);
      if (vistos.has(k)) continue;
      vistos.add(k);
      const x = extraPorClave.get(k);
      pendientes.push({ de: e.de, a: e.a, tipo: "relacion", principal: esPrincipal(esc, e.de, e.a) || !!x?.principal, metabolito: x?.metabolito || e.metabolito });
    }
    for (const x of esc.extra || []) {
      const k = CLAVE(x.de, x.a);
      if (vistos.has(k) || !nodos.has(x.de) || !nodos.has(x.a)) continue;
      vistos.add(k);
      pendientes.push({ de: x.de, a: x.a, tipo: "relacion", principal: !!x.principal || esPrincipal(esc, x.de, x.a), metabolito: x.metabolito });
    }
    const pares = new Set(pendientes.map((p) => CLAVE(p.de, p.a)));
    const cajas = [...nodos.values()].map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h, forma: n.forma === "circulo" ? "circulo" : undefined }));
    const obstRutas = cajas.concat(zonasTexto, pies.map((p) => ({ x: p.x, y: p.y, w: p.w, h: p.h })));
    const ocupadas = [];
    for (const p of pendientes) {
      const A = nodos.get(p.de);
      const B = nodos.get(p.a);
      if (!A || !B) continue;
      // Pares en ambos sentidos: el segundo se curva hacia el lado contrario
      const inversa = pares.has(CLAVE(p.a, p.de));
      const desvio = inversa ? (p.de < p.a ? 46 : -46) : undefined;
      const geo = enrutar(A, B, obstRutas, { desvio });
      const clase = p.tipo === "flujo"
        ? `arista arista-flujo${p.color === "lipido" ? " arista-lipido" : ""}`
        : `arista arista-rel${p.principal ? " arista-clave" : ""}`;
      const g = el("g", { class: clase, "data-de": p.de, "data-a": p.a, "data-tipo": p.tipo });
      const marca = p.tipo === "relacion" ? "punta-rel" : p.color === "lipido" ? "punta-lipido" : "punta-flujo";
      g.appendChild(el("path", { d: geo.d, class: "trazo", "marker-end": `url(#${marca})` }));
      g.appendChild(el("path", { d: geo.d, class: "zona-clic", fill: "none", stroke: "transparent", "stroke-width": 16 }));
      const texto = textoPastilla(p);
      const movil = estado.movil;
      // En el movil no hay pastillas en reposo: el metabolito queda en el titulo de la flecha
      if (texto && !movil) {
        const pw = texto.length * (movil ? 22 : 10.5) + (movil ? 26 : 16);
        const ph = movil ? 56 : 26;
        const pos = ubicarPastilla(geo.puntos, pw, ph, obstRutas.concat(ocupadas));
        ocupadas.push({ x: pos.x, y: pos.y, w: pw, h: ph });
        // Metabolito completo en el rotulo; zona de toque >= 24 px (la pastilla puede ser menor a escala de vista general)
        const dt = p.tipo === "relacion" && p.metabolito ? datosTip(p.metabolito, "Metabolito de la conexión") : {};
        const ar = areaToque(pos.x - pw / 2, pos.y - ph / 2, pos.x + pw / 2, pos.y + ph / 2, estado.vista.k);
        const hijos = [
          el("rect", { x: pos.x - pw / 2, y: pos.y - ph / 2, width: pw, height: ph, rx: ph / 2, class: "pastilla-caja" }),
          el("text", { x: pos.x, y: pos.y + (movil ? 15 : 6), "text-anchor": "middle", class: "etq-arista", text: texto, ...dt }),
        ];
        if (dt["data-tip"]) hijos.push(el("rect", { ...ar, class: "tip-hit", ...dt }));
        const pg = el("g", { class: "pastilla", "data-x": pos.x, "data-y": pos.y }, hijos);
        g.appendChild(pg);
      }
      if (p.tipo === "relacion" && p.metabolito) g.appendChild(el("title", { text: p.metabolito }));
      capaAristas.appendChild(g);
      aristas.push({ de: p.de, a: p.a, tipo: p.tipo, g, principal: p.principal, geo });
    }
  }

  // Nombre accesible con el numero de conexiones de cada nodo
  function etiquetarConexiones() {
    for (const [id, info] of nodos) {
      const n = aristas.filter((a) => a.de === id || a.a === id).length;
      const fam = info.familia && !info.chip ? `. Familia: ${modelo.familias.find((f) => f.id === info.familia).nombre}` : "";
      const cuenta = `${n} ${n === 1 ? "conexión" : "conexiones"}`;
      info.g.setAttribute("aria-label", `${info.def.etiqueta}${fam}. ${cuenta}`);
    }
  }

  // Un arista se ve en reposo si es flujo, principal, o si toca el nodo seleccionado o el que tiene el raton.
  function aristaVisible(a) {
    const A = nodos.get(a.de);
    const B = nodos.get(a.a);
    if (!A || !B) return false;
    if (A.g.style.display === "none" || B.g.style.display === "none") return false;
    if (a.tipo === "flujo" || a.principal) return true;
    const foco = estado.sel || estado.hover;
    return !!foco && (a.de === foco || a.a === foco);
  }

  // ----- Familias y pintado completo de la escena actual -----
  // Escena activa: la variante de movil cuando el lienzo es estrecho
  function escenaDe(id) {
    return (estado.movil ? ESCENAS_MOVIL : ESCENAS)[id];
  }

  // Modo cadenas: las rutas las dibuja la capa de cadenas; aqui solo quedan los complejos (estructuras).
  function soloEstructuras(esc) {
    const ids = new Set(esc.nodos.filter((n) => n.tipo === "estructura").map((n) => n.id));
    const par = (p) => ids.has(p.de) && ids.has(p.a);
    const parLista = (p) => ids.has(p[0]) && ids.has(p[1]);
    return {
      ...esc,
      familias: [],
      nodos: esc.nodos.filter((n) => n.tipo === "estructura"),
      flujo: (esc.flujo || []).filter(par),
      extra: (esc.extra || []).filter(par),
      principal: (esc.principal || []).filter(parLista),
    };
  }

  function refrescarCadenas() {
    if (!cadenas) return;
    const { w, h } = tamano();
    cadenas.setFamilias(estado.familiasOff);
    cadenas.setCapas(estado.capas);
    cadenas.setEscena(estado.escena);
    cadenas.actualizar(estado.vista, w, h);
  }

  function pintar() {
    aplicarModo();
    const esc0 = escenaDe(estado.escena);
    // En modo cadenas (ya montadas, o previstas: zonas) solo quedan los complejos; las rutas las dibuja la capa de cadenas
    const esc = cadenas || zonas ? soloEstructuras(esc0) : esc0;
    escenaActual = esc0;
    limpiar();
    dibujarFondo(esc0);
    const bajo = estado.movil ? 34 : 22;
    for (const f of esc.familias) {
      const fam = modelo.familias.find((x) => x.id === f.id);
      const info = crearNodo({ id: `fam-${f.id}`, tipo: "familia", x: f.x, y: f.y, comp: "", etiqueta: fam.nombre }, { familia: f.id, chip: true });
      info.g.classList.add("chip-familia");
      info.g.setAttribute("data-fam", f.id);
      info.g.setAttribute("aria-label", `Familia ${fam.nombre}: alternar rutas más`);
      info.g.addEventListener("click", () => alternarExpansion(f.id));
      info.g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); alternarExpansion(f.id); } });
      pieFamilia(f.id, f.x, f.y + info.h / 2 + bajo);
    }
    for (const n of esc.nodos) {
      const fam = n.tipo === "estructura" ? null : (modelo.porId.get(n.id)?.familia || "energia");
      const info = crearNodo({ ...n }, { familia: fam });
      info.g.addEventListener("click", () => { if (!arrastrado) seleccionar(n.id, null); });
      info.g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); seleccionar(n.id, null); } });
      info.g.addEventListener("pointerenter", () => { estado.hover = n.id; actualizarAristas(); });
      info.g.addEventListener("pointerleave", () => { if (estado.hover === n.id) { estado.hover = null; actualizarAristas(); } });
      if (n.tipo === "ruta") info.g.setAttribute("data-tipo", "ruta");
      if (n.masDe) pieFamilia(n.masDe, n.x, n.y + info.h / 2 + bajo);
    }
    if (estado.movil) separarNodos(esc);
    // Los pies "+N rutas mas" van por encima de las zonas tactiles de los nodos vecinos
    for (const p of capaNodos.querySelectorAll(".fam-mas")) capaNodos.appendChild(p);
    for (const fam of estado.expandidas) colocarLista(fam);
    dibujarAristas(esc);
    etiquetarConexiones();
    aplicarFiltros();
    if (estado.sel && nodos.has(estado.sel)) resaltar(estado.sel);
    else quitarResaltado();
    pintarBase();
  }

  // Movil: empuja los rotulos que se pisan hasta que no haya solapes (separacion de 14 unidades).
  // Los chips de familia y los nodos con pie "+N rutas" no se mueven: su pie va anclado a ellos.
  // Huella de cada caja para la separacion: las insignias (+ / -) sobresalen 44 unidades por encima.
  // Separacion minima entre huellas: GAP unidades (22 unidades = 6 px con la escena encajada en el movil).
  const GAP_MOVIL = 22;
  // La banda de insignias llega hasta el area de toque (60 unidades sobre el centro de la insignia)
  const BANDA_INSIGNIA = 82;
  const huella = (i) => ({
    l: i.x - i.w / 2,
    r: i.x + i.w / 2,
    t: i.y - i.h / 2 - (i.insignia ? BANDA_INSIGNIA : 0),
    b: i.y + i.h / 2,
  });

  function separarNodos(esc) {
    const visibles = [...nodos.values()].filter((i) => i.g.style.display !== "none");
    const movibles = new Set(visibles.filter((i) => !i.chip && !i.def.masDe));
    // Los pies "+N rutas mas" son fijos: los nodos se apartan de ellos (y de sus insignias)
    const fijosPie = pies.map((p) => ({ l: p.x - p.w / 2, r: p.x + p.w / 2, t: p.y - p.h / 2, b: p.y + p.h / 2 }));
    for (let it = 0; it < 800; it++) {
      let hay = false;
      for (const a of visibles) {
        if (!movibles.has(a)) continue;
        for (const P of fijosPie) {
          const A = huella(a);
          const ox = Math.min(A.r, P.r) - Math.max(A.l, P.l) + GAP_MOVIL;
          const oy = Math.min(A.b, P.b) - Math.max(A.t, P.t) + GAP_MOVIL;
          if (ox <= 0 || oy <= 0) continue;
          hay = true;
          if (ox < oy) a.x += ((A.l + A.r) >= (P.l + P.r) ? 1 : -1) * ox;
          else a.y += ((A.t + A.b) >= (P.t + P.b) ? 1 : -1) * oy;
        }
        for (const b of visibles) {
          if (b === a) continue;
          const A = huella(a);
          const B = huella(b);
          // Penetracion en cada eje, contando el hueco minimo
          const ox = Math.min(A.r, B.r) - Math.max(A.l, B.l) + GAP_MOVIL;
          const oy = Math.min(A.b, B.b) - Math.max(A.t, B.t) + GAP_MOVIL;
          if (ox <= 0 || oy <= 0) continue;
          hay = true;
          const pesoA = movibles.has(b) ? 0.5 : 1;   // si b es fijo, a se aparta entero
          if (ox < oy) {
            const s = (A.l + A.r) >= (B.l + B.r) ? 1 : -1;
            a.x += s * ox * pesoA;
            if (pesoA < 1) b.x -= s * ox * 0.5;
          } else {
            const s = (A.t + A.b) >= (B.t + B.b) ? 1 : -1;
            a.y += s * oy * pesoA;
            if (pesoA < 1) b.y -= s * oy * 0.5;
          }
        }
        const sup = a.insignia ? BANDA_INSIGNIA : 0;
        a.x = Math.min(esc.ancho - a.w / 2 - 20, Math.max(a.w / 2 + 20, a.x));
        a.y = Math.min(esc.alto - a.h / 2 - 20, Math.max(a.h / 2 + 20 + sup, a.y));
      }
      if (!hay) break;
    }
    for (const info of visibles) {
      if (!movibles.has(info)) continue;
      info.g.setAttribute("transform", `translate(${info.x} ${info.y})`);
    }
  }

  function alternarExpansion(fam) {
    if (estado.expandidas.has(fam)) estado.expandidas.delete(fam);
    else estado.expandidas.add(fam);
    pintar();
    alCambiar(resumen());
  }

  // ----- Filtros (familias, capas, tejido) -----
  function esVisibleNodo(info) {
    if (info.familia && estado.familiasOff.has(info.familia) && info.tipo !== "estructura") return false;
    if (info.tipo === "estructura" && estado.familiasOff.has("energia")) return false;
    const comp = info.def.comp;
    if (COMP_OCULTA.mitocondriales.has(comp) && estado.capas.mitocondriales === false) return false;
    if (COMP_OCULTA.citoplasmaticas.has(comp) && estado.capas.citoplasmaticas === false) return false;
    return true;
  }

  function aplicarFiltros() {
    for (const [id, info] of nodos) {
      const vis = esVisibleNodo(info);
      info.g.style.display = vis ? "" : "none";
      info.g.classList.toggle("oculto-capa", !vis);
      if (info.tipo === "familia") info.g.style.display = estado.familiasOff.has(id.slice(4)) ? "none" : "";
      info.g.querySelectorAll(".insignia").forEach((c) => { c.style.display = estado.capas.regulacion ? "" : "none"; });
      const tejidoOk = !estado.tejido || tejidoDe(info.def.id).includes(estado.tejido);
      info.g.classList.toggle("fuera-tejido", !!estado.tejido && !tejidoOk && info.tipo !== "familia");
    }
    for (const p of capaNodos.querySelectorAll(".fam-mas")) {
      const f = p.getAttribute("data-fam");
      p.style.display = estado.familiasOff.has(f) ? "none" : "";
    }
    for (const l of capaNodos.querySelectorAll(".lista-fam")) {
      l.style.display = estado.familiasOff.has(l.getAttribute("data-fam")) ? "none" : "";
    }
    const zonas = capaFondo.querySelectorAll(".zona-mem");
    zonas.forEach((z) => { z.style.display = estado.capas.membranas ? "" : "none"; });
    actualizarAristas();
  }

  function actualizarAristas() {
    for (const a of aristas) {
      a.g.style.display = aristaVisible(a) ? "" : "none";
    }
    if (estado.sel) resaltar(estado.sel);
    else quitarResaltado();
    if (mundo) aplicarPastillas();
  }

  function tejidoDe(id) {
    const r = modelo.porId.get(id);
    if (!r) return [];
    const txt = `${r.localizacion} ${r.nombre}`.toLowerCase();
    const out = [];
    if (/hígado|higado/.test(txt)) out.push("Hígado");
    if (/corazón|corazon|miocardi/.test(txt)) out.push("Corazón");
    if (/músculo|musculo/.test(txt)) out.push("Músculo");
    if (/tejido adiposo|adipocit/.test(txt)) out.push("Tejido adiposo");
    return out;
  }

  // ----- Seleccion y resaltado de conexiones -----
  function resaltar(id) {
    const incidentes = aristas.filter((a) => (a.de === id || a.a === id) && nodos.get(a.de)?.g.style.display !== "none" && nodos.get(a.a)?.g.style.display !== "none");
    const conectados = new Set([id]);
    for (const a of incidentes) { conectados.add(a.de); conectados.add(a.a); }
    for (const [k, info] of nodos) {
      info.g.classList.toggle("dim", !conectados.has(k));
      info.g.classList.toggle("sel", k === id);
    }
    for (const a of aristas) {
      const inc = a.de === id || a.a === id;
      a.g.classList.toggle("hi", inc && a.g.style.display !== "none");
      a.g.classList.toggle("dim", !inc);
    }
  }

  function quitarResaltado() {
    for (const info of nodos.values()) { info.g.classList.remove("dim", "sel"); }
    for (const a of aristas) a.g.classList.remove("hi", "dim");
  }

  // Seleccion solo por accion explicita (clic, Enter o eleccion en busqueda/menu). Seleccionar una cadena
  // NO mueve la camara (la ventana de la ruta se abre aparte). Los nodos del nivel 2 se centran si estan fuera.
  function seleccionar(id, explicacion = null) {
    estado.sel = id;
    estado.explicacion = explicacion;
    if (cadenas) cadenas.seleccionar(id);
    actualizarAristas();
    alCambiar(resumen());
    const esCadena = !!(id && cadenas && cadenas.objetivo && cadenas.objetivo(id));
    if (id && !esCadena) centrarEn(id);
  }

  // Quita la seleccion. Con restaurar (Esc) vuelve a la vista previa a la seleccion.
  function limpiarSeleccion(restaurar = false) {
    const previa = estado.camaraPrevia;
    if (!estado.sel && !estado.explicacion) return;
    estado.sel = null;
    estado.explicacion = null;
    estado.camaraPrevia = null;
    if (cadenas) cadenas.seleccionar(null);
    actualizarAristas();
    alCambiar(resumen());
    if (restaurar && previa) volarA(previa.cx, previa.cy, previa.k, 400);
  }

  function conexionesDibujadas(id) {
    return aristas.filter((a) => (a.de === id || a.a === id) && a.g.style.display !== "none").map((a) => ({ de: a.de, a: a.a, tipo: a.tipo }));
  }

  // ----- Camara: pan y zoom -----
  // Vista con la que se dibujaron el mundo y las cadenas (base). Durante un gesto el lienzo entero (svg)
  // y la capa de imagenes se escalan y desplazan desde esa base con una transformacion CSS: el navegador
  // compone la capa sin repintar el mundo ni las cadenas (un cuadro = una transformacion). Si el nivel de
  // detalle cambia o la vista sale de la zona dibujada, se redibuja en el siguiente cuadro (una vez como mucho).
  // Al asentarse (120 ms sin eventos) se redibuja con la vista final (pintarBase).
  let vistaBase = null;
  let cuadroRedibujo = 0;
  const capaMol = svg.parentElement ? svg.parentElement.querySelector(".capa-mol") : null;
  function pintarBase() {
    if (!mundo) return;
    const v = estado.vista;
    if (cuadroRedibujo) { cancelAnimationFrame(cuadroRedibujo); cuadroRedibujo = 0; }
    svg.style.transform = "";
    if (capaMol) capaMol.style.transform = "";
    mundo.setAttribute("transform", `matrix(${v.k} 0 0 ${v.k} ${v.tx} ${v.ty})`);
    // Rotulos del arte (zonas, organulos, pildora): se desvanecen al acercarse (CSS usa --zr)
    const zr = kMin > 0 ? v.k / kMin : 1;
    const cerca = zr > 2.2;
    if (svg.dataset.zr !== zr.toFixed(2)) { svg.dataset.zr = zr.toFixed(2); svg.style.setProperty("--zr", svg.dataset.zr); }
    if (svg.classList.contains("zoom-cerca") !== cerca) svg.classList.toggle("zoom-cerca", cerca);
    // Arte de fondo: al acercarse se desvanece (sin saturar el lienzo con un color plano) y deja de desenfocarse
    const profundo = zr > 4;
    if (svg.classList.contains("zoom-profundo") !== profundo) svg.classList.toggle("zoom-profundo", profundo);
    const fondo = Math.max(0.18, Math.min(1, 1 - (zr - 2) * 0.3));
    if (capaFondo && capaFondo.dataset.op !== fondo.toFixed(2)) { capaFondo.dataset.op = fondo.toFixed(2); capaFondo.style.opacity = capaFondo.dataset.op; }
    if (cadenas) refrescarCadenas();
    vistaBase = { k: v.k, tx: v.tx, ty: v.ty, tier: cadenas ? cadenas.nivelPara(v.k) : 0 };
    aplicarPastillas();
  }

  function aplicarVista(avisar = true) {
    const v = estado.vista;
    if (!mundo) return;
    if (cadenas && cadenas.gesto()) {
      if (!vistaBase) pintarBase();
      const s = v.k / vistaBase.k;
      const ox = v.tx - s * vistaBase.tx, oy = v.ty - s * vistaBase.ty;
      const t = `matrix(${s} 0 0 ${s} ${ox} ${oy})`;
      svg.style.transform = t;
      if (capaMol) capaMol.style.transform = t;
      const { w, h } = tamano();
      const m = cadenas.margenCobertura(w, h);
      const cubre = -ox / s >= -m && (w - ox) / s <= w + m && -oy / s >= -m && (h - oy) / s <= h + m;
      if ((!cubre || cadenas.nivelPara(v.k) !== vistaBase.tier) && !cuadroRedibujo) {
        cuadroRedibujo = requestAnimationFrame(() => { cuadroRedibujo = 0; pintarBase(); });
      }
      return;   // durante un gesto no se actualizan paneles ni miniatura (se hace al asentarse)
    }
    pintarBase();
    if (avisar) alCambiar(resumen());
  }

  // Pastillas de metabolito de la capa de estructuras: en reposo solo en nivel 2+ y a <= 200 px del centro;
  // las de la arista seleccionada siempre.
  function aplicarPastillas() {
    if (cadenas && cadenas.estado().gesto) return;   // durante un gesto no se tocan (se hace al asentarse)
    const v = estado.vista;
    const { w, h } = tamano();
    const nivel2 = v.k >= 2.0;   // umbral de las pastillas de la escena mitocondrial (antes LOD_UMBRAL)
    for (const pg of capaAristas.querySelectorAll("g.pastilla")) {
      const hi = pg.parentNode?.classList.contains("hi");
      const sx = Number(pg.dataset.x) * v.k + v.tx - w / 2;
      const sy = Number(pg.dataset.y) * v.k + v.ty - h / 2;
      const ver = hi || (nivel2 && Math.hypot(sx, sy) <= 200);
      pg.style.display = ver ? "" : "none";
    }
  }

  // Vuelo animado de la camara a (cx, cy) con escala k. Con movimiento reducido salta.
  let vueloId = 0;
  function volarA(cx, cy, k, ms = 650) {
    const { w, h } = tamano();
    const v = estado.vista;
    const kk = Math.max(kMin, Math.min(kMax(), k));
    const destino = { k: kk, tx: w / 2 - cx * kk, ty: h / 2 - cy * kk };
    const id = ++vueloId;
    paraCamara();
    marcarManual();
    const reducido = movimientoReducido();
    if (reducido || ms <= 0 || typeof requestAnimationFrame !== "function") {
      Object.assign(v, destino);
      aplicarVista();
      return;
    }
    const origen = { ...v };
    const t0 = performance.now();
    const paso = (t) => {
      if (id !== vueloId) return;
      const u = Math.min(1, (t - t0) / ms);
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      v.k = origen.k + (destino.k - origen.k) * e;
      v.tx = origen.tx + (destino.tx - origen.tx) * e;
      v.ty = origen.ty + (destino.ty - origen.ty) * e;
      gestoActivo();
      aplicarVista(u >= 1);
      if (u < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }

  function marcarManual() { estado.manual = true; }

  function ajustarA(k, cx, cy) {
    const { w, h } = tamano();
    const v = estado.vista;
    v.k = Math.max(kMin, Math.min(kMax(), k));
    v.tx = w / 2 - cx * v.k;
    v.ty = h / 2 - cy * v.k;
    aplicarVista();
  }

  // Vista inicial. Escritorio: la escena encajada, con k >= K_LEGIBLE (texto >= 12 px).
  // Movil: la escena entera (celula o membrana) encajada, sin minimo de zoom; el texto va
  // en 42 unidades para quedar en ~12,5 px.
  function escenaInicial() {
    aplicarModo();
    const esc = escenaDe(estado.escena);
    const { w, h } = tamano();
    // Marco que incluye el arte: en el nivel 2 la membrana y la matriz sobresalen 20 y 40 unidades
    // (en el nivel 1 incluye el halo de la celula, 22 unidades a cada lado)
    // Nivel 1: la celula y, debajo, la banda exterior (sangre y tejidos) con sus cadenas
    const yIni = esc.nivel === 1 ? esc.celula.y - 22 : 0;
    const yAlto = esc.nivel === 1 ? (esc.area && esc.area.bandaY !== undefined ? esc.area.h - 8 : esc.celula.y + esc.celula.h + 22) : 0;
    const marco = esc.nivel === 1
      ? { ancho: esc.celula.w + 44, alto: yAlto - yIni, cx: esc.celula.x + esc.celula.w / 2, cy: (yIni + yAlto) / 2 }
      // cy se sube 40 unidades: la escena baja y deja libre el borde superior (barra de tejidos)
      : { ancho: esc.ancho + 40, alto: esc.alto + 40 - (esc.membranas.externa - 160), cx: esc.ancho / 2, cy: (esc.membranas.externa - 160 + esc.alto + 40) / 2 - 40 };
    const { ancho, alto, cx, cy } = marco;
    const encaje = Math.min(w / ancho, h / alto) * 0.96;
    // Vista inicial = minimo de zoom = la celula entera encajada; el maximo es ZOOM_MAX_REL veces ese encaje
    kMin = encaje;
    ajustarA(encaje, cx, cy);
  }
  function kMax() { return kMin * ZOOM_MAX_REL; }

  // Relacion de zoom respecto al encaje (x1 = vista inicial); la usa el indicador
  const relZoom = (k) => (kMin > 0 ? k / kMin : 1);

  function verTodo() { escenaInicial(); }

  function centrarEn(id) {
    const info = nodos.get(id);
    if (!info) return;
    const v = estado.vista;
    const { w, h } = tamano();
    const sx = info.x * v.k + v.tx;
    const sy = info.y * v.k + v.ty;
    const margen = 40;
    if (sx < margen || sx > w - margen || sy < margen || sy > h - margen) {
      v.tx = w / 2 - info.x * v.k;
      v.ty = h / 2 - info.y * v.k;
      aplicarVista();
    }
  }

  // Camara con inercia: los gestos fijan un destino (cam.destino) y un easing por fotograma lo alcanza
  // (~150 ms). El destino se acota: al menos un 25 % del recinto celular queda visible.
  const cam = { destino: null, raf: 0, ultimaRueda: 0 };
  // Una sola consulta de medios (su valor 'matches' se actualiza solo): no se crea una en cada cuadro del zoom
  const mqReducido = typeof matchMedia !== "undefined" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  const movimientoReducido = () => !!mqReducido && mqReducido.matches;
  function recinto() {
    const esc = escenaDe(estado.escena);
    return esc.nivel === 1
      ? { x0: esc.celula.x, y0: esc.celula.y, x1: esc.celula.x + esc.celula.w, y1: esc.celula.y + esc.celula.h }
      : { x0: 0, y0: 0, x1: esc.ancho, y1: esc.alto };
  }
  function acotar(d) {
    const { w, h } = tamano();
    const r = recinto();
    const lo = (ancho, x0, k) => 0.25 * ancho - x0 * k;   // tx minimo: el recinto no sale por la izquierda
    d.tx = Math.min(Math.max(d.tx, lo(w, r.x1, d.k)), 0.75 * w - r.x0 * d.k);
    d.ty = Math.min(Math.max(d.ty, lo(h, r.y1, d.k)), 0.75 * h - r.y0 * d.k);
    return d;
  }
  function arrancar() { if (!cam.raf) cam.raf = requestAnimationFrame(paso); }
  function paso() {
    cam.raf = 0;
    const d = cam.destino;
    if (!d) return;
    const v = estado.vista;
    const f = movimientoReducido() ? 1 : 0.35;
    v.k += (d.k - v.k) * f;
    v.tx += (d.tx - v.tx) * f;
    v.ty += (d.ty - v.ty) * f;
    const fin = Math.abs(d.k - v.k) < d.k * 1e-3 && Math.abs(d.tx - v.tx) < 0.5 && Math.abs(d.ty - v.ty) < 0.5;
    if (fin) { Object.assign(v, d); cam.destino = null; }
    gestoActivo();
    aplicarVista(fin);
    if (!fin) cam.raf = requestAnimationFrame(paso);
  }
  function paraCamara() { cam.destino = null; cancelAnimationFrame(cam.raf); cam.raf = 0; }
  // Destino de zoom con ancla en pantalla (px, py): el punto del mundo bajo el ancla no se mueve
  function apuntar(nk, px, py) {
    marcarManual();
    vueloId++;
    const base = cam.destino || estado.vista;
    nk = Math.max(kMin, Math.min(kMax(), nk));
    const f = nk / base.k;
    cam.destino = acotar({ k: nk, tx: px - (px - base.tx) * f, ty: py - (py - base.ty) * f });
    arrancar();
  }
  // Zoom por factor respecto del destino actual (ancla por defecto: centro del lienzo)
  function zoom(factor, cx, cy) {
    const { w, h } = tamano();
    const base = cam.destino || estado.vista;
    apuntar(base.k * factor, cx ?? w / 2, cy ?? h / 2);
  }

  function pan(dx, dy) {
    const base = cam.destino || estado.vista;
    marcarManual();
    vueloId++;
    cam.destino = acotar({ k: base.k, tx: base.tx + dx, ty: base.ty + dy });
    arrancar();
  }
  // Vista actual como centro del mundo y escala (para volver a ella con Esc)
  function camaraActual() {
    const { w, h } = tamano();
    const v = estado.vista;
    return { cx: (w / 2 - v.tx) / v.k, cy: (h / 2 - v.ty) / v.k, k: v.k };
  }

  // Gesto (rueda, pinza, arrastre): la capa de cadenas pasa a modo reducido; al asentarse (120 ms sin
  // eventos) se dibuja completa. Los nodos del mapa y las aristas no cambian durante el gesto.
  let finGesto = 0;
  function gestoActivo() {
    if (!cadenas || !mundo) return;
    if (!mundo.classList.contains("gesto-mundo")) mundo.classList.add("gesto-mundo");
    cadenas.setGesto(true);
    svg.classList.add("en-gesto");
    clearTimeout(finGesto);
    finGesto = setTimeout(() => {
      mundo.classList.remove("gesto-mundo");
      cadenas.setGesto(false);
      svg.classList.remove("en-gesto");
      pintarBase();                                              // dibujo completo de mundo y cadenas (al asentarse)
      setTimeout(() => { aplicarPastillas(); alCambiar(resumen()); }, 0);   // paneles, en otra tarea
    }, 120);
  }
  const punteros = new Map();
  let pinza = null;
  svg.addEventListener("pointerdown", (e) => {
    marcarManual();
    vueloId++;
    paraCamara();
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    arrastrado = false;
    if (punteros.size === 2) {
      const [a, b] = [...punteros.values()];
      pinza = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: estado.vista.k };
    }
  });
  svg.addEventListener("pointermove", (e) => {
    const p = punteros.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 6) arrastrado = true;
    gestoActivo();
    if (punteros.size === 2 && pinza) {
      const [a, b] = [...punteros.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const rect = tamano();   // en cache: el svg puede llevar la transformacion del gesto
      const cx = (a.x + b.x) / 2 - rect.left;
      const cy = (a.y + b.y) / 2 - rect.top;
      const nk = Math.max(kMin, Math.min(kMax(), pinza.k * (d / pinza.d)));
      const v = estado.vista;
      const f = nk / v.k;
      v.tx = cx - (cx - v.tx) * f;
      v.ty = cy - (cy - v.ty) * f;
      v.k = nk;
      aplicarVista();
    } else if (punteros.size === 1 && arrastrado) {
      estado.vista.tx += dx;
      estado.vista.ty += dy;
      aplicarVista();
    }
  });
  const fin = (e) => {
    punteros.delete(e.pointerId);
    if (punteros.size < 2) pinza = null;
    setTimeout(() => { arrastrado = punteros.size > 0 ? arrastrado : false; }, 0);
  };
  svg.addEventListener("pointerup", fin);
  svg.addEventListener("pointercancel", fin);
  // Rueda: factor proporcional a deltaY (exp(-deltaY * 0,0015)), acotado por evento a 0,8-1,25.
  // Scroll continuo (eventos a menos de 120 ms) acelera el paso, para recorrer el rango deprisa.
  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    gestoActivo();
    const ahora = performance.now();
    const rapido = ahora - cam.ultimaRueda < 120;
    cam.ultimaRueda = ahora;
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    const factor = Math.min(1.25, Math.max(0.8, Math.exp(-dy * (rapido ? 1.6 : 1) * FACTOR_RUEDA)));
    const rect = tamano();   // en cache (sin forzar disposicion en cada rueda)
    zoom(factor, e.clientX - rect.left, e.clientY - rect.top);
  }, { passive: false });
  // Doble clic (o doble toque): zoom 2x en ese punto (no es un vuelo)
  svg.addEventListener("dblclick", (e) => {
    const rect = tamano();
    zoom(2, e.clientX - rect.left, e.clientY - rect.top);
  });
  svg.addEventListener("click", (e) => {
    if (e.target === svg || e.target.closest?.(".capa-fondo")) {
      if (!arrastrado && estado.sel) limpiarSeleccion();
    }
  });
  // Teclado en el lienzo: flechas desplazan la vista; Escape quita la seleccion
  svg.addEventListener("keydown", (e) => {
    const paso = 48;
    if (e.key === "ArrowLeft") { e.preventDefault(); pan(paso, 0); }
    else if (e.key === "ArrowRight") { e.preventDefault(); pan(-paso, 0); }
    else if (e.key === "ArrowUp") { e.preventDefault(); pan(0, paso); }
    else if (e.key === "ArrowDown") { e.preventDefault(); pan(0, -paso); }
    else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoom(1.5); }
    else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoom(1 / 1.5); }
    else if (e.key === "0" || e.key === "Home") { e.preventDefault(); paraCamara(); escenaInicial(); }
    else if (e.key === "Escape") { limpiarSeleccion(true); }
  });

  // ----- Escenas -----
  function irA(escena) {
    estado.escena = escena;
    estado.sel = null;
    estado.explicacion = null;
    estado.hover = null;
    estado.manual = false;
    if (cadenas) cadenas.seleccionar(null);   // la capa de cadenas no conserva el foco de la escena anterior
    pintar();
    alCambiar(resumen());
    escenaInicial();
  }

  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => {
      const cambio = aplicarModo();
      if (cambio && mundo) pintar();
      if (!estado.manual && mundo) escenaInicial();
    }).observe(svg);
  }

  // ----- Miniatura real: escena reducida con cajas de nodos y rectangulo de vista -----
  function pintarMiniatura(miniSvg) {
    const esc = escenaDe(estado.escena);
    const ancho = esc.nivel === 1 ? esc.celula.w + 40 : esc.ancho;
    const alto = esc.nivel === 1 ? esc.celula.h + 40 : esc.alto;
    const x0 = esc.nivel === 1 ? esc.celula.x - 20 : 0;
    const y0 = esc.nivel === 1 ? esc.celula.y - 20 : 0;
    miniSvg.setAttribute("viewBox", `${x0} ${y0} ${ancho} ${alto}`);
    miniSvg.replaceChildren();
    const hijos = [];
    if (esc.nivel === 1) {
      hijos.push(el("rect", { x: esc.celula.x, y: esc.celula.y, width: esc.celula.w, height: esc.celula.h, rx: esc.celula.rx, class: "mini-celula" }));
      hijos.push(el("ellipse", { cx: esc.mitocondria.x, cy: esc.mitocondria.y, rx: esc.mitocondria.rx, ry: esc.mitocondria.ry, class: "mini-mito" }));
    } else {
      hijos.push(el("rect", { x: 0, y: 0, width: esc.ancho, height: esc.alto, class: "mini-celula" }));
      hijos.push(el("rect", { x: 0, y: esc.membranas.externa, width: esc.ancho, height: esc.membranas.interna - esc.membranas.externa, class: "mini-mito" }));
    }
    for (const [, info] of nodos) {
      if (info.g.style.display === "none") continue;
      hijos.push(el("rect", { x: info.x - info.w / 2, y: info.y - info.h / 2, width: info.w, height: info.h, rx: 10, class: info.tipo === "familia" ? "mini-fam" : info.tipo === "estructura" ? "mini-est" : "mini-ruta", style: info.familia ? `fill:${modelo.colorDe(info.familia)}` : undefined }));
    }
    const v = estado.vista;
    const { w, h } = tamano();
    const vx = -v.tx / v.k;
    const vy = -v.ty / v.k;
    hijos.push(el("rect", { x: vx, y: vy, width: w / v.k, height: h / v.k, class: "mini-vista" }));
    miniSvg.append(...hijos);
    return hijos.length;
  }

  function resumen() {
    const esc = ESCENAS[estado.escena];
    return {
      cadenas: cadenas ? cadenas.resumen() : null,
      escena: estado.escena,
      nivel: esc.nivel,
      sel: estado.sel,
      vista: { ...estado.vista },
      kMin,
      kMax: kMax(),
      zoomRel: relZoom(estado.vista.k),
      movil: estado.movil,
      conexiones: estado.sel ? conexionesDibujadas(estado.sel) : [],
      familiasOff: [...estado.familiasOff],
      capas: { ...estado.capas },
      tejido: estado.tejido,
      expandidas: [...estado.expandidas],
      explicacion: estado.explicacion,
    };
  }

  function cajaPantalla(id) {
    const info = nodos.get(id);
    if (!info) return null;
    const r = info.g.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom };
  }

  // Monta la capa de cadenas cuando ya esta calculada (la celula se dibuja antes que las cadenas)
  function adjuntarCadenas(capa) {
    cadenas = capa;
    if (mundo) cadenas.montar(svg);
    pintarBase();
  }

  return {
    estado,
    pintar,
    irA,
    adjuntarCadenas,
    volarA,
    verTodo,
    escenaInicial,
    zoom,
    pan,
    camaraActual,
    apuntar,
    limpiarSeleccion,
    seleccionar,
    limpiarSeleccion,
    centrarEn,
    alternarExpansion,
    resumen,
    cajaPantalla,
    pintarMiniatura,
    nodosVisibles: () => [...nodos.entries()].filter(([, i]) => i.g.style.display !== "none").map(([k]) => k),
    nodoIds: () => [...nodos.keys()],
    aristasDibujadas: () => aristas.map((a) => ({ de: a.de, a: a.a, tipo: a.tipo, visible: a.g.style.display !== "none", hi: a.g.classList.contains("hi") })),
    conexionesDibujadas,
    filasFamilia,
    setFamilia(id, activa) {
      if (activa) estado.familiasOff.delete(id); else estado.familiasOff.add(id);
      pintar();
      alCambiar(resumen());
    },
    setCapa(id, activa) {
      estado.capas[id] = !!activa;
      aplicarFiltros();
      refrescarCadenas();
      alCambiar(resumen());
    },
    setTejido(t) {
      estado.tejido = t || null;
      aplicarFiltros();
      alCambiar(resumen());
    },
    get escenaId() { return estado.escena; },
    get mundo() { return mundo; },
    get geometria() { return { nodos, aristas }; },
    FAMILIAS,
  };
}
