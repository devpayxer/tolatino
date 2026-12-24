// conf3 (9 dic) · La pasarela de mentira de una prueba de dinero NUNCA va a medias. Los barridos (repararLiquidaciones, barrerCobrosFuera,
// barrerPatrocinios…) recorren TODA la base, como en el servidor: con el orden barajado del CI recogen lo que otra prueba dejó en camino (din9v2 deja
// una reversión de liquidación pendiente) y llaman métodos que la mentira de esta prueba no tenía («pasarela.revertirTransferencia is not a function»:
// la confirmación completa 48298634315 tumbó din9t5 dos veces). Lo que la mentira no modela lo contesta la pasarela REAL en modo simulador (la misma
// del sandbox, con sus tablas sim_* en la misma base), nunca un hueco. Lo que la prueba modela (fallas inyectadas, metadata guardada) sigue siendo suyo.
// Guardián pasarelaMentiraCompleta; al revés: pruebas/alreves/alrevesPasarelaMentira.cjs.
const { cargar } = require('./ts-servidor.cjs');

/* P: el objeto de mentira de la prueba. D: lib/db.ts ya cargado (la misma conexión). Devuelve un Proxy: lo de P manda; lo demás, el simulador real. */
function completarPasarela(P, D) {
  const real = cargar('apps/web/lib/pagos/pasarela.ts', {
    '../db': D, '../entorno': { ENTORNO: 'pruebas' }, '../encendido-pendiente': { metaSinCobro: () => false },
    './stripe': { ErrorStripe: class extends Error {}, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
    '../tiendas/revision': { pagoBloqueado: async () => null },
  }).pasarela;
  const sim = () => { if (real.modo() !== 'simulador') throw new Error('pasarela-mentira: la pasarela real no está en modo simulador (nunca contra Stripe)'); };
  sim();
  return new Proxy(P, {
    get(t, k, r) {
      if (k in t) return Reflect.get(t, k, r);
      const v = real[k];
      return typeof v === 'function' ? (...a) => { sim(); return v.apply(real, a); } : v;
    },
  });
}
/* 9 dic (modo por cuenta) · Las reglas del modo de la pasarela REAL (modoDe, cuentaUsable, haySimulador, lados) en el sandbox sin clave, para la mentira
   que solo declara modo() 'simulador' y no pasa por completarPasarela: el código decide el modo de cada cuenta, cobro o tarjeta con ellas. Son las del código
   (lib/pagos/pasarela.ts), nunca una copia; no tocan la base ni Stripe. */
function modosDelSandbox() {
  const no = () => { throw new Error('pasarela-mentira: las reglas del modo no tocan la base ni Stripe'); };
  const real = cargar('apps/web/lib/pagos/pasarela.ts', {
    '../db': { db: no, tx: no }, '../entorno': { ENTORNO: 'pruebas' }, '../encendido-pendiente': { metaSinCobro: () => false }, '../llaves-proveedores': { llaveYa: () => null, llave: async () => null },
    './stripe': { ErrorStripe: class extends Error {}, stripe: no, stripeArchivo: no }, '../tiendas/revision': { pagoBloqueado: async () => null },
  }).pasarela;
  return { modoDe: real.modoDe, haySimulador: real.haySimulador, cuentaUsable: real.cuentaUsable, lados: real.lados, mismoLado: real.mismoLado, mezcla: real.mezcla };
}
module.exports = { completarPasarela, modosDelSandbox };
