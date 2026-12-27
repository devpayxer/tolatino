// 23 dic · Cursos (Cu-1a, migración 0961): un grupo por mes o por semana sigue abierto hasta que la escuela lo cierra. Lo decide la base
// (class_groups.ongoing, disparador class_groups_sigue): aguanta el barrido de antes («empezado» y, al otro día, «terminado»). En un campamento cada semana
// tiene fecha y termina a los 7 días; un curso, una clase y una visita no cambian. Y la reparación de la 0961, corrida de verdad sobre datos dañados
// dentro de una transacción que se deshace: reabre lo que cerró el barrido, no lo que cerró la escuela; quien entró sin grupo pasa al grupo si cabe.
// Precondiciones propias (corre dos veces seguidas): sus negocios, su cliente y sus grupos.
// Uso: node pruebas/e2e/cursos-grupo-sigue.cjs   (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok).
const fs = require('fs'), path = require('path');
const A = require('../lib/alt-fin.cjs');
const { db, ok } = A;
const E = A.modulo('apps/web/lib/edu.ts', {});
const MIG = path.join(__dirname, '../../packages/db/migrations/0961_grupos_que_siguen_abiertos.sql');
// El barrido de ANTES, palabra por palabra (lib/inscripciones.ts › vencerInsc, pasos 2 y 4), solo para UN negocio.
const BARRIDO = [
  `update class_groups g set status = 'started', updated_at = now() from cities c where c.id = g.city_id and g.purpose = 'insc' and g.status = 'open' and g.starts_on <= (now() at time zone c.timezone)::date and g.business_id = $1`,
  `update class_groups g set status = 'finished', updated_at = now() from cities c where c.id = g.city_id and g.purpose = 'insc' and g.status = 'started' and coalesce(g.ends_on + 7, g.starts_on + 1) <= (now() at time zone c.timezone)::date and g.business_id = $1`,
];

