// Panel de compuesto: cajon lateral (escritorio) o pantalla completa (movil) con un <dialog>
// nativo. Todo sale de los datos: pasos de las rutas, relaciones y apuntes.

import { TEMAS, TIPOS } from "./config.js";
import { apuntesDe } from "./compuestos.js";
import { el, cleanField, cleanMetabolito } from "./util.js";
import { attachHoverCards } from "./hovercard.js";

const LIMITE = 1;
const PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov";

const DIR_TEXTO = { in: "se consume", out: "se libera" };

// Lista con tope: las primeras LIMITE filas visibles y el resto en un <details>.
function listaTope(items, etiqueta, clase = "pc-lista") {
  const visibles = items.slice(0, LIMITE);
  const resto = items.slice(LIMITE);
  const aLi = (x) => (x instanceof HTMLLIElement ? x : el("li", {}, x));
  const ul = el("ul", { class: clase }, visibles.map(aLi));
  if (!resto.length) return ul;
  return el("div", {},
    ul,
    el("details", { class: "pc-mas" },
      el("summary", { text: `${etiqueta(items.length)}` }),
      el("ul", { class: clase }, resto.map(aLi))));
}

function seccion(titulo, ...hijos) {
  const contenido = hijos.flat().filter(Boolean);
  if (!contenido.length) return null;
  return el("section", { class: "pc-sec" }, el("h3", { class: "pc-sec-titulo", text: titulo }), ...contenido);
}

function temaDot(n) {
  return el("span", { class: `pc-dot t-${n}`, "aria-hidden": "true" });
}

function rutaLink(rutaId, nombre, tema) {
  return el("a", { class: `pc-ruta t-${tema}`, href: `#ruta=${encodeURIComponent(rutaId)}` }, nombre);
}

// Boton a otro compuesto (navega dentro del panel).
function compLink(nombre, sigla, texto) {
  return el("button", {
    type: "button",
    class: "pc-comp",
    "data-compuesto": nombre,
    "data-sigla": sigla || null,
    text: texto ?? nombre,
  });
}

// Filas de pasos agrupadas por tema, con tope y "Ver los N pasos".
function pasosPorTema(registros, etiquetaRol) {
  const porTema = new Map();
  for (const r of registros) {
    if (!porTema.has(r.tema)) porTema.set(r.tema, []);
    porTema.get(r.tema).push(r);
  }
  const grupos = [...porTema.entries()].sort((a, b) => a[0] - b[0]);
  const todos = registros.length;
  const filas = [];
  for (const [tema, lista] of grupos) {
    filas.push(el("h4", { class: `pc-tema t-${tema}` },
      temaDot(tema),
      el("span", { text: `Tema ${tema} · ${TEMAS[tema]?.corto ?? ""}`.trim() })));
    for (const r of lista) {
      filas.push(el("a", { class: `pc-paso t-${r.tema}`, href: `#ruta=${encodeURIComponent(r.rutaId)}&paso=${r.n}` },
        el("span", { class: "pc-paso-n", text: `Paso ${r.n}` }),
        el("span", { class: "pc-paso-txt" },
          el("span", { class: "pc-paso-ruta", text: r.nombre }),
          null),
        etiquetaRol ? el("span", { class: "pc-paso-dir", text: etiquetaRol(r) })
          : r.rol === "cofactor" ? el("span", { class: "pc-paso-dir", text: "cofactor" }) : null));
    }
  }
  if (todos <= LIMITE) return el("div", { class: "pc-pasos" }, filas);
  // Muestra los primeros LIMITE pasos (con su cabecera de tema); el resto, plegado.
  let vistos = 0;
  let corte = filas.length;
  filas.forEach((f, idx) => {
    if (!f.classList.contains("pc-paso")) return;
    if (vistos === LIMITE && corte === filas.length) corte = idx;
    vistos++;
  });
  const cabeza = filas.slice(0, corte);
  const cola = filas.slice(corte);
  return el("div", { class: "pc-pasos" },
    cabeza,
    el("details", { class: "pc-mas" },
      el("summary", { text: `Ver ${todos} pasos` }),
      cola));
}

