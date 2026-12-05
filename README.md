# Rutas metabólicas

Mapa interactivo y fichas de las rutas metabólicas de los temas 13 a 20 de la asignatura de Metabolismo, con resumen de apuntes, estructuras químicas y un mini-test. Lo elabora AMUF (Asociación de Medicina, Universidad Fernando III).

Sitio público (GitHub Pages): `https://USUARIO.github.io/REPOSITORIO/`

## Uso local

Requiere Python 3 (o cualquier servidor estático).

    cd rutas-metabolicas
    python -m http.server 8000

Abrir http://localhost:8000 en el navegador. Los datos se cargan con `fetch()`, así que no funciona abriendo el HTML directamente desde el disco (`file://`).

## Estructura

- `index.html`: inicio, rutas, compuestos y repaso (router por hash).
- `celula.html`: pizarra "Célula" (mapa interactivo de la célula).
- `data/`: temas 13-20 y relaciones (JSON).
- `js/`: lógica de la app (`js/celula/` para el mapa).
- `css/`: estilos.
- `assets/`: imágenes, estructuras químicas, iconos y fichas de créditos.
- `tests/`: comprobaciones automáticas (no forman parte del sitio).

## Añadir compuestos a los "esenciales"

`data/esenciales.json` es la lista de compuestos "esenciales" (campo `compuestos`). `js/hovercard.js` muestra la estructura de cada uno al pasar el cursor sobre su nombre. Para añadir uno:

1. Comprobar que el nombre existe como clave en `assets/quimica.json` y que tiene un `cid` de PubChem.
2. Comprobar que existe la imagen `assets/mol/<cid>.png` (la tarjeta la carga desde esa ruta).
3. Añadir el nombre, entre comillas, al array `compuestos` de `data/esenciales.json` (JSON válido, con coma entre elementos).
4. Recargar la página local y comprobar la tarjeta al pasar el cursor.

## Créditos y licencias

Los créditos completos están en la sección "Créditos y licencias" de la web (`index.html`), en `assets/extra/CREDITS.md` (imágenes de estructuras) y en `assets/celula/CREDITS.md` (pizarra "Célula").

Contenido educativo: no es consejo médico ni material oficial de la asignatura.

## Notas para mantenedores

- No se publican `documentos/` (apuntes PDF, audio y vídeo privados) ni `tests/` (opcional). Ver `.gitignore`.
- El sitio no tiene paso de compilación; GitHub Pages puede servir la raíz del repositorio sin reglas de reescritura (`.nojekyll` incluido).
