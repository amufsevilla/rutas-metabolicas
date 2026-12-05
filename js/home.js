// Inicio: mapa del metabolismo (SVG dibujado a mano), tarjetas de temas, busqueda
// y la lista de rutas de cada tema.

import { TEMAS, TEMA_NUMBERS } from "./config.js";
import { el, svgEl, normKey, resumenFrase, cleanText, leeProgresoRuta } from "./util.js";

const HUB_H = 84;
// Nodos sin flechas en el mapa: se llega a ellos desde su tema (no se dibujan huerfanos).
const SIN_ENLACE_MAPA = new Set(["colesterol", "nucleotidos", "hemo"]); // sin relacion de producto en relaciones.json con flecha limpia

// Escritorio: cadena principal en la fila de arriba; ramas debajo.
const DESKTOP = {
  vb: [1300, 560],
  hubW: 204,
  fontSpine: 25,
  fontRama: 23,
  hubs: [
    { id: "glucosa", lines: ["Glucosa"], ruta: "transporte-glucosa", x: 110, y: 130, spine: true, tip: "Entrada de glucosa en la célula y su transporte." },
    { id: "glucolisis", lines: ["Glucólisis"], ruta: "glucolisis", x: 370, y: 130, spine: true, tip: "Glucosa → piruvato: rinde ATP y NADH." },
    { id: "piruvato", lines: ["Piruvato"], ruta: "descarboxilacion-oxidativa-piruvato", x: 630, y: 130, spine: true, tip: "Piruvato → acetil-CoA (descarboxilación oxidativa)." },
    { id: "acetil", lines: ["Acetil-CoA"], ruta: "beta-oxidacion-mitocondrial", x: 890, y: 130, spine: true, tip: "También sale de la degradación de grasas (β-oxidación)." },
    { id: "krebs", lines: ["Ciclo de", "Krebs"], ruta: "ciclo-krebs", x: 1150, y: 130, spine: true, tip: "Acetil-CoA → CO₂, NADH y FADH₂." },
    { id: "glucogeno", lines: ["Glucógeno"], ruta: "glucogenogenesis", x: 110, y: 300, tip: "Síntesis y degradación del glucógeno." },
    { id: "gluconeo", lines: ["Gluconeo-", "génesis"], ruta: "gluconeogenesis", x: 370, y: 300, tip: "Fabricar glucosa a partir de piruvato y otros compuestos." },
    { id: "insulina", lines: ["Insulina y", "glucagón"], ruta: "homeostasis-glucosa", x: 630, y: 300, tip: "Hormonas que suben y bajan la glucosa en sangre." },
    { id: "acidos", lines: ["Ácidos", "grasos"], ruta: "activacion-acidos-grasos", x: 890, y: 300, tip: "Activación de grasas para entrar a la mitocondria." },
    { id: "cadena", lines: ["Cadena", "respiratoria"], ruta: "fosforilacion-oxidativa", x: 1150, y: 300, tip: "Transporte de electrones: aquí se forma la mayor parte del ATP." },
    { id: "pentosas", lines: ["Pentosas", "fosfato"], ruta: "via-pentosas-fosfato", x: 110, y: 470, tip: "Desvío de la glucosa-6-fosfato: produce NADPH y ribosa." },
    { id: "aminos", lines: ["Aminoácidos"], ruta: "transaminacion", x: 370, y: 470, tip: "Pasan el grupo amino; su esqueleto entra en la gluconeogénesis." },
    { id: "colesterol", lines: ["Colesterol"], ruta: "sintesis-mevalonato", x: 630, y: 470, tip: "Se fabrica a partir de acetil-CoA vía mevalonato." },
    { id: "nucleotidos", lines: ["Nucleótidos"], ruta: "purinas-de-novo-imp", x: 890, y: 470, tip: "Síntesis de novo del anillo de purina." },
    { id: "hemo", lines: ["Grupo hemo"], ruta: "sintesis-hemo", x: 1150, y: 470, tip: "Síntesis del grupo hemo (hemoglobina y otras proteínas)." },
  ],
  edges: [
    ["glucosa", "glucolisis"], ["glucolisis", "piruvato"], ["piruvato", "acetil"], ["acetil", "krebs"],
    ["krebs", "cadena"], ["glucolisis", "pentosas"], ["glucosa", "glucogeno"], ["piruvato", "gluconeo", { dash: true }],
    ["insulina", "gluconeo", { dash: true }], ["insulina", "acidos", { dash: true }],
    ["aminos", "gluconeo"], ["acidos", "acetil"],
  ],
};

