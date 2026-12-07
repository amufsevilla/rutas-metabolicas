// Ventana de detalle de una cadena: dialogo modal (centrado en escritorio, hoja inferior en el movil).
// Se abre al pulsar una cadena y NO mueve el mapa. Mientras esta abierta, el mapa y la barra quedan
// inertes (no reciben foco ni puntero). Contenido: ruta, familia, tema, compartimentos, resumen, diagrama
// completo de la cadena (estructuras, enzimas, cofactores, pasos), regulacion, conexiones y acciones.
import { ZONA_TITULO, imagenDe } from "./cadenas-datos.js";
import { ubicacionDe } from "./ubicaciones.js";
import { datosTip, ocultar as ocultarGlobo } from "./tooltip.js";

const FOCO = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

function crear(tag, props = {}, hijos = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "text") n.textContent = v;
    else if (k === "class") n.className = v;
    else if (k === "dataset") Object.assign(n.dataset, v);
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : String(v));
  }
  n.append(...hijos.filter((h) => h !== null && h !== undefined));
  return n;
}

export function crearPopup({ modelo, cad, quimica = {}, manifiesto = {}, nombreFamilia = (f) => f, alCerrar = () => {}, alVerEnMapa = () => {}, alAbrirConexion = () => {} }) {
  const fondo = document.getElementById("popup-fondo");
  const dialogo = document.getElementById("popup");
  const cuerpo = document.getElementById("popup-cuerpo");
  const inertes = [".barra-sup", ".cuerpo"].map((s) => document.querySelector(s)).filter(Boolean);
  let abierto = null;
  let disparador = null;

  function setInerte(on) { for (const el of inertes) el.inert = on; }

  function contenido(c, r) {
    const ub = ubicacionDe(r.id);
    const sec = (ub.secundarias || []).map((z) => ZONA_TITULO[z] || z);
    const color = modelo.colorDe(r.familia);
    const cabecera = crear("header", { class: "popup-cab" }, [
      crear("span", { class: "popup-fam", style: `--fam:${color}`, text: nombreFamilia(r.familia) }),
      crear("h2", { id: "popup-tit", tabindex: "-1", text: r.nombre }),
      crear("p", { class: "popup-meta", text: `Tema ${r.tema} · ${c.pasos} ${c.pasos === 1 ? "paso" : "pasos"} · ${c.n} compuestos · ${c.enzimas} enzimas` }),
      crear("p", { class: "popup-resumen", text: r.localizacion || "Localización no indicada en el texto." }),
    ]);
    const ubicacion = crear("p", { class: "popup-ubic" }, [
      crear("strong", { text: "Ubicación: " }), document.createTextNode(ZONA_TITULO[ub.primaria] || ub.primaria),
    ]);
    const tambien = sec.length ? crear("p", { class: "popup-ubic", text: `También ocurre en: ${sec.join(", ")}` }) : null;

    // Diagrama completo: compuestos (imagen o losa con su nombre, numero de paso) y flechas con enzima y cofactores
    const pasos = [];
    c.nodos.forEach((nd, i) => {
      const src = imagenDe(nd.base, quimica, manifiesto);
      // Casilla de la estructura: marcador con el nombre (mismo tamano que la imagen) hasta que la imagen decodifica
      // (fundido, sin salto de diseno). Sin imagen, la losa con el nombre.
      const nombre = nd.full || nd.nombre;
      const casilla = crear("div", { class: src ? "popup-foto pendiente" : "popup-losa", "aria-hidden": "true" }, src ? [crear("span", { class: "popup-foto-txt", text: nombre })] : [document.createTextNode(nombre)]);
      if (src) {
        const img = crear("img", { src, alt: "", draggable: "false", class: "popup-img", decoding: "async", loading: "eager" });
        const listo = () => { casilla.classList.remove("pendiente"); img.classList.add("lista"); };
        const sinImagen = () => { img.remove(); casilla.className = "popup-losa"; casilla.replaceChildren(document.createTextNode(nombre)); };
        img.addEventListener("error", sinImagen);
        if (img.decode) img.decode().then(listo, () => {}); else img.addEventListener("load", listo);
        casilla.append(img);
      }
      pasos.push(crear("figure", { class: "popup-paso", ...datosTip(nombre, i === 0 ? "Sustrato" : `Producto del paso ${i}`) }, [
        crear("span", { class: "popup-num", text: String(i + 1) }),
        casilla,
        crear("figcaption", { text: nombre }),
      ]));
      const f = c.flechas[i];
      if (f) {
        const raw = c.flechas[i];
        const cof = f.chips.length ? f.chips.join(" · ") : "";
        pasos.push(crear("div", { class: "popup-flecha", "aria-hidden": "false" }, [
          crear("span", { class: "popup-enz", text: f.enzima || "", ...datosTip(f.enzima || "", `Paso ${i + 1}${raw.cof ? ` · Cofactores: ${raw.cof}` : ""}`) }),
          crear("span", { class: "popup-glifo", "aria-hidden": "true", text: "→" }),
          cof ? crear("span", { class: "popup-chip", text: cof, ...datosTip(raw.cof || cof, `Cofactores del paso ${i + 1}`) }) : null,
        ]));
      }
    });
    const diagrama = crear("section", { class: "popup-diagrama", "aria-label": "Pasos de la ruta" }, [
      crear("h3", { text: "Ruta paso a paso" }),
      crear("div", { class: "popup-cadena" }, pasos),
    ]);

    // Regulacion: una linea por regulador
    const reg = r.regulacionClasif || { activa: [], inhibe: [] };
    const lineas = [...reg.activa.map((t) => ["+", "popup-act", t]), ...reg.inhibe.map((t) => ["−", "popup-inh", t])];
    const regulacion = crear("section", { class: "popup-reg" }, [
      crear("h3", { text: "Regulación" }),
      lineas.length
        ? crear("ul", { class: "popup-lista" }, lineas.map(([s, cl, t]) => crear("li", { class: cl, ...datosTip(t, "") }, [crear("span", { class: "popup-signo", "aria-hidden": "true", text: s }), crear("span", { class: "popup-texto", text: t })])))
        : crear("p", { class: "popup-vacio", text: "Sin regulación descrita en el texto del tema." }),
    ]);

    // Conexiones: entradas y salidas (filas pulsables; abren la otra cadena sin mover el mapa)
    const rels = cad.relaciones.filter((e) => e.de === r.id || e.a === r.id);
    const filas = rels.map((e) => {
      const salida = e.de === r.id;
      const otro = salida ? e.a : e.de;
      const nombre = modelo.porId.get(otro)?.nombre || otro;
      return crear("li", {}, [crear("button", {
        type: "button", class: "popup-conexion", dataset: { id: otro },
        onclick: () => alAbrirConexion(otro), ...datosTip(nombre, salida ? "Salida: abrir esta ruta" : "Entrada: abrir esta ruta"),
      }, [
        crear("span", { class: "popup-dir", "aria-hidden": "true", text: salida ? "→" : "←" }),
        crear("span", { class: "popup-texto", text: nombre }),
        e.metabolito ? crear("span", { class: "popup-met", text: e.metabolito }) : null,
      ])]);
    });
    const conexiones = crear("section", { class: "popup-con" }, [
      crear("h3", { text: "Conexiones" }),
      filas.length ? crear("ul", { class: "popup-lista" }, filas) : crear("p", { class: "popup-vacio", text: "Sin conexiones con otras rutas en los datos." }),
    ]);

    const acciones = crear("div", { class: "popup-acciones" }, [
      crear("button", { type: "button", class: "popup-mapa", text: "Ver en el mapa", onclick: () => cerrar({ conservar: true, mapa: r.id }) }),
      crear("a", { class: "btn-principal", href: `index.html#ruta=${encodeURIComponent(r.id)}`, text: "Ver ruta completa" }),
    ]);

    return [cabecera, crear("div", { class: "popup-cols" }, [ubicacion, tambien]), diagrama, regulacion, conexiones, acciones].filter(Boolean);
  }

  function abrir(id, trigger = null) {
    const c = cad.porId.get(id);
    const r = modelo.porId.get(id);
    if (!c || !r) return false;
    ocultarGlobo();   // ningun globo de la capa del mapa mientras la ventana esta abierta
    abierto = id;
    disparador = trigger || document.activeElement;
    cuerpo.replaceChildren(...contenido(c, r));
    setInerte(true);
    fondo.hidden = false;
    dialogo.scrollTop = 0;
    document.getElementById("popup-tit").focus();
    return true;
  }

  // Cierra. opts.conservar: no quita la seleccion (Ver en el mapa); opts.cambiando: va a abrir otra cadena.
  function cerrar(opts = {}) {
    if (!abierto) return;
    const id = abierto;
    abierto = null;
    fondo.hidden = true;
    setInerte(false);
    if (!opts.conservar && !opts.cambiando) alCerrar(id);
    if (opts.mapa) alVerEnMapa(opts.mapa);
    const g = document.querySelector(`g.cad[data-id="${CSS.escape(id)}"]`);
    const destino = g || disparador;
    disparador = null;
    if (destino && destino.focus) destino.focus({ preventScroll: true });
  }

  fondo.addEventListener("click", (e) => { if (e.target === fondo) cerrar(); });
  document.getElementById("popup-x").addEventListener("click", () => cerrar());
  dialogo.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); cerrar(); return; }
    if (e.key !== "Tab") return;
    const f = [...dialogo.querySelectorAll(FOCO)].filter((x) => !x.disabled && x.getClientRects().length);
    if (!f.length) return;
    const primero = f[0], ultimo = f[f.length - 1];
    const dentro = dialogo.contains(document.activeElement);
    if (e.shiftKey && (!dentro || document.activeElement === primero)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && (!dentro || document.activeElement === ultimo)) { e.preventDefault(); primero.focus(); }
  });

  return {
    abrir,
    cerrar,
    get abierto() { return abierto; },
  };
}
