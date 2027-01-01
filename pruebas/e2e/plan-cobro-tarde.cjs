// 25 dic (Seguridad · S-117) · El cobro del mes de un plan del Hogar que Stripe hizo y se anota cuando la persona ya canceló, con conexiones DE VERDAD (cada acción, su transacción que sí
// confirma) y las funciones reales de planes y cobros, la pasarela simulada:
//   1 primero se anota y después se cancela (la regla de siempre) · 2 al revés, lo anote la cancelación o quien cobraba: vuelve entero, una vez, con su llave y sin alerta
//   3 las dos a la vez, en los dos órdenes · 5 lo que se dice a quien pagó varios meses · 6 con registro por mes, decide la fila · 7 meses fijos · 4 la visita empezada, la hecha, la devolución sin respuesta o rechazada, y saltar en vez de cancelar
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. Sus datos son de prueba: el negocio queda cerrado y sus planes cancelados.
// Uso: node pruebas/e2e/plan-cobro-tarde.cjs [rondas]   ·   En rojo con el código de antes: PLANES_REF=<commit> node pruebas/e2e/plan-cobro-tarde.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 900)}`); } };
const RUN = randomBytes(4).toString('hex'), E = 'pruebas', id = () => randomUUID(), RONDAS = Number(process.argv[2]) || 12, REF = process.env.PLANES_REF ? { ref: process.env.PLANES_REF } : {};

