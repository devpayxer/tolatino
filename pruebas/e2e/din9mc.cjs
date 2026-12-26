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
  if (ruta === '/v1/refunds') return { id: `re_Mc${hex()}`, status: 'succeeded', amount: cuerpo?.amount ?? 0 };
  if (ruta === '/v1/account_links') return { url: 'https://connect.stripe.com/setup/prueba' };
  if (/^\/v1\/payment_intents\/[^/]+\/capture$/.test(ruta)) return { status: 'succeeded', amount_received: cuerpo?.amount_to_capture ?? 0 };
  throw new ErrorStripe('red');
};
const llaves = { llaveYa: () => 'clave-de-prueba-de-mentira', llave: async () => 'clave-de-prueba-de-mentira' };
const pasarelaEn = (entorno) => cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: entorno }, '../llaves-proveedores': llaves,
  './stripe': { ErrorStripe, stripe: stripeFalso, stripeArchivo: async () => { stripes.push(['archivo']); throw new ErrorStripe('red'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } });
const avisadosNeg = [];
const avisos = { avisar: async () => undefined, avisarMuchos: async () => undefined, avisarNegocio: async (biz, tpl, v) => { avisadosNeg.push([biz, tpl, v]); } };
const organizadorVerificado = (biz) => q1(`insert into event_organizers (business_id, city_id, verified_at) values ($1, 'hzl', now()) on conflict (business_id) do update set verified_at = now(), blocked_at = null returning business_id`, [biz]);
const evtComun = cargar('apps/web/lib/evt-comun.ts', {});
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos });
const cobrosCon = (PS) => cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': PS, './vista-equipo': { soloLectura: () => false }, './avisos': avisos,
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
      Object.assign(PL, cargar('apps/web/lib/planes.ts', { './plan-cobro-texto': cargar('apps/web/lib/plan-cobro-texto.ts', { './zona': cargar('apps/web/lib/zona.ts', {}) }), './cita-razones': cargar('apps/web/lib/cita-razones.ts', {}), './plan-meses': cargar('apps/web/lib/plan-meses.ts', { './planes': PL, './plan-parada': cargar('apps/web/lib/plan-parada.ts', {}) }), './plan-botones': { reponerCalladas: async () => [], botonesDelPlan: async () => null }, './monto-visto': cargar('apps/web/lib/monto-visto.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './dias-especiales': { cerradoElDia: () => false, diasEspeciales: async () => [] }, './fecha-local': { hoyEn: (z, d) => hoyCiudad(z, d) },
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
        const pagoDe = (id) => v1(`select status as st, failure_code as fc, transfer_id as tr, sent_at is null as ns from driver_payouts where id = $1::bigint`, [id]);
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
        ok(pa.ok && ea.st === 'created' && ea.ns && ea.fc === 'modo' && !ea.tr && stripes.length === s0 && (await transfDe(pa.pago)).n === 0,
          `(a) cuenta real con cobros simulados: el pago no sale (sigue creado y sin enviar, «modo»), ni a Stripe ni al simulador (${JSON.stringify(ea ?? pa)})`);
        // (b) Cobro real (de Stripe, con la clave) y la cuenta del repartidor, simulada.
        const dB = await M.repartidor(v1, sinClave.RD, 'McB');
        const s1 = stripes.length;
        const lb = await llevar(2, dB, 'pm_1McRealCard'); await llevar(12, dB, 'pm_1McRealCard'); await llevar(22, dB, 'pm_1McRealCard');
        ok(lb.ok && (await v1(`select simulated from leg_charges where id = $1::bigint`, [lb.cobro])).simulated === false && stripes.length > s1, `(b) el tramo se cobró en Stripe con una tarjeta real (${JSON.stringify(lb.ok ? 'ok' : lb)})`);
        const s2 = stripes.length;
        const pb = await RD.cobrarAhora(dB, Math.floor(((await RD.miSaldo(dB))?.disponible ?? 0) * 0.6), `mc-b-${RUN}`);
        const eb = pb.ok ? await pagoDe(pb.pago) : null;
        ok(pb.ok && eb.st === 'created' && eb.ns && eb.fc === 'modo' && !eb.tr && stripes.length === s2 && (await transfDe(pb.pago)).n === 0,
          `(b) cuenta simulada con cobros reales: el pago no sale (sigue creado y sin enviar, «modo»), ni al simulador ni a Stripe (${JSON.stringify(eb ?? pb)})`);
        // (c) Control: del mismo lado (simulado y simulada), sale como siempre.
        const dC = await M.repartidor(v1, sinClave.RD, 'McC');
        const lc = await llevar(3, dC, PM); await llevar(13, dC, PM); await llevar(23, dC, PM);
        const pc = await RD.cobrarAhora(dC, Math.floor(((await RD.miSaldo(dC))?.disponible ?? 0) * 0.6), `mc-c-${RUN}`);
        const ec = pc.ok ? await pagoDe(pc.pago) : null;
        ok(lc.ok && pc.ok && ec.st !== 'created' && ec.tr && (await transfDe(pc.pago)).n === 1, `(c) del mismo lado, el pago sale por el simulador (${JSON.stringify(ec ?? pc)})`);
        // (d) Solo cuenta lo que dejó dinero: un tramo cobrado del otro lado y devuelto entero al cliente no frena el pago.
        const ADM = (await v1(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id limit 1`)).id;
        const SA = { id: ADM, role: 'admin', cities: [], puede: () => true };
        const dD = await M.repartidor(v1, sinClave.RD, 'McD');
        const ld = await llevar(4, dD, 'pm_1McRealCard'); await llevar(14, dD, PM); await llevar(24, dD, PM); await llevar(34, dD, PM);
        const cd = ld.ok ? await v1(`select amount_cents as m from leg_charges where id = $1::bigint`, [ld.cobro]) : null;
        const dv = ld.ok ? await RD.devolverTramo(SA, ld.cobro, cd.m, 'Prueba: devuelto entero', `mc-dev-${RUN}`) : ld;
        const rf = ld.ok ? (await v1(`select status from leg_charges where id = $1::bigint`, [ld.cobro])).status : null;
        const pd = await RD.cobrarAhora(dD, Math.floor(((await RD.miSaldo(dD))?.disponible ?? 0) * 0.6), `mc-d-${RUN}`);
        const ed = pd.ok ? await pagoDe(pd.pago) : null;
        ok(dv.ok && rf === 'refunded' && pd.ok && ed.st !== 'created' && ed.tr && (await transfDe(pd.pago)).n === 1,
          `(d) un cobro del otro lado devuelto entero no frena el pago (${rf}; ${JSON.stringify(ed ?? pd)})`);
        // (e) Un pago frenado no cubre nada: los cobros del otro lado siguen sin cubrir y el siguiente (aunque lo nuevo sea del mismo lado) también se frena.
        const dE = await M.repartidor(v1, sinClave.RD, 'McE');
        const le = await llevar(5, dE, 'pm_1McRealCard'); await llevar(15, dE, 'pm_1McRealCard'); await llevar(25, dE, 'pm_1McRealCard');
        const p1 = await RD.cobrarAhora(dE, Math.floor(((await RD.miSaldo(dE))?.disponible ?? 0) * 0.6), `mc-e1-${RUN}`);
        const e1 = p1.ok ? await pagoDe(p1.pago) : null;
        await llevar(35, dE, PM); await llevar(45, dE, PM); await llevar(55, dE, PM);
        const p2 = await RD.cobrarAhora(dE, Math.floor(((await RD.miSaldo(dE))?.disponible ?? 0) * 0.6), `mc-e2-${RUN}`);
        const e2 = p2.ok ? await pagoDe(p2.pago) : null;
        ok(le.ok && e1?.st === 'created' && e1.fc === 'modo' && p2.ok && e2.st === 'created' && e2.fc === 'modo' && e2.ns && !e2.tr && (await transfDe(p2.pago)).n === 0,
          `(e) el primero (cobros reales) se frena y no cuenta como «anterior»: el siguiente también (${JSON.stringify([e1 ?? p1, e2 ?? p2])})`);
        // (f) Si aun así la pasarela dice «modo» (la cuenta cambió de lado después del freno): no sale, con su auditoría (sistema).
        const conModo = M.montar(B, { llaves, stripe: { ErrorStripe, stripe: stripeFalso, stripeArchivo: async () => { throw new ErrorStripe('red'); } }, pasarelaRD: (P) => ({ ...P, pasarela: { ...P.pasarela, transferir: async () => ({ ok: false, codigo: 'modo' }) } }) });
        const dF = await M.repartidor(v1, sinClave.RD, 'McF');
        await llevar(6, dF, PM); await llevar(16, dF, PM); await llevar(26, dF, PM);
        const pf = await conModo.RD.cobrarAhora(dF, Math.floor(((await conModo.RD.miSaldo(dF))?.disponible ?? 0) * 0.6), `mc-f-${RUN}`);
        const ef = pf.ok ? await pagoDe(pf.pago) : null;
        const af = pf.ok ? await v1(`select after->>'origen' as o, reason from audit_entries where action = 'repartidor.pago_frenado' and target_id = $1 order by id desc limit 1`, [String(pf.pago)]) : null;
        ok(pf.ok && ef.st === 'created' && ef.fc === 'modo' && !ef.tr && af?.o === 'la pasarela' && /otro/.test(af.reason ?? ''), `(f) la pasarela dice «modo»: no sale y queda auditado (${JSON.stringify([ef ?? pf, af])})`);
        // La cuenta de un repartidor no cambia (driver_stripe_accounts_antes): para probar el cambio de lado se cambia a mano, solo dentro de esta transacción.
        const lit = (x) => `'${String(x).replace(/'/g, "''")}'`;
        const cambiarCuenta = (u, acct) => suelta(`alter table driver_stripe_accounts disable trigger driver_stripe_accounts_antes; update driver_stripe_accounts set stripe_account_id = ${lit(acct)}, simulated = ${acct.startsWith('acct_sim_')} where user_id = ${lit(u)}::uuid; alter table driver_stripe_accounts enable trigger driver_stripe_accounts_antes`);
        // (g) «Cobrar ahora» por partes: 6 cobros simulados, sale el 40 % por el simulador, la cuenta pasa a real (aquí a mano, solo dentro de esta
        // transacción que se deshace) y el resto NO sale: lo simulado que queda sigue sin cubrir.
        const dG = await M.repartidor(v1, sinClave.RD, 'McG');
        const lg = await llevar(7, dG, PM); for (const i of [17, 27, 37, 47, 57]) await llevar(i, dG, PM);
        const g1 = await RD.cobrarAhora(dG, Math.floor(((await RD.miSaldo(dG))?.disponible ?? 0) * 0.4), `mc-g1-${RUN}`);
        const eg1 = g1.ok ? await pagoDe(g1.pago) : null;
        await cambiarCuenta(dG, `acct_1McG${hex()}`);
        const sg = stripes.length;
        const g2 = await RD.cobrarAhora(dG, Math.floor(((await RD.miSaldo(dG))?.disponible ?? 0) * 0.6), `mc-g2-${RUN}`);
        const eg2 = g2.ok ? await pagoDe(g2.pago) : null;
        ok(lg.ok && eg1?.st !== 'created' && eg1?.tr && g2.ok && eg2.st === 'created' && eg2.fc === 'modo' && eg2.ns && !eg2.tr && stripes.length === sg,
          `(g) por partes: el primero sale por el simulador; con la cuenta ya real, el resto (simulado) no sale (${JSON.stringify([eg1 ?? g1, eg2 ?? g2])})`);
        // (h) Uno que ya se mandó una vez (sent_at, sin respuesta) y queda del otro lado: no se manda otra vez y su auditoría dice por qué.
        await suelta(`update driver_payouts set sent_at = now(), gateway_ref = 'driver_payouts:' || id where id = $1::bigint and status = 'created'`, [g2.pago]);
        const sh = stripes.length;
        await RD.ejecutarPago(String(g2.pago));
        const eh = await pagoDe(g2.pago);
        const ah = await v1(`select after->>'enviado' as e, reason from audit_entries where action = 'repartidor.pago_frenado' and target_id = $1 order by id desc limit 1`, [String(g2.pago)]);
        ok(eh.st === 'created' && !eh.tr && stripes.length === sh && (await transfDe(g2.pago)).n === 0 && ah?.e === 'true' && /No se reintenta/.test(ah.reason ?? ''),
          `(h) ya mandado una vez: no se reintenta y queda auditado (${JSON.stringify([eh, ah])})`);
        // (j) La cuenta de cada lado, a mano: lo simulado sin cubrir es lo ganado simulado menos SOLO lo que sacaron los pagos simulados (el real en camino
        // de (h) no lo cubre), y del lado real el pago en camino ya lo cubrió de sobra.
        const cuentaJ = await v1(`select (select sum(l.amount_cents) from driver_ledger l join leg_charges c on c.id = l.charge_id where l.user_id = $1::uuid and l.kind = 'delivery_pay' and c.simulated)::bigint as gan,
                                         (select sum(amount_cents + fee_cents) from driver_payouts where user_id = $1::uuid and id = $2::bigint)::bigint as p1,
                                         (select sum(amount_cents + fee_cents) from driver_payouts where user_id = $1::uuid and id = $3::bigint)::bigint as p2,
                                         driver_sin_cubrir($1::uuid, true, 0) as sim, driver_sin_cubrir($1::uuid, false, 0) as real`, [dG, g1.pago, g2.pago]);
        ok(Number(cuentaJ.sim) === Number(cuentaJ.gan) - Number(cuentaJ.p1) && Number(cuentaJ.sim) > 0 && Number(cuentaJ.real) === -Number(cuentaJ.p2),
          `(j) cada lado se cubre solo con los pagos de su lado (${JSON.stringify(cuentaJ)})`);
        // (i) Un pago frenado no cubre lo de su lado: cuenta real con saldo simulado → frenado; llega un cobro real; la cuenta vuelve a simulada → el
        // siguiente no sale (el cobro real sigue sin cubrir: el frenado nunca salió).
        const dI = await M.repartidor(v1, sinClave.RD, 'McI'), cuentaI = (await v1(`select stripe_account_id as a from driver_stripe_accounts where user_id = $1::uuid`, [dI])).a;
        for (const i of [8, 18, 28, 38, 48, 58]) await llevar(i, dI, PM);
        await cambiarCuenta(dI, `acct_1McI${hex()}`);
        const i1 = await RD.cobrarAhora(dI, Math.floor(((await RD.miSaldo(dI))?.disponible ?? 0) * 0.6), `mc-i1-${RUN}`);
        const ei1 = i1.ok ? await pagoDe(i1.pago) : null;
        const li = await llevar(68, dI, 'pm_1McRealCard');
        await cambiarCuenta(dI, cuentaI);
        const i2 = await RD.cobrarAhora(dI, Math.floor(((await RD.miSaldo(dI))?.disponible ?? 0) * 0.3), `mc-i2-${RUN}`);
        const ei2 = i2.ok ? await pagoDe(i2.pago) : null;
        ok(ei1?.st === 'created' && ei1.fc === 'modo' && li.ok && i2.ok && ei2.st === 'created' && ei2.fc === 'modo' && !ei2.tr && (await transfDe(i2.pago)).n === 0,
          `(i) un pago frenado no cubre: con un cobro real sin cubrir, el siguiente a la cuenta simulada no sale (${JSON.stringify([ei1 ?? i1, ei2 ?? i2])})`);
      } finally { await CX.query('rollback').catch(() => {}); await CX.end().catch(() => {}); }
    }

    console.log('7 · Boletos de verdad (pagarBoletos): una tarjeta real con la clave hacia un organizador simulado, sin cobrar nada');
    {
      const valoresDe = async (...k) => Object.fromEntries(await Promise.all(k.map(async (x) => [x, Number((await q1(`select cfg_int($1) as v`, [x])).v)])));
      const BO = cargar('apps/web/lib/boletos.ts', { './boletos-ventana': cargar('apps/web/lib/boletos-ventana.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './evt-comun': evtComun, './dinero-alertas': alertas, './pagos/verificacion': { pideVerificar: () => null }, './espera': { hayFila: async () => false, ofrecer: async () => 0 }, './boletos-qr': {}, './codigos-evt': { validarCodigo: async () => null, normalizarCodigo: (x) => x }, './cobros': C,
        './config': { valores: valoresDe, valor: async (k) => (await valoresDe(k))[k] }, './cuenta': { dispositivo: async () => null }, './db': D, './entorno': { ENTORNO: 'pruebas' },
        './pagos/pasarela': SB });
      // Un organizador con el módulo Eventos encendido, Pro, verificado y con su cuenta simulada.
      const ob = (await q1(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-NOCHE', $2, 'active', '{eventos}') returning id`, [`mcb-${RUN}`, `Prueba mc boletos ${RUN}`])).id;
      await q1(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ($1, $2, 'enabled', true, true, '[]'::jsonb, '4321', true) returning business_id`, [ob, `acct_sim_${ob}`]);
      await organizadorVerificado(ob);
      await q1(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro' returning business_id`, [ob]);
      const tk = JSON.stringify([{ id: 'gen', n: { es: `General mc ${RUN}`, en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 5, off: false }]);
      const ev = (await q1(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, doors_before_min, min_age, tickets_cfg, tables_cfg, addons_cfg)
        values ('', 'hzl', $1, 'noche', $2::jsonb, (now() at time zone 'America/New_York')::date + 5, 1320, 1560, 'tickets', 'live', now(), now(), 60, 0, $3::jsonb, '[]'::jsonb, '[]'::jsonb) returning id::text`,
        [ob, JSON.stringify({ es: `Noche mc ${RUN}`, en: `Night mc ${RUN}` }), tk])).id;
      await q1(`select evt_sincronizar_fechas($1::bigint)`, [ev]);
      const F = (await q1(`select id::text from event_dates where event_id = $1::bigint`, [ev])).id, T = (await q1(`select id::text from ticket_types where event_id = $1::bigint and cfg_key = 'gen'`, [ev])).id;
      const yo = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Boletos') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1)])).id;
      const ap = await BO.apartar(yo, { fecha: F, boletos: [{ id: T, q: 1 }], mesa: null, extras: [], codigo: null });
      ok(ap.ok, `apartó un boleto en la fecha de su organizador simulado (${ap.ok ? ap.apartado : JSON.stringify(ap.msg)})`);
      if (ap.ok) {
        const s0 = stripes.length, n0 = Number((await q1(`select count(*)::int as n from sim_intents`)).n);
        const r = await BO.pagarBoletos(yo, ap.apartado, 'pm_1McRealCard', [], 'pruebas');
        ok(!r.ok && r.codigo === 'modo' && /No se cobró nada/.test(r.msg.es) && /Nothing was charged/.test(r.msg.en), `pagarBoletos: codigo «modo», ES/EN, sin cobrar (${JSON.stringify(r)})`);
        ok(stripes.length === s0 && Number((await q1(`select count(*)::int as n from sim_intents`)).n) === n0 && !(await q1(`select payment_intent from ticket_holds where id = $1::uuid`, [ap.apartado])).payment_intent,
          `ni Stripe ni el simulador: el apartado sigue sin autorización (${JSON.stringify(stripes.slice(s0).map((x) => x.slice(0, 2)))})`);
        // Sin clave (el sandbox de antes): la tarjeta real dice el rechazo de siempre, no el de la mezcla.
        const SN = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, '../llaves-proveedores': { llaveYa: () => null, llave: async () => null },
          './stripe': { ErrorStripe, stripe: stripeFalso, stripeArchivo: async () => { throw new ErrorStripe('red'); } }, '../tiendas/revision': { pagoBloqueado: async () => null } });
        const BN = cargar('apps/web/lib/boletos.ts', { './boletos-ventana': cargar('apps/web/lib/boletos-ventana.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './evt-comun': evtComun, './dinero-alertas': alertas, './pagos/verificacion': { pideVerificar: () => null }, './espera': { hayFila: async () => false, ofrecer: async () => 0 }, './boletos-qr': {}, './codigos-evt': { validarCodigo: async () => null, normalizarCodigo: (x) => x }, './cobros': cobrosCon(SN),
          './config': { valores: valoresDe, valor: async (k) => (await valoresDe(k))[k] }, './cuenta': { dispositivo: async () => null }, './db': D, './entorno': { ENTORNO: 'pruebas' }, './pagos/pasarela': SN });
        const rn = await BN.pagarBoletos(yo, ap.apartado, 'pm_1McRealCard', [], 'pruebas');
        ok(!rn.ok && rn.codigo !== 'modo' && /no es de prueba/i.test(rn.msg.es) && stripes.length === s0, `sin clave, la tarjeta real: «no es de prueba», como antes (${rn.msg?.es})`);
        await BO.soltarApartado(yo, ap.apartado);
      }
    }

    console.log('8 · El martes del organizador (la liquidación de verdad): nunca transfiere desde un saldo del otro lado');
    {
      // 9 dic (revisión) · Toda la sección en UNA transacción que se deshace al final (como la 6): no deja fechas retenidas «modo» en la base (tumbaban la
      // lista del admin de evt6e). La base, la pasarela, los cobros y las alertas de aquí van por esa conexión.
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
        const D = B, q1 = async (t, v = []) => (await suelta(t, v)).rows[0];
        const SB = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': B, '../entorno': { ENTORNO: 'pruebas' }, '../llaves-proveedores': llaves,
          './stripe': { ErrorStripe, stripe: stripeFalso, stripeArchivo: async () => { stripes.push(['archivo']); throw new ErrorStripe('red'); } },
          '../tiendas/revision': { pagoBloqueado: async () => null } });
        const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': B, './avisos': avisos });
        const C = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': B, './pagos/pasarela': SB, './vista-equipo': { soloLectura: () => false }, './avisos': avisos,
          './dinero-alertas': alertas, './consulta-pasarela': {}, './devolucion-consulta': {} });
        const organizadorVerificado = (biz) => q1(`insert into event_organizers (business_id, city_id, verified_at) values ($1, 'hzl', now()) on conflict (business_id) do update set verified_at = now(), blocked_at = null returning business_id`, [biz]);
        const LQ = cargar('apps/web/lib/evt-liquidacion.ts', { './config': { cfgSql: (k) => (k === 'evt_ajuste_dias' ? '7' : `cfg_int('${k}')`), valor: async () => 2 }, './db': D, './evt-comun': evtComun,
          './pagos/pasarela': SB, './cobros': C, './dinero-alertas': alertas, './avisos': avisos, './consulta-pasarela': {} });
        // Un organizador con su cuenta, y una fecha que terminó hace 12 días con un cobro de boletos capturado (pi).
        const organizador = async (acct) => {
          const id = (await q1(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', 'NEG-BELL', 'Prueba mc martes', 'active') returning id`, [`mcl-${hex().slice(0, 8)}`])).id;
          await q1(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated) values ($1, $2, 'enabled', true, true, '[]'::jsonb, '4321', $3) returning business_id`,
            [id, acct(id), acct(id).startsWith('acct_sim_')]);
          await organizadorVerificado(id);
          return id;
        };
        const fecha = async (biz, pi) => {
          const u = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Martes') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1)])).id;
          const e = (await q1(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at) values ($1, 'hzl', $2, 'noche', '{"es":"Prueba mc","en":"Test mc"}'::jsonb, current_date - 12, 1200, 1320, 'tickets', 'live', now()) returning id::text`, [`pmc-${hex()}`, biz])).id;
          const fid = (await q1(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date) values ($1::bigint, 'hzl', now() - interval '12 days', now() - interval '12 days' + interval '2 hours', now() - interval '12 days' - interval '1 hour', current_date - 12) returning id::text`, [e])).id;
          await cobroBoletos(biz, u, e, fid, pi);
          return { e, fid, u };
        };
        const cobroBoletos = async (biz, u, e, fid, pi) => {
          const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details) values ($1, 'tickets', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', 5000, 5000, jsonb_build_object('event_date_id', $4::bigint, 'event_id', $5::bigint)) returning id::text`,
            [`B-mc${hex().slice(0, 8)}`, biz, u, fid, e])).id;
          await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at, transfer_group) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 5000, 500, 'captured', now(), $5) returning id`,
            [op, u, biz, pi, `evt-${e}`]);
        };
        const liqDe = (fid) => q1(`select id::text, status as st, hold_kind as hk, transfer_id as tr, last_error as le from event_settlements where event_date_id = $1::bigint`, [fid]);
        const liquidarHasta = async (fid, st) => { await LQ.crearLiquidaciones(); for (let i = 0; i < 5; i++) { await LQ.liquidar(); if ((await liqDe(fid))?.st === st) return; } };
        const transfDe = async (e) => Number((await q1(`select count(*)::int as n from sim_transfers where transfer_group = $1`, [`evt-${e}`])).n);
        // (i) Cobro simulado y cuenta real; (ii) cobro real y cuenta simulada.
        for (const [que, acct, pi] of [['cobro simulado, cuenta real', (id) => `acct_1Mc${id.replace(/-/g, '')}`, `pi_sim_mc_${hex()}`], ['cobro real, cuenta simulada', (id) => `acct_sim_${id}`, `pi_3Mc${hex()}`]]) {
          const biz = await organizador(acct), X = await fecha(biz, pi), s0 = stripes.length, a0 = avisadosNeg.length;
          await liquidarHasta(X.fid, 'held');
          const L = await liqDe(X.fid);
          ok(L?.st === 'held' && L.hk === 'modo' && !L.tr && stripes.length === s0 && await transfDe(X.e) === 0, `(${que}) liquidar la deja retenida por «modo», sin transferir (${L?.st}/${L?.hk})`);
          ok(!avisadosNeg.slice(a0).some((x) => x[0] === biz), 'y el organizador no recibe un aviso que no puede arreglar');
          const panel = (await LQ.liquidacionesPanel(biz, null)).filas.find((x) => x.fecha === X.fid);
          ok(panel?.st === 'retenida' && /modos de prueba distintos/.test(panel?.motivo?.es ?? '') && /different test modes/.test(panel?.motivo?.en ?? ''), `en su panel, su motivo propio ES/EN (${panel?.motivo?.es})`);
          const au = await q1(`select after->>'motivo' as m from audit_entries where action = 'evento.liquidacion.retener' and target_kind = 'event_settlement' and target_id = $1 order by id desc limit 1`, [L.id]);
          ok(/modos de prueba distintos/.test(au?.m ?? ''), 'con su auditoría');
          let base = '';
          try { await D.db().query(`update event_settlements set status = 'pending', hold_kind = null where id = $1::bigint`, [L.id]); await D.db().query(`update event_settlements set status = 'paying' where id = $1::bigint`, [L.id]); }
          catch (e) { base = String(e.message); }
          if (!base) base = 'pasó';
          if ((await liqDe(X.fid)).st === 'pending') await D.db().query(`update event_settlements set status = 'held', hold_kind = 'modo' where id = $1::bigint and status = 'pending'`, [L.id]);
          ok(/evt_liq_modo/.test(base), `la base tampoco la deja pasar a 'paying' (${base.slice(0, 70)})`);
        }
        // (iii) En camino y nunca mandada, y un cobro del otro lado llega después (o venía de antes de 0318): pagarUna no transfiere; vuelve a retenida «modo».
        {
          const biz = await organizador((id) => `acct_sim_${id}`), X = await fecha(biz, `pi_sim_mc_${hex()}`);
          await LQ.crearLiquidaciones();
          const L0 = await liqDe(X.fid);
          await D.db().query(`update event_settlements set status = 'paying' where id = $1::bigint and status = 'pending'`, [L0.id]);
          ok((await liqDe(X.fid)).st === 'paying', 'una del mismo lado pasa a «en camino»');
          await cobroBoletos(biz, X.u, X.e, X.fid, `pi_3McTarde${hex()}`);
          const s0 = stripes.length, a0 = avisadosNeg.length;
          const r = await LQ.pagarUna(L0.id);
          const L = await liqDe(X.fid);
          ok(r === false && L.st === 'held' && L.hk === 'modo' && !L.tr && stripes.length === s0 && await transfDe(X.e) === 0, `pagarUna no transfiere: vuelve a retenida por «modo» (${L.st}/${L.hk}/${L.le})`);
          const au = await q1(`select after->>'origen' as o from audit_entries where action = 'evento.liquidacion.retener' and target_id = $1 order by id desc limit 1`, [L0.id]);
          ok(au?.o === 'antes de transferir' && !avisadosNeg.slice(a0).some((x) => x[0] === biz), 'con su auditoría y sin aviso al organizador');
        }
        // (iv) Si aun así la pasarela dice «modo»: no transfiere, sigue en camino con su intento y su auditoría (sistema).
        {
          const LQm = cargar('apps/web/lib/evt-liquidacion.ts', { './config': { cfgSql: (k) => (k === 'evt_ajuste_dias' ? '7' : `cfg_int('${k}')`), valor: async () => 2 }, './db': D, './evt-comun': evtComun,
            './pagos/pasarela': { ...SB, pasarela: { ...SB.pasarela, transferir: async () => ({ ok: false, codigo: 'modo' }) } }, './cobros': C, './dinero-alertas': alertas, './avisos': avisos, './consulta-pasarela': {} });
          const biz = await organizador((id) => `acct_sim_${id}`), X = await fecha(biz, `pi_sim_mc_${hex()}`);
          await LQm.crearLiquidaciones();
          const L0 = await liqDe(X.fid);
          await D.db().query(`update event_settlements set status = 'paying' where id = $1::bigint and status = 'pending'`, [L0.id]);
          const r = await LQm.pagarUna(L0.id);
          const L = await liqDe(X.fid);
          const au = await q1(`select after->>'origen' as o, after->>'motivo' as m from audit_entries where action = 'evento.liquidacion.frenada' and target_id = $1 order by id desc limit 1`, [L0.id]);
          ok(r === false && L.st === 'paying' && L.le === 'modo' && !L.tr && au?.o === 'la pasarela' && /modos de prueba distintos/.test(au.m ?? ''), `(iv) la pasarela dice «modo»: no transfiere y queda auditado (${L.st}/${L.le}/${au?.o})`);
        }
      } finally { await CX.query('rollback').catch(() => {}); await CX.end().catch(() => {}); }
    }

    ok(redes.length === 0, `ninguna llamada de red (${redes.length})`);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} din9mc: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
