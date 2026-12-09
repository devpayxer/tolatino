// 9 dic (encargo «modo por cuenta») · Con la clave de PRUEBA de Stripe en el llavero del sandbox, modoPago() dice «stripe»: antes, tarjetaDe() apagaba la
// tarjeta de todo negocio con cuenta acct_sim_ (los de ejemplo) y la pasarela mandaba sus cobros a Stripe. Ahora el modo es el del id de cada operación:
//   1. Sandbox CON clave: un negocio acct_sim_ sigue cobrando con tarjeta (tarjetaDe on/cuenta/modo «simulador»; modoDeNegocio = «simulador»), y retener →
//      cobrar → devolver con su tarjeta pm_sim_ quedan en las tablas del simulador (sim_intents / sim_refunds) sin una sola llamada a Stripe.
//   2. Sandbox CON clave: lo real (acct_/pi_/pm_ sin _sim_) va a Stripe (aquí, una pasarela de Stripe de mentira que cuenta las llamadas) y no toca el
//      simulador; una tarjeta simulada hacia una cuenta real se rechaza («modo») sin ir a Stripe. Un negocio nuevo con clave abre una cuenta REAL (cuentaCrear).
//   3. Producción (con clave): el simulador no existe: un cobro a acct_sim_ / un pi_sim_ se rechaza sin tocar sus tablas ni Stripe, y tarjetaDe la apaga.
//   Sin red: ni el módulo de Stripe ni fetch salen (los dos cuentan y fallan); la clave es de mentira (solo un texto) y no hay STRIPE_API_BASE.
// Guardián: modoPorCuenta (guardianes/run.mjs), con su al revés pruebas/alreves/alrevesModoPorCuenta.cjs.
// Precondiciones propias (corre dos veces seguidas): su negocio y su cuenta simulada (con su corrida), sus intentos del simulador (llaves con su corrida).
// Uso: DATABASE_URL=… node pruebas/e2e/din9mc.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
delete process.env.STRIPE_API_BASE;

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const hex = () => crypto.randomBytes(6).toString('hex');

// Sin red: cualquier fetch cuenta y falla.
const redes = [];
globalThis.fetch = async (u) => { redes.push(String(u)); throw new Error('sin red en esta prueba'); };

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
class ErrorStripe extends Error { constructor(tipo, codigo) { super(codigo ?? tipo); this.tipo = tipo; this.codigo = codigo; } }
const stripes = [];
// La «Stripe» de mentira: cuenta cada llamada y contesta como Stripe lo justo para que el flujo siga.
const stripeFalso = async (metodo, ruta, cuerpo) => {
  stripes.push([metodo, ruta, cuerpo]);
  if (ruta === '/v1/payment_intents') return { id: `pi_3Mc${hex()}`, status: 'requires_capture', client_secret: 'x', payment_method: { card: { brand: 'visa', last4: '4242', fingerprint: 'f' } } };
  if (ruta === '/v1/accounts') return { id: `acct_1Mc${hex()}` };
  throw new ErrorStripe('red');
};
const llaves = { llaveYa: () => 'clave-de-prueba-de-mentira', llave: async () => 'clave-de-prueba-de-mentira' };
const pasarelaEn = (entorno) => cargar('apps/web/lib/pagos/pasarela.ts', { '../db': D, '../entorno': { ENTORNO: entorno }, '../llaves-proveedores': llaves,
  './stripe': { ErrorStripe, stripe: stripeFalso, stripeArchivo: async () => { stripes.push(['archivo']); throw new ErrorStripe('red'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } });
const avisos = { avisar: async () => undefined, avisarMuchos: async () => undefined, avisarNegocio: async () => undefined };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos });
const cobrosCon = (PS) => cargar('apps/web/lib/cobros.ts', { './db': D, './pagos/pasarela': PS, './vista-equipo': { soloLectura: () => false }, './avisos': avisos,
  './dinero-alertas': alertas, './consulta-pasarela': {}, './devolucion-consulta': {} });

const SB = pasarelaEn('pruebas'), PR = pasarelaEn('produccion');
const P = SB.pasarela, Q = PR.pasarela;
const C = cobrosCon(SB), CP = cobrosCon(PR);
const RUN = hex().slice(0, 8);
const ACCT = `acct_sim_mc_${RUN}`, PM = 'pm_sim_visa_4242';
const fila = async (pi) => q1(`select status, captured_cents::int as cap, refunded_cents::int as dev, destination from sim_intents where id = $1`, [pi]);

