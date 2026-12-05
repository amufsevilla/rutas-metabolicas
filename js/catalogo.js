// Catalogo de compuestos (#compuestos). Por defecto muestra los 24 compuestos mas
// conectados; la busqueda y "Ver todos" amplian la lista. Cada tarjeta abre el panel.
// Lo que no es un compuesto concreto (categorias genericas) se excluye.

import { el, normKey } from "./util.js";

const VISIBLES = 24;

// Categorias y frases genericas que no son compuestos (claves normalizadas, sin acentos).
// Solo se excluyen procesos, frases, estados y categorias genericas: no son compuestos.
// Las clases reales (lipoproteinas, fosfolipidos, triacilgliceroles, aminoacidos, H+...) se quedan.
const EXCLUIR_EXACTO = new Set([
  "energia", "moleculas comunes", "comida", "intermediarios metabolicos", "monomeros estructurales",
  "metabolitos", "compuestos", "sustancias", "moleculas", "otros", "ninguno", "ninguna",
  "productos", "sustratos", "nutrientes", "hormonas",
  "tejidos perifericos", "celulas beta pancreaticas", "hemoglobina glucosilada", "gradiente electroquimico de h+",
]);
const EXCLUIR_PATRON = new RegExp("^(" + [
  "intermediarios?", "monomeros?", "productos? ", "sustratos? ", "sintesis", "lipogenesis", "lipolisis",
  "glucolisis", "gluconeogenesis", "captacion", "bombea", "h del", "acidos? grasos captados",
  "celulas", "tejidos", "gradiente", 
].join("|") + ")");

export function esCompuestoConcreto(nombre) {
  const k = normKey(nombre);
  return !!k && !EXCLUIR_EXACTO.has(k) && !EXCLUIR_PATRON.test(k);
}

export function renderCatalogo(model, indice) {
  const root = el("article", { class: "vista catalogo" });
  root.dataset.titulo = "Compuestos";

  const todos = indice.entidades
    .filter((e) => e.nRutas > 0 && (e.cid || e.img || e.nRutas >= 2))
    .filter((e) => esCompuestoConcreto(e.nombre))
    .sort((a, b) => b.nRutas - a.nRutas || a.nombre.localeCompare(b.nombre, "es"));

  const buscador = el("input", {
    type: "search",
    id: "cat-buscar",
    class: "cat-buscar",
    placeholder: "Buscar un compuesto, p. ej. ATP o piruvato",
    autocomplete: "off",
  });
  const contador = el("p", { class: "cat-contador", "aria-live": "polite" });
  const grid = el("div", { class: "cat-grid" });
  const btnTodos = el("button", { type: "button", class: "btn-tog cat-todos", "aria-expanded": "false", text: "Ver todos" });

  const textoDe = (e) => normKey([e.nombre, e.sigla, e.acronimo, e.en].join(" "));
  let verTodos = false;

  function tarjeta(e) {
    const src = e.cid ? `assets/mol/${e.cid}.png` : e.img ?? null;
    const foto = el("div", { class: "cat-foto" });
    const texto = () => el("span", { class: "cat-foto-texto", text: e.sigla || e.nombre });
    if (!src) {
      foto.append(texto());
    } else {
      const img = el("img", { src, alt: "", loading: "lazy", decoding: "async" });
      img.addEventListener("error", () => foto.replaceChildren(texto()));
      foto.append(img);
    }
    return el("button", {
      type: "button",
      class: "cat-card",
      "data-compuesto": e.id,
      "aria-label": `${e.nombre}: ${e.nRutas} ${e.nRutas === 1 ? "ruta" : "rutas"}`,
    },
      foto,
      el("span", { class: "cat-nombre", text: e.nombre }),
      el("span", { class: "cat-n", text: `${e.nRutas} ${e.nRutas === 1 ? "ruta" : "rutas"}` }));
  }

  function pinta() {
    const q = normKey(buscador.value);
    const buscando = q.length > 0;
    const coincidencias = todos.filter((e) => !q || textoDe(e).includes(q));
    const lista = buscando || verTodos ? coincidencias : coincidencias.slice(0, VISIBLES);
    grid.replaceChildren(...lista.map(tarjeta));
    const hayMas = !buscando && coincidencias.length > VISIBLES;
    btnTodos.hidden = !hayMas;
    btnTodos.textContent = verTodos ? "Ver menos" : `Ver todos (${coincidencias.length})`;
    btnTodos.setAttribute("aria-expanded", String(verTodos));
    contador.textContent = coincidencias.length
      ? (buscando ? `${coincidencias.length} ${coincidencias.length === 1 ? "resultado" : "resultados"}` : "")
      : "Ningún compuesto coincide con la búsqueda.";
  }

  buscador.addEventListener("input", pinta);
  btnTodos.addEventListener("click", () => { verTodos = !verTodos; pinta(); });

  root.append(
    el("h1", { text: "Compuestos" }),
    el("div", { class: "cat-barra" },
      el("label", { for: "cat-buscar", class: "cat-etiqueta", text: "Buscar" }),
      buscador),
    contador,
    grid,
    el("div", { class: "cat-pie" }, btnTodos));
  pinta();
  return root;
}
