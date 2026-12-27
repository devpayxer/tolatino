// 23 dic · Seguridad · S-46 · Inscripciones: lo que el equipo ocultó no se confirma, no recibe otra propuesta ni se acepta; decir «no hay cupo», no aceptar y cancelar siguen.
// También cuando el equipo lo oculta justo mientras el negocio confirma (dos transacciones). Al volver a mostrarse, todo sigue como estaba.
// Precondiciones propias (su escuela, sus grupos y sus personas): corre dos veces seguidas. Uso: node pruebas/e2e/insc-oculto.cjs. Escribe «✓ …» o «✗ …».
const crypto = require('crypto');
const { arnes } = require('../lib/sq2-comun.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');

(async () => {
  const H = arnes(), { q1, db, ok, igual } = H, I = cargarApp('apps/web/lib/inscripciones.ts');
  try {
    const D = await H.persona('Duena'), E = (await H.negocio('NEG-EDU', D, null, 'pro')).id;
    const it = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', '{"es":"Curso oculto","en":"Hidden course"}'::jsonb, 9000, 'curso', '{}'::jsonb, true, 'live') returning id::text`, [E])).id;
    const grupo = async (n) => (await q1(`insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, seats_total, purpose) values ($1, 'hzl', $2::bigint, '{"es":"Grupo","en":"Group"}'::jsonb, (now() at time zone 'America/New_York')::date + $3::int, (now() at time zone 'America/New_York')::date + 60, 9, 'insc') returning id::text`, [E, it, n])).id;
    const g1 = await grupo(9), g2 = await grupo(12);
    const pide = async () => { const u = await H.persona('Alumna'), r = await I.inscribirme(u, E, { svc: it, grupo: g1, para: 'yo', clave: crypto.randomUUID(), visto: { total: 9000, deposito: 0 } }, 'pruebas', null); if (!r.ok) throw new Error(r.msg.es); return { u, n: r.numero }; };
    const est = async (n) => (await q1(`select status as s from operations where number = $1`, [n])).s;
    const servicio = (st, c = db) => c.query(`update items set status = $2, updated_at = now() where id = $1::bigint`, [it, st]);
    const negocio = (st) => db.query(`update businesses set status = $2 where id = $1`, [E, st]);
    const pausa = (m) => db.query(`update businesses set modules_off = case when $2::text is null then modules_off - 'svc' else modules_off || jsonb_build_object('svc', jsonb_build_object('reason', $2::text, 'at', now(), 'by', 'ayuda')) end where id = $1`, [E, m]);
    for (const [que, pon, quita] of [['en pausa por posible estafa', () => pausa("Pausa por revisión de To'Latino (H-1): posible estafa."), () => pausa(null)], ['retirado tras la revisión', () => pausa("Retirado por To'Latino (H-1): pidió dinero"), () => pausa(null)], ['el servicio oculto', () => servicio('hidden'), () => servicio('live')], ['el negocio oculto', () => negocio('hidden'), () => negocio('active')], ['el negocio suspendido', () => negocio('suspended'), () => negocio('active')]]) {
      const a = await pide(), b = await pide(), c = await pide(), d = await pide();
      for (const x of [b, c]) if (!(await I.responderInsc(E, x.n, 'otro', D, g2)).ok) throw new Error('no se propuso el otro grupo');
      const w = await H.persona('Espera'), we = (await q1(`insert into waitlist_entries (business_id, city_id, item_id, group_id, user_id) values ($1, 'hzl', $2::bigint, $3::bigint, $4) returning id::text`, [E, it, g1, w])).id;
      await pon();
      const of = await I.ofrecerCupo(E, we, D); ok(!of.ok && (await q1(`select status as s from waitlist_entries where id = $1::bigint`, [we])).s === 'waiting', `${que}: tampoco se ofrece su cupo a quien espera`);
      const r = await I.responderInsc(E, a.n, 'confirmar', D); ok(!r.ok && (!/^el negocio/.test(que) ? /revisando/.test(r.msg.es) && /reviewing/.test(r.msg.en) : r.msg.es.length > 10 && !/revisando este servicio/.test(r.msg.es)), `${que}: no se confirma, y dice por qué`); igual(await est(a.n), 'pending', 'la solicitud sigue esperando');
      ok(!(await I.responderInsc(E, a.n, 'otro', D, g2)).ok && await est(a.n) === 'pending', `${que}: tampoco se propone otro grupo`);
      const ac = await I.inscCliente(b.u, b.n, 'aceptar'); ok(!ac.ok && ac.msg.es.length > 10 && await est(b.n) === 'change_proposed', `${que}: la persona no acepta la propuesta`);
      ok((await I.inscCliente(c.u, c.n, 'nogracias')).ok, `${que}: decir que no le sirve, sí`);
      ok((await I.responderInsc(E, d.n, 'nohay', D)).ok, `${que}: decir que no hay cupo, sí`);
      await quita();
      ok((await I.responderInsc(E, a.n, 'confirmar', D)).ok && (await I.inscCliente(b.u, b.n, 'aceptar')).ok, `${que}: al volver a mostrarse, se confirma y se acepta`);
    }
    { // Otra pausa del equipo («Grupos que no abrieron», la ciudad): no entra nadie nuevo, pero lo ya pedido sigue su camino.
      const a = await pide(), b = await pide(); await I.responderInsc(E, b.n, 'otro', D, g2); await pausa('Muchos grupos cancelados');
      const n = await pide().then(() => true, () => false);
      ok(!n && (await I.responderInsc(E, a.n, 'confirmar', D)).ok && (await I.inscCliente(b.u, b.n, 'aceptar')).ok, 'con una pausa que no es por estafa: no se pide nada nuevo, y lo ya pedido se confirma y se acepta'); await pausa(null); }
    const a = await pide(), cx = await db.connect();
    try {
      await cx.query('begin'); await servicio('hidden', cx);
      const va = I.responderInsc(E, a.n, 'confirmar', D); let espera = false;
      for (let i = 0; i < 40 && !espera; i++) { await new Promise((z) => setTimeout(z, 50)); espera = (await q1(`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and query like '%for share of i%'`)).n > 0; }
      await cx.query('commit'); const r = await va;
      ok(espera && !r.ok && await est(a.n) === 'pending', `ocultado justo mientras se confirma: espera y no se confirma (esperó: ${espera})`);
    } finally { await cx.query('rollback').catch(() => undefined); cx.release(); await servicio('live'); }
  } catch (x) { H.cae(x); }
  await H.fin();
})();
