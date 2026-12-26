// 24 dic · Seguridad · S-115 · A los 30 días se borra todo a su fecha, y el teléfono espera solo mientras a esa persona se le esté devolviendo dinero (migración 1174). Con los archivos
// REALES (datos/purgar, cuenta) contra la base de pruebas, sin servidor. Datos propios; corre dos veces seguidas. Uso: node pruebas/e2e/purga-devolucion.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp, cargar } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0, num = Number(String(Date.now()).slice(-7));
const ok = (c, m) => { checks++; if (!c) fallas++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
const D = cargar('apps/web/lib/db.ts'), db = D.db(), hex = () => crypto.randomBytes(8).toString('hex');
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const PU = cargarApp('apps/web/lib/datos/purgar.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/medios.ts': { mediosListos: () => true, borrarObjeto: async () => undefined } });
const CU = cargarApp('apps/web/lib/cuenta.ts', { 'apps/web/lib/db.ts': D });
// Las filas del dinero se escriben sin los disparadores de su motor: aquí se mira la purga, no el cobro.
const crudo = async (s, v = []) => { const k = await db.connect(); try { await k.query('set session_replication_role = replica'); return (await k.query(s, v)).rows[0]; } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name, home_city_id, email) values ($1, $2, 'Devuelve', 'hzl', $3) returning id::text, phone`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n, `d${hex()}@example.com`]));
const vencer = (u) => db.query(`update users set delete_at = now() - interval '1 minute' where id = $1`, [u]);
const fila = (u) => q1(`select phone, first_name as n, last_name as a, email, status as st, purged_at is not null as fin from users where id = $1`, [u]);
const debe = async (u) => (await q1(`select cuenta_con_dinero($1::uuid) as d`, [u])).d;
const cobro = async (u, biz) => { const op = (await crudo(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details, is_test, done_at) values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'done', 4000, 4000, '{}'::jsonb, true, now()) returning id::text`, [`D-9${++num}`, biz, u])).id;
  return { op, p: (await crudo(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 4000, 0, 'captured', now()) returning id::text`, [op, u, biz, `pi_sim_${hex()}`])).id }; };
const devolucion = async (p, st, extra = null) => (await crudo(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, retry_of) values ($1::bigint, 1000, 'Prueba', 'policy', $2, $3, $4::bigint) returning id::text`, [p, st, `s115-${hex()}`, extra])).id;
const entra = async (u, via = 'codigo') => { const c = await db.connect(); try { await c.query('begin'); return await CU.abrirSesionEn(c, { dev: crypto.randomUUID(), ip: null, ua: null, via }, async () => (await c.query(`select id::text, first_name, cuenta_estado(status, status_until) as status, status_until as until, delete_at, false as nuevo from users where id = $1`, [u])).rows[0]); } finally { await c.query('rollback'); c.release(); } };

