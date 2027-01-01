// 24 dic (HGR-3; permisos y dinero) · «Que vuelva sin cargo» sobre una visita de plan YA HECHA: al aceptar nace UNA visita de garantía de $0, fuera del plan. Las funciones REALES (ayuda-cita,
// garantia-plan, planes, citas-flujo, citas-negocio, visitas-cambio, la acción de la pantalla y Colas), con un reloj propio (como plan-ayuda-devuelve).
//   1 aceptar la pone a los 7 días y el mes, la próxima visita y el cobro no cambian · 2 plan en pausa y cancelado · 3 aceptada antes sin visita: el botón · 4 el negocio la cancela: el botón otra vez ·
//   5 solo la dueña, solo con el «sí» · 6 ese día no se puede: la siguiente; pasó el tiempo; el negocio no recibe · 7 cambiar de día, «No había nadie», cerrar y cancelar · 8 el equipo desde Colas ·
//   9 lo que ven la persona y el negocio · 10 dos toques a la vez, con dos conexiones DE VERDAD
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. 10 confirma, con datos de prueba que deja cerrados.
// Uso: node pruebas/e2e/plan-garantia.cjs [rondas de 10]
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

    const AY = L('ayuda-cita'), CO = L('cobros'), K = await persona('Karla'), aud = [];
    const duena = async (b) => (await q(`select user_id::text as id from business_members where business_id = $1 and kind = 'owner'`, [b])).rows[0].id; // E-6 · los pasos los marca alguien del negocio
    const colas = { exigirCola: async () => null, colasVisibles: () => ['sop'] }, ADM = { staff: async () => ({ id: K, cities: [], roles: ['admin'], puede: () => true }), auditar: async (_c, x) => { aud.push(x); } };
    const COLAS = cargarApp('apps/web/app/admin/acciones-colas.ts', { ...STUBS, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin-colas.ts': colas, 'apps/web/lib/admin.ts': ADM }, REF);
    // S-141 · La pantalla manda la versión que enseñó: aquí, la de antes de cada toque.
    const vio = async (caso) => (await v1(`select extract(epoch from h.updated_at)::text as v from help_requests h join queue_items q on h.id::text = q.subject_id where q.id = $1::bigint`, [caso]))?.v ?? null;
    const ACO = { ...COLAS, decidirSop: async (caso, texto, monto, clave) => COLAS.decidirSop(caso, texto, monto, clave, null, null, await vio(caso)), reponerSop: async (caso, texto) => COLAS.reponerSop(caso, texto, await vio(caso)) };
    const T = 'Quedó mal hecho y dejaron todo sucio.', Y = 'Tienes razón, disculpa.', dinero = (n) => `$${(n / 100).toFixed(2)}`;
    // Un plan con enero cobrado (o no) y su visita dada el mismo día; la solicitud, pedida. La hora queda en el 12 de enero.
    const cierra = (vid) => q(`update operations set status = 'done', status_detail = 'done', done_at = now(), updated_at = now() where id = $1`, [vid]);
    const con = async (x = {}) => { const p = await plan(x); if (x.cobra !== false) await p.barre('2027-01-11 00:05'); await pon('2027-01-11 12:00'); const v = x.vis ? (await p.visitas())[0] : await p.en('2027-01'); await cierra(v.id); if (x.cobra !== false) await p.barre('2027-01-12 00:05'); await pon('2027-01-12 09:00'); return { ...p, v }; };
    const pide = async (p, w = 'rev') => { await q(`update help_requests set created_at = created_at - interval '2 days' where user_id = $1`, [yo]); const r = await AY.pedirAyudaCita(yo, p.v.num, { reason: 'otro', body: T, wants: w }); if (!r.ok) throw new Error(r.msg.es); await q(`update help_requests set created_at = now(), respond_by = now() + interval '24 hours' where operation_id = $1`, [p.v.id]); return r; }; // la hora la pone la base al nacer: aquí, la del reloj
    const dice = (p, decision, monto = null) => AY.responderAyudaCita(p.b, p.v.num, { decision, texto: Y, monto, clave: id() }, p.du ?? K, true);
    const sol = (p) => v1(`select h.id::text, h.status as st, h.decision as d, h.offer_cents as o, h.refunded_cents as dev, h.escalated_by as por from help_requests h where h.operation_id = $1`, [p.v.id]);
    const devs = async (p) => (await q(`select r.amount_cents as n, r.status as st, r.idem_key as k from refunds r join payments y on y.id = r.payment_id where y.operation_id = $1 order by r.id`, [p.op])).rows;
    const cobro = (p) => v1(`select id::text, status as st, refunded_cents as dev, amount_cents as n from payments where operation_id = $1 and kind = 'plan' order by payments.id limit 1`, [p.op]);
    const caso = async (p) => (await v1(`select q.id::text from queue_items q join help_requests h on h.id::text = q.subject_id and q.subject_kind = 'help_request' where h.operation_id = $1 and q.status = 'open'`, [p.v.id]))?.id;
    const disputa = async (p) => { const y = await cobro(p); const s = `dp_${randomBytes(6).toString('hex')}`; const r = await v1(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status) values ($1, $2, $3, $4, 'hzl', $5, 'needs_response') returning id::text`, [s, y.id, p.op, p.b, PRECIO]); return r.id; };
    const suCita = (z, p) => z.v && JSON.stringify(z.v).includes(p.v.num);

    const NE = L('citas-negocio'), FL = L('citas-flujo'), VC = L('visitas-cambio'); let quien = yo, mismo = true;
    const ACC = cargarApp('apps/web/app/(app)/cita/[num]/ayuda/acciones.ts', { ...STUBS, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => mismo, yo: async () => (quien ? { id: quien } : null) } }, REF);
    // Las visitas de garantía de una visita, con todo lo que tienen.
    const gars = async (p) => (await q(`select o.id::text, o.number as num, o.status as st, o.status_detail as sd, o.pay_mode as pm, o.total_cents as t, o.deposit_cents as dep, o.free_quota_month as cupo, o.details as d, (o.scheduled_at at time zone 'America/New_York')::date::text as dia, to_char(o.scheduled_at at time zone 'America/New_York', 'HH24:MI') as hm,
        (select count(*)::int from operation_lines l where l.operation_id = o.id and l.line_total_cents = 0) as lineas, (select count(*)::int from payments y where y.operation_id = o.id) as pagos, h.warranty_op_id = o.id as suya from operations o left join help_requests h on h.number = o.details->>'warr' where o.details->>'garantiaDe' = $1 order by o.id`, [p.v.num])).rows;
    const foto = async (p) => JSON.stringify({ s: await p.sub(), f: await p.filas(), v: (await p.visitas()).map((x) => [x.num, x.st, x.dia, x.d]), y: await p.pagos() });
    const hm = async (n) => (await v1(`select to_char(scheduled_at at time zone 'America/New_York', 'HH24:MI') as h from operations where number = $1`, [n])).h, boton = (p) => ACC.ayudaCitaGarantia(p.v.num);
    const acepta = async (p) => { await pide(p, 'corr'); avisados.length = 0; return dice(p, 'ok'); }, vista = (p) => AY.ayudaDeCita(yo, p.v.num);
    // Aceptada como antes del arreglo: el «sí» guardado y ninguna visita.
    const vieja = async (p) => { await pide(p, 'corr'); await q(`update help_requests set status = 'answered', decision = 'ok', reply = 'Volvemos.', reply_at = now(), reply_by = $2 where operation_id = $1`, [p.v.id, K]); };

    console.log('1 · Aceptar pone la visita sin cargo, a los 7 días, y el plan no se mueve');
    { const p = await con(), antes = await foto(p), r = await acepta(p), G = await gars(p), g = G[0];
      ok(r.ok && G.length === 1 && g.st === 'confirmed' && g.dia === '2027-01-18' && g.hm === await hm(p.v.num) && g.suya, 'nace una, confirmada, el 18 de enero a la misma hora', { r, G });
      ok(/18 de enero/.test(r.mensaje?.es ?? '') && /January 18/.test(r.mensaje?.en ?? '') && r.mensaje.es.includes(g.num), 'el negocio lee la fecha en su respuesta', r);
      ok(g.pm === 'none' && g.t === 0 && g.dep === 0 && g.pagos === 0 && g.lineas === 1 && g.cupo === null, 'de $0, sin pago, con su línea en $0 y sin gastar el tope del mes', g);
      const det = (await p.visitas())[0].d; ok(/^H-/.test(g.d.warr) && g.d.garantiaDe === p.v.num && !['plan', 'mes', 'repone', 'reponeDe', 'reponePor', 'fija'].some((k) => k in g.d) && JSON.stringify(g.d.casa) === JSON.stringify(det.casa) && g.d.svcId === det.svcId && g.d.acceso === det.acceso, 'dice de cuál viene, con su casa, acceso y servicio, y no es del plan', g.d);
      ok(await foto(p) === antes, 'el mes, la próxima visita, las visitas y los cobros quedan igual');
      const A = avisados.filter((z) => z.u === yo); ok(A.some((z) => z.tpl === 'cita_ok' && z.v.dia.es === '18 ene') && A.filter((z) => z.tpl === 'cita_ok').length === 1, 'la persona recibe la fecha una vez', avisados.map((z) => [z.tpl, z.v?.dia]));
      for (const t of ['2027-01-19 00:05', '2027-02-08 00:05', '2027-02-08 09:00', '2027-02-09 00:05']) { await pon(t); await PL.barrerPlanes({ numero: p.num }); }
      const F = await p.pagos(), G2 = await gars(p); ok(F.length === 2 && F.filter((z) => z.mes === '2027-01').length === 1 && F.filter((z) => z.mes === '2027-02').length === 1, 'enero no se cobra otra vez y febrero se cobra una', F);
      ok(G2.length === 1 && G2[0].st === 'confirmed' && G2[0].dia === '2027-01-18', 'el barrido de los planes no la toca', G2); }
    { const p = await con({ vis: [1, 7] }), antes = await foto(p), r = await acepta(p), G = await gars(p); ok(r.ok && G.length === 1 && !G[0].d.fija && await foto(p) === antes, 'en un plan de meses fijos, igual', { r, G }); }

    console.log('2 · Con el plan en pausa o cancelado');
    for (const [que, st] of [['pausar', 'paused'], ['cancelar', 'cancelled']]) { const p = await con(), x = await PL.planCliente(yo, p.num, que), antes = await foto(p), r = await acepta(p), G = await gars(p);
      ok(x.ok && (await p.sub()).st === st && r.ok && G.length === 1 && G[0].st === 'confirmed' && G[0].dia === '2027-01-18' && await foto(p) === antes, `${st}: se pone igual y el plan no cambia`, { x, r, G }); }
    { const p = await con(); await acepta(p); const x = await PL.planCliente(yo, p.num, 'cancelar'), G = await gars(p); ok(x.ok && G[0].st === 'confirmed', 'cancelar el plan después no la quita', { x, G }); }

    console.log('3 · Aceptada antes, sin visita: el botón la pone');
    { const p = await con(); await vieja(p); const V = await vista(p); ok(V.garantia?.plan === true && !V.garantia.usada && V.garantia.dia === null, 'la ayuda ofrece ponerla', V.garantia);
      avisados.length = 0; const r = await boton(p), G = await gars(p), V2 = await vista(p); ok(r.ok && /18 de enero/.test(r.mensaje.es) && /January 18/.test(r.mensaje.en) && G.length === 1 && G[0].suya, 'la pone y dice la fecha', { r, G });
      ok(V2.garantia.usada === G[0].num && V2.garantia.dia === '2027-01-18', 'y la ayuda la enseña', V2.garantia);
      ok(avisados.filter((z) => z.u === yo && z.tpl === 'cita_ok').length === 1 && avisados.filter((z) => z.b === p.b && z.tpl === 'biz_cita_ok' && /sin cargo/.test(z.v.servicio.es) && /free visit/.test(z.v.servicio.en)).length === 1, 'un aviso a cada uno', avisados.map((z) => z.tpl));
      avisados.length = 0; const r2 = await boton(p); ok(r2.ok && r2.mensaje.es === r.mensaje.es && (await gars(p)).length === 1 && !avisados.length, 'otro toque: la misma, sin otro aviso', r2);
      await AY.citaAyudaCliente(yo, p.v.num, 'entendido', id()); ok((await vista(p)).garantia?.usada === G[0].num, 'tras «Entendido» sigue a la vista'); }
    { const p = await con(); await vieja(p); await pon('2027-03-20 09:00'); const r = await boton(p), G = await gars(p); ok(r.ok && G[0].dia > '2027-03-20' && new Date(`${G[0].dia}T12:00:00Z`).getUTCDay() === 1, 'dos meses después: el primer lunes que sirve, nunca en el pasado', { r, G }); }

    console.log('4 · El negocio la cancela: otra vez el botón');
    { const p = await con(); await acepta(p); const g = (await gars(p))[0], x = await NE.cancelarCitaNegocio(p.b, g.num, 'Se dañó la camioneta', K, true), V = await vista(p);
      ok(x.ok && !V.garantia.usada && V.garantia.dia === null, 'se puede volver a poner', { x, g: V.garantia }); const r = await boton(p), G = await gars(p); ok(r.ok && G.length === 2 && G.filter((z) => z.st === 'confirmed').length === 1 && G[1].suya, 'queda una viva, la nueva', G); }
    { const p = await con(); await acepta(p); const g = (await gars(p))[0], x = await FL.citaCliente(yo, g.num, 'cancelar', undefined, 'user', 0), r = await boton(p); ok(x.ok && (await gars(p)).filter((z) => z.st === 'confirmed').length === 0, 'la que cancela la persona ya se usó, como toda garantía', { x, r }); }

    console.log('5 · Solo la dueña, solo con el «sí»');
    { const p = await con(), otra = await persona('Ajena'); await vieja(p); quien = otra; const a = await boton(p); quien = null; const b2 = await boton(p); quien = yo; mismo = false; const c2 = await boton(p); mismo = true;
      ok(!a.ok && !b2.ok && !c2.ok && !(await gars(p)).length, 'otra persona, sin sesión o desde otro sitio: no', { a, b2, c2 }); }
    { const p = await con(); await pide(p, 'corr'); const a = await boton(p); await dice(p, 'no'); const b2 = await boton(p); ok(!a.ok && !b2.ok && !(await gars(p)).length, 'sin respuesta o con un «no»: no', { a, b2 }); }
    { const p = await con(); await pide(p, 'rev'); await dice(p, 'ok', '20'); const a = await boton(p); ok(!a.ok && !(await gars(p)).length && (await vista(p)).garantia === null, 'pidió dinero y se lo devolvieron: no', a); }
    { const p = await con(); await pide(p, 'corr'); await dice(p, 'no'); await q(`update help_requests set status = 'resolved', closed_by = 'admin', resolved_at = now(), resolution = 'No procede.' where operation_id = $1`, [p.v.id]); const a = await boton(p); ok(!a.ok && !(await gars(p)).length && (await vista(p)).garantia === null, 'el equipo la cerró sin darla: no', a); }

    console.log('6 · Si ese día no se puede');
    const cierraDias = (b, d, h) => q(`insert into special_hours (business_id, kind, label, date_from, date_to, closed) values ($1, 'scheduled', '{"es":"Cerrado","en":"Closed"}', $2::date, $3::date, true)`, [b, d, h]);
    { const p = await con(); await cierraDias(p.b, '2027-01-18', '2027-01-18'); const r = await acepta(p), G = await gars(p); ok(r.ok && G[0].dia === '2027-01-25', 'cerrado el 18: el 25', { r, G }); }
    { const p = await con(); await cierraDias(p.b, '2027-01-18', '2027-02-01'); const r = await acepta(p), G = await gars(p); ok(r.ok && (await p.sub()).visita === '2027-02-08' && G[0].dia === '2027-02-15', 'el 8 de febrero es la de su plan: el 15', { r, G, s: await p.sub() }); }
    { const p = await con(); await cierraDias(p.b, '2027-01-18', '2027-06-30'); const r = await acepta(p), s = await sol(p), V = await vista(p); ok(r.ok && s.st === 'answered' && s.d === 'ok' && !(await gars(p)).length && /No se pudo poner la fecha/.test(r.mensaje.es) && /could not be set/.test(r.mensaje.en) && !V.garantia.usada, 'sin día en 8 semanas: el «sí» queda y se dice', { r, s });
      const a = await boton(p); ok(!a.ok && /Todavía no se pudo/.test(a.msg.es), 'el botón también dice la verdad', a); await q(`delete from special_hours where business_id = $1`, [p.b]); const b2 = await boton(p); ok(b2.ok && (await gars(p)).length === 1, 'y la pone cuando se puede', b2); }
    { const p = await con(); await pide(p, 'corr'); await q(`update businesses set status = 'hidden' where id = $1`, [p.b]); const r = await dice(p, 'ok'); ok(r.ok && (await sol(p)).d === 'ok' && !(await gars(p)).length && /No se pudo poner/.test(r.mensaje.es), 'el negocio no recibe nada nuevo: el «sí» queda guardado', r);
      await q(`update businesses set status = 'active' where id = $1`, [p.b]); const b2 = await boton(p); ok(b2.ok && (await gars(p)).length === 1, 'cuando vuelve a recibir, el botón la pone', b2); }

    console.log('7 · Lo que ya se hace con una visita de garantía');
    { const p = await con(); await acepta(p); await q(`update businesses set modules_on = '{svc,citas}' where id = $1`, [p.b]); const g = (await gars(p))[0], h = await VC.horasCambio(yo, p.b, g.num, 8), libre = h?.sl?.find((z) => z.free) ?? h?.sl?.[0], r = libre ? await VC.cambiarVisita(yo, p.b, g.num, { i: 8, m: libre.m }) : null, G = await gars(p); ok(!!r?.ok, 'la persona cambia el día', { h, r, G }); }
    const llega = () => pon('2027-01-18 10:10');
    { const p = await con(); await acepta(p); const g = (await gars(p))[0], antes = await foto(p); await llega(); const c0 = await FL.citaPaso(p.b, g.num, 'camino', await duena(p.b)), c1 = await FL.citaPaso(p.b, g.num, 'llegue', await duena(p.b)); await pon('2027-01-18 10:45'); const c2 = await FL.citaPaso(p.b, g.num, 'nadie', await duena(p.b)), G = await gars(p); ok(G.length === 1 && G[0].st === 'done' && G[0].sd === 'noshow' && await foto(p) === antes, '«No había nadie»: se cierra y no nace otra ni cambia el plan', { c0, c1, c2, G }); }
    { const p = await con(); await acepta(p); const g = (await gars(p))[0], antes = await foto(p); await llega(); const R = []; for (const k of ['camino', 'llegue', 'empezar', 'listo', 'entregado']) R.push([k, await FL.citaPaso(p.b, g.num, k, await duena(p.b))]); const G = await gars(p); ok(G[0].st === 'done' && G[0].pagos === 0 && G[0].t === 0 && await foto(p) === antes, 'se cierra en $0, sin cobro', { R, G }); }

    console.log('8 · La decide el equipo desde Colas');
    const alEquipo = async (p) => { await pide(p, 'corr'); await dice(p, 'no'); await AY.citaAyudaCliente(yo, p.v.num, 'revisar', id()); return caso(p); };
    { const p = await con(), antes = await foto(p), k = await alEquipo(p); { const z = await COLAS.reponerSop(k, 'Revisamos tu visita: vuelven sin cargo.', '1'); ok(!z.ok && /cambió mientras/.test(JSON.stringify(z)) && !(await gars(p)).length, 'con una versión vieja de la solicitud, el equipo no pone nada', z); } avisados.length = 0; aud.length = 0; const r = await ACO.reponerSop(k, 'Revisamos tu visita: vuelven sin cargo.'), G = await gars(p), s = await sol(p);
      ok(r.ok && s.st === 'resolved' && G.length === 1 && G[0].dia === '2027-01-18' && G[0].suya && await foto(p) === antes, 'el caso se cierra y la visita queda puesta', { r, s, G });
      ok(aud.length === 1 && avisados.some((z) => z.u === yo && z.tpl === 'cita_ok') && avisados.some((z) => z.b === p.b && z.tpl === 'biz_ayuda_decidida' && /18 de enero/.test(z.v.decision.es)), 'con su auditoría y un aviso a cada uno con la fecha', avisados.map((z) => z.tpl));
      ok(!(await ACO.reponerSop(k, 'Otra vez.')).ok && (await gars(p)).length === 1, 'una sola vez'); ok((await vista(p)).garantia?.usada === G[0].num, 'la persona la ve');
      await NE.cancelarCitaNegocio(p.b, G[0].num, 'Se dañó la camioneta', K, true); const b2 = await boton(p); ok(b2.ok && (await gars(p)).filter((z) => z.st === 'confirmed').length === 1, 'si el negocio la cancela, la persona la pone otra vez', b2); }
    { const p = await con(), k = await alEquipo(p); await cierraDias(p.b, '2027-01-18', '2027-06-30'); const r = await ACO.reponerSop(k, 'Revisamos tu visita: vuelven sin cargo.'); const z = await v1(`select status as st, resolution as res, closed_by as por, resolved_at as t from help_requests where operation_id = $1`, [p.v.id]);
      ok(!r.ok && z.st === 'escalated' && !z.res && z.por !== 'admin' && !z.t && await caso(p) === k && !(await gars(p)).length, 'sin día: la ayuda y el caso siguen abiertos, nada a medias, y se lo dice', { r, z }); }

    console.log('9 · Pedida a media visita y ampliada después');
    { const p = await con(); await vieja(p); await q(`update help_requests set created_at = created_at - interval '3 days' where operation_id = $1`, [p.v.id]); const x = await AY.pedirAyudaCita(yo, p.v.num, { reason: 'otro', body: T, wants: 'corr' }), a = await boton(p), r = await dice(p, 'ok'), G = await gars(p); ok(x.ok && !a.ok && r.ok && G.length === 1, 'ampliada: el «sí» de antes no la pone, el nuevo sí', { x, a, r, G }); }

    console.log('9b · Con el tope de la persona lleno (topePersona de verdad)');
    const TP = L('tope-persona'), tope = (u, b, garantia) => tx(async (c) => TP.topePersona(c, u, { id: b, name: 'Hogar' }, 'appointment', garantia === undefined ? {} : { garantia }));
    // La cuenta del día de este negocio, llena con citas canceladas (las enviadas cuentan en cualquier estado).
    const llena = async (u, b) => { for (let k = 0; k < 20; k++) await q(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, sent_at, duration_min, details, subtotal_cents, total_cents, pay_mode, cancelled_at, client_key, is_test) values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', $1, $2, 'cancelled', now() + interval '3 days', now(), 60, '{}'::jsonb, 0, 0, 'none', now(), gen_random_uuid(), true)`, [b, u]); };
    { const p = await con(); await vieja(p); await llena(yo, p.b); const h = await sol(p), otra = await persona('Olga'), b2 = await negocio(); await llena(otra, p.b); await llena(yo, b2);
      ok(!!(await tope(yo, p.b)), 'el tope está lleno'); ok(await tope(yo, p.b, h.id) === null, 'la ayuda con su «sí» no cuenta');
      ok(!!(await tope(otra, p.b, h.id)), 'con la ayuda de otra persona, cuenta'); ok(!!(await tope(yo, b2, h.id)), 'con la de otro negocio, cuenta');
      ok(!!(await tope(yo, p.b, '999999999999')) && !!(await tope(yo, p.b, 'x')) && !!(await tope(yo, p.b, '')), 'con una ayuda que no existe, cuenta');
      const r = await boton(p), G = await gars(p); ok(r.ok && G.length === 1 && G[0].st === 'confirmed', 'y la visita sin cargo se pone', { r, G }); ok(!!(await tope(yo, p.b, h.id)), 'con una visita viva ya puesta, cuenta'); }
    { const p = await con(); await pide(p, 'corr'); await llena(yo, p.b); const h = await sol(p), a = await tope(yo, p.b, h.id); await dice(p, 'no'); const b2 = await tope(yo, p.b, h.id); ok(!!a && !!b2, 'sin respuesta o con un «no», cuenta', { a, b2 });
      await AY.citaAyudaCliente(yo, p.v.num, 'revisar', id()); ok(!!(await tope(yo, p.b, h.id)), 'en revisión del equipo, cuenta'); const r = await ACO.reponerSop(await caso(p), 'Revisamos tu visita: vuelven sin cargo.'); ok(r.ok && (await gars(p)).length === 1, 'y cuando el equipo dice que sí, se pone', r); }
    { const p = await con(); await pide(p, 'corr'); await dice(p, 'no'); await AY.citaAyudaCliente(yo, p.v.num, 'revisar', id()); await llena(yo, p.b); await q(`update help_requests set status = 'resolved', closed_by = 'admin', resolution = 'Hablamos con el negocio.', resolved_at = now() - interval '1 minute' where operation_id = $1`, [p.v.id]);
      const h = await sol(p), a = await tope(yo, p.b, h.id), b2 = await boton(p); ok(!!a && !b2.ok && !(await gars(p)).length, 'un caso que el equipo cerró con solo un mensaje no exime ni pone la visita', { a, b2 }); }
    { const p = await con(); await pide(p, 'corr'); await llena(yo, p.b); const r = await dice(p, 'ok'); ok(r.ok && (await gars(p)).length === 1, 'el negocio acepta: se pone', r); }
    { const p = await con(); await pide(p, 'rev'); await dice(p, 'ok', '20'); await llena(yo, p.b); ok(!!(await tope(yo, p.b, (await sol(p)).id)), 'un «sí» a devolver dinero no la exime'); }
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally { await cola; await C.query('rollback').catch(() => {}); await C.end(); }

  console.log('10 · Dos toques a la vez, con dos conexiones');
  const pool = new Pool({ connectionString: ENT.DBURL, max: 10 }), w = (t, p) => pool.query(t, p), w1 = async (t, p) => (await w(t, p)).rows[0], b = `pa-${RUN}`; let hecho = false; banco = 'si';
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
    const AY = cargarApp('apps/web/lib/ayuda-cita.ts', { ...STUBS, 'apps/web/lib/db.ts': DB2, 'apps/web/lib/pagos/pasarela.ts': PAS2 }, REF), GP = cargarApp('apps/web/lib/garantia-plan.ts', { ...STUBS, 'apps/web/lib/db.ts': DB2, 'apps/web/lib/pagos/pasarela.ts': PAS2 }, REF), T = 'Quedó mal hecho y dejaron todo sucio.';
    const alta = async (f) => { try { return { r: await f() }; } catch (e) { return { lanzo: `${e.code ?? ''} ${e.message}` }; } }, esp = (ms) => new Promise((r) => setTimeout(r, ms));
    const listo = async (aceptada) => { const p = await nuevo(); await w(`update operations set status = 'done', status_detail = 'done', done_at = now() where id = $1`, [p.v]); p.c = (await w1(`select number as n from operations where id = $1`, [p.v])).n; await w(`update help_requests set created_at = created_at - interval '2 days' where user_id = $1`, [yo]);
      const a = await AY.pedirAyudaCita(yo, p.c, { reason: 'otro', body: T, wants: 'corr' }); if (!a.ok) throw new Error(a.msg.es); if (aceptada) await w(`update help_requests set status = 'answered', decision = 'ok', reply = 'Volvemos.', reply_at = now(), reply_by = $2 where operation_id = $1`, [p.v, du]); return p; };
    const si = (p) => AY.responderAyudaCita(b, p.c, { decision: 'ok', texto: 'Volvemos sin cargo.', monto: null, clave: id() }, du, true), boton = (p) => GP.ponerGarantiaCliente(yo, p.c);
    const carrera = async (que, aceptada, una, dos, bien) => { const mal = [];
      for (let i = 0; i < RONDAS; i++) { const p = await listo(aceptada), ms = (i >> 1) * 6, [x, y] = await Promise.all([alta(() => una(p)), esp(ms).then(() => alta(() => dos(p)))]), z = (await w1(`select count(*)::int as n from operations where details->>'garantiaDe' = $1`, [p.c])).n; if (x.lanzo || y.lanzo || z !== 1 || !bien(x.r, y.r)) mal.push({ x, y, z }); }
      ok(!mal.length, `${que} (${RONDAS} rondas)`, mal.slice(0, 2)); };
    await carrera('la persona toca dos veces: una visita, y las dos dicen la misma fecha', true, boton, boton, (x, y) => x.ok && y.ok && x.mensaje.es === y.mensaje.es);
    await carrera('el negocio acepta y la persona toca el botón: una', false, si, boton, (x) => x.ok);
    await carrera('el negocio acepta dos veces: una', false, si, si, (x, y) => (x.ok ? 1 : 0) + (y.ok ? 1 : 0) === 1);
    await carrera('la persona la pone y cancela el plan: una, y nadie se traba', true, boton, (p) => PL.planCliente(yo, p.num, 'cancelar'), (x) => x.ok);
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally {
    if (hecho) for (const t of [`update operations set status = 'cancelled', cancel_reason = 'plan' where business_id = $1 and status = 'confirmed'`, `update plan_subscriptions set status = 'cancelled' where business_id = $1`, `update queue_items set status = 'decided', decision = 'resuelta' where business_id = $1 and status = 'open'`, `update businesses set status = 'closed' where id = $1`]) await w(t, [b]).catch((e) => console.log(`  (al cerrar: ${e.message})`));
    await pool.end();
  }
  console.log(`\n${fallas ? '✗' : '✓'} ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
