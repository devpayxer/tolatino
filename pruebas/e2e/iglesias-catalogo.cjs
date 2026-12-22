// 22 dic (CA-7a, porción P) · El catálogo de Iglesias en pantalla: Super Admin apagada; encendida (solo aquí), categoría, panel y alta (pruebas/lib/catalogo-pantallas.cjs).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/iglesias-catalogo.cjs (con el servidor de pruebas/servir/servir.sh)
const { pantallas } = require('../lib/catalogo-pantallas.cjs');
pantallas({
  escribe: (m) => console.log('  ✓', m),
  CAT: 'NEG-FE', lista: 'iglesias', slug: 'iglesias', corto: 'Iglesias y Religión', detalle: [['abogado', 'NEG-FE-39'], ['funerarios', 'NEG-FE-29']], ingles: 'UNDER LEGAL REVIEW', anclaEn: 'UNDER LEGAL REVIEW',
  familia: 'Sacramentos y ceremonias', dueno: '5705550422', negocio: 'parroquia-santa-maria', sugerido: 'Bautizo', alta: ['Parroquia católica'], enAlta: 'Bautizo',
}).catch((e) => { console.error(e); process.exit(1); });
