// Pagina de una ruta, con el estilo de los diagramas de los temas: una cadena
// vertical de compuestos con la enzima junto a cada flecha y los cofactores como
// etiquetas laterales. Los ciclos (Krebs, urea...) se dibujan en anillo.
// Debajo: balance, conexiones, secciones plegadas y diagrama de Reactome.

import { TEMAS, TIPOS } from "./config.js";
import { el, svgEl, normKey, capitalizar, cleanField, listaLimpia, cleanMetabolito, cleanText, truncate, str, safeStorageGet, safeStorageSet, guardaProgresoRuta } from "./util.js";
import { attachHoverCards } from "./hovercard.js";

const ORDEN_TIPO = ["producto", "sustrato", "transporte", "hormonal", "regulacion", "enfermedad", "conexion"];
const MAX_CONEXIONES = 6;
// Resumen: unas 3 lineas en la columna derecha; "más" muestra el texto completo.
const RESUMEN_LARGO = 80;
const MOL_VACIO_BYTES = 300; // PNG de estructura por debajo de esto se considera vacio (las pequenas reales pesan 370+ B)
const DENSO_DESDE = 9;     // pasos a partir de los que la cadena usa fichas compactas
// Ancho de dos columnas (ver style.css): por debajo, la tarjeta de paso va en linea.
const MQ_DOS_COLUMNAS = "(min-width: 1100px)";
// Tamanos de estructura: cadena compacta y tarjeta de detalle (lado mayor, px).
const TAM_CADENA = { min: 64, max: 84 };
const TAM_DETALLE = { min: 96, max: 140 };
const PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov";
const REACTOME = "https://reactome.org";

const MOL_MAX_W = 150;
const MOL_MAX_H = 150;
const RING_VB = 800;        // el anillo se dibuja en un viewBox cuadrado de 800
const RING_R = 290;         // radio de los compuestos
const LABEL_R = 182;        // radio de las etiquetas de enzima (dentro del anillo)
// Desplazamiento de cada etiqueta respecto de LABEL_R, por indice de paso (ciclo de 2):
// las vecinas alternan de radio para que las cajas no se pisen (ver tests/check.py).
const OFFSET_ETIQ = [-60, 16];

const CLAVE_NOTA = /paso clave|enzima clave|irrevers|alejad[oa] del equilibrio|punto de control|paso regulado/i;
const SIN_COF = /^(ninguno|ninguna|no indicad|no especificad|no aplica)/i;
// Compuestos que entran al anillo en un paso cuando la deteccion automatica no basta.
const CICLO_ENTRADA = { "ciclo-urea": { 2: "ornitina" } };
// Moleculas pequenas o cofactores: van como etiquetas, no como estructuras de la cadena.
const COFACTOR_RE = /^(atp|adp|amp|gtp|gdp|gmp|nad|nadh|nadp|nadph|fad|fadh2|coa|coash|co2|h2o|agua|pi|ppi|fosfatoinorganico|pirofosfato|nh4|nh3|amoniaco|amonio|h|o2|h2o2|udp|utp|ctp|cdp|prpp)$/;

