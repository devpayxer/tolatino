// S-46 (decisión IY) · El equipo frena un NEGOCIO por seguridad (ocultar, suspender o cerrar), con los archivos REALES y la pasarela simulada, sin servidor:
//   1. Sin motivo no se guarda; «otra cosa» no cancela, no devuelve ni congela por seguridad. Antes de confirmar se leen personas y dinero, y coincide con lo que pasa.
//   2. Lo no recibido de cada motor (pedido, mercado, apartado, cita, mesa, evento privado, plan) se cancela y vuelve entero, una vez; lo retenido se suelta; lo empezado sigue y queda
//      en el caso; lo que está en disputa no se devuelve; los códigos con monedas vuelven.
//   3. Los pagos al banco quedan congelados en el mismo acto, para el negocio y sus sillas; restaurar no los suelta; los suelta el equipo con motivo; nunca en lo suyo.
//   4. Los textos no dicen por qué al cliente, y salud va neutro. Una devolución que no sale se reintenta y queda a la vista. Repetirlo no cambia nada. Al volver, lo cancelado no revive.
//   5. A la vez: dos barridos; el freno y «Voy en camino»; el freno y quien cancela; el freno y el negocio que acepta.
// Guarda de verdad y al final deja sus negocios ocultos y lo suyo cancelado. Uso: node pruebas/e2e/s46-negocio.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const J = JSON.stringify, ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + J(d).slice(0, 600)}`); } };
const RUN = randomBytes(4).toString('hex'), RAZON = `Fraude con tarjetas ${RUN}`;
const DELATA = /fraude|fraud|suspen|sanci|sanction|clos|cerr|motivo|reason|borr|delet|expuls|banned|congel|frozen/i;

