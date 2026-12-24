// 22 dic (Citas · salidas, S4) · Las piezas de la Ayuda a media cita para una prueba que carga ayuda-cita, estimados o acciones-colas con dobles (pruebas/lib/ts-servidor.cjs › cargar):
// se cargan las REALES con la base y los cobros de esa prueba. Un doble podría devolver dinero con la cita abierta, que es justo lo que no pasa en el servidor.
const { cargar } = require('./ts-servidor.cjs');
const config = { cfgSql: (k) => `cfg_int('${k}')`, valor: async () => 30 };
const etapa = () => cargar('apps/web/lib/ayuda-etapa.ts', { './config': config });
const cancelar = () => cargar('apps/web/lib/devolucion-cancelar.ts', {});
const acuerdo = (db, cobros) => cargar('apps/web/lib/ayuda-acuerdo.ts', { './db': db, './cobros': cobros, './colas': cargar('apps/web/lib/colas.ts', {}) });
const noAtendida = (db, cobros) => cargar('apps/web/lib/citas-no-atendida.ts', { './ayuda-etapa': etapa(), './cobros': cobros, './config': config, './db': db, './devolucion-cancelar': cancelar() });
// 23 dic · lib/boletos-devolucion-equipo REAL: quién paga una devolución de boletos y si una devolución es de boletos (con otra compra no hace nada).
// 24 dic · lib/boletos-deuda REAL: lo que falta por devolver de una fecha cancelada (la hoja del equipo lo dice).
const deudaBoletos = (D, cobros) => cargar('apps/web/lib/boletos-deuda.ts', { './db': D, './cobros': cobros, './boletos-ventana': cargar('apps/web/lib/boletos-ventana.ts', {}) });
const equipoBoletos = (D, cobros) => cargar('apps/web/lib/boletos-devolucion-equipo.ts', { './db': D, './cobros': cobros, './boletos-ventana': cargar('apps/web/lib/boletos-ventana.ts', {}), './boletos-deuda': deudaBoletos(D, cobros) });
module.exports = { equipoBoletos, etapa, cancelar, acuerdo, noAtendida };