export function renderRuta(model, id) {
  attachHoverCards();
  const ruta = model.byId.get(id);
  if (!ruta) {
    const vacia = el("div", { class: "vista" });
    vacia.dataset.titulo = "Ruta no encontrada";
    vacia.append(
      el("h1", { text: "Esta ruta no existe" }),
      el("a", { class: "btn", href: "#", text: "Volver al mapa" })
    );
    return vacia;
  }

  const quimica = model.quimica ?? {};
  const reactome = quimica.reactome ?? {};

  const root = el("article", { class: `vista ruta t-${ruta.tema}` });
  root.dataset.titulo = ruta.nombre;

  const estudioInicial = safeStorageGet("rutas-estudio") === "1";
  const estadoEstudio = el("span", { class: "estado", text: "desactivado" });
  const btnEstudio = el("button", {
    type: "button",
    class: "btn-estudio",
    "aria-pressed": "false",
    title: "Oculta los nombres de las enzimas. Toca cada paso para revelarlo.",
  },
    el("span", { class: "switch", "aria-hidden": "true" }, el("span", { class: "switch-bola" })),
    el("span", { class: "btn-estudio-txt" }, el("span", { text: "Modo estudio" }), estadoEstudio));
  const cuenta = el("span", { class: "estudio-cuenta" });
  const anuncio = el("span", { class: "sr", "aria-live": "polite" });
  const btnRevelarTodo = el("button", { type: "button", class: "btn-tog", text: "Revelar todo" });
  const btnOcultarTodo = el("button", { type: "button", class: "btn-tog", text: "Ocultar todo" });
  const estadoComp = el("span", { class: "estado", text: "desactivado" });
  const btnComp = el("button", { type: "button", class: "btn-estudio btn-estudio-2", "aria-pressed": "false" },
    el("span", { class: "switch", "aria-hidden": "true" }, el("span", { class: "switch-bola" })),
    el("span", { class: "btn-estudio-txt" }, el("span", { text: "Ocultar también los compuestos" }), estadoComp));
  const barraEstudio = el("div", { class: "estudio-barra", role: "region", "aria-label": "Modo estudio" },
    el("div", { class: "estudio-fila" }, cuenta, el("div", { class: "estudio-acciones" }, btnRevelarTodo, btnOcultarTodo)),
    btnComp,
    anuncio);
  barraEstudio.hidden = true;

  const enzimaBtns = () => [...root.querySelectorAll(".enz[data-enz]")];
  const compBtns = () => [...root.querySelectorAll(".mol-btn[data-compuesto]")];
  const compOn = () => root.classList.contains("estudio-comp");
  // Claves: "e:" enzima, "c:" compuesto. Los compuestos cuentan solo si estan ocultos.
  const claves = () => [
    ...enzimaBtns().map((b) => ["e:" + b.dataset.enz, b]),
    ...(compOn() ? compBtns().map((b) => ["c:" + b.dataset.compuesto, b]) : []),
  ];
  const pinta = () => {
    const todas = claves();
    const total = new Set(todas.map(([k]) => k)).size;
    const rev = new Set(todas.filter(([, b]) => b.classList.contains("rev")).map(([k]) => k)).size;
    cuenta.textContent = `${rev} de ${total} reveladas`;
    // Progreso por ruta (solo enzimas, para la lista de temas).
    const enzTotal = new Set(enzimaBtns().map((b) => b.dataset.enz)).size;
    const enzRev = new Set(enzimaBtns().filter((b) => b.classList.contains("rev")).map((b) => b.dataset.enz)).size;
    if (enzTotal > 0 && root.classList.contains("estudio")) guardaProgresoRuta(ruta.id, enzRev, enzTotal);
    btnRevelarTodo.disabled = rev >= total;
    btnOcultarTodo.disabled = rev === 0;
  };
  btnRevelarTodo.addEventListener("click", () => {
    [...enzimaBtns(), ...(compOn() ? compBtns() : [])].forEach((b) => b.classList.add("rev"));
    pinta();
    anuncio.textContent = "Todo revelado";
  });
  btnOcultarTodo.addEventListener("click", () => {
    [...enzimaBtns(), ...compBtns()].forEach((b) => b.classList.remove("rev"));
    pinta();
    anuncio.textContent = "Todo ocultado";
  });
  // Revelar: un toque en la enzima o el compuesto oculto lo muestra en todos los pasos donde aparece.
  const revela = (tipo, clave) => {
    const lista = tipo === "e" ? enzimaBtns() : compBtns();
    const campo = tipo === "e" ? "enz" : "compuesto";
    lista.forEach((x) => { if (x.dataset[campo] === clave) x.classList.add("rev"); });
    pinta();
    anuncio.textContent = tipo === "e" ? `Enzima revelada: ${clave}` : `Compuesto revelado: ${clave}`;
  };
  root.addEventListener("click", (e) => {
    if (!root.classList.contains("estudio")) return;
    const cb = e.target.closest(".mol-btn[data-compuesto]");
    if (cb && compOn() && !cb.classList.contains("rev")) {
      e.preventDefault();
      e.stopPropagation();
      revela("c", cb.dataset.compuesto);
      return;
    }
    const b = e.target.closest(".enz[data-enz]");
    if (!b || b.classList.contains("rev")) return;
    revela("e", b.dataset.enz);
  });
  const aplicaComp = (on) => {
    root.classList.toggle("estudio-comp", on);
    btnComp.setAttribute("aria-pressed", String(on));
    estadoComp.textContent = on ? "activado" : "desactivado";
    if (!on) compBtns().forEach((b) => b.classList.remove("rev"));
    pinta();
  };
  btnComp.addEventListener("click", () => aplicaComp(!compOn()));
  const aplicaEstudio = (on) => {
    root.classList.toggle("estudio", on);
    btnEstudio.setAttribute("aria-pressed", String(on));
    estadoEstudio.textContent = on ? "activado" : "desactivado";
    barraEstudio.hidden = !on;
    if (!on) {
      enzimaBtns().forEach((b) => b.classList.remove("rev"));
      compBtns().forEach((b) => b.classList.remove("rev"));
      aplicaComp(false);
    }
    pinta();
    safeStorageSet("rutas-estudio", on ? "1" : "0");
  };
  btnEstudio.addEventListener("click", () => aplicaEstudio(!root.classList.contains("estudio")));

  const temaInfo = TEMAS[ruta.tema];

  root.append(el(
    "nav",
    { class: "migas", "aria-label": "Ruta de navegación" },
    el("a", { href: "#", text: "Inicio" }),
    el("span", { "aria-hidden": "true", text: "›" }),
    el("a", { href: `#tema=${ruta.tema}`, text: `Tema ${ruta.tema}` }),
    el("span", { "aria-hidden": "true", text: "›" }),
    el("span", { class: "migas-actual", text: ruta.nombre })
  ));

  root.append(el(
    "div",
    { class: "barra-ruta" },
    el("a", { class: "btn-atras", href: `#tema=${ruta.tema}` }, "Atrás"),
    btnEstudio
  ), barraEstudio);

  const pista = pistaCompuestos();
  if (pista) root.append(pista);
  root.append(el("h1", { text: ruta.nombre }));
  root.append(el("p", { class: "chip-tema", text: `Tema ${ruta.tema} · ${temaInfo?.corto ?? ""}`.trim() }));

  const medidas = model.molSizes ?? {};
  const ctx = { medidas, tam: TAM_CADENA };
  const ctxDetalle = { medidas, tam: TAM_DETALLE };

  const analisis = ruta.pasos.map((p) => analizaPaso(p, ruta, quimica));
  // El sustrato solo se dibuja al principio o si no viene del paso anterior.
  analisis.forEach((a, i) => {
    const previos = new Set((analisis[i - 1]?.prod ?? []).map((c) => claveCompuesto(c.nombre)));
    a.mostrarSust = a.sust.length > 0 && !a.sust.some((c) => previos.has(claveCompuesto(c.nombre)));
  });
  // Un compuesto dibujado como ficha (producto, o sustrato visible) no se repite como etiqueta.
  // Un sustrato oculto (ya estaba en el paso anterior) sigue apareciendo como etiqueta.
  analisis.forEach((a) => {
    const dibujados = new Set([
      ...a.prod.map((c) => claveCompuesto(c.nombre)),
      ...(a.mostrarSust ? a.sust.map((c) => claveCompuesto(c.nombre)) : []),
    ]);
    a.chips = a.chips.filter((c) => !dibujados.has(claveCompuesto(c.sigla)));
  });
  const refs = new Map(analisis.map((a) => [a.n, []]));

  // Cadenas largas (9 pasos o mas): fichas y filas mas bajas para que quepan en menos pantallas.
  if (analisis.length >= DENSO_DESDE) root.classList.add("denso");
  const flujoCol = el("div", { class: "ruta-flujo" });
  // Columna derecha: tarjeta del paso seleccionado (fija al desplazar), resumen, balance y secciones.
  const detalle = el("section", { class: "detalle", "aria-label": "Paso seleccionado" });
  // Tabulable: si la columna tiene scroll interno, el teclado tambien puede bajar por ella.
  const lado = el("aside", { class: "ruta-lado", "aria-label": "Detalle de la ruta", tabindex: "0" });
  const cuerpo = el("div", { class: "ruta-cuerpo" }, flujoCol, lado);

  if (analisis.length) {
    const ciclo = detectaCiclo(ruta, analisis);
    const lineal = el("ol", { class: "paso-lista", "aria-label": "Pasos de la ruta" },
      cadenaFilas(analisis, ctx, refs));
    if (ciclo) {
      root.classList.add("con-ciclo");
      // Ancho: anillo, con los pasos que quedan fuera del ciclo arriba.
      const fuera = analisis.filter((a) => !ciclo.arcos.some((arco) => arco.i === analisis.indexOf(a)));
      if (fuera.length) {
        flujoCol.append(el("ol", { class: "paso-lista solo-ancho", "aria-label": "Pasos previos al ciclo" },
          cadenaFilas(fuera, ctx, refs)));
      }
      flujoCol.append(bloqueCiclo(ruta, ciclo, analisis, ctx, refs));
      // Estrecho: lista de pasos en orden.
      lineal.classList.add("solo-estrecho");
      flujoCol.append(lineal);
    } else {
      flujoCol.append(lineal);
    }
  } else {
    flujoCol.append(el("p", { class: "nota-vacia", text: "Esta ruta no tiene pasos enzimáticos en los datos." }));
  }

  // ---------- Seleccion de paso: tarjeta de detalle ----------
  const pasosOrden = analisis.map((a) => a.n);
  const porN = new Map(analisis.map((a) => [a.n, a]));
  const mq = window.matchMedia?.(MQ_DOS_COLUMNAS) ?? null;
  const dosColumnas = () => (mq ? mq.matches : true);
  let actual = pasosOrden[0] ?? null;
  detalle.hidden = actual === null;

  // Ancho: la tarjeta vive en la columna derecha. Estrecho: va en linea bajo el paso elegido.
  const colocaDetalle = () => {
    if (dosColumnas()) {
      if (detalle.parentElement !== lado) lado.prepend(detalle);
      return;
    }
    const li = root.querySelector(`.paso-lista:not(.solo-ancho) > li.paso[data-paso="${actual}"]`);
    if (li && detalle.parentElement !== li) li.append(detalle);
  };
  // aria-current solo en la copia visible del paso (el anillo y la lista estrecha no se ven a la vez).
  const visibles = (n) => [...root.querySelectorAll(`[data-paso="${n}"]`)].filter((x) => x.getClientRects().length);
  const marca = () => {
    root.querySelectorAll("[data-paso]").forEach((e) => {
      const on = Number(e.dataset.paso) === actual;
      e.tabIndex = on ? 0 : -1;
      if (on && e.getClientRects().length) e.setAttribute("aria-current", "step");
      else e.removeAttribute("aria-current");
    });
  };
  const pintaDetalle = (a) => {
    const cabeza = [el("p", { class: "det-paso", text: `Paso ${a.n} de ${pasosOrden.length}` })];
    if (a.enz) {
      cabeza.push(el("h2", { class: "det-titulo" },
        el("button", { type: "button", class: "enz det-enz", "data-enz": a.enz },
          el("span", { class: "txt", text: a.enz }),
          el("span", { class: "pista", "aria-hidden": "true", text: "Mostrar paso" }))));
    }
    const partes = [el("header", { class: "det-cab" }, cabeza)];
    if (a.sust.length || a.prod.length) {
      partes.push(el("div", { class: "det-ecuacion" },
        a.sust.length ? grupoMoleculas(a.sust, ctxDetalle) : null,
        a.sust.length && a.prod.length ? el("span", { class: "det-flecha", "aria-hidden": "true", text: "→" }) : null,
        a.prod.length ? grupoMoleculas(a.prod, ctxDetalle) : null));
    }
    if (a.chips.length) {
      partes.push(el("div", { class: "det-cof" },
        el("p", { class: "det-etiq", text: "Cofactores y otros compuestos" }),
        el("div", { class: "det-chips" }, a.chips.map((c) => chipEl(c)))));
    }
    const marcas = [];
    if (a.clave) {
      marcas.push(el("li", {},
        el("span", { class: "marca-clave", "aria-hidden": "true", text: "★" }),
        el("span", { text: " Paso clave: irreversible o regulado, controla el ritmo de la ruta." })));
    }
    for (const r of a.reg) {
      marcas.push(el("li", {},
        el("span", { class: `reg ${r.signo === "act" ? "reg-act" : "reg-inh"}`, text: r.signo === "act" ? "↑ activa" : "↓ frena" }),
        el("span", { text: r.signo === "act" ? " Aumenta la actividad de la enzima." : " Reduce la actividad de la enzima." })));
    }
    if (marcas.length) partes.push(el("ul", { class: "det-marcas", "aria-label": "Regulación y paso clave" }, marcas));
    // "Qué pasa aquí" se pliega en el movil (ver css .det-nota); en escritorio va abierto.
    if (a.nota && !/no (especificad|indicad)/i.test(a.nota)) partes.push(el("details", { class: "det-nota", open: dosColumnas() },
      el("summary", { class: "det-etiq", text: "Qué pasa aquí" }), el("p", { text: a.nota })));
    detalle.replaceChildren(...partes);
    detalle.hidden = false;
  };
  const seleccionar = (n) => {
    const a = porN.get(n);
    if (!a) return;
    actual = n;
    pintaDetalle(a);
    colocaDetalle();
    marca();
    if (dosColumnas()) lado.scrollTop = 0;
  };
  if (mq) {
    mq.addEventListener?.("change", () => {
      if (!root.isConnected) return;
      colocaDetalle();
      if (actual !== null) pintaDetalle(porN.get(actual));
      marca();
      marcaScroll();
    });
  }
  // Un clic (o Enter/Espacio sobre el paso) elige el paso; sin mover la pagina.
  root.addEventListener("click", (e) => {
    // Los clics dentro de la tarjeta de detalle (p. ej. su interruptor) no cambian de paso.
    if (e.target instanceof Element && e.target.closest(".detalle")) return;
    const t = e.target instanceof Element ? e.target.closest("[data-paso]") : null;
    if (t && root.contains(t)) seleccionar(Number(t.dataset.paso));
  });
  // Flechas (y Inicio/Fin) mueven la seleccion entre pasos.
  root.addEventListener("keydown", (e) => {
    const t = e.target instanceof Element ? e.target.closest("[data-paso]") : null;
    if (!t || e.target.closest(".detalle") || !pasosOrden.length) return;
    const i = pasosOrden.indexOf(Number(t.dataset.paso));
    const destino = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: pasosOrden.length - 1 }[e.key];
    if (destino !== undefined) {
      e.preventDefault();
      if (destino < 0 || destino >= pasosOrden.length) return;
      seleccionar(pasosOrden[destino]);
      visibles(pasosOrden[destino])[0]?.focus({ preventScroll: false });
      return;
    }
    if ((e.key === "Enter" || e.key === " ") && e.target === t) {
      e.preventDefault();
      seleccionar(Number(t.dataset.paso));
    }
  });
  if (actual !== null) pintaDetalle(porN.get(actual));
  // Tras insertar la vista en el documento: ubica la tarjeta y marca el paso.
  queueMicrotask(() => {
    colocaDetalle();
    marca();
  });

  // ---------- Columna derecha ----------
  lado.append(detalle);
  if (ruta.resumen) {
    // Una frase de resumen; si es larga se corta y "más" muestra el texto completo.
    const textoResumen = cleanText(ruta.resumen);
    const largo = textoResumen.length > RESUMEN_LARGO;
    const resumen = el("p", { class: "resumen", text: largo ? truncate(textoResumen, RESUMEN_LARGO) : textoResumen });
    const bloqueResumen = el("div", { class: "ruta-resumen" }, resumen);
    if (largo) {
      const btnMas = el("button", { type: "button", class: "btn-enlace", "aria-expanded": "false", text: "más" });
      btnMas.addEventListener("click", () => {
        const abierto = btnMas.getAttribute("aria-expanded") !== "true";
        resumen.textContent = abierto ? textoResumen : truncate(textoResumen, RESUMEN_LARGO);
        btnMas.setAttribute("aria-expanded", String(abierto));
        btnMas.textContent = abierto ? "menos" : "más";
      });
      bloqueResumen.append(btnMas);
    }
    lado.append(bloqueResumen);
  }

  // Solo se muestran las secciones con contenido real (ver cleanField / listaLimpia).
  const secciones = [];
  const balance = cleanField(ruta.balance);
  if (balance) lado.append(el("section", { class: "balance", "aria-label": "Balance" }, el("h2", { text: "Balance" }), el("p", { class: "ecuacion", text: balance })));
  const reg = listaLimpia(ruta.regulacion);
  if (reg.length) secciones.push({ titulo: "Regulación", n: reg.length, contenido: el("ul", { class: "plegable-lista" }, reg.map((t) => el("li", { text: t }))) });
  const enf = listaLimpia(ruta.enfermedades);
  if (enf.length) secciones.push({ titulo: "Enfermedades", n: enf.length, contenido: el("ul", { class: "plegable-lista" }, enf.map((t) => el("li", { text: t }))) });
  const donde = cleanField(ruta.localizacion);
  if (donde) secciones.push({ titulo: "Dónde ocurre", n: 0, contenido: el("p", { text: donde }) });
  const entra = bloqueConexiones(model, ruta, "entra");
  const sale = bloqueConexiones(model, ruta, "sale");
  if (entra || sale) {
    const n = conexiones(model, ruta, "entra").length + conexiones(model, ruta, "sale").length;
    secciones.push({ titulo: "Conexiones", n, contenido: el("div", {}, entra, sale) });
  }
  const diagrama = bloqueReactome(ruta, reactome[ruta.id]);
  if (diagrama) secciones.push({ titulo: "Diagrama (Reactome)", n: 0, contenido: diagrama });

  if (secciones.length === 1) {
    lado.append(el("section", { class: "solo-contenido", "aria-label": secciones[0].titulo }, secciones[0].contenido));
  } else if (secciones.length > 1) {
    lado.append(el("div", { class: "acordeon" }, secciones.map(plegableEl)));
  }

  root.append(cuerpo);

  // Columna derecha con scroll interno (sticky): si hay mas contenido debajo, la clase
  // "mas-abajo" pinta un fundido al pie (ver css). Se recalcula al desplazar y al cambiar tamano.
  const marcaScroll = () => {
    const hayMas = dosColumnas() && lado.scrollTop + lado.clientHeight < lado.scrollHeight - 4;
    lado.classList.toggle("mas-abajo", hayMas);
  };
  lado.addEventListener("scroll", marcaScroll, { passive: true });
  window.addEventListener("resize", marcaScroll);
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => requestAnimationFrame(marcaScroll)).observe(lado);
  }
  requestAnimationFrame(marcaScroll);

  // Leyenda fija de colores: al pie de la columna derecha, siempre a un toque (ver tests/check.py).
  const leyendaPie = el("details", { class: "leyenda-pie" },
    el("summary", { class: "btn-tog leyenda-btn", text: "Leyenda de colores y símbolos" }),
    leyenda());
  lado.append(leyendaPie);
  pinta();
  aplicaEstudio(estudioInicial);
  return root;
}

