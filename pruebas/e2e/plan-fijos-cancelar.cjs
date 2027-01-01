// 24 dic (dinero) · Cancelar un plan de meses fijos devuelve cada cobro cuya visita no se dio. El motor REAL (planes, plan-botones, cobros, disputas, el barrido) con un reloj propio, como plan-meses-botones.
//   1 después de la visita de julio · 2 sin ninguna dada · 3 recién dada · 4 en camino y en pocas horas · 5 una parte ya devuelta · 6 disputa · 7 pasó y nadie la marcó · 8 el negocio ya no está ·
//   9 lo que dice la cita · 11 el equipo frena el negocio por seguridad (A7) · 10 dos toques a la vez, con dos conexiones DE VERDAD (confirma con datos de prueba y los deja cerrados; lo demás se deshace).
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. Uso: node pruebas/e2e/plan-fijos-cancelar.cjs [rondas de 10]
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
  let corta = false; { const real = D.db; D.db = () => ({ ...real(), query: (t, p) => (corta && String(t).includes("o.details->>'segSub'") ? Promise.reject(new Error('se cortó')) : qa(t, p)) }); }
  const avisados = [];
  const avisos = new Proxy({ avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl, v) => { avisados.push({ b, tpl, v }); return true; } }, { get: (o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : o[k] ?? (async () => true)) });
  const nextHeaders = { cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Map([['host', 'pruebas.local']]) };
  const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D, 'next/headers': nextHeaders }, REF), P = PAS.pasarela;
  // El banco: 'si' (el simulador), 'no' (rechaza) o 'red' (no contesta). alCobrar: algo que pasa justo después de cobrar y antes de cerrar.
  let banco = 'si', alCobrar = null; const llaves = [];
  for (const m of ['cobrarFuera', 'cobrarDirecto']) { const real = P[m].bind(P); P[m] = async (x) => { llaves.push(x.idem); if (banco !== 'si') return { ok: false, codigo: banco === 'no' ? 'card_declined' : 'red', mensaje: { es: 'no', en: 'no' } }; const r = await real(x); if (alCobrar && r.ok) { const f = alCobrar; alCobrar = null; await f(r); } return r; }; }
  let mandadas = 0, topeDev = Infinity; { const real = P.devolver.bind(P); P.devolver = async (...a) => { if (mandadas >= topeDev) throw new Error('sin red'); mandadas++; return real(...a); }; }
  const recibos = new Proxy({}, { get: (_o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : async () => true) });
  const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/correo/recibos.ts': recibos, 'next/headers': nextHeaders };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS, REF), PRECIO = 14900;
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
    // Un plan de verdad, empezado el lunes 4 de enero de 2027: visitas el segundo lunes.
    const plan = async (x = {}) => { await pon(x.hoy ?? '2027-01-04 06:00'); const b = x.b ?? await negocio(), it = await servicio(b, x.vis), o = await PL.opcionesPlan(b, it), fecha = x.fecha ?? '2027-01-11';
      const r = await PL.empezarPlan(yo, { negocio: b, svc: it, fecha, pm: PM, clave: id(), visto: { total: PRECIO } }, E); if (!r.ok) throw new Error(r.msg.es);
      const s = await v1(`select s.id::text, s.operation_id::text as op from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [r.numero]), otros = (await q(`select id::text from plan_subscriptions where id <> $1`, [s.id])).rows.map((y) => y.id);
      const p = { num: r.numero, id: s.id, op: s.op, b, it, fecha,
        sub: () => v1(`select status as st, next_visit_on::text as visita, next_charge_on::text as cobro, fail_count::int as fallos, retry_on::text as otra, pause_reason as razon, month_check_at is not null as mirar from plan_subscriptions where id = $1`, [s.id]),
        filas: async () => (await q(`select to_char(month, 'YYYY-MM') || ' ' || state as f from plan_months where plan_id = $1 order by month`, [s.id])).rows.map((y) => y.f).join(' · '),
        visitas: async () => (await q(`select id::text, number as num, status as st, status_detail as sd, cancel_reason as razon, details as d, (scheduled_at at time zone 'America/New_York')::date::text as dia from operations where kind = 'appointment' and details->>'plan' = $1 order by operations.id`, [r.numero])).rows,
        pagos: async () => (await q(`select y.id::text, y.status as st, to_char(m.month, 'YYYY-MM') as mes, m.state as fila from payments y left join plan_months m on m.payment_id = y.id and m.state <> 'moved' where y.operation_id = $1 order by y.id`, [s.op])).rows,
        // El barrido, como en la vida real: solo si le toca.
        toca: async () => (await qa(PL.TOCA_PLAN, [otros, P.lados()])).rows.some((y) => y.id === s.id),
        barre: async (t) => { if (t) await pon(t); if (await p.toca()) { await PL.barrerPlanes({ numero: r.numero }); return true; } return false; },
        en: async (mes) => (await p.visitas()).filter((v) => v.d.mes === `${mes}-01` && v.st !== 'cancelled').pop(),
        dada: async (mes) => q(`update operations set status = 'done' where id = $1`, [(await p.en(mes)).id]),
        quita: async (mes, razon, repone) => { const v = await p.en(mes); await tx(async (c) => { await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [b]); await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancel_reason = $2 where id = $1`, [v.id, razon]); if (repone) await PL.reponerVisita(c, v.id, repone); }); },
        mueve: async (mes, f) => q(`update operations set scheduled_at = ($2::date + time '08:00') at time zone 'America/New_York' where id = $1`, [(await p.en(mes)).id, f]) };
      return p; };
    const N = (F, st = 'captured') => F.filter((x) => x.st === st).length, avisa = (p, tpl) => avisados.filter((a) => a.tpl === tpl && (a.b === p.b || a.u === yo)).length;

    const B = L('plan-botones'), CF = L('citas-flujo'), CN = L('citas-negocio'), CL = L('cambio-cita');
    const cx = (p, v) => CF.citaCliente(yo, v.num, 'cancelar', undefined, 'user', 0), hace = (v, que, visto) => B.visitaPlanCliente(yo, v.num, que, visto), boton = (p, que) => PL.planCliente(yo, p.num, que);
    const devs = async (p) => (await q(`select r.status as st, r.amount_cents as n, r.idem_key as k, r.payment_id::text as pago from refunds r join payments y on y.id = r.payment_id where y.operation_id = $1 order by r.id`, [p.op])).rows;
    const ficha = (num) => tx(async (c) => { await L('acceso-db').ponerAcceso(c, { usuario: yo }); return B.visitaDelPlan(c, num); });
    const hechaV = (v, sd = null) => q(`update operations set status = $2, status_detail = $3 where id = $1`, [v.id, sd ? 'confirmed' : 'done', sd]);
    const alertas = async (p, k) => (await q(`select subject_id as s from money_alerts where kind = $1 and business_id = $2`, [k, p.b])).rows.length;
    // 1 ene 2027 · El cobro y la visita SÍ pueden caer en meses distintos (una pagada que se mueve, un cobro que entra al reintentar). Lo que dice si está pagada es la fila de su mes, no las fechas.
    console.log('Fin de mes · Cada mes: el cobro y la visita a los dos lados del cambio de mes');
    { const p = await plan({ hoy: '2027-01-12 06:00', fecha: '2027-02-01' }); await p.barre('2027-01-31 23:30'); const antes = await p.pagos(), f0 = await p.filas();
      ok(!antes.length && f0 === '2027-02 open', 'visita el día 1: el 31 a las 11:30 PM de la ciudad (ya día 1 en UTC) todavía no se cobra', { antes, f0 });
      await p.barre('2027-02-01 00:10'); const ya = await p.pagos(); ok(ya.length === 1 && ya[0].mes === '2027-02' && ya[0].fila === 'paid', 'y a las 12:10 AM del día 1 se cobra, para el mes de esa visita', ya); }
    for (const que of ['saltar', 'pausar', 'cancelar']) { const p = await plan({ hoy: '2027-01-12 06:00', fecha: '2027-01-28' }); await p.barre('2027-01-28 06:00'); const v = (await p.visitas())[0], c0 = await p.pagos();
      const pr = await CN.proponerHora(p.b, v.num, { i: 4, m: 480 }, yo), ac = await CF.citaCliente(yo, v.num, 'aceptar'), w = (await p.visitas())[0];
      ok(c0.length === 1 && c0[0].mes === '2027-01' && pr.ok && ac.ok && w.dia === '2027-02-01' && w.d.mes === '2027-01-01', `«${que}»: cobrada el 28 de enero, pasa al 1 de febrero y sigue siendo la visita de enero`, { c0, pr, ac, dia: w.dia, mes: w.d.mes });
      await p.barre('2027-01-31 23:30'); const r = await boton(p, que), t = (await p.visitas()).find((x) => x.num === v.num), d1 = await devs(p); await p.barre('2027-02-25 06:00'); const c1 = await p.pagos(), f = await p.filas();
      if (que === 'cancelar') ok(r.ok && t.st === 'cancelled' && c1.length === 1 && d1.length === 1 && d1[0].n === PRECIO && f.startsWith('2027-01 refunded'), '«cancelar» el 31: lo pagado vuelve entero, una vez, y no se cobra más', { r, c1, d1, f });
      else ok(r.ok && t.st === 'cancelled' && c1.length === 1 && c1[0].mes === '2027-02' && c1[0].fila === 'paid' && !d1.length && f.startsWith('2027-01 moved · 2027-02 paid'), `«${que}» el 31: lo pagado pasa a la visita de febrero, que no se cobra otra vez`, { r, c1, d1, f }); }
    // Un plan vendido antes del registro por mes (sin filas): su visita no se mueve, así que el cobro de su mes y su día siguen juntos. Pagada, con ningún botón se queda la persona sin la visita.
    const VC = L('visitas-cambio');
    for (const que of ['saltar', 'pausar', 'cancelar']) { const p = await plan({ hoy: '2027-01-12 06:00', fecha: '2027-01-28' }); await require('../lib/plan-sin-meses.cjs')(q, p.num); await p.barre('2027-01-28 06:00'); const v = (await p.visitas())[0], c0 = await p.pagos();
      const pr = await CN.proponerHora(p.b, v.num, { i: 4, m: 480 }, yo), cl = await VC.cambiarVisita(yo, p.b, v.num, { i: 4, m: 480 }), fj = await B.cambiarFija(yo, v.num, '2027-02-01', 480), w = (await p.visitas())[0]; ok(!pr.ok && !cl.ok && !fj.ok && w.dia === '2027-01-28', `sin registro por mes: ni el negocio ni la persona pasan la visita pagada al mes siguiente`, { pr, cl, fj, dia: w.dia });
      const r = await boton(p, que), t = (await p.visitas()).find((x) => x.num === v.num), c1 = await p.pagos(), d1 = await devs(p); ok(r.ok && c0.length === 1 && c1.length === 1 && t.st === 'confirmed' && !d1.length, `sin registro por mes, «${que}»: la visita pagada sigue en pie, con un solo cobro`, { r, st: t.st, c1, d1 }); }
    { const p = await plan({ hoy: '2027-01-12 06:00', fecha: '2027-01-28' }); banco = 'no'; await p.barre('2027-01-28 06:00'); const v = (await p.visitas())[0]; await hechaV(v); const s0 = await p.sub(); banco = 'si';
      for (let d = 29; d <= 31; d++) { banco = 'no'; await p.barre(`2027-01-${d} 06:00`); } banco = 'si'; for (let d = 1; d <= 8 && !(await p.pagos()).some((x) => x.st === 'captured'); d++) await p.barre(`2027-02-0${d} 06:00`);
      const c = (await p.pagos()).filter((x) => x.st === 'captured'), f = await p.filas(); ok(s0.fallos === 1 && c.length === 1 && c[0].mes === '2027-01' && f.includes('2027-01 paid') && !f.includes('2027-02 paid'), 'el banco rechaza en enero y el cobro entra en febrero: paga enero, y febrero sigue sin cobrarse', { s0, c, f }); }
    console.log('HGR-59 · Contratar cuando la próxima visita está a meses');
    const J = JSON.stringify;
    { const b0 = await negocio(), it = await servicio(b0, [4, 10]), mensual = await servicio(b0, null), entre = (a, z) => Math.round((Date.parse(z) - Date.parse(a)) / 864e5);
      for (const [hoy, mes] of [['2027-01-04', '2027-04'], ['2027-06-07', '2027-10'], ['2027-11-02', '2028-04'], ['2027-04-29', '2027-10']]) {
        await pon(`${hoy} 06:00`); const o = await PL.opcionesPlan(b0, it), F = o.dias.flatMap((d) => d.fechas); ok(o.dias.length === 6 && F.length === 18 && F.every((f) => f.startsWith(mes)), `el ${hoy}: tres fechas de cada día, todas en ${mes}`, o.dias);
        const m = (await PL.opcionesPlan(b0, mensual)).dias.flatMap((d) => d.fechas); ok(m.length === 18 && m.every((f) => entre(hoy, f) < 60), 'el de cada mes sigue ofreciendo solo los próximos 60 días', m); }
      await pon('2027-01-04 06:00'); await q(`insert into special_hours (business_id, date_from, date_to, kind, closed, status) values ($1, '2027-04-05', '2027-04-05', 'holiday', true, 'active'), ($1, '2027-06-01', '2027-06-01', 'holiday', true, 'active')`, [b0]);
      const lunes = (await PL.opcionesPlan(b0, it)).dias.find((d) => d.dow === 1).fechas; ok(J(lunes) === J(['2027-04-12', '2027-04-19', '2027-04-26']), 'un día cerrado a tres meses no se ofrece', lunes);
      const con = (fecha) => PL.empezarPlan(yo, { negocio: b0, svc: it, fecha, pm: PM, clave: id(), visto: { total: PRECIO } }, E), mal = await con('2027-04-05'), r = await con('2027-04-12'); ok(!mal.ok && r.ok, 'y se contrata con la primera visita en abril', { mal, r });
      const s = await v1(`select s.id::text, s.first_visit_on::text as v, s.next_charge_on::text as c, o.id::text as op from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [r.numero]), V = (await q(`select id::text, number as num, member_id::text as mid from operations where kind = 'appointment' and details->>'plan' = $1`, [r.numero])).rows;
      await PL.barrerPlanes({ numero: r.numero }); const antes = (await q(`select 1 from payments where operation_id = $1`, [s.op])).rows.length; ok(s.v === '2027-04-12' && s.c === '2027-04-12' && V.length === 1 && antes === 0, 'una sola visita, y no se cobra nada hasta ese día', { s, V, antes });
      // El negocio propone un día antes del primer cobro. En meses fijos no puede (se mueve en su hoja, que no adelanta el cobro); en el de cada mes sí, y el cobro va con la visita: uno, ni antes ni dos veces.
      const CN = L('citas-negocio'), CF = L('citas-flujo'), hoyDe = async (n) => (await v1(`select (scheduled_at at time zone 'America/New_York')::date::text as d, status as st from operations where number = $1`, [n]));
      await pon('2027-04-01 06:00'); const pf = await CN.proponerHora(b0, V[0].num, { i: 8, m: 480 }, yo), af = await CF.citaCliente(yo, V[0].num, 'aceptar'), qf = await hoyDe(V[0].num); ok(!pf.ok && !af.ok && qf.d === '2027-04-12' && qf.st === 'confirmed', 'meses fijos: el negocio no la adelanta a su primer cobro y la visita sigue en su día', { pf, af, qf });
      for (const barre of [true, false]) { await pon('2027-01-04 06:00'); const bm = await negocio(), im = await servicio(bm, null), rm = await PL.empezarPlan(yo, { negocio: bm, svc: im, fecha: '2027-01-11', pm: PM, clave: id(), visto: { total: PRECIO } }, E); if (!rm.ok) throw new Error(rm.msg.es);
        const sm = await v1(`select s.id::text, o.id::text as op from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [rm.numero]), vm = (await v1(`select number as num from operations where kind = 'appointment' and details->>'plan' = $1`, [rm.numero])).num;
        const cobros = async () => (await q(`select amount_cents::int as n, refunded_cents::int as r from payments where operation_id = $1`, [sm.op])).rows, q2 = barre ? 'cobrada su día' : 'cancelada antes de cobrarse';
        const pm = await CN.proponerHora(bm, vm, { i: 3, m: 480 }, yo), am = await CF.citaCliente(yo, vm, 'aceptar'), qm = await hoyDe(vm); await PL.barrerPlanes({ numero: rm.numero }); ok(pm.ok && am.ok && qm.d === '2027-01-07' && !(await cobros()).length, `cada mes, ${q2}: propone, la persona acepta, pasa al día 7 y todavía no se cobra`, { pm, am, qm });
        await pon('2027-01-07 12:00'); if (barre) await PL.barrerPlanes({ numero: rm.numero }); await q(`update operations set status = 'done', status_detail = 'done' where number = $1`, [vm]); const xm = await PL.planCliente(yo, rm.numero, 'cancelar');
        for (const t of ['2027-01-08 08:00', '2027-01-11 08:00', '2027-02-08 08:00']) { await pon(t); await PL.barrerPlanes({ numero: rm.numero }); await PL.barrerPlanes({}); } const cm = await cobros(); ok(xm.ok && cm.length === 1 && cm[0].n === PRECIO && !cm[0].r, `cada mes, ${q2}: la visita dada se cobra una sola vez y no vuelve`, { xm, cm }); }
      await pon('2027-01-04 06:00');
      // Mover esa visita: 60 días después de su fecha, sin los cerrados ni las horas ocupadas de más adelante.
      const B0 = L('plan-botones'); await q(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, pay_mode, confirmed_at, client_key) values ('C-9' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2, $3::uuid, 'confirmed', '2027-06-02 08:00'::timestamp at time zone 'America/New_York', 600, '{"rubro":"hogar","svc":{"es":"Otra","en":"Other"}}', 0, 0, 'none', now(), gen_random_uuid())`, [b0, yo, V[0].mid]);
      const D = await B0.diasFija(yo, V[0].num), libre = (f) => D.dias?.find((x) => x.ymd === f)?.sl.some((h) => h.free) ?? null; ok(D.ok && D.hasta === '2027-06-11' && D.dias[0].ymd === '2027-04-12' && D.dias.at(-1).ymd === '2027-06-11', 'moverla: desde el día de su primer cobro, que todavía no se hizo, hasta 60 después de su fecha', D.ok ? [D.dias[0].ymd, D.dias.at(-1).ymd, D.hasta] : D);
      ok(libre('2027-05-31') === true && libre('2027-06-01') === false && libre('2027-06-02') === false && libre('2027-06-03') === true, 'ni el día cerrado ni el ya ocupado, aunque estén a cinco meses', ['2027-05-31', '2027-06-01', '2027-06-02', '2027-06-03'].map(libre));
      const m0 = await B0.cambiarFija(yo, V[0].num, '2027-04-09', 480), m1 = await B0.cambiarFija(yo, V[0].num, '2027-06-02', 480), m2 = await B0.cambiarFija(yo, V[0].num, '2027-06-12', 480), m3 = await B0.cambiarFija(yo, V[0].num, '2027-06-03', 480); ok(!m0.ok && !m1.ok && !m2.ok && m3.ok, 'antes del primer cobro no, a la ocupada no, después del plazo no, a una libre sí', { m0, m1, m2, m3 });
      const sig = await v1(`select next_visit_on::text as n from plan_subscriptions where id = $1`, [s.id]); ok(sig.n === '2027-10-11', 'y la siguiente sigue siendo la de octubre', sig);
      // Con un cobro ya hecho sí se adelanta, hasta 60 días antes.
      await q(`update plan_subscriptions set charges_ok = 1 where id = $1`, [s.id]); const Dc = await B0.diasFija(yo, V[0].num); ok(Dc.ok && Dc.dias[0].ymd === '2027-02-11', 'con un cobro hecho, también de 60 días antes', Dc.ok ? Dc.dias[0].ymd : Dc); await q(`update plan_subscriptions set charges_ok = 0 where id = $1`, [s.id]);
      // Por ninguna pantalla se llega aquí hoy; si una visita quedó dada antes del primer cobro (movida antes de este tope): al cancelar, el equipo se entera una vez y no se cobra solo. Sin visita dada, no hay alerta.
      const al = async (x) => (await q(`select amount_cents as n from money_alerts where kind = 'served_unbilled' and subject_id like 'plan:' || $1 || ':%'`, [x])).rows;
      await q(`update operations set scheduled_at = '2027-02-11 08:00'::timestamp at time zone 'America/New_York', status = 'done' where id = $1`, [V[0].id]); await pon('2027-02-12 09:00'); const x1 = await PL.planCliente(yo, r.numero, 'cancelar'), a1 = await al(s.id); await PL.planCliente(yo, r.numero, 'cancelar');
      ok(x1.ok && a1.length === 1 && Number(a1[0].n) === PRECIO && (await al(s.id)).length === 1 && !(await q(`select 1 from payments where operation_id = $1`, [s.op])).rows.length, 'visita dada y ningún cobro: al cancelar queda una alerta para el equipo de dinero', { x1, a1 });
      await pon('2027-01-04 06:00'); const r2 = await con('2027-04-19'), s2 = await v1(`select s.id::text from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [r2.numero]), x2 = await PL.planCliente(yo, r2.numero, 'cancelar'); ok(r2.ok && x2.ok && !(await al(s2.id)).length, 'cancelar sin visita dada ni cobro: nada que devolver y ninguna alerta', { r2, x2 });
      const L1 = await PL.diasParaReponer(conexion(), { biz: b0, hoy: '2027-01-04', next: null }, '2027-05-25'); ok(!L1.includes('2027-06-01') && L1[0] === '2027-06-08' && L1.length === 7, 'reponer una visita lejana tampoco cae en un día cerrado', L1);
      const cerrado = await negocio(); await q(`update business_hours set open = false where business_id = $1`, [cerrado]); const oc = await PL.opcionesPlan(cerrado, await servicio(cerrado, [4, 10])); ok(!!oc && oc.dias.length === 0, 'sin ningún día abierto: el plan sale sin días y la pantalla lo dice', oc); }

    // Un plan con visitas en enero y julio de 2027 (el segundo lunes): la primera visita, 11 de enero; se cobra cada mes.
    const V4 = '2027-01-11', V10 = '2027-07-12', meses = async (p, L5) => { for (const m of L5) { await pon(`${m}-13 08:00`); await PL.barrerPlanes({ numero: p.num }); } };
    const nuevo = async () => { const p = await plan({ vis: [1, 7] }); p.v = (await p.visitas())[0]; return p; }, cobra = async (p) => { await pon(`${p.v.dia} 00:05`); await PL.barrerPlanes({ numero: p.num }); };
    const dela = async (p, dia0) => (await p.visitas()).find((x) => (x.d.reponeDe ?? x.d.dia0 ?? x.dia) === dia0), vista = async (p) => (await PL.planVista(yo, p.num)).alCancelar, vis = async (p) => (await p.visitas()).map((x) => `${x.dia} ${x.st}/${x.sd ?? ''}`);
    const mide = async (p) => { const a = await vista(p), n0 = avisados.length, c0 = (await p.pagos()).length, r = await boton(p, 'cancelar'), r2 = await boton(p, 'cancelar'); return { a, r, r2, c0, D: await devs(p), al: await alertas(p, 'refund_stuck'), T: avisados.slice(n0).map((x) => x.tpl), V: await vis(p), st: (await p.sub()).st }; };
    const llaves1 = (p, D) => D.every((x) => x.k === `plan-cx-${p.id}-${x.pago}`) && new Set(D.map((x) => x.pago)).size === D.length;

    console.log('1 · Después de la visita de julio, con tres cobros más');
    { const p = await nuevo(); ok(p.v.dia === V4, 'la primera visita es el 11 de enero', p.v.dia); await cobra(p); await hechaV(p.v); await meses(p, ['2027-02', '2027-03', '2027-04', '2027-05', '2027-06']); await pon(`${V10} 07:00`); await PL.barrerPlanes({ numero: p.num }); const w = await dela(p, V10); ok(!!w, 'julio tiene su visita', await vis(p)); if (w) await hechaV(w); await meses(p, ['2027-07', '2027-08', '2027-09', '2027-10']); await pon('2027-10-20 12:00');
      const n = (await p.pagos()).length, x = await mide(p), y = 3 * PRECIO; ok(n === 10 && x.r.ok && !x.r2.ok && x.D.length === 3 && x.D.reduce((s, d) => s + d.n, 0) === y && x.D.every((d) => d.st === 'done') && llaves1(p, x.D), 'vuelven los tres de después, enteros, y ninguno más', { n, ...x });
      ok(/447/.test(x.a?.es) && /447/.test(x.a?.en) && /447/.test(x.r.dinero?.es) && x.T.filter((t) => t === 'plan_cancelado_dev').length === 1 && !x.al, 'el monto se dice antes, al terminar y en el aviso; sin alerta', x); }

    console.log('2 · Sin ninguna visita dada');
    { const p = await nuevo(); await pon('2027-01-08 12:00'); await q(`update operations set scheduled_at = '2027-03-08 08:00 America/New_York' where id = $1`, [p.v.id]); await meses(p, ['2027-01', '2027-02']); await pon('2027-02-20 12:00'); const x = await mide(p); ok(x.c0 === 2 && x.D.length === 2 && /298/.test(x.a?.es) && /298/.test(x.r.dinero?.es) && x.V.every((v) => /cancelled/.test(v)) && !x.al, 'movida a marzo, dos cobros: vuelven los dos y la visita se quita', x); }

    console.log('3 · Recién dada');
    { const p = await nuevo(); await cobra(p); await hechaV(p.v); await pon(`${V4} 20:00`); const x = await mide(p); ok(x.c0 === 1 && x.r.ok && !x.D.length && x.a === null && !x.r.dinero && !x.al && x.T.includes('plan_cancelado'), 'no vuelve nada y no se promete', x); }

    console.log('4 · En camino, trabajando y en pocas horas');
    for (const como of ['road', 'work', null]) { const p = await nuevo(); await cobra(p); await pon(`${V4} 07:00`); if (como) await hechaV(p.v, como); const x = await mide(p); ok(x.c0 === 1 && x.r.ok && !x.D.length && !x.al && /sigue en pie/.test(x.a?.es) && /still stands/.test(x.a?.en) && /sigue en pie/.test(x.r.dicho?.es) && x.V.some((v) => v.startsWith(`${V4} confirmed`)), `${como ?? 'en pocas horas'}: sigue en pie, no vuelve, y se dice antes y después`, x); }

    console.log('5 · Una parte ya devuelta');
    { const p = await nuevo(); await cobra(p); await hechaV(p.v); await meses(p, ['2027-02', '2027-03']); const y = (await p.pagos()).at(-1); await tx(async (c) => { await L('acceso-db').ponerAcceso(c, { sistema: 'cobros' }); const r = await L('cobros').anotarDevolucionPago(c, { paymentId: y.id, centavos: 4900, por: 'admin', actorId: null, motivo: 'prueba', idem: `pf-${RUN}`, nadieMira: true }); if (!r.ok) throw new Error(r.msg.es); }); await L('cobros').ejecutarDevolucionPago((await v1(`select id::text from refunds where idem_key = $1`, [`pf-${RUN}`])).id, { nadieMira: true });
      await pon('2027-03-20 12:00'); const x = await mide(p), N1 = x.D.filter((d) => d.k.startsWith('plan-cx-')).map((d) => d.n).sort((a, b) => a - b); ok(N1.join() === `10000,${PRECIO}` && /249/.test(x.a?.es) && /249/.test(x.r.dinero?.es) && !x.al, 'vuelve el resto de ese y entero el otro', x); }

    // Una parte va en camino por otra devolución: decide el equipo, pero solo por lo que queda.
    { const p = await nuevo(); await cobra(p); await hechaV(p.v); await meses(p, ['2027-02']); const y = (await p.pagos()).at(-1); await tx(async (c) => { await L('acceso-db').ponerAcceso(c, { sistema: 'cobros' }); const r = await L('cobros').anotarDevolucionPago(c, { paymentId: y.id, centavos: 10000, por: 'admin', actorId: null, motivo: 'prueba', idem: `pc-${RUN}`, nadieMira: true }); if (!r.ok) throw new Error(r.msg.es); });
      await pon('2027-02-20 12:00'); const x = await mide(p), n = (await v1(`select amount_cents::int as n from money_alerts where kind = 'refund_stuck' and business_id = $1`, [p.b]))?.n; ok(!x.D.some((d) => d.k.startsWith('plan-cx-')) && x.al === 1 && n === PRECIO - 10000 && /\$49\b/.test(x.a?.es) && /\$49\b/.test(x.r.dinero?.es) && !/149/.test(x.a?.es), 'una parte va en camino: el equipo revisa solo el resto, y así se dice', { x, n }); }

    console.log('6 · Un cobro en disputa');
    { const p = await nuevo(); await cobra(p); await hechaV(p.v); await meses(p, ['2027-02', '2027-03']); const y = (await p.pagos()).at(-1); await DI.registrarDisputa({ stripeId: `dp_sim_${RUN}_f`, pi: (await v1(`select stripe_payment_intent as pi from payments where id = $1`, [y.id])).pi, amount: PRECIO, reason: 'fraudulent', dueBy: null, status: 'needs_response', simulated: true }); await pon('2027-03-20 12:00');
      const x = await mide(p); ok(x.D.length === 1 && x.D[0].pago !== y.id && x.al === 1 && /149/.test(x.a?.es) && /revisa si te toca/.test(x.a?.es) && /revisa si te toca/.test(x.r.dinero?.es) && /reviewing/.test(x.r.dinero?.en), 'vuelve el otro; el de la disputa lo revisa el equipo, con su alerta, y se dice', x); }

    console.log('7 · Pasó y nadie la marcó');
    { const p = await nuevo(); await cobra(p); await pon(`${V4} 21:00`); const x = await mide(p); ok(x.c0 === 1 && !x.D.length && x.al === 1 && /revisa si te toca/.test(x.a?.es) && /revisa si te toca/.test(x.r.dinero?.es) && x.V.some((v) => v.startsWith(`${V4} confirmed`)), 'no vuelve sola: decide el equipo, y se dice', x); }

    console.log('8 · El negocio ya no está');
    const seVa = (p) => q(`update businesses set status = 'suspended' where id = $1`, [p.b]);
    { const p = await nuevo(); await cobra(p); await hechaV(p.v); await meses(p, ['2027-02', '2027-03']); await seVa(p); await pon('2027-03-20 12:00'); const x = await mide(p); ok(x.D.length === 2 && /298/.test(x.r.dinero?.es) && !x.al && (await alertas(p, 'plan_visit_lost')) === 0, 'vuelven los dos, no solo el último', x); }
    { const p = await nuevo(); await cobra(p); await pon(`${V4} 07:00`); await seVa(p); const x = await mide(p); ok(x.D.length === 1 && x.V.every((v) => /cancelled/.test(v)), 'en pocas horas y sin el negocio: vuelve', x); }
    { const p = await nuevo(); await cobra(p); await seVa(p); await pon(`${V4} 21:00`); const u = [await PL.visitaSinMarcar(p.v.id)]; const x = await mide(p); await pon('2027-02-01 08:00'); u.push(await PL.visitaSinMarcar(p.v.id), await PL.visitaSinMarcar(p.v.id)); ok(!x.D.length && x.al === 1 && !(await devs(p)).length && (await alertas(p, 'refund_stuck')) === 1, 'nadie la marcó: una sola alerta y el barrido no la decide otra vez', { u, x }); }
    { const p = await nuevo(); await cobra(p); await seVa(p); await pon(`${V4} 21:00`); await PL.visitaSinMarcar(p.v.id); await pon('2027-02-01 08:00'); const u = await PL.visitaSinMarcar(p.v.id), x = await mide(p); ok(u === 'devuelta' && x.D.length === 1 && x.r.ok && !x.al, 'ya la había devuelto el barrido: cancelar no devuelve dos veces', { u, x }); }

    console.log('9 · Lo que dice la cita');
    { const p = await nuevo(); await pon('2027-01-08 12:00'); await q(`update operations set scheduled_at = '2027-03-08 08:00 America/New_York' where id = $1`, [p.v.id]); await meses(p, ['2027-01', '2027-02']); const a = (await ficha(p.v.num)).fijo; await boton(p, 'cancelar'); const b = (await ficha(p.v.num)).fijo; ok(a?.cobrado === PRECIO && a.devuelto === 0 && b?.cobrado === PRECIO && b.devuelto === PRECIO, 'la visita quitada sabe cuánto se cobró para ella y cuánto volvió (el de después paga la de julio)', { a, b }); }
    { const p = await nuevo(); await cobra(p); await hechaV(p.v); await meses(p, ['2027-02']); const a = (await ficha(p.v.num)).fijo; ok(a?.cobrado === PRECIO && a.devuelto === 0, 'la dada cuenta solo su cobro, no los de después', a); }

    console.log('11 · El equipo frena el negocio por seguridad');
    const frena = (p) => q(`update businesses set status = 'hidden', hidden_cause = 'seguridad' where id = $1`, [p.b]), FN = L('frenar-negocio');
    const listo = async (p) => !!(await v1(`select details ? 'segAt' as x from operations where id = $1`, [p.op])).x, suma = (D) => D.reduce((s, d) => s + d.n, 0);
    const corre = async (p) => { const a0 = avisados.length, previo = await PL.previoPlanesSeguridad(p.b); await frena(p); const r = await PL.cancelarPlanSeguridad(p.id), r2 = await PL.cancelarPlanSeguridad(p.id); return { previo, r, r2, D: await devs(p), T: avisados.slice(a0).filter((x) => x.tpl === 'seg_cx'), al: await alertas(p, 'refund_stuck'), pl: await alertas(p, 'plan_visit_lost'), V: await vis(p), st: (await p.sub()).st, fin: await listo(p) }; };
    // Tres cobros (enero, febrero y marzo) y la visita, movida a abril, sin dar.
    const tres = async () => { const p = await nuevo(); await pon('2027-01-08 12:00'); await q(`update operations set scheduled_at = '2027-04-12 08:00 America/New_York' where id = $1`, [p.v.id]); await meses(p, ['2027-01', '2027-02', '2027-03']); await pon('2027-03-20 12:00'); return p; };
    { const p = await tres(), x = await corre(p); ok((await p.pagos()).length === 3 && x.previo === 3 * PRECIO && x.r && !x.r2 && x.D.length === 3 && suma(x.D) === x.previo && x.D.every((d) => d.st === 'done') && llaves1(p, x.D) && x.T.length === 1 && /447/.test(x.T[0].v.dinero.es) && /447/.test(x.T[0].v.dinero.en) && !x.al && !x.pl && x.fin && x.st === 'cancelled' && x.V.every((v) => /cancelled/.test(v)), 'tres cobros sin visita dada: vuelven los tres, el previo y el aviso dicen lo mismo, y la visita se quita', x); }
    { const p = await nuevo(); await cobra(p); await hechaV(p.v); await meses(p, ['2027-02', '2027-03']); await pon('2027-03-20 12:00'); const y0 = (await p.pagos())[0].id, x = await corre(p); ok(x.previo === 2 * PRECIO && x.D.length === 2 && suma(x.D) === x.previo && !x.D.some((d) => d.pago === y0) && /298/.test(x.T[0]?.v.dinero.es) && !x.al && x.fin, 'tras una dada: vuelven los de después y no el suyo', x); }
    { const p = await tres(), y = (await p.pagos()).at(-1); await DI.registrarDisputa({ stripeId: `dp_sim_${RUN}_s`, pi: (await v1(`select stripe_payment_intent as pi from payments where id = $1`, [y.id])).pi, amount: PRECIO, reason: 'fraudulent', dueBy: null, status: 'needs_response', simulated: true });
      const x = await corre(p), t = x.T[0]?.v.dinero; ok(x.previo === 2 * PRECIO && x.D.length === 2 && !x.D.some((d) => d.pago === y.id) && x.al === 1 && /298/.test(t?.es) && /revisa si te toca la devolución de \$149/.test(t?.es) && /reviewing/.test(t?.en) && x.fin, 'uno en disputa: vuelven dos, el otro lo revisa el equipo con su alerta, y el aviso dice las dos cosas', x); }
    { const p = await nuevo(); await cobra(p); await pon(`${V4} 21:00`); const x = await corre(p); ok(x.previo === 0 && !x.D.length && x.al === 1 && /revisa si te toca/.test(x.T[0]?.v.dinero.es) && x.fin, 'pasó y nadie la marcó: nada vuelve solo, una alerta, y se dice', x); }
    // Se corta entre anotar y mandar: quedan anotadas las tres y el barrido las manda, una vez cada una.
    { const p = await tres(); corta = true; const x = await corre(p); corta = false; ok(x.r && x.D.length === 3 && x.D.every((d) => d.st === 'pending') && !x.T.length && !x.fin, 'se corta antes de mandar: las tres quedan anotadas', x);
      const m0 = mandadas, a0 = avisados.length; for (let i = 0; i < 2; i++) await FN.barrerFrenados().catch((e) => console.log(`  (barrido: ${e.message})`)); const D2 = await devs(p), T = avisados.slice(a0).filter((y) => y.tpl === 'seg_cx' && y.v.numero === p.num); ok(D2.length === 3 && D2.every((d) => d.st === 'done') && mandadas - m0 === 3 && T.length === 1 && /447/.test(T[0].v.dinero.es) && (await listo(p)), 'el barrido manda las tres, sin repetir ninguna, y avisa una vez con el total', { D2, n: mandadas - m0, T }); }
    { const p = await tres(), m0 = mandadas; topeDev = mandadas + 1; const x = await corre(p); topeDev = Infinity; const t = x.T[0]?.v.dinero.es ?? ''; ok(x.D.length === 3 && x.D.filter((d) => d.st === 'done').length === 1 && !x.fin && /devolvimos \$149/.test(t) && /298[^.]*\.?\d* a tu tarjeta va en camino/.test(t), 'solo sale una: el aviso dice lo que salió y lo que va en camino', x);
      await PL.terminarPlanSeguridad(p.op); await PL.terminarPlanSeguridad(p.op); const D2 = await devs(p); ok(D2.length === 3 && D2.every((d) => d.st === 'done') && mandadas - m0 === 3 && (await listo(p)), 'las otras dos salen después, una vez cada una', { D2, n: mandadas - m0 }); }
    { const p = await plan(); p.v = (await p.visitas())[0]; await cobra(p); await hechaV(p.v); await pon("2027-01-20 08:00"); await PL.barrerPlanes({ numero: p.num }); await pon("2027-02-08 00:05"); await PL.barrerPlanes({ numero: p.num }); const x = await corre(p), y = (await p.pagos()).at(-1); ok(x.D.length === 1 && x.previo === PRECIO && x.previo === suma(x.D) && x.D.every((d) => d.pago === y.id && d.st === 'done') && !(await v1(`select details ? 'segCobros' as x from operations where id = $1`, [p.op])).x && x.fin, 'un plan de cada mes sigue igual: lo último pagado que no se dio', x); }
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally { await cola; await C.query('rollback').catch(() => {}); await C.end(); }

  console.log('10 · Dos a la vez, con dos conexiones');
  const RONDAS = Number(process.argv[2]) || 8, pool = new Pool({ connectionString: ENT.DBURL, max: 10 }), w = (t, p) => pool.query(t, p), w1 = async (t, p) => (await w(t, p)).rows[0], b = `pf-${RUN}`; let hecho = false; banco = 'si';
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
    // Un plan de meses fijos con su primer cobro hecho y su visita en cinco días.
    const nuevo = async () => { const m = new Date().getUTCMonth() + 1, it = (await w1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan","en":"Plan"}', $2, 'plan', $3::jsonb, true, 'live') returning id::text`, [b, PRECIO, JSON.stringify({ fr: 'mes', vis: [m, ((m + 5) % 12) + 1].sort((x, y) => x - y) })])).id, r = await PL.empezarPlan(yo, { negocio: b, svc: it, fecha: (await PL.opcionesPlan(b, it)).dias[0].fechas[0], pm: PM, clave: id(), visto: { total: PRECIO } }, E); if (!r.ok) throw new Error(r.msg.es);
      const s = await w1(`update plan_subscriptions s set next_charge_on = (now() at time zone 'America/New_York')::date from operations o where o.id = s.operation_id and o.number = $1 returning s.id::text, s.operation_id::text as op`, [r.numero]); await PL.barrerPlanes({ numero: r.numero });
      await w(`update operations set scheduled_at = ((now() at time zone 'America/New_York')::date + 5 + time '10:00') at time zone 'America/New_York' where kind = 'appointment' and details->>'plan' = $1 and status = 'confirmed'`, [r.numero]); return { ...s, num: r.numero }; };
    const mal = [], esp = (ms) => new Promise((r) => setTimeout(r, ms)), va = async (p) => { try { return await PL.planCliente(yo, p.num, 'cancelar'); } catch (e) { return { lanzo: `${e.code ?? ''} ${e.message}` }; } };
    for (let i = 0; i < RONDAS; i++) { const p = await nuevo(), ms = (i >> 1) * 12, L2 = await Promise.all([va(p), esp(ms).then(() => va(p))]), z = await w1(`select count(*)::int as pagos, coalesce(sum(refunded_cents), 0)::int as dev, (select count(*)::int from refunds r join payments x on x.id = r.payment_id where x.operation_id = $1) as n from payments where operation_id = $1`, [p.op]);
      if (L2.some((x) => x.lanzo) || L2.filter((x) => x.ok).length !== 1 || z.pagos !== 1 || z.n !== 1 || z.dev !== PRECIO) mal.push({ L2, z }); }
    ok(!mal.length, `dos toques de «Cancelar el plan»: uno entra y una sola devolución (${RONDAS} rondas)`, mal.slice(0, 2));
    // A7 · El equipo frena el negocio: dos llamadas a la vez, o una con la persona que cancela.
    const mal7 = [], fre = async (p) => { try { return { ok: await PL.cancelarPlanSeguridad(p.id) }; } catch (e) { return { lanzo: `${e.code ?? ''} ${e.message}` }; } };
    for (let i = 0; i < RONDAS; i++) { await w(`update businesses set status = 'active', hidden_cause = null where id = $1`, [b]); const p = await nuevo(); await w(`update businesses set status = 'hidden', hidden_cause = 'seguridad' where id = $1`, [b]); const ms = (i >> 1) * 12, L2 = await Promise.all([fre(p), esp(ms).then(() => (i % 2 ? va(p) : fre(p)))]); await Promise.all([PL.terminarPlanSeguridad(p.op), PL.terminarPlanSeguridad(p.op)]);
      const z = await w1(`select count(*)::int as pagos, coalesce(sum(refunded_cents), 0)::int as dev, (select count(*)::int from refunds r join payments x on x.id = r.payment_id where x.operation_id = $1) as n from payments where operation_id = $1`, [p.op]); if (L2.some((x) => x.lanzo) || L2.filter((x) => x.ok).length !== 1 || z.pagos !== 1 || z.n !== 1 || z.dev !== PRECIO) mal7.push({ i, L2, z }); }
    ok(!mal7.length, `el equipo frena dos veces a la vez, o a la vez que la persona cancela: uno entra y una sola devolución (${RONDAS} rondas)`, mal7.slice(0, 2));
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally {
    if (hecho) for (const t of [`update operations set status = 'cancelled', cancel_reason = 'plan' where business_id = $1 and status = 'confirmed'`, `update plan_subscriptions set status = 'cancelled' where business_id = $1`, `update queue_items set status = 'decided', decision = 'resuelta' where business_id = $1 and status = 'open'`, `update businesses set status = 'closed' where id = $1`]) await w(t, [b]).catch((e) => console.log(`  (al cerrar: ${e.message})`));
    await pool.end();
  }
  console.log(`\n${fallas ? '✗' : '✓'} ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
