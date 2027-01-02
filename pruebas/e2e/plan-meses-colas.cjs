// 24 dic (KG + JP, pieza 6a; dinero y permisos) · La cola «plan» del Super Admin (lib/plan-cola.ts y decidirPlanMes, REALES) y «Planes por convertir» en seco (lib/plan-convertir.ts).
//   A quién puede: roles, dinero, ciudad, lo suyo, el motivo · B pagado: se dio, no se dio, al mes que viene · C sin pagar: se cobra una vez o se cierra · D el cobro sin aplicar · E lo que no se
//   decide todavía (disputa, devolución en camino o fallida, cobro en camino) y lo que el banco ya devolvió · F dos visitas · G cambió mientras se miraba, y la devolución que falla vuelve a la cola
//   H lo que queda después: ni el barrido ni cancelar el plan lo deshacen · J dos personas a la vez, con conexiones DE VERDAD · K el informe en seco no escribe
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. A–H, en UNA transacción que se deshace; J y K confirman, con datos que dejan cerrados.
// Uso: node pruebas/e2e/plan-meses-colas.cjs [rondas de J]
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
      await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ($1, $2, 0, 'acct_sim_x', 'succeeded', $2, 'pm_sim_visa_4242')`, [pi, PRECIO]);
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


    // El equipo: quién decide se cambia en `yoSoy`. Los permisos y las colas de cada rol salen de la base, como en la app.
    const jefe = await persona('Jefa'), rolDe = async (u, rol) => q(`insert into staff_members (user_id, role, cities, status, added_by) values ($1, $2, '{}', 'active', $1)`, [u, rol]); await rolDe(jefe, 'admin');
    let yoSoy = null; const auditado = [];
    const ADM = { staff: async () => yoSoy, auditar: async (c, a) => { auditado.push(a); await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]); } };
    const MATRIZ = (await q(`select role, section, action from role_permissions where allowed`).catch(() => ({ rows: [] }))).rows, ROLCOLA = (await q(`select role from queue_roles where queue = 'plan' and allowed order by role`)).rows.map((r) => r.role).join();
    const S = (rol, x = {}) => ({ id: jefe, roles: [rol], role: rol, cities: [], ciudadesRol: [], colas: ['plan', 'disputa'], puede: (s, a) => (x.sin ?? []).every((n) => n !== `${s}:${a}`), ...x });
    const AC = cargarApp('apps/web/app/admin/acciones-colas.ts', { ...STUBS, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin-colas.ts': { exigirCola: async () => null, colasVisibles: (s) => s.colas, casoSoloAdmin: () => false }, 'apps/web/lib/admin.ts': ADM }, REF);
    const CB = L('cobros'), PC = L('plan-cola'), HOY = hoy, AYER = mas(-1);
    const casoDe = async (p, f) => (await v1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('plan', 'plan_month', $1, $2, 'hzl', 'alta') returning id::text`, [f, p.g.b])).id;
    /* Un plan con un mes en revisión y su caso. v: cómo está su visita; pagado: con su pago en la fila. */
    // La próxima es la del mes siguiente, como en un plan de cada mes: «dentro de 25 días» caía en el mismo mes que la dudosa los primeros días, y entonces sí queda otra en pie.
    const revisa = async ({ motivo = 'visita_sin_marcar', v = 'sin_marcar', pagado = false, x = {}, estado = 'review', g } = {}) => {
      const futura = v === 'viva', dia = futura ? mas(10) : AYER, p = await plan(g ?? await negocio(), { next_visit_on: futura ? dia : mas(24, mes(AYER, 1)), next_charge_on: null, ...x });
      p.v = v === 'nada' ? null : await visita(p, dia, v === 'vencida' ? { st: 'expired', det: { mes: mes(dia) } } : v === 'dada' ? { st: 'done' } : {}); p.m = mes(dia);
      p.pid = pagado ? await pago(p, dia, estado === 'refunded' ? 'refunded' : 'captured') : null; p.f = await fila(p, p.m, estado, p.pid, motivo); p.caso = await casoDe(p, p.f); return p; };
    const ver = (p) => PC.mesDeLaCola(jefe, p.f), decide = async (p, que, x = {}) => { yoSoy = 'soy' in x ? x.soy : S('admin'); const o = (await ver(p))?.opciones[que]; return AC.decidirPlanMes(p.caso, que, x.motivo ?? 'Lo confirmó el negocio', x.visto ?? o?.visto ?? 'nada'); };
    const fin = async (p) => { const f = await v1(`select m.state as st, m.motivo, m.payment_id::text as pago from plan_months m where m.id = $1`, [p.f]), t = await v1(`select count(*)::int as n, coalesce(sum(refunded_cents), 0)::int as dev from payments where operation_id = $1 and kind = 'plan'`, [p.op]),
      q0 = await v1(`select status as st, decision, reason, decided_by::text as por from queue_items where id = $1`, [p.caso]); return { fila: `${f.st}/${f.motivo}`, pago: f.pago, cobros: t.n, dev: t.dev, caso: q0.st, decision: q0.decision, por: q0.por, visita: p.v ? await stv(p.v) : null }; };
    const barre = (p) => PL.barrerPlanes({ numero: p.num }), es = (r) => r.mensaje, igual = (a, b) => Object.entries(b).every(([k, v]) => a[k] === v);

    console.log('A · Quién puede');
    { const p = await revisa({ pagado: true }), intacto = async () => igual(await fin(p), { fila: 'review/visita_sin_marcar', caso: 'open', dev: 0, visita: 'confirmed' });
      ok(ROLCOLA === 'admin,finanzas,lectura', 'ven la cola los mismos roles que «Disputas con el banco»', ROLCOLA);
      ok(ROLCOLA === (await q(`select role from queue_roles where queue = 'disputa' and allowed order by role`)).rows.map((r) => r.role).join(), 'y siguen iguales a los de esa cola');
      let r = await decide(p, 'no_dio', { soy: null }); ok(!r.ok, 'sin sesión del equipo: no');
      for (const [n, soy, dice] of [['sin permiso de decidir colas', S('lectura', { sin: ['colas:aprobar'] }), /solo puede ver/], ['sin permiso de dinero', S('soporte', { sin: ['tx:aprobar'] }), /no decide sobre dinero/], ['sin esta cola', S('moderador', { colas: ['rep'] }), /no existe/], ['de otra ciudad', S('finanzas', { cities: ['aln'] }), /no existe/]]) {
        for (const que of ['dio', 'no_dio', 'mes']) { r = await decide(p, que, { soy }); ok(!r.ok && dice.test(es(r)) && (await intacto()), `${n}: «${que}» no pasa y nada cambia`, r); } }
      r = await decide(p, 'no_dio', { motivo: 'no' }); ok(!r.ok && /motivo/.test(es(r)) && (await intacto()), 'sin motivo: no', r);
      r = await decide(p, 'otra', { visto: 'x' }); ok(!r.ok && (await intacto()), 'una decisión que no existe: no', r);
      r = await decide(p, 'no_dio', { soy: S('admin', { id: yo }) }); ok(!r.ok && /es tuyo/.test(es(r)) && (await intacto()), 'el plan de su propia persona: lo decide otra', r);
      r = await decide(p, 'no_dio', { soy: S('admin', { id: p.g.du }) }); ok(!r.ok && /negocio tuyo/.test(es(r)) && (await intacto()), 'el de un negocio suyo: lo decide otra', r);
      r = await decide(p, 'dio', { soy: S('finanzas', { cities: ['hzl'] }) }); ok(r.ok && (await fin(p)).caso === 'decided', 'Finanzas de esa ciudad: sí', r); }

    console.log('B · Con el mes pagado');
    { const p = await revisa({ pagado: true }), m = await ver(p); ok(m.opciones.dio.efecto === 'queda' && m.opciones.no_dio.efecto === 'devuelve' && m.opciones.no_dio.cents === PRECIO && /\$149/.test(m.opciones.no_dio.dice.es) && m.opciones.mes.efecto === 'pasa', 'antes de tocar dice qué hace cada una y cuánto', m.opciones);
      avisados.length = 0; const r = await decide(p, 'dio', { motivo: 'motivo interno XYZ' }), f = await fin(p);
      ok(r.ok && igual(f, { fila: 'paid/equipo', pago: p.pid, cobros: 1, dev: 0, caso: 'decided', decision: 'dio', por: jefe, visita: 'done' }), 'se dio: queda pagado, ni cobro ni devolución, y la visita queda hecha', [r, f]);
      const a = auditado.at(-1); ok(a.action === 'plan.mes_dio' && a.targetId === p.num && a.reason === 'motivo interno XYZ' && a.actor === jefe, 'queda en la auditoría con quién y por qué', a);
      const tpls = avisados.map((x) => x.tpl).sort().join(); ok(tpls === 'biz_plan_mes_decidido,plan_mes_decidido' && !JSON.stringify(avisados).includes('XYZ'), 'la persona y el negocio lo saben, sin el motivo del equipo', avisados);
      const r2 = await decide(p, 'no_dio', { visto: m.opciones.no_dio.visto }); ok(!r2.ok && /ya se decidió/.test(es(r2)) && (await fin(p)).dev === 0, 'otra vez: ya se decidió', r2); }
    { const p = await revisa({ pagado: true }), r = await decide(p, 'no_dio'), f = await fin(p); ok(r.ok && igual(f, { fila: 'refunded/devuelto', cobros: 1, dev: PRECIO, caso: 'decided', decision: 'no_dio', visita: 'equipo' }), 'no se dio: vuelve entero y la visita se quita', [r, f]);
      const c = await v1(`select count(*)::int as n, min(initiated_by) as por, min(actor_id::text) as quien from refunds where payment_id = $1`, [p.pid]); ok(c.n === 1 && c.por === 'admin' && c.quien === jefe, 'una sola devolución, a nombre de quien decidió', c); }
    { const p = await revisa({ pagado: true }), rid = await anotar(p.pid, 4000); await CO.cerrarDevolucionPago(rid, `re_sim_${rid}`); await q(`update plan_months set state = 'review', motivo = 'visita_sin_marcar' where id = $1`, [p.f]);
      const m = await ver(p), r = await decide(p, 'no_dio'), f = await fin(p); ok(m.opciones.no_dio.cents === PRECIO - 4000 && r.ok && f.dev === PRECIO, 'con una parte ya devuelta: vuelve lo que queda, nunca más', [m.opciones.no_dio, f]); }
    { const p = await revisa({ pagado: true, v: 'vencida' }), r = await decide(p, 'mes'), f = await fin(p), o = await v1(`select month::text as m, state as st, motivo from plan_months where plan_id = $1 and payment_id = $2 and state = 'paid'`, [p.id, p.pid]);
      ok(r.ok && f.fila === 'moved/equipo' && f.dev === 0 && f.cobros === 1 && o?.m > p.m && o.motivo === 'credito', 'al mes que viene: el pago pasa y nada se cobra ni se devuelve', [r, f, o]); await barre(p); ok((await fin(p)).cobros === 1, 'y ese mes no se cobra otra vez'); }
    { const p = await revisa({ pagado: true, v: 'dada', motivo: 'dos_visitas' }), m = await ver(p), r = await decide(p, 'mes', { visto: `pasa:${PRECIO}::0` }); ok(m.opciones.mes === null && !r.ok && (await fin(p)).caso === 'open', 'con la visita dada no se pasa', r); }
    { const p = await revisa({ pagado: true, x: { status: 'cancelled' } }), m = await ver(p); ok(m.opciones.mes === null && m.opciones.no_dio.efecto === 'devuelve', 'con el plan cancelado no hay mes que viene', m.opciones); }
    { const p = await revisa({ pagado: true, v: 'viva' }), m = await ver(p); ok(m.opciones.dio === null && m.opciones.no_dio, 'una visita por venir no se puede dar por hecha', m.opciones); }

    console.log('C · Sin pagar');
    for (const v of ['sin_marcar', 'vencida']) { const p = await revisa({ v }), m = await ver(p), r = await decide(p, 'dio'), f = await fin(p); ok(m.opciones.dio.efecto === 'cobra' && m.opciones.dio.cents === PRECIO && m.opciones.mes === null && r.ok && /Se cobraron/.test(es(r)) && igual(f, { fila: 'paid/pagado', cobros: 1, dev: 0, caso: 'decided', visita: 'done' }), `se dio (${v}): se cobra una vez`, [r, f]);
      const tt = await v1(`select o.status as st, o.total_cents as a, t.total as b from operations o cross join lateral cita_total_final(o.id) t where o.kind = 'appointment' and o.details->>'plan' = $1 and o.status = 'done' limit 1`, [p.num]); ok(tt && tt.a === tt.b, `la visita se cierra con su total final (${v})`, tt);
      await barre(p); await barre(p); ok((await fin(p)).cobros === 1, `y el barrido no cobra otra vez (${v})`); }
    for (const v of ['sin_marcar', 'vencida']) { const p = await revisa({ v }), r = await decide(p, 'no_dio'), f = await fin(p); await barre(p); ok(r.ok && igual(await fin(p), { fila: 'skipped/equipo', cobros: 0, dev: 0, caso: 'decided' }), `no se dio (${v}): se cierra sin cobro y el barrido no lo cobra`, [r, f]); }
    { const p = await revisa({ v: 'dada', motivo: 'sin_cobrar', x: { status: 'cancelled', fail_count: 3 } }), r = await decide(p, 'dio'), f = await fin(p); ok(r.ok && igual(f, { fila: 'paid/pagado', cobros: 1, caso: 'decided' }), 'plan cancelado con su visita dada y sin cobrar: se cobra', [r, f]); }
    { const p = await revisa({ x: { status: 'paused', pause_reason: null, fail_count: 3 } }), m = await ver(p), r = await decide(p, 'dio'), f = await fin(p); ok(m.opciones.dio.efecto === 'cobra_luego' && r.ok && f.fila === 'open/equipo' && f.cobros === 0, 'en pausa por su tarjeta: lo dice y queda por cobrar', [m.opciones.dio, r, f]); await tx((c) => M.alDia(c, p.id, async () => false)); ok((await fin(p)).fila === 'open/equipo', 'y nadie lo vuelve a dudar'); }

    for (const pagado of [true, false]) for (const como of ['nadie', 'tarde']) for (const que of ['dio', 'no_dio']) { const p = await revisa({ pagado, motivo: 'nadie_sin_reponer' }); await q(como === 'nadie' ? `update operations set status = 'done', status_detail = 'noshow' where id = $1` : `update operations set status = 'cancelled', cancelled_at = now(), cancel_reason = 'tarde' where id = $1`, [p.v.id ?? p.v]);
      avisados.length = 0; const m = await ver(p), r = await decide(p, que), f = await fin(p), t = avisados.find((x) => x.tpl === 'plan_mes_decidido'); await barre(p); const g = await fin(p);
      ok(m.opciones.dio && r.ok && g.caso === 'decided' && (que === 'dio' ? /cuenta como hecha/.test(JSON.stringify(t)) && g.fila === (pagado ? 'paid/equipo' : 'paid/pagado') && g.cobros === 1 && g.dev === 0 : pagado ? g.dev === PRECIO : g.fila === 'skipped/equipo' && g.cobros === 0), `${como === 'nadie' ? 'no había nadie' : 'cancelada tarde'}, ${pagado ? 'pagada' : 'sin pagar'}, ${que}: el equipo decide y el dinero hace eso`, [m.opciones, r, f, g, t]); }

    console.log('D · El cobro que no se aplicó');
    const sinAplicar = async () => { const p = await revisa({ motivo: 'cobro_sin_aplicar' }); p.pid = await pago(p, AYER); return p; };
    { const p = await sinAplicar(), m = await ver(p), r = await decide(p, 'dio'), f = await fin(p); await barre(p); ok(m.opciones.dio.efecto === 'queda' && r.ok && igual(await fin(p), { fila: 'paid/equipo', pago: p.pid, cobros: 1, dev: 0 }), 'se dio: ese cobro paga su mes, sin cobrar otra vez', [m.opciones, r, f]); }
    { const p = await sinAplicar(), r = await decide(p, 'no_dio'), f = await fin(p); ok(r.ok && igual(f, { fila: 'refunded/devuelto', cobros: 1, dev: PRECIO }), 'no se dio: ese cobro vuelve entero', [r, f]); }
    { const p = await sinAplicar(); const rid = await anotar(p.pid, PRECIO); await CO.cerrarDevolucionPago(rid, `re_sim_${rid}`); const m = await ver(p), r = await decide(p, 'dio'), f = await fin(p); await barre(p); ok(m.opciones.dio.efecto === 'ya_volvio' && r.ok && igual(await fin(p), { fila: 'refunded/equipo', cobros: 1, dev: PRECIO }), 'si ya se devolvió desde Transacciones: se cierra y no se cobra otra vez', [m.opciones, r, f]); }

    console.log('E · Lo que todavía no se decide, y lo que el banco ya devolvió');
    const trabado = async (p, re, n) => { const m = await ver(p), L = []; for (const que of ['dio', 'no_dio', 'mes']) L.push(await decide(p, que, { visto: `devuelve:${PRECIO}::1` })); const f = await fin(p); ok(m.traba && re.test(m.traba.es) && Object.values(m.opciones).every((o) => !o) && L.every((r) => !r.ok && re.test(es(r))) && f.caso === 'open' && /^review/.test(f.fila), `${n}: dice por qué y nada se mueve`, [m.traba, L, f]); };
    { const p = await revisa({ pagado: true }); await disputa(p.pid, 'needs_response'); await trabado(p, /disputa/, 'disputa abierta'); }
    for (const que of ['dio', 'no_dio']) { const p = await revisa({ pagado: true }), sid = await disputa(p.pid, 'needs_response'); await DI.cerrarDisputa(sid, 'lost'); const m = await ver(p), r = await decide(p, que), f = await fin(p); await barre(p); ok(m.opciones[que].efecto === 'ya_volvio' && r.ok && igual(await fin(p), { fila: 'refunded/equipo', cobros: 1, dev: 0, caso: 'decided' }), `disputa perdida, ${que}: se cierra sin mover dinero ni cobrar otra vez`, [m.opciones, r, f]); }
    { const p = await revisa({ pagado: true }); await anotar(p.pid, PRECIO); await trabado(p, /devolución de este cobro en camino/, 'devolución en camino'); }
    { const p = await revisa({ pagado: true }), rid = await anotar(p.pid, PRECIO); await falla(rid, PRECIO); await trabado(p, /falló/, 'devolución fallida'); }
    { const p = await revisa(); await q(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail) values ('plan', $1, $2, $3, $4, 'hzl', $5, $6, 0, 'acct_sim_x', $7, $8, '{}')`, [p.id, `periodo-${p.m}`, p.op, p.g.b, yo, PRECIO, PM, `plan-${p.id}-${p.m}-camino`]); await trabado(p, /va en camino/, 'cobro en camino'); }
    { const p = await revisa({ pagado: true }); await pago(p, AYER === p.m ? mas(1, p.m) : p.m); await trabado(p, /dos cobros/, 'dos cobros del mes'); }
    { const p = await revisa({ pagado: true, estado: 'refunded', motivo: 'devuelto_con_visita', v: 'viva' }), r = await decide(p, 'no_dio'), f = await fin(p); ok(r.ok && igual(f, { fila: 'refunded/equipo', dev: PRECIO, caso: 'decided', visita: 'equipo' }), 'devuelto con la visita en pie: la visita se quita, sin más dinero', [r, f]); }

    console.log('F · Dos visitas en el mes');
    { const p = await revisa({ motivo: 'dos_visitas', pagado: true, v: 'dada' }), otra = await visita(p, mes(AYER) === mes(mas(1)) ? mas(1) : AYER), r = await decide(p, 'dio'), f = await fin(p); ok(r.ok && igual(f, { fila: 'paid/equipo', visita: 'done', dev: 0 }) && (await stv(otra)) === 'equipo', 'se dio una: la otra se quita y se paga una vez', [r, f, await stv(otra)]); }
    { const p = await revisa({ motivo: 'dos_visitas', v: 'dada' }), otra = await visita(p, AYER, { st: 'done' }), r = await decide(p, 'dio'); await barre(p); ok(r.ok && (await fin(p)).cobros === 1 && (await stv(otra)) === 'done', 'se dieron las dos: se cobra un mes', r); }

    console.log('G · Lo que cambia por el camino');
    { const p = await revisa({ pagado: true }), m = await ver(p), rid = await anotar(p.pid, 4000); await CO.cerrarDevolucionPago(rid, `re_sim_${rid}`); await q(`update plan_months set state = 'review', motivo = 'visita_sin_marcar' where id = $1`, [p.f]); const r = await decide(p, 'no_dio', { visto: m.opciones.no_dio.visto }); ok(!r.ok && /cambió mientras/.test(es(r)) && igual(await fin(p), { caso: 'open', dev: 4000 }), 'si ya no es lo que se vio, no decide y dice lo de ahora', r); }
    { const p = await revisa({ pagado: true }), m = await ver(p), d = await tx((c) => PC.decidirMes(c, { fila: p.f, que: 'no_dio', visto: m.opciones.no_dio.visto, quien: jefe }, async () => { await c.query(`update queue_items set status = 'decided', decided_at = now(), decision = 'no_dio' where id = $1`, [p.caso]); }, (y) => CB.anotarDevolucionPago(c, { ...y, por: 'admin', actorId: jefe, nadieMira: true, sinVisita: true }), 'prueba')); await falla(d.dev, PRECIO); const f = await v1(`select state as st, motivo from plan_months where id = $1`, [p.f]); ok(f.st === 'review' && f.motivo === 'devolucion_fallida' && (await caso({ id: p.f })) === 'decided,open', 'la devolución que falla después: el mes vuelve a la cola', f); }
    { const p = await revisa({ pagado: true }), m = await ver(p); let cayo = false; await tx((c) => PC.decidirMes(c, { fila: p.f, que: 'no_dio', visto: m.opciones.no_dio.visto, quien: jefe }, async () => { throw new PC.NoSeDecide({ es: 'x', en: 'x' }); }, (y) => CB.anotarDevolucionPago(c, { ...y, por: 'admin', actorId: jefe, nadieMira: true, sinVisita: true }), 'prueba')).catch(() => { cayo = true; }); ok(cayo && igual(await fin(p), { fila: 'review/visita_sin_marcar', visita: 'confirmed', dev: 0 }), 'si el caso no se puede tomar, no queda nada a medias'); }

    console.log('H · Después de decidir');
    { const p = await revisa({ pagado: true, v: 'vencida' }), r = await decide(p, 'dio'); await barre(p); await tx((c) => PL.mesesAlDia(c, { id: p.id, numero: p.num }, E)); const f = await fin(p), rep = await v1(`select count(*)::int as n from operations where details->>'repone' = $1`, [p.v.num]); ok(r.ok && f.fila === 'paid/equipo' && rep.n === 0, 'dada por el equipo: el barrido no la repone ni la vuelve a dudar', [f, rep]);
      const B = L('plan-botones'), z = await tx((c) => B.vaciarPlan(c, yo, p.num)); ok(z.devs.length === 0 && z.trabados.length === 0 && (await fin(p)).dev === 0, 'y si la persona cancela el plan, ese mes no se devuelve', z); }
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally { await C.query('rollback').catch(() => undefined); await C.end(); }

  console.log('J · Dos personas a la vez, con dos conexiones');
  const pool = new Pool({ connectionString: ENT.DBURL, max: 8 }), w = (t, p) => pool.query(t, p), w1 = async (t, p) => (await w(t, p)).rows[0], b = `pj-${RUN}`; let hecho = false;
  const txR = async (f) => { const c = await pool.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); } };
  try {
    // La pasarela simulada, con estas conexiones: la de A–H guarda en C, que ya se cerró, y ninguna devolución salía (quedaba «en camino» con «error»).
    const D2 = { db: () => pool, tx: txR, txAuditada: async (_a, f) => txR(f) }, S2 = { ...STUBS, 'apps/web/lib/db.ts': D2, 'apps/web/lib/pagos/pasarela.ts': cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D2, 'next/headers': nextHeaders }, REF) }, LR = (f) => cargarApp(`apps/web/lib/${f}.ts`, S2, REF), CO = LR('cobros'), DI = LR('disputas'), M = LR('plan-meses');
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
    // Un mes en revisión con su caso; la visita ya pasó sin marcar.
    const j1 = await per('Jefa'), j2 = await per('Otra'); let turno = 0;
    const accion = (quien) => cargarApp('apps/web/app/admin/acciones-colas.ts', { ...S2, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin-colas.ts': { exigirCola: async () => null, colasVisibles: () => ['plan'], casoSoloAdmin: () => false },
      'apps/web/lib/admin.ts': { staff: async () => ({ id: quien, cities: [], roles: ['admin'], puede: () => true }), auditar: async (c, a) => { await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, reason) values ('staff', $1, $2, $3, $4, $5)`, [a.actor, a.action, a.targetKind, a.targetId, a.reason]); } } }, REF);
    const A1 = accion(j1), A2 = accion(j2), PC = LR('plan-cola');
    const enCola = async () => { const p = await nuevo(); await w(`update operations set details = details || jsonb_build_object('svcId', $2::text, 'casa', '{"dir":"100 W Broad St","tenure":"dueno"}'::jsonb) where id = $1`, [p.op, it]);
      await w(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ($1, $2, 0, 'acct_sim_x', 'succeeded', $2, 'pm_sim_visa_4242')`, [p.pi, N]); p.num = (await w1(`select number as n from operations where id = $1`, [p.op])).n;
      await w(`update operations set scheduled_at = now() - interval '1 day' where kind = 'appointment' and details->>'plan' = $1`, [p.num]);
      const ay = (await w1(`select ((now() at time zone 'America/New_York')::date - 1)::text as d`)).d, m = `${ay.slice(0, 7)}-01`;
      const f = (await w1(`insert into plan_months (plan_id, city_id, month, state, motivo) values ($1, 'hzl', $2, 'review', 'visita_sin_marcar') on conflict (plan_id, month) do update set state = 'review', motivo = 'visita_sin_marcar' returning id::text`, [p.id, m])).id;
      if (f !== p.f) { await w(`update plan_months set state = 'skipped', payment_id = null, motivo = 'prueba' where id = $1`, [p.f]); await w(`update plan_months set payment_id = $2 where id = $1`, [f, p.pid]); p.f = f; }
      p.caso = (await w1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('plan', 'plan_month', $1, $2, 'hzl') returning id::text`, [f, b])).id; p.o = (await PC.mesDeLaCola(j1, f)).opciones; turno++; return p; };
    const quedo = async (p) => w1(`select q.decision, q.decided_by::text as por, (select count(*)::int from audit_entries a where a.target_kind = 'plan' and a.target_id = $2) as aud, (select count(*)::int from refunds r where r.payment_id = $3 and r.status = 'done') as devs from queue_items q where q.id = $1`, [p.caso, p.num, p.pid]);
    const una = (A, que) => (p) => A.decidirPlanMes(p.caso, que, 'Dos a la vez', p.o[que].visto);
    const duelo = async (n, x, y) => { const Q = []; await carrera(n, enCola, async (p) => { const r = await una(A1, x)(p); p.r1 = r; return r; }, async (p) => { const r = await una(A2, y)(p); p.r2 = r; Q.push(p); return r; }, (z, r1, r2) => r1.ok !== r2.ok && /ya se decidió/.test((r1.ok ? r2 : r1).mensaje));
      const mal = []; for (const p of Q) { const d = await quedo(p), g = p.r1.ok ? [x, j1] : [y, j2]; if (d.decision !== g[0] || d.por !== g[1] || d.aud !== 1 || d.devs !== (g[0] === 'no_dio' ? 1 : 0)) mal.push([d, g]); } ok(Q.length === RONDAS && !mal.length, `${n}: decide una, una auditoría y el dinero de esa decisión`, mal.slice(0, 2)); };
    await duelo('se dio y no se dio', 'dio', 'no_dio'); await duelo('no se dio, las dos', 'no_dio', 'no_dio'); await duelo('no se dio y pasar al mes que viene', 'no_dio', 'mes');
    await carrera('no se dio y una disputa del banco', enCola, una(A1, 'no_dio'), (p) => DI.registrarDisputa({ stripeId: `dp6_${p.pid}_${RUN}`, pi: p.pi, amount: N, reason: 'general', dueBy: null, simulated: true }), (z, r1) => (r1.ok ? z.dev === N : z.dev === 0 && z.st === 'review'));

    console.log('K · «Planes por convertir», en seco');
    { const PV6 = LR('plan-convertir'), foto = async () => JSON.stringify([await w1(`select count(*)::int as n, max(id) as u, max(updated_at) as t from plan_months`), await w1(`select count(*)::int as n, max(updated_at) as t, count(next_charge_on)::int as nc from plan_subscriptions`), await w1(`select count(*)::int as n from queue_items where queue = 'plan'`), await w1(`select count(*)::int as n from operation_events`), await w1(`select count(*)::int as n from audit_entries`)]);
      const de = await nuevo(false), viejo = {}; // uno vendido antes del registro por mes: igual que otro, sin filas
      viejo.op = (await w1(`insert into operations (number, kind, city_id, business_id, user_id, status, confirmed_at, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) select 'PL-' || nextval('plan_seq'), kind, city_id, business_id, user_id, status, confirmed_at, scheduled_at, details, subtotal_cents, total_cents, pay_mode, gen_random_uuid(), true from operations where id = $1 returning id::text`, [de.op])).id;
      await w(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, payment_method, charge_day, first_visit_on, next_visit_on, status, charges_ok, next_charge_on) select $2, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, payment_method, charge_day, first_visit_on, next_visit_on, 'active', 0, current_date + 25 from plan_subscriptions where id = $1`, [de.id, viejo.op]);
      const num = (await w1(`select number as n from operations where id = $1`, [viejo.op])).n, soy = (x) => ({ id: j1, cities: [], puede: () => true, ...x });
      const antes = await foto(), r = await PV6.planesPorConvertir(soy(), 'todos', null), rr = await PV6.planesPorConvertir(soy(), 'revision', null); ok((await foto()) === antes, 'no escribe nada: ni filas, ni planes, ni casos, ni auditoría');
      const n = (await w1(`select count(*)::int as n from plan_subscriptions s where s.visit_months is null and not exists (select 1 from plan_months m where m.plan_id = s.id)`)).n, suma = r.casos.reduce((a, c) => a + c.filas, 0), directo = (await txR(async (c) => { await LR('acceso-db').ponerAcceso(c, { sistema: 'planes' }); return (await c.query(`select count(*)::int as n, (count(*) filter (where k.estado = 'review'))::int as rv from plan_subscriptions s cross join lateral plan_meses_calcular(s.id) k where not exists (select 1 from plan_months m where m.plan_id = s.id)`)).rows[0]; }));
      ok(r.mirados === n && suma === directo.n && r.revision.filas === directo.rv, 'las cuentas son las de la conversión', [r.mirados, n, suma, directo]);
      let todos = [], d = null; do { const x = await PV6.planesPorConvertir(soy(), 'todos', d); todos.push(...x.lista); d = x.sigue; } while (d); ok(todos.length === n && new Set(todos.map((x) => x.numero)).size === n && todos.some((x) => x.numero === num), 'la lista trae cada plan una vez, con su número para abrirlo', [todos.length, n]);
      ok(rr.lista.every((x) => x.revisa.length), 'el filtro deja solo los que irían a revisión'); const otraC = await PV6.planesPorConvertir(soy({ cities: ['aln'] }), 'todos', null); ok(!otraC.lista.some((x) => x.numero === num), 'solo los de sus ciudades');
      ok((await PV6.planesPorConvertir(soy({ puede: (s) => s !== 'tx' }), 'todos', null)) === null, 'sin permiso de ver cobros: nada'); }
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally {
    if (hecho) for (const t of [`update plan_subscriptions set status = 'cancelled', next_charge_on = null where business_id = $1`, `update queue_items set status = 'decided', decision = 'resuelta' where business_id = $1 and status = 'open'`,
      `update refunds set status = 'failed', last_error = 'prueba' where status = 'pending' and payment_id in (select id from payments where business_id = $1)`, `update operations set status = 'cancelled' where business_id = $1 and status = 'confirmed'`, `update businesses set status = 'closed' where id = $1`]) await w(t, [b]).catch((e) => console.log(`  (al cerrar: ${e.message})`));
    await pool.end();
  }
  console.log(`\n${fallas ? '✗' : '✓'} ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
