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
const debe = async (u) => (await q1(`select cuenta_con_devolucion($1::uuid) as d`, [u])).d;
const cobro = async (u, biz) => { const op = (await crudo(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details, is_test, done_at) values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'done', 4000, 4000, '{}'::jsonb, true, now()) returning id::text`, [`D-9${++num}`, biz, u])).id;
  return { op, p: (await crudo(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 4000, 0, 'captured', now()) returning id::text`, [op, u, biz, `pi_sim_${hex()}`])).id }; };
const devolucion = async (p, st, extra = null) => (await crudo(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, retry_of) values ($1::bigint, 1000, 'Prueba', 'policy', $2, $3, $4::bigint) returning id::text`, [p, st, `s115-${hex()}`, extra])).id;
const entra = async (u, via = 'codigo') => { const c = await db.connect(); try { await c.query('begin'); return await CU.abrirSesionEn(c, { dev: crypto.randomUUID(), ip: null, ua: null, via }, async () => (await c.query(`select id::text, first_name, cuenta_estado(status, status_until) as status, status_until as until, delete_at, false as nuevo from users where id = $1`, [u])).rows[0]); } finally { await c.query('rollback'); c.release(); } };

(async () => {
  try {
    const biz = (await q1(`select id from businesses where city_id = 'hzl' and status = 'active' and owner_user_id is not null order by id limit 1`)).id;
    console.log('1 · Una devolución fallida');
    const A = await persona('Ada'), k = await cobro(A.id, biz); await devolucion(k.p, 'failed');
    await db.query(`insert into favorites (user_id, kind, target_id) values ($1, 'business', $2)`, [A.id, biz]);
    await vencer(A.id); let r = await PU.purgarCuenta(A.id), f = await fila(A.id);
    ok(!r.ok && f.phone === A.phone && !f.fin, 'el teléfono espera y la purga queda sin terminar');
    ok(f.n === 'Cuenta borrada' && f.a === null && f.email === null && f.st === 'deleted' && !(await q1(`select 1 as x from favorites where user_id = $1`, [A.id])), 'lo demás se borró a su fecha');
    const e1 = await entra(A.id);
    ok(e1.error === 'cuenta_bloqueada' && /devolverte un dinero/.test(e1.detalle.es) && /refunding you/.test(e1.detalle.en) && !e1.sancion, 'al querer entrar, la persona lo sabe');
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