// Movil: columna de la cadena principal a la izquierda, ramas a la derecha.
const PORTRAIT = {
  vb: [420, 1270],
  hubW: 180,
  fontSpine: 21,
  fontRama: 20,
  hubs: [
    { id: "glucosa", lines: ["Glucosa"], ruta: "transporte-glucosa", x: 110, y: 90, spine: true, tip: "Entrada de glucosa en la célula y su transporte." },
    { id: "glucolisis", lines: ["Glucólisis"], ruta: "glucolisis", x: 110, y: 230, spine: true, tip: "Glucosa → piruvato: rinde ATP y NADH." },
    { id: "piruvato", lines: ["Piruvato"], ruta: "descarboxilacion-oxidativa-piruvato", x: 110, y: 370, spine: true, tip: "Piruvato → acetil-CoA (descarboxilación oxidativa)." },
    { id: "acetil", lines: ["Acetil-CoA"], ruta: "beta-oxidacion-mitocondrial", x: 110, y: 510, spine: true, tip: "También sale de la degradación de grasas (β-oxidación)." },
    { id: "krebs", lines: ["Ciclo de", "Krebs"], ruta: "ciclo-krebs", x: 110, y: 650, spine: true, tip: "Acetil-CoA → CO₂, NADH y FADH₂." },
    { id: "cadena", lines: ["Cadena", "respiratoria"], ruta: "fosforilacion-oxidativa", x: 110, y: 790, spine: true, tip: "Transporte de electrones: aquí se forma la mayor parte del ATP." },
    { id: "glucogeno", lines: ["Glucógeno"], ruta: "glucogenogenesis", x: 310, y: 90, tip: "Síntesis y degradación del glucógeno." },
    { id: "insulina", lines: ["Insulina y", "glucagón"], ruta: "homeostasis-glucosa", x: 310, y: 230, tip: "Hormonas que suben y bajan la glucosa en sangre." },
    { id: "gluconeo", lines: ["Gluconeo-", "génesis"], ruta: "gluconeogenesis", x: 310, y: 370, tip: "Fabricar glucosa a partir de piruvato y otros compuestos." },
    { id: "acidos", lines: ["Ácidos", "grasos"], ruta: "activacion-acidos-grasos", x: 310, y: 510, tip: "Activación de grasas para entrar a la mitocondria." },
    { id: "pentosas", lines: ["Pentosas", "fosfato"], ruta: "via-pentosas-fosfato", x: 310, y: 650, tip: "Desvío de la glucosa-6-fosfato: produce NADPH y ribosa." },
    { id: "aminos", lines: ["Aminoácidos"], ruta: "transaminacion", x: 310, y: 790, tip: "Pasan el grupo amino; su esqueleto entra en la gluconeogénesis." },
    { id: "colesterol", lines: ["Colesterol"], ruta: "sintesis-mevalonato", x: 310, y: 930, tip: "Se fabrica a partir de acetil-CoA vía mevalonato." },
    { id: "nucleotidos", lines: ["Nucleótidos"], ruta: "purinas-de-novo-imp", x: 310, y: 1070, tip: "Síntesis de novo del anillo de purina." },
    { id: "hemo", lines: ["Grupo hemo"], ruta: "sintesis-hemo", x: 310, y: 1210, tip: "Síntesis del grupo hemo (hemoglobina y otras proteínas)." },
  ],
  edges: [
    ["glucosa", "glucolisis"], ["glucolisis", "piruvato"], ["piruvato", "acetil"],
    ["acetil", "krebs"], ["krebs", "cadena"], ["insulina", "gluconeo", { dash: true }],
  ],
};

