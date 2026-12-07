// Arte SVG del mapa: definiciones (degradados, brillos), celula, mitocondria (nivel 1),
// bandas de membrana onduladas (nivel 2), complejos 3D y pildoras. Sin estado: solo dibuja.
// Los colores vienen de variables CSS (tema oscuro/claro) mediante clases en los degradados.

const NS = "http://www.w3.org/2000/svg";
import * as O from "./organulos.js";

// Subruta de un circulo (radio r) en (cx, cy): se unen en un solo <path> (mismo relleno que un <circle>)
const circuloD = (cx, cy, r) => `M${cx} ${Number(cy) - r}a${r} ${r} 0 1 0 0 ${2 * r}a${r} ${r} 0 1 0 0 ${-2 * r}`;

export function el(tag, attrs = {}, hijos = []) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "text") n.textContent = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const h of hijos) n.appendChild(h);
  return n;
}

function degradado(tag, id, attrs, paradas) {
  return el(tag, { id, ...attrs }, paradas.map(([off, cls, op]) => el("stop", { offset: off, class: cls, "stop-opacity": op ?? 1 })));
}

// Degradados, filtros y marcadores compartidos. Se llama una vez.
export function dibujarDefs(defs) {
  defs.append(
    degradado("radialGradient", "g-celula", { cx: "50%", cy: "46%", r: "62%" }, [[0, "st-cel-0"], [0.7, "st-cel-1"], [1, "st-cel-2"]]),
    degradado("linearGradient", "g-membrana-celula", { x1: "0", y1: "0", x2: "1", y2: "1" }, [[0, "st-mc-0"], [1, "st-mc-1"]]),
    degradado("linearGradient", "g-mito-ext", { x1: "0", y1: "0", x2: "1", y2: "0" }, [[0, "st-me-0"], [0.5, "st-me-1"], [1, "st-me-2"]]),
    degradado("linearGradient", "g-mito-int", { x1: "0", y1: "0", x2: "1", y2: "0" }, [[0, "st-mi-0"], [0.5, "st-mi-1"], [1, "st-mi-0"]]),
    degradado("radialGradient", "g-matriz", { cx: "50%", cy: "50%", r: "60%" }, [[0, "st-mat-0"], [1, "st-mat-1"]]),
    degradado("linearGradient", "g-ims", { x1: "0", y1: "0", x2: "0", y2: "1" }, [[0, "st-ims-0"], [1, "st-ims-1"]]),
    degradado("radialGradient", "g-blob", { cx: "38%", cy: "30%", r: "75%" }, [[0, "st-bl-0"], [0.55, "st-bl-1"], [1, "st-bl-2"]]),
    degradado("linearGradient", "g-pildora", { x1: "0", y1: "0", x2: "0", y2: "1" }, [[0, "st-pl-0"], [1, "st-pl-1"]]),
    degradado("radialGradient", "g-sombra", { cx: "50%", cy: "50%", r: "50%" }, [[0, "st-sombra", 0.55], [1, "st-sombra", 0]]),
    degradado("radialGradient", "g-org-nucleo", { cx: "42%", cy: "38%", r: "70%" }, [[0, "st-org-nucleo", 0.55], [1, "st-org-nucleo", 0.9]]),
    degradado("radialGradient", "g-org-rugoso", { cx: "40%", cy: "36%", r: "72%" }, [[0, "st-org-rugoso", 0.5], [1, "st-org-rugoso", 0.85]]),
    degradado("radialGradient", "g-org-liso", { cx: "40%", cy: "36%", r: "72%" }, [[0, "st-org-liso", 0.5], [1, "st-org-liso", 0.85]]),
    degradado("radialGradient", "g-org-golgi", { cx: "50%", cy: "45%", r: "60%" }, [[0, "st-org-golgi", 0.6], [1, "st-org-golgi", 0.9]]),
    degradado("radialGradient", "g-org-peroxisoma", { cx: "38%", cy: "32%", r: "75%" }, [[0, "st-org-peroxisoma", 0.9], [1, "st-org-peroxisoma", 0.55]]),
    degradado("radialGradient", "g-org-lisosoma", { cx: "40%", cy: "36%", r: "70%" }, [[0, "st-org-lisosoma", 0.8], [1, "st-org-lisosoma", 0.5]]),
  );
  const brillo = (id, desv) => el("filter", { id, x: "-30%", y: "-30%", width: "160%", height: "160%" }, [
    el("feGaussianBlur", { stdDeviation: desv, result: "b" }),
    el("feMerge", {}, [el("feMergeNode", { in: "b" }), el("feMergeNode", { in: "SourceGraphic" })]),
  ]);
  defs.append(brillo("filtro-brillo", 2.6), brillo("filtro-halo", 9), brillo("filtro-suave", 1.6));
  const punta = (id, cls) => el("marker", { id, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "8", markerHeight: "8", orient: "auto-start-reverse" }, [el("path", { d: "M0,0 L10,5 L0,10 z", class: cls })]);
  defs.append(punta("punta-flujo", "punta punta-flujo"), punta("punta-rel", "punta punta-rel"), punta("punta-lipido", "punta punta-lipido"), punta("punta-proton", "punta punta-proton"));
}

