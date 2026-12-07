// Rotulos completos del mapa y de la pagina: un unico globo (role="tooltip") para todo.
// Atributos que lo activan (en HTML o en SVG):
//   data-tip           texto completo del rotulo (obligatorio)
//   data-tip-sub       linea secundaria (opcional: pasos, familia, paso y cofactores...)
//   data-tip-compuesto nombre de un compuesto: si es esencial (data/esenciales.json) se muestra su miniatura
// Activacion: raton (150 ms), foco de teclado (inmediato) y toque (alterna; un toque fuera lo cierra).
// Un toque sigue llegando al elemento: en una cadena, el toque la selecciona igualmente.
// El globo no recibe puntero (pointer-events: none): nunca tapa su propio rotulo ni parpadea.
import { clave } from "../hovercard.js";

const DEMORA_MS = 150;
const ID = "tip-globo";
const SEL = "[data-tip]";
// Texto recortado por CSS (puntos suspensivos) en estos elementos: se muestra su texto completo
const AUTO = ".titulo, .menu-item, .migas li, .btn-tema, .btn-mini, .chip-tejido, .res-btn";
const MARGEN = 8;

let globo = null, linea1 = null, linea2 = null, foto = null;
let caja = null;            // contenedor del mapa: el globo no sale de el
let objetivo = null;        // elemento que muestra el globo
let claveObj = null;        // texto del rotulo mostrado: un toque en el mismo rotulo (aunque el SVG se repinte) lo alterna
let modo = null;            // "raton" | "foco" | "toque"
let rectUlt = null;         // ultimo rectangulo conocido del objetivo (sirve si el SVG se ha repintado)
let descPrevio = null;      // aria-describedby original del objetivo
let timer = 0;
let arrastre = null;        // origen del gesto tactil: si se mueve, el globo se cierra
const esenciales = new Map(); // clave del nombre -> miniatura (assets/mol/<cid>.png)

let mqGrueso;   // MediaQueryList de (pointer: coarse), creada al primer uso
// Zona minima de toque en px de pantalla: 44 con puntero grueso, 24 con raton
export function toquePx() {
  // Consulta cacheada: se llama por cada rotulo al dibujar la capa de cadenas (cientos de veces por cuadro)
  if (mqGrueso === undefined) mqGrueso = typeof matchMedia === "function" ? matchMedia("(pointer: coarse)") : null;
  return mqGrueso && mqGrueso.matches ? 44 : 24;
}

// Zona de toque (coordenadas de mundo) de una caja: como minimo toquePx() px de pantalla, con el
// centro de la caja. k: escala de la camara.
export function areaToque(x0, y0, x1, y1, k) {
  const min = toquePx() / (k || 1);
  const w = Math.max(x1 - x0, min), h = Math.max(y1 - y0, min);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { x: cx - w / 2, y: cy - h / 2, width: w, height: h };
}

// Atributos de un rotulo para el DOM (objeto plano: se pasa a el() o crearEl()).
export function datosTip(texto, sub = "", compuesto = "") {
  const o = { "data-tip": String(texto) };
  if (sub) o["data-tip-sub"] = String(sub);
  if (compuesto) o["data-tip-compuesto"] = String(compuesto);
  return o;
}

function disparadorDe(nodo) {
  if (!(nodo instanceof Element)) return null;
  const d = nodo.closest(SEL);
  if (d) return d;
  const a = nodo.closest(AUTO);
  return a && a.scrollWidth > a.clientWidth + 1 ? a : null;
}

function leerDatos(el) {
  if (el.hasAttribute("data-tip")) {
    return { t: el.getAttribute("data-tip"), s: el.getAttribute("data-tip-sub") || "", c: el.getAttribute("data-tip-compuesto") || "" };
  }
  return { t: el.textContent.trim(), s: "", c: "" };
}

function crearGlobo() {
  globo = document.createElement("div");
  globo.id = ID;
  globo.className = "tip-globo";
  globo.setAttribute("role", "tooltip");
  globo.hidden = true;
  foto = document.createElement("img");
  foto.className = "tip-foto";
  foto.alt = "";
  foto.draggable = false;
  foto.hidden = true;
  linea1 = document.createElement("p");
  linea1.className = "tip-t";
  linea2 = document.createElement("p");
  linea2.className = "tip-s";
  linea2.hidden = true;
  globo.append(foto, linea1, linea2);
  document.body.appendChild(globo);
}

// Miniaturas de los compuestos esenciales: misma fuente que js/hovercard.js (data/esenciales.json + quimica.json)
async function cargarEsenciales() {
  try {
    const [esen, qui] = await Promise.all([
      fetch("data/esenciales.json").then((r) => r.json()),
      fetch("assets/quimica.json").then((r) => r.json()),
    ]);
    for (const nombre of esen.compuestos ?? []) {
      const h = qui[nombre];
      if (h && typeof h === "object" && h.cid) esenciales.set(clave(nombre), `assets/mol/${h.cid}.png`);
    }
  } catch {
    // Sin datos: el globo funciona sin miniaturas
  }
}

function describir(el) {
  descPrevio = el.getAttribute("aria-describedby");
  el.setAttribute("aria-describedby", [descPrevio, ID].filter(Boolean).join(" "));
}

function dejarDeDescribir() {
  if (!objetivo) return;
  if (descPrevio === null) objetivo.removeAttribute("aria-describedby");
  else objetivo.setAttribute("aria-describedby", descPrevio);
  descPrevio = null;
}