function heroEl(e) {
  const caja = el("div", { class: "pc-foto" });
  const src = e.cid ? `assets/mol/${e.cid}.png` : e.img ?? null;
  const texto = () => el("div", { class: "pc-foto-texto", text: e.nombre });
  if (!src) {
    caja.append(texto());
  } else {
    const img = el("img", { src, alt: `Estructura química de ${e.en || e.nombre}`, decoding: "async" });
    let intentos = 0;
    img.addEventListener("error", () => {
      intentos++;
      if (intentos === 1 && e.cid) {
        img.src = `${PUBCHEM}/rest/pug/compound/cid/${e.cid}/PNG?image_size=large`;
        return;
      }
      caja.replaceChildren(texto());
    });
    caja.append(img);
  }
  return caja;
}

function enlacesEl(e) {
  const enlaces = [];
  if (e.cid) {
    enlaces.push(el("a", { class: "pc-enlace", href: `${PUBCHEM}/compound/${e.cid}`, target: "_blank", rel: "noopener" },
      "Ficha en PubChem"));
  }
  if (e.enlace) {
    enlaces.push(el("a", { class: "pc-enlace", href: e.enlace, target: "_blank", rel: "noopener" }, "Ficha en ChEBI"));
  }
  return enlaces.length ? el("p", { class: "pc-enlaces" }, enlaces) : null;
}

