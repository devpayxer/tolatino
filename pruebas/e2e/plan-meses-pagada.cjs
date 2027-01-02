// 24 dic (KG + JP, pieza 2; dinero) · «¿Está pagada esta visita del plan?» por mes (1271): con fila en plan_months manda la fila; sin fila, todo igual que antes. Las funciones REALES.
//   A la señal de siempre: sin filas, el disparador operations_partes y operacion_en_curso contestan lo mismo que las definiciones de 0555 y 0556 (se corren las dos)
//   B visitaYaPagada con cada estado, sin fila, con repuesta que cruza de mes y con meses fijos · C el disparador con el negocio oculto, en borrador y ido, y con la cuenta borrándose
//   D operacion_en_curso · E frenarPlan y las visitas que se quitan · F el tercer «no» del banco, el negocio sin cuenta y el cambio de dueño · G saltar y cancelar · H la repuesta que vuelve
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. Todo en UNA transacción que se deshace: corre dos veces seguidas.
// Uso: node pruebas/e2e/plan-meses-pagada.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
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
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS, REF);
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
    // La fila de un mes. Los pagos de las pagadas y las devueltas llevan un propósito lejano: así la señal de siempre no los ve en ese mes.
    let lejos = 0;
    const fila = async (p, m, st) => { const pid = ['paid', 'refunded', 'moved'].includes(st) ? await pago(p, mas(-400 - 31 * ++lejos), st === 'refunded' ? 'refunded' : 'captured') : null;
      await q(`insert into plan_months (plan_id, city_id, month, state, payment_id, motivo) values ($1, 'hzl', $2, $3, $4, 'prueba')`, [p.id, m, st, pid]); return pid; };
    const enTx = (f) => tx(async (c) => f(c)), pagada = (num) => enTx((c) => PL.visitaYaPagada(c, num));
    const nace = async (f) => { try { await f(); return 'nace'; } catch (e) { const m = /^parte_fuera:(\w+)$/.exec(e.message); if (!m) throw e; return m[1]; } };
    const curso = async (p) => (await v1(`select operacion_en_curso($1) as v`, [p.op])).v;
    const st = async (c) => { const r = await v1(`select status, cancel_reason as razon from operations where id = $1`, [c.id]); return r.status === 'cancelled' ? r.razon : r.status; };
    const deshacer = async (f) => { const s = `d_${++n}`; await cola; await C.query(`savepoint ${s}`); try { return await f(); } finally { await cola; await C.query(`rollback to savepoint ${s}`); } };
    const ESTADOS = ['open', 'review', 'moved', 'skipped', 'refunded'], V = mas(10), MV = mes(V), DE = mas(4, mes(V, -1));

    console.log('A · Sin filas: lo mismo que antes');
    { const g = await negocio(), mundos = [];
      for (const senal of [PAGA, DEBE, { charges_ok: 1, next_charge_on: V }]) for (const s of ['active', 'paused', 'cancelled']) for (const prox of [V, mas(-1), mas(-3)]) for (const fijos of [null, [4, 10]])
        mundos.push([await plan(g, { ...senal, ...(s === 'cancelled' ? { next_charge_on: null, cancelled_at: new Date() } : {}), status: s, next_visit_on: prox, visit_months: fijos }), `${s}/${prox}/${senal.next_charge_on}/${!!fijos}`]);
      const mirar = async () => { const R = [];
        for (const e of ['active', 'hidden', 'draft', 'suspended', 'closed']) { await estado(g, e); for (const [p, m] of mundos) for (const det of [{}, { repone: 'C-1', reponeDe: DE }]) R.push(`${e} ${m} ${det.repone ? 'repuesta' : 'visita'} ${await deshacer(() => nace(() => visita(p, V, { det })))}`); }
        await estado(g, 'active'); for (const [p, m] of mundos) R.push(`curso ${m} ${await curso(p)}`); return R; };
      const MD = path.join(ENT.RAIZ, 'packages/db/migrations'), de = (f, fn) => { const m = new RegExp(`create or replace function ${fn}\\([\\s\\S]*?\\$\\$[\\s\\S]*?\\$\\$;`).exec(require('fs').readFileSync(path.join(MD, f), 'utf8')); if (!m) throw new Error(`no está ${fn} en ${f}`); return m[0]; };
      const ahora = await mirar(), antes = await deshacer(async () => { await q(de('0555_partes_vivas.sql', 'operations_partes')); await q(de('0556_lo_vivo_con_tope.sql', 'operacion_en_curso')); return mirar(); });
      const dif = ahora.filter((x, i) => x !== antes[i]), hay = (t) => ahora.some((x) => x.endsWith(t));
      ok(ahora.length === antes.length && !dif.length && hay('nace') && hay('negocio') && hay('true') && hay('false'), `${ahora.length} casos: el disparador y «en curso» contestan lo mismo que 0555 y 0556`, dif.slice(0, 5)); }

    console.log('B · visitaYaPagada');
    { const g = await negocio();
      { const p = await plan(g), v = await visita(p, V), w = await visita(p, V, { det: { repone: 'C-1', reponeDe: DE } }); ok((await pagada(v.num)) === false, 'sin fila y sin cobro de su mes: no'); await pago(p, mas(3, MV)); ok((await pagada(v.num)) === true && (await pagada(w.num)) === false, 'sin fila: el cobro de su mes de calendario, como siempre (y la repuesta, el de la original)'); }
      // Se cobra el mismo día de la compra (hace 5): ese cobro corre hasta un mes después y cubre la visita de dentro de 10, sea el día del mes que sea (con el día 12 fijo, del 2 al 16 no la cubría).
      { const p = await plan(g, { visit_months: [4, 10], charge_day: Number(mas(-5).slice(8)) }), v = await visita(p, V); await pago(p, mas(-5)); ok((await pagada(v.num)) === true, 'meses fijos: el cobro que corre ese día, como siempre'); }
      { const p = await plan(g, DEBE), v = await visita(p, V); await fila(p, MV, 'paid'); ok((await pagada(v.num)) === true, 'fila pagada: sí, aunque la señal de siempre diga que no'); }
      for (const e of ESTADOS) { const p = await plan(g), v = await visita(p, V); await pago(p, mas(3, MV)); await fila(p, MV, e); ok((await pagada(v.num)) === false, `fila «${e}»: no, aunque la señal de siempre diga que sí`); }
      { const p = await plan(g, DEBE), r = await visita(p, V, { det: { repone: 'C-1', reponeDe: DE } }), v = await visita(p, V); await fila(p, mes(DE), 'paid'); await fila(p, MV, 'open'); ok((await pagada(r.num)) === true && (await pagada(v.num)) === false, 'la repuesta que cruza de mes: la fila del mes de la original'); }
      { const p = await plan(g), r = await visita(p, V, { det: { repone: 'C-1', reponeDe: DE } }); await pago(p, mas(1, mes(DE))); await fila(p, MV, 'open'); ok((await pagada(r.num)) === true, 'su mes sin fila y el siguiente con fila: decide la señal de siempre para el suyo'); } }

    console.log('C · El disparador (interruptor encendido)');
    { const g = await negocio();
      for (const e of ['hidden', 'draft']) { await estado(g, 'active'); const P = {}; for (const s of ['paid', ...ESTADOS]) { P[s] = await plan(g, s === 'paid' ? DEBE : PAGA); await fila(P[s], MV, s); } P.pausa = await plan(g, { ...PAGA, status: 'paused' }); await fila(P.pausa, MV, 'open'); P.pagPausa = await plan(g, { ...DEBE, status: 'paused' }); await fila(P.pagPausa, MV, 'paid');
        const cruza = await plan(g, DEBE), cruzaNo = await plan(g, PAGA); await fila(cruza, mes(DE), 'open'); await fila(cruza, MV, 'skipped'); await fila(cruzaNo, mes(DE), 'moved'); await fila(cruzaNo, MV, 'open');
        await estado(g, e); const R = {}; for (const k in P) R[k] = await nace(() => visita(P[k], V));
        ok(R.paid === 'nace' && R.open === 'nace' && R.pagPausa === 'nace' && ['review', 'moved', 'skipped', 'refunded', 'pausa'].every((k) => R[k] === 'negocio'), `${e}: nace la de un mes pagado o abierto; las demás, y la abierta de un plan en pausa, no`, R);
        const det = { repone: 'C-1', reponeDe: DE }; ok((await nace(() => visita(cruza, V, { det }))) === 'nace' && (await nace(() => visita(cruzaNo, V, { det }))) === 'negocio', `${e}: la repuesta que cruza de mes sigue la fila de la original`); }
      await estado(g, 'active'); const a = await plan(g), z = await plan(g), otro = await negocio(); await fila(a, MV, 'open'); await fila(z, MV, 'paid');
      for (const e of ['suspended', 'closed']) { await estado(g, e); ok((await nace(() => visita(a, V))) === 'negocio' && (await nace(() => visita(z, V))) === 'nace', `${e} (se fue): la de un mes abierto no nace; la ya pagada se da, como siempre`); }
      await estado(g, 'hidden'); await estado(otro, 'hidden'); ok((await nace(() => visita({ ...a, g: otro }, V))) === 'negocio', 'con el plan de otro negocio, no');
      await deshacer(async () => { await q(`update users set delete_at = now() + interval '30 days', status = 'deleted_pending' where id = $1`, [yo]); ok((await nace(() => visita(a, V))) !== 'nace' && (await nace(() => visita(z, V))) === 'nace', 'cuenta borrándose: la abierta no, la pagada sí'); }); }

    console.log('D · operacion_en_curso');
    { const g = await negocio(), con = async (x, F) => { const p = await plan(g, x); for (const [m, e] of F) await fila(p, m, e); return p; };
      ok((await curso(await con(DEBE, [[MV, 'paid']]))) === true, 'la próxima, pagada por su fila: en curso');
      for (const e of ESTADOS) ok((await curso(await con(PAGA, [[MV, e]]))) === false, `fila «${e}»: no la mantiene en curso`);
      const p = await con(DEBE, [[mes(DE), 'paid'], [MV, 'open']]); ok((await curso(p)) === false, 'pagado un mes sin visita por venir: no'); const r = await visita(p, V, { det: { repone: 'C-1', reponeDe: DE } }); ok((await curso(p)) === true, 'con su repuesta en el mes siguiente: sí');
      await q(`update operations set status = 'cancelled' where id = $1`, [r.id]); ok((await curso(p)) === false, 'cancelada: ya no');
      const v = await con({ ...DEBE, next_visit_on: mas(-3) }, [[mes(mas(-3)), 'paid']]); ok((await curso(v)) === false, 'la que ya pasó no la mantiene para siempre'); }

    console.log('E · El negocio o la persona se va (frenarPlan y lo que se quita)');
    { const freno = async (x, e) => { const g = await negocio(), p = await plan(g, x); if (e) await fila(p, MV, e); await estado(g, 'suspended'); return deshacer(() => PV.frenarPlan(p.id, conexion())); };
      ok((await freno(PAGA)).visita === V && (await freno(DEBE)).visita === null, 'sin fila: la visita antes del próximo cobro, como siempre');
      ok((await freno(DEBE, 'paid')).visita === V, 'fila pagada: se da'); for (const e of ESTADOS) ok((await freno(PAGA, e)).visita === null, `fila «${e}»: no se crea como pagada`);
      { const g = await negocio(), p = await plan(g, DEBE), v = await visita(p, V), r = await visita(p, mas(12), { det: { repone: 'C-1', reponeDe: DE } }), w = await visita(p, mas(45)); await fila(p, MV, 'paid'); await fila(p, mes(DE), 'open'); await fila(p, mes(mas(45)), 'open');
        await estado(g, 'suspended'); await PL.frenarPlanYa(p.id); ok((await st(v)) === 'confirmed' && (await st(r)) === 'plan_pausa' && (await st(w)) === 'plan_pausa', 'con filas: se queda la pagada y se quitan las sin pagar, también una repuesta', [await st(v), await st(r), await st(w)]); }
      { const g = await negocio(), p = await plan(g, DEBE); await fila(p, MV, 'paid'); await estado(g, 'suspended'); await PL.frenarPlanYa(p.id); ok((await v1(`select count(*)::int as n from operations where kind = 'appointment' and details->>'plan' = $1 and status = 'confirmed'`, [p.num])).n === 1, 'pagada y sin su cita todavía: se pone aunque el negocio se haya ido'); }
      { const g = await negocio(), p = await plan(g), v = await visita(p, V), w = await visita(p, mas(45)); await estado(g, 'suspended'); await PL.frenarPlanYa(p.id); ok((await st(v)) === 'confirmed' && (await st(w)) === 'plan_pausa', 'sin filas: por la fecha del próximo cobro, como siempre'); } }

    console.log('F · El tercer «no» del banco, el negocio sin cuenta y el cambio de dueño');
    // Pieza 4: con filas, el cobro que toca es el de una visita ya dada (hace dos meses), no la fecha que se escriba en el plan.
    { const DEBIDA = mas(9, mes(hoy, -2)), casos = [['tercer «no» del banco', 'plan_pausa', async () => {}, { fail_count: 2 }], ['negocio sin cuenta de cobro', 'plan_sin_cuenta', (g) => q(`update stripe_accounts set charges_enabled = false where business_id = $1`, [g.b]), {}],
        ['cambio de dueño sin cuenta', 'plan_sin_cuenta', async (g) => { const nuevo = await persona('Nora'); await q(`update business_members set status = 'removed', removed_at = now() where business_id = $1 and kind = 'owner'`, [g.b]); await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Nora')`, [g.b, nuevo]); await q(`update stripe_accounts set charges_enabled = false where business_id = $1`, [g.b]); }, {}]];
      const reales = [P.cobrarFuera, P.cobrarDirecto]; P.cobrarFuera = P.cobrarDirecto = async () => ({ ok: false, codigo: 'rechazada', mensaje: { es: 'no', en: 'no' } });
      for (const [que, razon, rompe, x] of casos) for (const filas of [true, false]) { const g = await negocio(), p = await plan(g, { charges_ok: 1, next_charge_on: hoy, charge_day: Math.min(28, Number(hoy.slice(8))), ...x }), v = await visita(p, V), w = await visita(p, mas(45)), r = await visita(p, mas(12), { det: { repone: 'C-1', reponeDe: DE } });
        if (filas) { await visita(p, DEBIDA, { st: 'done' }); await fila(p, mes(DEBIDA), 'open'); await fila(p, MV, 'paid'); await fila(p, mes(mas(45)), 'open'); await fila(p, mes(DE), 'review'); }
        await rompe(g); await PL.barrerPlanes({ numero: p.num }); const S = [await st(v), await st(w), await st(r)], s = await v1(`select status from plan_subscriptions where id = $1`, [p.id]);
        ok(s.status === 'paused' && S.join() === (filas ? `confirmed,${razon},confirmed` : `${razon},${razon},${razon}`), filas ? `${que}: la pagada por su fila y la de un mes en revisión (pieza 3) siguen; la sin pagar se quita` : `${que}, sin filas: como siempre`, { s, S }); }
      [P.cobrarFuera, P.cobrarDirecto] = reales; }

    console.log('G · Saltar y cancelar');
    { for (const que of ['saltar', 'cancelar']) for (const e of ['paid', 'open', null]) { const g = await negocio(), p = await plan(g, { ...PAGA }), v = await visita(p, V); if (e) await fila(p, MV, e); const r = await PL.planCliente(yo, p.num, que), S = await st(v);
        const F = (await q(`select state as s from plan_months where plan_id = $1 order by month`, [p.id])).rows.map((x) => x.s).join(), D = (await v1(`select count(*)::int as n from refunds x join payments y on y.id = x.payment_id where y.operation_id = $1`, [p.op])).n;
        const DS = (await q(`select x.status as s from refunds x join payments y on y.id = x.payment_id where y.operation_id = $1`, [p.op])).rows.map((x) => x.s).join(); // sin cobro de verdad en Stripe la devolución falla: a revisión, nunca perdida
        ok(r.ok && S === 'plan' && (e !== 'paid' || (que === 'saltar' ? /^moved,(skipped,)*paid/.test(F) && D === 0 : F.startsWith({ done: 'refunded', failed: 'review' }[DS] ?? '?') && !/paid/.test(F) && D === 1)), `${que}, ${e ? `fila «${e}»` : 'sin fila'}: se quita${e !== 'paid' ? '' : que === 'saltar' ? ' y su pago pasa a otro mes' : ' y vuelve entera, una vez'}`, { r, S, F, D, DS }); }
      { const g = await negocio(), p = await plan(g), v = await visita(p, V); await pago(p, mas(3, MV)); const r = await PL.planCliente(yo, p.num, 'cancelar'); ok(r.ok && (await st(v)) === 'confirmed', 'cancelar sin filas con el mes cobrado: no se quita, como siempre'); }
      { const g = await negocio(), p = await plan(g, { charges_ok: 2, next_charge_on: mas(60) }), v = await visita(p, V), w = await visita(p, mas(45)); await fila(p, MV, 'paid'); await fila(p, mes(mas(45)), 'paid'); await estado(g, 'suspended'); const r = await PL.planCliente(yo, p.num, 'cancelar');
        const A = (await q(`select subject_id as s from money_alerts where kind = 'plan_visit_lost' and business_id = $1`, [g.b])).rows.map((a) => a.s), D1 = (await v1(`select count(*)::int as n from refunds x join payments y on y.id = x.payment_id where y.operation_id = $1`, [p.op])).n;
        ok(r.ok && D1 === 2 && !A.length && (await st(w)) === 'plan' && (await st(v)) === 'plan', 'negocio ido con dos visitas pagadas: vuelven las dos, una devolución por pago', { r, A, D1 }); } }

    console.log('H · La repuesta que vuelve cuando su mes está pagado');
    { for (const e of ['paid', 'open']) { const g = await negocio(), p = await plan(g, { ...DEBE, next_charge_on: mas(40) }), o = await visita(p, mas(-2), { st: 'done', det: { repuestaPor: 'negocio', repuestaQuitada: 'C-1', repuestaVuelve: true } }); await fila(p, mes(mas(-2)), e); await PL.barrerPlanes({ numero: p.num });
        const k = (await v1(`select count(*)::int as n from operations where kind = 'appointment' and details->>'repone' = $1`, [o.num])).n; ok(k === (e === 'paid' ? 1 : 0), `fila «${e}»: ${e === 'paid' ? 'vuelve, una' : 'no vuelve'}`, k); } }
  } catch (e) { fallas++; console.log(`  ✗ se cayó: ${e.stack}`); }
  finally { await cola; await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(`\n${fallas ? '✗' : '✓'} ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