function layoutPara(ancho) {
  return ancho <= 640 ? PORTRAIT : DESKTOP;
}

// Punto donde la recta desde el centro del rectangulo en direccion d sale del borde.
function salida(cx, cy, hw, hh, dx, dy) {
  const tx = dx !== 0 ? hw / Math.abs(dx) : Infinity;
  const ty = dy !== 0 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);
  return { x: cx + dx * t, y: cy + dy * t };
}

function flecha(desde, hasta, hw, hh) {
  const vx = hasta.x - desde.x;
  const vy = hasta.y - desde.y;
  const len = Math.hypot(vx, vy) || 1;
  const ux = vx / len;
  const uy = vy / len;
  const gap = 8;
  const p1 = salida(desde.x, desde.y, hw + gap, hh + gap, ux, uy);
  const p2 = salida(hasta.x, hasta.y, hw + gap, hh + gap, -ux, -uy);
  const head = 16;
  const base = { x: p2.x - ux * head, y: p2.y - uy * head };
  const perp = { x: -uy * 9, y: ux * 9 };
  return {
    line: [p1, base],
    tip: [p2, { x: base.x + perp.x, y: base.y + perp.y }, { x: base.x - perp.x, y: base.y - perp.y }],
  };
}

function pointsStr(pts) {
  return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

// Mapa del metabolismo: SVG con cajas grandes. Cada caja es un enlace a su ruta.
function buildMapa(model, ancho) {
  const layout = layoutPara(ancho);
  const [vw, vh] = layout.vb;
  const wrap = el("div", { class: "mapa", role: "region", "aria-label": "Mapa del metabolismo" });
  const tip = el("div", { class: "tip", role: "tooltip", hidden: true });
  const svg = svgEl("svg", {
    viewBox: `0 0 ${vw} ${vh}`,
    role: "group",
    "aria-label": "Mapa del metabolismo: glucosa, glucólisis, piruvato, acetil-CoA, ciclo de Krebs y cadena respiratoria, con ramas",
    focusable: "false",
  });

  const defs = svgEl("defs");
  const filtro = svgEl("filter", { id: "trazo-mano", x: "-5%", y: "-5%", width: "110%", height: "110%" });
  filtro.append(
    svgEl("feTurbulence", { type: "fractalNoise", baseFrequency: "0.035", numOctaves: "2", seed: "7", result: "ruido" }),
    svgEl("feDisplacementMap", { in: "SourceGraphic", in2: "ruido", scale: "4", xChannelSelector: "R", yChannelSelector: "G" })
  );
  defs.append(filtro);
  svg.append(defs);

  svg.append(svgEl("rect", { x: 0, y: 0, width: vw, height: vh, rx: 28, class: "lienzo" }));

  const hubs = new Map();
  for (const h of layout.hubs) {
    if (SIN_ENLACE_MAPA.has(h.id)) continue;
    const ruta = model.byId.get(h.ruta);
    if (!ruta) continue;
    hubs.set(h.id, { ...h, ruta, tema: ruta.tema, hw: layout.hubW / 2, hh: HUB_H / 2 });
  }

  // Aristas bajo las cajas.
  const grupoAristas = svgEl("g", { class: "aristas", filter: "url(#trazo-mano)" });
  for (const [de, a, opts] of layout.edges) {
    const A = hubs.get(de);
    const B = hubs.get(a);
    if (!A || !B) continue;
    const f = flecha(A, B, A.hw, A.hh);
    // Dibujo: linea hasta la base de la punta + triangulo de punta.
    const color = opts?.dash ? A.tema : B.tema;
    const linea = svgEl("polyline", {
      points: pointsStr(f.line),
      class: `arista t-${color}${opts?.dash ? " punteada" : ""}`,
      fill: "none",
    });
    const punta = svgEl("polygon", { points: pointsStr(f.tip), class: `punta t-${color}` });
    grupoAristas.append(linea, punta);
  }
  svg.append(grupoAristas);

  // Cajas.
  const hide = () => {
    tip.hidden = true;
  };
  const showTip = (node, text) => {
    tip.textContent = text;
    tip.hidden = false;
    const r = node.getBoundingClientRect();
    const w = wrap.getBoundingClientRect();
    tip.style.left = `${r.left - w.left + r.width / 2}px`;
    tip.style.top = `${r.top - w.top}px`;
  };

  for (const h of hubs.values()) {
    const a = svgEl("a", {
      href: `#ruta=${encodeURIComponent(h.ruta.id)}`,
      class: `hub t-${h.tema}${h.spine ? " spine" : ""}`,
      "aria-label": `${h.lines.join(" ")}. ${h.tip}`,
    });
    const g = svgEl("g", {});
    g.append(svgEl("rect", {
      x: h.x - h.hw, y: h.y - h.hh, width: h.hw * 2, height: h.hh * 2, rx: 18,
    }));
    const text = svgEl("text", {
      x: h.x,
      y: h.y,
      "text-anchor": "middle",
      "font-size": h.spine ? layout.fontSpine : layout.fontRama,
      class: h.spine ? "hub-txt spine-txt" : "hub-txt",
    });
    const n = h.lines.length;
    h.lines.forEach((line, i) => {
      const t = svgEl("tspan", { x: h.x, dy: i === 0 ? `${-(n - 1) * 0.55}em` : "1.1em" });
      t.textContent = line;
      text.append(t);
    });
    g.append(text);
    a.append(g);
    a.addEventListener("pointerenter", () => showTip(a, h.tip));
    a.addEventListener("pointerleave", hide);
    a.addEventListener("focus", () => showTip(a, h.tip));
    a.addEventListener("blur", hide);
    svg.append(a);
  }

  wrap.append(svg, tip);
  return wrap;
}

function leyendaTemas(model) {
  return el(
    "ul",
    { class: "temas-grid", "aria-label": "Temas" },
    TEMA_NUMBERS.map((n) => {
      const info = model.temas.find((t) => t.numero === n);
      const count = info?.count ?? 0;
      return el(
        "li",
        {},
        el(
          "a",
          { class: `tema-card t-${n}`, href: `#tema=${n}` },
          el("span", { class: "tema-num", text: String(n), "aria-hidden": "true" }),
          el("span", { class: "tema-titulo", text: TEMAS[n]?.corto ?? `Tema ${n}` }),
          el("span", { class: "tema-count", text: `${count} ${count === 1 ? "ruta" : "rutas"}` })
        )
      );
    })
  );
}

function buscador(model, onChange) {
  const input = el("input", {
    type: "search",
    id: "buscar",
    class: "buscar",
    placeholder: "Ej.: glucólisis, PFK, urea",
    autocomplete: "off",
  });
  input.addEventListener("input", () => onChange(input.value));
  return el(
    "div",
    { class: "buscar-caja" },
    el("label", { for: "buscar", class: "etiqueta", text: "Buscar una ruta o una enzima" }),
    input,
  );
}

function resultados(model, texto) {
  const q = normKey(texto);
  const lista = el("ul", { class: "resultados" });
  if (!q) return lista;
  const hits = model.rutas.filter((r) => r.searchText.includes(q)).slice(0, 12);
  if (!hits.length) {
    lista.append(el("li", { class: "vacio", text: "Ninguna ruta coincide con esa palabra." }));
    return lista;
  }
  for (const r of hits) {
    lista.append(el(
      "li",
      {},
      el("a", { class: `resultado t-${r.tema}`, href: `#ruta=${encodeURIComponent(r.id)}` },
        el("span", { class: "resultado-nombre", text: r.nombre }),
        el("span", { class: "resultado-tema", text: `Tema ${r.tema}` }))
    ));
  }
  return lista;
}

export function renderInicio(model, warnings = []) {
  const root = el("div", { class: "vista inicio" });
  root.dataset.titulo = "Inicio";

  if (warnings.length) {
    root.append(el("div", { class: "aviso", role: "status" }, ...warnings.map((w) => el("p", { text: w }))));
  }

  root.append(el("h1", { text: "Elige un tema" }));
  root.append(el("p", { class: "lead", text: "Toca un tema, o busca una ruta o una enzima." }));

  const zona = el("div", { class: "zona-mapa" });
  const mapaWrap = el("div", { class: "mapa-zona" });
  const resWrap = el("div", { class: "resultados-zona" });
  const pintaMapa = () => {
    const ancho = window.innerWidth;
    mapaWrap.replaceChildren(buildMapa(model, ancho));
  };
  pintaMapa();

  let ultimoLayout = window.innerWidth <= 640;
  const alCambiarTamano = () => {
    const ahora = window.innerWidth <= 640;
    if (ahora !== ultimoLayout) {
      ultimoLayout = ahora;
      pintaMapa();
    }
  };
  window.addEventListener("resize", alCambiarTamano);

  const onBuscar = (texto) => {
    const hayTexto = normKey(texto).length > 0;
    mapaWrap.hidden = hayTexto;
    temasWrap.hidden = hayTexto;
    resWrap.replaceChildren(resultados(model, texto));
  };

  // Primero los temas (la navegacion real); el mapa completo, debajo.
  const temasWrap = el("section", { "aria-labelledby": "h-temas" },
    el("h2", { class: "subtitulo", id: "h-temas", text: "Temas" }),
    leyendaTemas(model));
  zona.append(buscador(model, onBuscar), resWrap);
  root.append(zona, temasWrap);
  root.append(el("section", { "aria-labelledby": "h-mapa" },
    el("h2", { class: "subtitulo", id: "h-mapa", text: "Mapa de las rutas" }),
    mapaWrap));
  return root;
}

export function renderTema(model, numero) {
  const root = el("div", { class: `vista tema t-${numero}` });
  const info = model.temas.find((t) => t.numero === numero);
  const titulo = TEMAS[numero]?.corto ?? `Tema ${numero}`;
  root.dataset.titulo = `Tema ${numero}`;

  root.append(el(
    "nav",
    { class: "migas", "aria-label": "Ruta de navegación" },
    el("a", { href: "#", text: "Inicio" }),
    el("span", { "aria-hidden": "true", text: "›" }),
    el("span", { text: `Tema ${numero}` })
  ));

  if (!info) {
    root.append(el("h1", { text: titulo }));
    root.append(el("p", { class: "lead", text: "Este tema todavía no tiene datos cargados." }));
    return root;
  }

  root.append(el("h1", { text: titulo }));
  root.append(el("p", { class: "lead", text: cleanText(info.titulo).replace(/^Metabolismo\.\s*/i, "") }));

  const rutas = model.rutas.filter((r) => r.tema === numero);
  root.append(el(
    "ul",
    { class: "lista-rutas" },
    rutas.map((r) => el(
      "li",
      {},
      el(
        "a",
        { class: `fila-ruta t-${numero}`, href: `#ruta=${encodeURIComponent(r.id)}` },
        el("span", { class: "fila-nombre", text: r.nombre }),
        (() => {
          const pr = leeProgresoRuta(r.id);
          if (!pr || !pr.m) return null;
          return el("span", { class: "fila-progreso" + (pr.n >= pr.m ? " completa" : ""), text: pr.n >= pr.m ? `✓ ${pr.m} de ${pr.m}` : `${pr.n} de ${pr.m} enzimas` });
        })(),
        r.resumen ? el("span", { class: "fila-resumen", text: resumenFrase(r.resumen, 130) }) : null
      )
    ))
  ));
  root.append(el("a", { class: "btn", href: "#", text: "Volver al mapa" }));
  return root;
}
