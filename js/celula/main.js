// Arranque del mapa interactivo: carga de datos, vista SVG, menu, busqueda y paneles.
import { cargarModelo, nombreFamilia, normaliza } from "./mapa-modelo.js";
import { crearVista } from "./mapa-vista.js";
import { construirCadenas, reservasNivel2, ZONA_TITULO } from "./cadenas-datos.js";
import { COLOCACION } from "./layout-estatico.js";
import { ubicacionDe } from "./ubicaciones.js";
import { crearCapaCadenas } from "./cadenas-capa.js";
import { ESCENA_MITOCONDRIA, MIGAS } from "./mapa-escenas.js";
import { iniciarTooltips, reposicionarTooltip, datosTip } from "./tooltip.js";
import { crearPopup } from "./popup.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const INDEX = "index.html";
const ESCALA = { celula: { unidades: 560, texto: "10 µm (aprox.)" }, mitocondria: { unidades: 370, texto: "1 µm (aprox.)" } };
// Flujos principales del mapa: se muestran al abrir la pagina (clicables).
const FLUJOS_PRINCIPALES = [
  { texto: "Glucólisis → Ciclo de Krebs", pista: "vía piruvato", desde: "glucolisis" },
  { texto: "β-oxidación → Ciclo de Krebs", pista: "acetil-CoA", desde: "beta-oxidacion-mitocondrial" },
  { texto: "Ciclo de Krebs → cadena respiratoria", pista: "NADH y FADH₂", desde: "ciclo-krebs" },
  { texto: "Ciclo de Krebs → biosíntesis de aminoácidos", pista: "intermediarios", desde: "ciclo-krebs" },
  { texto: "Ciclo de la urea ↔ Ciclo de Krebs", pista: "fumarato", desde: "ciclo-urea" },
];

function crearEl(tag, props = {}, hijos = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "text") n.textContent = v;
    else if (k === "dataset") Object.assign(n.dataset, v);
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const h of hijos) n.append(h);
  return n;
}

