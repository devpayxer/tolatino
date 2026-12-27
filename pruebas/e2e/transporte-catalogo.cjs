// 23 dic (Transporte TR-2) · El catálogo de Transporte en pantalla: Super Admin apagada; encendida (solo aquí), categoría, panel y alta (pruebas/lib/catalogo-pantallas.cjs).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/transporte-catalogo.cjs (con el servidor de pruebas/servir/servir.sh)
const { pantallas } = require('../lib/catalogo-pantallas.cjs');
pantallas({
  escribe: (m) => console.log('  ✓', m),
  CAT: 'NEG-TRANS', lista: 'transporte', slug: 'transporte', corto: 'Transporte', detalle: [['permiso', 'NEG-TRANS-05'], ['abogado', 'NEG-TRANS-10']], ingles: 'New York', anclaEn: 'NEEDS A PERMIT',
  familia: 'Rutas con salidas', dueno: '5705550333', negocio: 'envios-quisqueya-cargo', sugerido: 'Caja vacía para empacar', alta: ['Envíos a Latinoamérica'], enAlta: 'Caja vacía para empacar', respuestas: ['Envíos y cajas'],
}).catch((e) => { console.error(e); process.exit(1); });
