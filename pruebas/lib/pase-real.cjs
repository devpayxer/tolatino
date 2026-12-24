// repartidor2-6 (24 dic) · lib/repartidor-pase.ts REAL para las pruebas que cargan repartidor.ts o repartidor-ofertas.ts con dobles: con la base de esa prueba y su ruta.
const { cargar } = require('./ts-servidor.cjs');
module.exports = (db, ruta = { empezar: async () => null }) => cargar('apps/web/lib/repartidor-pase.ts', { './db': db, './nota-linea': cargar('apps/web/lib/nota-linea.ts'),
  './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './repartidor-pase-comun': cargar('apps/web/lib/repartidor-pase-comun.ts'), './ruta': ruta });
