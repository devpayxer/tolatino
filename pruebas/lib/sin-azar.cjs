// 27 dic · Las pruebas que buscan un monto (4321, 7391, 1234…) en TODO lo que manda una página chocaban de vez en cuando con cifras al azar: el número del
// pedido, la hora en milisegundos de Next, el teléfono de prueba y los nombres de los archivos de la app (pedido-cobros-lo-que-llega y recorte-de-reservas,
// inestables sin causa a la vista). Medido en 135 páginas: es lo único que cambia de una a otra. Aquí se quita ESO y nada más: un monto en cualquier otro sitio se sigue viendo.
const CIFRAS = /4321|7391|1234|3087/;
// Un número de operación que no trae por casualidad las cifras que se buscan: se vuelve a sacar hasta que no las tenga.
const numeroLibre = (saca) => { for (let i = 0; i < 200; i++) { const n = saca(); if (!CIFRAS.test(n)) return n; const t = Date.now(); while (Date.now() - t < 5); } throw new Error('sin-azar: no salió un número libre'); };
// La hora de Next ("t":1798334554381), los archivos de la app y el teléfono de prueba (555 y cuatro cifras).
const sinAzar = (html) => html.replace(/"t":\d{13}\b/g, '"t":0').replace(/static\/(?:chunks|css|media)\/[^"'\s<>]+/g, 'static/').replace(/\b555-?\d{4}\b|(?<=\+1\d{3})555\d{4}\b/g, '555');
module.exports = { numeroLibre, sinAzar };
if (require.main === module) {
  const a = require('assert');
  a(!/7391|4321/.test(sinAzar('"t":1798334557391 static/chunks/4321-73910.js +15705554321 (570) 555-7391')), 'quita lo que es azar');
  for (const x of ['"monto":4321', '$43.21', '"ultimos4":"7391"', '"devuelto":1234', '{"x":7391}', '"t":4321']) a(sinAzar(x) === x, 'deja ' + x);
  let i = 0; a(numeroLibre(() => ['9437391', '9000'][i++]) === '9000', 'vuelve a sacar'); console.log('sin-azar: bien');
}
