// 22 dic (CA-7a, porción P) · El catálogo de Fiestas en pantalla: Super Admin apagada; encendida (solo aquí), categoría, panel y alta (pruebas/lib/catalogo-pantallas.cjs).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/fiestas-catalogo.cjs (con el servidor de pruebas/servir/servir.sh)
const { pantallas } = require('../lib/catalogo-pantallas.cjs');
pantallas({
  escribe: (m) => console.log('  ✓', m),
  CAT: 'NEG-FIESTA', lista: 'fiestas', slug: 'fiestas', corto: 'Fiestas', detalle: [['permiso', 'NEG-FIESTA-19'], ['abogado', 'NEG-FIESTA-25']], ingles: 'Food license', anclaEn: 'NEEDS A PERMIT',
  familia: 'Brincolines y juegos', dueno: '5705550311', negocio: 'salon-imperial', sugerido: 'Salón para quinceañera', alta: ['Salón de fiestas'], enAlta: 'Salón para quinceañera', respuestas: ['Tengo salón'],
}).catch((e) => { console.error(e); process.exit(1); });
