// Enrutado de flechas entre nodos del mapa. Sin DOM: se prueba en node.
// Para cada arista se prueban trazados candidatos en este orden: recta, curvas con
// desviacion creciente a ambos lados y codos ortogonales (HV, VH). Se elige el primero que
// no atraviesa ninguna caja de otro nodo; si todos chocan, el que menos longitud pisa.
// Nodo: { x, y, w, h, forma? } con (x, y) en el centro; forma 'circulo' usa radio w/2.

const MARGEN = 5;          // holgura alrededor de cada caja de obstaculo
const PASO = 5;            // distancia de muestreo a lo largo del trazado

function mitad(n) {
  return { hw: (n.w || 120) / 2, hh: (n.h || 56) / 2 };
}

// Punto del borde del nodo en la direccion (dx, dy) desde su centro.
export function puntoBorde(n, dx, dy) {
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  if (n.forma === "circulo") {
    const r = (n.w || 240) / 2;
    return { x: n.x + ux * r, y: n.y + uy * r };
  }
  const { hw, hh } = mitad(n);
  const tx = Math.abs(ux) > 1e-9 ? hw / Math.abs(ux) : Infinity;
  const ty = Math.abs(uy) > 1e-9 ? hh / Math.abs(uy) : Infinity;
  const t = Math.min(tx, ty);
  return { x: n.x + ux * t, y: n.y + uy * t };
}

function cajaInflada(n, m = MARGEN) {
  const { hw, hh } = mitad(n);
  if (n.forma === "circulo") {
    return { x0: n.x - hw - m, y0: n.y - hw - m, x1: n.x + hw + m, y1: n.y + hw + m, c: { x: n.x, y: n.y, r: hw + m } };
  }
  return { x0: n.x - hw - m, y0: n.y - hh - m, x1: n.x + hw + m, y1: n.y + hh + m, c: null };
}

function dentro(caja, x, y) {
  if (caja.c) return Math.hypot(x - caja.c.x, y - caja.c.y) < caja.c.r;
  return x > caja.x0 && x < caja.x1 && y > caja.y0 && y < caja.y1;
}

// Muestra puntos de un trazado: { tipo:'poli', pts } o { tipo:'cuad', p0, c, p1 }.
function muestrear(trazo) {
  const out = [];
  if (trazo.tipo === "cuad") {
    const n = Math.max(12, Math.ceil(Math.hypot(trazo.p1.x - trazo.p0.x, trazo.p1.y - trazo.p0.y) / PASO));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = (1 - t) * (1 - t);
      const b = 2 * (1 - t) * t;
      const c = t * t;
      out.push({ x: a * trazo.p0.x + b * trazo.c.x + c * trazo.p1.x, y: a * trazo.p0.y + b * trazo.c.y + c * trazo.p1.y });
    }
    return out;
  }
  const pts = trazo.pts;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / PASO));
    for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// Cuantos puntos del trazado caen dentro de alguna caja de obstaculo (sin contar los extremos).
function pisadas(trazo, cajas) {
  const muestras = muestrear(trazo);
  let n = 0;
  // Se ignora el primer y el ultimo 8 px: son los puntos de salida y de llegada.
  const interior = muestras.slice(2, -2);
  for (const p of interior) {
    if (cajas.some((c) => dentro(c, p.x, p.y))) n++;
  }
  return n;
}

function aTrazado(trazo) {
  if (trazo.tipo === "cuad") {
    return `M${f(trazo.p0.x)} ${f(trazo.p0.y)} Q${f(trazo.c.x)} ${f(trazo.c.y)} ${f(trazo.p1.x)} ${f(trazo.p1.y)}`;
  }
  return "M" + trazo.pts.map((p) => `${f(p.x)} ${f(p.y)}`).join(" L");
}

function f(v) {
  return Math.round(v * 10) / 10;
}

// Trazado entre los nodos A y B evitando las cajas de `obstaculos` (excluye A y B).
export function enrutar(A, B, obstaculos = [], { desvio } = {}) {
  const cajas = obstaculos.filter((n) => n !== A && n !== B).map((n) => cajaInflada(n));
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const candidatos = [];
  const curva = (bow) => {
    const cx = (A.x + B.x) / 2 + nx * bow;
    const cy = (A.y + B.y) / 2 + ny * bow;
    const p0 = puntoBorde(A, cx - A.x, cy - A.y);
    const p1 = puntoBorde(B, cx - B.x, cy - B.y);
    return { tipo: "cuad", p0, c: { x: cx, y: cy }, p1 };
  };

  // 0. Pares en ambos sentidos: primero una curva con el desvio pedido
  if (desvio) candidatos.push(curva(desvio));

  // 1. Recta entre los bordes
  const sA = puntoBorde(A, dx, dy);
  const sB = puntoBorde(B, -dx, -dy);
  candidatos.push({ tipo: "poli", pts: [sA, sB] });

  // 2. Curvas con desviacion creciente (ambos lados)
  for (const bow of [40, -40, 80, -80, 130, -130, 180, -180]) candidatos.push(curva(bow));

  // 3. Codos ortogonales: horizontal-vertical y vertical-horizontal
  const ax = A.x + Math.sign(dx || 1) * mitad(A).hw;
  const bx = B.x - Math.sign(dx || 1) * mitad(B).hw;
  const ay = A.y + Math.sign(dy || 1) * mitad(A).hh;
  const by = B.y - Math.sign(dy || 1) * mitad(B).hh;
  candidatos.push({ tipo: "poli", pts: [{ x: ax, y: A.y }, { x: B.x, y: A.y }, { x: B.x, y: by }] });
  candidatos.push({ tipo: "poli", pts: [{ x: A.x, y: ay }, { x: A.x, y: B.y }, { x: bx, y: B.y }] });
  for (const off of [-60, 60, -120, 120]) {
    const mx = (A.x + B.x) / 2 + off;
    candidatos.push({ tipo: "poli", pts: [{ x: ax, y: A.y }, { x: mx, y: A.y }, { x: mx, y: B.y }, { x: bx, y: B.y }] });
  }
  for (const off of [-50, 50]) {
    const my = (A.y + B.y) / 2 + off;
    candidatos.push({ tipo: "poli", pts: [{ x: A.x, y: ay }, { x: A.x, y: my }, { x: B.x, y: my }, { x: B.x, y: by }] });
  }

  let mejor = null;
  for (const c of candidatos) {
    const n = pisadas(c, cajas);
    if (n === 0) { mejor = { c, n }; break; }
    if (!mejor || n < mejor.n) mejor = { c, n };
  }
  const trazo = mejor.c;
  const puntos = muestrear(trazo);
  const mitadIdx = Math.floor(puntos.length / 2);
  return { d: aTrazado(trazo), puntos, medio: puntos[mitadIdx], bloqueado: mejor.n > 0, pisadas: mejor.n };
}

// Trazado de un solo nodo (sin cajas): usado por pruebas.
export const _interno = { muestrear, pisadas, cajaInflada };
