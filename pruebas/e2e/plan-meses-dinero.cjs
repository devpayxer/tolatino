// 24 dic (KG + JP, pieza 3; dinero) · El mes de un plan sigue a su pago (plan-meses › mesSegunPago): devoluciones, disputas y fallidas. Las funciones REALES, con las filas puestas a mano.
//   A sin filas, nada cambia · B anotar una devolución (caso 12) · C confirmarla: entera, parcial, con la visita en pie · D la que falla, al mandarla o después · E la disputa: abierta,
//   perdida, aceptada, ganada, y ganada cuando otro ya tocó la fila (caso 14) · F el cobro que llega sin aplicarse (caso 13) y el pago que ya se fue a otro mes · G nada automático quita la visita
//   de un mes en revisión · H cancelar el plan de un negocio que se fue · I de quién es el caso · J dos conexiones DE VERDAD: dos confirmaciones, anotar y cerrar, disputa y cierre, anotar y traspasar
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. A–I, en UNA transacción que se deshace; J confirma, con datos de prueba que deja cerrados.
// Uso: node pruebas/e2e/plan-meses-dinero.cjs [rondas de J]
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
  let n = 0, cola = Promise.resolve();
  // Una conexión y una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como vivo-motores).
  const q = (t, p) => { const r = cola.then(async () => { const s = `v_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => {}); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const qa = (t, p) => { const r = cola.then(async () => { const s = `a_${++n}`; await C.query(`savepoint ${s}`); try { await C.query('set local role tolatino_app'); const x = await C.query(t, p); await C.query('reset role'); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); await C.query('reset role'); throw e; } }); cola = r.catch(() => {}); return r; };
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
  const recibos = new Proxy({}, { get: (_o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : async () => true) });
  const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/correo/recibos.ts': recibos, 'next/headers': nextHeaders };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS, REF), RONDAS = Number(process.argv[2]) || 8;
  try {
    await C.query('begin');
    const tel = require('../lib/telefono-libre.cjs').telNuevo;
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Pagada', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const yo = await persona('Clara'), PM = `pm_sim_visa_4242_${RUN}`, PRECIO = 14900;
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', false, true, 'active')`, [yo, PM]);
    await q(`update feature_flags set enabled = true where key = 'operaciones.partes_vivas'`);
    const PL = L('planes'), PV = L('partes-vivas'), hoy = (await v1(`select (now() at time zone 'America/New_York')::date::text as d`)).d;
    const mas = (k, f = hoy) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
    const mes = (f, k = 0) => { const d = new Date(`${f}T12:00:00Z`); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1, 12)).toISOString().slice(0, 10); };
    let nb = 0, np = 0;
    const negocio = async (estado = 'active') => { const b = `pq${++nb}-${RUN}`, du = await persona('Dora');
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-HOGAR', 'Hogar pagado', $2, '{svc}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b, estado]);
      await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [b, du]);
      await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
      const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan de confort","en":"Comfort plan"}', $2, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b, PRECIO])).id;
      return { b, it, du }; };
    const estado = (g, st) => q(`update businesses set status = $2 where id = $1`, [g.b, st]);
    // Un plan ya vendido. Por defecto la señal de siempre dice «pagada»: un cobro hecho y el próximo después de la visita.
    const PAGA = { charges_ok: 1, next_charge_on: mas(25) }, DEBE = { charges_ok: 0, next_charge_on: mas(3) };
    const plan = async (g, x = {}) => { const num = `PL-${String(80000000 + (Date.now() % 90000) * 100 + ++np)}`;
      const op = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, confirmed_at, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
        values ($1, 'plan', 'hzl', $2, $3, 'confirmed', now(), now(), $5::jsonb, $4, $4, 'app', gen_random_uuid(), true) returning id::text`, [num, g.b, yo, PRECIO, JSON.stringify({ svc: { es: 'Plan', en: 'Plan' }, svcId: g.it, casa: { dir: '100 W Broad St', tenure: 'dueno' } })])).id;
      const f = { charge_day: 12, first_visit_on: mas(-40), next_visit_on: mas(10), status: 'active', visit_months: null, paused_until: null, pause_reason: null, fail_count: 0, ...PAGA, ...x }, K = Object.keys(f);
      const id = (await v1(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, payment_method, ${K.join(', ')})
        values ($1, $2, $3, 'hzl', $4, $5, 2, 2, 600, $6, ${K.map((_, i) => `$${i + 7}`).join(', ')}) returning id::text`, [op, g.b, yo, g.it, PRECIO, PM, ...K.map((k) => f[k])])).id;
      return { num, op, id, g }; };
    const visita = async (p, dia, x = {}) => { const num = `C-8${String(Date.now()).slice(-5)}${String(++n).padStart(5, '0')}`;
      const id = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, cancel_reason, confirmed_at, scheduled_at, duration_min, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
        values ($1, 'appointment', 'hzl', $2, $3, $4, $5, now(), ($6::date + time '10:00') at time zone 'America/New_York', 120, $7::jsonb, 0, 0, 'app', gen_random_uuid(), true) returning id::text`,
        [num, p.g.b, yo, x.st ?? 'confirmed', x.razon ?? null, dia, JSON.stringify({ k: 'plan', plan: p.num, rubro: 'hogar', svc: { es: 'Plan', en: 'Plan' }, ...(x.det ?? {}) })])).id; return { id, num }; };
    let seq = 0;
    const pago = async (p, dia, st = 'captured') => { const pi = `pi_sim_${randomUUID()}`;
      const q1 = (await v1(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail)
        values ('plan', $1, $2, $3, $4, 'hzl', $5, $6, 0, 'acct_sim_x', $7, $8, $9::jsonb) returning id::text`, [p.id, `periodo-${dia}`, p.op, p.g.b, yo, PRECIO, PM, `plan-${p.id}-${dia}-p${++seq}`, JSON.stringify({ next: dia, day: 12 })])).id;
      await q(`update offsession_charges set sent_at = now() where id = $1`, [q1]); await q(`update offsession_charges set status = 'done', stripe_pi = $2 where id = $1`, [q1, pi]);
      return (await v1(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, refunded_cents, captured_at, simulated)
        values ($1, $2, $3, 'hzl', 'plan', $4, 'card', $5, $6, $6, 0, $7, $8, now(), true) returning id::text`, [p.op, yo, p.g.b, ++seq, pi, PRECIO, st, st === 'refunded' ? PRECIO : 0])).id; };

    const CO = L('cobros'), DI = L('disputas'), M = L('plan-meses'), SE = L('stripe-eventos');
    const fila = async (p, m, st, pid = null, motivo = 'prueba') => (await v1(`insert into plan_months (plan_id, city_id, month, state, payment_id, motivo) values ($1, 'hzl', $2, $3, $4, $5) returning id::text`, [p.id, m, st, pid, motivo])).id;
    const de = (p, m) => v1(`select id::text, state as st, motivo, payment_id::text as pago from plan_months where plan_id = $1 and month = $2`, [p.id, m]);
    const caso = async (f) => (await q(`select status as st from queue_items where queue = 'plan' and subject_kind = 'plan_month' and subject_id = $1 order by id`, [f.id])).rows.map((x) => x.st).join();
    const eventos = async (p) => (await v1(`select count(*)::int as n from operation_events where operation_id = $1 and kind = 'plan_months'`, [p.op])).n;
    const est = async (p, m = MV) => { const f = await de(p, m); return `${f.st}/${f.motivo}/${await caso(f)}`; };
    const pagoSt = async (pid) => { const r = await v1(`select status as st, refunded_cents as dev, stripe_payment_intent as pi from payments where id = $1`, [pid]); return r; };
    const stv = async (c) => { const r = await v1(`select status, cancel_reason as razon from operations where id = $1`, [c.id]); return r.status === 'cancelled' ? r.razon : r.status; };
    const V = mas(10), MV = mes(V);
    let k = 0;
    const anotar = async (pid, cents, x = {}) => { const r = await tx((c) => CO.anotarDevolucionPago(c, { paymentId: pid, centavos: cents, por: 'admin', actorId: null, motivo: 'prueba', idem: `kg3-${RUN}-${++k}`, ...x })); if (!r.ok) throw new Error(r.msg.es); return r.id; };
    const falla = (rid, cents) => CO.fallarDevolucionPago({ id: rid, amt: cents, idem: 'x', biz: null, city: 'hzl' }, 'rechazada', null);
    const disputa = async (pid, status, sid = `dp_sim_${RUN}_${++k}`) => { await DI.registrarDisputa({ stripeId: sid, pi: (await pagoSt(pid)).pi, amount: PRECIO, reason: 'fraudulent', dueBy: null, status, simulated: true }); return sid; };
    // Un plan con su mes pagado (con fila o sin ella) y su visita: por venir, dada, pasada sin marcar o cancelada.
    const con = async ({ g, visita: v = 'viva', filas = true, motivo } = {}) => { const p = await plan(g ?? await negocio()), dia = { viva: V, dada: mas(-1), sin_marcar: mas(-1) }[v] ?? V, pid = await pago(p, dia);
      p.v = v === 'nada' ? null : await visita(p, dia, v === 'dada' ? { st: 'done' } : v === 'fuera' ? { st: 'cancelled', razon: 'user' } : {}); p.m = mes(dia); p.pid = pid; if (filas) await fila(p, p.m, 'paid', pid, motivo); return p; };

    console.log('A · Sin filas: nada cambia');
    { const p = await con({ filas: false }), r = await anotar(p.pid, 5000); await CO.cerrarDevolucionPago(r, 're_sim_a'); const s1 = await disputa(p.pid, 'needs_response'); await DI.cerrarDisputa(s1, 'won'); const r2 = await anotar(p.pid, PRECIO - 5000); await falla(r2, PRECIO - 5000);
      const n = (await v1(`select (select count(*) from plan_months where plan_id = $1)::int as f, (select count(*) from queue_items where queue = 'plan' and business_id = $2)::int as c`, [p.id, p.g.b])), y = await pagoSt(p.pid);
      ok(n.f === 0 && n.c === 0 && (await eventos(p)) === 0 && y.st === 'partially_refunded' && y.dev === 5000 && (await stv(p.v)) === 'confirmed', 'devolver, disputar y fallar: ni fila, ni caso, ni evento, y el dinero como siempre', { n, y }); }

    console.log('B · Anotar una devolución');
    { const p = await con(); await anotar(p.pid, PRECIO); ok((await est(p)) === 'review/devolucion_en_camino/open' && (await eventos(p)) === 1 && (await stv(p.v)) === 'confirmed', 'con la visita por venir: en revisión, un caso y un evento; la visita sigue', await est(p));
      ok((await tx((c) => M.estaPagada(c, p.v.num))) === false && (await tx((c) => M.diaDeCobro(c, p.id))) === null, 'ni «pagada» ni por cobrar'); await tx((c) => M.mesSegunPago(c, p.pid)); ok((await eventos(p)) === 1 && (await caso(await de(p, p.m))) === 'open', 'llamarla otra vez no repite nada'); }
    { const p = await con(); await anotar(p.pid, 3000); ok((await est(p)) === 'review/devolucion_en_camino/open', 'una parcial en camino, también', await est(p)); }
    { const p = await con({ visita: 'sin_marcar' }); await anotar(p.pid, PRECIO); ok((await est(p, p.m)).startsWith('review/'), 'la que pasó sin que nadie la marcara: en revisión', await est(p, p.m)); }
    for (const v of ['dada', 'fuera']) { const p = await con({ visita: v }); await q(`update plan_subscriptions set next_visit_on = $2 where id = $1`, [p.id, mas(70)]); await anotar(p.pid, PRECIO); ok((await est(p, p.m)) === 'paid/prueba/', `la visita ${v === 'dada' ? 'ya se dio' : 'ya no está'}: la fila espera a que se confirme`, await est(p, p.m)); }
    { const p = await con({ visita: 'nada' }); await anotar(p.pid, PRECIO); ok((await est(p)).startsWith('review/'), 'la próxima del plan, todavía sin su cita: en revisión', await est(p)); }

    console.log('C · Confirmarla');
    { const p = await con({ visita: 'dada' }), r = await anotar(p.pid, PRECIO); ok((await CO.cerrarDevolucionPago(r, 're_sim_c1')).ok && (await est(p, p.m)) === 'refunded/devuelto/', 'entera, con la visita dada: devuelto y sin caso', await est(p, p.m)); }
    { const p = await con(), r = await anotar(p.pid, PRECIO); await CO.cerrarDevolucionPago(r, 're_sim_c2'); ok((await est(p)) === 'refunded/devuelto_con_visita/open' && (await stv(p.v)) === 'confirmed', 'entera, con la visita en pie: devuelto, y el caso sigue abierto (no sale gratis)', await est(p)); }
    { const p = await con(), r = await anotar(p.pid, PRECIO); await q(`update operations set status = 'cancelled', cancel_reason = 'user' where id = $1`, [p.v.id]); await CO.cerrarDevolucionPago(r, 're_sim_c3'); ok((await est(p)) === 'refunded/devuelto/decided', 'entera, y la visita ya se quitó: devuelto y el caso se cierra solo', await est(p)); }
    { const p = await con(), r = await anotar(p.pid, 3000); await CO.cerrarDevolucionPago(r, 're_sim_c4'); ok((await est(p)) === 'paid/pagado/decided' && (await tx((c) => M.estaPagada(c, p.v.num))) === true, 'parcial: vuelve a pagado y el caso se cierra solo', await est(p));
      const r2 = await anotar(p.pid, PRECIO - 3000); await CO.cerrarDevolucionPago(r2, 're_sim_c5'); ok((await est(p)) === 'refunded/devuelto_con_visita/decided,open', 'y con la que completa el total: devuelto, con su caso nuevo', await est(p)); }
    { const p = await con(), r = await anotar(p.pid, PRECIO); let cayo = false; await CO.cerrarDevolucionPago(r, 're_sim_c6', async () => { throw new Error('corte'); }).catch(() => { cayo = true; });
      ok(cayo && (await est(p)) === 'review/devolucion_en_camino/open' && (await pagoSt(p.pid)).st === 'captured', 'si la confirmación se corta, el mes tampoco queda devuelto: la misma transacción', await est(p)); }
    { const p = await con({ motivo: 'credito' }); const y = await pagoSt(p.pid); await SE.aplicar({ id: `evt_${RUN}`, type: 'charge.refunded', data: { object: { payment_intent: y.pi, amount_refunded: PRECIO } } }); ok((await est(p)) === 'refunded/devuelto_con_visita/open', 'hecha desde Stripe (charge.refunded): lo mismo', await est(p)); }

    console.log('D · La que falla');
    { const p = await con(), r = await anotar(p.pid, PRECIO); await falla(r, PRECIO); ok((await est(p)) === 'review/devolucion_fallida/open' && (await pagoSt(p.pid)).st === 'captured', 'Stripe dice que no: en revisión, y el dinero sigue cobrado', await est(p)); }
    for (const v of ['viva', 'dada']) { const p = await con({ visita: v }), r = await anotar(p.pid, PRECIO), re = `re_sim_d_${v}_${RUN}`; await CO.cerrarDevolucionPago(r, re); const a = await est(p, p.m); await CO.devolucionFallidaEnStripe(re, 'expired_or_canceled_card', PRECIO);
      ok(a.startsWith('refunded/') && (await est(p, p.m)).startsWith('review/devolucion_fallida/') && (await est(p, p.m)).endsWith('open') && (await pagoSt(p.pid)).st === 'captured', `falla días después de confirmada (visita ${v}): de devuelto a en revisión`, await est(p, p.m));
      await CO.devolucionFallidaEnStripe(re, 'expired_or_canceled_card', PRECIO); const r2 = await anotar(p.pid, PRECIO); await CO.cerrarDevolucionPago(r2, `${re}b`); ok((await est(p, p.m)).startsWith('refunded/'), 'y la que se hace otra vez y sí sale: devuelto', await est(p, p.m)); }

    console.log('E · La disputa');
    for (const v of ['viva', 'dada']) { const p = await con({ visita: v }), s = await disputa(p.pid, 'needs_response'); ok((await est(p, p.m)) === 'review/disputa/open', `abierta (visita ${v}): en revisión`, await est(p, p.m));
      const dev = await tx((c) => M.pasarPago(c, p.id, p.m)); ok(!dev.ok && (await v1(`select count(*)::int as n from refunds where payment_id = $1`, [p.pid])).n === 0, 'ni devolución ni traspaso', dev);
      await disputa(p.pid, 'under_review', s); ok((await est(p, p.m)) === 'review/disputa/open' && (await eventos(p)) === 1, 'respondida: sigue igual, sin otro evento'); await DI.cerrarDisputa(s, 'won'); ok((await est(p, p.m)) === 'paid/pagado/decided', 'ganada: vuelve a pagado', await est(p, p.m)); }
    { const p = await con(), s = await disputa(p.pid, 'needs_response'); await DI.cerrarDisputa(s, 'lost'); ok((await est(p)) === 'review/disputa/open', 'perdida: en revisión', await est(p)); }
    { const p = await con(), s = await disputa(p.pid, 'needs_response'), id0 = (await v1(`select id::text from disputes where stripe_dispute_id = $1`, [s])).id, real = P.disputaAceptar; P.disputaAceptar = async () => true; const r = await DI.aceptarDisputa(id0); P.disputaAceptar = real; ok(r.ok && (await est(p)) === 'review/disputa/open', 'aceptada: en revisión', { r, e: await est(p) }); }
    { const p = await con(); await disputa(p.pid, 'lost'); ok((await est(p)) === 'review/disputa/open', 'la que llega ya perdida: en revisión', await est(p)); }
    { const p = await con(), s = await disputa(p.pid, 'needs_response'); await q(`update plan_months set motivo = 'equipo' where plan_id = $1`, [p.id]); await DI.cerrarDisputa(s, 'won'); ok((await est(p)).startsWith('review/equipo/'), 'ganada cuando el equipo ya tocó la fila: se queda como la dejó', await est(p)); }
    { const p = await con(), a = await disputa(p.pid, 'needs_response'), b = await disputa(p.pid, 'needs_response'); await DI.cerrarDisputa(a, 'won'); ok((await est(p)) === 'review/disputa/open', 'ganada una con otra abierta: sigue en revisión', await est(p)); await DI.cerrarDisputa(b, 'won'); ok((await est(p)) === 'paid/pagado/decided', 'ganadas las dos: vuelve', await est(p)); }
    { const p = await con(), r = await anotar(p.pid, 3000), s = await disputa(p.pid, 'needs_response'); await CO.cerrarDevolucionPago(r, 're_sim_e1'); ok((await est(p)) === 'review/disputa/open', 'una parcial que se confirma con la disputa abierta: sigue en revisión', await est(p)); await DI.cerrarDisputa(s, 'won'); ok((await est(p)) === 'paid/pagado/decided', 'y ganada: vuelve', await est(p)); }
    { const p = await con(), r = await anotar(p.pid, 3000); await q(`update refunds set attempts = 1, last_error = 'sin_respuesta', sent_at = now() - interval '2 days', last_sent_at = now() - interval '2 days' where id = $1`, [r]); await q(`update refunds set manual_at = now(), manual_by = $2, manual_note = 'se le dio en efectivo' where id = $1`, [r, yo]); await tx((c) => M.mesSegunPago(c, p.pid)); ok((await est(p)) === 'review/devolucion_en_camino/open', 'resuelta a mano: no vuelve sola a pagado', await est(p)); }

    console.log('F · Lo que no toca ninguna fila');
    { const p = await con(), otro = await pago(p, mas(40)), antes = await est(p); await q(`insert into plan_months (plan_id, city_id, month, state, motivo) values ($1, 'hzl', $2, 'open', 'prueba')`, [p.id, mes(mas(40), 1)]); const r = await anotar(otro, PRECIO); await CO.cerrarDevolucionPago(r, 're_sim_f1'); await disputa(otro, 'needs_response');
      ok((await est(p)) === antes && (await de(p, mes(mas(40), 1))).st === 'open' && (await eventos(p)) === 0, 'el cobro que llegó sin aplicarse, devuelto y disputado: ninguna fila cambia'); }
    { const p = await con(); await q(`update operations set status = 'cancelled', cancel_reason = 'user' where id = $1`, [p.v.id]); const t = await tx((c) => M.pasarPago(c, p.id, p.m)); await q(`update plan_subscriptions set next_visit_on = $2 where id = $1`, [p.id, t.a.slice(0, 8) + '28']); const r = await anotar(p.pid, PRECIO); await CO.cerrarDevolucionPago(r, 're_sim_f2');
      ok(t.ok && (await de(p, p.m)).st === 'moved' && (await de(p, t.a)).st === 'refunded', 'el pago que se movió a otro mes: cambia el mes que paga, no el de antes', [t, await est(p, p.m), await est(p, t.a)]); }
    { const p = await con(); await q(`update plan_months set state = 'review', motivo = 'dos_pagos' where plan_id = $1`, [p.id]); const r = await anotar(p.pid, PRECIO); await CO.cerrarDevolucionPago(r, 're_sim_f3'); ok((await est(p)) === 'review/dos_pagos/', 'un mes con dos pagos: devolver uno no lo da por devuelto', await est(p)); }

    console.log('G · Nada automático quita la visita de un mes en revisión');
    { const casos = [['tercer «no» del banco', async () => {}, { fail_count: 2 }], ['negocio sin cuenta de cobro', (g) => q(`update stripe_accounts set charges_enabled = false where business_id = $1`, [g.b]), {}],
        ['cambio de dueño sin cuenta', async (g) => { const nuevo = await persona('Nora'); await q(`update business_members set status = 'removed', removed_at = now() where business_id = $1 and kind = 'owner'`, [g.b]); await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Nora')`, [g.b, nuevo]); await q(`update stripe_accounts set charges_enabled = false where business_id = $1`, [g.b]); }, {}]];
      const reales = [P.cobrarFuera, P.cobrarDirecto]; P.cobrarFuera = P.cobrarDirecto = async () => ({ ok: false, codigo: 'rechazada', mensaje: { es: 'no', en: 'no' } });
      const W = mas(45), dos = async (x) => { const g = await negocio(), p = await plan(g, x), v = await visita(p, V), w = await visita(p, W); await fila(p, MV, 'review'); await fila(p, mes(W), 'open'); return { g, p, v, w }; };
      for (const [que, rompe, x] of casos) { const { g, p, v, w } = await dos({ charges_ok: 1, next_charge_on: hoy, charge_day: Math.min(28, Number(hoy.slice(8))), ...x }), D = mas(9, mes(hoy, -2)); await visita(p, D, { st: 'done' }); await fila(p, mes(D), 'open'); await rompe(g); // pieza 4: el cobro que toca es el de una visita ya dada
        await PL.barrerPlanes({ numero: p.num }); const S = [await stv(v), await stv(w)];
        ok((await v1(`select status from plan_subscriptions where id = $1`, [p.id])).status === 'paused' && S[0] === 'confirmed' && S[1] !== 'confirmed', `${que}: la de revisión sigue; la abierta se quita`, S); }
      [P.cobrarFuera, P.cobrarDirecto] = reales;
      { const { g, p, v, w } = await dos({}); await q(`update businesses set status = 'suspended' where id = $1`, [g.b]); await PL.frenarPlanYa(p.id); const S = [await stv(v), await stv(w)]; ok(S[0] === 'confirmed' && S[1] === 'plan_pausa', 'el negocio se fue: igual', S); }
      { const { g, p, v, w } = await dos({}); await q(`update items set status = 'hidden' where id = $1`, [g.it]); const f = await PL.frenarPlanYa(p.id), S = [await stv(v), await stv(w)]; ok(S[0] === 'confirmed' && (!f || S[1] === 'plan_pausa'), `el servicio se ocultó${f ? '' : ' (el plan no paró)'}: igual`, S); }
      for (const que of ['pausar', 'saltar', 'cancelar']) { const { p, v } = await dos({}), r = await PL.planCliente(yo, p.num, que); ok((que === 'cancelar' ? r.ok : !r.ok && /lo está revisando/.test(r.msg.es)) && (await stv(v)) === 'confirmed', `${que}: la de revisión sigue${que === 'cancelar' ? '' : ' y se dice por qué'}`, { r, v: await stv(v) }); } }

    console.log('H · Cancelar el plan de un negocio que se fue');
    for (const sale of [true, false]) { const real = P.devolver; P.devolver = async () => (sale ? { ok: true, id: `re_sim_h_${RUN}` } : { ok: false, codigo: 'rechazada' }); const g = await negocio(), p = await plan(g, { charges_ok: 1, next_charge_on: mas(25) }), pid = await pago(p, mas(-2)), v = await visita(p, V); await fila(p, MV, 'paid', pid); await q(`update businesses set status = 'suspended' where id = $1`, [g.b]); const r = await PL.planCliente(yo, p.num, 'cancelar'); P.devolver = real;
      const D1 = (await q(`select status as st, amount_cents as n from refunds where payment_id = $1`, [pid])).rows; ok(r.ok && D1.length === 1 && D1[0].st === (sale ? 'done' : 'failed') && D1[0].n === PRECIO && (await stv(v)) === 'plan' && (await est(p)) === (sale ? 'refunded/devuelto/' : 'review/devolucion_fallida/open'), sale ? 'lo pagado sin dar vuelve entero, una vez; la visita se quita y no deja caso' : 'si Stripe dice que no: en revisión, con su caso', { r, D1, v: await stv(v), e: await est(p) }); }
    { const g = await negocio(), p = await plan(g, { charges_ok: 1, next_charge_on: mas(25) }), pid = await pago(p, mas(-2)), v = await visita(p, V); await fila(p, MV, 'review', pid, 'equipo'); await q(`update businesses set status = 'suspended' where id = $1`, [g.b]); const r = await PL.planCliente(yo, p.num, 'cancelar');
      const n = (await v1(`select (select count(*) from refunds where payment_id = $1)::int as dev, (select count(*) from money_alerts where kind = 'refund_stuck' and subject_id = 'plan-visita:' || $2)::int as al`, [pid, p.id])); ok(r.ok && n.dev === 0 && n.al === 1 && (await stv(v)) === 'confirmed', 'con el mes en revisión: ni se devuelve solo ni se quita la visita; lo sabe el equipo', { r, n, v: await stv(v) }); }

    console.log('I · De quién es el caso');
    { const p = await con(); await anotar(p.pid, PRECIO); const f = await de(p, MV), c = (await v1(`select id::text from queue_items where queue = 'plan' and subject_id = $1`, [f.id])).id, x = (await tx(async (t) => { await L('acceso-db').ponerAcceso(t, { sistema: 'pruebas' }); return (await t.query(`select cuentas::text[] as cuentas, negocios, desconocido from caso_partes($1::bigint)`, [c])).rows[0]; }));
      ok(x.desconocido === false && x.cuentas.includes(yo) && x.negocios.includes(p.g.b), 'la persona del plan y su negocio: nadie del equipo decide lo suyo', x); }
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally { await cola; await C.query('rollback').catch(() => {}); await C.end(); }

  console.log('J · Dos a la vez, con dos conexiones');
  const pool = new Pool({ connectionString: ENT.DBURL, max: 8 }), w = (t, p) => pool.query(t, p), w1 = async (t, p) => (await w(t, p)).rows[0], b = `pj-${RUN}`; let hecho = false;
  const txR = async (f) => { const c = await pool.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); } };
  try {
    const S2 = { ...STUBS, 'apps/web/lib/db.ts': { db: () => pool, tx: txR, txAuditada: async (_a, f) => txR(f) } }, LR = (f) => cargarApp(`apps/web/lib/${f}.ts`, S2, REF), CO = LR('cobros'), DI = LR('disputas'), M = LR('plan-meses');
    const per = async (nom) => (await w1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Carrera', 'hzl', now(), true) returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(w1), nom])).id;
    const yo = await per('Clara'), N = 14900; let k = 0;
    await w(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-HOGAR', 'Hogar en carrera', 'active', '{svc}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b]); hecho = true;
    const it = (await w1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan","en":"Plan"}', $2, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b, N])).id;
    const nuevo = async (viva = true) => { const num = `PL-${String(70000000 + (Date.now() % 90000) * 100 + ++k)}`, op = (await w1(`insert into operations (number, kind, city_id, business_id, user_id, status, confirmed_at, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
        values ($1, 'plan', 'hzl', $2, $3, 'confirmed', now(), now(), '{"svc":{"es":"Plan","en":"Plan"}}', $4, $4, 'app', gen_random_uuid(), true) returning id::text`, [num, b, yo, N])).id;
      const s = await w1(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, payment_method, charge_day, first_visit_on, next_visit_on, status, charges_ok, next_charge_on)
        values ($1, $2, $3, 'hzl', $4, $5, 2, 2, 600, 'pm_sim_x', 12, current_date - 40, current_date + 10, 'active', 1, current_date + 25) returning id::text, next_visit_on::text as dia, date_trunc('month', next_visit_on)::date::text as mes`, [op, b, yo, it, N]);
      if (viva) await w(`insert into operations (number, kind, city_id, business_id, user_id, status, confirmed_at, scheduled_at, duration_min, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
        values ($1, 'appointment', 'hzl', $2, $3, 'confirmed', now(), ($4::date + time '10:00') at time zone 'America/New_York', 120, jsonb_build_object('plan', $5::text), 0, 0, 'app', gen_random_uuid(), true)`, [`C-7${String(Date.now()).slice(-6)}${String(++k).padStart(4, '0')}`, b, yo, s.dia, num]);
      else await w(`update plan_subscriptions set next_visit_on = next_visit_on + 60 where id = $1`, [s.id]);
      const pi = `pi_sim_${randomUUID()}`, pid = (await w1(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, captured_at, simulated) values ($1, $2, $3, 'hzl', 'plan', 1, 'card', $4, $5, $5, 0, 'captured', now(), true) returning id::text`, [op, yo, b, pi, N])).id;
      const f = (await w1(`insert into plan_months (plan_id, city_id, month, state, payment_id, motivo) values ($1, 'hzl', $2, 'paid', $3, 'prueba') returning id::text`, [s.id, s.mes, pid])).id;
      return { id: s.id, op, pid, pi, f, mes: s.mes }; };
    const nota = (p, n) => txR((c) => CO.anotarDevolucionPago(c, { paymentId: p.pid, centavos: n, por: 'admin', actorId: null, motivo: 'prueba', idem: `kg3j-${RUN}-${++k}` }));
    const mira = async (p) => ({ ...(await w1(`select m.state as st, m.motivo, p.status as pago, p.refunded_cents as dev from plan_months m join payments p on p.id = m.payment_id where m.id = $1`, [p.f])),
      ev: (await w1(`select count(*)::int as n from operation_events where operation_id = $1 and kind = 'plan_months'`, [p.op])).n, casos: (await w1(`select count(*) filter (where status = 'open')::int as n from queue_items where queue = 'plan' and subject_id = $1`, [p.f])).n });
    const alta = async (f) => { try { return { r: await f() }; } catch (e) { return { lanzo: `${e.code ?? ''} ${e.message}` }; } }, esp = (ms) => new Promise((r) => setTimeout(r, ms));
    const carrera = async (que, prepara, una, dos, bien) => { const mal = [];
      for (let i = 0; i < RONDAS; i++) { const p = await prepara(), ms = (i >> 1) * 4, [x, y] = await Promise.all([i % 2 ? esp(ms).then(() => alta(() => una(p))) : alta(() => una(p)), i % 2 ? alta(() => dos(p)) : esp(ms).then(() => alta(() => dos(p)))]), z = await mira(p); if (x.lanzo || y.lanzo || !bien(z, x.r, y.r, p)) mal.push({ x, y, z }); }
      ok(!mal.length, `${que} (${RONDAS} rondas): nadie se traba y queda lo que dice el dinero`, mal.slice(0, 2)); };
    const conDev = (n) => async () => { const p = await nuevo(), a = await nota(p, n); if (!a.ok) throw new Error(a.msg.es); p.r = a.id; return p; };
    await carrera('dos confirmaciones de la misma', conDev(N), (p) => CO.cerrarDevolucionPago(p.r, `re_${p.pid}`), (p) => CO.cerrarDevolucionPago(p.r, `re_${p.pid}`), (z, x, y) => x.ok && y.ok && z.st === 'refunded' && z.dev === N && z.ev === 2 && z.casos === 1);
    await carrera('cerrar una y anotar otra', conDev(3000), (p) => CO.cerrarDevolucionPago(p.r, `re_${p.pid}`), (p) => nota(p, 2000), (z, x, y) => x.ok && z.dev === 3000 && (y.ok ? z.st === 'review' && z.motivo === 'devolucion_en_camino' && z.casos === 1 : z.st === 'paid' && z.casos === 0));
    await carrera('cerrar la entera y abrir una disputa', conDev(N), (p) => CO.cerrarDevolucionPago(p.r, `re_${p.pid}`), (p) => DI.registrarDisputa({ stripeId: `dp_${p.pid}_${RUN}`, pi: p.pi, amount: N, reason: 'general', dueBy: null, simulated: true }), (z) => z.st === 'refunded' && z.dev === N && z.casos === 1);
    await carrera('anotar y pasar el pago a otro mes', () => nuevo(false), (p) => nota(p, N), (p) => txR((c) => M.pasarPago(c, p.id, p.mes)), (z, x, y) => x.ok && (y.ok ? z.st === 'moved' : z.st === 'paid' && y.porque === 'devolucion_en_camino'));
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally {
    if (hecho) for (const t of [`update plan_subscriptions set status = 'cancelled', next_charge_on = null where business_id = $1`, `update queue_items set status = 'decided', decision = 'resuelta' where business_id = $1 and status = 'open'`,
      `update refunds set status = 'failed', last_error = 'prueba' where status = 'pending' and payment_id in (select id from payments where business_id = $1)`, `update operations set status = 'cancelled' where business_id = $1 and status = 'confirmed'`, `update businesses set status = 'closed' where id = $1`]) await w(t, [b]).catch((e) => console.log(`  (al cerrar: ${e.message})`));
    await pool.end();
  }
  console.log(`\n${fallas ? '✗' : '✓'} ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