async function iniciar() {
  let modelo;
  try {
    modelo = await cargarModelo("");
  } catch (err) {
    $("#ficha").textContent = "No se pudieron cargar los datos de las rutas.";
    console.error(err);
    return;
  }

  // Cadenas de las 132 rutas (datos de la pagina; quimica y manifiesto solo para las imagenes)
  const leerJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const [quimica, manifiesto] = await Promise.all([leerJson("assets/quimica.json"), leerJson("assets/extra/manifest.json")]);
  // Reservas del nivel 2: complejos, rotulos y gradiente de H+ de la escena mitocondrial (las cadenas no los pisan)
  const reservas2 = reservasNivel2();
  // Rotulos completos (un globo para toda la pagina): el mapa lo alimenta con data-tip
  iniciarTooltips({ caja: $("#lienzo-caja") });
  let vista = null;
  // Area del lienzo que los controles flotantes ocupan (la miniatura abierta, si la hay): el encuadre no la pisa
  const margenesMapa = () => {
    const lz = $("#lienzo").getBoundingClientRect();
    const m = { l: 12, r: 12, t: 12, b: 28 };   // respiro; la barra de escala va abajo a la derecha
    const mini = $("#minimapa");
    if (mini && getComputedStyle(mini).display !== "none") {
      const r = mini.getBoundingClientRect();
      m.l = Math.max(m.l, r.right - lz.left + 12);
      m.b = Math.max(m.b, lz.bottom - r.top + 12);
    }
    return m;
  };
  let fichaId = null;   // ruta mostrada en la ficha aunque no este en el mapa
  // Ventana de detalle: se abre al pulsar una cadena (sin mover el mapa)
  let popup = null;
  let cad = null;
  let capa = null;

  // Primero se dibuja la celula (organulos y compartimentos): sus zonas se conocen sin calcular las cadenas.
  // Despues se calcula la colocacion de las 132 cadenas (la parte pesada) y se monta su capa sobre el mapa.
  const zonasCadenas = new Set(modelo.rutas.map((r) => ubicacionDe(r.id).primaria));
  vista = crearVista({ svg: $("#lienzo"), modelo, alCambiar: (r) => actualizar(r), alFueraMapa: (id) => llevarA(id), cadenas: null, zonas: zonasCadenas });
  vista.irA("celula");
  // Deja que el navegador pinte el mapa base antes de la colocacion de las cadenas
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  cad = construirCadenas({ rutas: modelo.rutas, relaciones: modelo.relaciones, colorFamilia: modelo.colorDe, reservas2, precalculado: COLOCACION });
  capa = crearCapaCadenas({
    cad, overlay: $("#capa-mol"), quimica, manifiesto,
    alSeleccionar: (id) => { vista.seleccionar(id); popup.abrir(id); },
    nombreFamilia,
    margenes: margenesMapa,
  });
  vista.adjuntarCadenas(capa);
  popup = crearPopup({
    modelo, cad, quimica, manifiesto, nombreFamilia,
    alCerrar: () => vista.limpiarSeleccion(),
    alVerEnMapa: (id) => { const t = capa.objetivo(id); if (t) vista.volarA(t.cx, t.cy, t.k, 600); },
    alAbrirConexion: (id) => { popup.cerrar({ cambiando: true }); vista.seleccionar(id); popup.abrir(id); },
  });
  // Doble clic (o doble toque) en una cadena: vuelo a su nivel 3
  // (el doble clic en el lienzo lo gestiona mapa-vista: zoom 2x en el punto; no selecciona ni vuela)
  const svgEl = $("#lienzo");
  const esPantallaMovil = () => window.matchMedia("(max-width: 700px)").matches;

  // ----- Familias, capas, tejidos, listas -----
  function construirFamilias() {
    const lista = $("#lista-familias");
    lista.replaceChildren(...modelo.familias.map((f) => crearEl("li", {}, [
      crearEl("label", { class: "fila-familia", ...datosTip(`${f.nombre}: ${f.rutas.length} rutas`, "Casilla: muestra u oculta sus cadenas") }, [
        crearEl("input", { type: "checkbox", checked: true, dataset: { familia: f.id }, onchange: (e) => vista.setFamilia(f.id, e.target.checked) }),
        crearEl("span", { class: "muestra-color", style: `--fam:${f.color}` }),
        crearEl("span", { text: `${f.nombre} (${f.rutas.length})` }),
      ]),
    ])));
    const leyenda = $("#leyenda-familias");
    leyenda.replaceChildren(...modelo.familias.map((f) => crearEl("li", {}, [
      crearEl("span", { class: "muestra-color", style: `--fam:${f.color}` }),
      crearEl("span", { text: f.nombre }),
    ])));
  }

  const TEJIDOS = ["Hígado", "Corazón"];
  function construirTejidos() {
    for (const id of ["#chips-tejidos", "#chips-tejidos-panel"]) {
      $(id).replaceChildren(...TEJIDOS.map((t) => crearEl("button", {
        type: "button", class: "chip-tejido", dataset: { tejido: t }, "aria-pressed": "false",
        onclick: () => vista.setTejido(vista.estado.tejido === t ? null : t),
        text: t,
      })));
    }
    $$(".contexto .chip-tejido").forEach((b) => b.addEventListener("click", () => vista.setTejido(vista.estado.tejido === b.dataset.tejido ? null : b.dataset.tejido)));
  }

  let listaRutasLista = false;
  function asegurarListaRutas() { if (!listaRutasLista) { listaRutasLista = true; construirListaRutas(); } }
  function construirListaRutas() {
    const cont = $("#lista-rutas");
    cont.replaceChildren(...modelo.familias.map((f) => crearEl("details", { class: "grupo-familia", open: f.id === "carbohidratos" }, [
      crearEl("summary", { text: `${f.nombre} (${f.rutas.length})` }),
      crearEl("ul", { class: "rutas-lista" }, f.rutas.map((id) => crearEl("li", {}, [
        crearEl("button", { type: "button", class: "ruta-btn", dataset: { ruta: id }, onclick: () => llevarA(id), text: modelo.porId.get(id).nombre, ...datosTip(modelo.porId.get(id).nombre, modelo.familias.find((x) => x.id === f.id).nombre) }),
      ]))),
    ])));
  }

  // ----- Navegacion entre rutas -----
  // Toda ruta esta en el mapa (su cadena); en el nivel 2 solo las mitocondriales.
  function enEscena(id) {
    return !!cad?.pos1.has(id);
  }

  function llevarA(id) {
    const r = modelo.porId.get(id);
    if (!r) return;
    if (vista.escenaId !== "celula") vista.irA("celula");
    const t = capa?.objetivo(id);
    if (t) {
      // Busqueda, menu o lista: el mapa se desplaza (600 ms) y despues se abre la ventana de la ruta
      fichaId = null;
      const res0 = vista.resumen();
      if (res0.familiasOff.includes(r.familia)) vista.setFamilia(r.familia, true);
      popup.cerrar({ cambiando: true });
      vista.volarA(t.cx, t.cy, t.k, 600);
      vista.seleccionar(id);
      setTimeout(() => popup.abrir(id), 620);
      return;
    }
    // La ruta no esta en el mapa: se muestra su ficha y se abre su familia en la lista.
    const res = vista.resumen();
    if (res.familiasOff.includes(r.familia)) vista.setFamilia(r.familia, true);
    fichaId = id;
    actualizar(vista.resumen());
  }

  // ----- Panel derecho: ficha, conexiones, lista de familia -----
  function renderFicha(rutaId, explicacion = null) {
    const r = modelo.porId.get(rutaId);
    const cont = $("#ficha");
    if (!r) {
      // Vista general (sin seleccion): las conexiones principales van aqui, no como lineas sobre el mapa
      cont.replaceChildren(
        crearEl("p", { class: "ayuda", text: "Ninguna ruta seleccionada. Toca una ruta del mapa para ver sus detalles, sus conexiones y su regulación. Rueda o pellizco: zoom. Arrastra: mover." }),
      );
      return;
    }
    const c = r.regulacionClasif;
    const reg = [];
    for (const f of c.activa.slice(0, 3)) reg.push(crearEl("li", { class: "reg-act" }, [crearEl("span", { class: "signo", "aria-hidden": "true", text: "+" }), crearEl("span", { text: f })]));
    for (const f of c.inhibe.slice(0, 3)) reg.push(crearEl("li", { class: "reg-inh" }, [crearEl("span", { class: "signo", "aria-hidden": "true", text: "−" }), crearEl("span", { text: f })]));
    if (!reg.length) reg.push(crearEl("li", { text: "Sin regulación descrita en el texto del tema." }));
    const expl = explicacion && explicacion.ruta === r.id
      ? crearEl("p", { class: `reg-explica reg-explica-${explicacion.tipo === "Activación" ? "act" : "inh"}`, role: "status" }, [
        crearEl("strong", { text: `${explicacion.tipo}: ` }),
        crearEl("span", { text: explicacion.frase }),
      ])
      : null;
    // Ubicacion: compartimento principal y, si la ruta tambien ocurre en otros, la lista (fantasmas del mapa)
    const ub = ubicacionDe(r.id);
    const sec = (ub.secundarias || []).map((z) => ZONA_TITULO[z] || z);
    cont.replaceChildren(
      crearEl("h3", { class: "ficha-titulo", text: r.nombre }),
      crearEl("p", { class: "ficha-meta", text: `${nombreFamilia(r.familia)} · Tema ${r.tema}` }),
      ...(expl ? [expl] : []),
      crearEl("p", { class: "ficha-loc", text: r.localizacion || "Localización no indicada en el texto." }),
      crearEl("p", { class: "ficha-ubic", text: `Ubicación: ${ZONA_TITULO[ub.primaria] || ub.primaria}` }),
      ...(sec.length ? [crearEl("p", { class: "ficha-ubic-sec", text: `También ocurre en: ${sec.join(", ")}` })] : []),
      crearEl("h4", { text: "Regulación" }),
      crearEl("ul", { class: "reg-lista" }, reg),
      crearEl("a", { class: "btn-principal", href: `${INDEX}#ruta=${encodeURIComponent(r.id)}`, text: "Abrir la ruta en su página" }),
    );
  }

  // Pagina "Regulacion": todas las frases de activacion e inhibicion, por ruta, con busqueda.
  let regLista = [];
  let regulacionLista = false;
  function asegurarRegulacion() { if (!regulacionLista) { regulacionLista = true; construirRegulacion(); } }
  function construirRegulacion() {
    regLista = modelo.rutas
      .filter((r) => r.regulacionClasif && (r.regulacionClasif.activa.length || r.regulacionClasif.inhibe.length))
      .map((r) => ({ r, act: r.regulacionClasif.activa, inh: r.regulacionClasif.inhibe }));
    const nAct = regLista.reduce((n, x) => n + x.act.length, 0);
    const nInh = regLista.reduce((n, x) => n + x.inh.length, 0);
    $("#reg-resumen").textContent = `${nAct} frases de activación y ${nInh} de inhibición en ${regLista.length} rutas. Las frases se clasifican por palabras clave del texto del tema.`;
    pintarRegulacion("");
  }
  function pintarRegulacion(q) {
    const termino = normaliza(q.trim());
    const filas = regLista.filter((x) => {
      if (!termino) return true;
      return normaliza(`${x.r.nombre} ${x.act.join(" ")} ${x.inh.join(" ")}`).includes(termino);
    });
    $("#reg-vacio").hidden = filas.length > 0;
    $("#reg-lista").replaceChildren(...filas.map((x) => crearEl("li", { class: "reg-ruta" }, [
      crearEl("h3", {}, [crearEl("button", { type: "button", class: "ruta-btn", dataset: { ruta: x.r.id }, onclick: () => { mostrarSeccion("mapa"); llevarA(x.r.id); }, text: x.r.nombre })]),
      crearEl("ul", { class: "reg-lista" }, [
        ...x.act.map((f) => crearEl("li", { class: "reg-act" }, [crearEl("span", { class: "signo", "aria-hidden": "true", text: "+" }), crearEl("span", { text: f })])),
        ...x.inh.map((f) => crearEl("li", { class: "reg-inh" }, [crearEl("span", { class: "signo", "aria-hidden": "true", text: "−" }), crearEl("span", { text: f })])),
      ]),
    ])));
  }

  function renderConexiones(sel) {
    const cont = $("#conexiones");
    $("#conexiones-tit").textContent = sel && modelo.porId.has(sel) ? "Conexiones de la ruta" : "Conexiones principales del mapa";
    if (!sel || !modelo.porId.has(sel)) {
      cont.replaceChildren(...FLUJOS_PRINCIPALES.map((f) => crearEl("li", {}, [
        crearEl("button", {
          type: "button", class: "conexion-btn", dataset: { desde: f.desde }, onclick: () => llevarA(f.desde),
          "aria-label": `${f.texto}. Ver la ruta de origen en el mapa`, ...datosTip(f.texto, f.pista),
        }, [
          crearEl("span", { class: "conexion-frase", text: f.texto }),
          crearEl("span", { class: "conexion-meta", text: f.pista }),
        ]),
      ])));
      return;
    }
    const lista = modelo.conexionesDe(sel);
    if (!lista.length) {
      cont.replaceChildren(crearEl("li", { class: "ayuda", text: "Esta ruta no tiene conexiones registradas." }));
      return;
    }
    const items = lista.map((e) => {
      const otro = e.de === sel ? e.a : e.de;
      const enMapa = enEscena(otro);
      return crearEl("li", {}, [
        crearEl("button", {
          type: "button", class: "conexion-btn", dataset: { destino: otro }, title: e.nota,
          onclick: () => llevarA(otro),
          "aria-label": `${modelo.fraseConexion(e, sel)}. ${enMapa ? "Ver en el mapa" : "Abrir ruta"}`,
          ...datosTip(modelo.fraseConexion(e, sel), e.nota || e.tipo),
        }, [
          crearEl("span", { class: "conexion-frase", text: modelo.fraseConexion(e, sel) }),
          crearEl("span", { class: "conexion-meta", text: `${enMapa ? "en el mapa" : "fuera del mapa"} · ${e.tipo}` }),
        ]),
      ]);
    });
    cont.replaceChildren(...items);
  }

  // Lista de las rutas de las familias abiertas (las que no caben en el mapa).
  function renderListaExpandida(r) {
    const cont = $("#lista-expandida");
    cont.replaceChildren(...r.expandidas.map((fam) => {
      const f = modelo.familias.find((x) => x.id === fam);
      const rutas = vista.filasFamilia(fam);
      return crearEl("div", { class: "grupo-expandido" }, [
        crearEl("h3", { text: `${f.nombre}: ${rutas.length} rutas fuera del mapa` }),
        crearEl("ul", { class: "rutas-lista" }, rutas.map((id) => crearEl("li", {}, [
          crearEl("button", { type: "button", class: "ruta-btn", dataset: { ruta: id }, onclick: () => llevarA(id), text: modelo.porId.get(id).nombre, ...datosTip(modelo.porId.get(id).nombre, f.nombre) }),
        ]))),
      ]);
    }));
    cont.hidden = !r.expandidas.length;
  }

  // ----- Migas, escala, minimapa, paneles nivel 2 -----
  // Migas: Mapa › Célula › <compartimento> › <ruta> (la ruta seleccionada). Cada parte cabe o se recorta con tooltip.
  function renderMigas(escena, sel) {
    const partes = [...MIGAS[escena]];
    const ruta = sel ? modelo.porId.get(sel) : null;
    if (ruta) {
      const zona = cad?.porId.get(sel)?.zona;
      if (zona && ZONA_TITULO[zona]) partes.push(ZONA_TITULO[zona]);
      partes.push(ruta.nombre);
    }
    const items = partes.map((t, i) => {
      const ultimo = i === partes.length - 1;
      if (ultimo) return crearEl("li", { class: "migas-fin" }, [crearEl("span", { class: "migas-txt", "aria-current": "page", text: t, ...datosTip(t, "Ubicación actual") })]);
      return crearEl("li", {}, [crearEl("button", { type: "button", class: "migas-btn", text: t, ...datosTip(t, "Volver a la vista general"), onclick: () => (ruta ? vista.limpiarSeleccion() : vista.irA("celula")) })]);
    });
    $("#migas").replaceChildren(...items.flatMap((li, i) => (i ? [crearEl("li", { class: "sep", "aria-hidden": "true", text: "›" }), li] : [li])));
    // Ruta completa en el globo de la barra (si una parte se recorta con puntos suspensivos)
    const ol = $("#migas");
    ol.title = partes.join(" › ");
    ol.setAttribute("aria-label", partes.join(" › "));
  }

  // Indicador: zoom relativo (x1 = vista inicial, logaritmico en la barra) y nivel de detalle
  function renderEscala(r) {
    const cfg = ESCALA[r.escena];
    const rel = r.zoomRel ?? 1;
    const max = Math.log(r.kMax / r.kMin || 60);
    const frac = Math.max(0, Math.min(1, Math.log(rel) / max));
    $("#escala-barra").style.width = `${Math.round(24 + frac * 136)}px`;
    const nivel = r.cadenas?.nivel ? ` · ${r.cadenas.nivel}` : "";
    $("#escala-texto").textContent = `x${rel.toFixed(1)}${nivel}`;
    $("#escala-texto").title = `${cfg.texto}. Zoom ${rel.toFixed(1)} veces la vista inicial`;
  }

  function actualizar(r) {
    const nivel2 = r.nivel === 2;
    renderMigas(r.escena, r.sel);
    vista.pintarMiniatura($("#mini"));
    renderEscala(r);
    $("#paneles-n2").hidden = !nivel2;
    $("#sheet-n2-tab").hidden = !nivel2;
    if (!nivel2 && $(".panel").dataset.activa === "n2") $(".panel").dataset.activa = "ficha";
    // Sincroniza controles de familias y capas
    $$("#lista-familias input[type=checkbox]").forEach((cb) => { cb.checked = !r.familiasOff.includes(cb.dataset.familia); });
    $$("[data-capa]").forEach((cb) => { cb.checked = !!r.capas[cb.dataset.capa]; });
    $$(".chip-tejido").forEach((b) => b.setAttribute("aria-pressed", String(r.tejido === b.dataset.tejido)));
    // Ficha, conexiones y listas
    // La ficha de la cadena seleccionada vive en la ventana (popup.js): el panel muestra la vista general
    // (conexiones principales, leyenda). Solo una ruta fuera del mapa se muestra aqui.
    if (r.sel) fichaId = null;
    renderFicha(fichaId, r.explicacion);
    renderConexiones(null);
    renderListaExpandida(r);
    $("#sheet-n2-tab").textContent = "Regulación";
    if (nivel2) renderPanelesN2();
    // El mapa se ha repintado: un rotulo de raton cuyo elemento desaparecio se cierra
    reposicionarTooltip();
  }

  // Tarjetas del nivel 2: en el pie (escritorio) y en la hoja (movil)
  function tarjetasN2() {
    return [
      crearEl("div", { class: "tarjeta" }, [
        crearEl("h2", { text: "Ubicación en el mapa" }),
        crearEl("ol", { class: "ubicacion" }, [
          crearEl("li", {}, [crearEl("button", { type: "button", text: "Mapa general", onclick: () => vista.irA("celula") })]),
          crearEl("li", {}, [crearEl("button", { type: "button", text: "Célula eucariota", onclick: () => vista.irA("celula") })]),
          crearEl("li", {}, [crearEl("span", { "aria-current": "page", text: "Mitocondria (zoom)" })]),
        ]),
      ]),
      crearEl("div", { class: "tarjeta" }, [
        crearEl("h2", { text: "Conexiones principales" }),
        crearEl("ul", { class: "vinetas" }, ESCENA_MITOCONDRIA.conexionesPrincipales.map((c) => crearEl("li", {}, [
          crearEl("button", { type: "button", class: "vineta-btn", text: c.texto, ...datosTip(c.texto, "Conexión principal del mapa"), onclick: () => (vista.nodoIds().includes(c.id) ? vista.seleccionar(c.id) : llevarA(c.id)) }),
        ]))),
      ]),
      crearEl("div", { class: "tarjeta" }, [
        crearEl("h2", { text: "Regulación (ejemplos)" }),
        crearEl("ul", { class: "vinetas" }, ESCENA_MITOCONDRIA.regulacionEjemplos.map((t) => crearEl("li", { text: t }))),
      ]),
    ];
  }
  let n2Listo = false;
  function renderPanelesN2() {
    if (n2Listo) return;
    n2Listo = true;
    $("#paneles-n2").replaceChildren(...tarjetasN2());
    $("#sheet-n2").replaceChildren(...tarjetasN2());
  }

  // ----- Barra superior: busqueda y tema -----
  const buscar = $("#buscar");
  const resultados = $("#resultados");
  let indiceActivo = -1;
  // Movil: el campo muestra "Buscar…" (no cabe el texto); el texto completo queda en aria-label y title
  {
    const completo = buscar.placeholder;
    const movilMq = window.matchMedia("(max-width: 700px)");
    const ajustaPlaceholder = () => { buscar.placeholder = movilMq.matches ? "Buscar…" : completo; };
    buscar.setAttribute("aria-label", completo);
    buscar.title = completo;
    ajustaPlaceholder();
    movilMq.addEventListener("change", ajustaPlaceholder);
  }

  function mostrarResultados(q) {
    const hits = modelo.buscar(q, 12);
    indiceActivo = -1;
    resultados.replaceChildren(...hits.map((h, i) => crearEl("li", { role: "option", id: `res-${i}`, "aria-selected": "false" }, [
      crearEl("button", { type: "button", class: "res-btn", onclick: () => elegir(h), text: h.texto, ...datosTip(h.texto, h.pista || tipoLegible(h.tipo)) }),
      crearEl("span", { class: "res-pista", text: h.pista || tipoLegible(h.tipo) }),
    ])));
    resultados.hidden = hits.length === 0;
    buscar.setAttribute("aria-expanded", String(hits.length > 0));
    resultados._hits = hits;
    if (!hits.length && q.trim()) {
      resultados.replaceChildren(crearEl("li", { class: "res-vacio", text: "Sin resultados" }));
      resultados.hidden = false;
    }
  }

  function tipoLegible(t) {
    return { ruta: "Ruta", compartimento: "Compartimento", estructura: "Estructura", inhibidor: "Inhibidor" }[t] || "Término";
  }

  function elegir(h) {
    resultados.hidden = true;
    buscar.setAttribute("aria-expanded", "false");
    buscar.value = "";
    if (h.tipo === "ruta") return llevarA(h.id);
    if (h.nivel === 2) {
      if (vista.escenaId !== "mitocondria") vista.irA("mitocondria");
      if (h.nodo && vista.nodoIds().includes(h.nodo)) vista.seleccionar(h.nodo);
      return;
    }
    if (vista.escenaId !== "celula") vista.irA("celula");
  }

  buscar.addEventListener("input", () => mostrarResultados(buscar.value));
  buscar.addEventListener("keydown", (e) => {
    const items = $$("#resultados .res-btn");
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!items.length) return;
      indiceActivo = (indiceActivo + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items.forEach((b, i) => b.closest("li").setAttribute("aria-selected", String(i === indiceActivo)));
      items[indiceActivo].focus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const hits = resultados._hits || [];
      if (hits[0]) elegir(indiceActivo >= 0 ? hits[indiceActivo] : hits[0]);
    } else if (e.key === "Escape") {
      resultados.hidden = true;
      buscar.blur();
    }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      buscar.focus();
      buscar.select();
    }
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".buscador")) { resultados.hidden = true; buscar.setAttribute("aria-expanded", "false"); }
  });
  // Escape fuera de los campos de texto: quita la seleccion del mapa
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (!$("#creditos").open) vista.limpiarSeleccion();
  });

  const btnTema = $("#btn-tema");
  btnTema.addEventListener("click", () => {
    const claro = document.documentElement.dataset.tema !== "claro";
    document.documentElement.dataset.tema = claro ? "claro" : "oscuro";
    btnTema.textContent = claro ? "Tema oscuro" : "Tema claro";
    btnTema.setAttribute("aria-pressed", String(claro));
  });

  // ----- Menu lateral (secciones) y cajon en moviles -----
  function mostrarSeccion(nombre) {
    const seccion = nombre === "capas" ? "mapa" : nombre;
    // Listas grandes (132 rutas, frases de regulacion): se construyen la primera vez que se abre su seccion
    if (seccion === "rutas") asegurarListaRutas();
    if (seccion === "regulacion") asegurarRegulacion();
    $$(".menu-item").forEach((b) => {
      if (b.dataset.vista === nombre) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    $$(".seccion").forEach((s) => { s.hidden = s.dataset.seccion !== seccion; });
  }

  $$(".menu-item").forEach((b) => b.addEventListener("click", () => {
    mostrarSeccion(b.dataset.vista);
    if (esPantallaMovil()) cerrarCajon();
  }));

  function abrirCajon() {
    $("#menu").classList.add("abierto");
    $("#fondo-cajon").hidden = false;
    $("#btn-menu").setAttribute("aria-expanded", "true");
  }
  function cerrarCajon() {
    $("#menu").classList.remove("abierto");
    $("#fondo-cajon").hidden = true;
    $("#btn-menu").setAttribute("aria-expanded", "false");
  }
  $("#btn-menu").addEventListener("click", () => ($("#menu").classList.contains("abierto") ? cerrarCajon() : abrirCajon()));
  $("#fondo-cajon").addEventListener("click", cerrarCajon);

  // ----- Hoja inferior en movil: pestanas y asa arrastrable -----
  const panel = $("#panel");
  function activarPestana(nombre) {
    panel.dataset.activa = nombre;
    $$(".pestana").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.pestana === nombre)));
    panel.classList.remove("plegada");
  }
  $$(".pestana").forEach((b) => b.addEventListener("click", () => activarPestana(b.dataset.pestana)));
  {
    const asa = $("#asa-hoja");
    let inicio = null;
    let alto0 = 0;
    let moved = false;
    asa.addEventListener("pointerdown", (e) => {
      inicio = e.clientY;
      alto0 = panel.getBoundingClientRect().height;
      moved = false;
      asa.setPointerCapture(e.pointerId);
    });
    asa.addEventListener("pointermove", (e) => {
      if (inicio === null) return;
      const dy = inicio - e.clientY;
      if (Math.abs(dy) > 4) moved = true;
      const max = window.innerHeight * 0.35;   // igual que max-height: 35dvh de .panel (css/celula.css)
      const nuevo = Math.max(56, Math.min(max, alto0 + dy));
      panel.classList.remove("plegada");
      panel.style.setProperty("--alto-hoja", `${nuevo}px`);
    });
    const fin = () => {
      if (inicio !== null && !moved) {
        // Toque sin arrastre: pliega o despliega la hoja
        if (panel.classList.contains("plegada")) { panel.classList.remove("plegada"); panel.style.removeProperty("--alto-hoja"); }
        else panel.classList.add("plegada");
      }
      inicio = null;
    };
    asa.addEventListener("pointerup", fin);
    asa.addEventListener("pointercancel", () => { inicio = null; });
  }

  // ----- Controles de zoom -----
  $("#zoom-mas").addEventListener("click", () => vista.zoom(1.5));
  $("#zoom-menos").addEventListener("click", () => vista.zoom(1 / 1.5));
  $("#zoom-inicio").addEventListener("click", () => vista.escenaInicial());
  $("#zoom-pantalla").addEventListener("click", async () => {
    const caja = $("#lienzo-caja");
    const activa = document.fullscreenElement === caja;
    try {
      if (activa) await document.exitFullscreen();
      else await caja.requestFullscreen();
    } catch { /* el navegador puede negarlo: sin efecto */ }
    $("#zoom-pantalla").setAttribute("aria-pressed", String(!activa));
  });

  // ----- Minimapa opcional en el movil (apagado al entrar) -----
  const btnMini = $("#btn-mini");
  btnMini.addEventListener("click", () => {
    const on = !$("#lienzo-caja").classList.contains("mini-on");
    $("#lienzo-caja").classList.toggle("mini-on", on);
    btnMini.setAttribute("aria-pressed", String(on));
  });

  // Sin avisos flotantes sobre el mapa: la primera vez las pistas de uso estan en el panel de la ruta.
  $("#pista-primera").hidden = true;

  // ----- Capas -----
  $$("[data-capa]").forEach((cb) => cb.addEventListener("change", () => vista.setCapa(cb.dataset.capa, cb.checked)));

  construirFamilias();
  construirTejidos();
  $("#reg-buscar").addEventListener("input", (e) => pintarRegulacion(e.target.value));
  renderConexiones(null);
  activarPestana("ficha");
  actualizar(vista.resumen());
  window.addEventListener("resize", () => actualizar(vista.resumen()));
  window.__mapa = { vista, modelo, llevarA, chains: capa, cadenas: cad };
  svgEl.setAttribute("data-listo", "1");
}

iniciar();