// Coloca el globo encima del rotulo (o debajo si no cabe) y lo mete dentro del mapa y del viewport.
function posicionar() {
  if (!objetivo) return;
  if (objetivo.isConnected) rectUlt = objetivo.getBoundingClientRect();
  const r = rectUlt;
  if (!r) return ocultar();
  const cr = caja ? caja.getBoundingClientRect() : { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const L = Math.max(MARGEN, cr.left + MARGEN), R = Math.min(innerWidth - MARGEN, cr.right - MARGEN);
  const T = Math.max(MARGEN, cr.top + MARGEN), B = Math.min(innerHeight - MARGEN, cr.bottom - MARGEN);
  if (r.bottom < T || r.top > B || r.right < L || r.left > R) return ocultar();   // rotulo fuera de la vista
  globo.style.visibility = "hidden";
  globo.hidden = false;
  const w = globo.offsetWidth, h = globo.offsetHeight;
  let top = r.top - h - MARGEN;
  if (top < T) top = r.bottom + MARGEN;                       // no cabe arriba: se voltea abajo
  top = Math.min(Math.max(top, T), Math.max(T, B - h));
  let left = r.left + r.width / 2 - w / 2;
  left = Math.min(Math.max(left, L), Math.max(L, R - w));
  globo.style.left = `${Math.round(left)}px`;
  globo.style.top = `${Math.round(top)}px`;
  globo.style.visibility = "";
}

// Con un dialogo abierto (ventana de la ruta) no se muestra ningun globo: el de la capa del mapa quedaria encima
export function dialogoAbierto() {
  const f = document.getElementById("popup-fondo");
  return !!f && !f.hidden;
}

function mostrar(el, forma) {
  if (dialogoAbierto()) return ocultar();
  if (!el.isConnected && forma !== "toque") return;
  const d = leerDatos(el);
  if (!d.t) return ocultar();
  dejarDeDescribir();
  objetivo = el;
  claveObj = `${d.t}\u0001${d.s}`;
  modo = forma;
  rectUlt = el.getBoundingClientRect();
  linea1.textContent = d.t;
  linea2.textContent = d.s;
  linea2.hidden = !d.s;
  const src = d.c ? esenciales.get(clave(d.c)) : null;
  foto.hidden = !src;
  if (src) foto.src = src;
  globo.hidden = false;
  describir(el);
  posicionar();
}

export function ocultar() {
  clearTimeout(timer);
  timer = 0;
  dejarDeDescribir();
  objetivo = null;
  claveObj = null;
  modo = null;
  rectUlt = null;
  if (globo) globo.hidden = true;
}

// Llamada tras cada repintado del mapa: el rotulo de raton o de foco se cierra si su elemento desaparecio;
// el de toque se queda (la seleccion de la cadena repinta el SVG y el globo sigue a su ultimo sitio).
export function reposicionarTooltip() {
  if (!objetivo) return;
  if (!objetivo.isConnected && modo !== "toque") return ocultar();
  posicionar();
}

// Punto de entrada unico (idempotente): crea el globo y la delegacion en document.
export function iniciarTooltips({ caja: contenedor = null } = {}) {
  if (globo) return;
  caja = contenedor;
  crearGlobo();
  cargarEsenciales();

  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const el = disparadorDe(e.target);
    clearTimeout(timer);
    if (!el || (el === objetivo && modo === "raton")) return;
    timer = setTimeout(() => { timer = 0; if (el.isConnected) mostrar(el, "raton"); }, DEMORA_MS);
  });
  document.addEventListener("pointerout", (e) => {
    if (e.pointerType !== "mouse") return;
    // Pasa a otro rotulo: lo gestiona pointerover (sin parpadeo)
    if (e.relatedTarget instanceof Element && disparadorDe(e.relatedTarget)) return;
    clearTimeout(timer);
    timer = 0;
    if (modo === "raton") ocultar();
  });
  document.addEventListener("focusin", (e) => {
    const el = disparadorDe(e.target);
    if (el && e.target.matches?.(":focus-visible")) mostrar(el, "foco");
  });
  document.addEventListener("focusout", () => { if (modo === "foco") ocultar(); });
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    arrastre = { x: e.clientX, y: e.clientY };
    const el = disparadorDe(e.target);
    if (!el) return ocultar();
    const d = leerDatos(el);
    if (modo === "toque" && claveObj === `${d.t}\u0001${d.s}`) return ocultar();
    mostrar(el, "toque");
  }, true);
  document.addEventListener("pointermove", (e) => {
    // Arrastrar el mapa (raton con boton, o toque que se desplaza) cierra el globo
    if (e.pointerType === "mouse") { if (e.buttons && objetivo) ocultar(); return; }
    if (arrastre && Math.hypot(e.clientX - arrastre.x, e.clientY - arrastre.y) > 10) {
      arrastre = null;
      if (modo === "toque") ocultar();
    }
  }, { passive: true });
  document.addEventListener("pointerup", () => { arrastre = null; }, true);
  document.addEventListener("wheel", () => { if (objetivo) ocultar(); }, { passive: true, capture: true });
  document.addEventListener("scroll", () => { if (objetivo) ocultar(); }, { passive: true, capture: true });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && objetivo) ocultar(); });
  window.addEventListener("resize", () => { if (objetivo) posicionar(); });
}

