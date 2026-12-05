// Repaso: 5 preguntas de opcion multiple generadas desde los pasos de las rutas.
// Tipos: "que enzima convierte S en P" y "que produce S con la enzima E".

import { el, normKey, cleanField } from "./util.js";

const N_PREGUNTAS = 5;
const N_OPCIONES = 4;

function pool(model) {
  const pasos = [];
  for (const ruta of model.rutas) {
    for (const p of ruta.pasos) {
      const s = cleanField(p.sustrato);
      const e = cleanField(p.enzima);
      const pr = cleanField(p.producto);
      if (!s || !e || !pr) continue;
      if (s.length > 80 || e.length > 70 || pr.length > 90) continue;
      pasos.push({ s, e, pr, ruta: ruta.nombre });
    }
  }
  return pasos;
}

function barajar(lista) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Opciones: la correcta mas distractores distintos (por clave normalizada).
function opciones(correcta, campo, paso, todos) {
  const usadas = new Set([normKey(correcta)]);
  const distract = [];
  for (const otro of barajar(todos)) {
    if (otro === paso) continue;
    const v = otro[campo];
    const k = normKey(v);
    if (usadas.has(k)) continue;
    usadas.add(k);
    distract.push(v);
    if (distract.length === N_OPCIONES - 1) break;
  }
  if (distract.length < N_OPCIONES - 1) return null;
  return barajar([correcta, ...distract]);
}

export function generarPreguntas(model, total = N_PREGUNTAS) {
  const todos = pool(model);
  const preguntas = [];
  const usados = new Set();
  for (const paso of barajar(todos)) {
    if (preguntas.length === total) break;
    const tipo = Math.random() < 0.5 ? "enzima" : "producto";
    const clave = `${tipo}|${normKey(paso.s)}|${normKey(paso.pr)}`;
    if (usados.has(clave)) continue;
    if (tipo === "enzima") {
      const opts = opciones(paso.e, "e", paso, todos);
      if (!opts) continue;
      preguntas.push({
        texto: `¿Qué enzima convierte «${paso.s}» en «${paso.pr}»?`,
        opciones: opts,
        correcta: paso.e,
      });
    } else {
      const opts = opciones(paso.pr, "pr", paso, todos);
      if (!opts) continue;
      preguntas.push({
        texto: `Con la enzima «${paso.e}», ¿qué se forma a partir de «${paso.s}»?`,
        opciones: opts,
        correcta: paso.pr,
      });
    }
    usados.add(clave);
  }
  return preguntas;
}

export function renderRepaso(model) {
  const root = el("section", { class: "vista repaso" });
  root.dataset.titulo = "Repaso";

  root.append(el("h1", { text: "Repaso" }));
  root.append(el("p", { class: "lead", text: "Cinco preguntas sobre pasos de las rutas. Elige una respuesta para ver si es correcta." }));

  const zona = el("div", { class: "quiz", "aria-live": "polite" });
  root.append(zona);

  let preguntas = [];
  let idx = 0;
  let aciertos = 0;
  let fallos = [];
  let rondaFallos = false;

  const empezar = () => {
    preguntas = generarPreguntas(model);
    idx = 0;
    aciertos = 0;
    fallos = [];
    rondaFallos = false;
    if (!preguntas.length) {
      zona.replaceChildren(el("p", { class: "aviso", text: "No hay suficientes datos para generar preguntas." }));
      return;
    }
    pintar();
  };

  const repasarFallos = () => {
    preguntas = fallos.slice();
    idx = 0;
    aciertos = 0;
    fallos = [];
    rondaFallos = true;
    pintar();
  };

  const pintar = () => {
    if (idx >= preguntas.length) return pintarFinal();
    const q = preguntas[idx];
    const total = preguntas.length;
    const etiqueta = rondaFallos ? "Repaso de las falladas" : "Pregunta";
    const progreso = el("p", { class: "progreso", text: `${etiqueta} ${idx + 1} de ${total}` });
    const barra = el("progress", {
      class: "quiz-progreso",
      max: String(total),
      value: String(idx),
      "aria-label": `Progreso: ${idx} de ${total} preguntas respondidas`,
    });
    const pregunta = el("h2", { class: "pregunta", text: q.texto });
    const lista = el("div", { class: "opciones", role: "group", "aria-label": "Opciones de respuesta" });
    const feedback = el("p", { class: "feedback", role: "status", hidden: true });
    const siguiente = el("button", {
      type: "button",
      class: "btn-cta",
      hidden: true,
      text: idx + 1 < total ? "Siguiente" : "Ver resultado",
    });
    siguiente.addEventListener("click", () => {
      idx++;
      pintar();
    });

    for (const opcion of q.opciones) {
      const b = el("button", { type: "button", class: "opcion", text: opcion });
      b.addEventListener("click", () => {
        if (lista.dataset.contestada) return;
        lista.dataset.contestada = "1";
        const ok = opcion === q.correcta;
        if (ok) aciertos++;
        else fallos.push(q);
        for (const other of lista.querySelectorAll(".opcion")) {
          other.disabled = true;
          if (other.textContent === q.correcta) other.classList.add("correcta");
        }
        b.classList.add(ok ? "correcta" : "incorrecta");
        feedback.hidden = false;
        feedback.className = `feedback ${ok ? "ok" : "mal"}`;
        feedback.textContent = ok ? "Correcto." : `Incorrecto. La respuesta es «${q.correcta}».`;
        siguiente.hidden = false;
        siguiente.focus();
      });
      lista.append(b);
    }
    // Ancho: enunciado a la izquierda y opciones a la derecha (ver .quiz.doble).
    zona.classList.add("doble");
    zona.replaceChildren(
      el("div", { class: "quiz-pregunta" }, progreso, barra, pregunta, feedback, siguiente),
      lista
    );
  };

  const pintarFinal = () => {
    const total = preguntas.length;
    const acciones = [];
    if (fallos.length) {
      const repasar = el("button", { type: "button", class: "btn-cta", text: `Repasar las falladas (${fallos.length})` });
      repasar.addEventListener("click", repasarFallos);
      acciones.push(repasar);
    }
    const btn = el("button", { type: "button", class: "btn", text: "Otra ronda" });
    btn.addEventListener("click", empezar);
    acciones.push(btn);
    zona.classList.remove("doble");
    zona.replaceChildren(
      el("h2", { class: "pregunta", text: `Puntuación: ${aciertos} de ${total}` }),
      el("p", { class: "lead", text: fallos.length ? `Te faltaron ${fallos.length}. Repásalas solo a ellas.` : "Todas correctas." }),
      el("div", { class: "quiz-acciones" }, acciones),
      el("a", { class: "btn", href: "#", text: "Volver al mapa" })
    );
    if (fallos.length) zona.querySelector(".btn-cta")?.focus();
  };

  empezar();
  return root;
}