// ---------- Compuestos ----------

// Separa un campo de sustrato/producto en compuestos. Misma logica que clean_parts
// del script que genera assets/quimica.json: quita parentesis, separa por "+", ",", ";", " y ", " o ".
export function partesCompuesto(valor) {
  const s0 = str(valor);
  if (!s0 || /^(no indicad[oa]|ninguno|ninguna|no especificad[oa])/i.test(s0)) return [];
  const s = s0.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").replace(/^[\s.;:]+|[\s.;:]+$/g, "");
  const out = [];
  for (const raw of s.split(/\s\+\s|,\s+|;\s*|\sy\s|\so\s/)) {
    const p = raw
      .trim()
      .replace(/^[\s.;:]+|[\s.;:]+$/g, "")
      .replace(/^(\d+|dos|tres)\s+/i, "")
      .replace(/^mol[eé]culas?\s+de\s+/i, "");
    if (p) out.push(p);
  }
  return out;
}

// Cada compuesto: nombre en espanol, nombre ingles y CID (o null si no hay estructura).
// Sin CID en quimica.json se usa la entrada de assets/extra/manifest.json (fusionada en
// quimica por app.js): imagen local con su ancho/alto y fuente ("schematic" = esquema generico).
export function compuestosDe(valor, quimica) {
  return partesCompuesto(valor).map((nombre) => {
    const hit = quimica[normKey(nombre)];
    const esObj = hit && typeof hit === "object";
    const cid = esObj && hit.cid ? hit.cid : null;
    const visible = capitalizar(nombre);
    return {
      nombre: visible,
      en: esObj ? hit.en ?? "" : "",
      cid,
      img: !cid && esObj && hit.img ? hit.img : null,
      w: esObj ? hit.w : undefined,
      h: esObj ? hit.h : undefined,
      esquema: esObj && hit.fuente === "schematic",
    };
  });
}

// Clave para comparar compuestos entre pasos: sin acentos, parentesis, "libre" ni signos.
export function claveCompuesto(nombre) {
  // NFKD convierte los subindices (CO₂, H₂O) en digitos; si no, se pierden al limpiar.
  const plano = String(nombre ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "");
  return normKey(plano.replace(/\([^)]*\)/g, " "))
    .replace(/α/g, "alfa")
    .replace(/β/g, "beta")
    .replace(/δ/g, "delta")
    .replace(/\s+(libre|libres)$/, "")
    .replace(/[^a-z0-9]/g, "");
}

function esCofactor(nombre) {
  return COFACTOR_RE.test(claveCompuesto(nombre));
}

// Texto para mostrar: formulas con subindices y signos de carga.
function pretty(s) {
  return String(s ?? "")
    .replace(/NADP\+/g, "NADP⁺")
    .replace(/NAD\+/g, "NAD⁺")
    .replace(/FADH2/g, "FADH₂")
    .replace(/FAD\+/g, "FAD")
    .replace(/CO2/g, "CO₂")
    .replace(/H2O2/g, "H₂O₂")
    .replace(/H2O/g, "H₂O")
    .replace(/NH4\+/g, "NH₄⁺")
    .replace(/H\+/g, "H⁺")
    .replace(/\s+/g, " ")
    .trim();
}

function pubchemPng(cid) {
  return `${PUBCHEM}/rest/pug/compound/cid/${cid}/PNG?image_size=large`;
}

// Tamano mostrado a partir del recorte (incluye el margen de 10 px): sin pasarse de
// MOL_MAX_W x MOL_MAX_H, y sin dibujos diminutos (CO2, H2O).
// Lado mayor entre MOL_MIN y MOL_MAX px (REVIEW.md 4): las moleculas pequenas no son motas.
export const MOL_MIN = 64;
export function tamanoMostrado(medida, tam = { min: MOL_MIN, max: MOL_MAX_W }) {
  const [w, h] = Array.isArray(medida) && medida[0] > 0 && medida[1] > 0 ? medida : [150, 150];
  const lado = Math.max(w, h);
  const destino = Math.min(tam.max, Math.max(tam.min, lado));
  const s = destino / lado;
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
}

// Ficha de texto para compuestos sin estructura. Muestra el acronimo completo si lo hay.
function textoTile(nombre, acronimo) {
  return el("div", { class: "mol-texto" },
    el("span", { text: nombre }),
    acronimo ? el("span", { class: "mol-sub", text: acronimo }) : null);
}

// Boton de compuesto: app.js abre el panel con data-compuesto (nombre) y data-sigla.
export function atributosCompuesto(nombre, sigla) {
  const attrs = {
    type: "button",
    class: "mol-btn",
    "data-compuesto": nombre,
    "aria-label": `Ver el compuesto ${nombre}`,
  };
  if (sigla) attrs["data-sigla"] = sigla;
  return attrs;
}

function moleculaEl(item, ctx) {
  const figura = el("figure", { class: "mol" });
  const medida = item.cid
    ? ctx.medidas[String(item.cid)]
    : item.w && item.h ? [item.w, item.h] : null;
  const src = item.cid ? `assets/mol/${item.cid}.png` : item.img ?? null;
  const caja = el("div", { class: "mol-caja" });
  if (!src) {
    caja.append(textoTile(item.nombre, item.acronimo));
  } else {
    const [w, h] = tamanoMostrado(medida, ctx.tam);
    const img = el("img", {
      src,
      width: w,
      height: h,
      loading: "lazy",
      decoding: "async",
      alt: `Estructura química de ${item.en || item.nombre}`,
    });
    // Primero la copia local; si falla, PubChem; si tambien falla, ficha de texto.
    let fallos = 0;
    img.addEventListener("error", () => {
      fallos++;
      if (fallos === 1 && item.cid) {
        img.src = pubchemPng(item.cid);
        return;
      }
      caja.replaceChildren(textoTile(item.nombre, item.acronimo));
    });
    caja.append(img);
    // Imagen local casi vacia (menos de 1 KB): se muestra la ficha de texto con el nombre.
    // La comprobacion pide el archivo: se hace solo al acercarse la tarjeta a la vista (no todas a la vez al cargar).
    if (item.cid) {
      const comprueba = () => {
        fetch(src).then((r) => (r.ok ? r.blob() : null)).then((b) => {
          if (b && b.size < MOL_VACIO_BYTES) caja.replaceChildren(textoTile(item.nombre, item.acronimo));
        }).catch(() => {});
      };
      if (typeof IntersectionObserver === "function") {
        const vigila = new IntersectionObserver((entradas) => {
          if (!entradas.some((x) => x.isIntersecting)) return;
          vigila.disconnect();
          comprueba();
        }, { rootMargin: "300px 0px" });
        vigila.observe(caja);
      } else {
        comprueba();
      }
    }
  }
  const nombre = el("span", { class: "mol-nombre" },
    el("span", { text: item.nombre }),
    item.acronimo ? el("span", { class: "mol-sub", text: item.acronimo }) : null,
    item.esquema ? el("span", { class: "mol-esquema", text: "esquema genérico" }) : null);
  figura.append(el("button", atributosCompuesto(item.nombre, item.sigla), caja, nombre));
  return figura;
}

