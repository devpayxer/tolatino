// 25 dic (dinero) · La puerta de verdad de «la tarjeta ya no se deja cobrar» (lib/pedido-sin-cobro.ts) para las pruebas que arman sus módulos a mano: con la base, la pasarela y el acceso de esa prueba.
// Uso: './pedido-sin-cobro': require('../lib/sin-cobro-real.cjs')(D, pasarela[, acceso])
const { cargar } = require('./ts-servidor.cjs');
module.exports = (D, pasarela, acceso) => {
  const ACC = acceso ?? { qAcceso: (_a, t, v) => D.db().query(t, v), ponerAcceso: async () => undefined };
  const DEP = cargar('apps/web/lib/deposito-comun.ts'), DICHO = cargar('apps/web/lib/cobro-dicho.ts', { './acceso-db': ACC, './db': D, './deposito-comun': DEP, './pagos/pasarela': { pasarela } });
  return cargar('apps/web/lib/pedido-sin-cobro.ts', { './acceso-db': ACC, './cobro-dicho': DICHO, './config': { cfgSql: () => '10' }, './db': D, './deposito-comun': DEP, './llave-sql': cargar('apps/web/lib/llave-sql.ts') });
};
