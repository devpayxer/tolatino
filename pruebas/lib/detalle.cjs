// 28 nov · El detalle del panel (`/panel/<id>/hoy?det=…`) en una prueba. Entre 1024 y 1199 px (el iPad en horizontal) es una ventana encima de Hoy, y
// Hoy tiene sus propios botones debajo («Aceptar», «Confirmar», «Pasó la consulta»…, los mismos textos): `page.getByRole('button', …)` devuelve el de
// Hoy, tapado, y el toque no entra (dlv2f4 y pro4l2 fallaron así solo en el iPad). Lo que se toca del detalle se busca DENTRO de él:
//   const { detalle } = require('../lib/detalle.cjs');   await clic(detalle(d).getByRole('button', { name: 'Confirmar' }));
// En escritorio ancho es la columna de la derecha, con la misma marca. En el teléfono (menos de 1024) NO hay marca: el detalle ocupa la página y
// Hoy no está debajo; ahí `detalle()` no encuentra nada y se usa `detalleOPagina()`: el detalle si hay (iPad, escritorio) o la página entera si no
// (teléfono). Esa se usa en las páginas cuyo ancho cambia con `--dispositivo` (la precarga cambia cada contexto al dispositivo pedido).
// Guardián detalleDelPanelAcotado: una prueba que abre `hoy?det=` y toca un botón de esa página sin pasar por aquí (o por `Panel v2 · detalle`) no
// pasa; lo que de verdad toca Hoy lleva `GUARDIAN-OK: <motivo>` en su línea.
const SEL = '[data-screen-label="Panel v2 · detalle"]';
const detalle = (p) => p.locator(SEL);
const detalleOPagina = (p) => p.locator(`${SEL}, body:not(:has(${SEL}))`);
module.exports = { SEL, detalle, detalleOPagina };