(async () => {
  const pool = new Pool({ connectionString: ENT.DBURL, max: 10 }), q = (t, p) => pool.query(t, p), v1 = async (t, p) => (await q(t, p)).rows[0];
  const tx = async (f) => { const c = await pool.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); } };
  const D = { db: () => pool, tx, txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisados = [], avisos = new Proxy({}, { get: (_o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : async (...a) => { if (k === 'avisar') avisados.push(a); return true; }) });
  const nextHeaders = { cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Map([['host', 'pruebas.local']]) };
  const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D, 'next/headers': nextHeaders }, REF);
  // La pasarela simulada, con dos llaves: `espera` detiene la respuesta de un cobro ya hecho (Stripe cobró y nadie lo anotó todavía) y `calla` deja sin respuesta a quien pregunta después.
  const P = PAS.pasarela, f0 = P.cobrarFuera.bind(P), d0 = P.devolver.bind(P), vistos = new Map(); let espera = null, calla = false, comoDev = null; const devs = [];
  P.cobrarFuera = async (x) => { const n = (vistos.get(x.idem) ?? 0) + 1; vistos.set(x.idem, n); if (n > 1 && calla) return { ok: false, codigo: 'error', mensaje: { es: '', en: '' } }; const r = await f0(x); if (n === 1 && espera) { espera.llego(); await espera.sigue; } return r; };
  P.devolver = async (...a) => { devs.push(a[2]); return comoDev ?? d0(...a); };
  const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/correo/recibos.ts': avisos, 'next/headers': nextHeaders };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS, REF);
  const b = `pt-${RUN}`; let hecho = false;
  try {
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Tarde', 'hzl', now(), true) returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(v1), nom])).id;
    const yo = await persona('Clara'), DU = await persona('Dora'), K = await persona('Karla'), PM = `pm_sim_visa_4242_${RUN}`;
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', false, true, 'active')`, [yo, PM]);
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-HOGAR', 'Hogar cobro tarde', 'active', '{svc}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b]); hecho = true;
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [b, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","24:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '100 W Broad St', '18201', 'hzl') returning id`, [yo])).id;
    await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [yo, dir]);
    const PL = L('planes'), CB = L('cobros'), ESTADO = (s) => q(`update businesses set status = $2 where id = $1`, [b, s]);
    // Un plan con su visita dentro de dos días y el cobro del mes para hoy, todavía sin hacer. El último o penúltimo día del mes, la visita es el último a las 23:59: la app cobra cada visita en su
    // mismo mes (las visitas van del 1 al 28 y se cobran en su día); un cobro de diciembre con la suya en enero no existe (30 dic).
    const EN2 = `least(now() + interval '2 days', (date_trunc('month', now() at time zone 'America/New_York') + interval '1 month' - interval '1 minute') at time zone 'America/New_York')`;
    const plan = async (filas = false) => {
      const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan de confort","en":"Comfort plan"}', 14900, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b])).id;
      const r = await PL.empezarPlan(yo, { negocio: b, svc: it, fecha: (await PL.opcionesPlan(b, it)).dias[0].fechas[0], pm: PM, clave: id(), visto: { total: 14900 } }, E); if (!r.ok) throw new Error(r.msg.es);
      // Vendido antes de que hubiera registro por mes, o con él.
      if (!filas) await require('../lib/plan-sin-meses.cjs')(q, r.numero);
      const cita = (await v1(`update operations set scheduled_at = ${EN2} where kind = 'appointment' and details->>'plan' = $1 returning number`, [r.numero])).number;
      const s = await v1(`update plan_subscriptions s set next_visit_on = x.d, next_charge_on = x.hoy, charge_day = least(28, extract(day from x.hoy))::int from operations o, (select (${EN2} at time zone 'America/New_York')::date as d, (now() at time zone 'America/New_York')::date as hoy) x where o.id = s.operation_id and o.number = $1 returning s.id::text, s.operation_id::text as op`, [r.numero]);
      return { num: r.numero, cita, sub: s.id, op: s.op };
    };
    const como = async (p) => ({
      ...(await v1(`select s.status as plan, (select status from operations where number = $2) as cita, (select count(*)::int from payments x where x.operation_id = s.operation_id and x.kind = 'plan') as pagos, (select coalesce(sum(x.refunded_cents), 0)::int from payments x where x.operation_id = s.operation_id) as dev,
        (select max(x.id)::text from payments x where x.operation_id = s.operation_id and x.kind = 'plan') as pid, (select status from offsession_charges c where c.kind = 'plan' and c.ref_id = s.id::text order by c.id desc limit 1) as cobro, (select c.idem_key from offsession_charges c where c.kind = 'plan' and c.ref_id = s.id::text order by c.id desc limit 1) as llave from plan_subscriptions s where s.id = $1::bigint`, [p.sub, p.cita])),
      refs: (await q(`select r.id::text, r.status as st, r.idem_key as idem, r.amount_cents as monto from refunds r join payments x on x.id = r.payment_id where x.operation_id = $1::bigint order by r.id`, [p.op])).rows,
      nota: (await q(`select note->>'es' as t from operation_events where operation_id = $1::bigint and kind = 'payment_captured'`, [p.op])).rows.map((x) => x.t) });
    const alerta = async (clase, sujeto) => !!(await v1(`select 1 as x from money_alerts where kind = $1 and subject_id = $2`, [clase, sujeto]));
    const cobra = (p) => PL.barrerPlanes({ numero: p.num }), cancela = (p) => PL.planCliente(yo, p.num, 'cancelar');
    /* Stripe cobra el mes y, antes de que nadie lo anote, pasa `entre`; después llega la respuesta. */
    const enMedio = async (p, entre) => { let sigue, llego; const ya = new Promise((r) => { llego = r; }); espera = { llego, sigue: new Promise((r) => { sigue = r; }) }; const va = cobra(p); await Promise.race([ya, va.then(() => { throw new Error(`el plan ${p.num} no se cobró`); })]); espera = null; let r; try { r = await entre(); } finally { sigue(); } await va; return r; };
    const unaVuelta = (p, x) => x.pagos === 1 && x.dev === 14900 && x.refs.length === 1 && x.refs[0].st === 'done' && x.refs[0].monto === 14900 && x.refs[0].idem === `plan-cx-${p.sub}-${x.pid}`;
    const sinAlerta = async (p, x) => !(await alerta('offsession_unapplied', x.llave)) && !(await alerta('refund_stuck', x.refs[0]?.id ?? '0')) && !(await alerta('refund_stuck', `plan-visita:${p.sub}`));

    console.log('1 · Primero se anota y después se cancela: la regla de siempre');
    let p = await plan(); await cobra(p); let r = await cancela(p), x = await como(p);
    ok(r.ok && x.plan === 'cancelled' && x.pagos === 1 && x.dev === 0 && !x.refs.length && x.cita === 'confirmed', 'con el negocio dando servicio, la visita pagada sigue en pie y no se devuelve', { r, x });
    p = await plan(); await cobra(p); await ESTADO('suspended'); r = await cancela(p); x = await como(p); await ESTADO('active');
    ok(r.ok && unaVuelta(p, x) && x.cita === 'cancelled', 'con el negocio ido, vuelve entero, una vez', { r, x });

    console.log('2 · Stripe ya cobró, la persona cancela y el cobro se anota después');
    for (const ido of [false, true]) for (const quien of ['la cancelación', 'quien cobraba']) {
      p = await plan(); calla = quien === 'quien cobraba'; // sin respuesta al cancelar: lo anota quien esperaba la primera
      r = await enMedio(p, async () => { if (ido) await ESTADO('suspended'); return cancela(p); }); calla = false; x = await como(p); await ESTADO('active');
      ok(r.ok && x.plan === 'cancelled' && x.cobro === 'done' && x.cita === 'cancelled' && unaVuelta(p, x), `negocio ${ido ? 'ido' : 'dando servicio'}, lo anota ${quien}: vuelve entero, una vez y con su llave`, { r, x });
      ok(await sinAlerta(p, x) && /plan ya cancelado: vuelve entero/.test(x.nota.join()), 'sin alerta al equipo, y el historial dice que vuelve', x);
      const n = devs.length; await cobra(p); await PL.barrerPlanes({ numero: p.num }); ok((await como(p)).refs.length === 1 && devs.length === n, 'otra vuelta del barrido no lo devuelve otra vez');
    }

    console.log(`3 · Cancelar y anotar a la vez (${RONDAS} veces, en los dos órdenes)`);
    for (const ido of [false, true]) {
      const R = [], esp = (ms) => new Promise((s) => setTimeout(s, ms));
      for (let i = 0; i < RONDAS; i++) {
        p = await plan(); const ms = (i >> 1) * 4, y = p; let c, m;
        // Las dos primeras, una en cada orden seguro; las demás, según caigan.
        await enMedio(y, async () => { if (ido) await ESTADO('suspended'); if (i === 1) return; c = (i % 2 ? esp(ms) : Promise.resolve()).then(() => cancela(y)).catch((e) => ({ lanzo: String(e?.message ?? e) })); if (!i) await c; else if (!(i % 2)) await esp(ms); }).catch((e) => { m = String(e?.message ?? e); });
        if (i === 1) c = cancela(y).catch((e) => ({ lanzo: String(e?.message ?? e) }));
        c = await c; const z = await como(y); await ESTADO('active');
        R.push({ i, c, m, z, vuelve: unaVuelta(y, z) && z.cita === 'cancelled', enPie: z.pagos === 1 && z.dev === 0 && !z.refs.length && z.cita === 'confirmed', limpio: await sinAlerta(y, z) });
      }
      const mal = (f) => R.filter((z) => !f(z)).slice(0, 2), que = `negocio ${ido ? 'ido' : 'dando servicio'}`;
      let M = mal((z) => z.c?.ok && !z.c.lanzo && !z.m); ok(!M.length, `${que}: nadie se traba y el plan se cancela`, M);
      M = mal((z) => z.vuelve || (!ido && z.enPie)); ok(!M.length, `${que}: ${ido ? 'vuelve entero, una vez' : 'o la visita sigue en pie, o vuelve entero: nunca se queda sin las dos'}`, M);
      M = mal((z) => z.limpio); ok(!M.length, `${que}: sin alerta al equipo`, M);
      const tras = R.filter((z) => /ya cancelado/.test(z.z.nota.join())).length; ok(tras > 0 && tras < R.length, `${que}: se vieron los dos órdenes`, tras);
      console.log(`    anotado antes de cancelar: ${R.filter((z) => z.enPie || !/ya cancelado/.test(z.z.nota.join())).length} · después: ${R.filter((z) => /ya cancelado/.test(z.z.nota.join())).length}`);
    }

    console.log('4 · Lo que no se puede decidir, o no sale');
    const cita = (num, t) => q(`update operations set ${t} where number = $1`, [num]);
    p = await plan(); r = await enMedio(p, async () => { await cita(p.cita, `status_detail = 'in'`); return cancela(p); }); x = await como(p);
    ok(r.ok && x.pagos === 1 && !x.refs.length && await alerta('offsession_unapplied', x.llave) && /lo revisa To'Latino/.test(x.nota.join()), 'la visita ya empezó: no vuelve solo, lo decide el equipo con su alerta', { r, x });
    p = await plan(); r = await enMedio(p, async () => { await cita(p.cita, `status = 'done', status_detail = 'done'`); return cancela(p); }); x = await como(p);
    ok(r.ok && x.pagos === 1 && !x.refs.length && !(await alerta('offsession_unapplied', x.llave)) && /su visita ya se hizo/.test(x.nota.join()), 'la visita ya se hizo: ese cobro la paga y se queda', { r, x });
    // La visita de ese mes ya pasó y el día de cobro cae después: hecha o sin marcar, ese cobro no vuelve solo (con el mes de calendario de la base, no con la ventana del cobro).
    // A las 10 del día 1; antes de esa hora del día 1, hace un minuto: la visita siempre ha pasado ya y siempre es de este mes.
    const MES0 = `(date_trunc('month', now() at time zone 'America/New_York') at time zone 'America/New_York')`;
    for (const st of ['done', 'confirmed']) { p = await plan(); const n = `C-8${String(Date.now()).slice(-6)}${st === 'done' ? 1 : 2}`;
      await q(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
        select $1, kind, city_id, business_id, user_id, member_id, $3, least(${MES0} + interval '10 hours', greatest(${MES0}, now() - interval '1 minute')), duration_min, details, 0, 0, 'app', gen_random_uuid(), true from operations where number = $2`, [n, p.cita, st]);
      r = await enMedio(p, () => cancela(p)); x = await como(p); const primero = (await v1(`select extract(day from now() at time zone 'America/New_York')::int as d`)).d === 1; // el día 1 la visita cae en su ventana
      ok(r.ok && x.pagos === 1 && !x.refs.length && (await alerta('offsession_unapplied', x.llave) || primero && st === 'done'), `la visita de ese mes ya pasó (${st}): no vuelve solo, lo decide el equipo`, { r, x }); }
    p = await plan(); await q(`update plan_subscriptions set visit_months = '{4,10}' where id = $1::bigint`, [p.sub]); r = await enMedio(p, () => cancela(p)); x = await como(p);
    ok(r.ok && x.pagos === 1 && !x.refs.length && await alerta('offsession_unapplied', x.llave), 'un plan de meses fijos: lo decide el equipo', { r, x });
    // El equipo frena el negocio por seguridad con el cobro en medio: vuelve solo y el aviso no dice «No se cobró nada».
    p = await plan(); avisados.length = 0; await enMedio(p, async () => { await q(`update businesses set status = 'suspended', hidden_cause = 'seguridad' where id = $1`, [b]); await PL.cancelarPlanSeguridad(p.sub); }); x = await como(p); await q(`update businesses set status = 'active', hidden_cause = null where id = $1`, [b]);
    { const a = avisados.find((z) => z[1] === 'seg_cx')?.[2]?.dinero; ok(unaVuelta(p, x) && a && /149/.test(a.es) && /149/.test(a.en) && !/No se cobró nada/.test(a.es), 'cancelado por seguridad: vuelve entero y el aviso lo dice', { x, a }); }
    // Igual, con la visita ya hecha: ese cobro se queda, nadie lo revisa y el aviso no dice que sí.
    p = await plan(); avisados.length = 0; await enMedio(p, async () => { await cita(p.cita, `status = 'done', status_detail = 'done'`); await q(`update businesses set status = 'suspended', hidden_cause = 'seguridad' where id = $1`, [b]); await PL.cancelarPlanSeguridad(p.sub); }); x = await como(p); await q(`update businesses set status = 'active', hidden_cause = null where id = $1`, [b]);
    { const a = avisados.find((z) => z[1] === 'seg_cx')?.[2]?.dinero; ok(x.pagos === 1 && !x.refs.length && await sinAlerta(p, x) && a && /visita que ya recibiste/.test(a.es) && /149/.test(a.en) && !/revisa/.test(a.es), 'cancelado por seguridad con la visita hecha: no dice que el equipo lo revisa', { x, a }); }
    p = await plan(); comoDev = { ok: false, codigo: 'red' }; devs.length = 0; r = await enMedio(p, () => cancela(p)); x = await como(p); const l1 = devs[0]; comoDev = null;
    ok(r.ok && x.dev === 0 && x.refs.length === 1 && x.refs[0].st === 'pending', 'la pasarela no contesta la devolución: queda anotada', { r, x });
    devs.length = 0; await CB.ejecutarDevolucionPago(x.refs[0].id, { barrido: true }); x = await como(p); ok(unaVuelta(p, x) && devs.length === 1 && devs[0] === l1, 'el barrido la termina con la misma llave', { x, devs, l1 });
    p = await plan(); comoDev = { ok: false, codigo: 'charge_not_refundable' }; r = await enMedio(p, () => cancela(p)); comoDev = null; x = await como(p);
    ok(r.ok && x.dev === 0 && x.refs[0]?.st === 'failed' && await alerta('refund_stuck', x.refs[0].id), 'la pasarela dice que no: alerta al equipo', { r, x });
    p = await plan(); r = await enMedio(p, () => PL.planCliente(yo, p.num, 'saltar')); x = await como(p);
    ok(r.ok && x.plan === 'active' && x.pagos === 1 && !x.refs.length && x.cita === 'confirmed', 'saltar no es cancelar: el cobro se cierra antes y su visita sigue en pie', { r, x });

    console.log('5 · Lo que se le dice a quien ya pagó varios meses, lo cancele la persona o el equipo');
    const seg = async (y) => { avisados.length = 0; await q(`update businesses set status = 'suspended', hidden_cause = 'seguridad' where id = $1`, [b]); await PL.cancelarPlanSeguridad(y.sub); await q(`update businesses set status = 'active', hidden_cause = null where id = $1`, [b]); return avisados.find((z) => z[1] === 'seg_cx')?.[2]?.dinero; };
    const ella = async (y) => { avisados.length = 0; await ESTADO('suspended'); const z = await cancela(y); await ESTADO('active'); return z.ok && avisados.find((w) => w[1] === 'plan_cancelado_dev')?.[2]?.dinero; };
    // Con el mes en curso cobrado y además el anterior, con su visita: hecha, o quitada y repuesta para más adelante.
    // El del mes anterior se cobró el día de su visita, como hace la app: con 33 y 31 días, el 1 y el 2 de enero el cobro caía en noviembre y su visita en diciembre.
    const dosMeses = async (antes, ahora) => { const y = await plan(); await cobra(y); const o = await v1(`select id::text, details from operations where number = $1`, [y.cita]), num = (k) => `C-7${k}${randomBytes(3).readUIntBE(0, 3)}`, n1 = num(1), n2 = num(2);
      const copia = (n, t, st, det) => q(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) select $1, kind, city_id, business_id, user_id, member_id, $3, now() + $4::interval, duration_min, details || $5::jsonb, 0, 0, 'app', gen_random_uuid(), true from operations where id = $2::bigint`, [n, o.id, st, t, JSON.stringify(det)]);
      await q(`update payments set seq = 2 where operation_id = $1::bigint and kind = 'plan'`, [y.op]);
      const cols = (await q(`select column_name as c from information_schema.columns where table_name = 'payments' and is_generated = 'NEVER' and column_name not in ('id', 'seq', 'stripe_payment_intent', 'captured_at', 'created_at')`)).rows.map((z) => z.c).join(', ');
      await q(`insert into payments (seq, stripe_payment_intent, captured_at, created_at, ${cols}) select 1, stripe_payment_intent || '_a', now() - interval '31 days', now() - interval '31 days', ${cols} from payments where operation_id = $1::bigint and kind = 'plan'`, [y.op]);
      if (antes === 'hecha') await copia(n1, '-31 days', 'done', {});
      else { await copia(n1, '-31 days', 'cancelled', { repuestaPor: n2 }); await copia(n2, '4 days', 'confirmed', { repone: n1, reponeDe: (await v1(`select (now() at time zone 'America/New_York' - interval '31 days')::date::text as d`)).d }); }
      if (ahora === 'hecha') await cita(y.cita, `status = 'done', status_detail = 'done'`);
      return y; };
    const nunca = (a) => a && !/No se cobró nada/.test(a.es) && !/Nothing was charged/.test(a.en) && !/seguridad|safety|suspend/i.test(a.es + a.en);
    let a = await seg(await dosMeses('hecha', 'hecha')); ok(nunca(a) && /^Ya recibiste las 2 visitas que pagaste/.test(a.es) && /the 2 visits you paid for/.test(a.en) && !/\$/.test(a.es), 'dos meses pagados y las dos visitas hechas: que ya las recibió', a);
    p = await dosMeses('repuesta', 'hecha'); a = await seg(p); ok(nunca(a) && /^Ya recibiste 1 de las 2 visitas que pagaste/.test(a.es) && /\$149(\.00)? los estamos revisando y te avisamos\.$/.test(a.es) && /We are reviewing \$149/.test(a.en), 'una hecha y la otra por venir: qué recibió y qué se está revisando', a);
    p = await dosMeses('repuesta', 'viene'); a = await seg(p); x = await como(p); ok(nunca(a) && x.dev === 14900 && /Te devolvimos \$149/.test(a.es) && /Los otros \$149(\.00)? los estamos revisando y te avisamos\.$/.test(a.es) && /the other \$149/.test(a.en), 'las dos por venir: cuánto vuelve y que lo otro se revisa', { a, x });
    const c1 = await ella(await dosMeses('repuesta', 'viene')); ok(c1 && c1.es === a.es && c1.en === a.en, 'si cancela la persona, lee lo mismo', { c1, a });
    p = await dosMeses('hecha', 'viene'); a = await seg(p); const c2 = await ella(await dosMeses('hecha', 'viene')); ok(nunca(a) && /Te devolvimos \$149/.test(a.es) && /También pagaste una visita que ya recibiste\.$/.test(a.es) && !/revisando/.test(a.es) && c2 && c2.es === a.es, 'una hecha y la última por venir: vuelve la que no se dio y la otra ya la recibió, por las dos vías', { a, c2 });
    a = await seg(await plan()); ok(a && /^No se cobró nada\.$/.test(a.es) && /^Nothing was charged\.$/.test(a.en), 'quien de verdad no pagó nada: «No se cobró nada»', a);

    console.log('6 · Con registro por mes: el cobro que llega tarde lo decide la fila de su mes, una sola vez');
    // El mes se cobra el día de su visita: hoy, a última hora. Mientras el cobro va en camino, la visita se cambia para dentro de cinco días y entonces se cancela a tiempo.
    const hoyTarde = `scheduled_at = ((now() at time zone 'America/New_York')::date + time '23:59') at time zone 'America/New_York'`, lejos = (y) => cita(y.cita, `scheduled_at = now() + interval '5 days'`);
    const conFila = async () => { const y = await plan(true); await cita(y.cita, hoyTarde); return y; };
    for (const [quien, fr] of [['la cancelación', false], ['quien cobraba', false], ['el equipo, por seguridad', true]]) {
      p = await conFila(); avisados.length = 0; calla = quien === 'quien cobraba';
      r = await enMedio(p, async () => { await lejos(p); if (!fr) return cancela(p); await q(`update businesses set status = 'suspended', hidden_cause = 'seguridad' where id = $1`, [b]); return { ok: await PL.cancelarPlanSeguridad(p.sub) }; }); calla = false; x = await como(p); await q(`update businesses set status = 'active', hidden_cause = null where id = $1`, [b]);
      ok(r.ok && x.plan === 'cancelled' && x.cita === 'cancelled' && unaVuelta(p, x) && await sinAlerta(p, x), `lo anota o cancela ${quien}: vuelve entero, una vez y sin alerta`, { r, x });
      if (fr) { a = avisados.find((z) => z[1] === 'seg_cx')?.[2]?.dinero; ok(nunca(a) && /149/.test(a.es) && /149/.test(a.en), 'y el aviso dice cuánto vuelve', a); }
      const n = devs.length; await PL.barrerPlanes({ numero: p.num }); ok((await como(p)).refs.length === 1 && devs.length === n, 'otra vuelta del barrido no lo devuelve otra vez');
    }
    p = await conFila(); await enMedio(p, async () => { await cita(p.cita, `status = 'done', status_detail = 'done'`); return cancela(p); }); x = await como(p);
    ok(x.pagos === 1 && !x.refs.length && !(await alerta('offsession_unapplied', x.llave)), 'con la visita hecha, ese cobro la paga y se queda', x);
    a = await seg(await plan(true)); ok(a && /^No se cobró nada\.$/.test(a.es), 'sin ningún cobro: «No se cobró nada»', a);

    console.log('7 · Meses fijos: el equipo frena el negocio y se dice todo lo cobrado');
    const fijo = async () => { const y = await plan(); await cobra(y); await q(`update plan_subscriptions set visit_months = '{4,10}' where id = $1::bigint`, [y.sub]); return y; };
    p = await fijo(); a = await seg(p); x = await como(p); ok(nunca(a) && unaVuelta(p, x) && /^Te devolvimos \$149/.test(a.es) && !/visitas? que (ya )?(pagaste|recibiste)/.test(a.es), 'la visita por venir: vuelve y no se cuentan visitas', { a, x });
    p = await fijo(); await cita(p.cita, `status = 'done', status_detail = 'done', scheduled_at = now() - interval '3 hours'`); await q(`update operations set details = details || jsonb_build_object('dia0', ((now() at time zone 'America/New_York')::date)::text) where number = $1`, [p.cita]); a = await seg(p); x = await como(p);
    ok(nunca(a) && !x.refs.length && /no se te cobra nada más/i.test(a.es), 'la visita ya hecha: no dice «No se cobró nada»', { a, x });
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    if (hecho) {
      await q(`update plan_subscriptions set status = 'cancelled', next_charge_on = null where business_id = $1`, [b]).catch((e) => console.log('  (al cerrar los planes:', e.message + ')'));
      await q(`update queue_items set status = 'decided', decision = 'resuelta' where business_id = $1 and status = 'open'`, [b]).catch(() => undefined);
      await q(`update operations set status = 'cancelled' where business_id = $1 and kind = 'appointment' and status = 'confirmed'`, [b]).catch(() => undefined);
      await q(`update businesses set status = 'closed' where id = $1`, [b]).catch((e) => console.log('  (al cerrar el negocio:', e.message + ')'));
    }
    await pool.end();
  }
  console.log(`${fallas ? '✗' : '✓'} plan-cobro-tarde: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
