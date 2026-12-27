// 24 dic · CIT-3, pieza 3 (docs/diseno/plan/cierre-con-citas.md) · Visitas de Bienes Raíces y Autos: el negocio propone otra hora a una CONFIRMADA (sigue a su hora y el cupo propuesto
//   queda tomado mientras vive), la retira, y dice «No se puede» mientras la persona no contesta. Con los libs de verdad (cargarApp). Después de CADA camino se recuentan los cupos: lo que
//   dice class_groups tiene que ser, exacto, lo que ocupan las visitas. Negocios, anuncios y personas propios de cada corrida.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/visita-negocio-salidas.cjs
const { randomUUID } = require('node:crypto');
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0;
const ok = (x, m) => { n++; if (!x) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const TZ = `'America/New_York'`;
(async () => {
  const app = (f) => cargarApp(`apps/web/lib/${f}.ts`), V = app('visitas-inm'), { vistoDe } = app('visitas-inm-comun'), { db, tx } = app('db');
  const q = async (t, a = []) => (await db().query(t, a)).rows, q1 = async (t, a) => (await q(t, a))[0];
  const persona = async (nom) => (await q1(`insert into users (phone, first_name, phone_verified_at) values ($1, $2, now()) returning id::text`, ['+1' + telLibre(), nom])).id;
  const negocio = async (base) => {
    const id = negocioSinDueno(base, 'Visitas').id, dueno = await persona('Duena');
    await db().query(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'owner', 'Duena', 'active')`, [id, dueno]);
    await db().query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]);
    for (let d = 0; d < 7; d++) await db().query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]'::jsonb) on conflict do nothing`, [id, d]);
    return { id, dueno };
  };
  const I = await negocio(sql(`select id from businesses where category_id = 'NEG-INMUEBLE' and status = 'active' and is_demo order by id limit 1`)), OTRO = await negocio(sql(`select id from businesses where category_id = 'NEG-INMUEBLE' and status = 'active' and is_demo order by id limit 1`));
  const casa = async (b = I.id) => {
    const it = (await q1(`insert into items (business_id, name, price_cents, sell, status, module, svc_kind) values ($1, '{"es":"Casa VNS","en":"House VNS"}'::jsonb, 90000, true, 'live', 'svc', 'renta') returning id::text`, [b])).id;
    await db().query(`insert into property_listings (item_id, business_id, city_id, kind, rent_cents, addr_line, zip, status) values ($1::bigint, $2, 'hzl', 'apto', 90000, '742 Calle Prueba', '18201', 'available')`, [it, b]);
    return it;
  };
  const cupo = async (it, dia, min, total = 1, b = I.id, purpose = 'visita') => (await q1(`insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, start_min, dur_min, seats_total, status, purpose)
      select $1, 'hzl', $2::bigint, '{"es":"Hora VNS","en":"Time VNS"}'::jsonb, d, d, $4, 30, $5, 'open', $6 from (select (now() at time zone ${TZ})::date + $3::int as d) z returning id::text`, [b, it, dia, min, total, purpose])).id;
  /* Los cupos, contados de nuevo desde las visitas de sus negocios. */
  const cuadra = async (m) => {
    const mal = await q(`select g.id::text, g.seats_booked as dice, count(o.id)::int as son from class_groups g
        left join operations o on o.business_id = g.business_id and o.kind = 'visit' and ((o.status = 'pending' and o.details->>'group_id' = g.id::text) or (o.status = 'change_proposed' and o.details->>'alt_group_id' = g.id::text)
          or (o.status in ('confirmed', 'done') and (o.details->>'group_id' = g.id::text or o.details->>'alt_group_id' = g.id::text)))
       where g.business_id = any($1::text[]) group by g.id having g.seats_booked <> count(o.id)`, [[I.id, OTRO.id, ...mas]]);
    const sueltas = await q(`select o.number from operations o where o.business_id = any($1::text[]) and o.kind = 'visit'
        and (select count(*) from change_proposals p where p.operation_id = o.id and p.status = 'open') <> case when o.status = 'change_proposed' or (o.status = 'confirmed' and jsonb_typeof(o.details->'alt') = 'object') then 1 else 0 end`, [[I.id, OTRO.id, ...mas]]);
    if (mal.length || sueltas.length) throw new Error(`ASSERT cupos (${m}): ${JSON.stringify({ mal, sueltas })}`);
  };
  const mas = [];
  const lleno = async (g) => (await q1(`select seats_booked as n from class_groups where id = $1::bigint`, [g])).n;
  const bien = async (p, m) => { const r = await p; if (!r?.ok) throw new Error(`ASSERT ${m}: ${JSON.stringify(r)}`); await cuadra(m); return r; };
  const malo = async (p, re, m) => { const r = await p; ok(r?.ok === false && re.test(r.msg.es) && r.msg.en, `${m} («${r?.msg?.es}»)`); await cuadra(m); };
  const loQueVe = async (it, b = I.id) => { const x = (await V.bookingVisita(b, it, null)).item; return { item: it, que: x.que, visto: vistoDe(x.copia) }; }; // AUT-49 · se manda lo que la pantalla enseñaba
  const pide = async (it, hora, b = I.id, extra = {}) => { const u = await persona('Rosa'), r = await V.pedirVisita(u, b, { ...(await loQueVe(it, b)), hora, clave: randomUUID(), ...extra }, 'pruebas'); if (!r.ok) throw new Error('ASSERT pedir: ' + JSON.stringify(r)); return { u, num: r.numero, b }; };
  const conf = async (it, hora, b = I.id, extra = {}) => { const v = await pide(it, hora, b, extra); await bien(V.responderVisita(b, v.num, 'confirmar', I.dueno), 'confirmar'); return v; };
  const est = async (v) => q1(`select o.id::text, o.status as st, o.cancel_reason as cxr, o.details->>'dia' as dia, (o.details->>'min')::int as min, o.details->>'group_id' as g, o.details->>'alt_group_id' as alt, o.scheduled_at::text as at, o.respond_by from operations o where number = $1`, [v.num]);
  const avisos = async (v, tpl) => (await q(`select n.body from notifications n where n.ref_id = $1 and n.tpl = $2`, [v.num, tpl])).map((x) => JSON.stringify(x.body));
  const prop = (v, g, b = v.b) => V.proponerVisita(b, v.num, String(g), I.dueno), ret = (v, b = v.b) => V.retirarVisita(b, v.num, I.dueno), dice = (v, si, u = v.u) => V.decidirOtraHora(u, v.num, si);
  const vencer = async (v) => db().query(`update change_proposals p set respond_by = now() - interval '1 minute' from operations o where o.id = p.operation_id and o.number = $1 and p.status = 'open'`, [v.num]);

  console.log('1 · Proponer otra hora a una confirmada');
  const c1 = await casa(), A = await cupo(c1, 3, 600), B = await cupo(c1, 4, 660), C = await cupo(c1, 5, 720), D = await cupo(c1, 6, 780);
  let v = await conf(c1, A), antes = await est(v);
  const H = await V.horasVisNegocio(I.id, v.num);
  ok(H.map((h) => h.id).join() === [B, C, D].join(), 'las horas que se ofrecen: las libres, sin la suya');
  ok(await V.horasVisNegocio(OTRO.id, v.num) === null, 'otro negocio no las ve');
  await malo(prop(v, B, OTRO.id), /no existe/, 'otro negocio no propone'); await malo(prop(v, A), /no está libre|ya tiene/, 'la misma hora no'); await malo(prop(v, 999999999), /no está libre/, 'una hora que no es suya no');
  await bien(prop(v, B), 'proponer');
  let e = await est(v);
  ok(e.st === 'confirmed' && e.at === antes.at && e.g === A && e.alt === B && e.respond_by === null, 'sigue confirmada, a su hora');
  ok(await lleno(A) === 1 && await lleno(B) === 1, 'su cupo y el propuesto quedan tomados');
  ok(Math.abs((await q1(`select extract(epoch from p.respond_by - now()) / 3600 as h from change_proposals p where p.operation_id = $1::bigint and p.status = 'open'`, [e.id])).h - 24) < 0.1, 'tiene 24 h para contestar');
  const a1 = await avisos(v, 'vis_prop'); ok(a1.length === 1 && !/\{\w+\}/.test(a1[0]), `le llega un aviso (${a1[0]})`);
  ok(await V.horasVisNegocio(I.id, v.num) === null, 'con una propuesta abierta no se ofrecen horas'); await malo(prop(v, C), /Ya propusiste otra hora/, 'una sola a la vez');
  const vc = await V.visVista(v.u, v.num), vn = await V.visDetalle(I.id, v.num, I.dueno);
  ok(vc.estado === 'confirmed' && vc.alt?.min === 660 && vc.altHasta?.h && vc.min === 600 && vc.direccion, 'la persona ve la propuesta, su hora y la dirección'); ok(vn.alt?.min === 660 && vn.altHasta && vn.otraNo, 'el panel, igual');
  ok((await V.visPanel(I.id)).proximas.find((x) => x.numero === v.num)?.alt?.min === 660, 'y en la lista del panel');
  await V.pedirVisita(await persona('Ana'), I.id, { ...(await loQueVe(c1)), hora: B, clave: randomUUID() }, 'pruebas').then((r) => ok(!r.ok && r.hora, 'nadie más puede pedir la hora propuesta'));

  console.log('2 · Aceptar, no aceptar, retirar');
  await malo(dice(v, true, await persona('Ajena')), /no existe/, 'otra persona no la contesta');
  await bien(dice(v, true), 'aceptar'); e = await est(v);
  ok(e.st === 'confirmed' && e.g === B && !e.alt && e.min === 660 && e.at !== antes.at && await lleno(A) === 0 && await lleno(B) === 1, 'aceptar: queda a la hora nueva y suelta la de antes');
  ok((await avisos(v, 'biz_vis_alt_ok')).length === 1, 'el negocio lo sabe'); await malo(dice(v, true), /ya cambió/, 'dos veces no'); await malo(ret(v), /ya no está abierta/, 'aceptada ya no se retira');
  await bien(prop(v, C), 'segunda'); await bien(dice(v, false), 'no me sirve'); e = await est(v);
  ok(e.st === 'confirmed' && e.g === B && !e.alt && await lleno(B) === 1 && await lleno(C) === 0 && (await avisos(v, 'biz_vis_prop_no')).length === 1, 'no aceptar: sigue como estaba, suelta solo la propuesta y avisa');
  await bien(prop(v, C), 'tercera'); await malo(ret(v, OTRO.id), /no existe/, 'otro negocio no la retira'); await bien(ret(v), 'retirar'); e = await est(v);
  ok(e.st === 'confirmed' && e.g === B && await lleno(C) === 0 && (await avisos(v, 'vis_prop_ret')).length === 1, 'retirar: igual, y la persona lo sabe'); await malo(ret(v), /ya no está abierta/, 'dos veces no'); await malo(dice(v, true), /ya cambió/, 'retirada no se acepta');
  await malo(prop(v, D), /Ya propusiste 3 horas/, 'tres por visita, y no más'); ok(await V.horasVisNegocio(I.id, v.num) === null, 'ni se ofrecen');

  console.log('3 · Vencer');
  v = await conf(c1, A); await bien(prop(v, C), 'proponer'); await vencer(v);
  const rs0 = await Promise.all([V.barrerVisitas({ numero: v.num }), V.barrerVisitas({ numero: v.num }), dice(v, true)]); await cuadra('vencer'); e = await est(v);
  ok(rs0[2].ok === false && e.st === 'confirmed' && e.g === A && !e.alt && await lleno(A) === 1 && await lleno(C) === 0, 'vencida: no se acepta, la visita sigue y se suelta solo su cupo');
  await V.barrerVisitas({ numero: v.num }); await cuadra('otra pasada'); ok((await avisos(v, 'biz_vis_prop_fin')).length === 1, 'un solo aviso al negocio');
  // Cerca: el plazo termina una hora antes de la propuesta, y no pasa de la hora de la visita.
  const pr = await q1(`select ((now() + interval '5 hours') at time zone ${TZ})::date - (now() at time zone ${TZ})::date as d, (extract(hour from (now() + interval '5 hours') at time zone ${TZ}) * 60)::int as m`), W = await conf(c1, D), N1 = await cupo(c1, pr.d, pr.m);
  await bien(prop(W, N1), 'proponer hoy mismo'); ok((await q1(`select p.respond_by = (p.proposed->>'at')::timestamptz - interval '1 hour' as si from change_proposals p join operations o on o.id = p.operation_id where o.number = $1 and p.status = 'open'`, [W.num])).si, 'el plazo termina una hora antes de la propuesta'); await bien(ret(W), 'retirar');
  await db().query(`update operations set scheduled_at = now() + interval '5 hours' where number = $1`, [v.num]); await bien(prop(v, C), 'proponer cerca');
  ok((await q1(`select p.respond_by = o.scheduled_at as si from change_proposals p join operations o on o.id = p.operation_id where o.number = $1 and p.status = 'open'`, [v.num])).si, 'el plazo termina a la hora de la visita'); await bien(ret(v), 'retirar');
  await db().query(`update operations set scheduled_at = now() + interval '10 minutes' where number = $1`, [v.num]); await malo(prop(v, C), /Falta muy poco/, 'a punto de empezar no se propone');
  await db().query(`update operations set scheduled_at = now() + interval '3 days' where number = $1`, [v.num]); await bien(prop(v, C), 'proponer'); await db().query(`update operations set scheduled_at = now() + interval '10 minutes' where number = $1`, [v.num]);
  await bien(V.marcarVisita(I.id, v.num, 'paso', I.dueno), 'marcar'); ok(await lleno(C) === 0, 'marcar «Pasó» con una propuesta abierta suelta la propuesta');

  console.log('4 · Una solicitud: proponer, «No se puede» y cancelar');
  const c2 = await casa(), E1 = await cupo(c2, 3, 600), E2 = await cupo(c2, 4, 600);
  v = await pide(c2, E1); ok((await V.horasVisNegocio(I.id, v.num)).map((h) => h.id).join() === E2, 'en una solicitud también hay horas que ofrecer');
  await bien(prop(v, E2), 'proponer en pendiente'); e = await est(v); ok(e.st === 'change_proposed' && await lleno(E1) === 0 && await lleno(E2) === 1 && (await avisos(v, 'vis_alt')).length === 1, 'hace lo de siempre: suelta la pedida y toma la propuesta');
  await malo(ret(v), /ya cambió/, 'ahí no se retira'); await malo(V.responderVisita(OTRO.id, v.num, 'nopuede', OTRO.dueno), /no existe/, 'otro negocio no la cierra'); await malo(V.responderVisita(I.id, v.num, 'confirmar', I.dueno), /ya cambió/, 'ni se confirma');
  await bien(V.responderVisita(I.id, v.num, 'nopuede', I.dueno, undefined, 'dia'), 'no se puede'); ok((await est(v)).st === 'declined' && await lleno(E2) === 0 && await lleno(E1) === 0 && (await avisos(v, 'vis_no')).length === 1, '«No se puede» con la propuesta sin contestar: la cierra y suelta su cupo');
  await malo(dice(v, true), /ya cambió/, 'ya no se acepta');
  v = await pide(c2, E1); await bien(prop(v, E2), 'otra hora'); await bien(dice(v, true), 'aceptar'); ok((await est(v)).g === E2 && await lleno(E1) === 0 && await lleno(E2) === 1, 'aceptar en una solicitud');
  await malo(V.responderVisita(I.id, v.num, 'nopuede', I.dueno, undefined, 'dia'), /ya cambió/, 'a una confirmada no se le dice «No se puede»');
  await bien(prop(v, E1), 'proponer'); await bien(V.cancelarVisita({ userId: v.u }, v.num), 'cancelar'); ok(await lleno(E1) === 0 && await lleno(E2) === 0, 'la persona cancela con una propuesta abierta: suelta los dos');
  v = await conf(c2, E1); await bien(prop(v, E2), 'proponer'); await bien(V.cancelarVisita({ negocio: I.id, actorId: I.dueno }, v.num, 'dia'), 'cancela el negocio'); ok(await lleno(E1) === 0 && await lleno(E2) === 0, 'y si cancela el negocio, también');
  v = await pide(c2, E1); await bien(prop(v, E2), 'otra hora'); await bien(dice(v, false), 'no'); ok((await est(v)).cxr === 'alt_no' && await lleno(E2) === 0, 'no aceptar en una solicitud la cancela');

  console.log('5 · Anuncio en pausa, ayuda abierta y día cerrado');
  const c3 = await casa(), F1 = await cupo(c3, 3, 600), F2 = await cupo(c3, 4, 600), F3 = await cupo(c3, 5, 600);
  const pausar = (si) => tx(async (c) => { await V.cerrarAnuncio(c, I.id, c3); await c.query(`update items set status = $2 where id = $1::bigint`, [c3, si ? 'hidden' : 'live']); return si ? V.pausarVisitas(c, I.id, c3) : V.seguirVisitas(c, I.id, c3); });
  v = await conf(c3, F1); await pausar(true); await malo(prop(v, F2), /en pausa/, 'en pausa no se propone'); ok(await V.horasVisNegocio(I.id, v.num) === null, 'ni se ofrecen horas'); await pausar(false);
  await bien(prop(v, F2), 'proponer'); await pausar(true); await cuadra('pausa'); await malo(dice(v, true), /en pausa/, 'en pausa no se acepta'); await pausar(false); await cuadra('sigue'); await bien(dice(v, true), 'aceptar al volver'); ok((await est(v)).g === F2, 'al volver, se acepta');
  await bien(prop(v, F3), 'proponer'); await db().query(`update businesses set closed_on = (now() at time zone ${TZ})::date + 5 where id = $1`, [I.id]); await malo(dice(v, true), /ya no abre a esa hora/, 'una hora que el negocio cerró no se acepta'); await db().query(`update businesses set closed_on = null where id = $1`, [I.id]);
  await db().query(`insert into help_requests (number, operation_id, business_id, user_id, city_id, reason, body, status) select 'H-' || (900000000 + floor(random() * 99999999))::bigint, o.id, o.business_id, o.user_id, o.city_id, 'otro', 'Prueba', 'open' from operations o where o.number = $1`, [v.num]);
  await malo(dice(v, true), /ayuda abierta/, 'con una ayuda abierta la hora no cambia'); await bien(ret(v), 'retirar'); await malo(prop(v, F3), /ayuda abierta/, 'ni se propone'); await db().query(`update help_requests set status = 'closed' where operation_id = (select id from operations where number = $1)`, [v.num]).catch(() => undefined);

  console.log('6 · El anuncio se va');
  const c4 = await casa(), G1 = await cupo(c4, 3, 600, 4), G2 = await cupo(c4, 4, 600, 4);
  const w = [await conf(c4, G1), await conf(c4, G2), await pide(c4, G1), await pide(c4, G2)]; await bien(prop(w[0], G2), 'p0'); await bien(prop(w[1], G1), 'p1'); await bien(prop(w[2], G2), 'p2');
  ok(await lleno(G1) === 2 && await lleno(G2) === 4, 'seis cupos tomados entre cuatro visitas');
  ok(await tx(async (c) => { await V.cerrarAnuncio(c, I.id, c4); return V.retirarAnuncio(c, I.id, c4, 'rented'); }) === 4, 'se rentó: las cuatro se cancelan'); await cuadra('retirar'); ok(await lleno(G1) === 0 && await lleno(G2) === 0, 'y no queda ningún cupo tomado');

  console.log('7 · Los dos toques a la vez');
  const carrera = async (nom, veces, prepara, toques, mira) => { const gana = {}; for (let i = 0; i < veces; i++) { const x = await prepara(), T = toques(x, i), r = i % 2 ? await Promise.all(T.map((f) => f())) : (await Promise.all([...T].reverse().map((f) => f()))).reverse(); await cuadra(nom); const k = await mira(x, r); gana[k] = (gana[k] ?? 0) + 1; } ok(true, `${nom} (${JSON.stringify(gana)})`); };
  const c5 = await casa(), K1 = await cupo(c5, 3, 600), K2 = await cupo(c5, 4, 600), libre = async () => ok(await lleno(K1) + await lleno(K2) === 0, 'libres');
  const abierta = async () => { const x = await conf(c5, K1); await bien(prop(x, K2), 'proponer'); return x; }, fin = async (x) => { await bien(V.cancelarVisita({ userId: x.u }, x.num), 'fin'); if (await lleno(K1) + await lleno(K2)) throw new Error('ASSERT cupos libres'); };
  const uno = (r, m) => { if (r.filter((y) => y.ok).length !== 1) throw new Error(`ASSERT ${m}: ${JSON.stringify(r)}`); };
  await carrera('aceptar y retirar: gana uno', 6, abierta, (x) => [() => dice(x, true), () => ret(x)], async (x, r) => { uno(r, 'aceptar y retirar'); if ((await est(x)).g !== (r[0].ok ? K2 : K1)) throw new Error('ASSERT hora'); await fin(x); return r[0].ok ? 'aceptó' : 'retiró'; });
  await carrera('aceptar dos veces: vale una', 4, abierta, (x) => [() => dice(x, true), () => dice(x, true)], async (x, r) => { uno(r, 'aceptar dos'); await fin(x); return 'una'; });
  await carrera('retirar dos veces: vale una', 4, abierta, (x) => [() => ret(x), () => ret(x)], async (x, r) => { uno(r, 'retirar dos'); await fin(x); return 'una'; });
  await carrera('cancelar y aceptar: siempre queda cancelada', 6, abierta, (x, i) => [() => new Promise((z) => setTimeout(z, i * 12)).then(() => V.cancelarVisita({ negocio: I.id, actorId: I.dueno }, x.num, 'dia')), () => dice(x, true)], async (x, r) => { if (!r[0].ok || (await est(x)).st !== 'cancelled' || await lleno(K1) + await lleno(K2)) throw new Error('ASSERT cancelar y aceptar ' + JSON.stringify(r)); return r[1].ok ? 'aceptó antes' : 'canceló antes'; });
  await carrera('proponer dos veces: una sola abierta', 4, () => conf(c5, K1), (x) => [() => prop(x, K2), () => prop(x, K2)], async (x, r) => { uno(r, 'proponer dos'); await fin(x); return 'una'; });
  await carrera('«No se puede» y aceptar en una solicitud: gana uno', 6, async () => { const x = await pide(c5, K1); await bien(prop(x, K2), 'otra'); return x; }, (x) => [() => V.responderVisita(I.id, x.num, 'nopuede', I.dueno, undefined, 'dia'), () => dice(x, true)], async (x, r) => { uno(r, 'no se puede y aceptar'); if (r[1].ok) await fin(x); else if (await lleno(K2)) throw new Error('ASSERT cupo'); return r[1].ok ? 'aceptó' : 'no se puede'; });
  await carrera('la misma hora, propuesta a uno y pedida por otro: una sola', 4, async () => ({ x: await conf(c5, K1), u: await persona('Leo'), ve: await loQueVe(c5) }), ({ x, u, ve }) => [() => prop(x, K2), () => V.pedirVisita(u, I.id, { ...ve, hora: K2, clave: randomUUID() }, 'pruebas')], async ({ x }, r) => {
    uno(r, 'la misma hora'); if (r[1].ok) await bien(V.responderVisita(I.id, r[1].numero, 'nopuede', I.dueno, undefined, 'dia'), 'suelta'); await fin(x); return r[0].ok ? 'propuesta' : 'pedida'; });
  await libre();
  // Dos visitas que se cruzan (cada una propone la hora de la otra), y el anuncio que se va al mismo tiempo.
  for (let i = 0; i < 4; i++) {
    const it = await casa(), g1 = await cupo(it, 3, 600, 2), g2 = await cupo(it, 4, 600, 2), a = await conf(it, g1), b = await conf(it, g2); await bien(prop(a, g2), 'a'); await bien(prop(b, g1), 'b');
    await Promise.all([dice(a, true), dice(b, true), ...(i % 2 ? [tx(async (c) => { await V.cerrarAnuncio(c, I.id, it); return V.retirarAnuncio(c, I.id, it, 'rented'); })] : [])]); await cuadra('cruce');
  }
  ok(true, 'dos que se cruzan, con el anuncio que se renta a la vez: ninguna se traba y los cupos cuadran');

  console.log('8 · Pruebas de manejo (horas de todo el lote) y citas sin cupo');
  const DL = await negocio('valle-motors'); mas.push(DL.id);
  await db().query(`insert into licenses (business_id, city_id, kind, title, status, source, number, expires_on, checked_at, verified_at) values ($1, 'hzl', 'pa_dealer', '{"es":"D","en":"D"}', 'valid', 'panel', 'VD-1', current_date + 300, now(), now())`, [DL.id]); // sin su licencia de dealer sus carros no salen (1303)
  const it = (await q1(`insert into items (business_id, name, price_cents, sell, status, module, svc_kind) values ($1, '{"es":"Honda VNS","en":"Honda VNS"}'::jsonb, 900000, true, 'live', 'svc', 'auto') returning id::text`, [DL.id])).id;
  await db().query(`insert into vehicle_listings (item_id, business_id, city_id, year, make, model, body, miles, title, price_cents, tax_bp, tax_cents, tags_cents, doc_fee_cents, otd_cents, status) values ($1::bigint, $2, 'hzl', 1980, 'Honda', 'Civic', 'pickup', 90000, 'limpio', 900000, 600, 54000, 10000, 10000, 974000, 'lot')`, [it, DL.id]);
  const P1 = await cupo(null, 3, 600, 1, DL.id, 'prueba'), P2 = await cupo(null, 4, 600, 1, DL.id, 'prueba');
  v = await conf(it, P1, DL.id, { licencia: true }); await bien(prop(v, P2), 'proponer'); ok(await lleno(P1) === 1 && await lleno(P2) === 1, 'prueba de manejo: los dos cupos'); await bien(dice(v, true), 'aceptar'); ok(await lleno(P1) === 0 && await lleno(P2) === 1, 'y al aceptar, el nuevo');
  await db().query(`insert into operation_events (operation_id, kind, actor) select id, 'vis_remind', 'system' from operations where number = $1`, [v.num]); await db().query(`update operations set scheduled_at = now() + interval '1 hour' where number = $1`, [v.num]); await V.barrerVisitas({ numero: v.num }); ok((await avisos(v, 'vis_recordatorio')).length === 0, 'el recordatorio de esta hora sale una sola vez');
  await db().query(`insert into operation_events (operation_id, kind, actor) select id, 'alt_accepted', 'user' from operations where number = $1`, [v.num]); await V.barrerVisitas({ numero: v.num }); await V.barrerVisitas({ numero: v.num }); ok((await avisos(v, 'vis_recordatorio')).length === 1, 'y con otra hora aceptada después, la nueva lleva el suyo');
  const sv = (await q1(`insert into items (business_id, name, price_cents, sell, status, module) values ($1, '{"es":"Cita VNS","en":"Visit VNS"}'::jsonb, 0, true, 'live', 'svc') returning id::text`, [DL.id])).id;
  const bk = await V.bookingVisita(DL.id, sv, null), hs = bk.horas.filter((h) => h.dia > bk.hoy).slice(3, 6); v = await conf(sv, hs[0].id, DL.id); await bien(V.proponerVisita(DL.id, v.num, hs[2].id, DL.dueno), 'proponer sin cupo');
  ok((await V.visVista(v.u, v.num)).alt?.min === hs[2].min, 'sin cupo: la propuesta se ve'); await malo(V.proponerVisita(DL.id, v.num, hs[1].id, DL.dueno), /Ya propusiste otra hora/, 'una sola a la vez'); await bien(dice(v, true), 'aceptar sin cupo'); e = await est(v); ok(e.min === hs[2].min && e.dia === hs[2].dia && (await V.visVista(v.u, v.num)).alt === null, 'y se acepta');

  // Lo de esta corrida no queda vivo.
  for (const b of [I, OTRO, DL]) await db().query(`update businesses set status = 'closed' where id = $1`, [b.id]).catch(() => undefined);
  console.log(`LISTO visita-negocio-salidas: ${n} comprobaciones`); process.exit(0);
})().catch((e) => { console.error('ROJO', e.message, e.stack?.split('\n').slice(1, 6).join('\n')); process.exit(1); });