(async () => {
  try {
    // Uno sin promotor: un negocio tiene un solo referido, y otra prueba pudo dejarle el suyo.
    const biz = (await q1(`select b.id from businesses b where b.city_id = 'hzl' and b.status = 'active' and b.owner_user_id is not null and not exists (select 1 from business_referrals r where r.business_id = b.id) order by b.id limit 1`)).id;
    console.log('1 · Una devolución fallida');
    const A = await persona('Ada'), k = await cobro(A.id, biz); await devolucion(k.p, 'failed');
    await db.query(`insert into favorites (user_id, kind, target_id) values ($1, 'business', $2)`, [A.id, biz]);
    await vencer(A.id); let r = await PU.purgarCuenta(A.id), f = await fila(A.id);
    ok(!r.ok && f.phone === A.phone && !f.fin, 'el teléfono espera y la purga queda sin terminar');
    ok(f.n === 'Cuenta borrada' && f.a === null && f.email === null && f.st === 'deleted' && !(await q1(`select 1 as x from favorites where user_id = $1`, [A.id])), 'lo demás se borró a su fecha');
    const e1 = await entra(A.id);
    ok(e1.error === 'cuenta_bloqueada' && /darte un dinero que es tuyo/.test(e1.detalle.es) && /paying you money/.test(e1.detalle.en) && !e1.sancion, 'al querer entrar, la persona lo sabe');
    ok((await PU.purgaDe(A.id)).devolucion === true, 'y el equipo ve por qué falta');
    const toca = async (u) => (await PU.purgarVencidas(500).catch(() => []), (await q1(`select count(*)::int as n from purge_runs where user_id = $1`, [u])).n);
    const antes = await toca(A.id); await db.query(`update purge_runs set finished_at = finished_at - interval '2 hours' where user_id = $1`, [A.id]).catch(() => undefined);
    ok((await toca(A.id)) === antes, 'mientras espera no se repite a cada vuelta');
    await devolucion(k.p, 'done'); // el negocio la hizo otra vez: una fila nueva, sin decir de cuál viene
    ok(!(await debe(A.id)), 'hecha en otro intento, ya no se le debe');
    r = await PU.purgarCuenta(A.id); f = await fila(A.id);
    ok(r.ok && f.phone === null && f.fin && (await PU.purgaDe(A.id)).devolucion === false, 'la siguiente vuelta saca el teléfono y la completa');

    console.log('2 · Qué cuenta y qué no');
    const A2 = await persona('Alma'), ka = await cobro(A2.id, biz), ra = await devolucion(ka.p, 'failed');
    ok(await debe(A2.id), 'fallida sin alerta y reciente, sí'); await crudo(`update refunds set created_at = now() - interval '91 days' where id = $1::bigint`, [ra]); ok(!(await debe(A2.id)), 'fallida sin alerta de hace 91 días, no: nunca es para siempre');
    const as = (await crudo(`insert into money_alerts (kind, subject_id, amount_cents, detail) values ('refund_stuck', $1, 1000, '{"es":"Prueba","en":"Test"}'::jsonb) returning id::text`, [ra])).id; ok(await debe(A2.id), 'la que avisó al equipo cuenta aunque sea vieja');
    await crudo(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', (select user_id from staff_members where status = 'active' order by user_id limit 1), 'Hablado')`, [as]); ok(!(await debe(A2.id)), 'y al cerrarla, no');
    const B = await persona('Bea'), kb = await cobro(B.id, biz);
    ok(!(await debe(B.id)), 'un cobro sin devolución, no');
    const d1 = await devolucion(kb.p, 'pending'); ok(await debe(B.id), 'en camino, sí');
    await crudo(`update refunds set status = 'failed' where id = $1::bigint`, [d1]); const d2 = await devolucion(kb.p, 'done', d1);
    ok(!(await debe(B.id)), 'fallida y hecha otra vez, no');
    await crudo(`update refunds set status = 'failed' where id = $1::bigint`, [d2]); ok(await debe(B.id), 'si la segunda también falla, sí');
    const al = (await crudo(`insert into money_alerts (kind, subject_id, amount_cents, detail) values ('refund_failed', $1, 1000, '{"es":"Prueba","en":"Test"}'::jsonb) returning id::text`, [d2])).id;
    ok(await debe(B.id), 'con su alerta abierta, sí');
    await crudo(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', (select user_id from staff_members where status = 'active' order by user_id limit 1), 'Se le pagó aparte')`, [al]); ok(!(await debe(B.id)), 'con su alerta cerrada por el equipo, no');
    await crudo(`insert into refund_dues (operation_id, idem_key, reason, initiated_by) values ($1::bigint, $2, '{"es":"x","en":"x"}', 'policy')`, [kb.op, `s115-${hex()}`]); ok(await debe(B.id), 'lo que se le debe y todavía no salió, sí');
    await crudo(`update refund_dues set status = 'done', done_at = now() where operation_id = $1::bigint`, [kb.op]); ok(!(await debe(B.id)), 'hecho, no');

    console.log('3 · La cuenta que se juntó con esta');
    const C = await persona('Cira'), M = await persona('Mara'), km = await cobro(M.id, biz), dm = await devolucion(km.p, 'failed');
    await crudo(`update users set status = 'merged', merged_into = $2, phone = null where id = $1`, [M.id, C.id]);
    ok(await debe(C.id), 'lo de la fusionada cuenta para la que queda');
    await crudo(`update refunds set chargeback_at = now() where id = $1::bigint`, [dm]); ok(!(await debe(C.id)), 'el banco ya se lo devolvió: no');

    console.log('3b · La alerta que sigue abierta manda, y lo que solo quedó en una alerta');
    const alerta = async (k, s) => (await crudo(`insert into money_alerts (kind, subject_id, amount_cents, detail) values ($1, $2, 1000, '{"es":"Prueba","en":"Test"}'::jsonb) returning id::text`, [k, s])).id;
    const cierra = (a) => crudo(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', (select user_id from staff_members where status = 'active' order by user_id limit 1), 'Hablado')`, [a]);
    const abierta = async (t, i, o = false) => (await q1(`select devolucion_fallida_abierta($1, $2::bigint, now() - interval '200 days', $3) as d`, [t, i, o])).d;
    const g1 = String(9e8 + ++num), aG = await alerta('extra_refund_stuck', g1); ok(await abierta('gateway_refunds', g1), 'pasarela: cuenta con su propia alerta abierta (extra_refund_stuck), aunque sea vieja');
    ok(!(await abierta('refunds', g1)), 'y no se confunde con otra devolución del mismo número');
    await cierra(aG); ok(!(await abierta('gateway_refunds', g1)), 'pasarela: cerrada, ya no');
    const g2 = String(9e8 + ++num), aR = await alerta('gateway_review', `gateway_refunds:${g2}`); await cierra(aR);
    ok((await q1(`select devolucion_fallida_abierta('gateway_refunds', $1::bigint, now(), false) as d`, [g2])).d, 'pasarela: una revisión ya decidida no tapa la fallida reciente');
    const L = await persona('Lía'), kl = await cobro(L.id, biz), numero = (await q1(`select number as n from operations where id = $1::bigint`, [kl.op])).n;
    for (const [s, m] of [[`cancelacion:vcx-${numero}`, 'por su número'], [`cancelacion:pcx-${kl.op}`, 'por su operación'], [`cancelacion:ayr-1-p${kl.p}`, 'por su cobro'], [`sobra:${kl.op}`, 'lo que sobró'], [`corta:${kl.p}`, 'la que quedó corta'], [`revisada:${kl.p}`, 'el cobro que el equipo ya había revisado'], [`tope:${kl.op}`, 'el depósito de más'], [`alc-vuelta:${kl.op}`, 'el alcohol que volvió']]) {
      const a = await alerta('refund_stuck', s); const antesD = await debe(L.id); await cierra(a); ok(antesD && !(await debe(L.id)), `solo en una alerta (${m}): espera, y al cerrarla no`); }
    const du = (await crudo(`insert into refund_dues (operation_id, idem_key, reason, initiated_by) values ($1::bigint, $2, '{"es":"Prueba","en":"Test"}'::jsonb, 'policy') returning id::text`, [kl.op, `s115-${hex()}`])).id;
    ok(await debe(L.id), 'una deuda sin terminar: espera'); await cierra(await alerta('refund_stuck', `deuda:${du}`)); ok(!(await debe(L.id)), 'si el equipo cierra su alerta, el teléfono sale');
    ok((await q1(`select array(select dinero_alerta_de(x) from unnest(array['drive-decidido:4', 'rebaja:5', 'seg-plazo:6', 'plan-visita:7', 'plan-visita:7:9', 'mano:8', 'disputa:drive-dev-3', 'por-pagar:x', 'restaurado:x:1', '12']) x) as l`)).l.join() === 'drive-decidido:4,rebaja:5,seg-plazo:6,plan:7,plan:7,mano:8,drive-decidido:3,,,', 'cada forma de alerta dice de quién es; las del negocio, de nadie');
    const pg = await persona('Pago'), kp = await cobro(pg.id, biz); await devolucion(kp.p, 'failed'); await crudo(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values ($1::bigint, 100, 'Otra', 'policy', 'done', $2) returning id::text`, [kp.p, `s115-${hex()}`]);
    ok(await debe(pg.id), 'otra devolución más chica del mismo cobro no la cubre');

    console.log('3c · El repartidor con dinero por cobrar y el premio ganado');
    const cero = async (u) => (await q1(`select cuenta_por_pagar($1::uuid)::int as n`, [u])).n;
    const R = await persona('Rosa'); await crudo(`insert into driver_balances (user_id, city_id, balance_cents) values ($1, 'hzl', 2350)`, [R.id]);
    await vencer(R.id); r = await PU.purgarCuenta(R.id); f = await fila(R.id);
    ok(await cero(R.id) === 2350 && !r.ok && f.phone === R.phone && f.n === 'Cuenta borrada' && (await PU.purgaDe(R.id)).devolucion === true, 'saldo sin pagar: el teléfono espera; lo demás se borró');
    ok(/darte un dinero que es tuyo/.test((await entra(R.id)).detalle.es), 'y al entrar lo sabe');
    const suAlerta = async () => q1(`select a.id::text, a.amount_cents as n from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = $1`, [`por-pagar:${R.id}`]);
    await PU.purgarVencidas(1).catch(() => []); ok(!(await suAlerta()), 'recién vencida, todavía no se avisa');
    await db.query(`update users set delete_at = now() - interval '15 days' where id = $1`, [R.id]); await PU.purgarVencidas(1).catch(() => []);
    const aP = await suAlerta(); ok(aP && Number(aP.n) === 2350, 'a los 14 días lo ve el equipo de dinero, con el monto'); ok(await debe(R.id), 'y sigue esperando');
    await crudo(`update driver_balances set balance_cents = 0 where user_id = $1`, [R.id]);
    const py = (await crudo(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, stripe_account_id, status, idempotency_key) values ($1, 'hzl', 'weekly', '2026-W50', 2350, 'acct_prueba123', 'in_transit', $2) returning id::text`, [R.id, `weekly:${R.id}:2026-W50`])).id;
    ok(await debe(R.id), 'pago en camino: espera'); await crudo(`update driver_payouts set status = 'paid' where id = $1::bigint`, [py]); ok(!(await debe(R.id)), 'pagado: ya no');
    await PU.purgarVencidas(1).catch(() => []); ok((await q1(`select action as a from money_alert_notes where alert_id = $1::bigint order by id desc limit 1`, [aP.id]))?.a === 'resuelta_sola', 'y su alerta se cierra sola');
    await crudo(`update driver_payouts set status = 'failed' where id = $1::bigint`, [py]); await crudo(`update driver_balances set balance_cents = 2350 where user_id = $1`, [R.id]); ok(await debe(R.id), 'si el banco lo devuelve, vuelve a esperar');
    await crudo(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', (select user_id from staff_members where status = 'active' order by user_id limit 1), 'Se le pagó en efectivo')`, [aP.id]);
    r = await PU.purgarCuenta(R.id); ok(!(await debe(R.id)) && r.ok && (await fila(R.id)).phone === null, 'el equipo la cierra con su motivo: el teléfono sale. Nunca es para siempre');
    const Pr = await persona('Premio'); await crudo(`insert into business_referrals (promoter_user_id, code, business_id, city_id, status, reward_cents) values ($1, $3, $2, 'hzl', 'calificado', 5000)`, [Pr.id, biz, `S115${hex()}`]);
    ok(await debe(Pr.id), 'un premio ya ganado: espera'); await crudo(`delete from business_referrals where promoter_user_id = $1`, [Pr.id]); ok(!(await debe(Pr.id)), 'sin él, no');

    console.log('4 · Sin dinero por devolver, como siempre');
    const S = await persona('Sin'); await vencer(S.id); r = await PU.purgarCuenta(S.id);
    ok(r.ok && (await fila(S.id)).phone === null, 'el teléfono sale a su fecha');
    const V = await persona('Vence'); await vencer(V.id); const e2 = await entra(V.id);
    ok(/empiezas una cuenta nueva/.test(e2.detalle?.es) && !e2.sancion, 'antes de la vuelta del barrido: «se borró»');

    console.log('5 · Suspendida o baneada con el borrado vencido');
    for (const st of ['suspended', 'banned']) {
      const X = await persona('Susp'); await crudo(`update users set status = $2, status_until = case when $2 = 'suspended' then now() + interval '9 days' end where id = $1`, [X.id, st]);
      await crudo(`insert into sanctions (target_kind, target_id, kind, reason, starts_at, by_staff) values ('user', $1, $2, 'Prueba', now(), (select user_id from staff_members where status = 'active' order by user_id limit 1))`, [X.id, st === 'banned' ? 'ban' : 'susp14']);
      ok(!!(await entra(X.id)).sancion, `${st}: sin borrado, puede ver lo suyo`);
      await vencer(X.id); const e = await entra(X.id);
      ok(e.error === 'cuenta_bloqueada' && !e.sancion && e.detalle.es === 'Esta cuenta se borró.', `${st}: vencida, no se le ofrece una pantalla que ya no abre`);
      await PU.purgarCuenta(X.id);
    }
  } catch (e) { fallas++; console.error('  ✗ se detuvo:', e); }
  await db.end().catch(() => undefined);
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} fallas` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