// Cuerpo de la celula: membrana plasmatica doble, citoplasma con degradado radial.
export function dibujarCelula(c) {
  const g = el("g", { class: "arte-celula" });
  g.append(
    // Halo sin filtro de desenfoque (capas concentricas): repintar un blur en cada gesto era el coste principal
    ...[30, 20, 10].map((e) => el("rect", { x: c.x - e, y: c.y - e, width: c.w + 2 * e, height: c.h + 2 * e, rx: c.rx + e, class: "halo-celula" })),
    el("rect", { x: c.x, y: c.y, width: c.w, height: c.h, rx: c.rx, class: "celula-cuerpo", fill: "url(#g-celula)" }),
    el("rect", { x: c.x + 12, y: c.y + 12, width: c.w - 24, height: c.h - 24, rx: c.rx - 12, class: "celula-interior" }),
    el("rect", { x: c.x, y: c.y, width: c.w, height: c.h, rx: c.rx, class: "celula-borde", filter: "url(#filtro-suave)" }),
  );
  return g;
}

// Mitocondria del nivel 1: membrana externa (espacio intermembrana en degradado), membrana interna
// en anillo con crestas hacia la matriz y matriz oscura. Radios: membrana interna 0,909 y matriz 0,848
// del eje horizontal de la externa (coinciden con MEMB_INTERNA y MATRIZ de organulos.js).
export function dibujarMitocondriaN1(m) {
  const { x: cx, y: cy, rx, ry } = m;
  const mi = { rx: rx * 0.947, ry: ry * 0.925 };
  const mx = { rx: rx * 0.84, ry: ry * 0.559 };
  const g = el("g", { class: "mito-n1" });
  g.append(
    ...[20, 12, 5].map((e) => el("ellipse", { cx, cy, rx: rx + e, ry: ry + e, class: "mito-halo" })),
    el("ellipse", { cx, cy, rx, ry, class: "mito-externa", fill: "url(#g-ims)" }),
    el("ellipse", { cx, cy, rx: mi.rx, ry: mi.ry, class: "mito-membrana-interna", fill: "url(#g-mito-int)" }),
    el("ellipse", { cx, cy, rx: mx.rx, ry: mx.ry, class: "mito-interna", fill: "url(#g-matriz)" }),
    el("ellipse", { cx, cy, rx, ry, class: "mito-borde-ext", fill: "none", filter: "url(#filtro-suave)" }),
    el("ellipse", { cx, cy, rx: mi.rx, ry: mi.ry, class: "mito-borde-int", fill: "none", filter: "url(#filtro-suave)" }),
    el("ellipse", { cx, cy, rx: mx.rx, ry: mx.ry, class: "mito-borde-mat", fill: "none", filter: "url(#filtro-suave)" }),
  );
  // Crestas: pliegues de la membrana interna que entran en la matriz (polos superior e inferior)
  const crestas = [];
  for (let k = -6; k <= 6; k++) {
    const u = k / 6.4;
    if (Math.abs(u) > 0.88) continue;
    const x = cx + u * mi.rx;
    const arriba = k % 2 === 0;
    const y0 = arriba ? cy - mi.ry * Math.sqrt(1 - u * u) : cy + mi.ry * Math.sqrt(1 - u * u);
    const du = (x - cx) / mx.rx;
    const borde = mx.ry * Math.sqrt(Math.max(0.0001, 1 - du * du));
    const yf = arriba ? cy - borde * 0.55 : cy + borde * 0.55;
    const bulto = (arriba ? 1 : -1) * 14;
    const ym = (y0 + yf) / 2;
    crestas.push(`M${x.toFixed(1)} ${y0.toFixed(1)} C${(x + bulto).toFixed(1)} ${ym.toFixed(1)} ${(x - bulto).toFixed(1)} ${ym.toFixed(1)} ${x.toFixed(1)} ${yf.toFixed(1)}`);
  }
  g.append(el("path", { d: crestas.join(" "), class: "crestas", fill: "none" }));
  return g;
}