(async () => {
  try {
    const b = (await q1(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', 'NEG-FOOD', $2) returning id`, [`mc-${RUN}`, `Prueba modo por cuenta ${RUN}`])).id;
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated)
      values ($1, $2, 'enabled', true, true, '[]'::jsonb, '4321', true)`, [b, ACCT]);

    console.log('1 · Sandbox con la clave de prueba: el negocio acct_sim_ cobra por el simulador');
    ok(P.modo() === 'stripe', `con la clave, lo nuevo es de Stripe (modoPago = ${P.modo()})`);
    ok(P.modoDe(ACCT) === 'simulador' && P.modoDe(PM) === 'simulador' && P.modoDe('pi_sim_x') === 'simulador', 'lo simulado (acct_sim_, pm_sim_, pi_sim_) va al simulador aunque haya clave');
    ok(P.lados() === 'ambos', `fuera de producción y con clave, los dos lados (${P.lados()})`);
    const T = await C.tarjetaDe(b);
    ok(T.cuenta === ACCT && T.modo === 'simulador', `tarjetaDe no apaga la cuenta simulada (cuenta ${T.cuenta}, modo ${T.modo})`);
    ok(await C.modoDeNegocio(b) === 'simulador', 'la pantalla de pago del negocio muestra el formulario del simulador');
    const antes = stripes.length;
    const idem = `mc-${RUN}`;
    const r = await P.retener({ centavos: 2500, comision: 250, destino: ACCT, pm: PM, idem, meta: { prueba: 'din9mc' } });
    ok(r.ok && r.pi === `pi_sim_${idem}`, `retener: retenido en el simulador (${r.ok ? r.pi : r.codigo})`);
    const f1 = await fila(`pi_sim_${idem}`);
    ok(f1 && f1.destination === ACCT && f1.status === 'requires_capture', `la retención está en sim_intents hacia su cuenta (${f1 && f1.status})`);
    const c = await P.cobrar(`pi_sim_${idem}`, 2500, 250);
    ok(c.ok, `cobrar: capturado en el simulador (${c.ok ? 'ok' : c.codigo})`);
    ok((await fila(`pi_sim_${idem}`)).cap === 2500, 'sim_intents con $25 capturados');
    const d = await P.devolver(`pi_sim_${idem}`, 1000, `mc-dev-${RUN}`);
    ok(d.ok && (await fila(`pi_sim_${idem}`)).dev === 1000, `devolver: $10 devueltos en el simulador (${d.id})`);
    const cl = await P.cliente('00000000-0000-0000-0000-000000000000', PM);
    ok(cl === null, 'el cliente de Stripe no se pide para una tarjeta simulada');
    ok(stripes.length === antes, `ninguna llamada a Stripe en todo el cobro simulado (${stripes.length - antes})`);

    console.log('2 · Sandbox con la clave: lo real va a Stripe y nunca se mezcla');
    const s0 = stripes.length, n0 = Number((await q1(`select count(*)::int as n from sim_intents`)).n);
    const real = await P.retener({ centavos: 2500, comision: 250, destino: 'acct_1McReal', pm: 'pm_1McReal', idem: `mc-real-${RUN}`, meta: { prueba: 'din9mc' } });
    ok(real.ok && stripes.length > s0 && stripes.slice(s0).some((x) => x[1] === '/v1/payment_intents'), `una cuenta real con tarjeta real va a Stripe (${stripes.length - s0} llamada(s))`);
    ok(Number((await q1(`select count(*)::int as n from sim_intents`)).n) === n0, 'y no tocó el simulador');
    const s1 = stripes.length;
    const mezcla = await P.retener({ centavos: 2500, comision: 250, destino: 'acct_1McReal', pm: PM, idem: `mc-mez-${RUN}`, meta: { prueba: 'din9mc' } });
    ok(!mezcla.ok && mezcla.codigo === 'modo' && stripes.length === s1, `una tarjeta simulada hacia una cuenta real: rechazada sin ir a Stripe (${mezcla.codigo})`);
    const s2 = stripes.length;
    const nueva = await P.cuentaCrear(`mc-nuevo-${RUN}`, 'Prueba modo por cuenta');
    ok(/^acct_1Mc/.test(nueva) && stripes.slice(s2).some((x) => x[1] === '/v1/accounts' && x[2].type === 'express'), `un negocio nuevo con clave abre su cuenta Express de PRUEBA en Stripe, no una simulada (${nueva})`);

    console.log('3 · Producción: el simulador no existe');
    ok(Q.modoDe(ACCT) === 'apagado' && Q.modoDe(PM) === 'apagado' && Q.cuentaUsable(ACCT) === null, 'en producción lo simulado está apagado');
    const s3 = stripes.length;
    const pr = await Q.retener({ centavos: 2500, comision: 250, destino: ACCT, pm: PM, idem: `mc-prod-${RUN}`, meta: { prueba: 'din9mc' } });
    ok(!pr.ok && !(await fila(`pi_sim_mc-prod-${RUN}`)) && stripes.length === s3, `un cobro a acct_sim_: rechazado, sin fila en el simulador y sin Stripe (${pr.codigo})`);
    const pc = await Q.cobrar(`pi_sim_${idem}`, 2500, 250);
    ok(!pc.ok && (await fila(`pi_sim_${idem}`)).cap === 2500 && stripes.length === s3, `un pi_sim_ no se cobra en producción (${pc.codigo})`);
    const TP = await CP.tarjetaDe(b);
    ok(!TP.on && TP.cuenta === null && TP.modo === 'apagado', 'tarjetaDe apaga la cuenta simulada en producción');

    ok(redes.length === 0, `ninguna llamada de red (${redes.length})`);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} din9mc: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