function nodoEl(item, ctx) {
  return moleculaEl(item, ctx);
}

function grupoMoleculas(items, ctx) {
  const wrap = el("div", { class: "grupo" });
  items.forEach((item, i) => {
    if (i) wrap.append(el("span", { class: "mas", "aria-hidden": "true", text: "+" }));
    wrap.append(moleculaEl(item, ctx));
  });
  return wrap;
}

// ---------- Cofactores y acronimos ----------

// Texto de cofactores del paso, sin parentesis y en trozos separados.
function listaCofactores(valor) {
  const textos = Array.isArray(valor) ? valor : [valor];
  return textos
    .map((v) => cleanField(v).replace(/\([^)]*\)/g, " "))
    .flatMap((v) => v.split(/,\s*|;\s*|\sy\s/))
    .map((v) => v.replace(/\s+/g, " ").trim())
    .filter((v) => v && !SIN_COF.test(v));
}

// Clave de sigla: sin acentos ni subindices, en minusculas, solo letras y digitos.
function normSigla(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/α/g, "alfa")
    .replace(/β/g, "beta")
    .replace(/δ/g, "delta")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const acronimosCache = new WeakMap();

// Indice de quimica.acronimos por sigla e id. Un mismo compuesto puede tener varias claves.
function indiceAcronimos(quimica) {
  if (acronimosCache.has(quimica)) return acronimosCache.get(quimica);
  const idx = new Map();
  for (const [id, v] of Object.entries(quimica.acronimos ?? {})) {
    const entrada = { id, ...v };
    idx.set(normSigla(id), entrada);
    idx.set(normSigla(v.sigla), entrada);
  }
  acronimosCache.set(quimica, idx);
  return idx;
}

function buscaAcronimo(nombre, idx) {
  return idx.get(normSigla(nombre)) ?? idx.get(claveCompuesto(nombre)) ?? null;
}

// Compuesto con su acronimo resuelto: sigla, nombre completo, CID o imagen de respaldo.
function resuelve(c, idx) {
  const ac = buscaAcronimo(c.nombre, idx);
  if (!ac) return c;
  return {
    ...c,
    sigla: ac.sigla,
    acronimo: ac.nombre,
    en: c.en || ac.en,
    cid: c.cid ?? ac.cid ?? null,
    img: c.cid || ac.cid ? null : c.img ?? ac.img ?? null,
  };
}

// Partner de reaccion (ATP, NAD, CO2...) a partir de su sigla o de su id.
function partnerDe(s, idx) {
  const entrada = idx.get(normSigla(s)) ?? idx.get(claveCompuesto(s));
  return entrada ? { id: entrada.id, sigla: entrada.sigla, nombre: entrada.nombre } : null;
}