// Organulos del nivel 1 (geometria en organulos.js): nucleo con envoltura y poros, retículo rugoso con
// ribosomas, retículo liso con tubulos, aparato de Golgi (cisternas), peroxisomas y lisosoma. Sin estado.
// sinUbicacion: la banda 'Sin ubicacion' solo se dibuja si hay cadenas en ella.
export function dibujarOrganulos({ sinUbicacion = true } = {}) {
  const { CELULA, BANDA, BANDA_ZONAS, NUCLEO, RUGOSO, RUGOSO_ANILLO, LISO, GOLGI, LISOSOMA, PEROXISOMAS, FRANJA_PM } = O;
  const grupo = el("g", { class: "arte-organulos" });
  // Banda exterior (fuera de la celula): sangre, tejidos y, si hay cadenas, sin ubicacion
  const x1Banda = sinUbicacion ? CELULA.x1 : BANDA_ZONAS.tejidos.x1 + 20;
  grupo.append(el("rect", { x: CELULA.x0, y: BANDA.y0, width: x1Banda - CELULA.x0, height: BANDA.y1 - BANDA.y0, rx: 22, class: "banda-fuera" }));
  for (const [id, z] of Object.entries(BANDA_ZONAS)) {
    if (id === "sin-ubicacion" && !sinUbicacion) continue;
    grupo.append(el("rect", { x: z.x0, y: BANDA.y0, width: z.x1 - z.x0, height: (z.y1 ?? BANDA.y1) - BANDA.y0, rx: 0, class: `banda-zona banda-${id}` }));
  }
  // Franja de la membrana plasmatica: con sus cadenas (receptores y transportes) y su rotulo
  grupo.append(el("rect", { x: FRANJA_PM.x0, y: FRANJA_PM.y0, width: FRANJA_PM.x1 - FRANJA_PM.x0, height: FRANJA_PM.y1 - FRANJA_PM.y0, rx: 14, class: "franja-pm" }));
  // Retículo rugoso: anillo de laminillas que rodea el nucleo (ribosomas en la cara citosolica) y un lobulo
  // donde se alojan sus cadenas. El liso son tubulos (abajo).
  const rug = el("g", { class: "org org-rugoso" });
  const R = RUGOSO_ANILLO;
  rug.append(
    el("ellipse", { cx: R.cx, cy: R.cy, rx: R.rx + R.w / 2 + 4, ry: R.ry + R.w / 2 + 4, class: "org-rer-halo", fill: "none" }),
    el("ellipse", { cx: R.cx, cy: R.cy, rx: R.rx, ry: R.ry, class: "org-rer-anillo", fill: "none" }),
    el("ellipse", { cx: R.cx, cy: R.cy, rx: R.rx - R.w / 2 + 3, ry: R.ry - R.w / 2 + 3, class: "org-rer-lamina", fill: "none" }),
  );
  // Ribosomas: un solo trazo por grupo (antes un circulo por ribosoma: 86 elementos)
  let dPts = "";
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    dPts += circuloD((R.cx + Math.cos(a) * R.rx).toFixed(1), (R.cy + Math.sin(a) * R.ry).toFixed(1), 2);
  }
  rug.append(el("path", { d: dPts, class: "ribosoma" }));
  rug.append(el("ellipse", { cx: RUGOSO.cx, cy: RUGOSO.cy, rx: RUGOSO.rx, ry: RUGOSO.ry, class: "org-cuerpo org-rer-cuerpo", fill: "url(#g-org-rugoso)" }));
  let dPuntos = "";
  for (let i = 0; i < 46; i++) {
    const a = (i * 2.399), r = Math.sqrt((i + 0.5) / 46) * 0.8;
    dPuntos += circuloD((RUGOSO.cx + Math.cos(a) * RUGOSO.rx * r).toFixed(1), (RUGOSO.cy + Math.sin(a) * RUGOSO.ry * r).toFixed(1), 1.9);
  }
  rug.append(el("path", { d: dPuntos, class: "ribosoma" }));
  grupo.append(rug);
  for (const p of LISO) {
    const liso = el("g", { class: "org org-liso" });
    liso.append(el("ellipse", { cx: p.cx, cy: p.cy, rx: p.rx, ry: p.ry, class: "org-cuerpo org-liso-cuerpo", fill: "url(#g-org-liso)" }));
    const tub = [];
    for (let k = -3; k <= 3; k++) {
      const y = p.cy + k * p.ry * 0.24;
      const dx = p.rx * Math.sqrt(Math.max(0.04, 1 - (k * 0.24) ** 2));
      tub.push(`M${(p.cx - dx * 0.8).toFixed(1)} ${y.toFixed(1)} q ${(dx * 0.2).toFixed(1)} ${k % 2 ? -8 : 8} ${(dx * 0.4).toFixed(1)} 0 t ${(dx * 0.4).toFixed(1)} 0 t ${(dx * 0.4).toFixed(1)} 0`);
    }
    liso.append(el("path", { d: tub.join(" "), class: "tubulos", fill: "none" }));
    grupo.append(liso);
  }
  // Nucleo: envoltura doble (linea discontinua), poros y nucleolo
  const nuc = el("g", { class: "org org-nucleo" });
  nuc.append(
    el("ellipse", { cx: NUCLEO.cx, cy: NUCLEO.cy, rx: NUCLEO.rx + 6, ry: NUCLEO.ry + 6, class: "envoltura-halo" }),
    el("ellipse", { cx: NUCLEO.cx, cy: NUCLEO.cy, rx: NUCLEO.rx, ry: NUCLEO.ry, class: "org-cuerpo org-nucleo-cuerpo", fill: "url(#g-org-nucleo)" }),
    el("ellipse", { cx: NUCLEO.cx, cy: NUCLEO.cy, rx: NUCLEO.rx - 9, ry: NUCLEO.ry - 9, class: "envoltura-int", fill: "none" }),
    el("ellipse", { cx: NUCLEO.cx + 14, cy: NUCLEO.cy - 16, rx: 26, ry: 20, class: "nucleolo", fill: "url(#g-org-nucleo)" }),
  );
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    nuc.append(el("circle", { cx: (NUCLEO.cx + Math.cos(a) * NUCLEO.rx).toFixed(1), cy: (NUCLEO.cy + Math.sin(a) * NUCLEO.ry).toFixed(1), r: 2.6, class: "poro" }));
  }
  grupo.append(nuc);
  // Aparato de Golgi: cisternas apiladas en arco
  const gol = el("g", { class: "org org-golgi" });
  gol.append(el("ellipse", { cx: GOLGI.cx, cy: GOLGI.cy, rx: GOLGI.rx, ry: GOLGI.ry, class: "org-cuerpo org-golgi-cuerpo", fill: "url(#g-org-golgi)" }));
  for (let k = -1; k <= 1; k++) {
    const y = GOLGI.cy + k * 11;
    gol.append(el("path", { d: `M${GOLGI.cx - 40} ${y - 3} Q${GOLGI.cx} ${y - 12} ${GOLGI.cx + 40} ${y - 3}`, class: "cisterna", fill: "none" }));
  }
  grupo.append(gol);
  // Peroxisomas: esfera pequena con cristaloide
  PEROXISOMAS.forEach((p, i) => {
    const pe = el("g", { class: "org org-peroxisoma", "data-org": `peroxisoma-${i + 1}` });
    pe.append(
      el("circle", { cx: p.cx, cy: p.cy, r: p.rx, class: "org-cuerpo org-peroxisoma-cuerpo", fill: "url(#g-org-peroxisoma)" }),
      el("circle", { cx: p.cx + p.rx * 0.45, cy: p.cy - p.ry * 0.45, r: p.rx * 0.12, class: "cristaloide", fill: "none" }),
    );
    grupo.append(pe);
  });
  // Lisosoma: vesicula con granulos
  const lis = el("g", { class: "org org-lisosoma" });
  lis.append(el("ellipse", { cx: LISOSOMA.cx, cy: LISOSOMA.cy, rx: LISOSOMA.rx, ry: LISOSOMA.ry, class: "org-cuerpo org-lisosoma-cuerpo", fill: "url(#g-org-lisosoma)" }));
  for (const [dx, dy] of [[-18, -8], [12, -12], [6, 10], [-10, 12]]) lis.append(el("circle", { cx: LISOSOMA.cx + dx, cy: LISOSOMA.cy + dy, r: 3.2, class: "granulo" }));
  grupo.append(lis);
  return grupo;
}

