// 23 dic (POR-2, S-46, S-48; dinero) · La tarjeta de la que depende algo vivo no se quita, por las funciones REALES del servidor (las que llama la pantalla) y con la
// pasarela simulada. Por cada cosa de lib/tarjeta-depende.ts › queDependeDe: «Quitar» dice que no y la nombra; lo que se puede cambiar pasa a otra tarjeta y la primera
// se quita; lo que espera, espera, y al terminar se quita.
//   0 carreras (dos conexiones de verdad): quitar y contratar a la vez · cambiar A por B y B por A en dos pestañas
//   1 Pro · 2 plan del Hogar · 3 renta · 4 patrocinio (negocio y evento) · 5 Mandao de cada semana y Mandao en curso · 6 retención y cobro en curso
//   7 una tarjeta que ya no está: el aviso, una vez a cada parte · 8 S-48 · 9 S-46 · 10 soltarla en Stripe, con su reintento
// Precondiciones: solo la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web ni build. Del 1 al 10, UNA transacción que se deshace. Las carreras (0) sí
// confirman (dos conexiones no se ven de otro modo): sus personas son de prueba, su negocio queda cerrado y sus planes cancelados; corre dos veces seguidas.
// Uso: node pruebas/e2e/tarjeta-depende.cjs
//   En rojo con el código de antes: TARJETA_REF=<commit> node pruebas/e2e/tarjeta-depende.cjs (apps/web de ese commit; las carreras no corren).
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client, Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 600)}`); } };
const RUN = randomBytes(4).toString('hex'), E = 'pruebas', id = () => randomUUID(), REF = process.env.TARJETA_REF ? { ref: process.env.TARJETA_REF } : {};
const nextHeaders = { cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Map([['host', 'pruebas.local']]) };
let n = 0;

/* Todo lo que comparten las dos partes, sobre la base que se le pase (la transacción que se deshace, o conexiones de verdad). */
function armar(D, q) {
  const v1 = async (t, p) => (await q(t, p)).rows[0], sesion = { id: null }, avisados = [];
  const avisos = new Proxy({ avisar: async (u, tpl, v, o) => { avisados.push({ a: 'u', tpl, v, llave: o?.unaVez }); return true; }, avisarNegocio: async (b, tpl, v, o) => { avisados.push({ a: 'b', tpl, v, llave: o?.unaVez }); return true; } },
    { get: (o, k) => (k === '__esModule' ? true : k === 'then' ? undefined : o[k] ?? (async () => true)) });
  const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D, 'next/headers': nextHeaders }, REF);
  const base = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': PAS, 'next/headers': nextHeaders };
  const CU = cargarApp('apps/web/lib/cuenta.ts', base, REF);
  const STUBS = { ...base, 'apps/web/lib/cuenta.ts': { ...CU, mismoOrigen: async () => true, yo: async () => (sesion.id ? { id: sesion.id } : null) } };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS, REF), ACC = cargarApp('apps/web/app/(app)/pago/acciones.ts', STUBS, REF);
  const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Depende', 'hzl', now(), true) returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(v1), nom])).id;
  const tarjeta = async (u) => { const pm = `pm_sim_visa_4242_${randomBytes(4).toString('hex')}`; await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', false, true, 'active')`, [u, pm]); return pm; };
  const viva = async (pm) => (await v1(`select status as st from payment_methods where stripe_pm_id = $1`, [pm])).st === 'active';
  const negocio = async (cat, mods, dueno) => { const b = `td-${RUN}-${++n}`;
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', $2, $3, 'active', $4::text[], st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [b, cat, `Depende ${b}`, mods]);
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [b, dueno]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","24:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
    return b; };
  const casa = async (u) => { const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '100 W Broad St', '18201', 'hzl') returning id`, [u])).id; await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [u, dir]); };
  const servicio = async (b, cents = 14900) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Limpieza del mes","en":"Monthly cleaning"}', $2, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b, cents])).id;
  const intento = async (f) => { try { return await f(); } catch (e) { return { ok: false, lanzo: String(e && e.message) }; } };
  const de = (u, f) => async (...a) => { sesion.id = u; return intento(() => ACC[f](...a)); };
  // Un archivo de lib con otros dobles encima (la pasarela y Stripe, en 10).
  const con = (f, extra) => cargarApp(`apps/web/lib/${f}.ts`, { ...STUBS, ...extra }, REF);
  return { v1, avisados, con, PAS, L, persona, tarjeta, viva, negocio, casa, servicio, intento, de };
}

async function carreras() {
  console.log('0 · Dos cosas a la vez, con dos conexiones');
  const pool = new Pool({ connectionString: ENT.DBURL, max: 8 }), q = (t, p) => pool.query(t, p);
  const tx = async (f) => { const c = await pool.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } finally { c.release(); } };
  const D = { db: () => pool, tx, txAuditada: (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const X = armar(D, q); let b = null;
  try {
    const u = await X.persona('Carla'), dueno = await X.persona('Dora'); await X.casa(u); b = await X.negocio('NEG-HOGAR', '{svc}', dueno);
    const PL = X.L('planes'), TD = X.L('tarjeta-depende');
    // Un servicio por plan: de cada uno se tiene un solo plan vivo.
    const contrata = async (pm, svc) => { svc ??= await X.servicio(b); const fecha = (await PL.opcionesPlan(b, svc)).dias[0].fechas[0]; return X.intento(() => PL.empezarPlan(u, { negocio: b, svc, fecha, pm, clave: id(), visto: { total: 14900 } }, E)); };
    const huerfanos = async () => (await X.v1(`select count(*)::int as n from plan_subscriptions s join payment_methods m on m.stripe_pm_id = s.payment_method where s.user_id = $1 and s.status <> 'cancelled' and m.status <> 'active'`, [u])).n;
    const R = [];
    for (let i = 0; i < 8; i++) { const A = await X.tarjeta(u), s = await X.servicio(b); const [c, r] = await Promise.all(i % 2 ? [contrata(A, s), X.intento(() => TD.quitarLaTarjeta(u, A))] : [contrata(A, s), new Promise((s) => setTimeout(s, i * 12)).then(() => X.intento(() => TD.quitarLaTarjeta(u, A)))]); R.push([c.ok, r.ok, c.lanzo ?? r.lanzo ?? null]); }
    ok(R.every(([c, r, l]) => c !== r && !l), 'quitar y contratar a la vez: gana una sola de las dos, nunca ambas', R);
    ok((await huerfanos()) === 0, 'y ningún plan queda con una tarjeta quitada');
    const S = [];
    for (let i = 0; i < 10; i++) { // la mitad, con un plan en cada una; la otra mitad, sin nada que dependa de ellas
      const A = await X.tarjeta(u), B = await X.tarjeta(u), pa = i % 2 ? { ok: true } : await contrata(A), pb = i % 2 ? { ok: true } : await contrata(B);
      const [x, y] = await Promise.all([X.intento(() => TD.usarEstaEnSuLugar(u, A, B)), X.intento(() => TD.usarEstaEnSuLugar(u, B, A))]);
      S.push({ p: pa.ok && pb.ok, x: x.ok, y: y.ok, l: x.lanzo ?? y.lanzo ?? null, viva: [await X.viva(A), await X.viva(B)] });
    }
    ok(S.every((s) => s.p && !s.l && !(s.x && s.y) && s.viva.some(Boolean)), 'A por B y B por A en dos pestañas: sin bloqueo entre las dos y siempre queda una', S);
    ok((await huerfanos()) === 0, 'y todos sus planes siguen con una tarjeta guardada');
  } catch (e) { fallas++; console.log('  ✗ excepción en las carreras:', e && e.stack || e); }
  finally {
    if (b) { await q(`update plan_subscriptions set status = 'cancelled' where business_id = $1`, [b]).catch((e) => console.log('  (al cerrar los planes:', e.message + ')')); await q(`update businesses set status = 'closed' where id = $1`, [b]).catch((e) => console.log('  (al cerrar el negocio:', e.message + ')')); }
    await pool.end();
  }
}

(async () => {
  if (!REF.ref) await carreras();
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let cola = Promise.resolve();
  // Una conexión y una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como tarjeta-quitada).
  const q = (t, p) => { const r = cola.then(async () => { const s = `v_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => {}); return r; };
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    if (/^(savepoint|release savepoint|rollback to savepoint) /.test(w)) { await cola; return C.query(t); }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const X = armar({ db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) }, q), { v1, tarjeta, viva, negocio, servicio, intento, avisados } = X;
  // Filas puestas a mano (sin los disparadores que piden la operación entera): solo lo que la lista lee.
  const pon = async (t, p) => { await q(`set local session_replication_role = replica`); try { return await q(t, p); } finally { await q(`set local session_replication_role = origin`); } };
  try {
    await C.query('begin');
    const yo = await X.persona('Clara'), DU = await X.persona('Dora'); await X.casa(yo);
    const quitar = X.de(yo, 'quitarTarjeta'), usar = X.de(yo, 'usarOtraTarjeta'), soltar = X.de(yo, 'soltarTarjeta'), depende = X.de(yo, 'dependeDeTarjeta');
    const op = async (kind, biz, st, extra = {}) => (await pon(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) values ($1, $2, 'hzl', $3, $4, $5, $6::jsonb, 5000, 5000, 'app', gen_random_uuid(), true) returning id::text, number`,
      [`${kind === 'rental' ? 'T' : 'D'}-${String(Date.now()).slice(-6)}${++n}`, kind, biz, yo, st, JSON.stringify(extra)])).rows[0];
    /* Una fila de la lista. poner(A) deja la cosa viva; lee() dice su tarjeta; termina() acaba lo que espera. */
    const caso = async (que, tipo, { poner, lee, termina }) => {
      const A = await tarjeta(yo), B = await tarjeta(yo), r0 = await intento(async () => ({ ok: true, x: await poner(A) }));
      if (!r0.ok) return ok(false, `${que}: no se pudo preparar`, r0);
      const modo = termina ? 'espera' : 'cambia', r = await quitar(A), d = r.depende?.find((z) => z.tipo === tipo);
      ok(!r.ok && (await viva(A)), `${que}: no se quita`, r);
      if (REF.ref) return;
      ok(d?.modo === modo && !!d.nombre.es && !!d.nombre.en && !!d.detalle.es && !!d.detalle.en && !!r.msg?.en, `${que}: y dice qué depende, en los dos idiomas`, r);
      const v = await depende(A); ok(v.ok && v.depende.some((z) => z.tipo === tipo), `${que}: la hoja lo enseña al abrirse`, v);
      const u = await usar(A, B);
      if (!termina) { ok(u.ok && (await lee(r0.x)) === B && !(await viva(A)) && (await viva(B)), `${que}: «usar otra» la cambia y quita la primera`, { u, pm: await lee(r0.x) }); return; }
      ok(!u.ok && (await viva(A)) && (!lee || (await lee(r0.x)) === A), `${que}: espera, también al elegir otra`, u);
      await termina(r0.x); const f = await quitar(A); ok(f.ok && !(await viva(A)), `${que}: cuando termina, se quita`, f);
    };
    { const A = await tarjeta(yo), r = await quitar(A); ok(r.ok && !(await viva(A)), 'una tarjeta sin nada que dependa de ella se quita', r); }

    console.log('1 · Pro');
    {
      const pro = async (pm, st = 'active', dueno = yo) => { const b = await negocio('NEG-HOGAR', '{svc}', dueno); await pon(`insert into subscriptions (business_id, status, payer_user_id, card_pm, current_period_end) values ($1, $2, $3, $4, now() + interval '20 days')`, [b, st, yo, pm]); return b; };
      const lee = async (b) => (await v1(`select card_pm as pm from subscriptions where business_id = $1`, [b])).pm, est = async (b) => (await v1(`select status as st from subscriptions where business_id = $1`, [b])).st;
      await caso('Pro', 'pro', { poner: (pm) => pro(pm), lee });
      if (!REF.ref) {
        let b0; await caso('Pro que pasa a Free', 'pro', { poner: async (pm) => (b0 = await pro(pm, 'canceling')), lee }); ok((await est(b0)) === 'canceling', 'Pro que pasa a Free: cambiar la tarjeta no lo reanuda', await est(b0));
        const A = await tarjeta(yo), b = await pro(A, 'active', DU), d = (await depende(A)).depende?.[0], s = await soltar(A, 'pro', b);
        ok(d?.tipo === 'pro' && !!d.soltar && !d.href, 'quien paga y ya no entra al negocio puede dejar de pagarlo desde la hoja', d);
        ok(s.ok && (await lee(b)) === null && (await est(b)) === 'canceling' && (await quitar(A)).ok, 'y entonces sí se quita; lo pagado sigue hasta su fecha', s);
      }
    }

    console.log('2 · El plan del Hogar');
    const PL = X.L('planes'), hog = await negocio('NEG-HOGAR', '{svc}', DU), svc = await servicio(hog), fecha = (await PL.opcionesPlan(hog, svc)).dias[0].fechas[0];
    const contrata = async (pm, o = {}) => { const s = o.svc ?? await servicio(hog); return intento(() => PL.empezarPlan(yo, { negocio: hog, svc: s, fecha, pm, clave: id(), visto: { total: 14900 }, ...o }, E)); };
    const plan = (num) => v1(`select s.id::text, s.operation_id::text as op, s.status as st, s.pause_reason as razon, s.charges_ok::int as ok, s.fail_count::int as fallos, s.price_cents as cents, s.payment_method as pm from plan_subscriptions s join operations o on o.id = s.operation_id where o.number = $1`, [num]);
    const nuevo = async (pm, o) => { const r = await contrata(pm, o); if (!r.ok) throw new Error(r.msg?.es ?? r.lanzo); return r.numero; }, leeP = async (num) => (await plan(num)).pm;
    {
      await caso('plan', 'plan', { poner: (pm) => nuevo(pm), lee: leeP });
      await caso('plan en pausa', 'plan', { poner: async (pm) => { const x = await nuevo(pm); const r = await PL.planCliente(yo, x, 'pausar'); if (!r.ok) throw new Error(r.msg.es); return x; }, lee: async (x) => ((await plan(x)).st === 'paused' ? leeP(x) : 'se reanudó') });
      await caso('plan con un cobro en camino', 'plan', { lee: leeP, poner: async (pm) => { const x = await nuevo(pm), p = await plan(x);
        await pon(`insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, pm, idem_key) values ('plan', $1, 'periodo-prueba', $2::bigint, $3, 'hzl', $4, 14900, $5, $6)`, [p.id, p.op, hog, yo, pm, `depende-${id()}`]); return x; },
      termina: async (x) => { await pon(`delete from offsession_charges where kind = 'plan' and ref_id = $1`, [(await plan(x)).id]); const r = await PL.planCliente(yo, x, 'cancelar'); if (!r.ok) throw new Error(r.msg.es); } });
    }

    console.log('3 · Una renta');
    {
      const b = await negocio('NEG-HOGAR', '{svc}', DU), it = (await v1(`insert into items (business_id, module, name, price_cents, deposit_cents, stock_mode, stock_left, sell, status) values ($1, 'renta', '{"es":"Taladro","en":"Drill"}', 2500, 5000, 'qty', 5, true, 'live') returning id::text`, [b])).id;
      const renta = (st) => async (pm) => { const o = await op('rental', b, 'confirmed');
        const r = (await pon(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method, status, out_at)
          values ($1::bigint, $2, $3, 'hzl', $4::bigint, '{"es":"Taladro","en":"Drill"}', 2500, 5000, 2, 5000, current_date, current_date + 2, now() + interval '2 days', $5, $6, case when $6 = 'held' then null else now() end) returning id::text`, [o.id, b, yo, it, pm, st])).rows[0];
        if (st === 'back') await pon(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, payment_method) values ($1::bigint, $2, $3, 'hzl', 'security', 'card', $4, 5000, 5000, 0, 'held', 'visa', '4242', now(), $5)`, [o.id, yo, b, `pi_sim_dep_${randomBytes(6).toString('hex')}`, pm]);
        return { ...r, op: o.id }; };
      const lee = async (x) => (await v1(`select payment_method as pm from rentals where id = $1::bigint`, [x.id])).pm;
      await caso('renta apartada', 'renta', { poner: renta('held'), lee });
      await caso('renta en manos del cliente', 'renta', { poner: renta('out'), lee });
      await caso('renta devuelta con su depósito retenido', 'renta', { poner: renta('back'), lee, termina: (x) => pon(`update payments set status = 'released' where operation_id = $1::bigint`, [x.op]) });
    }

    console.log('4 · Un patrocinio que se renueva');
    {
      const b = await negocio('NEG-HOGAR', '{svc}', yo), ini = new Date(Date.now() - 864e5), fin = new Date(Date.now() + 5 * 864e5);
      const pat = async (pm) => (await pon(`insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew) values ($1, 'NEG-HOGAR', 'hzl', $2, $3, 'week', 'activo', 2000, $4, $5, true) returning id::text`, [b, ini, fin, yo, pm])).rows[0].id;
      const lee = async (x) => (await v1(`select card_pm as pm from sponsorships where id = $1::bigint`, [x])).pm;
      await caso('patrocinio del negocio', 'patrocinio', { poner: pat, lee });
      const ev = (await pon(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, addons_cfg)
        values ($3, 'hzl', $1, 'noche', '{"es":"Noche","en":"Night"}', current_date + 20, 1200, 1380, 'tickets', 'live', now(), now(), $2, 30, $2, 0, '[]', '[]', '[]') returning id::text`, [b, yo, `depende-${RUN}`])).rows[0].id;
      const patE = async (pm) => (await pon(`insert into event_sponsorships (event_id, business_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew) values ($1::bigint, $2, 'hzl', $3, $4, 'week', 'activo', 2000, $5, $6, true) returning id::text`, [ev, b, ini, fin, yo, pm])).rows[0].id;
      await caso('patrocinio de un evento', 'patrocinio_evento', { poner: patE, lee: async (x) => (await v1(`select card_pm as pm from event_sponsorships where id = $1::bigint`, [x])).pm });
      if (!REF.ref) for (const [que, tipo, f, T] of [['patrocinio del negocio', 'patrocinio', pat, 'sponsorships'], ['patrocinio de un evento', 'patrocinio_evento', patE, 'event_sponsorships']]) {
        const A = await tarjeta(yo), x = await f(A), s = await soltar(A, tipo, x), z = await v1(`select auto_renew as r, status as st from ${T} where id = $1::bigint`, [x]);
        ok(s.ok && !z.r && z.st === 'activo' && (await quitar(A)).ok, `${que}: apagar la renovación también la suelta, y sigue hasta su fecha`, { s, z });
      }
    }

    console.log('5 · Mandao');
    {
      const mandao = async (pm, st) => { const o = await op('mandao', null, st);
        await pon(`insert into shipments (operation_id, city_id, service, requested_by, type, what, category, size, when_mode, window_start, window_end, payer, address_by, prohibited_list_id, prohibited_accepted_at)
          values ($1::bigint, 'hzl', 'mandao', $2, 'fetch', 'Unas llaves', 'llaves', 'bag', 'later', now() - interval '1 day', now() - interval '23 hours', 'requester', 'requester', (select max(id) from shipment_prohibited_lists), now())`, [o.id, yo]);
        await pon(`insert into mandao_orders (operation_id, city_id, user_id, pm, seen_cents) values ($1::bigint, 'hzl', $2, $3, 1000)`, [o.id, yo, pm]); return o.id; };
      const semana = async (pm) => (await pon(`insert into mandao_recurrences (city_id, user_id, source_operation_id, weekday, window_start, window_end, next_on) values ('hzl', $1, $2::bigint, 3, '10:00', '11:00', current_date + 7) returning id::text`, [yo, await mandao(pm, 'done')])).rows[0].id;
      await caso('Mandao de cada semana', 'semana', { poner: semana, lee: async (x) => (await v1(`select coalesce(to_jsonb(r)->>'pm', m.pm) as pm from mandao_recurrences r join mandao_orders m on m.operation_id = r.source_operation_id where r.id = $1::bigint`, [x])).pm });
      if (!REF.ref) { const A = await tarjeta(yo), x = await semana(A), s = await soltar(A, 'semana', x), z = await v1(`select status as st from mandao_recurrences where id = $1::bigint`, [x]); ok(s.ok && z.st === 'ended' && (await quitar(A)).ok, 'Mandao de cada semana: terminar la repetición también la suelta', { s, z }); }
      await caso('Mandao en curso', 'mandao', { poner: (pm) => mandao(pm, 'confirmed'), termina: (x) => pon(`update operations set status = 'done' where id = $1::bigint`, [x]) });
      await caso('Mandao cancelado con un tramo por cobrar', 'mandao', { poner: async (pm) => { const x = await mandao(pm, 'cancelled');
        const l = (await pon(`insert into delivery_legs (operation_id, seq, city_id, pickup_kind, pickup_party_id, dropoff_kind, dropoff_party_id, status, cancelled_at) values ($1::bigint, 1, 'hzl', 'party', 1, 'party', 2, 'cancelled', now()) returning id::text`, [x])).rows[0].id;
        await pon(`insert into leg_charges (leg_id, kind, city_id, operation_id, payer_user, amount_cents, driver_cents, platform_cents, transfer_group, status, idem_key, simulated) values ($1::bigint, 'tip', 'hzl', $2::bigint, $3, 300, 300, 0, 'leg-' || $1, 'pending', $4, true)`, [l, x, yo, `depende-${id()}`]); return x; },
      termina: (x) => pon(`update leg_charges set status = 'released', released_at = now() where operation_id = $1::bigint`, [x]) });
    }

    console.log('6 · Dinero retenido y un cobro en curso');
    {
      await caso('una retención que se renueva', 'retencion', { poner: async (pm) => { const o = await op('appointment', hog, 'confirmed');
        await pon(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, payment_method) values ($1::bigint, $2, $3, 'hzl', 'estimate', 'card', $4, 5000, 5000, 0, 'held', 'visa', '4242', now(), $5)`, [o.id, yo, hog, `pi_sim_ret_${randomBytes(6).toString('hex')}`, pm]); return o.id; },
      termina: (x) => pon(`update payments set status = 'released' where operation_id = $1::bigint`, [x]) });
      await caso('un cobro que espera al banco', 'cobro', { poner: async (pm) => { const pi = `pi_sim_ver_${randomBytes(6).toString('hex')}`;
        await pon(`insert into payment_actions (pi, base_idem, idem, user_id, kind, amount_cents, pm, expires_at) values ($1, $1, $1, $2, 'en_sesion', 1500, $3, now() + interval '10 minutes')`, [pi, yo, pm]); return pi; },
      termina: (x) => pon(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [x]) });
    }

    const hoy = (await v1(`select (now() at time zone 'America/New_York')::date::text as d`)).d;
    // KG, pieza 4 · un plan nuevo se cobra el día de su visita: la suya pasa a hoy, a última hora: si ya pasó cuenta como dada y su mes se cobra.
    const toca = async (num) => { const p = await plan(num); await q(`update operations set scheduled_at = ($2::date + time '23:59:59') at time zone 'America/New_York' where kind = 'appointment' and status = 'confirmed' and details->>'plan' = $1`, [num, hoy]); await q(`update plan_subscriptions set next_charge_on = $2::date, retry_on = null, updated_at = now() where id = $1::bigint`, [p.id, hoy]); await PL.barrerPlanes({ numero: num }); return plan(num); };
    const cobros = async (num) => (await v1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.status = 'captured'`, [num])).n;
    console.log('7 · Una tarjeta que ya no está guardada');
    {
      const A = await tarjeta(yo), num = await nuevo(A); await q(`update payment_methods set status = 'removed' where stripe_pm_id = $1`, [A]);
      avisados.length = 0; await toca(num); const uno = [...avisados]; let p = await plan(num);
      await q(`update plan_subscriptions set retry_on = $2::date, updated_at = now() where id = $1::bigint`, [p.id, hoy]); await PL.barrerPlanes({ numero: num }); p = await plan(num);
      const M = avisados.filter((a) => a.tpl === 'plan_sin_tarjeta'), N = avisados.filter((a) => a.tpl === 'biz_plan_sin_tarjeta');
      ok((await cobros(num)) === 0, 'el mes no se cobra');
      ok(uno.some((a) => a.a === 'u' && a.tpl === 'plan_sin_tarjeta') && uno.some((a) => a.a === 'b' && a.tpl === 'biz_plan_sin_tarjeta'), 'se avisa a la persona y al negocio', uno);
      // «Una vez» lo cumple avisos.ts con su llave: la misma en cada intento del mes.
      ok(M.every((a) => a.llave) && new Set(M.map((a) => a.llave)).size === 1 && new Set(N.map((a) => a.llave)).size === 1, 'una sola vez a cada parte: la misma llave en cada intento del mes', { M, N });
      ok(!/4242|visa/i.test(JSON.stringify(N)), 'el negocio no recibe datos de la tarjeta', N);
      // 25 dic · El tercer intento lo deja en pausa: ese día las dos partes se enteran, aunque ya se les avisó este mes. El barrido repetido no lo dice otra vez.
      if (!REF.ref) {
        ok(p.fallos === 2 && p.st === 'active', 'dos intentos: el plan sigue activo', p); avisados.length = 0;
        const otra = async () => { await q(`update plan_subscriptions set retry_on = $2::date, updated_at = now() where id = $1::bigint`, [p.id, hoy]); await PL.barrerPlanes({ numero: num }); return plan(num); };
        p = await otra(); const U = avisados.filter((a) => a.a === 'u'), B = avisados.filter((a) => a.a === 'b');
        ok(p.fallos === 3 && p.st === 'paused' && (await cobros(num)) === 0, 'al tercero queda en pausa, sin cobrar nada', p);
        ok(U.length === 1 && U[0].tpl === 'plan_sin_tarjeta' && /quedó en pausa.*cambies la tarjeta/.test(U[0].v.sigue.es) && /is paused.*change the card/.test(U[0].v.sigue.en), 'a la persona: que quedó en pausa y qué hacer para que siga, ES/EN', U);
        ok(B.length === 1 && B[0].tpl === 'biz_plan_sin_tarjeta_pausa' && !/4242|visa/i.test(JSON.stringify(B)), 'al negocio: que quedó en pausa, sin datos de la tarjeta', B);
        ok(!!U[0].llave && !M.some((a) => a.llave === U[0].llave) && !N.some((a) => a.llave === B[0].llave), 'con su propia llave: la del aviso de este mes no lo tapa', { U, B });
        await otra(); await PL.barrerPlanes({ numero: num }); ok(avisados.length === 2, 'el barrido otra vez no lo repite', avisados);
        const T = await q(`select key, title, body from notif_templates where key = any($1)`, [['plan_sin_tarjeta', 'biz_plan_sin_tarjeta_pausa']]);
        ok(T.rows.length === 2 && T.rows.every((t) => t.title.es && t.title.en && t.body.es && t.body.en) && /ya no está guardada.*\{sigue\}/.test(T.rows.find((t) => t.key === 'plan_sin_tarjeta').body.es), 'los dos avisos existen en ES y EN, y el de la persona dice por qué', T.rows);
      }
      if (!REF.ref) { const v = await PL.planVista(yo, num); ok(v?.sinTarjeta === true && !/4242/.test(v.tarjeta ?? ''), 'la pantalla del plan no nombra la tarjeta que ya no está', { s: v?.sinTarjeta, t: v?.tarjeta }); }
    }

    console.log('8 · S-48');
    {
      const cuantos = async () => (await v1(`select count(*)::int as n from plan_subscriptions where user_id = $1`, [yo])).n, A = await tarjeta(yo), a0 = await cuantos();
      const sube = await contrata(A, { visto: { total: 12000 } }); ok(!sube.ok && (await cuantos()) === a0 && sube.vigente?.total === 14900 && !!sube.msg?.en, 'con otro precio en la pantalla, no contrata y vuelve el de hoy', sube);
      const falta = await contrata(A, { visto: undefined }); ok(!falta.ok && (await cuantos()) === a0, 'sin el precio que enseñó la pantalla, no contrata', falta);
      const clave = id(), mismo = await servicio(hog), baja = await contrata(A, { svc: mismo, visto: { total: 20000 }, clave }); ok(baja.ok && baja.bajo === 14900 && (await plan(baja.numero)).cents === 14900, 'si bajó, se contrata al menor y se dice', baja);
      const otra = await contrata(A, { svc: mismo, visto: { total: 20000 }, clave }); ok(otra.ok && otra.numero === baja.numero && (await cuantos()) === a0 + 1, 'el mismo envío otra vez contesta el mismo plan', otra);
    }

    console.log('9 · S-46');
    {
      if (!(await v1(`select 1 as si from information_schema.columns where table_name = 'items' and column_name = 'hidden_cause'`))) { await q(`alter table items add column hidden_cause text`); await q(`alter table businesses add column hidden_cause text`); }
      const oculta = (it, causa) => q(`update items set status = $2, hidden_cause = $3 where id = $1::bigint`, [it, causa === undefined ? 'live' : 'hidden', causa ?? null]);
      const conSuPlan = async () => { const it = await servicio(hog), A = await tarjeta(yo); return { it, num: await nuevo(A, { svc: it }) }; };
      for (const [que, causa] of [['otra causa', 'otra'], ['sin causa anotada', null]]) { const x = await conSuPlan(); await oculta(x.it, causa); const p = await toca(x.num); ok(p.st === 'active' && p.ok === 1 && (await cobros(x.num)) === 1, `${que}: el plan sigue como siempre`, p); }
      const x = await conSuPlan(); await oculta(x.it, 'seguridad'); avisados.length = 0; let p = await toca(x.num); await PL.barrerPlanes({ numero: x.num });
      ok(p.st === 'paused' && p.razon === 'servicio' && p.ok === 0 && (await cobros(x.num)) === 0, 'la otra causa: en pausa con su razón y sin cobro', p);
      ok((await PL.frenarPlanYa?.((await plan(x.num)).id)) === true && avisados.filter((a) => a.tpl === 'plan_sin_servicio').length === 1, 'pararlo otra vez, desde otro motor, da lo mismo', avisados);
      ok(avisados.filter((a) => a.tpl === 'plan_sin_servicio').length === 1 && avisados.filter((a) => a.tpl === 'biz_plan_sin_servicio').length === 1, 'se avisa una vez a cada parte', avisados);
      ok((await v1(`select count(*)::int as n from operations where kind = 'appointment' and details->>'plan' = $1 and status = 'confirmed'`, [x.num])).n === 0, 'sin visitas mientras espera');
      const r = await intento(() => PL.planCliente(yo, x.num, 'reanudar')); ok(!r.ok && (await plan(x.num)).st === 'paused', 'la persona no lo reanuda antes de tiempo', r);
      await oculta(x.it); await PL.barrerPlanes({ numero: x.num }); p = await plan(x.num);
      ok(p.st === 'active' && p.razon === null && (await cobros(x.num)) === 0, 'cuando el servicio vuelve, el plan sigue y no cobra lo que no se dio', p);
      // La hora de su visita ya pasó sin que nadie la marcara (00:00 de hoy: pasada a cualquier hora en que corra la prueba): al volver no cobra ese mes. Con reloj fijo, plan-meses-cambio, 7b.
      { const z = await conSuPlan(), pz = await plan(z.num); await q(`update operations set scheduled_at = $2::date::timestamp at time zone 'America/New_York' where kind = 'appointment' and status = 'confirmed' and details->>'plan' = $1`, [z.num, hoy]); await oculta(z.it, 'seguridad'); await PL.frenarPlanYa(pz.id);
        const parado = await plan(z.num), viva = async () => (await v1(`select count(*)::int as n from operations where kind = 'appointment' and details->>'plan' = $1 and status = 'confirmed' and scheduled_at <= now()`, [z.num])).n, v0 = await viva(); await oculta(z.it); await PL.barrerPlanes({ numero: z.num }); await PL.barrerPlanes({ numero: z.num }); p = await plan(z.num);
        ok(parado.razon === 'servicio' && v0 === 1 && p.st === 'active' && p.razon === null && (await viva()) === 1 && (await cobros(z.num)) === 0, 'con la hora ya pasada y sin marcar: la visita sigue ahí, el plan vuelve y no cobra ese mes', { parado, v0, p }); }
      // La causa anotada en el negocio: oculto y, después, suspendido.
      const y = await conSuPlan(), neg = (st, causa) => q(`update businesses set status = $2, hidden_cause = $3 where id = $1`, [hog, st, causa]);
      await neg('hidden', 'seguridad'); const para = await PL.frenarPlanYa?.((await plan(y.num)).id); p = await plan(y.num);
      ok(para === true && p.st === 'paused' && p.razon === 'servicio', 'también cuando la causa es del negocio', { para, p });
      await neg('suspended', 'seguridad'); p = await toca(y.num); ok(p.razon === 'servicio' && (await cobros(y.num)) === 0, 'y si después se suspende, sigue igual y sin cobro', p);
      await neg('active', null); await PL.barrerPlanes({ numero: y.num }); p = await plan(y.num); ok(p.st === 'active' && (await cobros(y.num)) === 0, 'cuando el negocio vuelve, el plan sigue', p);
      await neg('hidden', 'otra'); p = await toca(y.num); ok(p.st === 'active' && p.ok === 1, 'con otra causa en el negocio, el plan sigue como siempre', p);
    }

    if (!REF.ref) {
      console.log('10 · Soltarla en Stripe');
      const { ErrorStripe } = X.L('pagos/stripe'), pedidas = []; let contesta = 'red';
      const stripe = async (m, ruta) => { pedidas.push(`${m} ${ruta}`); if (contesta === 'red') throw new Error('sin respuesta'); if (contesta === 'ya') throw new ErrorStripe('invalid_request_error', 'resource_missing', null, 'No such payment_method', 404); return {}; };
      const P = Object.create(X.PAS.pasarela, { modoDe: { value: () => 'stripe' }, modo: { value: () => 'stripe' } });
      const TD = X.con('tarjeta-depende', { 'apps/web/lib/pagos/stripe.ts': { ErrorStripe, stripe }, 'apps/web/lib/pagos/pasarela.ts': { ...X.PAS, pasarela: P } });
      const real = async () => { const pm = `pm_dep${randomBytes(8).toString('hex')}`; await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', '4242', '12/30', false, false, 'active')`, [yo, pm]); return pm; };
      const fila = (pm) => v1(`select status as st, detach_due_at is not null as falta, detach_due_at > now() as luego, detach_tries::int as n from payment_methods where stripe_pm_id = $1`, [pm]);
      const veces = (pm) => pedidas.filter((x) => x === `POST /v1/payment_methods/${pm}/detach`).length, vence = (pm) => q(`update payment_methods set detach_due_at = now() - interval '1 minute' where stripe_pm_id = $1`, [pm]);
      const A = await real(), r = await TD.quitarLaTarjeta(yo, A); let f = await fila(A);
      ok(r.ok && f.st === 'removed' && f.falta && f.luego && f.n === 1 && veces(A) === 1, 'si Stripe no contesta, la persona ya no la tiene y queda anotado para después', { r, f });
      await TD.barrerDesligues(); ok(veces(A) === 1, 'el barrido espera su turno');
      await vence(A); await TD.barrerDesligues(); f = await fila(A); ok(veces(A) === 2 && f.falta && f.luego && f.n === 2, 'en su turno lo pide otra vez; si tampoco contesta, otro turno más tarde', f);
      contesta = 'si'; await vence(A); await TD.barrerDesligues(); await TD.barrerDesligues(); f = await fila(A); ok(veces(A) === 3 && !f.falta && f.st === 'removed', 'cuando Stripe la suelta, no se pide más', f);
      contesta = 'ya'; const B = await real(); await TD.quitarLaTarjeta(yo, B); ok(!(await fila(B)).falta, 'si Stripe dice que ya no la tiene, está hecho');
      contesta = 'red'; const G = await real(); await TD.quitarLaTarjeta(yo, G); await q(`update payment_methods set status = 'active', detach_due_at = null, detach_tries = 0 where stripe_pm_id = $1`, [G]);
      contesta = 'si'; await TD.barrerDesligues(); ok(veces(G) === 1 && (await fila(G)).st === 'active', 'si la volvió a guardar mientras tanto, no se le quita');
    }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await cola; await C.query('rollback').catch(() => undefined); await C.end(); }
  console.log(`\n${fallas ? '✗' : '✓'} tarjeta-depende: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