// Reglas bioquimicas: enzima (patron) -> cofactores con direccion. Solo completan lo que
// el texto de "cofactores" no dice; nunca cambian una direccion ya escrita en los datos.
// "in" = se consume (la flecha entra a la reaccion); "out" = se libera (sale).
// "cinasa" (c) es la forma espanola; "quinasa" (q) tambien aparece en los textos.
// "deshidratasa" no es hidratasa (no consume agua); "ciclohidrolasa" tampoco.
const REGLAS = [
  { re: /piruvato quinasa|fosfoglicerato quinasa|ATP sintasa|ATP sintetasa/i, p: [["ADP", "in"], ["ATP", "out"]] },
  { re: /succinil.?coa sintetasa/i, p: [["GDP", "in"], ["Pi", "in"], ["GTP", "out"]] },
  { re: /acil.?coa sintetasa|tiocinasa|argininosuccinato sintasa/i, p: [["ATP", "in"], ["AMP", "out"], ["PPi", "out"]] },
  { re: /carbamil fosfato sintetasa|piruvato carboxilasa|acetil.?coa carboxilasa|(?<!des)carboxilasa/i, p: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"], ["CO2", "in"]] },
  { re: /fosfoenolpiruvato carboxiquinasa/i, p: [["GTP", "in"], ["GDP", "out"], ["CO2", "out"]] },
  // "succinasa" / "argininosuccinasa" contienen "cinasa": se excluyen por "succin".
  { re: /^(?!.*succin)(?=.*(quinasa|cinasa|kinasa))/i, p: [["ATP", "in"], ["ADP", "out"]] },
  { re: /descarboxilasa/i, p: [["CO2", "out"]] },
  { re: /fumarasa|(?<!des)hidratasa|(?<!ciclo)hidrolasa|fosfatasa|arginasa|lactonasa/i, p: [["H2O", "in"]] },
];

// Pasos de rutas principales cuyo texto de cofactores no basta, o que la deteccion
// automatica no resuelve bien. Reemplazan los cofactores del paso
// (ruta id -> paso -> [[sigla, "in" | "out" | null, etiqueta?], ...]).
// "in" = se consume, "out" = se libera, null = participa sin direccion (neutral).
// Una lista vacia quita todos los cofactores del paso. La etiqueta solo se usa
// para compuestos sin entrada en la quimica (p. ej. el H+ de un bombeo).
const OVERRIDES = {
  "glucolisis": {
    1: [["ATP", "in"], ["ADP", "out"]],
    3: [["ATP", "in"], ["ADP", "out"]],
    6: [["NAD", "in"], ["NADH", "out"]],
    7: [["ADP", "in"], ["ATP", "out"]],
    10: [["ADP", "in"], ["ATP", "out"]],
  },
  "ciclo-krebs": {
    1: [["CoA", "out"]],
    3: [["NAD", "in"], ["NADH", "out"], ["CO2", "out"]],
    4: [["NAD", "in"], ["NADH", "out"], ["CoA", "in"], ["CO2", "out"]],
    5: [["GDP", "in"], ["Pi", "in"], ["GTP", "out"], ["CoA", "out"]],
    6: [["FAD", "in"], ["FADH2", "out"]],
    7: [["H2O", "in"]],
    8: [["NAD", "in"], ["NADH", "out"]],
  },
  "ciclo-urea": {
    1: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"], ["CO2", "in"], ["NH4", "in"]],
    2: [["Pi", "out"]],
    3: [["ATP", "in"], ["AMP", "out"], ["PPi", "out"]],
    5: [["H2O", "in"]],
  },
  "descarboxilacion-oxidativa-piruvato": {
    1: [["CO2", "out"]],
    4: [["CoA", "in"]],
    5: [["FAD", "in"], ["FADH2", "out"]],
    6: [["NAD", "in"], ["NADH", "out"], ["FADH2", "in"], ["FAD", "out"]],
  },
  "via-pentosas-fosfato": {
    3: [["NADP", "in"], ["NADPH", "out"], ["CO2", "out"]],
  },
  "gluconeogenesis": {
    1: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"], ["CO2", "in"]],
    2: [["NADH", "in"], ["NAD", "out"]],
    4: [["GTP", "in"], ["GDP", "out"], ["CO2", "out"]],
    5: [["H2O", "in"], ["Pi", "out"]],
    6: [["H2O", "in"], ["Pi", "out"]],
  },
  "gluconeogenesis-lactato": {
    1: [["NAD", "in"], ["NADH", "out"]],
  },
  "gluconeogenesis-glicerol": {
    1: [["ATP", "in"], ["ADP", "out"]],
  },
  "fermentacion-alcoholica": {
    1: [["CO2", "out"], ["NADH", "in"], ["NAD", "out"]],
  },
  "sistema-meos": {
    1: [["NADPH", "in"], ["NADP", "out"], ["O2", "in"], ["H2O", "out"]],
  },
  "metabolismo-galactosa": {
    2: [["UDP-glucosa", "in"]],
  },
  "glucogenolisis": {
    1: [["Pi", "in"]],
    3: [["H2O", "in"]],
  },
  "regulacion-glucogeno": {
    5: [["H2O", "in"], ["Pi", "out"]],
    6: [["H2O", "in"], ["Pi", "out"]],
  },
  "glucogenolisis-muscular-adrenalina": {
    5: [["ADP", "in"], ["ATP", "out"], ["AMP", "out"]],
    6: [["AMP", null]],
  },
  "senalizacion-insulina-irs-pi3k-akt": {
    3: [["ATP", "in"], ["ADP", "out"]],
    5: [["ATP", "in"], ["ADP", "out"]],
  },
  "senalizacion-insulina-independiente-pi3k": {
    4: [["GTP", "in"], ["GDP", "out"]],
  },
  "senalizacion-glucagon-ampc": {
    2: [["GTP", "in"], ["GDP", "out"]],
    3: [["ATP", "in"], ["AMPc", "out"], ["PPi", "out"]],
    5: [["ATP", "in"], ["ADP", "out"]],
  },
  "complicaciones-hiperglucemia": {
    5: [["NADPH", "in"], ["NADP", "out"]],
    6: [["NAD", "in"], ["NADH", "out"]],
  },
  "lanzadera-glicerol-3-fosfato": {
    1: [["NADH", "in"], ["NAD", "out"]],
    2: [["FAD", "in"], ["FADH2", "out"]],
  },
  "lanzadera-malato-aspartato": {
    1: [["NADH", "in"], ["NAD", "out"]],
    3: [["NAD", "in"], ["NADH", "out"]],
  },
  "fosforilacion-oxidativa": {
    1: [["H⁺", null, "bombea H⁺ (complejos I, III y IV)"]],
    2: [["ADP", "in"], ["Pi", "in"], ["ATP", "out"], ["H⁺", null, "entra por la ATP sintasa"]],
    3: [["ADP", "in"], ["ATP", "out"], ["Pi", "in"]],
  },
  "cadena-respiratoria": {
    1: [["NADH", "in"], ["NAD", "out"], ["H⁺", null, "bombea H⁺"]],
    2: [["FAD", null, "forma FADH₂ dentro del complejo"]],
    4: [["H⁺", null, "bombea H⁺"]],
    6: [["O2", "in"], ["H2O", "out"], ["H⁺", null, "bombea H⁺"]],
  },
  "beta-oxidacion": {
    1: [["FAD", "in"], ["FADH2", "out"]],
    2: [["FADH2", "in"], ["FAD", "out"]],
    3: [["FADH2", "in"], ["FAD", "out"]],
  },
  "activacion-acidos-grasos": {
    2: [["CoA", "out"]],
    4: [["CoA", "in"]],
  },
  "alfa-oxidacion-acido-fitanico": {
    1: [["ATP", "in"], ["AMP", "out"], ["PPi", "out"], ["CoA", "in"]],
    2: [["O2", "in"], ["Fe²⁺", null], ["ascorbato", null]],
    4: [["NAD", "in"], ["NADH", "out"]],
  },
  "oxidacion-peroxisomal-acidos-grasos-muy-largos": {
    1: [["FAD", "in"], ["FADH2", "out"]],
    2: [["O2", "in"], ["H2O2", "out"]],
  },
  "cetogenesis": {
    2: [["H2O", "in"], ["CoA", "out"]],
    4: [["NADH", "in"], ["NAD", "out"]],
    5: [["CO2", "out"]],
  },
  "catabolismo-cuerpos-cetonicos": {
    2: [],
    3: [["CoA", "in"]],
  },
  "carboxilacion-acetil-coa-acc": {
    1: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"], ["CO2", "in"], ["biotina", null]],
    2: [["biotina", null]],
  },
  "sintesis-palmitato-acido-graso-sintasa": {
    1: [["CoA", "out"]],
    2: [["CoA", "out"]],
    3: [["CO2", "out"]],
    4: [["NADPH", "in"], ["NADP", "out"], ["H2O", "out"]],
    5: [["CoA", "out"]],
    6: [["H2O", "in"]],
  },
  "oxidacion-acidos-grasos-cadena-impar": {
    2: [["ATP", "in"], ["CO2", "in"], ["ADP", "out"], ["Pi", "out"], ["biotina", null]],
  },
  "lanzadera-malato": {
    4: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"], ["CoA", "in"]],
    5: [["NADP", "in"], ["NADPH", "out"], ["CO2", "out"]],
  },
  "elongacion-acidos-grasos": {
    1: [["CO2", "out"], ["CoA", "out"]],
  },
  "desaturacion-acidos-grasos": {
    1: [["O2", "in"], ["NADH", "in"], ["NAD", "out"], ["H2O", "out"], ["citocromo b5", null]],
  },
  "sintesis-triacilgliceroles": {
    1: [["CoA", "out"]],
    2: [["CoA", "out"]],
    3: [["H2O", "in"], ["Pi", "out"]],
    4: [["CoA", "out"]],
  },
  "formacion-acido-araquidonico": {
    2: [["O2", "in"], ["NADH", "in"], ["NAD", "out"], ["H2O", "out"], ["citocromo b5", null]],
    3: [["CO2", "out"], ["CoA", "out"]],
    4: [["O2", "in"], ["NADH", "in"], ["NAD", "out"], ["H2O", "out"], ["citocromo b5", null]],
    5: [["H2O", "in"], ["CoA", "out"]],
  },
  "biosintesis-prostaglandinas": {
    1: [["O2", "in"]],
    2: [],
  },
  "via-lipooxigenasa-leucotrienos": {
    1: [["O2", "in"]],
  },
  "via-citocromo-p450-epoxidos": {
    1: [["O2", "in"], ["NADPH", "in"], ["NADP", "out"], ["H2O", "out"]],
  },
  "desaminacion-oxidativa": {
    1: [["O2", "in"], ["H2O2", "out"], ["NH4", "out"], ["FMN", null]],
    2: [["O2", "in"], ["H2O2", "out"], ["FMN", null]],
  },
  "desaminacion-deshidratasa": {
    1: [["NH4", "out"]],
  },
  "transporte-grupo-amino": {
    2: [["H2O", "in"], ["NH4", "out"]],
    4: [["NAD", "in"], ["NADH", "out"], ["NH4", "out"]],
  },
  "interconexion-krebs-urea": {
    1: [["H2O", "in"]],
  },
  "desviacion-malato-aspartato": {
    2: [["NADH", "in"], ["NAD", "out"]],
    4: [["NAD", "in"], ["NADH", "out"]],
  },
  "fenilalanina-tirosina": {
    1: [["O2", "in"], ["BH₄", "in"], ["H2O", "out"]],
    2: [["O2", "in"]],
  },
  "cetoacidos-cadena-ramificada": {
    1: [["NAD", "in"], ["NADH", "out"], ["CoA", "in"], ["CO2", "out"]],
  },
  "purinas-de-novo-imp": {
    1: [["ATP", "in"], ["AMP", "out"], ["PRPP", "out"]],
    2: [["PRPP", "in"], ["H2O", "in"], ["PPi", "out"], ["Glutamato", "out"]],
    3: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"]],
    4: [["N10-formiltetrahidrofolato", "in"], ["THF", "out"]],
    5: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"]],
    6: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"]],
    7: [["CO2", "in"], ["ATP", "in"], ["ADP", "out"], ["Pi", "out"]],
    8: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"]],
    10: [["N10-formiltetrahidrofolato", "in"], ["THF", "out"]],
    11: [["H2O", "out"]],
  },
  "imp-a-amp-y-gmp": {
    1: [["GTP", "in"], ["GDP", "out"], ["Pi", "out"]],
    3: [["NAD", "in"], ["NADH", "out"], ["H2O", "in"]],
    4: [["ATP", "in"], ["AMP", "out"], ["PPi", "out"], ["H2O", "in"], ["GMP", "out"]],
  },
  "degradacion-purinas": {
    1: [["AMP", "in"], ["H2O", "in"], ["Pi", "out"]],
    2: [["H2O", "in"], ["NH4", "out"]],
    3: [["Pi", "in"]],
    4: [["O2", "in"], ["H2O", "in"], ["H2O2", "out"]],
    5: [["O2", "in"], ["H2O", "in"], ["H2O2", "out"]],
    6: [["GMP", "in"], ["H2O", "in"], ["Pi", "out"]],
    7: [["Pi", "in"]],
    8: [["H2O", "in"], ["NH4", "out"]],
    9: [["O2", "in"], ["H2O", "in"], ["H2O2", "out"]],
  },
  "pirimidinas-de-novo-ump": {
    1: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"], ["CO2", "in"]],
    2: [["Pi", "out"]],
    3: [["H2O", "out"]],
    4: [["Ubiquinona", "in"], ["Ubiquinol", "out"]],
    5: [["PRPP", "in"], ["PPi", "out"]],
    6: [["CO2", "out"]],
  },
  "ump-a-utp-ctp": {
    3: [["UTP", "in"], ["CTP", "out"], ["ATP", "in"], ["ADP", "out"], ["Pi", "out"], ["H2O", "in"], ["Glutamina", "in"]],
  },
  "formacion-desoxirribonucleotidos": {
    1: [["H2O", "out"]],
    2: [["NADPH", "in"], ["NADP", "out"]],
  },
  "ump-a-dttp": {
    1: [["UDP", "in"], ["H2O", "out"]],
    2: [["ATP", "in"], ["ADP", "out"]],
    3: [["H2O", "in"], ["PPi", "out"]],
    4: [["N5,N10-metilentetrahidrofolato", "in"], ["THF", "out"]],
  },
  "degradacion-pirimidinas-uracilo-citosina": {
    1: [["H2O", "in"], ["Pi", "out"]],
    2: [["H2O", "in"], ["NH4", "out"]],
    3: [["Pi", "in"]],
    4: [["NADPH", "in"], ["NADP", "out"]],
    5: [["H2O", "in"]],
    6: [["H2O", "in"], ["CO2", "out"], ["NH4", "out"]],
  },
  "degradacion-timina": {
    1: [["H2O", "in"], ["Pi", "out"]],
    2: [["Pi", "in"]],
    3: [["NADPH", "in"], ["NADP", "out"]],
    4: [["H2O", "in"]],
    5: [["H2O", "in"], ["CO2", "out"], ["NH4", "out"]],
  },
  "sintesis-hemo": {
    5: [["CO2", "out"]],
    6: [["O2", "in"], ["CO2", "out"], ["H2O", "out"]],
    7: [["O2", "in"]],
    8: [["Fe²⁺", "in"]],
  },
  "degradacion-hemo": {
    1: [["O2", "in"], ["NADPH", "in"], ["NADP", "out"]],
    2: [["NADPH", "in"], ["NADP", "out"]],
    4: [["UDP-glucurónico", "in"], ["UDP", "out"]],
    5: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"]],
  },
  "sintesis-mevalonato": {
    1: [["CoA", "out"]],
    2: [["H2O", "in"], ["CoA", "out"]],
    3: [["NADPH", "in"], ["NADP", "out"], ["CoA", "out"]],
  },
  "sintesis-isoprenoides": {
    2: [["ATP", "in"], ["ADP", "out"]],
    3: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"], ["CO2", "out"]],
    5: [["PPi", "out"]],
    6: [["PPi", "out"]],
  },
  "sintesis-escualeno": {
    1: [["NADPH", "in"], ["NADP", "out"], ["PPi", "out"]],
  },
  "sintesis-colesterol": {
    1: [["NADPH", "in"], ["NADP", "out"], ["O2", "in"], ["H2O", "out"]],
    3: [["NADPH", "in"], ["NADP", "out"], ["O2", "in"], ["H2O", "out"]],
    6: [["NADPH", "in"], ["NADP", "out"]],
  },
  "regulacion-lxr-oxiesteroles": {
    5: [["Acil-CoA", "in"], ["CoA", "out"]],
  },
  "acidos-biliares": {
    1: [["NADPH", "in"], ["NADP", "out"], ["O2", "in"], ["H2O", "out"]],
    2: [["Glicina o taurina", null]],
    3: [["ATP", "in"], ["ADP", "out"], ["Pi", "out"]],
  },
  "biosintesis-hormonas-esteroideas": {
    2: [["O2", "in"], ["NADPH", "in"], ["NADP", "out"]],
  },
};

const NTP_IDS = new Set(["atp", "gtp", "utp", "ctp"]);
const ENERGIA_IDS = new Set(["atp", "adp", "amp", "gtp", "gdp", "gmp", "utp", "udp", "ump", "ctp", "cdp", "cmp", "ppi", "pi"]);
const REDOX_IDS = new Set(["nad", "nadh", "nadp", "nadph", "fad", "fadh2", "fmn"]);
const COA_IDS = new Set(["coa", "coash"]);
const GAS_IDS = new Set(["co2", "co", "h2o", "h2o2", "o2", "nh4", "bicarbonato"]);

// Color de una etiqueta. La energia se colorea segun el paso: si consume ATP/GTP es
// "gasta"; si lo genera, "genera". Sin nucleosido trifosfato no hay color de energia.
function claseParte(p, energia) {
  if (ENERGIA_IDS.has(p.id)) return energia ?? "otro";
  if (REDOX_IDS.has(p.id)) return "redox";
  if (COA_IDS.has(p.id)) return "coa";
  if (GAS_IDS.has(p.id)) return "gas";
  return "otro";
}

// Todos los cofactores del paso con su direccion: (1) texto "X → Y" de "cofactores",
// (2) compuestos pequenos de sustrato (entran) y producto (salen), (3) reglas y
// overrides. Lo que no tiene direccion confirmada sale sin flecha (d = null).
function reactivosPaso(paso, ruta, a, idx) {
  const orden = { in: 0, out: 1 };
  const ordenados = (lista) => lista.sort((x, y) => (orden[x.d] ?? 2) - (orden[y.d] ?? 2));

  const sobre = OVERRIDES[ruta.id]?.[a.n];
  if (sobre) {
    return ordenados(sobre.map(([s, d, nombre]) => {
      const p = partnerDe(s, idx);
      return p ? { ...p, d: d ?? null } : { id: `txt:${s}`, sigla: s, nombre: nombre ?? "", d: d ?? null };
    }));
  }
  const mapa = new Map();
  const add = (p, d) => {
    const prev = mapa.get(p.id);
    if (prev) {
      if (!prev.d && d) prev.d = d;
      return;
    }
    mapa.set(p.id, { ...p, d: d ?? null });
  };
  const addTexto = (texto, d) => {
    // "2 NADPH" -> "NADPH"; "2.º ATP" -> "ATP"
    const t = texto.replace(/\s+/g, " ").trim().replace(/^(\d+(\.º)?|dos|tres)\s+/i, "");
    if (!t || /^H\s*[+⁺]?$/.test(t)) return;
    // Frases descriptivas ("Centro ferrosulfurado de la enzima", "Se libera...") no son compuestos.
    if (/^(se libera|ver )/i.test(t) || t.split(" ").length > 4) return;
    add(partnerDe(t, idx) ?? { id: `txt:${t}`, sigla: t, nombre: "" }, d);
  };
  const textos = listaCofactores(paso.cofactores);
  for (const t of textos) {
    if (/^consum/i.test(t)) continue;
    if (t.includes("→")) {
      const [izq, ...resto] = t.split("→");
      for (const parte of izq.split(/\s\+\s|\sy\s|,\s*|\s\/\s/)) addTexto(parte, "in");
      for (const parte of resto.join("→").split(/\s\+\s|\sy\s|,\s*|\s\/\s/)) addTexto(parte, "out");
    } else {
      // "NADH / NAD+" son alternativas de la misma pareja: sin direccion en el texto.
      for (const parte of t.split(/\s\+\s|\sy\s|,\s*|\s\/\s/)) addTexto(parte, null);
    }
  }
  for (const c of a.sustCof) add(partnerDe(c.nombre, idx) ?? { id: `txt:${c.nombre}`, sigla: c.nombre, nombre: "" }, "in");
  for (const c of a.prodCof) add(partnerDe(c.nombre, idx) ?? { id: `txt:${c.nombre}`, sigla: c.nombre, nombre: "" }, "out");

  const regla = REGLAS.find((r) => r.re.test(a.enz));
  if (regla) {
    for (const [s, d] of regla.p) {
      const p = partnerDe(s, idx);
      if (p) add(p, d);
    }
  }
  if (/deshidrogenasa/i.test(a.enz)) {
    // Una deshidrogenasa oxida su sustrato: la forma oxidada entra y la reducida sale.
    // Solo rellena las parejas sin direccion; no cambia lo que ya dice el texto.
    const oxidadas = new Set(["nad", "nadp", "fad"]);
    const reducidas = new Set(["nadh", "nadph", "fadh2"]);
    for (const p of mapa.values()) {
      if (p.d) continue;
      if (oxidadas.has(p.id)) p.d = "in";
      else if (reducidas.has(p.id)) p.d = "out";
    }
    if (![...mapa.keys()].some((k) => /nad|fad/.test(k))) {
      const cof = textos.join(" ");
      const par = /NADP/.test(cof) ? ["NADP", "NADPH"] : /NAD/.test(cof) ? ["NAD", "NADH"] : /FAD/.test(cof) ? ["FAD", "FADH2"] : null;
      if (par) {
        const pa = partnerDe(par[0], idx);
        const pb = partnerDe(par[1], idx);
        if (pa) add(pa, "in");
        if (pb) add(pb, "out");
      }
    }
  }
  return ordenados([...mapa.values()]);
}

// Etiqueta de un compuesto que entra o sale en un anillo (no es cofactor de la lista).
function chipMol(c, d, energia) {
  const sigla = c.sigla ?? c.nombre;
  return {
    sigla,
    nombre: c.acronimo ?? "",
    d,
    clase: claseParte({ id: normSigla(sigla) }, energia),
  };
}

// Flecha curva de un cofactor: "in" apunta hacia la reaccion, "out" se aleja de ella.
function svgCurva() {
  // Cabeza rellena alineada con el final de la curva (tangente P2-P1).
  const icono = svgEl("svg", { viewBox: "0 0 30 22", class: "curva", "aria-hidden": "true", focusable: "false" });
  icono.append(
    svgEl("path", { d: "M3 17 Q10 3 19.3 7.7", fill: "none", stroke: "currentColor", "stroke-width": "2.4", "stroke-linecap": "butt" }),
    svgEl("path", { d: "M24.8 10.6 L17.3 11.6 L21.3 3.9 Z", fill: "currentColor", stroke: "currentColor", "stroke-width": "0.8", "stroke-linejoin": "round" })
  );
  return icono;
}

function plegableEl({ titulo, n, contenido }) {
  return el("details", { class: "plegable", name: "ruta-secc" },
    el("summary", { class: "plegable-titulo" },
      el("h2", { class: "plegable-h", text: titulo }),
      n ? el("span", { class: "plegable-n", text: String(n) }) : null),
    el("div", { class: "plegable-cuerpo" }, contenido));
}

// Texto para mostrar// Texto para mostrar: formulas con subindices y signos de carga.

// Pista de una sola vez: se recuerda en localStorage; si no se puede guardar, vuelve a salir.
const PISTA_KEY = "rutas-pista-compuestos";
function pistaCompuestos() {
  if (safeStorageGet(PISTA_KEY) === "1") return null;
  const cerrar = el("button", { type: "button", class: "btn-enlace", text: "Entendido" });
  const aviso = el("div", { class: "aviso-compuestos", role: "note" },
    el("p", { text: "Toca un compuesto para ver más." }),
    cerrar);
  cerrar.addEventListener("click", () => {
    safeStorageSet(PISTA_KEY, "1");
    aviso.remove();
  });
  return aviso;
}

// ---------- Analisis de cada paso ----------

// Exportada para el indice de compuestos (js/compuestos.js): mismo analisis que la vista.
export function analizaPaso(paso, ruta, quimica) {
  const idx = indiceAcronimos(quimica);
  const enz = cleanField(paso.enzima);
  const nota = cleanField(paso.nota);
  const sust = compuestosDe(paso.sustrato, quimica);
  const prod = compuestosDe(paso.producto, quimica);
  const reg = regulacionPara(enz, ruta.regulacion ?? []);
  const a = {
    n: paso.n,
    enz,
    nota,
    sust: sust.filter((c) => !esCofactor(c.nombre)).map((c) => resuelve(c, idx)),
    prod: prod.filter((c) => !esCofactor(c.nombre)).map((c) => resuelve(c, idx)),
    sustCof: sust.filter((c) => esCofactor(c.nombre)).map((c) => resuelve(c, idx)),
    prodCof: prod.filter((c) => esCofactor(c.nombre)).map((c) => resuelve(c, idx)),
    reg,
    clave: reg.length > 0 || CLAVE_NOTA.test(nota),
    mostrarSust: false,
  };
  const partes = reactivosPaso(paso, ruta, a, idx);
  const ntpIn = partes.some((p) => NTP_IDS.has(p.id) && p.d === "in");
  const ntpOut = partes.some((p) => NTP_IDS.has(p.id) && p.d === "out");
  a.energia = ntpIn ? "gasta" : ntpOut ? "genera" : null;
  a.chips = partes.map((p) => ({ sigla: p.sigla, nombre: p.nombre, d: p.d, clase: claseParte(p, a.energia) }));
  return a;
}

// ---------- Cadena lineal ----------

// Etiqueta de cofactor: sigla en negrita, nombre completo debajo y flecha si tiene direccion.
function chipEl(c, compacto = false) {
  const partes = [el("span", { class: "chip-sigla", text: c.sigla })];
  if (c.nombre) partes.push(el("span", { class: "chip-nombre", text: c.nombre }));
  const hijos = [el("span", { class: "chip-txt" }, partes)];
  if (c.d) hijos.push(svgCurva());
  return el(
    "button",
    {
      type: "button",
      class: `chip chip-btn chip-${c.clase ?? "otro"}${c.d ? ` dir-${c.d}` : ""}${compacto ? " chip-compacto" : ""}`,
      title: c.nombre ? `${c.sigla} · ${c.nombre}` : c.sigla,
      "data-compuesto": c.sigla,
      "data-sigla": c.sigla,
      "data-dir": c.d ?? "neutral",
      "aria-label": `Ver el compuesto ${c.sigla}`,
    },
    hijos
  );
}

// Nombres largos que no caben en una etiqueta del anillo: abreviatura visible, nombre
// completo en el tooltip. Solo se usa dentro de los ciclos.
const ABREV_ANILLO = [
  [/^isocitrato deshidrogenasa$/i, "Isocitrato DH"],
  [/^α-cetoglutarato deshidrogenasa$/i, "α-cetoglutarato DH"],
  [/^succinato deshidrogenasa\b/i, "Succinato DH"],
  [/^malato deshidrogenasa$/i, "Malato DH"],
];

function textoArista(a, enCiclo = false) {
  const corta = enCiclo ? ABREV_ANILLO.find(([re]) => re.test(a.enz))?.[1] : null;
  const enzima = a.enz
    ? el("button", {
        type: "button",
        class: "enz",
        title: corta ? a.enz : null,
        "data-enz": a.enz,
      },
      el("span", { class: "txt", text: corta ?? a.enz }),
      el("span", { class: "pista", "aria-hidden": "true", text: "Mostrar paso" }))
    : null;
  return el(
    "div",
    { class: "arista-texto" },
    enzima,
    a.clave ? el("span", { class: "marca-clave", title: "Paso clave: irreversible o regulado", "aria-label": "Paso clave", text: "★" }) : null,
    a.reg.length
      ? el("ul", { class: "reguladores", "aria-label": "Regulación de esta enzima" },
          a.reg.map((r) => el("li", {
            class: `reg ${r.signo === "act" ? "reg-act" : "reg-inh"}`,
            title: `${r.signo === "act" ? "Activa" : "Frena"}: ${r.texto}`,
            "aria-label": r.signo === "act" ? "Activa la enzima" : "Frena la enzima",
            text: r.signo === "act" ? "↑" : "↓",
          })))
      : null
  );
}

// Cadena vertical: cada compuesto es una sola ficha; entre dos fichas va la fila del paso
// (cofactores a la izquierda, flecha con el numero, enzima a la derecha). Un compuesto que ya
// salio como ficha no se vuelve a dibujar: el producto de un paso es el sustrato del siguiente.
function cadenaFilas(lista, ctx, refs) {
  const dibujados = new Set();
  const nuevos = (cs) => cs.filter((c) => {
    const k = claveCompuesto(c.nombre);
    if (dibujados.has(k)) return false;
    dibujados.add(k);
    return true;
  });
  const out = [];
  for (const a of lista) {
    const sust = nuevos(a.sust);
    if (sust.length) out.push(fichaCompuestos(sust, ctx));
    out.push(pasoEl(a, refs));
    const prod = nuevos(a.prod);
    if (prod.length) out.push(fichaCompuestos(prod, ctx));
  }
  return out;
}

function fichaCompuestos(items, ctx) {
  return el("li", { class: "nodo" }, el("div", { class: "paso-eje" }, grupoMoleculas(items, ctx)));
}

// Fila de un paso: cofactores (solo sigla, el nombre completo va en la tarjeta) a la
// izquierda, flecha con el numero en el centro y enzima con marcas a la derecha.
function pasoEl(a, refs) {
  // La altura minima de la fila sale de --chips (ver CSS): cada cofactor ocupa una linea.
  const li = el("li", { class: "paso", tabindex: "-1", "data-paso": a.n },
    el("div", { class: "paso-fila arista", style: { "--chips": String(Math.max(1, a.chips.length)) } },
      el("div", { class: "paso-izq" }, a.chips.map((c) => chipEl(c, true))),
      el("span", { class: "arista-linea", "aria-hidden": "true" }),
      el("span", { class: "paso-num", role: "img", "aria-label": `Paso ${a.n}`, text: String(a.n) }),
      textoArista(a)));
  refs.get(a.n)?.push(li);
  return li;
}

// Leyenda compacta de colores, regulacion y paso clave.
function leyenda() {
  return el(
    "ul",
    { class: "leyenda", "aria-label": "Leyenda del diagrama" },
    el("li", {}, el("i", { class: "sw chip-gasta", "aria-hidden": "true" }), "Gasta energía (ATP → ADP)"),
    el("li", {}, el("i", { class: "sw chip-genera", "aria-hidden": "true" }), "Genera energía (ADP → ATP, GTP)"),
    el("li", {}, el("i", { class: "sw chip-redox", "aria-hidden": "true" }), "Poder reductor (NAD⁺, FAD)"),
    el("li", {}, el("span", { class: "reg reg-act", text: "↑ activa" }), el("span", { class: "reg reg-inh", text: "↓ frena" }), "Regulación"),
    el("li", {}, el("i", { class: "sw chip-coa", "aria-hidden": "true" }), "Coenzima A (acilo)"),
    el("li", {}, el("i", { class: "sw chip-gas", "aria-hidden": "true" }), "Sin dirección (gas, agua, fosfato)"),
    el("li", {}, el("span", { class: "marca-clave", text: "Paso clave" }), "Irreversible o regulado")
  );
}

// ---------- Ciclos ----------

// Un ciclo son al menos 3 pasos que se encadenan: el producto de cada paso es el
// sustrato del siguiente y el ultimo cierra con el primero. Devuelve los pasos del
// anillo en orden ("arcos") y los que quedan fuera; o null si no es un ciclo.
export function detectaCiclo(ruta, analisis) {
  if (analisis.length < 3) return null;
  const productores = new Map();
  const consumidores = new Map();
  const add = (mapa, k, i) => {
    if (!mapa.has(k)) mapa.set(k, new Set());
    mapa.get(k).add(i);
  };
  analisis.forEach((a, i) => {
    a.prod.forEach((c) => add(productores, claveCompuesto(c.nombre), i));
    a.sust.forEach((c) => add(consumidores, claveCompuesto(c.nombre), i));
  });
  const otroPaso = (mapa, k, i) => [...(mapa.get(k) ?? [])].some((j) => j !== i);

  const arcos = analisis.map((a, i) => {
    const forzado = CICLO_ENTRADA[ruta.id]?.[a.n];
    const desde = forzado
      ? a.sust.find((c) => claveCompuesto(c.nombre) === forzado)
      : a.sust.find((c) => otroPaso(productores, claveCompuesto(c.nombre), i));
    const hasta = a.prod.find((c) => otroPaso(consumidores, claveCompuesto(c.nombre), i));
    if (!desde || !hasta) return null;
    return { i, desde, hasta, kDesde: claveCompuesto(desde.nombre), kHasta: claveCompuesto(hasta.nombre) };
  }).filter(Boolean);
  if (arcos.length < 3) return null;

  const porDesde = new Map(arcos.map((arco) => [arco.kDesde, arco]));
  const primero = arcos[0];
  const orden = [primero];
  let cur = primero;
  while (orden.length <= arcos.length) {
    const sig = porDesde.get(cur.kHasta);
    if (!sig || sig.i === primero.i) break;
    if (orden.some((o) => o.i === sig.i)) return null;
    orden.push(sig);
    cur = sig;
  }
  const cierra = cur.kHasta === primero.kDesde;
  if (!cierra || orden.length !== arcos.length || orden.length < 3) return null;
  return { arcos: orden };
}

function bloqueCiclo(ruta, ciclo, analisis, ctx, refs) {
  const m = ciclo.arcos.length;
  const pos = (ang, r) => {
    const rad = (ang * Math.PI) / 180;
    return [RING_VB / 2 + r * Math.cos(rad), RING_VB / 2 + r * Math.sin(rad)];
  };
  const pct = (v) => `${((v / RING_VB) * 100).toFixed(2)}%`;
  const angNodo = (k) => -90 + (k * 360) / m;
  const delta = (Math.asin(Math.min(0.9, 72 / RING_R)) * 180) / Math.PI;
  const idFlecha = `flecha-${ruta.id.replace(/[^a-z0-9-]/gi, "")}`;

  const svg = svgEl("svg", { class: "ciclo-svg", viewBox: `0 0 ${RING_VB} ${RING_VB}`, "aria-hidden": "true", focusable: "false" });
  const marcador = svgEl("marker", { id: idFlecha, viewBox: "0 0 10 10", refX: "10", refY: "5", markerUnits: "userSpaceOnUse", markerWidth: "16", markerHeight: "16", orient: "auto", overflow: "visible" });
  marcador.append(svgEl("path", { d: "M0 0 L10 5 L0 10 z", style: "fill: var(--tc)" }));
  const defs = svgEl("defs");
  defs.append(marcador);
  svg.append(defs);

  ciclo.arcos.forEach((_, r) => {
    const [x0, y0] = pos(angNodo(r) + delta, RING_R);
    const [x1, y1] = pos(angNodo(r + 1) - delta, RING_R);
    svg.append(svgEl("path", {
      d: `M${x0.toFixed(1)} ${y0.toFixed(1)} A${RING_R} ${RING_R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`,
      fill: "none",
      style: "stroke: var(--tc)",
      "stroke-width": "5",
      "stroke-linecap": "butt",
      "marker-end": `url(#${idFlecha})`,
    }));
  });

  const wrap = el("div", { class: "ciclo solo-ancho", role: "group", "aria-label": `Ciclo: ${ruta.nombre}` }, svg);

  // Compuesto k del anillo = producto del paso anterior en el ciclo.
  for (let k = 0; k < m; k++) {
    const arco = ciclo.arcos[(k - 1 + m) % m];
    const [x, y] = pos(angNodo(k), RING_R);
    wrap.append(el("div", { class: "ciclo-nodo", style: { left: pct(x), top: pct(y) } }, nodoEl(arco.hasta, ctx)));
  }

  ciclo.arcos.forEach((arco, r) => {
    const a = analisis[arco.i];
    const ang = angNodo(r) + 180 / m;
    const [bx, by] = pos(ang, RING_R);
    // Las etiquetas vecinas alternan de radio para no pisarse.
    const [lx, ly] = pos(ang, LABEL_R + OFFSET_ETIQ[r % OFFSET_ETIQ.length]);
    wrap.append(el("span", { class: "paso-num ciclo-num", style: { left: pct(bx), top: pct(by) } },
      el("span", { class: "sr", text: "Paso " }), String(a.n)));

    const extraSust = a.sust.filter((c) => claveCompuesto(c.nombre) !== arco.kDesde);
    const extraProd = a.prod.filter((c) => claveCompuesto(c.nombre) !== arco.kHasta);
    const chips = [
      ...a.chips,
      ...extraSust.map((c) => chipMol(c, "in", a.energia)),
      ...extraProd.map((c) => chipMol(c, "out", a.energia)),
    ];
    const etiqueta = el("div", { class: "ciclo-etiqueta", "data-paso": a.n, style: { left: pct(lx), top: pct(ly) } },
      textoArista(a, true),
      chips.length ? el("div", { class: "chips" }, chips.map(chipEl)) : null);
    wrap.append(etiqueta);
    refs.get(a.n)?.push(etiqueta);
  });

  wrap.append(el("div", { class: "ciclo-centro" },
    el("span", { class: "ciclo-icono", "aria-hidden": "true", text: "↻" }),
    el("span", { text: "Ciclo" })));
  return wrap;
}

// ---------- Resumen en cadena ----------

// Mini cadena de compuestos principales. Cada elemento lleva al paso correspondiente.
function bloqueCadena(analisis, refs) {
  const items = [];
  analisis.forEach((a, i) => {
    if (i === 0 && a.sust.length) items.push({ nombre: a.sust[0].nombre, n: a.n });
    if (a.prod.length) {
      const p = a.prod[0];
      const ultimo = items[items.length - 1];
      if (!ultimo || claveCompuesto(ultimo.nombre) !== claveCompuesto(p.nombre)) items.push({ nombre: p.nombre, n: a.n });
    }
  });
  if (items.length < 2) return null;

  const lista = el("ol", { class: "cadena" },
    items.map((it) => {
      const boton = el("button", {
        type: "button",
        class: "cad",
        title: `Ir al paso ${it.n}`,
        text: truncate(it.nombre, 34),
      });
      boton.addEventListener("click", () => irAPaso(refs.get(it.n)));
      return el("li", {}, boton);
    })
  );
  return el(
    "section",
    { class: "resumen-cadena", "aria-label": "Resumen de la ruta" },
    el("h2", { class: "cadena-titulo", text: "Recorrido" }),
    lista
  );
}

function irAPaso(elementos) {
  const li = (elementos ?? []).find((e) => e.getClientRects().length) ?? elementos?.[0];
  if (!li) return;
  const reducir = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  li.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "center" });
  li.focus({ preventScroll: true });
  li.classList.add("destacado");
  clearTimeout(li._destacado);
  li._destacado = setTimeout(() => li.classList.remove("destacado"), 1800);
}

