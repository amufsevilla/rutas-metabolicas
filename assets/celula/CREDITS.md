# Créditos y licencias de la pizarra "Célula"

Esta ficha documenta los ficheros de esta carpeta. El mapa de la célula se dibuja con SVG propio (js/celula/); la página no carga ningún fichero de esta carpeta. Los ficheros de Reactome (reactome/) y de Wikimedia Commons (commons/) se conservan como referencia y no se publican ni se muestran: ningún código los referencia. Los diagramas de Reactome que sí aparecen en la web se cargan en vivo desde reactome.org en la página de rutas (ver créditos en index.html).

La web la elabora AMUF (Asociación de Medicina, Universidad Fernando III).

## 1. Reactome Icon Library — CC BY 4.0
- Fuente: https://reactome.org/icon-lib (página de iconos y descarga, verificadas el 4 de diciembre de 2026)
- Licencia: Creative Commons Attribution 4.0 — https://creativecommons.org/licenses/by/4.0/
- Autor: equipo de Reactome (Reactome Pathway Database).

| Fichero (assets/celula/reactome/) | Icono | Uso | Cambios |
|---|---|---|---|
| R-ICO-013020.svg | Mitochondrion | Referencia de forma; la mitocondria del mapa se dibuja en SVG propio (js/celula/mapa-arte.js), no usa este fichero | Sin uso en la página. |
| R-ICO-013121.svg | Nucleus | Núcleo (imagen) | Sin cambios. |
| R-ICO-012786.svg | Golgi apparatus | Aparato de Golgi (imagen) | Sin cambios. |
| R-ICO-012673.svg | Endoplasmic reticulum | Retículo endoplasmático (imagen) | Sin cambios. |
| R-ICO-012966.svg | Lysosome | Lisosoma (imagen) | Sin cambios. |
| R-ICO-013173.svg | Peroxisome | Peroxisoma (imagen) | Sin cambios. |
| R-ICO-013552.svg | Mitochondrion 3D 01 | No se muestra (referencia) | Sin cambios. |
| R-ICO-013306.svg | Ribosome | No se muestra (referencia) | Sin cambios. |

## 2. Wikimedia Commons — dominio público
- Fichero original: "Mitochondrial electron transport chain—es.svg" (assets/celula/commons/EtcEs.svg)
- Fichero usado (adaptado): assets/celula/commons/EtcEs-es.svg
- Título: Mitochondrial electron transport chain — es (cadena de transporte de electrones, español)
- Autor: Boku wa Kage (Wikimedia Commons). Obra original de dominio público según la ficha del fichero.
- Ficha: https://commons.wikimedia.org/wiki/File:Mitochondrial_electron_transport_chain%E2%80%94es.svg
- Licencia: dominio público (campo "Public domain" de la ficha) — https://creativecommons.org/publicdomain/mark/1.0/
- Uso: referencia de la figura de la cadena de transporte de electrones. En la etapa 2 el nivel 2 del mapa dibuja los complejos en SVG propio (js/celula/mapa-arte.js); este fichero no se referencia desde la página.
- Cambios (adaptado): textos originales retirados del SVG (etiquetas de la obra, incluidos números romanos, Cyt c, NAD+, H+, O2, H2O y Matriz, Membrana externa, etc.); la figura conserva sus formas y flechas. Ciclo de Krebs se mantiene. Las etiquetas en español que lo acompañaban no se usan: el fichero no se muestra en la web.

### Alternativas descargadas y descartadas
- "Mitochondrial electron transport chain—Etc4.svg" (Fvasconcellos, dominio público): mismo esquema en inglés; descartada por el idioma.
- "Chemiosmotic coupling mitochondrion.svg" (Chiswick Chap, CC BY-SA 4.0): no usada (no es esquema de complejos).
- "Oxidative phosphorylation.svg" y "Submitochondrial particles.svg" (CC BY-SA 4.0): la descarga devolvió error, no se guardaron.
- "Cadena de Transporte de electrones.svg" (Dw001, CC BY-SA 4.0): no usada; su licencia exige compartir igual.

## 3. Dibujado a mano (sin fuente externa)
- Contorno celular (curvas de Bézier), patrón de bicapa fosfolipídica, citoplasma, pliegues de la membrana interna (crestas), líneas guía, cadenas de compuestos, translocasas ANT, MPC y CPT, citocromo c adicional.
- Autoría: proyecto Rutas metabólicas (AMUF).

## 4. No usado
- "Chemiosmotic coupling mitochondrion.svg" (Chiswick Chap, CC BY-SA 4.0): descargado para comparar; no usado (assets/celula/commons/ChemiosmoticCoupling.svg).
- Servier Medical Art (CC BY 4.0): paquete grande, no verificado en esta versión.
