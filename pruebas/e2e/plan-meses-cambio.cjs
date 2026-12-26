// 24 dic (KG + JP, pieza 4; dinero) · Los planes que se empiezan desde hoy cobran por mes, el día de cada visita. El motor REAL (empezarPlan, el barrido, planCliente), con un reloj propio.
//   1 nace con su primer mes · 2 el día del cobro: al empezar el día de la ciudad, fin de mes, 28 de febrero y cambio de hora · 3 sin visita no hay cobro; la dada se cobra aunque se cancele ·
//   4 un cobro por mes, en los dos formatos · 5 el cierre: el pago con su mes, la disputa que llegó antes, la visita que ya no estaba, lo que no se aplica · 6 el banco dice que no; tarjeta nueva;
//   volver de una pausa · 7 sin cuenta, negocio ido, dueño nuevo, servicio oculto y la visita gratis · 8 catorce meses: cobros = visitas dadas, contadas o en pie · 9 dos conexiones DE VERDAD
// El reloj: un esquema con su propia now() delante de la de la base, solo dentro de la transacción que se deshace (1 a 8). El plan se barre solo cuando TOCA_PLAN lo elige.
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. 9 confirma, con datos de prueba que deja cerrados.
// Uso: node pruebas/e2e/plan-meses-cambio.cjs [rondas de 9]
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client, Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(4).toString('hex'), E = 'pruebas', id = () => randomUUID(), REF = process.env.PLANES_REF ? { ref: process.env.PLANES_REF } : {};

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  // La fecha de una intención la pone la base al nacer (created_at): aquí, la del reloj de la prueba.
  // Y quién pide (acceso-db › ponerAcceso) se firma con la hora de la transacción de verdad.
  const conHora = (t) => (typeof t === 'string' ? (t.includes('as en_tx') ? t.replaceAll('now()', 'pg_catalog.now()') : t).replace('insert into offsession_charges (kind,', 'insert into offsession_charges (created_at, kind,').replace('insert into refunds (', 'insert into refunds (created_at, ').replace(/(insert into (?:offsession_charges|refunds) \(created_at[\s\S]*?values \()\$1/, (_m, a) => `${a}now(), $1`) : t);
  let n = 0, cola = Promise.resolve();
  // Una conexión y una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como vivo-motores).
  const q = (t, p) => { const r = cola.then(async () => { const s = `v_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => {}); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const qa = (t0, p) => { const t = conHora(t0), r = cola.then(async () => { const s = `a_${++n}`; await C.query(`savepoint ${s}`); try { await C.query('set local role tolatino_app'); const x = await C.query(t, p); await C.query('reset role'); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); await C.query('reset role'); throw e; } }); cola = r.catch(() => {}); return r; };
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; await C.query(`select set_config('tolatino.acceso', '', true), set_config('tolatino.acceso_firma', '', true)`); const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    if (/^(savepoint|release savepoint|rollback to savepoint) /.test(w)) { await cola; return C.query(t); }
    return qa(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: qa, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisados = [];
  const avisos = new Proxy({ avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl, v) => { avisados.push({ b, tpl, v }); return true; } }, { get: (o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : o[k] ?? (async () => true)) });
  const nextHeaders = { cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Map([['host', 'pruebas.local']]) };
  const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D, 'next/headers': nextHeaders }, REF), P = PAS.pasarela;
  // El banco: 'si' (el simulador), 'no' (rechaza) o 'red' (no contesta). alCobrar: algo que pasa justo después de cobrar y antes de cerrar.
  let banco = 'si', alCobrar = null; const llaves = [];
  for (const m of ['cobrarFuera', 'cobrarDirecto']) { const real = P[m].bind(P); P[m] = async (x) => { llaves.push(x.idem); if (banco !== 'si') return { ok: false, codigo: banco === 'no' ? 'card_declined' : 'red', mensaje: { es: 'no', en: 'no' } }; const r = await real(x); if (alCobrar && r.ok) { const f = alCobrar; alCobrar = null; await f(r); } return r; }; }
  const recibos = new Proxy({}, { get: (_o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : async () => true) });
  const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/correo/recibos.ts': recibos, 'next/headers': nextHeaders };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS, REF), RONDAS = Number(process.argv[2]) || 8, PRECIO = 14900;
  try {
    await C.query('begin');
    const tel = require('../lib/telefono-libre.cjs').telNuevo;
    // El reloj, delante de la now() de la base, también en las funciones que fijan su propio camino.
    await C.query(`create schema reloj; create function reloj.now() returns timestamptz language sql stable as $$ select current_setting('reloj.t')::timestamptz $$; grant usage on schema reloj to public`);
    const pon = (t) => q(`select set_config('reloj.t', ($1::timestamp at time zone 'America/New_York')::text, true)`, [t]);
    await pon('2027-01-04 06:00');
    await C.query(`do $$ declare f record; begin for f in select p.oid::regprocedure as g from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.prosrc ~ 'now\(\)' and p.proname !~ '^acceso' and exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')
      loop execute format('alter function %s set search_path = reloj, pg_catalog, public, pg_temp', f.g); end loop;
      for f in select p.oid::regprocedure as g from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.prosrc ~ 'now\(\)' and p.proname ~ '^acceso' loop execute format('alter function %s set search_path = pg_catalog, public, pg_temp', f.g); end loop; end $$; set local search_path = reloj, pg_catalog, public`);
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Meses', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const tarjeta = async (u) => { const pm = `pm_sim_visa_4242_${randomBytes(4).toString('hex')}`; await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/39', false, true, 'active')`, [u, pm]); return pm; };
    const yo = await persona('Clara'), PM = await tarjeta(yo), dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '100 W Broad St', '18201', 'hzl') returning id`, [yo])).id;
    await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [yo, dir]);
    await q(`update feature_flags set enabled = true where key = 'operaciones.partes_vivas'`);
    const PL = L('planes'), M = L('plan-meses'), DI = L('disputas'); let nb = 0;
    const negocio = async () => { const b = `pc${++nb}-${RUN}`, du = await persona('Dora');
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-HOGAR', 'Hogar por mes', 'active', '{svc}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b]);
      await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [b, du]);
      await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","18:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
      return b; };
    const servicio = async (b, vis) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan de confort","en":"Comfort plan"}', $2, 'plan', $3::jsonb, true, 'live') returning id::text`, [b, PRECIO, JSON.stringify({ fr: 'mes', ...(vis ? { vis } : {}) })])).id;
    const dia = (n, f) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    // Un plan de verdad, empezado el lunes 4 de enero de 2027: visitas el segundo lunes (11 ene, 8 feb, 8 mar, 12 abr…).
    const plan = async (x = {}) => { await pon('2027-01-04 06:00'); const b = x.b ?? await negocio(), it = await servicio(b, x.vis), o = await PL.opcionesPlan(b, it), fecha = x.vis ? o.dias[0].fechas[0] : '2027-01-11';
      const r = await PL.empezarPlan(yo, { negocio: b, svc: it, fecha, pm: PM, clave: id(), visto: { total: PRECIO } }, E); if (!r.ok) throw new Error(r.msg.es);
      const s = await v1(`select s.id::text, s.operation_id::text as op from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [r.numero]), otros = (await q(`select id::text from plan_subscriptions where id <> $1`, [s.id])).rows.map((y) => y.id);
      const p = { num: r.numero, id: s.id, op: s.op, b, it, fecha,
        sub: () => v1(`select status as st, next_visit_on::text as visita, next_charge_on::text as cobro, fail_count::int as fallos, retry_on::text as otra, pause_reason as razon, month_check_at is not null as mirar from plan_subscriptions where id = $1`, [s.id]),
        filas: async () => (await q(`select to_char(month, 'YYYY-MM') || ' ' || state as f from plan_months where plan_id = $1 order by month`, [s.id])).rows.map((y) => y.f).join(' · '),
        visitas: async () => (await q(`select id::text, number as num, status as st, status_detail as sd, cancel_reason as razon, details as d, (scheduled_at at time zone 'America/New_York')::date::text as dia from operations where kind = 'appointment' and details->>'plan' = $1 order by operations.id`, [r.numero])).rows,
        pagos: async () => (await q(`select y.id::text, y.status as st, to_char(m.month, 'YYYY-MM') as mes, m.state as fila from payments y left join plan_months m on m.payment_id = y.id where y.operation_id = $1 order by y.id`, [s.op])).rows,
        // El barrido, como en la vida real: solo si le toca.
        toca: async () => (await qa(PL.TOCA_PLAN, [otros, P.lados()])).rows.some((y) => y.id === s.id),
        barre: async (t) => { if (t) await pon(t); if (await p.toca()) { await PL.barrerPlanes({ numero: r.numero }); return true; } return false; },
        en: async (mes) => (await p.visitas()).filter((v) => v.d.mes === `${mes}-01` && v.st !== 'cancelled').pop(),
        dada: async (mes) => q(`update operations set status = 'done' where id = $1`, [(await p.en(mes)).id]),
        quita: async (mes, razon, repone) => { const v = await p.en(mes); await tx(async (c) => { await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [b]); await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancel_reason = $2 where id = $1`, [v.id, razon]); if (repone) await PL.reponerVisita(c, v.id, repone); }); },
        mueve: async (mes, f) => q(`update operations set scheduled_at = ($2::date + time '10:00') at time zone 'America/New_York' where id = $1`, [(await p.en(mes)).id, f]) };
      return p; };
    const N = (F, st = 'captured') => F.filter((x) => x.st === st).length, avisa = (p, tpl) => avisados.filter((a) => a.tpl === tpl && (a.b === p.b || a.u === yo)).length;

    console.log('1 · Un plan nuevo nace con su mes');
    { const p = await plan(), s = await p.sub(), V = await p.visitas();
      ok((await p.filas()) === '2027-01 open' && V.length === 1 && V[0].d.mes === '2027-01-01' && V[0].dia === '2027-01-11' && s.cobro === '2027-01-11' && (await v1(`select visit_op::text as v from plan_months where plan_id = $1`, [p.id])).v === V[0].id, 'el plan, su mes abierto y su visita, con el cobro el día de la visita', { s, V });
      await q(`update plan_subscriptions set next_charge_on = '2027-01-05' where id = $1`, [p.id]); ok((await p.sub()).cobro === '2027-01-11', 'nadie escribe otro próximo cobro a mano');
      const f = await plan({ vis: [1, 7] }); ok((await f.filas()) === '' && (await f.visitas()).every((v) => !('mes' in v.d)) && !!(await f.sub()).cobro, 'meses fijos: como siempre, sin registro'); }

    console.log('2 · El día del cobro');
    { const p = await plan(); await p.barre('2027-01-10 23:55'); const a = await p.pagos(); await p.barre('2027-01-11 00:05'); const b = await p.pagos();
      ok(!a.length && N(b) === 1 && b[0].mes === '2027-01' && b[0].fila === 'paid' && (await p.sub()).cobro === null, 'nada la víspera a las 11:55 p. m.; a las 12:05 a. m. del día, un cobro, con su mes pagado', { a, b });
      const av = avisa(p, 'plan_recibo'); await p.barre('2027-01-11 09:00'); await PL.barrerPlanes({ numero: p.num }); ok(N(await p.pagos()) === 1 && avisa(p, 'plan_recibo') === av, 'más vueltas el mismo día: ni otro cobro ni otro aviso');
      await p.dada('2027-01'); await p.barre('2027-01-12 00:05'); const s = await p.sub(); ok((await p.filas()) === '2027-01 paid · 2027-02 open' && s.visita === '2027-02-08' && s.cobro === '2027-02-08' && (await p.visitas()).length === 2, 'pasado su día nace el mes siguiente, con su visita y su cobro', s);
      await p.mueve('2027-02', '2027-02-28'); ok((await p.sub()).cobro === '2027-02-28', 'la visita se movió: el cobro va con ella, en el acto');
      await p.barre('2027-02-08 08:00'); await p.barre('2027-02-09 08:00'); await p.barre('2027-02-27 23:58'); const x = N(await p.pagos()); await p.barre('2027-02-28 00:01'); const F = await p.filas();
      ok(x === 1 && N(await p.pagos()) === 2 && F === '2027-01 paid · 2027-02 paid · 2027-03 open', '28 de febrero: no el 8 (su día de antes), sí el 28; marzo ya tiene su mes', { x, F });
      await p.dada('2027-02'); await p.mueve('2027-03', '2027-03-15'); await p.barre('2027-03-14 23:59'); const y = N(await p.pagos()); await p.barre('2027-03-15 00:01'); ok(y === 2 && N(await p.pagos()) === 3, 'el día después del cambio de hora, también al empezar el día'); await p.dada('2027-03');
      await p.barre('2027-03-16 08:00'); await p.mueve('2027-04', '2027-05-01'); await p.barre('2027-04-30 23:59'); const z = N(await p.pagos()); await p.barre('2027-05-01 00:01'); const P5 = await p.pagos();
      ok(z === 3 && N(P5) === 4 && P5[3].mes === '2027-04', 'movida al mes siguiente: se cobra el día 1 y paga abril, no mayo', P5); await p.dada('2027-04'); await p.barre('2027-05-10 00:05'); ok(N(await p.pagos()) === 5 && /2027-04 paid · 2027-05 paid$/.test(await p.filas()), 'y mayo, con la suya', await p.filas());
      const e = await plan(); await e.mueve('2027-01', '2027-01-06'); await e.barre('2027-01-06 08:00'); ok(N(await e.pagos()) === 1, 'adelantada: se cobra el día nuevo'); await e.dada('2027-01'); await e.barre('2027-01-09 08:00'); const s2 = await e.sub(); await e.barre('2027-01-12 08:00'); ok(s2.visita === '2027-01-11' && (await e.visitas()).length === 2 && N(await e.pagos()) === 1, 'y enero no tiene otra visita ni otro cobro', s2);
      const h = await plan(); await q(`update plan_months set charge_from = '2027-01-13' where plan_id = $1`, [h.id]); await h.barre('2027-01-11 08:00'); await h.dada('2027-01'); const n1 = N(await h.pagos()); await h.barre('2027-01-13 00:05'); ok(n1 === 0 && N(await h.pagos()) === 1, 'nunca antes de la fecha anunciada (charge_from)'); }

    console.log('3 · Sin visita no hay cobro; la dada se cobra');
    { const p = await plan(); await p.quita('2027-01', 'user'); ok((await p.sub()).cobro === null, 'la persona quita la visita: ya no hay cobro'); await p.barre('2027-01-11 08:00'); await p.barre('2027-01-12 08:00');
      ok((await p.filas()) === '2027-01 skipped · 2027-02 open' && !(await p.pagos()).length, 'enero, ni visita ni cobro; sigue febrero', await p.filas());
      const c = await plan();
      await pon('2027-01-13 08:00'); ok((await c.toca()) && (await c.barre()) && !(await c.pagos()).length && (await c.sub()).cobro === '2027-02-08', 'pasó y nadie la marcó: no se cobra a ciegas', await c.sub());
      await q(`update operations set status = 'expired', status_detail = 'sinmarcar' where id = $1`, [(await c.en('2027-01')).id]); await c.barre('2027-01-14 08:00'); const f = await v1(`select id::text, state, motivo from plan_months where plan_id = $1 order by month limit 1`, [c.id]);
      ok(f.state === 'review' && f.motivo === 'visita_sin_marcar' && (await v1(`select count(*)::int as n from queue_items where queue = 'plan' and subject_id = $1 and status = 'open'`, [f.id])).n === 1, 'y al vencer, a revisión con su caso', f);
      for (const que of ['cancelar', 'saltar', 'pausar']) { const d = await plan(); await d.mueve('2027-01', '2027-01-07'); banco = 'red'; await d.barre('2027-01-07 08:00'); banco = 'si'; await q(`update offsession_charges set status = 'failed', last_error = 'prueba' where ref_id = $1 and kind = 'plan'`, [d.id]); await d.dada('2027-01');
        await pon('2027-01-08 08:00'); const t = await v1(`select fail_step as f from offsession_charges where ref_id = $1 and kind = 'plan'`, [d.id]); await q(`update offsession_charges set fail_step = 'done' where ref_id = $1 and kind = 'plan' and fail_step = 'owed'`, [d.id]); await q(`update plan_subscriptions set retry_on = '2027-01-09' where id = $1`, [d.id]);
        const r = await PL.planCliente(yo, d.num, que), F0 = await d.filas(), n0 = N(await d.pagos()); await d.barre('2027-01-10 08:00'); const F1 = await d.filas(), P1 = await d.pagos();
        ok(r.ok && n0 === 0 && /^2027-01 open/.test(F0) && /^2027-01 paid/.test(F1) && N(P1) === 1, `la visita se dio y la persona toca «${que}» antes del cobro: se cobra igual, una vez`, { r, F0, F1, P1, t, s: await d.sub() }); }
      for (const que of ['cancelar', 'saltar', 'pausar']) { const d = await plan(), r = await PL.planCliente(yo, d.num, que); for (const x of ['11', '12', '30']) await d.barre(`2027-01-${x} 08:00`); ok(r.ok && !(await d.pagos()).length && /^2027-01 skipped/.test(await d.filas()), `«${que}» antes de la visita: ese mes queda cerrado, sin cobro`, await d.filas());
        await d.barre('2027-02-08 08:00'); ok(N(await d.pagos()) === (que === 'cancelar' ? 0 : 1) && (await d.filas()) === (que === 'cancelar' ? '2027-01 skipped' : '2027-01 skipped · 2027-02 paid'), que === 'cancelar' ? 'y no vuelve' : 'y febrero, con su visita y su cobro', { f: await d.filas(), s: await d.sub(), p: await d.pagos() }); } }

    console.log('4 · Un cobro por mes');
    { for (const [que, prop, st] of [['hecho, formato de antes', 'periodo-2027-01-11', 'done'], ['hecho, formato nuevo', 'periodo-2027-01-01', 'done'], ['en camino, formato de antes', 'periodo-2027-01-11', 'pending']]) { const p = await plan(), k = `k-${id()}`; await pon('2027-01-11 07:00');
        await q(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail, created_at) values ('plan', $1, $2, $3, $4, 'hzl', $5, $6, 0, 'acct_sim_x', $7, $8, '{"next":"2027-01-11","day":11}', now())`, [p.id, prop, p.op, p.b, yo, PRECIO, PM, k]);
        if (st === 'done') { await q(`update offsession_charges set sent_at = now() where idem_key = $1`, [k]); await q(`update offsession_charges set status = 'done', stripe_pi = $2 where idem_key = $1`, [k, `pi_sim_${id()}`]); }
        const n0 = llaves.length; await p.barre('2027-01-11 08:00'); await p.barre('2027-01-11 09:00'); const nuevos = llaves.slice(n0).filter((x) => x !== `${k}-cobro` && x !== k && !x.startsWith(k));
        ok(!nuevos.length && (await p.filas()).startsWith(st === 'done' ? '2027-01 review' : '2027-01 paid') && N(await p.pagos()) === (st === 'done' ? 0 : 1), `con uno ${que}: no sale otro${st === 'done' ? '; lo mira el equipo' : ', se termina ese'}`, { nuevos, f: await p.filas() }); }
      const p = await plan(); await p.barre('2027-01-11 08:00'); const c = await v1(`select purpose as p, detail->>'next' as n, idem_key as k from offsession_charges where ref_id = $1 and kind = 'plan'`, [p.id]); ok(c.p === 'periodo-2027-01-01' && c.n === '2027-01-01' && c.k === `plan-${p.id}-2027-01-01-i0`, 'el propósito es el día 1 del mes', c); }

    console.log('5 · El cierre');
    { const p = await plan(); alCobrar = (r) => DI.registrarDisputa({ stripeId: `dp_sim_${RUN}_a`, pi: r.pi ?? r.id, amount: PRECIO, reason: 'fraudulent', dueBy: null, status: 'needs_response', simulated: true }); await p.barre('2027-01-11 08:00'); const f = await v1(`select state, motivo, payment_id is not null as pago from plan_months where plan_id = $1`, [p.id]);
      ok(f.state === 'review' && f.motivo === 'disputa' && f.pago, 'una disputa que llegó antes que el pago: en revisión, con su pago', f);
      const d = await plan(); banco = 'red'; await d.barre('2027-01-11 08:00'); await d.quita('2027-01', 'negocio'); banco = 'si'; const a0 = avisa(d, 'plan_cobro_vuelve'); await d.barre('2027-01-11 08:30'); await d.barre('2027-01-11 09:00'); const R = (await q(`select r.status as st, r.amount_cents as n, r.idem_key as k from refunds r join payments y on y.id = r.payment_id where y.operation_id = $1`, [d.op])).rows;
      ok(/^2027-01 skipped/.test(await d.filas()) && R.length === 1 && R[0].n === PRECIO && R[0].st === 'done' && R[0].k.startsWith(`plan-cx-${d.id}-`) && N(await d.pagos(), 'refunded') === 1 && avisa(d, 'plan_cobro_vuelve') === a0 + 1, 'el cobro ya iba en camino y el negocio canceló: vuelve entero, una vez, y se le dice', { R, f: await d.filas(), pagos: await d.pagos() });
      const s = await plan(); banco = 'red'; await s.barre('2027-01-11 08:00'); banco = 'si'; await q(`update plan_months set state = 'review', motivo = 'dos_visitas' where plan_id = $1`, [s.id]); await s.barre('2027-01-11 08:30'); const al = (await q(`select 1 from money_alerts where kind = 'offsession_unapplied' and subject_id like $1`, [`plan-${s.id}-%`])).rows.length;
      ok(al === 1 && (await s.filas()) === '2027-01 review' && N(await s.pagos()) === 1, 'el mes ya estaba en revisión: el pago queda en el libro con su alerta y ninguna fila cambia', { al, f: await s.filas() }); }

    console.log('6 · El banco dice que no');
    { const p = await plan(); banco = 'no'; const a0 = [avisa(p, 'plan_rechazo'), avisa(p, 'biz_plan_no_cobro')]; await p.barre('2027-01-11 08:00'); const s1 = await p.sub(), t = avisados.filter((a) => a.tpl === 'biz_plan_no_cobro' && a.b === p.b).pop();
      ok(s1.st === 'active' && s1.fallos === 1 && s1.otra === '2027-01-13' && avisa(p, 'plan_rechazo') === a0[0] + 1 && avisa(p, 'biz_plan_no_cobro') === a0[1] + 1 && /13\/1/.test(t.v.sigue.es) && /1\/13/.test(t.v.sigue.en) && /tú decides si vas/.test(t.v.sigue.es), 'aviso a los dos con la fecha del reintento; el negocio decide si va', { s1, t });
      await p.dada('2027-01'); await p.barre('2027-01-12 08:00'); const n1 = llaves.length; await p.barre('2027-01-13 08:00'); const s2 = await p.sub(); await p.barre('2027-01-15 08:00'); const s3 = await p.sub(), V = await p.visitas(), prop = (await q(`select distinct purpose as p from offsession_charges where ref_id = $1 and kind = 'plan'`, [p.id])).rows;
      ok(llaves.length === n1 + 2 && s2.fallos === 2 && s3.st === 'paused' && prop.length === 1 && V[0].st === 'done' && V[1].st === 'cancelled' && V[1].razon === 'plan_pausa', 'a los 2 y a los 4 días, el mismo mes; al tercero, pausa: se quita la que no está pagada', { s2, s3, prop });
      await p.barre('2027-01-20 08:00'); banco = 'si'; const nueva = await tarjeta(yo), r = await PL.planCliente(yo, p.num, 'tarjeta', nueva), s4 = await p.sub(); ok(r.ok && s4.st === 'active' && s4.fallos === 0 && N(await p.pagos()) === 1 && (await p.filas()) === '2027-01 paid · 2027-02 open' && !!(await p.en('2027-02')), 'tarjeta nueva: se cobra enero (su visita se dio) y febrero vuelve a tener la suya', { s4, f: await p.filas() });
      const w = await plan(); banco = 'no'; await w.mueve('2027-01', '2027-01-20'); await q(`update plan_months set counted_on = null where plan_id = $1`, [w.id]); await w.barre('2027-01-20 08:00'); await w.quita('2027-01', 'user'); banco = 'si'; const r2 = await PL.planCliente(yo, w.num, 'tarjeta', nueva); await w.barre('2027-01-22 08:00'); const s5 = await w.sub();
      ok(r2.ok && !(await w.pagos()).length && /^2027-01 skipped/.test(await w.filas()) && s5.fallos === 0 && s5.otra === null, 'tarjeta nueva con la visita ya quitada: ese mes no se cobra, y el siguiente empieza sin fallos', { s5, f: await w.filas() });
      const c = await plan(); await c.mueve('2027-01', '2027-01-07'); banco = 'no'; await c.barre('2027-01-07 08:00'); await c.dada('2027-01'); await PL.planCliente(yo, c.num, 'cancelar'); await c.barre('2027-01-09 08:00'); await c.barre('2027-01-11 08:00'); await c.barre('2027-01-13 08:00'); banco = 'si';
      const al = (await q(`select subject_id as s from money_alerts where kind = 'served_unbilled' and business_id = $1`, [c.b])).rows; ok((await c.filas()) === '2027-01 review' && al.length === 1 && al[0].s === `plan:${c.id}:2027-01-01` && (await c.sub()).st === 'cancelled', 'cancelado con la visita dada y tres «no»: a revisión, con su alerta', { al, f: await c.filas() });
      // Volver de una pausa (caso 11): lo de atrás no se cobra ni se da.
      const v = await plan(); await v.barre('2027-01-11 08:00'); await v.dada('2027-01'); await v.barre('2027-01-12 08:00'); await PL.planCliente(yo, v.num, 'pausar'); const s6 = await v.sub(); await v.barre('2027-02-08 08:00'); const n6 = N(await v.pagos()); await v.barre('2027-03-08 08:00');
      ok(s6.st === 'paused' && s6.cobro === null && n6 === 1 && N(await v.pagos()) === 2 && (await v.filas()) === '2027-01 paid · 2027-02 skipped · 2027-03 paid' && (await v.visitas()).filter((x) => x.st !== 'cancelled').length === 2, 'pausar un mes: febrero no se cobra, marzo sí, con su visita', { s6, f: await v.filas() });
      await v.dada('2027-03'); await v.barre('2027-03-09 08:00'); await PL.planCliente(yo, v.num, 'pausar'); await PL.planCliente(yo, v.num, 'reanudar'); await PL.planCliente(yo, v.num, 'saltar'); await v.barre('2027-05-10 08:00'); await v.barre('2027-06-14 08:00'); const PF = await v.pagos(); ok(new Set(PF.map((x) => x.mes)).size === PF.length && /2027-04 skipped/.test(await v.filas()) && PF.every((x) => x.fila === 'paid'), 'pausar, reanudar y saltar seguido: ni doble cobro ni mes a medias', { f: await v.filas(), PF }); }

    console.log('7 · Una de las partes no está');
    { const cuenta = (b, si) => q(`update stripe_accounts set charges_enabled = $2 where business_id = $1`, [b, si]);
      const p = await plan(); await cuenta(p.b, false); await p.barre('2027-01-11 00:05'); const s = await p.sub(); ok(s.st === 'paused' && !(await p.pagos()).length && (await p.visitas())[0].razon === 'plan_sin_cuenta' && avisa(p, 'biz_plan_sin_cuenta') >= 1 && avisa(p, 'plan_espera_negocio') >= 1, 'sin cuenta de cobro: espera, sin visita sin pagar y con aviso a los dos', s);
      await cuenta(p.b, true); await p.barre('2027-01-20 08:00'); ok((await p.filas()) === '2027-01 skipped · 2027-02 open' && !(await p.pagos()).length && (await p.sub()).cobro === '2027-02-08', 'cuando la conecta sigue en febrero; enero no se cobra', { f: await p.filas(), s: await p.sub() });
      const g = await plan(); await g.barre('2027-01-11 08:00'); await g.mueve('2027-01', '2027-02-20'); await g.barre('2027-01-12 08:00'); await q(`update businesses set status = 'suspended' where id = $1`, [g.b]); await PL.frenarPlanYa(g.id); const V = await g.visitas(), n0 = [avisa(g, 'plan_visita_quitada'), avisados.filter((a) => a.tpl === 'biz_plan_visita_quitada' && a.b === g.b).length];
      ok(V[0].st === 'confirmed' && V[1].st === 'cancelled' && n0[0] >= 1 && n0[1] === 1 && (await g.filas()) === '2027-01 paid · 2027-02 open' && (await g.sub()).cobro === null, 'el negocio se fue: la pagada sigue, la sin pagar se quita con aviso a los dos', { V: V.map((x) => x.st), n0, f: await g.filas() });
      await q(`update businesses set status = 'active' where id = $1`, [g.b]); await g.barre('2027-01-25 08:00'); ok((await g.sub()).st === 'active' && (await g.sub()).visita === '2027-02-08' && !!(await g.en('2027-02')) && (await g.visitas()).length === 3, 'vuelve: febrero tiene otra vez la suya, una', await g.sub());
      const o = await plan(); await o.barre('2027-01-11 08:00'); await o.mueve('2027-01', '2027-01-25'); await o.barre('2027-01-12 08:00'); await q(`update items set status = 'hidden', hidden_cause = 'seguridad' where id = $1`, [o.it]); await PL.frenarPlanYa(o.id); const R = (await q(`select r.amount_cents as n, r.status as st from refunds r join payments y on y.id = r.payment_id where y.operation_id = $1`, [o.op])).rows, paro = (await o.sub()).razon === 'servicio';
      ok(paro && R.length === 1 && R[0].n === PRECIO && /^2027-01 refunded/.test(await o.filas()) && (await o.visitas()).every((x) => x.st === 'cancelled'), 'el servicio ya no está: la pagada vuelve entera y no queda ninguna visita', { R, f: await o.filas(), s: await o.sub() });
      const k = await plan(); await k.barre('2027-01-11 08:00'); await k.mueve('2027-01', '2027-02-20'); await k.barre('2027-01-12 08:00'); const nueva = await persona('Nora'); await q(`update business_members set status = 'removed', removed_at = now() where business_id = $1 and kind = 'owner'`, [k.b]); await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Nora')`, [k.b, nueva]); await cuenta(k.b, false); await k.barre('2027-02-08 00:05');
      ok((await k.sub()).st === 'paused' && (await k.en('2027-01')).st === 'confirmed' && !(await k.en('2027-02')), 'dueño nuevo sin cuenta: solo se quita la sin pagar');
      const e = await plan(); await pon('2027-01-10 08:00'); await e.quita('2027-01', 'negocio', 'negocio'); const V7 = await e.visitas(), s7 = await e.sub(); await e.barre('2027-01-11 08:00'); const n7 = (await e.pagos()).length; await e.barre('2027-01-18 08:00'); const P7 = await e.pagos();
      ok(V7.length === 2 && V7[1].d.mes === '2027-01-01' && V7[1].dia === '2027-01-18' && s7.cobro === '2027-01-18' && n7 === 0 && N(P7) === 1 && P7[0].mes === '2027-01', 'el negocio cancela la primera de un plan que aún no cobró: la de repuesto espera al cobro igual, y paga enero', { s7, n7, P7 });
      const z = await plan(); await pon('2027-01-10 08:00'); await z.quita('2027-01', 'negocio', 'negocio'); await cuenta(z.b, false); await z.barre('2027-01-18 00:05'); ok(!(await z.pagos()).length && !(await z.en('2027-01')) && (await z.sub()).st === 'paused', 'y si no se puede cobrar, se suelta');
      const y = await plan(); await y.barre('2027-01-11 08:00'); await q(`update businesses set status = 'suspended' where id = $1`, [y.b]); await y.dada('2027-01'); const r = await PL.planCliente(yo, y.num, 'cancelar'); ok(r.ok && !(await q(`select 1 from refunds r join payments x on x.id = r.payment_id where x.operation_id = $1`, [y.op])).rowCount, 'cancelar con el negocio ido y la visita ya dada: no se devuelve lo trabajado', r); }

    console.log('8 · Catorce meses');
    { const p = await plan(), malo = []; let hoy = '2027-01-04', hechas = 0, vueltas = 0;
      const mira = async (cuando) => { const F = (await q(`select to_char(m.month, 'YYYY-MM') as mes, m.state as st, m.payment_id::text as pago, count(v.id) filter (where plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone 'America/New_York')::date, $3::date) in ('viva', 'dada', 'sin_marcar'))::int as en, count(v.id) filter (where v.status = 'done' and not (v.details ? 'repuestaPor'))::int as dadas,
            min((v.scheduled_at at time zone 'America/New_York')::date) filter (where v.status <> 'cancelled' and not (v.details ? 'repuestaPor'))::text as dia from plan_months m left join operations v on v.kind = 'appointment' and v.details->>'plan' = $2 and plan_mes_de_visita(v.details, v.scheduled_at, 'America/New_York') = m.month where m.plan_id = $1 group by m.id order by m.month`, [p.id, p.num, hoy])).rows, Y = (await p.pagos()).filter((x) => x.st === 'captured');
        const pagadas = F.filter((f) => f.st === 'paid'); if (Y.length !== pagadas.length || pagadas.some((f) => f.en !== 1) || F.some((f) => f.en > 1 || (f.st === 'open' && f.dia && f.dia <= hoy) || (f.st === 'skipped' && f.en)) || !['paid', 'open', 'skipped'].includes(F[F.length - 1].st)) malo.push({ cuando, F, pagos: Y.length }); };
      // Cada mes, algo distinto: la da · el negocio cancela y se repone · la persona la quita · nadie abrió (se repone gratis) · la mueve al mes siguiente · salta · pausa · dos veces nadie (la segunda cuenta).
      const QUE = ['da', 'negocio', 'quita', 'nadie', 'mueve', 'salta', 'pausa', 'da', 'nadie2', 'adelanta', 'da', 'lic', 'mueve', 'da'], visto = new Set(), dadas = [];
      for (let i = 0; i < 430; i++) { hoy = dia(1, hoy); if (await p.barre(`${hoy} 00:05`)) vueltas++; await mira(`${hoy} al empezar el día`);
        for (const v of (await p.visitas()).filter((x) => x.st === 'confirmed')) { const mes = v.d.mes.slice(0, 7), k = (Number(mes.slice(0, 4)) - 2027) * 12 + Number(mes.slice(5)) - 1, que = QUE[k], falta = (Date.parse(v.dia) - Date.parse(hoy)) / 864e5; if (!que) continue;
          const una = !visto.has(mes), cierra = (r) => tx(async (c) => { await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [p.b]); await c.query(`update operations set status = $2, status_detail = $3, cancel_reason = $4 where id = $1`, [v.id, ...(r === 'nadie' ? ['done', 'noshow', null] : ['cancelled', null, r === 'licencia' ? 'lic_vencida' : 'negocio'])]); await PL.reponerVisita(c, v.id, r); });
          if (una && falta === 3 && ['quita', 'mueve', 'salta', 'pausa', 'adelanta'].includes(que)) { visto.add(mes); if (que === 'quita') await p.quita(mes, 'user'); else if (que === 'mueve') await p.mueve(mes, dia(24, v.dia)); else if (que === 'adelanta') await p.mueve(mes, dia(1, hoy)); else await PL.planCliente(yo, p.num, que === 'salta' ? 'saltar' : 'pausar'); }
          else if (una && falta === 1 && ['negocio', 'lic'].includes(que)) { visto.add(mes); await cierra(que === 'lic' ? 'licencia' : 'negocio'); }
          else if (falta === 0 && (que === 'nadie2' || (una && que === 'nadie'))) { visto.add(mes); await cierra('nadie'); if ((await p.visitas()).find((x) => x.id === v.id).d.cuenta) dadas.push(mes); }
          else if (falta === 0) { await q(`update operations set status = 'done' where id = $1`, [v.id]); dadas.push(mes); } }
        await mira(`${hoy} al terminar`); }
      const Y = (await p.pagos()).filter((x) => x.st === 'captured'), F = (await p.filas()).split(' · '); hechas = dadas.length;
      ok(!malo.length, 'los 430 días, mañana y noche: cobros = visitas dadas, contadas o en pie', malo.slice(0, 1));
      ok(F.length >= 14 && Y.filter((x) => dadas.includes(x.mes)).length === hechas && new Set(dadas).size === hechas && Y.length === hechas && hechas === 11, `y al final, ${hechas} visitas y ${Y.length} cobros, uno por mes`, { F, dadas, Y: Y.map((x) => x.mes) });
      ok(vueltas < 90, `el barrido lo eligió ${vueltas} veces en 430 días (solo cuando toca)`); }
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally { await cola; await C.query('rollback').catch(() => {}); await C.end(); }

  console.log('9 · Dos a la vez, con dos conexiones');
  const pool = new Pool({ connectionString: ENT.DBURL, max: 10 }), w = (t, p) => pool.query(t, p), w1 = async (t, p) => (await w(t, p)).rows[0], b = `pk-${RUN}`; let hecho = false; banco = 'si';
  const txR = async (f) => { const c = await pool.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); } };
  try {
    const DB2 = { db: () => pool, tx: txR, txAuditada: async (_a, f) => txR(f) }, PAS2 = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': DB2, 'next/headers': nextHeaders }, REF); let no = false;
    for (const m of ['cobrarFuera', 'cobrarDirecto']) { const real = PAS2.pasarela[m].bind(PAS2.pasarela); PAS2.pasarela[m] = async (x) => (no ? { ok: false, codigo: 'card_declined', mensaje: { es: 'no', en: 'no' } } : real(x)); }
    const PL = cargarApp('apps/web/lib/planes.ts', { ...STUBS, 'apps/web/lib/db.ts': DB2, 'apps/web/lib/pagos/pasarela.ts': PAS2 }, REF);
    const per = async (nom) => (await w1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Carrera', 'hzl', now(), true) returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(w1), nom])).id;
    const yo = await per('Clara'), du = await per('Dora'), PM = `pm_sim_visa_4242_${RUN}`, PM2 = `pm_sim_visa_4242_${randomBytes(4).toString('hex')}`; for (const x of [PM, PM2]) await w(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/39', false, true, 'active')`, [yo, x]);
    const dir = (await w1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '100 W Broad St', '18201', 'hzl') returning id`, [yo])).id; await w(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [yo, dir]);
    await w(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-HOGAR', 'Hogar en carrera', 'active', '{svc}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b]); hecho = true;
    await w(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [b, du]); await w(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
    for (let d = 0; d < 7; d++) await w(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","18:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
    // Un plan nuevo con su visita puesta para hoy: el cobro toca ya.
    const nuevo = async () => { const it = (await w1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan","en":"Plan"}', $2, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b, PRECIO])).id, r = await PL.empezarPlan(yo, { negocio: b, svc: it, fecha: (await PL.opcionesPlan(b, it)).dias[0].fechas[0], pm: PM, clave: id(), visto: { total: PRECIO } }, E); if (!r.ok) throw new Error(r.msg.es);
      const s = await w1(`select s.id::text, s.operation_id::text as op from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [r.numero]), v = await w1(`update operations set scheduled_at = ((now() at time zone 'America/New_York')::date + time '23:59:30') at time zone 'America/New_York' where kind = 'appointment' and details->>'plan' = $1 returning id::text`, [r.numero]); return { ...s, num: r.numero, v: v.id }; };
    const mira = async (p) => ({ filas: (await w(`select state as st from plan_months where plan_id = $1 order by month`, [p.id])).rows.map((x) => x.st), v: (await w1(`select status as st from operations where id = $1`, [p.v])).st, hechos: (await w1(`select count(*)::int as n from offsession_charges where kind = 'plan' and ref_id = $1 and status = 'done'`, [p.id])).n,
      pagos: (await w1(`select count(*) filter (where status = 'captured')::int as si, count(*) filter (where status = 'refunded')::int as dev from payments where operation_id = $1`, [p.op])), pm: (await w1(`select payment_method as pm, status as st, fail_count::int as f from plan_subscriptions where id = $1`, [p.id])) });
    const alta = async (f) => { try { return { r: await f() }; } catch (e) { return { lanzo: `${e.code ?? ''} ${e.message}` }; } }, esp = (ms) => new Promise((r) => setTimeout(r, ms)), barre = (p) => PL.barrerPlanes({ numero: p.num });
    const carrera = async (que, prepara, una, dos, bien) => { const mal = [];
      for (let i = 0; i < RONDAS; i++) { const p = await prepara(), ms = (i >> 1) * 12, [x, y] = await Promise.all([i % 2 ? esp(ms).then(() => alta(() => una(p))) : alta(() => una(p)), i % 2 ? alta(() => dos(p)) : esp(ms).then(() => alta(() => dos(p)))]); await barre(p); const z = await mira(p); if (x.lanzo || y.lanzo || !bien(z, x.r, y.r, p)) mal.push({ x, y, z }); }
      ok(!mal.length, `${que} (${RONDAS} rondas)`, mal.slice(0, 2)); };
    const quita = (p) => txR(async (c) => { await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [b]); await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancel_reason = 'user' where id = $1`, [p.v]); });
    await carrera('dos barridos: un cobro y un pago', nuevo, barre, barre, (z) => z.hechos === 1 && z.pagos.si === 1 && z.filas[0] === 'paid');
    await carrera('barrido y la persona quita la visita: o paga su mes, o no queda nada cobrado', nuevo, barre, quita, (z) => z.v === 'cancelled' && z.hechos <= 1 && ((z.pagos.si === 0 && z.filas[0] === 'skipped') || (z.pagos.si === 1 && z.filas[0] === 'paid')));
    await carrera('barrido y tarjeta nueva: un cobro', nuevo, barre, (p) => PL.planCliente(yo, p.num, 'tarjeta', PM2), (z) => z.hechos === 1 && z.pagos.si === 1 && z.filas[0] === 'paid');
    no = true; const conFallo = async () => { no = true; const p = await nuevo(); await barre(p); no = false; return p; };
    await carrera('después de un «no», tarjeta nueva y barrido: un cobro', conFallo, barre, (p) => PL.planCliente(yo, p.num, 'tarjeta', PM2), (z) => z.hechos === 1 && z.pagos.si === 1 && z.filas[0] === 'paid' && z.pm.f === 0);
    await carrera('barrido y cancelar el plan: o se cobra su visita, o vuelve entero, o nada', nuevo, barre, (p) => PL.planCliente(yo, p.num, 'cancelar'), (z) => z.pm.st === 'cancelled' && z.pagos.si <= 1 && (z.pagos.si === 1 ? z.filas[0] === 'paid' && z.v === 'confirmed' && !z.pagos.dev : z.pagos.dev ? z.pagos.dev === 1 && ['refunded', 'skipped'].includes(z.filas[0]) && z.v === 'cancelled' : z.filas[0] === 'skipped' && z.v === 'cancelled'));
    // HGR-35 y HGR-36 · Con la visita ya dada y su cobro por salir, ningún botón la deja sin cobrar ni la cobra dos veces; con la visita por dar, no se cobra una que ya no está.
    const dada = async () => { const p = await nuevo(); await w(`update operations set status = 'done', status_detail = 'done', done_at = now(), scheduled_at = now() - interval '1 minute' where id = $1`, [p.v]); return p; };
    for (const que of ['saltar', 'pausar', 'cancelar']) {
      await carrera(`la visita ya dada, barrido y «${que}»: su mes se cobra una vez y no vuelve`, dada, barre, (p) => PL.planCliente(yo, p.num, que), (z) => z.v === 'done' && z.hechos === 1 && z.pagos.si === 1 && z.pagos.dev === 0 && z.filas[0] === 'paid');
      if (que !== 'cancelar') await carrera(`la visita por dar, barrido y «${que}»: o sigue y se cobra, o se quita sin cobrar, o lo pagado pasa al mes siguiente`, nuevo, barre, (p) => PL.planCliente(yo, p.num, que), (z) => z.pagos.si <= 1 && z.pagos.dev === 0 && z.hechos === z.pagos.si && (z.v === 'confirmed' ? z.pagos.si === 1 && z.filas[0] === 'paid' : z.v === 'cancelled' && z.filas[0] === (z.pagos.si ? 'moved' : 'skipped')));
    }
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally {
    if (hecho) for (const t of [`update operations set status = 'cancelled', cancel_reason = 'plan' where business_id = $1 and status = 'confirmed'`, `update plan_subscriptions set status = 'cancelled' where business_id = $1`, `update queue_items set status = 'decided', decision = 'resuelta' where business_id = $1 and status = 'open'`, `update businesses set status = 'closed' where id = $1`]) await w(t, [b]).catch((e) => console.log(`  (al cerrar: ${e.message})`));
    await pool.end();
  }
  console.log(`\n${fallas ? '✗' : '✓'} ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
