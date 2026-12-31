// 24 dic (S-111; dinero) · La ayuda de una visita de plan YA DADA devuelve lo cobrado de verdad por su mes. Las funciones REALES (lib/ayuda-cita, lib/planes, lib/cobros, acciones-colas), con
// el simulador del banco y un reloj propio (como plan-meses-cambio).
//   1 una parte y 2 todo: vuelve a la tarjeta, una vez, con sus avisos; el mes sigue pagado o queda devuelto, no se cobra otra vez y el siguiente se cobra una sola vez · 3 disputa y otra
//   devolución en camino · 4 sin nada cobrado · 5 tras el «sí» sin dinero o el «no», el equipo ve y devuelve · 6 la propuesta que acepta la persona · 7 la repuesta es del mes de la original ·
//   8 meses fijos y sin registro por mes; si no es seguro, decide el equipo · 9 dos toques a la vez, con dos conexiones DE VERDAD
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. 9 confirma, con datos de prueba que deja cerrados.
// Uso: node pruebas/e2e/plan-ayuda-devuelve.cjs [rondas de 9]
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
  // Las devoluciones: qué contesta el banco a cada cobro ('no' = la rechaza, 'red' = no contesta, 'pierde' = la hace y se pierde su respuesta); lo demás, el simulador.
  const niega = new Map(), pedidas = []; { const real = P.devolver.bind(P); P.devolver = async (pi, n2, llave, o) => { pedidas.push({ pi, n: n2, llave }); const x = niega.get(pi); if (x === 'pierde') await real(pi, n2, llave, o); return x ? { ok: false, codigo: x === 'no' ? 'refund_declined' : 'red' } : real(pi, n2, llave, o); }; }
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
    const colas = { exigirCola: async () => null, colasVisibles: () => ['sop', 'plan'], casoSoloAdmin: () => false }, ADM = { staff: async () => ({ id: K, cities: [], roles: ['admin'], puede: () => true }), auditar: async (_c, x) => { aud.push(x); } };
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

    console.log('1 · El negocio devuelve una parte');
    { const p = await con(), antes = await AY.ayudaDeCita(yo, p.v.num); await pide(p); const a = await AY.ayudaCitaPanel(p.b, p.v.num);
      ok(antes.devolvible === PRECIO && antes.mes?.que === 'cobrado' && antes.mes.cobrado === PRECIO && !JSON.stringify(antes.mes).includes('pago'), 'antes de pedirla, la persona ve lo cobrado por ese mes', antes.mes);
      ok(a.devolvible === PRECIO && a.mes.queda === PRECIO && /4242/.test(a.tarjeta ?? ''), 'antes de aceptar, el negocio ve lo cobrado y la tarjeta', { d: a.devolvible, m: a.mes, t: a.tarjeta });
      avisados.length = 0; const r = await dice(p, 'ok', '50'), s = await sol(p), D = await devs(p), y = await cobro(p);
      ok(r.ok && r.mensaje.es.includes('$50') && s.st === 'answered' && s.o === 5000 && s.dev === 5000 && D.length === 1 && D[0].n === 5000 && D[0].st === 'done' && y.st === 'partially_refunded' && y.dev === 5000, 'vuelven $50 del cobro de ese mes, una vez', { r, s, D, y });
      ok(/^2027-01 paid/.test(await p.filas()), 'el mes sigue pagado', await p.filas());
      const U = avisados.filter((z) => z.u === yo && z.tpl === 'pay_refund'), B = avisados.filter((z) => z.b === p.b && z.tpl === 'biz_ayuda_devuelto');
      ok(U.length === 1 && U[0].v.monto === '$50' && B.length === 1 && B[0].v.monto.es === '$50' && B[0].v.monto.sin?.es === 'fondos' && suCita(B[0], p), 'su aviso a los dos, con lo que volvió; a quien no ve Cobros, sin la cifra', avisados.map((z) => [z.tpl, z.v?.monto]));
      const r2 = await dice(p, 'ok', '50'); ok(!r2.ok && (await devs(p)).length === 1, 'otro toque: nada más', r2);
      const V = await AY.ayudaDeCita(yo, p.v.num); ok(V.a.offer === 5000 && V.devolvible === PRECIO - 5000 && V.pideRevision === false, 'la persona ve $50, y tras un «sí» que devolvió no hay revisión', { o: V.a.offer, d: V.devolvible });
      ok(!(await AY.citaAyudaCliente(yo, p.v.num, 'revisar', id())).ok, 'ni por la acción'); }

    console.log('2 · El negocio devuelve todo');
    { const p = await con(); await pide(p); const r = await dice(p, 'ok'), y = await cobro(p), D = await devs(p);
      ok(r.ok && y.st === 'refunded' && y.dev === PRECIO && D.length === 1 && /^2027-01 refunded/.test(await p.filas()), 'vuelve entero y el mes queda devuelto', { r, y, D, f: await p.filas() });
      for (const t of ['2027-01-13 00:05', '2027-01-20 00:05', '2027-02-07 00:05']) { await pon(t); await PL.barrerPlanes({ numero: p.num }); }
      ok((await p.pagos()).length === 1, 'enero no se cobra otra vez');
      for (const t of ['2027-02-08 00:05', '2027-02-08 09:00', '2027-02-09 00:05']) { await pon(t); await PL.barrerPlanes({ numero: p.num }); }
      const F = await p.pagos(); ok(F.length === 2 && N(F) === 1 && F.find((z) => z.st === 'captured').mes === '2027-02' && /2027-01 refunded · 2027-02 paid/.test(await p.filas()), 'febrero se cobra una sola vez', F); }
    { const p = await con(); await pide(p); await dice(p, 'ok', '50'); for (const t of ['2027-02-08 00:05', '2027-02-08 09:00', '2027-02-09 00:05']) { await pon(t); await PL.barrerPlanes({ numero: p.num }); }
      const F = await p.pagos(); ok(F.length === 2 && F.filter((z) => z.mes === '2027-02').length === 1 && F.filter((z) => z.mes === '2027-01').length === 1, 'y tras devolver una parte, también', F); }
    { const p = await con(); await pide(p); const r = await AY.responderAyudaCita(p.b, p.v.num, { decision: 'ok', texto: Y, monto: null, clave: id() }, K, false); ok(!r.ok && !(await devs(p)).length && (await sol(p)).st === 'open', 'quien no puede cobrar en el negocio no devuelve', r); }

    console.log('3 · Con disputa, o con otra devolución en camino, no');
    { const p = await con(); await pide(p); const dp = await disputa(p), a = await AY.ayudaCitaPanel(p.b, p.v.num); await tx(async (c) => M.mesSegunPago(c, (await cobro(p)).id)); const R = [await dice(p, 'ok'), await dice(p, 'alt', '20')];
      ok(a.devolvible === 0 && a.mes.no === 'disputa' && R.every((r) => !r.ok && /disputa/.test(r.msg.es)) && !(await devs(p)).length && (await sol(p)).st === 'open', 'en disputa: se dice y la solicitud sigue abierta', { a: a.mes, R });
      await q(`update help_requests set status = 'escalated', escalated_by = 'user' where id = $1`, [(await sol(p)).id]); await q(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('sop', 'help_request', $1, $2, 'hzl', 'normal')`, [(await sol(p)).id, p.b]);
      const e = await ACO.decidirSop(await caso(p), Y, '20', id()); ok(!e.ok && /disputa/.test(JSON.stringify(e)) && !(await devs(p)).length, 'el equipo tampoco', e);
      await q(`update disputes set status = 'won', closed_at = now() where id = $1`, [dp]); await tx(async (c) => M.mesSegunPago(c, (await cobro(p)).id)); const g = await ACO.decidirSop(await caso(p), Y, '20', id()); ok(g.ok && (await devs(p)).length === 1, 'ganada la disputa, sí', g); }
    { const p = await con(); await pide(p); const y = await cobro(p), real = P.devolver; P.devolver = async () => ({ ok: false, codigo: 'red' }); await CO.devolverPago({ paymentId: y.id, centavos: 1000, por: 'admin', actorId: null, motivo: 'otra', idem: `otra-${id()}` }); P.devolver = real;
      const a = await AY.ayudaCitaPanel(p.b, p.v.num), r = await dice(p, 'ok'); ok(a.mes.no === 'camino' && a.devolvible === 0 && !r.ok && /en camino/.test(r.msg.es) && (await devs(p)).length === 1 && (await sol(p)).st === 'open', 'otra devolución en camino: se dice y no sale otra', { a: a.mes, r }); }
    { const p = await con(); await pide(p); const real = P.devolver; P.devolver = async () => ({ ok: false, codigo: 'charge_already_refunded' }); const r = await dice(p, 'ok', '30'); P.devolver = real; ok(!r.ok && (await sol(p)).st === 'open' && (await cobro(p)).dev === 0, 'el banco dice que no: vuelve a quedar abierta', r);
      const r2 = await dice(p, 'ok', '30'); ok(r2.ok && (await cobro(p)).dev === 3000, 'y se puede repetir', r2); }
    { const p = await con(); await pide(p); const real = P.devolver; P.devolver = async () => ({ ok: false, codigo: 'red' }); const r = await dice(p, 'ok', '30'); P.devolver = real; const V = await AY.ayudaDeCita(yo, p.v.num);
      ok(!r.ok && /en camino/.test(r.msg.es) && (await sol(p)).st === 'answered' && V.pideRevision === false, 'la suya sin respuesta del banco queda en camino, sin prometer que no volvió nada', { r, V: V.pideRevision });
      const d = (await v1(`select r.id::text from refunds r join payments y on y.id = r.payment_id where y.operation_id = $1`, [p.op])).id; await CO.ejecutarDevolucionPago(d, { barrido: true }); const s = await sol(p); ok(s.dev === 3000 && (await devs(p)).length === 1 && (await cobro(p)).dev === 3000, 'el barrido la termina, una vez', s); }

    console.log('4 · Sin nada cobrado en la app');
    { const p = await con({ cobra: false }), v = await AY.ayudaDeCita(yo, p.v.num); await pide(p); const a = await AY.ayudaCitaPanel(p.b, p.v.num), alt = await dice(p, 'alt', '20'), r = await dice(p, 'ok', '20'), s = await sol(p), V = await AY.ayudaDeCita(yo, p.v.num);
      ok(v.devolvible === 0 && v.mes.que === 'sin_cobro' && a.mes.que === 'sin_cobro' && a.devolvible === 0, 'nadie ve un monto', { v: v.mes, a: a.mes });
      ok(!alt.ok && /no hay nada que devolver/.test(alt.msg.es) && !alt.msg.es.includes('$'), 'no se propone un monto', alt);
      ok(r.ok && /todavía no se ha cobrado/.test(r.mensaje.es) && !r.mensaje.es.includes('$') && s.st === 'answered' && s.o === null && !(await devs(p)).length, 'el «sí» dice lo que pasó, sin monto', { r, s });
      ok(V.pideRevision === true, 'y la persona puede pedir revisión');
      console.log('5 · El equipo');
      const e = await AY.citaAyudaCliente(yo, p.v.num, 'revisar', id()), k = await caso(p); ok(e.ok && !!k && (await sol(p)).st === 'escalated', 'tras un «sí» que no devolvió nada, llega a Colas', e);
      const no = await ACO.decidirSop(k, Y, '20', id()); ok(!no.ok && /todavía no se ha cobrado/.test(JSON.stringify(no)), 'sin cobro, el equipo no devuelve', no);
      await pon('2027-01-13 00:05'); await PL.barrerPlanes({ numero: p.num }); ok((await cobro(p))?.st === 'captured', 'después se cobra el mes');
      aud.length = 0; avisados.length = 0; const mal = await ACO.decidirSop(k, Y, '200', id()), si = await ACO.decidirSop(k, Y, '149', id()), D = await devs(p);
      ok(!mal.ok && si.ok && D.length === 1 && D[0].n === PRECIO && D[0].k === `sop-q${k}-p${(await cobro(p)).id}` && (await cobro(p)).st === 'refunded' && /^2027-01 refunded/.test(await p.filas()) && (await sol(p)).dev === PRECIO, 'nunca más de lo cobrado; el equipo lo devuelve por la misma vía', { mal, si, D });
      ok(aud.some((z) => z.action === 'transacciones.devolver') && avisados.some((z) => z.b === p.b && z.tpl === 'biz_ayuda_decidida') && avisados.some((z) => z.u === yo && z.tpl === 'pay_refund'), 'con auditoría y aviso a los dos', avisados.map((z) => z.tpl)); }
    { const p = await con(); await pide(p); await dice(p, 'no'); const e = await AY.citaAyudaCliente(yo, p.v.num, 'revisar', id()), k = await caso(p);
      const r = await ACO.decidirSop(k, Y, '40', id()); ok(e.ok && r.ok && (await cobro(p)).dev === 4000 && /^2027-01 paid/.test(await p.filas()), 'tras un «no», también, y una parte deja el mes pagado', { e, r }); }

    // 25 dic · La visita de un mes cobrado, con «Algo más» pagado aparte: dos cobros, el del plan y el suyo. El caso se repite hasta que sale lo que faltó.
    console.log('5b · El equipo repite una devolución que el banco no hizo');
    const EXTRA = 3000, sumado = async (k) => (await v1(`select coalesce(sum(m.amount_cents), 0)::int as n from help_queue_refunds m join queue_items i on i.subject_id = m.help_request_id::text and i.subject_kind = 'help_request' where i.id = $1`, [k])).n;
    const enSim = async (pi) => (await v1(`select coalesce(sum(amount_cents), 0)::int as n from sim_refunds where payment_intent = $1`, [pi])).n, abierto = async (k) => (await v1(`select status as st from queue_items where id = $1`, [k])).st === 'open';
    const delMes = async (x) => (await v1(`select count(*)::int as n from queue_items i join plan_months m on m.id::text = i.subject_id where i.queue = 'plan' and i.subject_kind = 'plan_month' and i.status = 'open' and m.plan_id = $1`, [x.p.id])).n;
    const alColas = async (extra) => { const p = await con(), mes = { id: (await cobro(p)).id }; mes.pi = (await v1(`select stripe_payment_intent as pi from payments where id = $1`, [mes.id])).pi; let ex = null;
      if (extra) { const pi = `pi_sim_${randomBytes(9).toString('hex')}`; await q(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ($1, $2, 'acct_sim_' || $3, 'succeeded', $2, 'visa-4242')`, [pi, EXTRA, p.b]);
        ex = { pi, id: (await v1(`insert into payments (operation_id, user_id, business_id, city_id, kind, stripe_payment_intent, amount_cents, status, captured_at, simulated, payment_method) values ($1, $2, $3, 'hzl', 'extra', $4, $5, 'captured', now(), true, $6) returning id::text`, [p.v.id, yo, p.b, pi, EXTRA, PM])).id }; }
      await pide(p); await dice(p, 'no'); await AY.citaAyudaCliente(yo, p.v.num, 'revisar', id()); return { p, mes, ex, k: await caso(p) }; };
    const TODO = ((PRECIO + EXTRA) / 100).toFixed(2), decide = (x, m = TODO) => ACO.decidirSop(x.k, Y, m, id());
    { const x = await alColas(false); niega.set(x.mes.pi, 'no'); const r1 = await decide(x, '149'), D1 = await devs(x.p), y1 = await cobro(x.p);
      ok(!r1.ok && (await abierto(x.k)) && D1.length === 1 && D1[0].st === 'failed' && y1.st === 'captured' && y1.dev === 0 && (await sol(x.p)).dev === 0 && /^2027-01 review/.test(await x.p.filas()) && (await delMes(x)) === 1, 'rechazada: nada se dice devuelto, el mes queda en revisión con su caso y el de la ayuda sigue abierto', { r1, D1, y1 });
      niega.clear(); avisados.length = 0; const r2 = await decide(x, '149'), r3 = await decide(x, '149'), D2 = (await devs(x.p)).filter((z) => z.st === 'done');
      ok(r2.ok && !r3.ok && D2.length === 1 && D2[0].n === PRECIO && (await enSim(x.mes.pi)) === PRECIO && (await sol(x.p)).dev === PRECIO && (await sumado(x.k)) === PRECIO && /^2027-01 refunded/.test(await x.p.filas()) && !(await abierto(x.k)) && (await delMes(x)) === 0, 'repetida: vuelve una sola vez, y otro toque más no devuelve nada', { r2, r3, D2 }); }
    { const x = await alColas(false); niega.set(x.mes.pi, 'red'); const r1 = await decide(x, '149'), D1 = await devs(x.p); niega.clear(); const otro = await decide(x, '40'), r2 = await decide(x, '149'), D2 = await devs(x.p), L2 = pedidas.filter((z) => z.pi === x.mes.pi);
      ok(!r1.ok && D1.length === 1 && D1[0].st === 'pending' && !otro.ok && r2.ok && D2.length === 1 && D2[0].st === 'done' && new Set(L2.map((z) => z.llave)).size === 1 && (await enSim(x.mes.pi)) === PRECIO && (await sol(x.p)).dev === PRECIO, 'sin respuesta: se repite la misma, con la misma llave, y con otro monto no', { r1, otro, r2, D2, L2 }); }
    { const x = await alColas(false); niega.set(x.mes.pi, 'pierde'); const r1 = await decide(x, '149'), sim1 = await enSim(x.mes.pi); niega.clear(); const r2 = await decide(x, '149'), D2 = await devs(x.p), h = await sol(x.p);
      ok(!r1.ok && sim1 === PRECIO && r2.ok && D2.length === 1 && D2[0].st === 'done' && (await enSim(x.mes.pi)) === PRECIO && h.dev === PRECIO && (await sumado(x.k)) === PRECIO, 'el banco sí la hizo y se perdió la respuesta: al repetir no sale otra, y la solicitud la suma una vez', { r1, sim1, r2, D2, h }); }
    // Rechazo tardío: la repetida quedó hecha y días después el banco dice que no salió.
    { const x = await alColas(false); niega.set(x.mes.pi, 'no'); await decide(x, '149'); niega.clear(); const r2 = await decide(x, '149'), re = (await v1(`select stripe_refund_id as re from refunds where payment_id = $1 and status = 'done'`, [x.mes.id]))?.re, antes = await sol(x.p);
      for (let i = 0; i < 2; i++) await CO.devolucionFallidaEnStripe(re, 'expired_or_canceled_card', PRECIO); const h = await sol(x.p), y = await cobro(x.p), D = await devs(x.p);
      ok(r2.ok && !!re && antes.dev === PRECIO && h.dev === 0 && y.dev === 0 && y.st === 'captured' && /^2027-01 review/.test(await x.p.filas()) && (await delMes(x)) === 1 && D.every((z) => z.st === 'failed'), 'si después el banco la da por fallida, la solicitud y el mes vuelven atrás una sola vez y lo ve el equipo', { r2, re, antes, h, y, D, f: await x.p.filas(), c: await delMes(x) }); }
    // Las dos puertas: tras el rechazo quedan abiertos el caso de la ayuda y el del mes, pero el del mes no se decide mientras esa devolución siga fallida. No sale por los dos.
    { const PC = L('plan-cola'), x = await alColas(false); niega.set(x.mes.pi, 'no'); await decide(x, '149'); niega.clear();
      const i = await v1(`select i.id::text as caso, m.id::text as fila from queue_items i join plan_months m on m.id::text = i.subject_id where i.queue = 'plan' and i.subject_kind = 'plan_month' and i.status = 'open' and m.plan_id = $1`, [x.p.id]), a = await PC.mesDeLaCola(K, i.fila), R = [];
      for (const que of ['no_dio', 'dio', 'mes']) R.push(await ACO.decidirPlanMes(i.caso, que, 'Lo confirmó el negocio', `devuelve:${PRECIO}::0`));
      ok(!!a.traba && Object.values(a.opciones).every((o) => !o) && R.every((r) => !r.ok) && (await enSim(x.mes.pi)) === 0 && (await delMes(x)) === 1, 'con la devolución fallida, el caso del mes dice por qué no se decide y no saca nada', { t: a.traba, o: a.opciones, R });
      const r2 = await decide(x, '149'); ok(r2.ok && (await enSim(x.mes.pi)) === PRECIO && (await delMes(x)) === 0, '… y al repetir la ayuda sale una vez y se cierran los dos casos', r2);
      const b = await ACO.decidirPlanMes(i.caso, 'no_dio', 'Lo confirmó el negocio', `devuelve:${PRECIO}::0`); ok(!b.ok && (await enSim(x.mes.pi)) === PRECIO, 'el caso del mes, ya cerrado, tampoco devuelve otra vez', b); }
    for (const [cual, dice2] of [['mes', 'rechazan el cobro del mes'], ['ex', 'rechazan «Algo más»']]) { const x = await alColas(true), otra = cual === 'mes' ? 'ex' : 'mes', val = { mes: PRECIO, ex: EXTRA }; niega.set(x[cual].pi, 'no');
      const r1 = await decide(x), sale1 = [await enSim(x.mes.pi), await enSim(x.ex.pi)], fila1 = await x.p.filas();
      ok(!r1.ok && (await abierto(x.k)) && (await enSim(x[otra].pi)) === val[otra] && (await enSim(x[cual].pi)) === 0 && JSON.stringify(r1).includes(`${dinero(val[otra])} de ${dinero(PRECIO + EXTRA)}`) && (cual === 'mes' ? /^2027-01 review/ : /^2027-01 refunded/).test(fila1), `${dice2}: la otra parte sale, y se dice cuánto`, { r1, sale1, fila1 });
      niega.clear();
      const r2 = await decide(x), r3 = await decide(x), h = await sol(x.p);
      ok(r2.ok && !r3.ok && (await enSim(x.mes.pi)) === PRECIO && (await enSim(x.ex.pi)) === EXTRA && h.dev === PRECIO + EXTRA && (await sumado(x.k)) === PRECIO + EXTRA && /^2027-01 refunded/.test(await x.p.filas()) && !(await abierto(x.k)) && (await delMes(x)) === 0, '… al repetirlo sale solo lo que faltó: cada cobro vuelve una vez y la solicitud suma las dos partes', { r2, r3, h, mes: await enSim(x.mes.pi), ex: await enSim(x.ex.pi) }); }
    console.log('6 · La persona acepta una propuesta');
    { const p = await con(); await pide(p); const mucho = await dice(p, 'alt', '200'), r = await dice(p, 'alt', '60'), n0 = (await devs(p)).length; avisados.length = 0; const a = await AY.citaAyudaCliente(yo, p.v.num, 'aceptar', id()), b2 = await AY.citaAyudaCliente(yo, p.v.num, 'aceptar', id()), D = await devs(p), s = await sol(p);
      ok(!mucho.ok && r.ok && n0 === 0 && a.ok && a.mensaje.es.includes('$60') && !b2.ok && D.length === 1 && D[0].n === 6000 && s.st === 'resolved' && s.dev === 6000 && avisados.filter((z) => z.tpl === 'biz_ayuda_devuelto').length === 1, 'vuelven $60 al aceptar, una vez, y el negocio lo sabe', { mucho, a, b2, D, s }); }
    { const p = await con(); await pide(p); await dice(p, 'alt', '60'); await disputa(p); const a = await AY.citaAyudaCliente(yo, p.v.num, 'aceptar', id()); ok(!a.ok && /disputa/.test(a.msg.es) && (await sol(p)).st === 'answered' && !(await devs(p)).length, 'si entretanto hay una disputa, no', a); }
    { const p = await con(); await pide(p); await dice(p, 'alt', '60'); const real = P.devolver; P.devolver = async () => ({ ok: false, codigo: 'card_declined' }); const a = await AY.citaAyudaCliente(yo, p.v.num, 'aceptar', id()); P.devolver = real; const s = await sol(p), a2 = await AY.citaAyudaCliente(yo, p.v.num, 'aceptar', id()); ok(!a.ok && s.st === 'answered' && a2.ok && (await cobro(p)).dev === 6000, 'el banco dice que no: la propuesta sigue en pie y se puede repetir', { a, s, a2 }); }

    console.log('7 · La repuesta es del mes de la original');
    { const p = await plan(); await p.barre('2027-01-11 00:05'); await pon('2027-01-11 08:00'); await p.quita('2027-01', 'negocio', 'negocio'); const v = (await p.visitas()).find((z) => z.d.repone && z.st !== 'cancelled');
      await q(`update operations set scheduled_at = ('2027-02-03'::date + time '10:00') at time zone 'America/New_York' where id = $1`, [v.id]); await pon('2027-02-03 13:00'); await cierra(v.id); await pon('2027-02-08 00:05'); await PL.barrerPlanes({ numero: p.num }); await pon('2027-02-08 09:00'); const P2 = { ...p, v };
      await pide(P2); const r = await dice(P2, 'ok'), F = await p.pagos(); ok(r.ok && F.length === 2 && F.find((z) => z.mes === '2027-01').st === 'refunded' && F.find((z) => z.mes === '2027-02').st === 'captured', 'dada en febrero, devuelve el cobro de enero y no toca el de febrero', { r, F, f: await p.filas() }); }

    console.log('8 · Meses fijos y planes sin registro por mes');
    { const p = await con({ vis: [1, 7] }), V = await AY.ayudaDeCita(yo, p.v.num); await pide(p); const r = await dice(p, 'ok', '50'); ok((await p.filas()) === '' && V.mes.que === 'cobrado' && r.ok && (await cobro(p)).dev === 5000, 'meses fijos: el cobro que pagó esa visita', { V: V.mes, r }); }
    { const p = await con({ vis: [1, 7] }), o = (await v1(`select details as d, scheduled_at as at from operations where id = $1`, [p.v.id])); // otra visita dada en el mismo período: no es seguro
      await q(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, confirmed_at, done_at, scheduled_at, duration_min, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) values ($1, 'appointment', 'hzl', $2, $3, 'done', 'done', now(), now(), $4::timestamptz + interval '1 hour', 60, $5::jsonb, 0, 0, 'app', gen_random_uuid(), true)`, [`C-6${String(Date.now()).slice(-9)}`, p.b, yo, o.at, JSON.stringify(o.d)]);
      const V = await AY.ayudaDeCita(yo, p.v.num); await pide(p); const alt = await dice(p, 'alt', '20'), r = await dice(p, 'ok'), s = await sol(p); ok(V.mes.que === 'no_se_sabe' && V.devolvible === 0 && !alt.ok && !alt.msg.es.includes('$') && r.ok && !r.mensaje.es.includes('$') && /To'Latino/.test(r.mensaje.es) && s.st === 'escalated' && s.d === 'ok' && !!(await caso(p)) && !(await devs(p)).length, 'si no es seguro qué cobro fue, sin monto, y el «sí» pasa al equipo', { V: V.mes, alt, r, s }); }
    { const p = await con({ vis: [1, 7], cobra: false }), V = await AY.ayudaDeCita(yo, p.v.num); ok(V.mes.que === 'sin_cobro' && V.devolvible === 0, 'sin ningún cobro del plan: todavía no se ha cobrado', V.mes); }
    { const p = await con(); await q(`update plan_months set state = 'review', motivo = 'dos_visitas' where plan_id = $1 and month = '2027-01-01'`, [p.id]); await pide(p); const a = await AY.ayudaCitaPanel(p.b, p.v.num), r = await dice(p, 'ok'), s = await sol(p); ok(a.devolvible === 0 && a.mes.no === 'revision' && r.ok && s.st === 'escalated' && !(await devs(p)).length, 'un mes que ya revisa el equipo: lo decide el equipo', { a: a.mes, r, s });
      const e = await ACO.decidirSop(await caso(p), Y, '149', id()); ok(e.ok && (await cobro(p)).st === 'refunded' && /^2027-01 refunded/.test(await p.filas()), 'y lo devuelve por la misma vía', { e, f: await p.filas() }); }
    { const p = await plan(); await p.barre('2027-01-11 00:05'); await q(`update operations set status = 'done', status_detail = 'noshow', done_at = now(), updated_at = now() where id = $1`, [(await p.en('2027-01')).id]); const v = (await p.visitas())[0], V = await AY.ayudaDeCita(yo, v.num), r = await AY.pedirAyudaCita(yo, v.num, { reason: 'otro', body: T, wants: 'rev' }); ok(V.mes === null && !!V.plan && V.devolvible === 0 && !r.ok, 'la que no se dio sigue como hoy: se repone, no se devuelve aquí', { V: V.plan, r }); }
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally { await cola; await C.query('rollback').catch(() => {}); await C.end(); }

  console.log('9 · Dos toques a la vez, con dos conexiones');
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
    const mira = async (p) => ({ filas: (await w(`select state as st from plan_months where plan_id = $1 order by month`, [p.id])).rows.map((x) => x.st), v: (await w1(`select status as st from operations where id = $1`, [p.v])).st, hechos: (await w1(`select count(*)::int as n from offsession_charges where kind = 'plan' and ref_id = $1 and status = 'done'`, [p.id])).n,
      pagos: (await w1(`select count(*) filter (where status = 'captured')::int as si, count(*) filter (where status = 'refunded')::int as dev from payments where operation_id = $1`, [p.op])), pm: (await w1(`select payment_method as pm, status as st, fail_count::int as f from plan_subscriptions where id = $1`, [p.id])) });
    const alta = async (f) => { try { return { r: await f() }; } catch (e) { return { lanzo: `${e.code ?? ''} ${e.message}` }; } }, esp = (ms) => new Promise((r) => setTimeout(r, ms)), barre = (p) => PL.barrerPlanes({ numero: p.num });
    const AY = cargarApp('apps/web/lib/ayuda-cita.ts', { ...STUBS, 'apps/web/lib/db.ts': DB2, 'apps/web/lib/pagos/pasarela.ts': PAS2 }, REF), T = 'Quedó mal hecho y dejaron todo sucio.';
    const listo = async (propone) => { const p = await nuevo(); await PL.barrerPlanes({ numero: p.num }); await w(`update operations set status = 'done', status_detail = 'done', done_at = now() where id = $1`, [p.v]); p.c = (await w1(`select number as n from operations where id = $1`, [p.v])).n; await w(`update help_requests set created_at = created_at - interval '2 days' where user_id = $1`, [yo]);
      const a = await AY.pedirAyudaCita(yo, p.c, { reason: 'otro', body: T, wants: 'rev' }); if (!a.ok) throw new Error(a.msg.es); if (propone) { const r = await dice(p, 'alt', '60'); if (!r.ok) throw new Error(r.msg.es); } return p; };
    const dice = (p, decision, monto) => AY.responderAyudaCita(b, p.c, { decision, texto: 'Tienes razón, disculpa.', monto, clave: id() }, du, true), acepta = (p) => AY.citaAyudaCliente(yo, p.c, 'aceptar', id());
    const queda = async (p) => ({ ...(await w1(`select count(r.id)::int as n, coalesce(sum(r.amount_cents) filter (where r.status = 'done'), 0)::int as salio, max(y.refunded_cents)::int as dev from payments y left join refunds r on r.payment_id = y.id where y.operation_id = $1`, [p.op])), ...(await w1(`select refunded_cents as sol, status as st from help_requests where operation_id = $1`, [p.v])) });
    const carrera = async (que, prepara, una, dos, bien) => { const mal = [];
      for (let i = 0; i < RONDAS; i++) { const p = await prepara(), ms = (i >> 1) * 8, [x, y] = await Promise.all([alta(() => una(p)), esp(ms).then(() => alta(() => dos(p)))]), z = await queda(p); if (x.lanzo || y.lanzo || !bien(z, x.r, y.r)) mal.push({ x, y, z }); }
      ok(!mal.length, `${que} (${RONDAS} rondas)`, mal.slice(0, 2)); };
    const una = (n) => (z, x, y) => (x.ok ? 1 : 0) + (y.ok ? 1 : 0) === 1 && z.n === 1 && z.salio === n && z.dev === n && z.sol === n;
    await carrera('el negocio toca dos veces «Tiene razón»: sale una', () => listo(false), (p) => dice(p, 'ok', '50'), (p) => dice(p, 'ok', '50'), una(5000));
    await carrera('la persona acepta dos veces: sale una', () => listo(true), acepta, acepta, una(6000));
    await carrera('el negocio devuelve y la persona cancela el plan: una por la ayuda y nadie se traba', () => listo(false), (p) => dice(p, 'ok', '50'), (p) => PL.planCliente(yo, p.num, 'cancelar'), (z, x) => x.ok && z.n === 1 && z.salio === 5000);
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally {
    if (hecho) for (const t of [`update operations set status = 'cancelled', cancel_reason = 'plan' where business_id = $1 and status = 'confirmed'`, `update plan_subscriptions set status = 'cancelled' where business_id = $1`, `update queue_items set status = 'decided', decision = 'resuelta' where business_id = $1 and status = 'open'`, `update businesses set status = 'closed' where id = $1`]) await w(t, [b]).catch((e) => console.log(`  (al cerrar: ${e.message})`));
    await pool.end();
  }
  console.log(`\n${fallas ? '✗' : '✓'} ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
