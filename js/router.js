// Estado en el hash. Enlazable y compatible con el boton Atras del navegador:
//   #            -> inicio (mapa)
//   #tema=14     -> lista de rutas de un tema
//   #ruta=id     -> una ruta; #ruta=id&paso=3 la lleva al paso 3
//   #compuestos  -> catalogo de compuestos
//   #compuesto=k -> panel de un compuesto (sobre la vista anterior)
//   #repaso      -> mini-test

export function readHash(hash = window.location.hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  if (params.has("repaso")) return { vista: "repaso" };
  const compuesto = params.get("compuesto");
  if (compuesto) return { vista: "compuesto", compuesto };
  if (params.has("compuestos")) return { vista: "compuestos" };
  const ruta = params.get("ruta");
  if (ruta) {
    const paso = Number(params.get("paso"));
    return { vista: "ruta", ruta, paso: paso > 0 ? paso : null };
  }
  const tema = Number(params.get("tema"));
  if (tema) return { vista: "tema", tema };
  return { vista: "inicio" };
}
