// Arte SVG del mapa: definiciones (degradados, brillos), celula, mitocondria (nivel 1),
// bandas de membrana onduladas (nivel 2), complejos 3D y pildoras. Sin estado: solo dibuja.
// Los colores vienen de variables CSS (tema oscuro/claro) mediante clases en los degradados.

const NS = "http://www.w3.org/2000/svg";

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
    el("rect", { x: c.x - 22, y: c.y - 22, width: c.w + 44, height: c.h + 44, rx: c.rx + 22, class: "halo-celula", filter: "url(#filtro-halo)" }),
    el("rect", { x: c.x, y: c.y, width: c.w, height: c.h, rx: c.rx, class: "celula-cuerpo", fill: "url(#g-celula)" }),
    el("rect", { x: c.x + 12, y: c.y + 12, width: c.w - 24, height: c.h - 24, rx: c.rx - 12, class: "celula-interior" }),
    el("rect", { x: c.x, y: c.y, width: c.w, height: c.h, rx: c.rx, class: "celula-borde", filter: "url(#filtro-suave)" }),
  );
  return g;
}

// Mitocondria del nivel 1: membrana externa con brillo naranja-purpura, membrana interna
// con crestas y matriz oscura.
export function dibujarMitocondriaN1(m) {
  const { x: cx, y: cy, rx, ry } = m;
  const rxi = rx * 0.9;
  const ryi = ry * 0.82;
  const g = el("g", { class: "mito-n1" });
  g.append(
    el("ellipse", { cx, cy, rx: rx + 14, ry: ry + 14, class: "mito-halo", filter: "url(#filtro-halo)" }),
    el("ellipse", { cx, cy, rx, ry, class: "mito-externa", fill: "url(#g-ims)" }),
    el("ellipse", { cx, cy, rx: rxi, ry: ryi, class: "mito-interna", fill: "url(#g-matriz)" }),
    el("ellipse", { cx, cy, rx: rx - 12, ry: ry - 12, class: "mito-linea-fina" }),
    el("ellipse", { cx, cy, rx, ry, class: "mito-borde-ext", fill: "none", filter: "url(#filtro-suave)" }),
    el("ellipse", { cx, cy, rx: rxi, ry: ryi, class: "mito-borde-int", fill: "none", filter: "url(#filtro-suave)" }),
  );
  // Crestas: pliegues alternos desde la parte superior e inferior de la membrana interna.
  const crestas = [];
  for (let k = -5; k <= 5; k++) {
    const u = k / 5.6;
    if (Math.abs(u) > 0.9) continue;
    const x = cx + u * rxi;
    const dy = ryi * Math.sqrt(1 - u * u);
    const arriba = k % 2 === 0;
    const y0 = arriba ? cy - dy : cy + dy;
    const largo = ryi * 0.62 * (arriba ? 1 : 0.9);
    const yf = arriba ? y0 + largo : y0 - largo;
    const bulto = (arriba ? 1 : -1) * 22;
    crestas.push(`M${x.toFixed(1)} ${y0.toFixed(1)} C${(x + bulto).toFixed(1)} ${(y0 + (yf - y0) * 0.3).toFixed(1)} ${(x - bulto).toFixed(1)} ${(y0 + (yf - y0) * 0.7).toFixed(1)} ${(x + bulto * 0.2).toFixed(1)} ${yf.toFixed(1)}`);
  }
  g.append(el("path", { d: crestas.join(" "), class: "crestas", fill: "none" }));
  return g;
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