// Onda horizontal (path) entre x0 y x1 alrededor de y, con amplitud a y longitud de onda l.
function onda(y, a, l, x0, x1) {
  let d = `M${x0} ${y}`;
  let sig = 1;
  for (let x = x0; x < x1; x += l) {
    const xm = x + l / 2;
    d += ` Q${xm} ${(y + sig * a * 2).toFixed(1)} ${x + l} ${y}`;
    sig = -sig;
  }
  return d;
}

// Bandas de membrana del nivel 2: membrana externa y interna onduladas a ancho completo,
// espacio intermembrana entre ambas, matriz debajo y crestas que descienden en la matriz.
export function dibujarMembranasN2(esc) {
  const { externa, interna, ondas } = esc.membranas;
  const x0 = -20;
  const x1 = esc.ancho + 20;
  const a = ondas;
  const g = el("g", { class: "mito-n2" });
  const topoExt = onda(externa, a, 60, x0, x1);
  const topoInt = onda(interna, a, 60, x0, x1);
  // Espacio intermembrana: area entre las dos ondas
  g.append(
    el("rect", { x: x0, y: externa - 160, width: x1 - x0, height: 160, class: "citosol-n2" }),
    el("path", { d: `${topoExt} L${x1} ${esc.alto + 40} L${x0} ${esc.alto + 40} Z`, class: "matriz-n2", fill: "url(#g-matriz)" }),
    el("path", { d: `${topoExt} L${x1} ${interna} L${x0} ${interna} Z`, class: "ims-n2", fill: "url(#g-ims)" }),
    el("path", { d: topoExt, class: "membrana-ext-glow", fill: "none", filter: "url(#filtro-halo)" }),
    el("path", { d: topoExt, class: "membrana-ext", fill: "none", stroke: "url(#g-mito-ext)" }),
    el("path", { d: onda(externa + 7, a, 60, x0, x1), class: "membrana-ext-fina", fill: "none" }),
    el("path", { d: topoInt, class: "membrana-int-glow", fill: "none", filter: "url(#filtro-halo)" }),
    el("path", { d: topoInt, class: "membrana-int", fill: "none", stroke: "url(#g-mito-int)" }),
    el("path", { d: onda(interna + 7, a, 60, x0, x1), class: "membrana-int-fina", fill: "none" }),
  );
  // Crestas: pliegues que bajan desde la membrana interna hacia la matriz
  const cr = [];
  for (let x = 40; x < esc.ancho - 20; x += 62) {
    const xa = x + (Math.floor(x / 62) % 2 ? 14 : 0);
    cr.push(`M${xa} ${interna} C${xa + 30} ${interna + 40} ${xa - 30} ${interna + 80} ${xa} ${interna + 120}`);
  }
  g.append(el("path", { d: cr.join(" "), class: "crestas-n2", fill: "none" }));
  return g;
}

