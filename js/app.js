// Arranque: carga datos, modelo, indice de compuestos, vistas por hash y tema claro/oscuro.

import { loadData } from "./data.js";
import { buildModel } from "./model.js";
import { readHash } from "./router.js";
import { renderInicio, renderTema } from "./home.js";
import { renderRuta } from "./pathway.js";
import { renderRepaso } from "./quiz.js";
import { buildCompuestos } from "./compuestos.js";
import { crearPanel } from "./panel.js";
import { renderCatalogo } from "./catalogo.js";
import { el, safeStorageSet } from "./util.js";

const main = document.getElementById("app");
const btnTema = document.getElementById("btn-tema");
const BASE_TITULO = "Rutas metabólicas · por AMUF";

let model = null;
let indice = null;
let panel = null;
let warnings = [];
// baseHash: ultima vista normal (sin panel). vistaHash: la que esta en pantalla.
let baseHash = "";
let vistaHash = null;

function currentTheme() {
  const t = document.documentElement.dataset.theme;
  if (t === "light" || t === "dark") return t;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function syncThemeButton() {
  const dark = currentTheme() === "dark";
  btnTema.setAttribute("aria-pressed", String(dark));
  const label = dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro";
  btnTema.setAttribute("aria-label", label);
  btnTema.title = label;
}

btnTema.addEventListener("click", () => {
  const next = currentTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  safeStorageSet("rutas-tema", next);
  syncThemeButton();
});

// Resalta el paso (li[data-paso]) tras llegar desde el panel de un compuesto.
function resaltaPaso(n) {
  const candidatos = [...main.querySelectorAll(`[data-paso="${n}"]`)];
  const li = candidatos.find((x) => x.getClientRects().length) ?? candidatos[0];
  if (!li) return;
  const reducir = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  li.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "center" });
  li.focus({ preventScroll: true });
  // Elige el paso en la tarjeta de detalle (el clic lo selecciona en pathway.js).
  li.click();
  li.classList.add("destacado");
  clearTimeout(li._destacado);
  li._destacado = setTimeout(() => li.classList.remove("destacado"), 1800);
}

