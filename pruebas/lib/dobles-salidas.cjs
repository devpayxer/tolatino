// 22 dic · lib/citas-salidas.ts REAL para las pruebas de Node que cargan citas.ts o citas-flujo.ts: mover la hora, qué vuelve al cancelar y sus fragmentos de SQL son los del servidor.
// Quien lee citas (citaVista) no toca la base por aquí; quien ejerce el flujo pasa sus dobles de db, acceso, cobros y el cierre.
const { cargar } = require('./ts-servidor.cjs');
module.exports = (x = {}) => cargar('apps/web/lib/citas-salidas.ts', { './cita-por-asignar': cargar('apps/web/lib/cita-por-asignar.ts'), './acceso-db': {}, './cita-cierre': {}, './cobros': {}, './db': {}, './estimados': {}, './ayuda-etapa': require('./ayuda-reales.cjs').etapa(), './ayuda-acuerdo': require('./ayuda-reales.cjs').acuerdo(x['./db'] ?? {}, x['./cobros'] ?? {}), './config': { cfgSql: (k) => `cfg_int('${k}')` },
  './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), ...x });