// ---------- Reactome ----------

function bloqueReactome(ruta, stId) {
  if (!stId) return null;
  const svg = `${REACTOME}/ContentService/exporter/diagram/${stId}.svg`;
  return el(
    "section",
    { class: "reactome", "aria-label": "Diagrama completo de Reactome" },
    el("details", { class: "reactome-caja" },
      el("summary", { class: "btn-tog", text: "Ver diagrama completo (Reactome)" }),
      el("a", {
        class: "reactome-enlace",
        href: svg,
        target: "_blank",
        rel: "noopener",
        "aria-label": `Diagrama de Reactome de ${ruta.nombre}, a tamaño completo (se abre en una pestaña nueva)`,
      }, el("img", {
        src: svg,
        alt: `Diagrama de la ruta ${ruta.nombre} en Reactome`,
        loading: "lazy",
        decoding: "async",
      })),
      el("p", { class: "atrib" },
        "Diagrama: Reactome (CC BY 4.0) · ",
        el("a", { href: REACTOME, target: "_blank", rel: "noopener", text: "reactome.org" }),
        ` · Identificador ${stId} · `,
        el("a", { href: `${REACTOME}/PathwayBrowser/#/${stId}`, target: "_blank", rel: "noopener", text: "Abrir en Reactome" })
      )
    )
  );
}