function renderBase(hash, route) {
  // La seccion abierta se marca en la barra de navegacion.
  for (const a of document.querySelectorAll(".top-nav .enlace")) {
    if (a.getAttribute("href") === `#${route.vista}`) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  let view;
  if (route.vista === "repaso") {
    view = renderRepaso(model);
  } else if (route.vista === "ruta") {
    view = renderRuta(model, route.ruta);
  } else if (route.vista === "tema") {
    view = renderTema(model, route.tema);
  } else if (route.vista === "compuestos") {
    if (!indice) {
      // El indice se construye justo despues del primer pintado: el catalogo espera a el.
      vistaHash = null;
      main.replaceChildren(el("p", { class: "aviso", text: "Preparando el catálogo…" }));
      return;
    }
    view = renderCatalogo(model, indice);
  } else {
    view = renderInicio(model, warnings);
  }

  main.replaceChildren(view);
  vistaHash = hash;
  document.title = view.dataset.titulo ? `${view.dataset.titulo} · Rutas metabólicas` : BASE_TITULO;
  window.scrollTo(0, 0);

  // Foco al titulo para que lectores de pantalla anuncien el cambio de vista.
  const h1 = view.querySelector("h1");
  if (h1) {
    h1.tabIndex = -1;
    h1.focus({ preventScroll: true });
  }
  if (route.vista === "ruta" && route.paso) resaltaPaso(route.paso);
}

function render() {
  if (!model) {
    const view = el("p", { class: "aviso", text: "Cargando las rutas…" });
    view.dataset.titulo = "Cargando";
    main.replaceChildren(view);
    return;
  }
  const hash = window.location.hash === "#" ? "" : window.location.hash;
  const route = readHash(hash);

  if (route.vista === "compuesto") {
    // El panel va encima de la vista anterior; esa vista no se vuelve a pintar.
    if (vistaHash !== baseHash) renderBase(baseHash, readHash(baseHash));
    if (indice) panel.abrir(route.compuesto);
    return;
  }

  panel.cerrar();
  baseHash = hash;
  if (hash === vistaHash) return;
  renderBase(hash, route);
}

// Abrir un compuesto deja una entrada en el historial (#compuesto=...): Atras cierra el panel.
function abrirCompuesto(key) {
  const hash = `#compuesto=${encodeURIComponent(key)}`;
  if (window.location.hash === hash) {
    render();
    return;
  }
  // Se apila en el historial: cada compuesto es una entrada y Atras vuelve al anterior.
  history.pushState({ panel: true }, "", hash);
  render();
}

// Cierre por el usuario (boton, Escape o fondo): vuelve a la vista de origen.
function alCerrarPanel() {
  if (readHash().vista !== "compuesto") return;
  if (history.state?.panel) {
    history.back();
  } else {
    history.replaceState(null, "", baseHash || `${window.location.pathname}${window.location.search}`);
    render();
  }
}

// Clic en cualquier compuesto (estructura, nombre, cofactor, acronimo, conexion, catalogo).
document.addEventListener("click", (ev) => {
  const boton = ev.target instanceof Element ? ev.target.closest("[data-compuesto]") : null;
  if (!boton) return;
  ev.preventDefault();
  const sigla = boton.dataset.sigla;
  const nombre = boton.dataset.compuesto;
  const hit = indice?.buscar(sigla) ?? indice?.buscar(nombre) ?? null;
  abrirCompuesto(hit ? hit.id : nombre);
}, true);

window.addEventListener("hashchange", render);
window.addEventListener("popstate", render);

// Estructuras (PubChem), diagramas (Reactome) y esquemas extra. Si falla, las rutas siguen
// funcionando con fichas de texto.
async function loadJson(url) {
  try {
    // Sin cache: "no-cache" pediria cada vez una revalidacion; la precarga de index.html ya cubre la descarga
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch {
    return {};
  }
}

// Las entradas de assets/extra/manifest.json solo se usan cuando quimica.json no tiene CID.
function fusionaExtras(quimica, manifest) {
  const out = { ...quimica };
  for (const [k, x] of Object.entries(manifest?.items ?? {})) {
    const prev = out[k];
    if (prev && typeof prev === "object" && prev.cid) continue;
    const base = prev && typeof prev === "object" ? prev : {};
    const enlace = x.source === "chebi" ? (String(x.credit ?? "").match(/https?:\/\/[^\s,]+/)?.[0] ?? "") : "";
    out[k] = { ...base, en: x.en ?? base.en, img: x.file, w: x.w, h: x.h, fuente: x.source, enlace };
  }
  return out;
}

async function init() {
  syncThemeButton();
  try {
    const [data, quimica, medidas, extras] = await Promise.all([
      loadData(),
      loadJson("assets/quimica.json"),
      loadJson("assets/mol/sizes.json"),
      loadJson("assets/extra/manifest.json"),
    ]);
    warnings = data.warnings;
    model = buildModel(data);
    // Gancho de depuracion para tests/check.py (solo lectura).
    window.__rutas = { model };
    model.quimica = fusionaExtras(quimica, extras);
    model.molSizes = medidas;
  } catch (error) {
    warnings = [`No se pudieron cargar los datos (${error.message}).`];
    model = buildModel({ temas: [], relaciones: [] });
  }
  // El panel existe desde el principio y consulta el indice cuando este llega.
  const indiceRef = { buscar: (k) => indice?.buscar(k) ?? null };
  panel = crearPanel({ model, indice: indiceRef, onCerrarUsuario: alCerrarPanel });
  render();
  // Tras el primer pintado: se construye el indice de compuestos (una sola vez).
  setTimeout(() => {
    performance.mark("indice-inicio");
    indice = buildCompuestos(model);
    if (window.__rutas) window.__rutas.indice = indice;
    performance.mark("indice-fin");
    performance.measure("indice-compuestos", "indice-inicio", "indice-fin");
    render();
  }, 0);
}

init();