(async () => {
  try {
    const u = await A.usuario('GrupoSigue'), h = await A.hoy();
    const dia = async (n) => (await A.q1(`select ($1::date + $2::int)::text as d`, [h, n])).d;
    const B = await A.negocio('cgs', 'NEG-EDU', 'Prueba grupo sigue'), K = await A.negocio('cgk', 'NEG-NINOS', 'Prueba campamento'), T = await A.negocio('cgt', 'NEG-NINOS', 'Prueba after school');
    const sub = async (b, tipo) => db.query(`update businesses set subcategory_ids = array[(select id from subcategories where category_id = 'NEG-NINOS' and business_type = $2 and status = 'on' order by id limit 1)] where id = $1`, [b, tipo]);
    await sub(K, 'camp'); await sub(T, 'after');
    const item = async (q, b, k, n = k) => (await q.query(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs) values ($1, 'svc', $2::jsonb, 5000, $3, '{"sem": 4}'::jsonb) returning id::text`, [b, JSON.stringify({ es: `Prueba ${n}`, en: `Test ${n}` }), k])).rows[0].id;
    const grupo = async (q, b, it, ini, o = {}) => (await q.query(`insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, seats_total, seats_booked, status) values ($1, 'hzl', $2::bigint, $3::jsonb, $4::date, $5::date, $6, $7, $8) returning id::text`,
      [b, it, JSON.stringify({ es: o.l ?? 'Grupo', en: o.l ?? 'Group' }), ini, o.fin ?? null, o.total ?? 5, o.booked ?? 0, o.st ?? 'open'])).rows[0].id;
    const ver = async (q, id) => (await q.query(`select status as st, ongoing as sigue, starts_on::text as ini, ends_on::text as fin, seats_booked::int as n from class_groups where id = $1::bigint`, [id])).rows[0];

    console.log('Al abrirlo desde el panel');
    const iMes = await item(db, B, 'mes'), iCur = await item(db, B, 'curso'), iCla = await item(db, B, 'clase'), iAft = await item(db, T, 'semana'), iCam = await item(db, K, 'semana');
    const abrir = async (b, it, mas = {}) => { const c = await db.connect(); try { return await E.abrirGrupo(c, b, { item: it, inicio: h, dows: [1, 3], min: 1140, libres: 5, ...mas }); } finally { c.release(); } };
    const G = {};
    for (const [k, b, it, mas] of [['mes', B, iMes], ['curso', B, iCur], ['clase', B, iCla], ['semana', T, iAft], ['unaSemana', T, iAft, { una: true, label: 'Solo esta semana' }], ['camp', K, iCam]]) { const r = await abrir(b, it, mas); if (!r.ok) throw new Error(`${k}: ${r.es}`); G[k] = r.id; }
    const V = {}; for (const k of Object.keys(G)) V[k] = await ver(db, G[k]);
    ok(V.mes.sigue && V.mes.fin === null, 'por mes: sigue, sin fecha de fin');
    ok(V.semana.sigue && V.semana.fin === null, 'por semana: sigue, sin fecha de fin');
    ok(!V.unaSemana.sigue && V.unaSemana.fin === await dia(6), 'por semana, «solo esa semana»: termina a los 7 días');
    ok(!V.camp.sigue && V.camp.fin === await dia(6), 'campamento: la semana termina a los 7 días');
    ok(!V.curso.sigue && V.curso.fin === await dia(27) && !V.clase.sigue && V.clase.fin === h, 'el curso y la clase suelta, con su fecha de siempre');

    console.log('Pasa el tiempo y corre el barrido de antes');
    await db.query(`update class_groups set starts_on = $2::date where id = any($1::bigint[])`, [[G.mes, G.semana], await dia(-40)]);
    for (let i = 0; i < 2; i++) for (const b of [B, T, K]) for (const s of BARRIDO) await db.query(s, [b]);
    ok((await ver(db, G.mes)).st === 'open' && (await ver(db, G.semana)).st === 'open', 'a los 40 días, el grupo por mes y el de por semana siguen abiertos');
    ok((await ver(db, G.curso)).st === 'started' && (await ver(db, G.camp)).st === 'started', 'el curso y la semana de campamento, empezados');
    const H = await E.herramientaEdu(B), g = H.cursos.find((x) => x.id === iMes).grupos[0];
    ok(!!g && g.sigue === true && g.estado === 'open' && g.libres === 5, 'la herramienta de la escuela lo enseña abierto, con sus 5 cupos');
    await db.query(`update class_groups set status = 'finished' where id = $1::bigint`, [G.mes]);
    ok((await ver(db, G.mes)).st === 'finished' && !(await E.herramientaEdu(B)).cursos.find((x) => x.id === iMes).grupos.length, 'cuando la escuela lo cierra, se cierra y sale de la herramienta');
    const mal = await db.query(`update class_groups set ongoing = false where id = $1::bigint`, [G.semana]).then(() => ver(db, G.semana));
    ok(mal.sigue === true, 'nadie lo apaga a mano: la base lo vuelve a poner');

    console.log('La reparación de la 0961 sobre datos dañados');
    const c = await db.connect();
    try {
      await c.query('begin'); await c.query(`set local lock_timeout = '10s'`);
      await c.query('drop trigger class_groups_sigue on class_groups'); await c.query('alter table class_groups drop constraint class_groups_sigue_check'); await c.query('alter table class_groups drop column ongoing');
      const insc = async (b, it, k, det = {}, st = 'confirmed') => (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) values ($1, 'enrollment', 'hzl', $2, $3, $4, $5::jsonb, 0, 0, 'local', gen_random_uuid(), true) returning id::text`,
        [A.num('I'), b, u, st, JSON.stringify({ k, rubro: 'edu', item_id: it, group_id: null, band_id: null, starts_on: null, ends_on: null, svc: { es: 'Prueba', en: 'Test' }, ...det })])).rows[0].id;
      const marco = (op) => c.query(`insert into operation_events (operation_id, kind, actor) values ($1::bigint, 'insc_done', 'member')`, [op]);
      const ini = await dia(-20), R = {};
      const i1 = await item(c, B, 'mes', 'reparar 1'), i2 = await item(c, B, 'mes', 'reparar 2'), i3 = await item(c, B, 'mes', 'reparar 3'), i4 = await item(c, B, 'mes', 'reparar 4'), i5 = await item(c, B, 'mes', 'reparar 5'), i6 = await item(c, B, 'mes', 'reparar 6');
      R.barrido = await grupo(c, B, i1, ini, { st: 'finished', total: 3, booked: 1 }); // lo cerró el barrido; con dos personas sin grupo y sitio para una… y otra
      const viva = await insc(B, i1, 'mes', { group_id: R.barrido });
      const s1 = await insc(B, i1, 'mes'), s2 = await insc(B, i1, 'mes', {}, 'pending'), s3 = await insc(B, i1, 'mes'), fuera = await insc(B, i1, 'mes', {}, 'cancelled');
      R.escuela = await grupo(c, B, i2, ini, { st: 'finished' }); await marco(await insc(B, i2, 'mes', { group_id: R.escuela }, 'done'));
      R.unaSola = await grupo(c, B, i3, ini, { st: 'finished', booked: 1 }); await marco(await insc(B, i3, 'mes', { group_id: R.unaSola }, 'done')); await insc(B, i3, 'mes', { group_id: R.unaSola });
      R.mismoDia = await grupo(c, B, i4, h, { st: 'finished' }); // la escuela lo cerró hoy, el día en que empieza
      R.a = await grupo(c, B, i5, ini, { st: 'finished', l: 'Grupo A' }); R.b = await grupo(c, B, i5, ini, { st: 'started', l: 'Grupo B' }); const duda = await insc(B, i5, 'mes');
      const i7 = await item(c, B, 'mes', 'reparar 7'); R.otro = await grupo(c, B, i7, ini, { st: 'finished', booked: 1 }); const prop = await insc(B, i7, 'mes', { alt_group_id: R.otro }, 'change_proposed');
      R.quitado = await grupo(c, B, i7, ini, { st: 'cancelled', l: 'Quitado' }); await c.query(`update class_groups set updated_at = now() - interval '200 days' where id = $1::bigint`, [R.quitado]);
      const nunca = await insc(B, i6, 'mes');
      R.camp = await grupo(c, K, iCam, ini, { st: 'finished', l: 'Semana pasada' }); const enCamp = await insc(K, iCam, 'semana', { group_id: R.camp });
      const cuerpo = fs.readFileSync(MIG, 'utf8').replace(/^begin;$/m, '').replace(/^commit;$/m, '');
      await c.query(cuerpo);
      const est = {}; for (const k of Object.keys(R)) est[k] = await ver(c, R[k]);
      const det = async (op) => (await c.query(`select details as d from operations where id = $1::bigint`, [op])).rows[0].d;
      ok(est.barrido.st === 'open' && est.barrido.sigue, 'el que cerró el barrido vuelve a estar abierto');
      ok(est.escuela.st === 'finished' && est.mismoDia.st === 'finished', 'los que cerró la escuela siguen cerrados');
      ok(est.unaSola.st === 'open', 'terminar a una sola persona no era cerrar el grupo: se reabre');
      ok(est.barrido.n === 3 && (await det(s1)).group_id === R.barrido && (await det(s2)).group_id === R.barrido && (await det(s1)).group.es === 'Grupo', 'dos personas sin grupo pasan al único grupo, hasta llenarlo (3 de 3)');
      ok((await det(s3)).group_id === null && (await det(s3)).sin_grupo === true, 'la que ya no cabe queda marcada para que la escuela decida');
      ok((await det(fuera)).group_id === null && !('sin_grupo' in (await det(fuera))) && !('sin_grupo' in (await det(viva))), 'una cancelada y la que ya tenía grupo no se tocan');
      ok(est.a.st === 'open' && est.b.st === 'open' && (await det(duda)).sin_grupo === true, 'con dos grupos no se adivina: queda marcada');
      ok(est.otro.n === 1 && (await det(prop)).group_id === null && !('sin_grupo' in (await det(prop))), 'quien tiene propuesto «otro grupo» ya tiene ahí su cupo: no se cuenta dos veces');
      ok(est.quitado.st === 'cancelled' && (await c.query(`select updated_at < now() - interval '199 days' as v from class_groups where id = $1::bigint`, [R.quitado])).rows[0].v, 'un grupo cancelado no se toca, ni su fecha');
      ok(!('sin_grupo' in (await det(nunca))), 'una clase que nunca tuvo grupos no se marca');
      ok(est.camp.st === 'finished' || est.camp.st === 'started', 'la semana de campamento no se queda abierta');
      ok(est.camp.fin === await dia(-14) && (await det(enCamp)).ends_on === await dia(-14), 'y su fin queda escrito, también en la inscripción');
      await c.query(`update class_groups set status = 'finished' where id = $1::bigint`, [R.barrido]);
      for (const t of ['_m0961', '_cerro_la_escuela']) await c.query(`drop table ${t}`);
      await c.query(cuerpo);
      ok((await ver(c, R.barrido)).st === 'finished' && (await ver(c, R.barrido)).n === 3, 'corrida otra vez no reabre ni mueve nada');
    } finally { await c.query('rollback').catch(() => undefined); c.release(); }
  } catch (x) { A.fallo(x); }
  await A.cerrar('cursos-grupo-sigue');
})();