export function crearPanel({ model, indice, onCerrarUsuario }) {
  attachHoverCards();
  const dialogo = el("dialog", { class: "panel-comp", "aria-labelledby": "pc-titulo" });
  const cuerpo = el("div", { class: "pc-cuerpo" });
  const cerrarBtn = el("button", { type: "button", class: "pc-cerrar btn", text: "Cerrar" });
  const cabecera = el("div", { class: "pc-cab" }, cerrarBtn);
  dialogo.append(cabecera, cuerpo);
  document.body.append(dialogo);

  let abiertoKey = null;
  let origen = null;

  cerrarBtn.addEventListener("click", () => dialogo.close());
  // Clic en el fondo cierra (el <dialog> ocupa la pantalla en movil).
  dialogo.addEventListener("click", (ev) => {
    if (ev.target === dialogo) dialogo.close();
  });
  dialogo.addEventListener("close", () => {
    document.documentElement.classList.remove("panel-abierto");
    const o = origen;
    origen = null;
    abiertoKey = null;
    if (o && o.isConnected) o.focus({ preventScroll: true });
    onCerrarUsuario?.();
  });

  function contenido(e, nombreFallback) {
    const frag = [];
    const extra = []; // secciones que se pliegan (ver mas detalles)
    if (!e) {
      frag.push(el("h2", { id: "pc-titulo", class: "pc-titulo", text: nombreFallback }));
      frag.push(el("p", { class: "pc-vacio", text: "Este nombre no aparece en las rutas ni tiene estructura en los datos." }));
      return frag;
    }

    const titulo = el("h2", { id: "pc-titulo", class: "pc-titulo", tabindex: "-1" }, e.nombre);
    const sub = [];
    if (e.sigla) sub.push(el("span", { class: "pc-sigla", text: e.sigla }));
    if (e.acronimo && e.acronimo.toLowerCase() !== e.nombre.toLowerCase()) sub.push(el("span", { class: "pc-acr", text: e.acronimo }));
    const cabeza = el("header", { class: "pc-cabeza" },
      heroEl(e),
      el("div", { class: "pc-id" },
        titulo,
        sub.length ? el("p", { class: "pc-subtitulo" }, sub) : null,
        e.esquema ? el("p", { class: "pc-esquema", text: "Esquema genérico, no la estructura exacta." }) : null,
        ));
    frag.push(cabeza);
    // Nombre en ingles y enlaces externos: se pliegan para dejar lo esencial a la vista.
    extra.unshift(e.en ? el("p", { class: "pc-en" }, "Nombre en inglés: ", el("span", { text: e.en })) : null, enlacesEl(e));

    // Resumen: en cuantas rutas y temas aparece.
    const temas = [...e.temas].sort((a, b) => a - b);
    const resumen = el("div", { class: "pc-resumen" },
      el("p", { class: "pc-cuenta", text: e.nRutas
        ? `Aparece en ${e.nRutas} ${e.nRutas === 1 ? "ruta" : "rutas"}`
        : "No aparece como sustrato, producto ni cofactor en ninguna ruta." }),
      );
    // Los temas en que aparece se pliegan (la cifra de arriba ya los resume).
    if (temas.length) extra.unshift(el("ul", { class: "pc-temas", "aria-label": "Temas" }, temas.map((n) => el("li", {},
      el("a", { class: `pc-tema-chip t-${n}`, href: `#tema=${n}` }, temaDot(n), el("span", { text: `Tema ${n}` }))))));
    frag.push(resumen);

    // Un cofactor (ATP, NAD+...) entra y sale en los pasos como etiqueta: cuenta como
    // consumido (flecha que entra) o producido (flecha que sale), marcado como cofactor.
    const cofactor = e.cofactorEn.map((r) => ({ ...r }));
    const cofIn = cofactor.filter((r) => r.d === "in").map((r) => ({ ...r, rol: "cofactor" }));
    const cofOut = cofactor.filter((r) => r.d === "out").map((r) => ({ ...r, rol: "cofactor" }));
    const cofResto = cofactor.filter((r) => r.d !== "in" && r.d !== "out");
    const producidos = [...e.producidoEn.map((r) => ({ ...r })), ...cofOut];
    const consumidos = [...e.consumidoEn.map((r) => ({ ...r })), ...cofIn];

    frag.push(seccion("Se produce en", producidos.length
      ? pasosPorTema(producidos)
      : el("p", { class: "pc-vacio", text: "No aparece como producto en ningún paso." })));

    frag.push(seccion("Se consume en", consumidos.length
      ? pasosPorTema(consumidos)
      : el("p", { class: "pc-vacio", text: "No aparece como sustrato en ningún paso." })));

    if (cofResto.length) {
      extra.push(seccion("Participa como cofactor o molécula energética",
        pasosPorTema(cofResto, (r) => (r.d && DIR_TEXTO[r.d]) || "participa")));
    }

    // Recorridos: de donde viene y a donde va, paso a paso.
    const recorridos = [];
    const vistosPaso = new Set();
    for (const r of [...producidos, ...consumidos]) {
      const clave = `${r.rutaId}#${r.n}`;
      if (vistosPaso.has(clave)) continue;
      vistosPaso.add(clave);
      recorridos.push(r);
    }
    recorridos.sort((a, b) => a.tema - b.tema || a.rutaId.localeCompare(b.rutaId) || a.n - b.n);
    if (recorridos.length) {
      const filas = recorridos.map((r) => flujoEl(r, e));
      extra.push(seccion("De dónde viene y a dónde va", listaTope(filas, (n) => `Ver los ${n} recorridos`, "pc-flujos")));
    }

    // Relaciones entre rutas por este metabolito (relaciones.json y conexiones).
    if (e.relaciones.length) {
      const items = e.relaciones.map((rel) => {
        const a = model.byId.get(rel.source);
        const b = model.byId.get(rel.target);
        if (!a || !b) return null;
        const tipo = TIPOS[rel.tipo]?.label ?? "";
        return el("li", { class: "pc-rel" },
          rutaLink(a.id, a.nombre, a.tema),
          el("span", { class: "pc-flecha", "aria-hidden": "true", text: " → " }),
          rutaLink(b.id, b.nombre, b.tema),
          tipo ? el("span", { class: "pc-tipo", text: ` (${tipo})` }) : null,
          rel.nota ? el("p", { class: "pc-nota", text: rel.nota }) : null);
      }).filter(Boolean);
      if (items.length) extra.push(seccion("Relaciones entre rutas", listaTope(items, (n) => `Ver las ${n} relaciones`, "pc-rels")));
    }

    // Lo que dicen los apuntes: citas literales de resumen, regulacion, enfermedades y notas.
    const apuntes = apuntesDe(e, model);
    if (apuntes.length) {
      const citas = apuntes.map((c) => el("blockquote", { class: `pc-cita t-${c.tema}` },
        el("p", { text: `“${c.texto}”` }),
        el("footer", {},
          el("a", { href: `#ruta=${encodeURIComponent(c.rutaId)}`, text: c.ruta }),
          el("span", { text: ` · Tema ${c.tema} · ${c.campo}` }))))
      extra.push(seccion("Lo que dicen los apuntes", listaTope(citas, (n) => `Ver los ${n} fragmentos`, "pc-citas")));
    }

    if (extra.some(Boolean)) {
      frag.push(el("details", { class: "pc-plegado" },
        el("summary", { text: "Más sobre este compuesto" }),
        extra.filter(Boolean)));
    }
    extra.push(el("p", { class: "pc-pie", text: "Todo lo de este panel sale de las rutas y de quimica.json; no hay datos externos salvo las fichas enlazadas." }));
    return frag;
  }

  // Un paso del recorrido: anterior → este → siguiente, cada compuesto es un boton.
  function flujoEl(r, e) {
    let izq;
    let der;
    const esSust = r.rol === "sustrato";
    if (esSust) {
      izq = r.viene;
      der = r.prod;
    } else {
      izq = r.sust;
      der = r.va;
    }
    const comp = (c) => compLink(c.nombre, c.sigla);
    const nodo = (c) => el("li", { class: "pc-flujo-nodo" }, comp(c));
    const actual = el("li", { class: "pc-flujo-nodo pc-flujo-actual", "aria-current": "true" },
      el("span", { class: "pc-comp-actual", text: e.nombre }));
    const partes = [];
    if (izq.length) {
      izq.forEach((c) => partes.push(nodo(c)));
      partes.push(el("li", { class: "pc-flujo-flecha", "aria-hidden": "true", text: "→" }));
    } else {
      partes.push(el("li", { class: "pc-flujo-borde", text: "inicio" }));
      partes.push(el("li", { class: "pc-flujo-flecha", "aria-hidden": "true", text: "→" }));
    }
    partes.push(actual);
    if (der.length) {
      partes.push(el("li", { class: "pc-flujo-flecha", "aria-hidden": "true", text: "→" }));
      der.forEach((c) => partes.push(nodo(c)));
    } else {
      partes.push(el("li", { class: "pc-flujo-flecha", "aria-hidden": "true", text: "→" }));
      partes.push(el("li", { class: "pc-flujo-borde", text: "fin" }));
    }
    const rolTexto = esSust ? "consume" : "produce";
    return el("div", { class: `pc-flujo t-${r.tema}` },
      el("p", { class: "pc-flujo-cab" },
        el("a", { href: `#ruta=${encodeURIComponent(r.rutaId)}&paso=${r.n}` }, `Paso ${r.n} · ${r.nombre}`),
        el("span", { text: ` (${rolTexto})` })),
      el("ol", { class: "pc-flujo-lista" }, partes));
  }

  function abrir(key, opener) {
    const e = key ? indice.buscar(key) : null;
    const nombreFallback = key ? cleanMetabolito(key, 60) : "Compuesto";
    const claveVista = e ? e.id : `texto:${key}`;
    if (dialogo.open && abiertoKey === claveVista) return;
    abiertoKey = claveVista;
    cuerpo.replaceChildren(...contenido(e, nombreFallback));
    cuerpo.scrollTop = 0;
    dialogo.setAttribute("aria-labelledby", "pc-titulo");
    if (!dialogo.open) {
      origen = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      document.documentElement.classList.add("panel-abierto");
      if (typeof dialogo.showModal === "function") dialogo.showModal();
      else dialogo.setAttribute("open", "");
    }
    const t = cuerpo.querySelector("#pc-titulo");
    if (t) requestAnimationFrame(() => t.focus({ preventScroll: true }));
  }

  function cerrar() {
    if (dialogo.open) dialogo.close();
  }

  return {
    abrir,
    cerrar,
    estaAbierto: () => dialogo.open,
  };
}

