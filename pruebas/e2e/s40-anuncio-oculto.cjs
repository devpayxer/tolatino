// S-40 (23 dic) · El equipo saca de la vista una propiedad o un carro con visitas vivas. Con los archivos REALES (lib/visitas-inm.ts, lib/ayuda-estafa.ts):
//   ocultar  → las vivas se cancelan en la misma transacción, la hora vuelve a estar libre y se avisa UNA vez a cada persona y UNA al negocio, sin decir por qué;
//   pausar   → quedan en espera: sin dirección, sin recordatorio, sin confirmar ni aceptar otra hora; decir que no y cancelar sí se puede;
//   mostrar  → las que esperaban siguen en pie, con su aviso y su dirección;
//   en pausa y sin tiempo (2 h antes o plazo vencido) → se cancelan solas;
//   una revisión del equipo → cancela todas las visitas igual; el caso de ayuda sigue abierto;
//   a la vez: aceptar otra hora mientras el equipo oculta espera a que termine y no deja una visita confirmada.
// Precondiciones propias (corre dos veces seguidas): su negocio, sus clientes y sus visitas. Cada comprobación escribe «✓ …» o «✗ …».
// Uso: node pruebas/e2e/s40-anuncio-oculto.cjs   (sin servidor)
const A = require('../lib/alt-fin.cjs');
const { db, q1, n1, ok, avisados } = A;
// cfgSql de verdad para los plazos no hace falta: alt-fin lo da en 48. El acceso con RLS (qAcceso) lo pone la app real.
const V = A.modulo('apps/web/lib/visitas-inm.ts');
const E = A.modulo('apps/web/lib/ayuda-estafa.ts', { './visitas-inm': V, './inmuebles': { horasVisita: async () => undefined, recalcularFiltrosInm: async () => undefined }, './autos': { recalcularFiltrosAutos: async () => undefined } });
const conTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
const DIR = '742 Calle Prueba';

