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
  if (ruta === '/v1/account_links') return { url: 'https://connect.stripe.com/setup/prueba' };
  if (/^\/v1\/payment_intents\/[^/]+\/capture$/.test(ruta)) return { status: 'succeeded', amount_received: cuerpo?.amount_to_capture ?? 0 };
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

    console.log('4 · Boletos: la tarjeta y la cuenta del organizador, del mismo lado (las dos direcciones)');
    ok(!P.mismoLado(PM, 'acct_1McReal') && !P.mismoLado('pm_1McReal', ACCT), 'una tarjeta simulada para una cuenta real, y una real para una simulada: no se cobran (el cobro de la plataforma no se cruza con la transferencia)');
    ok(P.mismoLado(PM, ACCT) && P.mismoLado('pm_1McReal', 'acct_1McReal'), 'del mismo lado, sí');
    ok(!Q.mismoLado(PM, ACCT) && Q.mismoLado('pm_1McReal', 'acct_1McReal'), 'en producción, solo lo real');
    ok(!!P.mezcla.es && !!P.mezcla.en && P.mezcla.es !== P.mezcla.en, `con su mensaje ES/EN («${P.mezcla.es}» / «${P.mezcla.en}»)`);

    console.log('5 · «Esa tarjeta es tuya» con la clave: también para las simuladas');
    {
      const { hoyCiudad } = require('../lib/hoy-ciudad.cjs');
      const avisosM = { avisar: async () => true, avisarMuchos: async () => undefined, avisarNegocio: async () => undefined };
      const K5 = cargar('apps/web/lib/consulta-pasarela.ts', { './db': D, './cobros': C, './pagos/pasarela': SB, './dinero-alertas': alertas });
      const PL = {};
      const CF = cargar('apps/web/lib/cobro-fuera.ts', { './db': D, './avisos': avisosM, './cobros': C, './pagos/pasarela': SB, './dinero-alertas': alertas, './planes': PL, './rentas': {}, './patrocinio': {},
        './patrocinio-evento': {}, './consulta-pasarela': K5 });
      Object.assign(PL, cargar('apps/web/lib/planes.ts', { './dias-especiales': { cerradoElDia: () => false, diasEspeciales: async () => [] }, './fecha-local': { hoyEn: (z, d) => hoyCiudad(z, d) },
        './db': D, './cobros': C, './pagos/pasarela': SB, './cobro-fuera': CF, './avisos': avisosM, './dinero-alertas': alertas }));
      const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Modo') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1)])).id;
      const it = (await q1(`insert into items (business_id, name, price_cents, svc_kind, sell, status) values ($1, '{"es":"Plan mc","en":"Plan mc"}'::jsonb, 14900, 'plan', true, 'live') returning id::text`, [b])).id;
      const num = `PL-8${String(Date.now()).slice(-6)}${crypto.randomInt(100)}`;
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key) values ($1, 'plan', 'hzl', $2, $3, 'confirmed', '{"svc":{"es":"Plan mc","en":"Plan mc"}}'::jsonb, 14900, 14900, 'app', gen_random_uuid()) returning id::text`, [num, b, u])).id;
      const futuro = (await q1(`select ((now() at time zone 'America/New_York')::date + 20)::text as d`)).d;
      await q1(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method)
                values ($1::bigint, $2, $3, 'hzl', $4::bigint, 14900, 2, 2, 540, 5, $5::date, null, $5::date, $6) returning id`, [op, b, u, it, futuro, `${PM}_mc${RUN}`]);
      const r = await PL.planCliente(u, num, 'tarjeta', `${PM}_ajena${RUN}`);
      ok(!r.ok && /no es tuya/.test(r.msg?.es ?? ''), `cambiar a una tarjeta simulada que no es suya: «Esa tarjeta no es tuya.» (${r.ok ? 'pasó' : r.msg.es})`);
      ok((await q1(`select payment_method as pm from plan_subscriptions where operation_id = $1::bigint`, [op])).pm === `${PM}_mc${RUN}`, 'y el plan sigue con su tarjeta');
    }

    console.log('6 · Tramos: el pago al repartidor nunca sale de un saldo del otro lado (las dos direcciones)');
    {
      const M = require('../lib/repartidor-dinero.cjs');
      const { Client } = require(require('path').join(ENT.RAIZ, 'apps/web/node_modules/pg'));
      const CX = new Client({ connectionString: ENT.DBURL });
      await CX.connect();
      await CX.query('begin');
      try {
        let sp = 0, cola = Promise.resolve();
        const conSp = async (f) => { const n = `s${++sp}`; await CX.query(`savepoint ${n}`); try { const r = await f(); await CX.query(`release savepoint ${n}`); return r; } catch (e) { await CX.query(`rollback to savepoint ${n}`); throw e; } };
        const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
        const suelta = (...a) => enFila(() => conSp(() => CX.query(...a)));
        const B = { db: () => ({ query: suelta }), tx: (f) => enFila(() => conSp(() => f(CX))) };
        const v1 = async (q, p = []) => (await suelta(q, p)).rows[0];
        const sinClave = M.montar(B), conClave = M.montar(B, { llaves, stripe: { ErrorStripe, stripe: stripeFalso, stripeArchivo: async () => { throw new ErrorStripe('red'); } } });
        await M.encender(v1);
        const RD = conClave.RD;
        const cli = await M.cliente(v1, 'Cliente');
        const base = (Date.now() % 1_000_000_000) * 1000 + 700;
        // Un tramo entregado y cobrado con esa tarjeta, para ese repartidor.
        const llevar = async (i, drv, pm) => {
          const leg = base + i, q = await M.cotizacion(v1, 9000);
          await M.tramo((t) => suelta(t), v1, { id: leg, cliente: cli, estado: 'accepted', drv });
          const r = await RD.retenerTramo({ tramo: leg, clase: 'leg', quien: cli, pm, llave: `mc-${leg}`, cotizacion: q.id });
          if (!r.ok) return { ok: false, paso: 'retener', r };
          const c = await RD.cobrarTramo(r.cobro, drv);
          if (!c.ok) return { ok: false, paso: 'cobrar', c };
          await M.estadoTramo((t) => suelta(t), v1, leg, 'delivered', drv);
          await RD.asentarEntrega(leg);
          return { ok: true, cobro: r.cobro };
        };
        const pagoDe = (id) => v1(`select status as st, failure_code as fc, transfer_id as tr from driver_payouts where id = $1::bigint`, [id]);
        const transfDe = (id) => v1(`select count(*)::int as n from sim_transfers where transfer_group = $1`, [`drvpago-${id}`]);
        // (a) Cobro simulado y la cuenta del repartidor, real: la abrió con la clave puesta (una Express de prueba de Stripe; aquí, la de mentira). Stripe la
        // habilita por su aviso; aquí se marca habilitada a mano.
        const dA = (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), 'McA', 'Prueba', 'hzl', true) returning id::text`,
          [await require('../lib/telefono-libre.cjs').telNuevo((q, p) => v1(q, p))])).id;
        await v1(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', 'McA Prueba') returning user_id`, [dA]);
        const ca = await RD.abrirCuentaRepartidor(dA);
        const cta = await v1(`update driver_stripe_accounts set status = 'enabled', payouts_enabled = true, instant_enabled = true where user_id = $1::uuid returning stripe_account_id as a, simulated as s`, [dA]);
        ok(ca.ok && /^acct_1Mc/.test(cta?.a ?? '') && cta.s === false, `(a) un repartidor nuevo con la clave abre su cuenta real de prueba (${cta?.a})`);
        const la = await llevar(1, dA, PM); await llevar(11, dA, PM); await llevar(21, dA, PM);
        ok(la.ok && (await v1(`select simulated from leg_charges where id = $1::bigint`, [la.cobro])).simulated === true, `(a) el tramo se cobró en el simulador con su tarjeta simulada (${JSON.stringify(la.ok ? 'ok' : la)})`);
        const s0 = stripes.length;
        const pa = await RD.cobrarAhora(dA, Math.floor(((await RD.miSaldo(dA))?.disponible ?? 0) * 0.6), `mc-a-${RUN}`);
        const ea = pa.ok ? await pagoDe(pa.pago) : null;
        ok(pa.ok && ea.st === 'created' && ea.fc === 'modo' && !ea.tr && stripes.length === s0 && (await transfDe(pa.pago)).n === 0,
          `(a) cuenta real con cobros simulados: el pago no sale (sigue creado, «modo»), ni a Stripe ni al simulador (${JSON.stringify(ea ?? pa)})`);
        // (b) Cobro real (de Stripe, con la clave) y la cuenta del repartidor, simulada.
        const dB = await M.repartidor(v1, sinClave.RD, 'McB');
        const s1 = stripes.length;
        const lb = await llevar(2, dB, 'pm_1McRealCard'); await llevar(12, dB, 'pm_1McRealCard'); await llevar(22, dB, 'pm_1McRealCard');
        ok(lb.ok && (await v1(`select simulated from leg_charges where id = $1::bigint`, [lb.cobro])).simulated === false && stripes.length > s1, `(b) el tramo se cobró en Stripe con una tarjeta real (${JSON.stringify(lb.ok ? 'ok' : lb)})`);
        const s2 = stripes.length;
        const pb = await RD.cobrarAhora(dB, Math.floor(((await RD.miSaldo(dB))?.disponible ?? 0) * 0.6), `mc-b-${RUN}`);
        const eb = pb.ok ? await pagoDe(pb.pago) : null;
        ok(pb.ok && eb.st === 'created' && eb.fc === 'modo' && !eb.tr && stripes.length === s2 && (await transfDe(pb.pago)).n === 0,
          `(b) cuenta simulada con cobros reales: el pago no sale (sigue creado, «modo»), ni al simulador ni a Stripe (${JSON.stringify(eb ?? pb)})`);
        // (c) Control: del mismo lado (simulado y simulada), sale como siempre.
        const dC = await M.repartidor(v1, sinClave.RD, 'McC');
        const lc = await llevar(3, dC, PM); await llevar(13, dC, PM); await llevar(23, dC, PM);
        const pc = await RD.cobrarAhora(dC, Math.floor(((await RD.miSaldo(dC))?.disponible ?? 0) * 0.6), `mc-c-${RUN}`);
        const ec = pc.ok ? await pagoDe(pc.pago) : null;
        ok(lc.ok && pc.ok && ec.st !== 'created' && ec.tr && (await transfDe(pc.pago)).n === 1, `(c) del mismo lado, el pago sale por el simulador (${JSON.stringify(ec ?? pc)})`);
      } finally { await CX.query('rollback').catch(() => {}); await CX.end().catch(() => {}); }
    }

    ok(redes.length === 0, `ninguna llamada de red (${redes.length})`);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} din9mc: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
