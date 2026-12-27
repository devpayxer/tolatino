// 24 dic (Hogar H-3) · La guardia: «No me siento seguro» suena en el teléfono del equipo. El SERVIDOR real y la base, en una transacción que se deshace.
//   1. Sin nadie de guardia suena a todo el equipo que puede atender; con guardia, a una persona por ronda y en orden; agotada, a todos.
//   2. Solo se calla cuando alguien TOMA el caso; si lo suelta, vuelve a sonar. Antes del plazo no se repite; dos barridos = una ronda.
//   3. Nunca a quien lo abrió, ni a la otra parte de la visita, ni a quien no puede atender (rol, ciudad, cuenta pausada). Sin nombres ni direcciones en el texto.
//   4. Un aviso que no quedó se reintenta; si nadie puede atender, la tarea falla y lo dice.
// Uso: node pruebas/e2e/hogar-guardia.cjs (con la base de pruebas/servir/base.sh)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
let bien = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); bien++; console.log('  ✓', m); };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  const q = (t, p) => C.query(t, p), v1 = async (t, p) => (await q(t, p)).rows[0];
  const DB = { db: () => ({ query: q }), tx: (f) => f(C) }, sono = []; let caido = false;
  const avisar = async (uid, tpl, v, o) => { if (caido) return false; if ((await q(`insert into notif_once (key) values ($1) on conflict do nothing`, [`${o.unaVez}:${uid}`])).rowCount) sono.push({ uid, tpl, v, o }); return true; };
  try {
    await q('begin');
    const auditadas = [];
    const G = cargarApp('apps/web/lib/guardia.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': require('../lib/acceso-doble.cjs')(DB), 'apps/web/lib/avisos.ts': { avisar }, 'apps/web/lib/admin.ts': { auditar: async (_c, x) => { auditadas.push(x); } } });
    const U = (await q(`select u.id::text from users u where not exists (select 1 from staff_members s where s.user_id = u.id) and not exists (select 1 from business_members m where m.user_id = u.id) order by u.created_at, u.id limit 6`)).rows.map((x) => x.id);
    const [CLI, S1, S2, S3, OTRO, SOLOVE] = U, NEG = 'plomeria-rodriguez';
    // Un equipo propio de la prueba: el que ya hay queda en pausa.
    await q(`update staff_members set status = 'paused'`); await q(`update support_cases set status = 'resolved', resolved_at = now(), resolved_by = 'staff' where topic = 'seguridad' and status <> 'merged'`);
    const st = (u, rol, ciudades = []) => q(`insert into staff_members (user_id, role, cities) values ($1, $2, $3)`, [u, rol, ciudades]);
    await st(S1, 'soporte'); await st(S2, 'admin'); await st(S3, 'soporte', ['hzl']); await st(OTRO, 'soporte', ['rdg']); await st(SOLOVE, 'finanzas');
    let num = 992000;
    const caso = async (abre = CLI, mid = null, user = CLI) => {
      const op = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, pay_mode, details, client_key, is_test)
        select 'C-' || $2, 'appointment', city_id, id, $3, $4, 'confirmed', 'road', now(), 60, 'local', '{"rubro":"hogar"}', gen_random_uuid(), true from businesses where id = $1 returning id::text`, [NEG, ++num, user, mid])).id;
      return v1(`insert into support_cases (number, city_id, user_id, topic, priority, operation_id, sla_due_at, origin) values ('TK-' || $1, 'hzl', $2, 'seguridad', 'alta', $3::bigint, now() + interval '8 hours', 'form') returning id::text, number as num`, [num, abre, op]);
    };
    const corre = async (n = null) => { sono.length = 0; await G.llamarGuardia(n); return sono.map((x) => x.uid).sort().join(); };
    const pasan = (id, min) => q(`update safety_pages set created_at = created_at - make_interval(mins => $2) where support_case_id = $1::bigint`, [id, min]);
    const eq = (...x) => x.sort().join();

    const a = await caso();
    // Esta primera vuelta, con el usuario de la app y su RLS (no como el dueño de la base): es quien la corre de verdad.
    await q(`select set_config('tolatino.acceso', 'sistema:barrido', true), set_config('tolatino.acceso_firma', encode(hmac(convert_to('sistema:barrido|' || pg_backend_pid() || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), (select llave from acceso_llave where id = 1), 'sha256'), 'hex'), true)`);
    await q('set local role tolatino_app');
    const primera = await corre(a.num); await q('reset role');
    ok(primera === eq(S1, S2, S3), 'sin nadie de guardia suena a todo el que puede atender en esa ciudad: no a quien solo ve ni a otra ciudad');
    const x = sono.length ? sono[0] : null;
    ok(x.tpl === 'sop_seguridad' && x.o.href === `/admin/soporte?caso=${a.num}` && Object.keys(x.v).sort().join() === 'ciudad,num', 'el aviso lleva a su caso y solo dice la ciudad y el número');
    const t = await v1(`select grp, sms, sms_mode, push, body->>'es' as es, body->>'en' as en from notif_templates where key = 'sop_seguridad'`);
    ok(t.grp === 'crit' && t.sms && t.sms_mode === 'siempre' && t.push && [t.es, t.en].every((b) => b.match(/\{\w+\}/g).sort().join() === '{ciudad},{num}'), 'es crítico (sale de noche), con push y SMS');
    ok(await corre() === '', 'antes del plazo no se repite');
    await q(`update support_cases set assigned_staff_id = $2, status = 'in_progress' where id = $1::bigint`, [a.id, S1]); await pasan(a.id, 6);
    ok(await corre() === '', 'en cuanto alguien lo toma, se calla');

    const s1 = { id: S1, cities: [], puede: () => true }, s2 = { ...s1, id: S2 };
    ok(await G.ponerGuardia(s1, true) && await G.ponerGuardia(s1, true) && auditadas.length === 1, 'ponerse de guardia dos veces es una, con su auditoría');
    await q(`update staff_duty set started_at = started_at - interval '1 hour'`); await G.ponerGuardia(s2, true);
    ok(!(await G.ponerGuardia({ ...s1, id: SOLOVE, puede: () => false }, true)) && (await G.guardiaDe(s1)).yo && (await G.guardiaDe(s1)).quienes.length === 2, 'quien solo ve no entra; la pantalla dice quiénes están');
    const b = await caso();
    ok(await corre(b.num) === S1, 'con guardia, primero suena a quien entró primero');
    await pasan(b.id, 4); ok(await corre() === '', 'a los 4 minutos todavía no');
    await pasan(b.id, 2); caido = true; await G.llamarGuardia().then(() => ok(false, 'debía fallar'), () => undefined); caido = false;
    ok(await corre() === S2, 'a los 5 minutos sin que nadie lo tome, a la siguiente persona; y si el aviso no quedó, sale en la próxima vuelta');
    await Promise.all([corre(), corre()]); ok((await v1(`select count(*)::int as n from safety_pages where support_case_id = $1::bigint`, [b.id])).n === 2, 'dos barridos no hacen dos rondas');
    await pasan(b.id, 6); ok(await corre() === eq(S1, S2, S3), 'agotada la guardia, a todo el equipo');
    await q(`update support_cases set assigned_staff_id = $2, status = 'in_progress' where id = $1::bigint`, [b.id, S2]); await pasan(b.id, 6);
    ok(await corre() === '', 'tomado: silencio');
    await q(`update support_cases set assigned_staff_id = null, status = 'in_progress' where id = $1::bigint`, [b.id]);
    ok(await corre() === eq(S1, S2, S3), 'si lo suelta, vuelve a sonar');
    await q(`update support_cases set escalated_to = 'finanzas' where id = $1::bigint`, [b.id]); await pasan(b.id, 6);
    ok(await corre() === eq(S1, S2, S3), 'pasarlo a otra área sin que nadie lo tome no lo calla');
    await q(`insert into safety_pages (support_case_id, city_id, round, staff_ids) select $1::bigint, 'hzl', g, array[$2::uuid] from generate_series((select max(round) + 1 from safety_pages where support_case_id = $1::bigint), 24) g`, [b.id, S1]); await pasan(b.id, 30);
    const antes = await corre(); await pasan(b.id, 31); ok(antes === '' && await corre() === eq(S1, S2, S3), 'pasadas las 24 rondas sigue, una vez por hora');
    await q(`update support_cases set status = 'resolved', resolved_at = now(), resolved_by = 'staff' where id = $1::bigint`, [b.id]);

    const c = await caso(S1, null, S1);
    ok(await corre(c.num) === S2, 'a quien lo abrió no le suena, aunque esté de guardia y vaya primero');
    await q(`update support_cases set status = 'resolved', resolved_at = now(), resolved_by = 'staff' where id = $1::bigint`, [c.id]);
    const d = await caso(CLI, null, S1); // la visita es de S1 y quien avisa es la otra parte
    ok(await corre(d.num) === S2, 'a la otra parte de la visita tampoco: el aviso no le llega nunca');
    await pasan(d.id, 6); ok(await corre() === eq(S2, S3), 'ni cuando suena a todo el equipo');
    await q(`update support_cases set status = 'resolved', resolved_at = now(), resolved_by = 'staff' where id = $1::bigint`, [d.id]);
    await G.ponerGuardia(s1, false); await G.ponerGuardia(s2, false); await q(`update staff_members set status = 'paused' where user_id = any($1::uuid[])`, [[S1, S2, S3]]);
    const e = await caso(); let dijo = '';
    await G.llamarGuardia(e.num).catch((err) => { dijo = String(err.message); });
    ok(dijo.includes(e.num) && !(await G.guardiaDe(s1)).quienes.length, 'si nadie puede atender en esa ciudad, la tarea falla y lo dice');
    console.log(`HOGAR-GUARDIA: TODO VERDE (${bien})`);
  } finally { await C.query('rollback'); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