(async () => {
  try {
    const B = await A.negocio('s40', 'NEG-INMUEBLE', 'Prueba S-40');
    const casa = async (nombre) => {
      const it = (await q1(`insert into items (business_id, name, price_cents, sell, status, module, svc_kind) values ($1, jsonb_build_object('es', $2::text, 'en', $2::text), 90000, true, 'live', 'svc', 'renta') returning id::text`, [B, nombre])).id;
      await db.query(`insert into property_listings (item_id, business_id, city_id, kind, rent_cents, addr_line, zip, status) values ($1::bigint, $2, 'hzl', 'apto', 90000, $3, '18201', 'available')`, [it, B, DIR]);
      return it;
    };
    const visita = async (it, status, { horas = 120, vence = 24 } = {}) => {
      const u = await A.usuario('S40'), nu = A.num('D');
      const g = async () => (await q1(`insert into class_groups (business_id, city_id, item_id, label, starts_on, seats_total, seats_booked, status, purpose) values ($1, 'hzl', $2::bigint, '{"es":"Hora S-40","en":"Time S-40"}'::jsonb, current_date + 5, 1, 1, 'open', 'visita') returning id::text`, [B, it])).id;
      const grupo = await g(), dia = (await q1(`select ((now() at time zone 'America/New_York')::date + 5)::text as d`)).d;
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, respond_by)
          values ($1, 'visit', 'hzl', $2, $3, $4, now() + make_interval(mins => $5::int), $6::jsonb, 0, 0, 'none', gen_random_uuid(), true, now() + make_interval(mins => $7::int)) returning id::text`,
        [nu, B, u, status, Math.round(horas * 60), JSON.stringify({ what: 'visita', rubro: 'inm', dia, min: 600, item_id: it, item: { es: 'Casa S-40', en: 'House S-40' }, group_id: grupo, alt_group_id: status === 'change_proposed' ? grupo : null }), status === 'confirmed' ? 0 : Math.round(vence * 60)])).id;
      if (status === 'confirmed') await db.query(`update operations set respond_by = null where id = $1::bigint`, [op]);
      if (status === 'change_proposed') await A.propuesta(op, u, new Date(Date.now() + vence * 3600e3), { dia, min: 660, group_id: grupo, at: new Date(Date.now() + 5 * 864e5).toISOString() });
      return { num: nu, op, u, grupo };
    };
    const est = async (v) => q1(`select status as st, cancelled_by as por, cancel_reason as cxr, status_detail as det from operations where id = $1::bigint`, [v.op]);
    const a = (n0, t) => avisados.slice(n0).filter((x) => x[2] === t);
    const equipo = (it, st) => (c) => c.query(`update items set status = $2 where id = $1::bigint`, [it, st]);

    console.log('Ocultar: cancela, suelta la hora y avisa a los dos');
    const c1 = await casa('Casa S-40 A'), P = await visita(c1, 'pending'), C = await visita(c1, 'confirmed'), H = await visita(c1, 'change_proposed'), Y = await visita(c1, 'confirmed', { horas: -0.2 });
    let n0 = avisados.length;
    ok(await conTx(async (c) => { await equipo(c1, 'hidden')(c); return V.retirarAnuncio(c, B, c1, 'equipo'); }) === 3, 'cancela las tres vivas en la misma transacción');
    for (const [v, q] of [[P, 'la pendiente'], [C, 'la confirmada'], [H, 'la de otra hora']]) { const e = await est(v); ok(e.st === 'cancelled' && e.por === 'system' && e.cxr === 'retirado' && e.det === 'retirada', `${q}: cancelada por el sistema, sin culpa (${JSON.stringify(e)})`); }
    ok((await est(Y)).st === 'confirmed', 'la que ya llegó a su hora no se toca');
    ok(await n1(`select sum(seats_booked)::int as n from class_groups where id = any($1::bigint[])`, [[P.grupo, C.grupo, H.grupo]]) === 0, 'las horas vuelven a estar libres');
    await V.avisarRetiradas(B); await V.avisarRetiradas(B); await V.barrerVisitas({ negocio: B });
    ok(a(n0, 'vis_vendido').length === 3, `un aviso a cada persona (${a(n0, 'vis_vendido').length})`);
    ok(a(n0, 'biz_vis_retiradas').length === 1 && a(n0, 'biz_vis_retiradas')[0][3].n === '3', 'uno al negocio, con cuántas');
    ok(a(n0, 'vis_recordatorio').length === 0, 'ningún recordatorio');
    const txt = (await db.query(`select title::text || body::text as t from notif_templates where key in ('vis_vendido', 'vis_pausa', 'vis_sigue', 'biz_vis_retiradas', 'biz_vis_pausa', 'biz_vis_sigue')`)).rows;
    ok(txt.length === 6 && !txt.some((x) => /estafa|fraude|scam|fraud|denuncia|report/i.test(x.t)), 'ningún aviso acusa a nadie');

    console.log('Solo pausar: en espera, sin dirección ni recordatorio');
    const c2 = await casa('Casa S-40 B'), W = await visita(c2, 'confirmed', { horas: 60 }), O = await visita(c2, 'change_proposed'), Q = await visita(c2, 'pending'), N = await visita(c2, 'change_proposed');
    ok((await V.visVista(W.u, W.num)).direccion?.includes(DIR), 'antes de la pausa, la confirmada enseña la dirección');
    n0 = avisados.length;
    ok(await conTx(async (c) => { await equipo(c2, 'hidden')(c); return V.pausarVisitas(c, B, c2); }) === 4, 'las cuatro quedan en espera');
    await V.avisarPausas(B); await V.avisarPausas(B);
    ok(a(n0, 'vis_pausa').length === 4 && a(n0, 'biz_vis_pausa').length === 1, 'un aviso a cada persona y uno al negocio');
    const w = await V.visVista(W.u, W.num);
    ok(w.enPausa && w.direccion === null && w.estado === 'confirmed', 'la confirmada sigue, en espera y sin dirección');
    ok(!(await V.decidirOtraHora(O.u, O.num, true)).ok && (await est(O)).st === 'change_proposed', 'aceptar otra hora no pasa mientras está en pausa');
    ok((await V.decidirOtraHora(N.u, N.num, false)).ok && (await est(N)).st === 'cancelled', 'decir que no sí se puede');
    ok(!(await V.responderVisita(B, Q.num, 'confirmar', Q.u)).ok && (await est(Q)).st === 'pending', 'el negocio no puede confirmar');
    n0 = avisados.length;
    await db.query(`update operations set scheduled_at = now() + interval '3 hours' where id = $1::bigint`, [W.op]);
    ok(await conTx(async (c) => { await equipo(c2, 'live')(c); return V.seguirVisitas(c, B, c2); }) === 3, 'al volver a mostrarla, siguen las tres');
    await V.avisarPausas(B); await V.avisarPausas(B);
    ok(a(n0, 'vis_sigue').length === 3 && a(n0, 'biz_vis_sigue').length === 1, 'un aviso a cada persona y uno al negocio');
    ok(a(n0, 'vis_sigue').find((x) => x[1] === W.u)[3].dir.es.includes(DIR) && a(n0, 'vis_sigue').find((x) => x[1] === Q.u)[3].dir === '', 'la dirección, solo a la confirmada');

    console.log('En pausa y sin tiempo: se cancela sola');
    n0 = avisados.length;
    await conTx(async (c) => { await equipo(c2, 'hidden')(c); return V.pausarVisitas(c, B, c2); });
    await db.query(`update operations set scheduled_at = now() + interval '90 minutes' where id = $1::bigint`, [W.op]);
    await db.query(`update operations set respond_by = now() - interval '1 minute' where id = $1::bigint`, [Q.op]);
    await V.barrerVisitas({ negocio: B }); await V.barrerVisitas({ negocio: B });
    for (const [v, q] of [[W, 'la confirmada a 90 minutos'], [Q, 'la pendiente con el plazo vencido']]) { const e = await est(v); ok(e.st === 'cancelled' && e.cxr === 'retirado' && e.por === 'system', `${q} se cancela sin culpa (${JSON.stringify(e)})`); }
    ok((await est(O)).st === 'change_proposed', 'la que todavía tiene tiempo sigue en espera');
    ok(a(n0, 'vis_vendido').length === 2 && a(n0, 'vis_recordatorio').length === 0 && a(n0, 'vis_exp').length === 0, 'su aviso, y ningún recordatorio ni «no contestó»');

    console.log('Volver a mostrar no le cobra a nadie el tiempo en pausa; ocultar lo ya pausado cancela lo que espera');
    const c5 = await casa('Casa S-40 E'), T = await visita(c5, 'pending', { vence: 1 }), U = await visita(c5, 'confirmed', { horas: 1 });
    await db.query(`update operations set scheduled_at = now() + interval '3 days' where id = $1::bigint`, [T.op]);
    n0 = avisados.length;
    await conTx(async (c) => { await equipo(c5, 'hidden')(c); return V.pausarVisitas(c, B, c5); });
    ok((await est(U)).st === 'cancelled' && (await est(T)).st === 'pending', 'la que ya tenía la hora encima se cancela de una vez; la otra espera');
    ok((await V.enEspera(B))[c5] === 1, 'el equipo ve cuántas esperan');
    const antes = (await q1(`select respond_by as r from operations where id = $1::bigint`, [T.op])).r;
    await new Promise((s) => setTimeout(s, 1200));
    await conTx(async (c) => { await equipo(c5, 'live')(c); return V.seguirVisitas(c, B, c5); });
    ok(new Date((await q1(`select respond_by as r from operations where id = $1::bigint`, [T.op])).r) - new Date(antes) >= 1000, 'el plazo para contestar se corre lo que duró la pausa');
    await conTx(async (c) => { await equipo(c5, 'hidden')(c); return V.pausarVisitas(c, B, c5); });
    ok(await conTx((c) => V.retirarAnuncio(c, B, c5, 'equipo')) === 1 && (await est(T)).st === 'cancelled', 'ocultar del todo cancela la que esperaba');
    await V.avisarRetiradas(B); await V.avisarPausas(B);
    ok(a(n0, 'vis_sigue').length === 0, 'y nadie recibe «sigue en pie»');
    // Con horario de 9 AM a 6 PM: la pausaron ayer a las 5:30 PM y vencía hoy a las 9:30 AM. Le quedaban 60 minutos con el local abierto, y eso es lo que tiene al volver, a la hora que sea.
    const c6 = await casa('Casa S-40 F'), F = await visita(c6, 'pending'), ZH = "(select coalesce(c.timezone, 'America/New_York') from businesses b join cities c on c.id = b.city_id where b.id = $1)", DIA = `(now() at time zone ${ZH})::date`;
    await db.query(`delete from business_hours where business_id = $1 and module = ''`, [B]);
    await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["09:00","18:00"]]'::jsonb from generate_series(0, 6) d`, [B]);
    await db.query(`update operations set respond_by = (${DIA} + time '09:30') at time zone ${ZH}, scheduled_at = now() + interval '5 days' where id = $2::bigint`, [B, F.op]);
    await conTx((c) => equipo(c6, 'hidden')(c)); await db.query(`insert into operation_events (operation_id, kind, actor, at) values ($2::bigint, 'vis_pausa', 'system', (${DIA} - 1 + time '17:30') at time zone ${ZH})`, [B, F.op]);
    await conTx(async (c) => { await equipo(c6, 'live')(c); return V.seguirVisitas(c, B, c6); });
    const q6 = await q1(`select (select abiertos_min from plazo_negocio($1, now(), 1, o.respond_by, null, true)) as quedan, (o.respond_by at time zone ${ZH})::time between '09:00' and '18:00' as dentro from operations o where o.id = $2::bigint`, [B, F.op]);
    ok(q6.dentro && q6.quedan >= 59 && q6.quedan <= 61, `al negocio le quedan los mismos minutos con el local abierto que al pausar (${q6.quedan})`);

    // 24 dic · Un aviso de derechos de autor llega con el anuncio en pausa y después no procede: vuelve a verse y la que esperaba sigue, con el tiempo de la pausa devuelto.
    const DV = A.modulo('apps/web/lib/derechos-vuelta.ts', { './visitas-inm': V, './inmuebles': { horasVisita: async () => undefined, recalcularFiltrosInm: async () => undefined }, './autos': { recalcularFiltrosAutos: async () => undefined }, './derechos-retencion': A.modulo('apps/web/lib/derechos-retencion.ts') });
    const c7 = await casa('Casa S-40 G'), V7 = await visita(c7, 'change_proposed', { vence: 3 });
    const av = await q1(`insert into dmca_notices (city_id, source, lang, work) values ('hzl', 'formulario', 'es', 'Prueba S-40') returning id::text, number as n`);
    await conTx(async (c) => { await equipo(c7, 'hidden')(c); return V.pausarVisitas(c, B, c7); });
    await db.query(`insert into dmca_items (notice_id, city_id, kind, target_id, path, owner_side, business_id, held) values ($1::bigint, 'hzl', 'item', $2, '/n/s40', 'negocio', $3, true)`, [av.id, c7, B]);
    await db.query(`update items set hidden_reason = 'Aviso de derechos de autor ' || $2 where id = $1::bigint`, [c7, av.n]);
    const r7 = (await q1(`select respond_by as r from operations where id = $1::bigint`, [V7.op])).r;
    await db.query(`update dmca_notices set status = 'rejected', reason = 'Prueba', decided_at = now(), decided_by = (select user_id from staff_members order by 1 limit 1), closed_at = now() where id = $1::bigint`, [av.id]);
    await new Promise((s) => setTimeout(s, 1200));
    await conTx((c) => DV.soltarNoAceptado(c, av.id));
    ok((await q1(`select status as s from items where id = $1::bigint`, [c7])).s === 'live' && new Date((await q1(`select respond_by as r from operations where id = $1::bigint`, [V7.op])).r) - new Date(r7) >= 1000, 'al soltarlo el aviso de derechos, el anuncio vuelve y la visita recupera el tiempo de la pausa');
    ok(await n1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'vis_sigue'`, [V7.op]) === 1, 'y queda anotado que sigue, para avisar a los dos');

    console.log('Una revisión del equipo cancela todas las visitas igual (S-112)');
    const c3 = await casa('Casa S-40 C'), R = await visita(c3, 'confirmed', { horas: 0.1 }), S = await visita(c3, 'confirmed');
    const h = await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status) values ($1, $2::bigint, $3, 'hzl', $4, 'ver', 'avisar', 'Me cobraron por ver la casa', 'open') returning id::text, number, business_id, city_id, user_id::text`, [A.num('A'), R.op, B, R.u]);
    await conTx((c) => E.pausarPorAyuda(c, h, { kind: 'user', id: R.u }));
    const igual = async (a, b) => { const f = async (z) => JSON.stringify(await q1(`select o.status, o.status_detail as d, o.cancelled_by as p, o.cancel_reason as r, o.cancelled_at::text as t, (select array_agg(e.kind || ':' || coalesce(e.actor, '') || ':' || coalesce(e.note->>'es', '') order by e.id) from operation_events e where e.operation_id = o.id) as ev from operations o where o.id = $1::bigint`, [z.op])); const x = await f(a), y = await f(b); return x === y ? true : (console.log(x, y), false); };
    ok(await igual(R, S), 'las dos quedan canceladas a la vez, con el mismo texto y la misma historia');
    const n3 = avisados.length; await V.avisarRetiradas(B); const av3 = avisados.slice(n3).map(([, uid, tpl, v]) => ({ uid, tpl, v }));
    ok((await est(R)).st === 'cancelled' && (await est(S)).st === 'cancelled', 'las dos siguen canceladas');
    ok(av3.filter((a) => a.tpl === 'biz_vis_retiradas').length === 1 && av3.find((a) => a.tpl === 'biz_vis_retiradas').v.n === '2', 'el negocio recibe un solo aviso, con las dos', av3);
    ok(av3.some((a) => a.tpl === 'vis_vendido_caso' && a.uid === R.u) && av3.some((a) => a.tpl === 'vis_vendido' && a.uid === S.u) && !av3.some((a) => a.tpl === 'vis_vendido_caso' && a.uid !== R.u), 'solo a la persona con el caso se le dice que sigue abierto', av3);
    ok((await q1(`select status as st from help_requests where id = $1::bigint`, [h.id])).st === 'open', 'su caso sigue abierto por dentro');
    // «Solo pausar» con poco tiempo: también las dos.
    { const c8 = await casa('Casa S-40 H'), R8 = await visita(c8, 'confirmed', { horas: 0.1 }), S8 = await visita(c8, 'confirmed', { horas: 0.1 });
      await db.query(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status) values ($1, $2::bigint, $3, 'hzl', $4, 'ver', 'avisar', 'Me cobraron por ver la casa', 'open')`, [A.num('A'), R8.op, B, R8.u]);
      await conTx(async (c) => { await c.query(`update items set status = 'hidden' where id = $1::bigint`, [c8]); await V.pausarVisitas(c, B, c8); }); ok((await est(R8)).st === 'cancelled' && await igual(R8, S8), 'al pausar con poco tiempo, las dos se cancelan igual'); }
    ok((await q1(`select status as st from items where id = $1::bigint`, [c3])).st === 'hidden', 'el anuncio queda en pausa');

    console.log('A la vez: aceptar otra hora mientras el equipo oculta');
    const c4 = await casa('Casa S-40 D'), Z = await visita(c4, 'change_proposed');
    let acepta;
    // El orden del equipo de verdad: el negocio (for update) y después el artículo. Quien acepta espera en el negocio; si tomara antes el artículo, Postgres cortaría a uno.
    await conTx(async (c) => { await c.query(`select 1 from businesses where id = $1 for update`, [B]); acepta = V.decidirOtraHora(Z.u, Z.num, true); await new Promise((s) => setTimeout(s, 400)); await c.query(`select 1 from items where id = $1::bigint for update`, [c4]); await equipo(c4, 'hidden')(c); await V.retirarAnuncio(c, B, c4, 'equipo'); });
    ok(!(await acepta).ok && (await est(Z)).st === 'cancelled', 'no queda una visita confirmada en un anuncio oculto');
    await db.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where business_id = $1 and status in ('pending', 'change_proposed', 'confirmed')`, [B]);
    await db.query(`update businesses set status = 'hidden' where id = $1`, [B]);
  } catch (e) { A.fallo(e); }
  await A.cerrar('s40-anuncio-oculto');
})();