// Complejo o proteina 3D: cuerpo redondeado con brillo, sombra y etiqueta grande.
export function dibujarBlob(n, clase = "") {
  const w = n.w;
  const h = n.h;
  const g = el("g", { class: `blob ${clase}` });
  g.append(
    el("ellipse", { cx: 0, cy: h / 2 + 8, rx: w * 0.46, ry: 9, fill: "url(#g-sombra)", class: "blob-sombra" }),
    el("rect", { x: -w / 2, y: -h / 2, width: w, height: h, rx: h * 0.42, fill: "url(#g-blob)", class: "blob-cuerpo", filter: "url(#filtro-brillo)" }),
    el("rect", { x: -w / 2 + 10, y: -h / 2 + 8, width: w - 20, height: h * 0.32, rx: h * 0.16, class: "blob-brillo", fill: "none" }),
  );
  return g;
}

// Pildora (CoQ, citocromo c): forma alargada con degradado vertical.
export function dibujarPildora(n) {
  return el("g", { class: "pildora-n2" }, [
    el("rect", { x: -n.w / 2, y: -n.h / 2, width: n.w, height: n.h, rx: n.h / 2, fill: "url(#g-pildora)", filter: "url(#filtro-suave)" }),
  ]);
}

// Icono de ciclo (flecha circular) centrado en (0,0) con radio r.
export function iconoCiclo(r = 11, clase = "icono-ciclo") {
  const a0 = -150 * Math.PI / 180;
  const a1 = 110 * Math.PI / 180;
  const p = (a) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
  const largeArc = a1 - a0 > Math.PI ? 1 : 0;
  const d = `M${p(a0)} A${r} ${r} 0 ${largeArc} 1 ${p(a1)}`;
  const ta = a1 + Math.PI / 2;
  const tip = `${(Math.cos(a1) * r).toFixed(2)} ${(Math.sin(a1) * r).toFixed(2)}`;
  const punta = `M${tip} l${(Math.cos(ta - 0.6) * 7).toFixed(2)} ${(Math.sin(ta - 0.6) * 7).toFixed(2)} M${tip} l${(Math.cos(ta + 0.9) * 7).toFixed(2)} ${(Math.sin(ta + 0.9) * 7).toFixed(2)}`;
  return el("g", { class: clase }, [el("path", { d, fill: "none", class: "icono-trazo" }), el("path", { d: punta, fill: "none", class: "icono-trazo" })]);
}

// Partir una etiqueta en lineas de como mucho `max` caracteres (maximo 3 lineas).
export function lineas(texto, max = 16) {
  const palabras = String(texto).split(/\s+/);
  const out = [];
  let actual = "";
  for (const p of palabras) {
    if ((actual + " " + p).trim().length > max && actual) {
      out.push(actual);
      actual = p;
    } else {
      actual = (actual + " " + p).trim();
    }
  }
  if (actual) out.push(actual);
  return out;
}