(async () => {
  const pool = () => new Pool({ connectionString: ENT.DBURL, max: 4 }), A = pool(), B = pool(), negocios = [], personas = [];
  const pausas = []; let SES = null, S = null, antes = null;
  const proceso = (P) => {
    const db = () => ({ connect: () => P.connect(), query: (t, p) => P.query(t, p) });
    const tx = async (f) => { const c = await P.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
    const D = { db, tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
    const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D }), cp = PAS.pasarela.cuentaPagos.bind(PAS.pasarela);
    PAS.pasarela.cuentaPagos = async (a, p) => { pausas.push([a, p]); return cp(a, p); };
    const auditar = (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`, [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, J(a.before ?? null), J(a.after ?? null), a.reason ?? null]);
    const ST = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'apps/web/lib/admin.ts': { staff: async () => SES, requerir: async () => SES, auditar } };
    return (f) => cargarApp(`apps/web/${f}.ts`, ST);
  };
  const LA = proceso(A), LB = proceso(B), q = async (t, p) => (await A.query(t, p)).rows, v1 = async (t, p) => (await q(t, p))[0];
  try {
    antes = (await v1(`select enabled from feature_flags where key = 'operaciones.partes_vivas'`)).enabled;
    S = await A.connect(); await S.query('set session_replication_role = replica'); // el que siembra
    const { telNuevo } = require('../lib/telefono-libre.cjs');
    const persona = async (nom) => { const u = (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Prueba', 'hzl', now(), true) returning id::text`, [await telNuevo(v1), nom])).id; personas.push(u); return u; };
    const borrar = (u, si) => q(`update users set delete_at = case when $2::boolean then now() + interval '30 days' end where id = $1::uuid`, [u, si]);
    let k = 0, num = 700000000 + Number.parseInt(RUN.slice(0, 5), 16) * 100;
    const negocio = async (dueno, { cat = 'NEG-HOGAR', cuenta = true } = {}) => {
      const b = `s46n-${RUN}-${++k}`; negocios.push(b);
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id) values ($1, 'hzl', $2, $3, 'active', '{svc,citas}', $4::uuid)`, [b, cat, `Casa ${RUN} ${k}`, dueno]);
      await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'owner', 'Dueña', 'active', '{all}')`, [b, dueno]);
      if (cuenta) await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
      return b;
    };
    const silla = async (b) => { const m = (await v1(`insert into business_members (business_id, kind, status, display_name) values ($1, 'staff', 'active', 'Silla') returning id::text`, [b])).id; await q(`insert into member_payout_accounts (member_id, business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1::uuid, $2, $3, 'enabled', true, true, true)`, [m, b, `acct_sim_m${RUN}${++k}`]); return m; };
    const estado = (b, st) => q(`update businesses set status = $2, status_reason = $3, status_at = now() where id = $1`, [b, st, st === 'active' ? null : RAZON]);
    const PRE = { appointment: 'C', order: '', market_order: 'M', hold: 'A', private_event: 'EP', plan: 'PL', table: 'R' };
    const op = async (b, u, kind, { st = 'pending', acepto = false, det = {}, cuando = '3 days', pago = null, monto = 5000, dt = null } = {}) => {
      // Un pedido lleva sus cargos de verdad (los de la regla vigente): lo que vuelve los incluye.
      let M = { regla: null, servicio: 0, pequeno: 0 }; const sub = monto;
      if (kind === 'order') { M = await v1(`select v.regla_id as regla, k.servicio, k.pequeno from margen_vigente('hzl') v, margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1::int, true) k`, [sub]); monto += M.servicio + M.pequeno; }
      const numero = `${PRE[kind]}${PRE[kind] ? '-' : ''}${++num}`;
      const id = (await S.query(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, details, total_cents, subtotal_cents, margin_rule_id, pay_mode, sent_at, confirmed_at, scheduled_at, client_key, is_test, service_fee_cents, small_order_fee_cents, duration_min, respond_by)
        values ($1, $2, 'hzl', $3, $4::uuid, $5, $10, $6::jsonb, $11, $12, $13, case when $2 = 'market_order' then 'local' else 'app' end, now() - interval '1 hour', case when $7::boolean then now() - interval '1 hour' end, now() + $8::interval, $9::uuid, true, $14, $15, 60, now() + interval '1 day') returning id::text`, [numero, kind, b, u, st, J(det), acepto, cuando, randomUUID(), dt, monto, sub, M.regla, M.servicio, M.pequeno])).rows[0].id;
      let pid = null; const pi = `pi_sim_${randomBytes(9).toString('hex')}`;
      if (pago) await S.query(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ($1, $2, 'acct_sim_' || $3, case when $4 = 'captured' then 'succeeded' else 'requires_capture' end, case when $4 = 'captured' then $2::int else 0 end, 'visa-4242')`, [pi, monto, b, pago]);
      if (pago) pid = (await S.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, stripe_payment_intent, amount_cents, status, held_at, captured_at, simulated, payment_method) values ($1::bigint, $2::uuid, $3, 'hzl', $4, $5, $6, $7, now(), case when $7 = 'captured' then now() end, true, 'pm_sim_visa_4242') returning id::text`, [id, u, b, kind === 'plan' ? 'plan' : kind === 'appointment' || kind === 'private_event' || kind === 'table' ? 'deposit' : 'full', pi, monto, pago])).rows[0].id;
      return { id, numero, pid, monto };
    };
    const de = (o) => v1(`select o.status as st, o.status_detail as dt, o.cancelled_by as por, o.cancel_reason as razon, p.status as pago, p.refunded_cents::int as dev, (select count(*)::int from refunds r where r.payment_id = p.id) as n, (select r.status from refunds r where r.payment_id = p.id order by r.id desc limit 1) as rst from operations o left join payments p on p.operation_id = o.id where o.id = $1::bigint order by p.id desc limit 1`, [o.id]);
    const avisos = (u, numero, tpl = null) => q(`select tpl, title, body, href from notifications where user_id = $1::uuid and ref_id = $2 and ($3::text is null or tpl = $3) and tpl not in ('pay_released', 'pay_refund') order by id`, [u, numero, tpl]); // el recibo de la tarjeta va aparte
    const limpio = (L) => L.every((a) => !DELATA.test(`${a.title} ${a.body} ${a.href}`.replaceAll(RUN, '')) && !`${a.title}${a.body}`.includes(RAZON));
    const cli = await persona('Clara'), DU = await persona('Dora'), EQ = await persona('Elsa');
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, 'pm_sim_visa_4242', 'visa', '4242', '12/30', true, true) on conflict do nothing`, [cli]);
    const puede = { id: EQ, role: 'admin', cities: [], puede: () => true }; SES = puede;
    const NEG = LA('app/admin/acciones-negocios'), DIN = LA('app/admin/acciones-dinero'), PB = LA('lib/pagos-banco'), COB = LA('lib/cobros'), PC = LA('lib/partes-cierre'), PCB = LB('lib/partes-cierre'), FN = LA('lib/frenar-negocio'), FNB = LB('lib/frenar-negocio'), FR = LA('lib/frenar'), PL = LA('lib/planes'), PLB = LB('lib/planes'), CF = LA('lib/citas-flujo');

    const plan = async (b, u, { visita = '-3 hours', dt = null, st = 'confirmed' } = {}) => {
      const p = await op(b, u, 'plan', { det: { svc: 'Plan casa', casa: { dir: '100 W Broad St', tenure: 'dueno' } }, st: 'confirmed', acepto: true, pago: 'captured', monto: 14900, cuando: visita });
      await S.query(`update payments set captured_at = now() - interval '2 days' where id = $1::bigint`, [p.pid]);
      const it = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Plan casa","en":"Home plan"}', 14900, 'plan', '{"fr":"mes"}', true, 'live') returning id::text`, [b])).id;
      const sub = (await S.query(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method, charges_ok, status)
        values ($1::bigint, $2, $3::uuid, 'hzl', $4::bigint, 14900, 1, 2, 540, 1, current_date, (now() + $5::interval)::date, current_date + 28, 'pm_sim_visa_4242', 1, 'active') returning id::text`, [p.id, b, u, it, visita])).rows[0].id;
      const v = await op(b, u, 'appointment', { st, acepto: true, cuando: visita, monto: 0, dt, det: { rubro: 'hogar', dom: true, plan: p.numero, svcId: it, svc: { es: 'Plan casa', en: 'Home plan' } } });
      return { ...p, sub, v, fila: () => v1(`select status as st, pause_reason as razon, paused_until as hasta, next_visit_on::text as visita, next_charge_on::text as cobro from plan_subscriptions where id = $1::bigint`, [sub]) };
    };
    const caso = (b) => FR.casoCongelado(b), abiertas = async (b) => (await PB.pausasDe(b)).map((h) => h.causa).join();
    const frena = (b, st = 'hidden', causa = 'seguridad') => NEG.cambiarEstado(b, st, RAZON, causa);
    const ent = (n) => (n / 100).toFixed(2);

    console.log('1 · El motivo decide, y se ve antes');
    {
      const b = await negocio(DU), c = await op(b, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' });
      for (const st of ['hidden', 'suspended', 'closed']) { const r = await NEG.cambiarEstado(b, st, RAZON); ok(!r.ok, `${st}: sin decir por qué no se guarda`, r); }
      const r = await frena(b, 'hidden', 'otra'), x = await de(c);
      ok(r.ok && x.st === 'confirmed' && x.dev === 0 && (await abiertas(b)) === '' && (await caso(b)).negocioFrenado === null, '«Otra cosa»: lo aceptado sigue, nada se devuelve y los pagos no se tocan', { r, x });
      await FN.barrerFrenados(); ok((await de(c)).st === 'confirmed', 'el barrido tampoco lo toca');
      const p = await FN.previoNegocio(puede, b), r2 = await NEG.cambiarEstado(b, 'hidden', RAZON, 'seguridad'), y = await de(c);
      ok(p.personas === 1 && p.devuelve === 5000 && r2.ok && y.st === 'cancelled' && y.dev === 5000, 'oculto por otra cosa puede pasar a seguridad sin volver a mostrarse: se cancela y vuelve', { p, r2, y });
      const r3 = await NEG.cambiarEstado(b, 'hidden', RAZON, 'seguridad'); ok(!r3.ok, 'otra vez no: ya lo está', r3);
      const s = await FN.previoNegocio({ ...puede, cities: ['abe'] }, b); ok(s === null, 'quien no lleva esa ciudad no ve la cuenta', s);
    }

    console.log('2 · Cada motor, lo empezado y la disputa');
    for (const st of ['suspended', 'closed', 'hidden']) {
      const b = await negocio(DU), m = await silla(b), u2 = await persona('Celia');
      const conf = { st: 'confirmed', acepto: true };
      const V = { cita: await op(b, cli, 'appointment', { ...conf, pago: 'captured' }), citaCamino: await op(b, cli, 'appointment', { ...conf, dt: 'road', pago: 'captured', cuando: '20 minutes' }), citaSola: await op(b, cli, 'appointment', { pago: 'held' }),
        pedido: await op(b, cli, 'order', { ...conf, pago: 'held' }), pedido2: await op(b, u2, 'order', { ...conf, pago: 'captured', monto: 7311 }), mercado: await op(b, cli, 'market_order', { ...conf, pago: 'held' }), apartado: await op(b, cli, 'hold', { ...conf, pago: 'captured' }),
        mesa: await op(b, u2, 'table', { ...conf, pago: 'captured' }), privado: await op(b, u2, 'private_event', { ...conf, pago: 'captured' }) };
      const N = { trabajo: await op(b, cli, 'appointment', { ...conf, dt: 'in', pago: 'captured', cuando: '-20 minutes' }), pasada: await op(b, cli, 'appointment', { ...conf, pago: 'captured', cuando: '-2 hours' }), salio: await op(b, cli, 'order', { ...conf, pago: 'captured' }), mesaEn: await op(b, cli, 'table', { ...conf, dt: 'seated', pago: 'captured' }), disputa: await op(b, cli, 'appointment', { ...conf, pago: 'captured' }) };
      await S.query(`update operations set stage = 'on_the_way' where id = $1::bigint`, [N.salio.id]);
      const dcol = (await S.query(`insert into disputes (payment_id, stripe_dispute_id, amount_cents, status) values ($1::bigint, $2, 5000, 'needs_response') returning id::text`, [N.disputa.pid, `dp_${RUN}${k}`]).catch((e) => ({ e: e.message })));
      if (dcol.e) throw new Error(dcol.e);
      const pl = await plan(b, u2, { visita: '5 days' });
      const p = await FN.previoNegocio(puede, b), r = await frena(b, st), X = {}; for (const [n, o] of Object.entries(V)) X[n] = await de(o);
      const mal = Object.entries(X).filter(([n, x]) => x.st !== 'cancelled' || x.razon !== 'cierre_equipo' || (['citaSola', 'pedido', 'mercado'].includes(n) ? x.pago !== 'released' || x.dev !== 0 : x.pago !== 'refunded' || x.n !== 1 || x.dev !== V[n].monto));
      ok(r.ok && !mal.length, `${st}: lo no recibido de cada motor se cancela; lo cobrado vuelve entero una vez y lo retenido se suelta`, { r, mal });
      const Y = {}; for (const n of ['trabajo', 'pasada', 'salio', 'mesaEn']) Y[n] = await de(N[n]);
      ok(Object.values(Y).every((x) => x.st === 'confirmed' && x.dev === 0 && x.n === 0), `${st}: lo empezado, lo que salió y lo que ya pasó sigue igual`, Y);
      const d = await de(N.disputa); ok(d.st === 'cancelled' && d.n === 0 && d.pago === 'captured', `${st}: con el cobro en disputa se cancela y no se devuelve`, d);
      const px = await de(pl), pv = await de(pl.v), pf = await pl.fila(); ok(px.st === 'cancelled' && pf.st === 'cancelled' && pv.st === 'cancelled' && px.dev === 14900 && px.n === 1, `${st}: el plan se cancela con su visita, y lo pagado que no se dio vuelve una vez`, { px, pv, pf });
      const cobrado = ['cita', 'citaCamino', 'pedido2', 'apartado', 'mesa', 'privado'].reduce((t, n) => t + X[n].dev, 0) + px.dev, suelto = V.citaSola.monto + V.pedido.monto + V.mercado.monto;
      ok(p.personas === 2 && p.devuelve === cobrado && p.suelta === suelto && p.empezadas === 4, `${st}: lo que se leyó antes es lo que pasó (${p.personas} personas, $${ent(p.devuelve)} devueltos, $${ent(p.suelta)} sueltos, ${p.empezadas} por mirar)`, { p, cobrado, suelto });
      const c = await caso(b), z = await v1(`select a.payouts_paused as neg, a.paused_reason as r, m.payouts_paused as silla from stripe_accounts a join member_payout_accounts m on m.business_id = a.business_id and m.member_id = $2::uuid where a.business_id = $1`, [b, m]);
      ok(z.neg && z.silla && !DELATA.test(z.r.replace('pausa', '')) && (await abiertas(b)).split(',').includes('seguridad'), `${st}: los pagos del negocio y de su silla quedan en pausa, con un texto neutro`, z);
      ok(c.negocioFrenado && c.negocioFrenado.faltan === 0 && c.negocioFrenado.fallidas === 0 && ['trabajo', 'pasada', 'salio', 'mesaEn'].every((n) => c.negocioFrenado.revisar.some((e) => e.numero === N[n].numero && e.monto === N[n].monto)), `${st}: el caso queda en la cola con lo empezado, una por una`, c.negocioFrenado);
      ok((await v1(`select count(*)::int as n from queue_items where queue = 'evtpago' and subject_id = $1 and status = 'open'`, [b])).n === 1, `${st}: hay un solo caso abierto`);
      const a = await v1(`select after, reason from audit_entries where target_id = $1 and action in ('negocio.ocultar', 'negocio.suspender', 'negocio.cerrar') order by id desc limit 1`, [b]);
      ok(a.after.causa === 'seguridad' && a.after.personas === 2 && a.after.por_devolver === p.devuelve && a.reason === RAZON, `${st}: queda anotado quién, por qué, a cuántos y cuánto`, a);
      const AV = []; for (const [n, o] of Object.entries(V)) { const L = await avisos(n === 'pedido2' || n === 'mesa' || n === 'privado' ? u2 : cli, o.numero, 'seg_cx'); AV.push([n, L.length, limpio(L)]); }
      ok(AV.every((x) => x[1] === 1 && x[2]), `${st}: un aviso por cada una, sin decir por qué`, AV.filter((x) => x[1] !== 1 || !x[2]));
      const T = J((await avisos(u2, V.pedido2.numero, 'seg_cx')).map((x) => x.body)); ok(V.pedido2.monto > 7311 && T.includes(ent(V.pedido2.monto)), `${st}: el aviso dice cuánto vuelve, con el cargo de servicio`, T);
      const n0 = (await v1(`select count(*)::int as n from refunds r join payments p on p.id = r.payment_id where p.business_id = $1`, [b])).n; await FN.barrerFrenados(); await FN.terminarFreno(b);
      const n1 = (await v1(`select count(*)::int as n from refunds r join payments p on p.id = r.payment_id where p.business_id = $1`, [b])).n, na = (await avisos(cli, V.cita.numero, 'seg_cx')).length;
      ok(n0 === n1 && na === 1, `${st}: repetirlo no devuelve ni avisa otra vez`, { n0, n1, na });
    }

    console.log('3 · Los pagos: quién los suelta');
    {
      const b = await negocio(DU), c = await op(b, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' }); await frena(b, 'suspended');
      let r = await NEG.restaurar(b, 'Era un error'); ok(r.ok && (await abiertas(b)) === 'seguridad' && /siguen congelados/.test(r.mensaje), 'restaurar no suelta los pagos, y lo dice', r);
      ok((await de(c)).st === 'cancelled', 'al volver, lo cancelado no revive');
      await FN.barrerFrenados(); const c2 = await op(b, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' }); await FN.terminarFreno(b); ok((await de(c2)).st === 'confirmed', 'con el negocio de vuelta, lo nuevo no se cancela');
      r = await DIN.pagosPausar(b, false, 'Quiero soltarlos'); ok(!r.ok && /Colas/.test(r.mensaje), 'desde Dinero no se sueltan: manda a su caso', r);
      await S.query(`update operations set details = details - 'segAt' where id = (select max(id) from operations where business_id = $1 and cancel_reason = 'cierre_equipo')`, [b]);
      r = await FR.soltarPagosEvt(puede, b, 'Revisado con calma'); ok(/falta 1 cancelación o devolución/.test(r.err ?? ''), 'con devoluciones a clientes por salir no se suelta', r); await FN.barrerFrenados();
      { // Lo que aún no se ha cancelado también cuenta: frenado y guardado, pero con todo lo suyo por cortar.
        const bx = await negocio(DU); await frena(bx); const cx = await op(bx, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' }), px = await plan(bx, cli, { visita: '5 days' });
        r = await FR.soltarPagosEvt(puede, bx, 'Revisado con calma'); ok(/faltan 3 /.test(r.err ?? '') && (await abiertas(bx)) === 'seguridad', 'con citas o planes sin cancelar todavía, tampoco', r);
        await FN.barrerFrenados(); r = await FR.soltarPagosEvt(puede, bx, 'Revisado con calma'); ok(!r.err && (await de(cx)).dev === 5000 && (await de(px)).dev === 14900 && (await abiertas(bx)) === '', 'cuando todo volvió, sí', { r, c: await de(cx), p: await de(px) }); }
      const fz = await FR.frenaElCambio(A, [b]); ok(typeof fz === 'string' && (await FR.frenaElCambio(A, ['no-existe', null])) === null, 'con los pagos congelados no se fusiona ni cambia de dueño', fz);
      r = await FR.soltarPagosEvt(puede, b, 'no'); ok(r.err, 'sin motivo no se sueltan', r);
      r = await FR.soltarPagosEvt({ ...puede, id: DU }, b, 'Revisado con calma'); ok(r.err && (await abiertas(b)) === 'seguridad', 'quien es del negocio no los suelta', r);
      r = await FR.mantenerPagosEvt(puede, b, 'Falta un papel'); ok(!r.err && (await abiertas(b)) === 'seguridad', 'mantener cierra el caso y siguen congelados', r);
      r = await FR.soltarPagosEvt(puede, b, 'Revisado con calma'); const z = await v1(`select payouts_paused as p from stripe_accounts where business_id = $1`, [b]);
      ok(!r.err && (await abiertas(b)) === '' && !z.p && (await avisos(DU, b, 'biz_seg_sueltos')).length === 1, 'con motivo se sueltan, y el negocio lo sabe', { r, z });
      const b2 = await negocio(DU); await frena(b2, 'suspended'); r = await FR.soltarPagosEvt(puede, b2, 'Revisado con calma'); ok(!r.err && (await abiertas(b2)) === 'suspension' && !(await avisos(DU, b2, 'biz_seg_sueltos')).length, 'si sigue suspendido, la pausa sigue por esa causa y no se avisa que salen', r);
      const su = await persona('Sara'), b3 = await negocio(su); SES = { ...puede, id: su }; r = await frena(b3); SES = puede; ok(!r.ok && (await abiertas(b3)) === '' && (await v1(`select status from businesses where id = $1`, [b3])).status === 'active', 'nadie frena su propio negocio', r);
      const AN = await avisos(DU, b, 'biz_seg_frenado'); ok(AN.length === 1 && !AN[0].body.includes(RAZON) && /Estamos revisando tu página por seguridad/.test(AN[0].body), 'el negocio recibe un aviso con la frase fija, sin el motivo del equipo', AN);
      const sinc = await negocio(DU, { cuenta: false }); r = await frena(sinc); ok(r.ok && (await abiertas(sinc)) === 'seguridad', 'sin cuenta de cobro también queda congelado: la que conecte nace en pausa', r);
      const sel = (await v1(`select negocio_se_fue($1) as v`, [sinc])).v; ok(sel === true, 'frenado no cobra cuotas ni renovaciones');
      const ot = await negocio(DU); await frena(ot, 'hidden', 'otra'); ok((await v1(`select negocio_se_fue($1) as v`, [ot])).v === false, 'oculto por otra cosa, lo aceptado sigue');
    }

    console.log('3b · Una persona del equipo');
    {
      const b = await negocio(DU), m = await silla(b), m2 = await silla(b), conf = { st: 'confirmed', acepto: true, pago: 'captured' }, con = async (o, x) => { await S.query(`update operations set member_id = $2::uuid where id = $1::bigint`, [o.id, x]); return o; };
      const suya = await con(await op(b, cli, 'appointment', conf), m), en = await con(await op(b, cli, 'appointment', { ...conf, dt: 'in', cuando: '-10 minutes' }), m), otra = await con(await op(b, cli, 'appointment', conf), m2), suelta = await op(b, cli, 'appointment', conf), pl = await plan(b, cli, { visita: '5 days' }); await con(pl.v, m);
      const z = async () => Object.fromEntries((await q(`select member_id::text as m, payouts_paused as p from member_payout_accounts where business_id = $1`, [b])).map((x) => [x.m === m ? 'm' : 'm2', x.p]).concat([['neg', (await v1(`select payouts_paused as p from stripe_accounts where business_id = $1`, [b])).p]]));
      const p = await FN.previoNegocio(puede, b, m); let r = await NEG.staffPagina(b, m, true, RAZON, 'seguridad'); const X = { suya: await de(suya), en: await de(en), otra: await de(otra), suelta: await de(suelta), plan: await de(pl), visita: await de(pl.v) };
      ok(r.ok && X.suya.st === 'cancelled' && X.suya.dev === 5000 && X.en.st === 'confirmed' && ['otra', 'suelta', 'plan', 'visita'].every((n) => X[n].st === 'confirmed' && !X[n].dev), 'solo lo suyo sin atender se cancela y vuelve; lo de los demás, lo empezado y el plan siguen', { r, X });
      ok(p.personas === 1 && p.devuelve === 5000 && p.empezadas === 1, 'lo que se leyó antes es lo que pasó', p);
      ok(J(await z()) === J({ m: true, m2: false, neg: false }) || ((x) => x.m && !x.m2 && !x.neg)(await z()), 'se congela solo su cuenta', await z());
      const L = await avisos(cli, suya.numero, 'seg_cx_persona'); ok(L.length === 1 && limpio(L) && (await avisos(DU, b, 'biz_seg_persona')).length === 1, 'al cliente se le dice que esa persona no está, no que el negocio se fue; el dueño lo sabe', L);
      const c = await caso(b); ok(c.desde && c.motivo === RAZON && c.negocioFrenado.gente.length === 1 && !c.negocioFrenado.todo && J([...c.negocioFrenado.revisar, ...c.negocioFrenado.empezadas].map((e) => e.numero).sort()) === J([en.numero, pl.v.numero].sort()), 'el caso está en la cola con su nombre, lo empezado y la visita de plan que otra persona tiene que dar', c);
      await NEG.cambiarEstado(b, 'suspended', RAZON, 'otra'); await NEG.restaurar(b, 'Todo bien'); ok(((x) => x.m && !x.m2 && !x.neg)(await z()), 'suspender y restaurar el negocio no suelta la suya', await z());
      await NEG.staffPagina(b, m, false, 'Era un error'); ok((await z()).m, 'volver a mostrarla tampoco');
      r = await FR.soltarPagosEvt(puede, b, 'Revisado con calma'); ok(!!r.err && (await z()).m, 'soltar los pagos del negocio no suelta los de su gente', r);
      // Si la sacan del equipo y la vuelven a invitar, la fila nueva nace con sus pagos en pausa.
      const tel = '+1570555' + String(Math.floor(1000 + Math.random() * 8999)); await q(`update business_members set phone = $2, status = 'removed' where id = $1::uuid`, [m, tel]);
      const m3 = await (async () => { const x = (await v1(`insert into business_members (business_id, kind, status, display_name, phone) values ($1, 'staff', 'active', 'Silla otra vez', $2) returning id::text`, [b, tel])).id; await q(`insert into member_payout_accounts (member_id, business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1::uuid, $2, $3, 'enabled', true, true, true)`, [x, b, 'acct_sim_' + x.slice(0, 12)]); return x; })();
      const pau = async (x) => (await v1(`select payouts_paused as p from member_payout_accounts where member_id = $1::uuid`, [x])).p; ok(await pau(m3), 'sacarla y volver a invitarla no abre una cuenta sin congelar');
      r = await FR.soltarPagosEvt(puede, b, 'Revisado con calma', 'equipo'); ok(!r.err && ((x) => !x.m && !x.m2 && !x.neg)(await z()) && !(await pau(m3)), 'los suelta el equipo, con motivo', { r, z: await z() });
      const m4 = await silla(b); await NEG.staffPagina(b, m4, true, RAZON, 'otra'); r = await NEG.staffPagina(b, m4, true, RAZON, 'seguridad'); ok(r.ok && (await pau(m4)), 'quitada por otra cosa puede pasar a seguridad sin volver a mostrarse', r);
    }

    console.log('4 · Lo que falla, lo neutro y las monedas');
    {
      const b = await negocio(DU, { cat: 'NEG-SALUD' }), c = await op(b, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured', det: { rubro: 'salud' } }); await frena(b);
      const L = await avisos(cli, c.numero); ok(L.length === 1 && L[0].tpl === 'sal_seg_cx' && !J(L).includes('Casa') && limpio(L), 'salud: el aviso no dice ni el negocio ni qué era', L);
      const b2 = await negocio(DU), c2 = await op(b2, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' });
      await S.query(`update sim_intents set captured_cents = 0, status = 'canceled' where id = (select stripe_payment_intent from payments where id = $1::bigint)`, [c2.pid]);
      await frena(b2); let x = await de(c2); const f1 = (await caso(b2)).negocioFrenado, al = () => q(`select kind from money_alerts where business_id = $1`, [b2]);
      ok(x.st === 'cancelled' && x.rst === 'failed' && f1.fallidas === 1 && f1.faltan === 1 && (await al()).length > 0, 'una devolución que no sale queda a la vista, con su alerta', { x, f1, a: await al() });
      await FN.barrerFrenados(); ok((await de(c2)).n === 1, 'no se insiste cada minuto');
      await S.query(`update refunds set created_at = created_at - interval '2 hours' where payment_id = $1::bigint`, [c2.pid]);
      await S.query(`update sim_intents set captured_cents = 5000, status = 'succeeded' where id = (select stripe_payment_intent from payments where id = $1::bigint)`, [c2.pid]);
      await FN.barrerFrenados(); x = await de(c2); const f2 = (await caso(b2)).negocioFrenado; ok(x.dev === 5000 && x.pago === 'refunded' && f2.faltan === 0 && f2.fallidas === 0, 'se reintenta sola y, cuando pasa, el caso queda limpio', { x, f2 });
      ok((await avisos(cli, c2.numero, 'seg_cx')).length === 1, 'y el aviso no se repite');
      // La base lo cree retenido y Stripe ya lo cobró: vuelve solo. Y una cancelada con la llave de antes no se devuelve otra vez.
      { const b5 = await negocio(DU), h = await op(b5, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'held' }), v = await op(b5, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' }); await S.query(`update sim_intents set status = 'succeeded', captured_cents = 5000 where id = (select stripe_payment_intent from payments where id = $1::bigint)`, [h.pid]);
        await S.query('begin'); const w = await COB.anotarDevolucionPago(S, { paymentId: v.pid, centavos: 5000, por: 'policy', actorId: null, motivo: 'Antes', idem: `seg-${v.pid}`, nadieMira: true }); await S.query('commit'); if (w.ok) await COB.ejecutarDevolucionPago(w.id, { nadieMira: true });
        await frena(b5); await FN.barrerFrenados(); const y1 = await de(h), y2 = await de(v), f5 = (await caso(b5)).negocioFrenado, d5 = await q(`select status, told_at is not null as dicho from refund_dues where operation_id = any($1::bigint[])`, [[h.id, v.id]]);
        ok(y1.dev === 5000 && y1.n === 1 && y1.rst === 'done' && f5.faltan === 0 && (await avisos(cli, h.numero, 'seg_cx')).length === 1, 'retenida en la base y ya cobrada en Stripe: vuelve sola, con un aviso', { y1, f5 });
        ok(w.ok && y2.dev === 5000 && y2.n === 1 && d5.length === 2 && d5.every((d) => d.status === 'done' && d.dicho), 'lo devuelto con la llave de antes no se devuelve otra vez', { w, y2, d5 }); }
      // La que no salió y el equipo resolvió por fuera: no se vuelve a pedir y la cancelada termina.
      { const b6 = await negocio(DU), o6 = await op(b6, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' }); await S.query(`update sim_intents set captured_cents = 0, status = 'canceled' where id = (select stripe_payment_intent from payments where id = $1::bigint)`, [o6.pid]); await frena(b6);
        await S.query(`update refunds set outside_at = now(), created_at = created_at - interval '2 hours' where payment_id = $1::bigint`, [o6.pid]); await FN.barrerFrenados(); await FN.barrerFrenados(); const y = await de(o6);
        ok(y.n === 1 && y.dev === 0 && (await v1(`select details ? 'segAt' as x from operations where id = $1::bigint`, [o6.id])).x && (await caso(b6)).negocioFrenado.faltan === 0, 'lo resuelto por fuera no se pide otra vez y el caso termina', y); }
      // Una parte ya la devolvió el equipo por fuera: al volver a pedir la rechazada, solo lo que falta.
      { const b7 = await negocio(DU), o7 = await op(b7, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' }), sim = (st, n) => S.query(`update sim_intents set captured_cents = $2, status = $3 where id = (select stripe_payment_intent from payments where id = $1::bigint)`, [o7.pid, n, st]);
        await sim('canceled', 0); await S.query('begin'); const w = await COB.anotarDevolucionPago(S, { paymentId: o7.pid, centavos: 1500, por: 'policy', actorId: null, motivo: 'Una parte', idem: `parte-${o7.pid}`, nadieMira: true }); await S.query('commit'); await COB.ejecutarDevolucionPago(w.id, { nadieMira: true });
        await S.query(`update refunds set outside_at = now() where id = $1::bigint`, [w.id]); await frena(b7); await S.query(`update refunds set created_at = created_at - interval '2 hours' where payment_id = $1::bigint`, [o7.pid]); await sim('succeeded', 5000); await FN.barrerFrenados();
        const y = await q(`select status, amount_cents as n from refunds where payment_id = $1::bigint order by refunds.id`, [o7.pid]); ok(y.length === 3 && y[1].n === 3500 && y[2].n === 3500 && y[2].status === 'done', 'con una parte resuelta por fuera, vuelve a pedirse solo lo que falta', y); }
      // La visita de un plan: su devolución falla y el equipo la devuelve a mano. El plan termina, sin devolver dos veces.
      { const b4 = await negocio(DU), p4 = await plan(b4, cli, { visita: '5 days' }), sim = (st, n) => S.query(`update sim_intents set captured_cents = $2, status = $3 where id = (select stripe_payment_intent from payments where id = $1::bigint)`, [p4.pid, n, st]);
        await sim('canceled', 0); await frena(b4); const a1 = await de(p4); await sim('succeeded', 14900);
        await S.query('begin'); const mano = await COB.anotarDevolucionPago(S, { paymentId: p4.pid, centavos: 14900, por: 'admin', actorId: EQ, motivo: 'A mano', idem: `mano-${p4.pid}`, nadieMira: true }); await S.query('commit'); if (mano.ok) await COB.ejecutarDevolucionPago(mano.id, { nadieMira: true });
        await S.query(`update refunds set created_at = created_at - interval '2 hours' where payment_id = $1::bigint`, [p4.pid]); await FN.barrerFrenados(); const a2 = await de(p4), f4 = (await caso(b4)).negocioFrenado;
        ok(a1.rst === 'failed' && mano.ok && a2.dev === 14900 && f4.faltan === 0, 'devuelta a mano, el plan termina y no se devuelve dos veces', { a1, mano, a2, f4 }); }
      // Un código canjeado con monedas.
      const COD = (await v1(`select cup_codigo() as c`)).c, b3 = await negocio(DU), u = await persona('Mina'), cp = (await S.query(`insert into coupons (business_id, city_id, title, cost_coins, monthly_stock, status) values ($1, 'hzl', '{"es":"Café gratis","en":"Free coffee"}', 100, 10, 'live') returning id::text`, [b3])).rows[0].id;
      const en = (await S.query(`insert into coin_entries (user_id, city_id, delta, reason_key, ref_kind, ref_id) values ($1::uuid, 'hzl', -100, 'canje', 'cupon', $2) returning id::text`, [u, COD]).catch((e) => ({ e: e.message }))); if (en.e) throw new Error(en.e);
      await S.query(`insert into coupon_redemptions (coupon_id, business_id, city_id, user_id, code, cost_coins, coin_entry_id, expires_at) values ($1::bigint, $2, 'hzl', $3::uuid, $4, 100, $5::bigint, now() + interval '20 days')`, [cp, b3, u, COD, en.rows[0].id]);
      ok(!(await q(`select * from cup_frenar($1)`, [b3])).length, 'los códigos de un negocio que no está frenado no se tocan');
      await frena(b3); const cr = await v1(`select status, return_entry_id is not null as vuelta from coupon_redemptions where code = $1`, [COD]);
      ok(cr.status === 'expired' && cr.vuelta && (await avisos(u, COD, 'seg_monedas')).length === 1, 'el código canjeado y sin usar: las monedas vuelven, con su aviso', cr);
    }

    console.log('5 · A la vez');
    {
      let mal = [], gana = { va: 0, vuelve: 0 };
      for (let i = 0; i < 6; i++) { const b = await negocio(DU), c = await op(b, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured' }); await S.query(`update businesses set status = 'hidden', hidden_cause = 'seguridad', status_by = $2::uuid where id = $1`, [b, EQ]);
        await Promise.all([FN.terminarFreno(b), FNB.terminarFreno(b)]); await FN.terminarFreno(b); const x = await de(c), n = (await avisos(cli, c.numero, 'seg_cx')).length; if (x.st !== 'cancelled' || x.n !== 1 || x.dev !== 5000 || n !== 1) mal.push({ x, n }); }
      ok(!mal.length, 'dos barridos a la vez, 6 veces: una devolución y un aviso', mal);
      mal = [];
      for (let i = 0; i < 8; i++) { const b = await negocio(DU), c = await op(b, cli, 'appointment', { st: 'confirmed', acepto: true, pago: 'captured', cuando: '5 minutes', det: { rubro: 'hogar', dom: true } });
        const emp = () => CF.citaPaso(b, c.numero, 'llegue', DU).catch((e) => ({ ok: false, e: e.message }));
        const r = i === 0 ? [await emp(), await frena(b)] : i === 7 ? [await frena(b), await emp()] : await Promise.all([new Promise((s) => setTimeout(s, i * 5)).then(() => frena(b)), emp()]), x = await de(c);
        if (x.st === 'confirmed' && x.n === 0) gana.va++; else if (x.st === 'cancelled' && x.n === 1 && x.dev === 5000) gana.vuelve++; else mal.push({ r, x }); }
      ok(!mal.length && gana.va && gana.vuelve, `el freno y el negocio que empieza a la vez, 8 veces: o se hace o vuelve, nunca las dos (${gana.va} empezadas, ${gana.vuelve} devueltas)`, mal);
      mal = [];
      for (let i = 0; i < 6; i++) { const b = await negocio(DU), u = await persona('Rosa'), p = await plan(b, u, { visita: '5 days' }); const r = await Promise.all([frena(b), PLB.planCliente(u, p.numero, 'cancelar', undefined, 9e6).catch((e) => ({ ok: false, e: e.message }))]); await FN.barrerFrenados(); const x = await de(p); if (x.st !== 'cancelled' || x.n > 1 || x.dev > 14900 || r[1].e) mal.push({ r, x }); }
      ok(!mal.length, 'el freno y quien cancela su plan a la vez, 6 veces: nunca dos devoluciones ni un candado cruzado', mal);
      mal = [];
      for (let i = 0; i < 6; i++) { const b = await negocio(DU), c = await op(b, cli, 'appointment', { pago: 'held' }); const r = await Promise.all([frena(b), new Promise((s) => setTimeout(s, i * 5)).then(() => CF.citaPaso(b, c.numero, 'confirmar', DU)).catch((e) => ({ ok: false, e: e.message }))]); await FN.barrerFrenados(); const x = await de(c); if (x.st !== 'cancelled' || !(x.pago === 'released' || (x.pago === 'refunded' && x.n === 1))) mal.push({ r, x }); }
      ok(!mal.length, 'el freno y el negocio que acepta a la vez, 6 veces: queda cancelada y sin dinero cobrado', mal);
    }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    if (antes !== null) await q(`update feature_flags set enabled = $1 where key = 'operaciones.partes_vivas'`, [antes]).catch(() => undefined);
    if (S) {
      await S.query(`update operations set status = 'cancelled', cancelled_at = coalesce(cancelled_at, now()) where business_id = any($1::text[]) and status not in ('done', 'cancelled')`, [negocios]).catch((e) => console.log(e.message));
      await S.query(`update plan_subscriptions set status = 'cancelled' where business_id = any($1::text[])`, [negocios]).catch(() => undefined); await S.query(`update businesses set status = 'hidden' where id = any($1::text[])`, [negocios]).catch(() => undefined);
      await S.query(`update queue_items set status = 'decided', decision = 'prueba', decided_at = now() where business_id = any($1::text[]) and status = 'open'`, [negocios]).catch(() => undefined); await S.query(`update money_alerts set status = 'resolved' where business_id = any($1::text[])`, [negocios]).catch(() => undefined); await S.query(`update users set delete_at = null where id = any($1::uuid[])`, [personas]).catch(() => undefined);
      await S.query('set session_replication_role = origin').catch(() => undefined); S.release();
    }
    await A.end(); await B.end();
  }
  console.log(`\n${fallas ? '✗' : '✓'} s46-negocio: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
