// Configuracion estatica: rutas de datos, temas y tipos de relacion.

export const DATA_BASE = "data/";

export const TEMA_NUMBERS = [13, 14, 15, 16, 17, 18, 19, 20];

// Titulo corto (fallback si el JSON no trae "titulo") y PDF fuente.
export const TEMAS = {
  13: {
    corto: "Cadena respiratoria",
  },
  14: {
    corto: "Glucólisis y Krebs",
  },
  15: {
    corto: "Glúcidos: biosíntesis",
  },
  16: {
    corto: "Glucosa y diabetes",
  },
  17: {
    corto: "Lípidos",
  },
  18: {
    corto: "Aminoácidos",
  },
  19: {
    corto: "Nucleótidos",
  },
  20: {
    corto: "Colesterol y esteroides",
  },
};

// Tipos de relacion. El orden define el orden en la leyenda.
// "conexion" es el tipo implicito de las conexiones dentro de cada ruta.
export const TIPOS = {
  sustrato: { label: "Sustrato" },
  producto: { label: "Producto" },
  regulacion: { label: "Regulación" },
  hormonal: { label: "Hormonal" },
  transporte: { label: "Transporte" },
  enfermedad: { label: "Enfermedad" },
  conexion: { label: "Conexión" },
};

export const TIPO_KEYS = Object.keys(TIPOS);