// ---------- Enzimas y regulacion ----------

// Candidatos para reconocer la enzima dentro de los textos de regulacion.
function candidatosEnzima(enzima) {
  const sinParentesis = normKey(enzima.replace(/\([^)]*\)/g, ""));
  const parentesis = [...enzima.matchAll(/\(([^)]*)\)/g)].map((m) => normKey(m[1]));
  return [sinParentesis, ...parentesis].filter((c) => c.length >= 4);
}

export function regulacionPara(enzima, regulaciones) {
  if (!enzima || !regulaciones.length) return [];
  const cands = candidatosEnzima(enzima);
  if (!cands.length) return [];
  const out = [];
  const vistos = new Set();
  // Una insignia por signo; el texto completo queda en el tooltip de la primera.
  const add = (signo, texto) => {
    if (vistos.has(signo)) return;
    vistos.add(signo);
    out.push({ signo, texto });
  };
  for (const r of regulaciones) {
    const nr = normKey(r);
    if (!cands.some((c) => nr.includes(c))) continue;
    if (/inhib|frena|reprim|bloque/.test(nr)) add("inh", r);
    if (/activ|estimul|induc/.test(nr)) add("act", r);
  }
  return out.slice(0, 3);
}

// ---------- Conexiones ----------

function bloqueConexiones(model, ruta, dir) {
  const items = conexiones(model, ruta, dir);
  if (!items.length) return null;
  const titulo = dir === "entra" ? "Viene de" : "Lleva a";
  const flecha = dir === "entra" ? "←" : "→";
  const fila = ({ e, otro }) => {
    const met = cleanMetabolito(e.metabolito, 40);
    const cabecera = met
      ? el("button", { ...atributosCompuesto(e.metabolito), class: "cx-met cx-btn", text: met })
      : el("span", { class: "cx-met", text: otro.nombre });
    const ruta = el(
      "a",
      { class: "cx-ruta", href: `#ruta=${encodeURIComponent(otro.id)}` },
      el("span", { class: "cx-otra", text: met ? otro.nombre : `Tema ${otro.tema}` }),
      el("span", { class: "cx-tema", text: `Tema ${otro.tema} · ${TIPOS[e.tipo]?.label ?? ""}`.replace(/ · $/, "") })
    );
    return el("li", {}, el("div", { class: `cx t-${otro.tema}` }, cabecera, ruta));
  };
  const resto = items.slice(3);
  return el(
    "section",
    { class: `conexiones ${dir}`, "aria-label": titulo },
    el("h3", { class: "conex-titulo" }, el("span", { text: titulo }), el("span", { class: "flecha", "aria-hidden": "true", text: ` ${flecha}` })),
    el("ul", { class: "cx-lista" },
      items.slice(0, 3).map(fila),
      resto.length
        ? el("li", { class: "ver-todas" }, el("details", {},
            el("summary", { text: `Ver todas (${items.length})` }),
            el("ul", { class: "cx-lista" }, resto.map(fila))))
        : null)
  );
}

// Relaciones de la ruta: entrantes (dir "entra") o salientes ("sale").
// Prioriza otros temas y tipos mas utiles. Maximo MAX_CONEXIONES.
export function conexiones(model, ruta, dir) {
  const aristas = model.edges.filter((e) => (dir === "entra" ? e.target === ruta.id : e.source === ruta.id));
  const vistos = new Set();
  const items = [];
  for (const e of aristas) {
    const otroId = dir === "entra" ? e.source : e.target;
    const otro = model.byId.get(otroId);
    if (!otro || vistos.has(otro.id)) continue;
    vistos.add(otro.id);
    items.push({ e, otro });
  }
  items.sort((a, b) => {
    const mismoA = a.otro.tema === ruta.tema ? 1 : 0;
    const mismoB = b.otro.tema === ruta.tema ? 1 : 0;
    if (mismoA !== mismoB) return mismoA - mismoB;
    return ORDEN_TIPO.indexOf(a.e.tipo) - ORDEN_TIPO.indexOf(b.e.tipo);
  });
  return items.slice(0, MAX_CONEXIONES);
}
