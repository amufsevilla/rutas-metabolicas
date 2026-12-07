// Tarjeta flotante con la estructura de un metabolito esencial (data/esenciales.json).
// Un unico punto de delegacion (document): cualquier elemento con data-compuesto cuyo
// nombre sea esencial muestra la tarjeta al pasar el cursor (150 ms), al enfocarlo con
// teclado o, en tactil, al tocar el icono de matraz (⚗). Un toque normal en el nombre
// sigue abriendo el panel del compuesto. Sin datos externos: PNG locales de assets/mol.

import { capitalizar, normKey } from "./util.js";

const DEMORA_MS = 150;
const CARD_ID = "hc-card";
const ICONO = `<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false"><path d="M9 3h6M10 3v6.2L4.9 18a2 2 0 0 0 1.7 3h10.8a2 2 0 0 0 1.7-3L14 9.2V3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.5 15h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

// Misma clave que claveCompuesto (pathway.js): sin acentos, parentesis, "libre" ni signos.
export function clave(texto) {
  const plano = String(texto ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "");
  return normKey(plano.replace(/\([^)]*\)/g, " "))
    .replace(/α/g, "alfa")
    .replace(/β/g, "beta")
    .replace(/δ/g, "delta")
    .replace(/\s+(libre|libres)$/, "")
    .replace(/[^a-z0-9]/g, "");
}

function titulo(nombre) {
  return capitalizar(String(nombre ?? "")).replace(/coa/gi, "CoA");
}

async function leeJson(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } catch {
    return {};
  }
}

// Mapa clave -> entrada. Un nombre, sigla o clave de quimica que comparte CID con un
// esencial (p. ej. "glucosa libre") tambien cuenta como esencial.
async function cargaDatos() {
  const [esen, qui] = await Promise.all([leeJson("data/esenciales.json"), leeJson("assets/quimica.json")]);
  const mapa = new Map();
  const porCidLocal = new Map();
  const acronimos = qui.acronimos ?? {};
  const acrDe = (nombre) => Object.entries(acronimos).find(([id, v]) =>
    clave(id) === clave(nombre) || (v?.sigla && clave(v.sigla) === clave(nombre)))?.[1];
  for (const nombre of esen.compuestos ?? []) {
    const h = qui[nombre];
    if (!h || typeof h !== "object" || !h.cid) continue;
    const acr = acrDe(nombre);
    const entrada = {
      // Formulas (H2O) o siglas (ATP): el nombre completo en espanol es el titulo; la sigla va debajo.
      nombre: titulo(acr?.nombre && (/\d/.test(nombre) || clave(acr.sigla) === clave(nombre)) ? acr.nombre : nombre),
      en: h.en ?? "",
      cid: h.cid,
      src: `assets/mol/${h.cid}.png`,
      sigla: acr?.sigla ?? "",
      acronimo: acr?.nombre ?? "",
    };
    if (!porCidLocal.has(h.cid)) porCidLocal.set(h.cid, entrada);
    mapa.set(clave(nombre), entrada);
  }
  for (const [k, v] of Object.entries(qui)) {
    if (k === "acronimos" || k === "reactome" || !v || typeof v !== "object") continue;
    const e = porCidLocal.get(v.cid);
    if (e && !mapa.has(clave(k))) mapa.set(clave(k), e);
  }
  for (const [id, v] of Object.entries(acronimos)) {
    const e = porCidLocal.get(v?.cid);
    if (!e) continue;
    for (const s of [id, v.sigla]) if (s && !mapa.has(clave(s))) mapa.set(clave(s), e);
  }
  porCid = porCidLocal;
  return mapa;
}

let mapa = null;
let porCid = new Map();
let listo = null;
let instalado = false;
let card = null;
let current = null; // elemento disparador visible o en espera
let pendiente = null;
let timer = 0;
let motivo = null; // "raton" | "foco" | "toque"
let ultimoPuntero = "mouse";
const precarga = new Map();

const esperaMapa = () => listo ?? Promise.resolve(null);

// Disparador: data-compuesto (catalogo, pasos, panel) o data-hc-nombre (opciones del repaso).
const SELECTOR_DISPARO = "[data-compuesto], [data-hc-nombre]";

function disparador(target) {
  return target instanceof Element ? target.closest(SELECTOR_DISPARO) : null;
}

function entradaDe(trig) {
  if (!mapa || !trig) return null;
  if (trig.dataset.compuesto === undefined) return mapa.get(clave(trig.dataset.hcNombre)) ?? null;
  const porNombre = mapa.get(clave(trig.dataset.compuesto)) ?? (trig.dataset.sigla ? mapa.get(clave(trig.dataset.sigla)) ?? null : null);
  if (porNombre) return porNombre;
  // Sin nombre reconocible (p. ej. una tarjeta del catalogo con su dibujo): el CID de la imagen.
  const src = trig.querySelector('img[src^="assets/mol/"]')?.getAttribute("src") ?? "";
  const cid = src.match(/^assets\/mol\/(\d+)\.png$/);
  return cid ? porCid.get(Number(cid[1])) ?? null : null;
}

// Estudio: los compuestos ocultos no se pueden revelar con la tarjeta.
function oculto(trig) {
  return !!trig.closest(".estudio-comp") && trig.classList.contains("mol-btn") && !trig.classList.contains("rev");
}

function precargaImagen(entrada) {
  if (precarga.has(entrada.src)) return;
  const img = new Image();
  img.decoding = "async";
  img.src = entrada.src;
  precarga.set(entrada.src, img);
}

// Icono de matraz en los nombres esenciales (solo informativo para el lector de pantalla).
// Las opciones del repaso (.opcion) son un nombre suelto: se marcan solo si el texto es esencial.
function decora(raiz) {
  if (!mapa || !(raiz instanceof Element)) return;
  const nodos = [raiz, ...raiz.querySelectorAll("[data-compuesto], .opcion")];
  for (const n of nodos) {
    if (n.dataset.hcDeco === "1") continue;
    const esOpcion = n.classList.contains("opcion");
    if (!esOpcion && !n.matches?.("[data-compuesto]")) continue;
    n.dataset.hcDeco = "1";
    if (esOpcion) {
      const nombre = n.textContent.trim();
      if (!mapa.get(clave(nombre))) continue;
      n.dataset.hcNombre = nombre;
    }
    if (!entradaDe(n)) continue;
    const ico = document.createElement("span");
    ico.className = "hc-ico";
    ico.setAttribute("aria-hidden", "true");
    ico.innerHTML = ICONO;
    // En las estructuras, el matraz va como distintivo sobre el dibujo (no rompe el nombre).
    const caja = n.querySelector(".mol-caja");
    if (caja?.querySelector("img")) {
      ico.classList.add("hc-ico-caja");
      caja.append(ico);
    } else {
      (n.querySelector(".mol-nombre > span:first-child, .chip-sigla, .cat-nombre") ?? n).append(ico);
    }
  }
}

// Nota discreta en el catalogo de compuestos (#compuestos).
function insertaNota() {
  const barra = document.querySelector(".vista.catalogo .cat-barra");
  if (!barra || document.querySelector(".hc-nota")) return;
  const nota = document.createElement("p");
  nota.className = "hc-nota";
  nota.textContent = "Pasa el cursor sobre un metabolito con ⚗ para ver su estructura";
  barra.after(nota);
}

function asegura() {
  if (card) return card;
  card = document.createElement("div");
  card.id = CARD_ID;
  card.className = "hc-card";
  card.setAttribute("role", "tooltip");
  card.hidden = true;
  const foto = document.createElement("div");
  foto.className = "hc-foto";
  const img = document.createElement("img");
  img.className = "hc-img";
  img.width = 150;
  img.height = 150;
  img.alt = "";
  img.decoding = "async";
  foto.append(img);
  const txt = document.createElement("div");
  txt.className = "hc-txt";
  const nombre = document.createElement("p");
  nombre.className = "hc-nombre";
  const sigla = document.createElement("p");
  sigla.className = "hc-sigla";
  const en = document.createElement("p");
  en.className = "hc-en";
  const uso = document.createElement("p");
  uso.className = "hc-uso";
  uso.textContent = "Ver dónde se usa";
  txt.append(nombre, sigla, en, uso);
  card.append(foto, txt);
  return card;
}

function rellena(entrada) {
  const c = asegura();
  const img = c.querySelector(".hc-img");
  if (img.dataset.cid !== String(entrada.cid)) {
    img.dataset.cid = String(entrada.cid);
    img.alt = `Estructura química de ${entrada.en || entrada.nombre}`;
    img.src = entrada.src;
  }
  c.querySelector(".hc-nombre").textContent = entrada.nombre;
  const extra = entrada.acronimo && entrada.acronimo.toLowerCase() !== entrada.nombre.toLowerCase() ? entrada.acronimo : "";
  const acr = [entrada.sigla, extra].filter(Boolean).join(" · ");
  const s = c.querySelector(".hc-sigla");
  s.textContent = acr;
  s.hidden = !acr;
  const en = c.querySelector(".hc-en");
  en.textContent = entrada.en ? `Inglés: ${entrada.en}` : "";
  en.hidden = !entrada.en;
  return c;
}

// Dentro de la tarjeta: abajo del disparador si cabe, si no arriba; sin salir del visor.
function posiciona(trig) {
  if (!card || card.hidden) return;
  const r = trig.getBoundingClientRect();
  const cw = card.offsetWidth;
  const ch = card.offsetHeight;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  const margen = 8;
  let top = r.top - ch - 10;
  let lado = "arriba";
  if (top < margen) {
    top = r.bottom + 10;
    lado = "abajo";
    if (top + ch > vh - margen) top = Math.max(margen, vh - ch - margen);
  }
  const left = Math.min(Math.max(margen, r.left + r.width / 2 - cw / 2), Math.max(margen, vw - cw - margen));
  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
  card.dataset.lado = lado;
}

function mostrar(trig, por) {
  const entrada = entradaDe(trig);
  if (!entrada || oculto(trig)) return;
  if (current && current !== trig) ocultar();
  current = trig;
  motivo = por;
  precargaImagen(entrada);
  const c = rellena(entrada);
  // Dentro del panel abierto (<dialog> modal) para quedar por encima de el.
  const host = document.querySelector("dialog[open]") || document.body;
  if (c.parentNode !== host) host.append(c);
  c.hidden = false;
  trig.setAttribute("aria-describedby", CARD_ID);
  posiciona(trig);
}

function ocultar() {
  clearTimeout(timer);
  pendiente = null;
  if (current) current.removeAttribute("aria-describedby");
  current = null;
  motivo = null;
  if (card) card.hidden = true;
}

function visible() {
  return !!card && !card.hidden;
}

function alPasarPuntero(ev) {
  if (ev.pointerType === "touch") return;
  const trig = disparador(ev.target);
  if (!trig || trig === current || !entradaDe(trig)) return;
  if (ev.relatedTarget instanceof Node && trig.contains(ev.relatedTarget)) return;
  if (current && current !== trig) ocultar();
  precargaImagen(entradaDe(trig));
  clearTimeout(timer);
  pendiente = trig;
  timer = setTimeout(() => {
    pendiente = null;
    mostrar(trig, "raton");
  }, DEMORA_MS);
}

function alSalirPuntero(ev) {
  if (ev.pointerType === "touch") return;
  const trig = disparador(ev.target);
  if (!trig) return;
  if (ev.relatedTarget instanceof Node && trig.contains(ev.relatedTarget)) return;
  if (pendiente === trig) {
    clearTimeout(timer);
    pendiente = null;
  }
  if (current === trig && motivo === "raton") ocultar();
}

function alEnfocar(ev) {
  const trig = disparador(ev.target);
  if (!trig || !entradaDe(trig)) return;
  if (!ev.target.matches(":focus-visible")) return;
  mostrar(trig, "foco");
}

function alDesenfocar(ev) {
  if (current && ev.target === current && motivo === "foco") ocultar();
}

// Tactil: el matraz abre o cierra la tarjeta; el resto del toque sigue igual.
function alClicar(ev) {
  const ico = ev.target instanceof Element ? ev.target.closest(".hc-ico") : null;
  const trig = disparador(ev.target);
  if (!ico) {
    // Un clic en el nombre abre el panel: la tarjeta de paso se cierra.
    if (trig && current === trig) ocultar();
    return;
  }
  if (ultimoPuntero !== "touch") return; // con raton, el clic sigue su camino normal
  ev.preventDefault();
  ev.stopPropagation();
  if (current === trig && motivo === "toque") ocultar();
  else if (trig) mostrar(trig, "toque");
}

function instala() {
  if (instalado) return;
  instalado = true;
  document.addEventListener("pointerdown", (ev) => {
    ultimoPuntero = ev.pointerType || "mouse";
    if (!visible() || motivo !== "toque") return;
    const dentro = ev.target instanceof Element && (ev.target.closest(`#${CARD_ID}`) || ev.target.closest(".hc-ico"));
    if (!dentro) ocultar();
  }, true);
  document.addEventListener("pointerover", alPasarPuntero);
  document.addEventListener("pointerout", alSalirPuntero);
  document.addEventListener("focusin", alEnfocar);
  document.addEventListener("focusout", alDesenfocar);
  window.addEventListener("click", alClicar, true);
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape" || !visible()) return;
    ev.preventDefault(); // no cierra ademas el panel que lo contiene
    ocultar();
  });
  const reposiciona = () => { if (visible() && current) posiciona(current); };
  window.addEventListener("scroll", reposiciona, { passive: true, capture: true });
  window.addEventListener("resize", reposiciona);
  const observa = new MutationObserver((cambios) => {
    for (const c of cambios) {
      for (const n of c.addedNodes) {
        if (n instanceof Element) { decora(n); insertaNota(); }
      }
    }
  });
  observa.observe(document.body, { childList: true, subtree: true });
}

// Punto de entrada unico: carga los datos una vez y activa la delegacion.
// Las vistas lo llaman al pintar; es idempotente.
export function attachHoverCards() {
  if (!listo) {
    listo = cargaDatos().then((m) => {
      mapa = m;
      decora(document.body);
      insertaNota();
      return m;
    });
  }
  instala();
  return esperaMapa();
}

// Para pruebas y depuracion: nombre o sigla -> true si es esencial.
export function esEsencial(nombre) {
  return !!mapa?.has(clave(nombre));
}
