// 24 dic · La segunda mitad de alrevesRls (rlsTablasDelicadas): los mismos casos, repartidos en dos para no pasar del tope de tiempo del corredor.
globalThis.ALREVES_RLS_PARTE = 2;
const { parte, bien, total, cuenta } = require('./alrevesRls.cjs'); // siembra los suyos; con uno sin cazar ya salió con 1
const suyos = Math.floor(cuenta / 2), todos = parte === 2 && suyos > 0 && total === suyos; // uno sí y otro no: ninguno se queda sin correr
console.log(`  ${todos ? '✓' : '✗'} la segunda mitad corrió entera: ${total} de sus ${suyos} casos`);
if (bien !== total || !todos) process.exit(1);
