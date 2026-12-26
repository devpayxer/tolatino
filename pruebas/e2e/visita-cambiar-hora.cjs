// 24 dic · AUT-53 · «Cambiar la hora» de una visita, prueba de manejo, precalificación u oferta sin cancelar (lib/visitas-inm.ts › cambiarHoraVisita). Con los libs de verdad (cargarApp):
//   la hora nueva se toma y la de antes se suelta en un paso; si la nueva ya no está libre, la de antes se queda; un aviso al negocio; la misma operación. Después de CADA camino se recuentan los
//   cupos: lo que dice class_groups es, exacto, lo que ocupan las visitas. Y por la pantalla: teléfono y computadora, español e inglés (capturas en CAP_DIR).
//   Negocios, anuncios y personas propios de cada corrida. Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/visita-cambiar-hora.cjs   (base y app arriba)
const { randomUUID } = require('node:crypto'), fs = require('node:fs');
const ENT = require('../lib/entorno.cjs'), { chromium, devices } = require('playwright');
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs'), { sinDesborde } = require('../lib/desborde.cjs');
const OUT = (process.env.CAP_DIR || ENT.S + '/cap') + '/'; fs.mkdirSync(OUT, { recursive: true });
let n = 0;
const ok = (x, m) => { n++; if (!x) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const TZ = `'America/New_York'`;
(async () => {
  const app = (f) => cargarApp(`apps/web/lib/${f}.ts`), V = app('visitas-inm'), { vistoDe, cuandoVis } = app('visitas-inm-comun'), { db, tx } = app('db');
  const q = async (t, a = []) => (await db().query(t, a)).rows, q1 = async (t, a) => (await q(t, a))[0];
  const TEL = {}, persona = async (nom) => { const tel = telLibre(), id = (await q1(`insert into users (phone, first_name, phone_verified_at) values ($1, $2, now()) returning id::text`, ['+1' + tel, nom])).id; TEL[id] = tel; return id; };
  const negocio = async (cat, nombre) => {
    const id = negocioSinDueno(sql(`select id from businesses where category_id = '${cat}' and status = 'active' and is_demo order by id limit 1`), nombre).id, dueno = await persona('Duena');
    await db().query(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'owner', 'Duena', 'active')`, [id, dueno]);
    await db().query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]);
    for (let d = 0; d < 7; d++) await db().query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]'::jsonb) on conflict do nothing`, [id, d]);
    return { id, dueno };
  };
  const I = await negocio('NEG-INMUEBLE', 'Casas del Cambio'), DL = await negocio('NEG-DEALER', 'Autos del Cambio'), TODOS = [I.id, DL.id];
  await db().query(`insert into licenses (business_id, city_id, kind, title, status, source, number, expires_on, checked_at, verified_at) values ($1, 'hzl', 'pa_dealer', '{"es":"D","en":"D"}', 'valid', 'panel', 'VD-1', current_date + 300, now(), now())`, [DL.id]); // sin su licencia de dealer sus carros no salen (1303)
  const casa = async (nom = 'Casa VCH') => {
    const it = (await q1(`insert into items (business_id, name, price_cents, sell, status, module, svc_kind) values ($1, $2::jsonb, 90000, true, 'live', 'svc', 'renta') returning id::text`, [I.id, JSON.stringify({ es: nom, en: nom })])).id;
    await db().query(`insert into property_listings (item_id, business_id, city_id, kind, rent_cents, addr_line, zip, status) values ($1::bigint, $2, 'hzl', 'apto', 90000, '742 Calle Prueba', '18201', 'available')`, [it, I.id]);
    return it;
  };
  const cupo = async (it, dia, min, total = 1, b = I.id, purpose = 'visita') => (await q1(`insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, start_min, dur_min, seats_total, status, purpose)
      select $1, 'hzl', $2::bigint, '{"es":"Hora VCH","en":"Time VCH"}'::jsonb, d, d, $4, 30, $5, 'open', $6 from (select (now() at time zone ${TZ})::date + $3::int as d) z returning id::text`, [b, it, dia, min, total, purpose])).id;
  /* Los cupos, contados de nuevo desde las visitas de sus negocios. */
  const cuadra = async (m) => {
    const mal = await q(`select g.id::text, g.seats_booked as dice, count(o.id)::int as son from class_groups g
        left join operations o on o.business_id = g.business_id and o.kind = 'visit' and ((o.status = 'pending' and o.details->>'group_id' = g.id::text) or (o.status = 'change_proposed' and o.details->>'alt_group_id' = g.id::text)
          or (o.status in ('confirmed', 'done') and (o.details->>'group_id' = g.id::text or o.details->>'alt_group_id' = g.id::text)))
       where g.business_id = any($1::text[]) group by g.id having g.seats_booked <> count(o.id) or g.seats_booked > g.seats_total`, [TODOS]);
    if (mal.length) throw new Error(`ASSERT cupos (${m}): ${JSON.stringify(mal)}`);
  };
  const lleno = async (g) => (await q1(`select seats_booked as n from class_groups where id = $1::bigint`, [g])).n;
  const bien = async (p, m) => { const r = await p; if (!r?.ok) throw new Error(`ASSERT ${m}: ${JSON.stringify(r)}`); await cuadra(m); return r; };
  const est = async (v) => q1(`select o.id::text, o.number as num, o.status as st, o.details->>'dia' as dia, (o.details->>'min')::int as min, o.details->>'group_id' as g, o.scheduled_at::text as at, o.respond_by::text as rb, o.confirmed_at as ca, o.answered_at as an,
      o.answer_from >= now() - interval '1 minute' as desde, o.scheduled_at = ((o.details->>'dia')::date + make_interval(mins => (o.details->>'min')::int)) at time zone ${TZ} as cuadra, o.details->>'at_home' as casa from operations o where number = $1`, [v.num]);
  const visto = async (v) => { const e = await est(v); return { estado: e.st, dia: e.dia, min: e.min }; };
  const cambia = async (v, hora, u = v.u, vi = null) => V.cambiarHoraVisita(u, v.num, String(hora), vi ?? (await visto(v)));
  const avisos = async (v, tpl) => (await q(`select n.body, n.user_id::text as u from notifications n where n.ref_id = $1 and n.tpl = $2 order by n.id`, [v.num, tpl]));
  const eventos = async (v) => (await q1(`select count(*)::int as n from operation_events e join operations o on o.id = e.operation_id where o.number = $1 and e.kind = 'vis_cambio' and e.actor = 'user'`, [v.num])).n;
  /* Dice que no, en los dos idiomas, y no movió nada: ni la hora, ni los cupos, ni un aviso. */
  const malo = async (v, p, re, m) => {
    const a = JSON.stringify([await est(v), await eventos(v), (await avisos(v, 'biz_vis_cambio')).length]), r = await p();
    ok(r?.ok === false && re.test(r.msg.es) && r.msg.en && r.msg.en !== r.msg.es, `${m} («${r?.msg?.es}»)`); await cuadra(m);
    const z = JSON.stringify([await est(v), await eventos(v), (await avisos(v, 'biz_vis_cambio')).length]); if (a !== z) throw new Error(`ASSERT ${m}: cambió algo ${a} → ${z}`);
    return r;
  };
  const pide = async (it, hora, b = I, extra = {}) => { const u = await persona('Rosa'), bk = await V.bookingVisita(b.id, it, null), r = await V.pedirVisita(u, b.id, { item: it, hora: String(hora), que: bk.item.que, visto: vistoDe(bk.item.copia), licencia: bk.item.que === 'prueba' ? true : undefined, clave: randomUUID(), ...extra }, 'pruebas'); if (!r.ok) throw new Error('ASSERT pedir: ' + JSON.stringify(r)); return { u, num: r.numero, b }; };
  const confirma = (v) => V.responderVisita(v.b.id, v.num, 'confirmar', v.b.dueno), conf = async (...a) => { const v = await pide(...a); await bien(confirma(v), 'confirmar'); return v; };
  const ops = async (u) => (await q1(`select count(*)::int as n from operations where user_id = $1`, [u])).n;

  console.log('1 · Una solicitud pendiente');
  const c1 = await casa(), A = await cupo(c1, 3, 600), B = await cupo(c1, 4, 660), C = await cupo(c1, 5, 720), D = await cupo(c1, 6, 780), E = await cupo(c1, 7, 780);
  let v = await pide(c1, A), antes = await est(v), H = await V.horasVisCliente(v.u, v.num);
  ok(H.horas.map((h) => h.id).join() === [B, C, D, E].join() && H.quedan === 3, 'las horas que se ofrecen: todas menos la suya, y cuántos cambios le quedan');
  await db().query(`update operations set respond_by = now() + interval '40 minutes' where number = $1`, [v.num]);
  await bien(cambia(v, B), 'cambiar'); let e = await est(v);
  ok(e.id === antes.id && e.num === antes.num && await ops(v.u) === 1, 'sigue siendo la misma operación, con su número');
  ok(e.st === 'pending' && e.g === B && e.min === 660 && e.cuadra && e.at !== antes.at && await lleno(A) === 0 && await lleno(B) === 1, 'pendiente a la hora nueva: toma el cupo nuevo y suelta el de antes');
  ok((await q1(`select $1::timestamptz > now() + interval '2 hours' as si`, [e.rb])).si, 'el plazo para responder empieza otra vez');
  let av = await avisos(v, 'biz_vis_cambio'); ok(av.length === 1 && av[0].u === I.dueno && !/\{\w+\}/.test(JSON.stringify(av[0].body)), `un solo aviso, al negocio (${JSON.stringify(av[0].body)})`);
  const det = await V.visDetalle(I.id, v.num, I.dueno), hi = det.historial.find((x) => x.kind === 'vis_cambio');
  ok(hi && /Cambió la hora: .* antes /.test(hi.note.es) && /Changed the time: .* was /.test(hi.note.en), `el panel lo cuenta en su línea de tiempo («${hi.note.es}»)`);
  const xv = await V.visVista(v.u, v.num); ok(xv.cambio && xv.cambio.no === null, 'y la persona todavía puede cambiarla');
  const viejo = `${antes.dia}|${antes.min}`, rv = await V.responderVisita(I.id, v.num, 'confirmar', I.dueno, undefined, undefined, viejo); ok(!rv.ok && /cambió la hora mientras/.test(rv.msg.es) && (await est(v)).st === 'pending', 'el negocio con la pantalla vieja no confirma una hora que no vio');
  ok((await V.responderVisita(I.id, v.num, 'confirmar', I.dueno, undefined, undefined, `${e.dia}|${e.min}`)).ok && (await est(v)).st === 'confirmed', 'con la nueva a la vista, sí');

  console.log('2 · Una confirmada vuelve a esperar al negocio');
  e = await est(v); await bien(cambia(v, C), 'cambiar confirmada'); let z = await est(v);
  ok(z.st === 'pending' && z.g === C && z.id === e.id && !z.ca && !z.an && z.desde && await lleno(B) === 0 && await lleno(C) === 1, 'queda pendiente a la hora nueva, y suelta la confirmada');
  ok((await V.visVista(v.u, v.num)).direccion === null, 'sin confirmar no enseña la dirección'); ok(/confirmarla otra vez/.test((await V.visDetalle(I.id, v.num, I.dueno)).historial.filter((x) => x.kind === 'vis_cambio').pop().note.es), 'el panel dice que hay que confirmarla otra vez');
  await bien(confirma(v), 'confirmar otra vez'); ok((await est(v)).g === C && (await avisos(v, 'vis_ok')).length === 2, 'el negocio la confirma y la persona lo sabe');
  await db().query(`insert into operation_events (operation_id, kind, actor) select id, 'vis_remind', 'system' from operations where number = $1`, [v.num]); await bien(cambia(v, D), 'tercer cambio'); await bien(confirma(v), 'confirmar');
  await db().query(`update operations set scheduled_at = now() + interval '1 hour' where number = $1`, [v.num]); await V.barrerVisitas({ numero: v.num }); await V.barrerVisitas({ numero: v.num }); ok((await avisos(v, 'vis_recordatorio')).length === 1, 'la hora nueva lleva su propio recordatorio, una vez');
  await db().query(`update operations set scheduled_at = now() + interval '3 days' where number = $1`, [v.num]);
  await malo(v, () => cambia(v, E), /Ya cambiaste la hora 3 veces/, 'tres cambios por visita, y no más'); ok((await V.horasVisCliente(v.u, v.num)).no && (await V.visVista(v.u, v.num)).cambio.no, 'ni se ofrecen: la pantalla dice por qué');
  ok((await avisos(v, 'biz_vis_cambio')).length === 3, 'un aviso por cambio');

  console.log('3 · La hora nueva ya no está libre: la de antes se queda');
  const c2 = await casa(), F1 = await cupo(c2, 3, 600), F2 = await cupo(c2, 4, 600), F3 = await cupo(c2, 5, 600); v = await conf(c2, F1); const otra = await pide(c2, F2);
  const rt = await malo(v, () => cambia(v, F2), /ya no está libre\. La tuya sigue igual/, 'tomada por otra persona'); ok(rt.hora === true && await lleno(F1) === 1 && await lleno(F2) === 1, 'la suya sigue confirmada, y la pantalla ofrece otras');
  ok((await V.horasVisCliente(v.u, v.num)).horas.find((h) => h.id === F2).libres === 0, 'la tomada se ve, sin poder elegirla');
  await malo(v, () => cambia(v, F1), /la hora que ya tienes/, 'la misma hora no'); await malo(v, () => cambia(v, A), /ya no está libre/, 'la hora de otra propiedad no'); await malo(v, () => cambia(v, "1' or 1=1"), /Elige día y hora/, 'algo que no es una hora no');
  await db().query(`update class_groups set status = 'cancelled' where id = $1::bigint`, [F3]); await malo(v, () => cambia(v, F3), /ya no está libre/, 'una hora que el negocio quitó no'); await db().query(`update class_groups set status = 'open' where id = $1::bigint`, [F3]);

  console.log('4 · Quién y cuándo no');
  await malo(v, async () => cambia(v, F3, await persona('Ajena')), /no existe/, 'otra persona no la cambia'); ok(await V.horasVisCliente(otra.u, v.num) === null, 'ni ve sus horas');
  await malo(v, () => cambia(v, F3, v.u, { estado: 'pending', dia: '2020-01-01', min: 1 }), /ya cambió/, 'con una pantalla vieja no');
  const vv = await visto(v); await malo(v, () => cambia(v, F3, v.u, { ...vv, estado: 'pending' }), /ya cambió/, 'si la veía pendiente y ya está confirmada, primero se le enseña'); await malo(v, () => cambia(v, F3, v.u, {}), /ya cambió/, 'sin decir qué veía, tampoco');
  await bien(V.proponerVisita(I.id, v.num, F3, I.dueno), 'proponer'); await malo(v, () => cambia(v, F3), /te propuso otra hora/, 'con otra hora propuesta por el negocio, primero se contesta'); await bien(V.retirarVisita(I.id, v.num, I.dueno), 'retirar');
  await bien(V.responderVisita(I.id, otra.num, 'otra', I.dueno, F3), 'otra hora'); await malo(otra, () => cambia(otra, F1), /te propuso otra hora/, 'igual en una solicitud'); await bien(V.decidirOtraHora(otra.u, otra.num, false), 'no me sirve'); await malo(otra, () => cambia(otra, F2), /ya cambió/, 'una cancelada no');
  await db().query(`insert into help_requests (number, operation_id, business_id, user_id, city_id, reason, body, status) select 'H-' || (900000000 + floor(random() * 99999999))::bigint, o.id, o.business_id, o.user_id, o.city_id, 'otro', 'Prueba', 'open' from operations o where o.number = $1`, [v.num]);
  await malo(v, () => cambia(v, F3), /ayuda abierta/, 'con una ayuda abierta no'); await db().query(`update help_requests set status = 'resolved' where operation_id = (select id from operations where number = $1)`, [v.num]);
  const pausar = (si) => tx(async (c) => { await V.cerrarAnuncio(c, I.id, c2); await c.query(`update items set status = $2 where id = $1::bigint`, [c2, si ? 'hidden' : 'live']); return si ? V.pausarVisitas(c, I.id, c2) : V.seguirVisitas(c, I.id, c2); });
  await pausar(true); await malo(v, () => cambia(v, F3), /en pausa/, 'con el anuncio en pausa no'); ok((await V.visVista(v.u, v.num)).cambio === null, 'ni sale el botón'); await pausar(false);
  await db().query(`update businesses set closed_on = (now() at time zone ${TZ})::date + 5 where id = $1`, [I.id]); await malo(v, () => cambia(v, F3), /ya no abre a esa hora\. La tuya sigue igual/, 'un día que el negocio cerró no'); await db().query(`update businesses set closed_on = null where id = $1`, [I.id]);
  await db().query(`update businesses set modules_off = '{"citas":{"reason":"prueba"}}'::jsonb where id = $1`, [I.id]); await malo(v, () => cambia(v, F3), /no recibe solicitudes/, 'si el negocio no recibe solicitudes, no'); await db().query(`update businesses set modules_off = '{}'::jsonb where id = $1`, [I.id]);
  await db().query(`update property_listings set status = 'rented' where item_id = $1::bigint`, [c2]); await malo(v, () => cambia(v, F3), /ya no está disponible/, 'un anuncio que ya no está no'); await db().query(`update property_listings set status = 'available' where item_id = $1::bigint`, [c2]);
  // El anuncio quedó ligado a un servicio que pide una licencia que este negocio no tiene (el equipo la puso después de pedida la visita).
  const TPL = (await q1(`select id::text from service_templates where control = 'permiso' order by service_templates.id limit 1`)).id;
  await db().query(`update items set template_id = $2::bigint where id = $1::bigint`, [c2, TPL]); const sinPer = await V.horasVisCliente(v.u, v.num); ok(/ya no está disponible/.test(sinPer?.no?.es ?? ''), 'un anuncio que se quedó sin su permiso no ofrece horas nuevas'); await malo(v, () => cambia(v, F3), /ya no está disponible/, 'ni pidiéndola directo: la que ya tiene sigue');
  await db().query(`update items set template_id = null where id = $1::bigint`, [c2]);
  const at = (await est(v)).at; for (const [t, m] of [[`+ interval '10 minutes'`, 'a menos de 15 minutos no'], [`- interval '1 hour'`, 'la que ya pasó no']]) { await db().query(`update operations set scheduled_at = now() ${t} where number = $1`, [v.num]); await malo(v, () => cambia(v, F3), /Falta muy poco/, m); }
  ok((await V.visVista(v.u, v.num)).cambio === null, 'pasada la hora no sale el botón'); await db().query(`update operations set scheduled_at = $2::timestamptz where number = $1`, [v.num, at]);
  const ven = await pide(c2, F2); await db().query(`update operations set respond_by = now() - interval '1 minute' where number = $1`, [ven.num]); const rx = await cambia(ven, F3); ok(!rx.ok && (await est(ven)).st === 'expired' && await lleno(F2) === 0, 'una solicitud que venció no revive'); await cuadra('vencida');

  console.log('5 · Los dos toques a la vez');
  const carrera = async (nom, veces, prepara, toques, mira) => { const gana = {}; for (let i = 0; i < veces; i++) { const x = await prepara(), T = toques(x), r = i % 2 ? await Promise.all(T.map((f) => f())) : (await Promise.all([...T].reverse().map((f) => f()))).reverse(); await cuadra(nom); const k = await mira(x, r); gana[k] = (gana[k] ?? 0) + 1; } ok(true, `${nom} (${JSON.stringify(gana)})`); };
  const c5 = await casa(), K1 = await cupo(c5, 3, 600), K2 = await cupo(c5, 4, 600), K3 = await cupo(c5, 5, 600), exige = (x, m) => { if (!x) throw new Error('ASSERT ' + m); };
  const fin = async (...L) => { for (const x of L) await V.cancelarVisita({ userId: x.u }, x.num); await cuadra('fin'); exige(await lleno(K1) + await lleno(K2) + await lleno(K3) === 0, 'cupos libres'); };
  const con = async () => { const x = await conf(c5, K1); x.vi = await visto(x); return x; };
  await carrera('la misma hora dos veces: un solo cambio, un aviso', 6, con, (x) => [() => cambia(x, K2, x.u, x.vi), () => cambia(x, K2, x.u, x.vi)], async (x, r) => { exige(r.every((y) => y.ok) && await eventos(x) === 1 && (await avisos(x, 'biz_vis_cambio')).length === 1 && (await est(x)).g === K2 && await lleno(K2) === 1 && await lleno(K1) === 0, 'dos toques ' + JSON.stringify(r)); await fin(x); return 'uno'; });
  await carrera('dos horas distintas a la vez: vale una', 6, con, (x) => [() => cambia(x, K2, x.u, x.vi), () => cambia(x, K3, x.u, x.vi)], async (x, r) => { exige(r.filter((y) => y.ok).length === 1 && await eventos(x) === 1 && (await avisos(x, 'biz_vis_cambio')).length === 1 && (await est(x)).g === (r[0].ok ? K2 : K3), 'dos horas ' + JSON.stringify(r)); await fin(x); return r[0].ok ? 'primera' : 'segunda'; });
  await carrera('dos personas por el último cupo: una lo toma y la otra se queda con el suyo', 6, async () => { const x = await con(), y = await conf(c5, K2); y.vi = await visto(y); return [x, y]; }, ([x, y]) => [() => cambia(x, K3, x.u, x.vi), () => cambia(y, K3, y.u, y.vi)], async ([x, y], r) => {
    const g = r[0].ok ? x : y, p = r[0].ok ? y : x; exige(r.filter((k) => k.ok).length === 1 && (await est(g)).g === K3 && (await est(p)).g === (p === x ? K1 : K2) && (await est(p)).st === 'confirmed' && await lleno(K3) === 1 && (await avisos(p, 'biz_vis_cambio')).length === 0, 'último cupo ' + JSON.stringify(r)); await fin(x, y); return r[0].ok ? 'una' : 'otra'; });
  await carrera('cambiarse a la hora que otra persona está pidiendo: una sola', 6, async () => ({ x: await con(), u: await persona('Leo'), vi: vistoDe((await V.bookingVisita(I.id, c5, null)).item.copia) }), ({ x, u, vi }) => [() => cambia(x, K2, x.u, x.vi), () => V.pedirVisita(u, I.id, { item: c5, hora: K2, visto: vi, clave: randomUUID() }, 'pruebas')], async ({ x, u }, r) => {
    exige(r.filter((k) => k.ok).length === 1 && await lleno(K2) === 1 && (await est(x)).g === (r[0].ok ? K2 : K1), 'cambiar y pedir ' + JSON.stringify(r)); await fin(x, ...(r[1].ok ? [{ u, num: r[1].numero }] : [])); return r[0].ok ? 'cambió' : 'pidió'; });
  await carrera('cancela el negocio y cambia la persona: nunca queda a medias', 6, con, (x) => [() => V.cancelarVisita({ negocio: I.id, actorId: I.dueno }, x.num, 'dia'), () => cambia(x, K2, x.u, x.vi)], async (x, r) => { const s = await est(x); exige(r[0].ok ? s.st === 'cancelled' && !r[1].ok : s.st === 'pending' && s.g === K2 && r[1].ok, 'cancelar y cambiar ' + JSON.stringify([r, s])); await fin(x); return r[0].ok ? 'canceló' : 'cambió'; });
  await carrera('el negocio confirma y la persona cambia: nunca se confirma una hora que no vio', 6, async () => { const x = await pide(c5, K1); x.vi = await visto(x); return x; }, (x) => [() => V.responderVisita(I.id, x.num, 'confirmar', I.dueno, undefined, undefined, `${x.vi.dia}|${x.vi.min}`), () => cambia(x, K2, x.u, x.vi)], async (x, r) => {
    const s = await est(x); exige(r.filter((k) => k.ok).length === 1 && (r[0].ok ? s.st === 'confirmed' && s.g === K1 : s.st === 'pending' && s.g === K2), 'confirmar y cambiar ' + JSON.stringify([r, s])); await fin(x); return r[0].ok ? 'confirmó' : 'cambió'; });
  await carrera('el negocio propone otra hora y la persona cambia: vale una', 6, con, (x) => [() => V.proponerVisita(I.id, x.num, K3, I.dueno), () => cambia(x, K2, x.u, x.vi)], async (x, r) => { exige(r.some((k) => k.ok), 'alguna'); const s = await est(x); if (r[1].ok) exige(s.g === K2 && s.st !== 'confirmed', 'cambió'); await fin(x); return `${r[0].ok ? 'propuso' : '-'}/${r[1].ok ? 'cambió' : '-'}`; });
  for (let i = 0; i < 4; i++) { // dos que se intercambian la hora, con sitio para los dos, y el anuncio que se renta a la vez
    const it = await casa(), g1 = await cupo(it, 3, 600, 2), g2 = await cupo(it, 4, 600, 2), a = await conf(it, g1), b = await conf(it, g2);
    await Promise.all([cambia(a, g2), cambia(b, g1), ...(i % 2 ? [tx(async (c) => { await V.cerrarAnuncio(c, I.id, it); return V.retirarAnuncio(c, I.id, it, 'rented'); })] : [])]); await cuadra('cruce');
  }
  ok(true, 'dos que se cruzan, con el anuncio que se renta a la vez: ninguna se traba y los cupos cuadran');

  console.log('6 · Prueba de manejo, y la llamada sin cupo');
  const it = (await q1(`insert into items (business_id, name, price_cents, sell, status, module, svc_kind) values ($1, '{"es":"Honda Civic 2015","en":"2015 Honda Civic"}'::jsonb, 900000, true, 'live', 'svc', 'auto') returning id::text`, [DL.id])).id;
  await db().query(`insert into vehicle_listings (item_id, business_id, city_id, year, make, model, body, miles, title, price_cents, tax_bp, tax_cents, tags_cents, doc_fee_cents, otd_cents, status) values ($1::bigint, $2, 'hzl', 1980, 'Honda', 'Civic', 'pickup', 90000, 'limpio', 900000, 600, 54000, 10000, 10000, 974000, 'lot')`, [it, DL.id]);
  const P1 = await cupo(null, 3, 600, 1, DL.id, 'prueba'), P2 = await cupo(null, 4, 600, 1, DL.id, 'prueba'), P3 = await cupo(null, 4, 660, 2, DL.id, 'prueba'); await cupo(null, 5, 720, 1, DL.id, 'prueba');
  v = await conf(it, P1, DL); await bien(cambia(v, P2), 'prueba de manejo'); ok((await est(v)).g === P2 && await lleno(P1) === 0 && await lleno(P2) === 1, 'prueba de manejo: pasa de una hora del lote a otra');
  await db().query(`update vehicle_listings set street_legal = false where item_id = $1::bigint`, [it]); await malo(v, () => cambia(v, P1), /no puede ir por la calle/, 'un carro que ya no se maneja no cambia de hora'); await db().query(`update vehicle_listings set street_legal = true where item_id = $1::bigint`, [it]);
  // Ver en el lote un carro que no circula también toma un cupo: el negocio puede abrirlo fuera de su horario (aquí, 9 p. m.; cierra a las 8).
  await db().query(`update vehicle_listings set street_legal = false where item_id = $1::bigint`, [it]); const N1 = await cupo(null, 5, 1260, 1, DL.id, 'prueba'), N2 = await cupo(null, 6, 1260, 1, DL.id, 'prueba'), lt = await conf(it, N1, DL);
  ok((await q1(`select details->>'what' as w from operations where number = $1`, [lt.num])).w === 'lote', 'ver en el lote, con un cupo fuera del horario: se confirma'); await bien(cambia(lt, N2), 'lote'); await bien(V.responderVisita(DL.id, lt.num, 'confirmar', DL.dueno), 'confirmar lote'); ok((await est(lt)).g === N2 && await lleno(N1) === 0, 'y cambia a otro igual');
  const sv = (await q1(`insert into items (business_id, name, price_cents, sell, status, module) values ($1, '{"es":"Cita VCH","en":"Visit VCH"}'::jsonb, 0, true, 'live', 'svc') returning id::text`, [DL.id])).id;
  const bk = await V.bookingVisita(DL.id, sv, null), hs = bk.horas.filter((h) => h.dia > bk.hoy).slice(3, 6), s1 = await conf(sv, hs[0].id, DL); await bien(cambia(s1, hs[2].id), 'sin cupo'); e = await est(s1); ok(e.dia === hs[2].dia && e.min === hs[2].min && e.st === 'pending' && e.cuadra && e.g === null, `sin cupo (${bk.item.que}): cambia igual`);
  await malo(s1, () => cambia(s1, `${hs[2].dia}|1290`), /ya no está libre/, 'fuera de su horario no');

  console.log('7 · Por la pantalla');
  const B0 = ENT.B, b = await chromium.launch(), err = [];
  const api = (p, u, x) => p.evaluate(async ([u, x]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x) })).json(), [u, x]);
  const abre = async (uid, o) => { const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', (x) => err.push(x.message)); await p.goto(B0 + '/entrar'); await db().query('delete from otp_codes where phone = $1', ['+1' + TEL[uid]]).catch(() => undefined); const a = await api(p, '/api/cuenta/codigo', { telefono: TEL[uid] }); await api(p, '/api/cuenta/verificar', { telefono: TEL[uid], codigo: a.codigoPrueba }); return p; };
  const enIngles = (p) => p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B0 }]);
  const movil = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, escritorio = { viewport: { width: 1440, height: 900 } };
  const foto = async (p, nom) => { await p.waitForTimeout(300); if (!(await sinDesborde(p, nom))) throw new Error('ASSERT desborde ' + nom); await p.screenshot({ path: `${OUT}vch-${nom}.png`, fullPage: true }); };
  const pasa = async (v0, o, en, nom, hora) => {
    const p = await abre(v0.u, o), cel = o.viewport.width < 1000, L = (es, i) => (en ? i : es), caja = p.locator(`[data-screen-label="Visita · cambiar la hora · ${cel ? 'móvil' : 'desktop'}"]`); if (en) await enIngles(p);
    await p.goto(`${B0}/vis/${v0.num}`); await foto(p, `${nom}-1-tu-visita`); await p.getByRole('button', { name: L('Cambiar la hora', 'Change the time'), exact: true }).click(); await p.waitForURL(/\/vis\/D-\d+\/cambiar$/);
    const aviso = await caja.locator('[data-pieza="cambio-antes"]').innerText(); ok(L(/tiene que confirmar la nueva; si no contesta a tiempo, la solicitud vence/, /has to confirm the new one; with no reply in time, the request expires/).test(aviso) && L(/te quedas con la de ahora/, /you keep the one you have/).test(aviso), `${nom}: antes de tocar dice que hay que confirmarla otra vez`);
    ok(await caja.getByRole('button', { name: L('Pedir esta hora', 'Request this time') }).isDisabled(), `${nom}: sin elegir hora no se envía`);
    await caja.getByRole('button', { name: cuandoVis(hora.dia, hora.min, !en).split(' · ')[0], exact: true }).click(); await caja.getByRole('radiogroup').nth(1).getByRole('radio').filter({ hasText: cuandoVis(hora.dia, hora.min, !en).split(' · ')[1] }).click(); await foto(p, `${nom}-2-cambiar`);
    return { p, caja, L, enviar: () => caja.getByRole('button', { name: L('Pedir esta hora', 'Request this time') }).click() };
  };
  const horaDe = async (g) => q1(`select starts_on::text as dia, start_min as min from class_groups where id = $1::bigint`, [g]);
  const m1 = await conf(it, P1, DL), s = await pasa(m1, movil, false, 'es-telefono', await horaDe(P3)); await s.enviar(); await s.p.waitForURL(/\?cambio=1$/); await s.p.getByText('PENDIENTE').first().waitFor();
  ok(/cambiaste la hora\. Espera a que Autos del Cambio/.test(await s.p.locator('body').innerText()) && (await est(m1)).g === P3 && await lleno(P1) === 0, 'teléfono, español: quedó a la hora nueva y dice que falta la confirmación'); await foto(s.p, 'es-telefono-3-listo');
  const c6 = await casa('Apartamento en Alter St'), G1 = await cupo(c6, 3, 600), G2 = await cupo(c6, 4, 600), G3 = await cupo(c6, 5, 660), m2 = await conf(c6, G1), w = await pasa(m2, escritorio, true, 'en-computadora', await horaDe(G2));
  const rival = await pide(c6, G2); await w.enviar(); await w.caja.getByText(/That time is no longer open\. Yours stays the same/).waitFor(); ok((await est(m2)).st === 'confirmed' && (await est(m2)).g === G1 && await lleno(G2) === 1, 'computadora, inglés: la tomó otra persona; se dice y la suya sigue confirmada'); await foto(w.p, 'en-computadora-3-tomada');
  const h3 = await horaDe(G3); await w.caja.getByRole('button', { name: cuandoVis(h3.dia, h3.min, false).split(' · ')[0], exact: true }).click(); await w.caja.getByRole('radiogroup').nth(1).getByRole('radio').first().click(); await w.enviar(); await w.p.waitForURL(/\?cambio=1$/); await w.p.getByText('PENDING').first().waitFor(); ok((await est(m2)).g === G3 && (await est(m2)).st === 'pending' && await lleno(G1) === 0, 'y con otra, sí'); void rival;
  const topada = await pide(c6, G1); await db().query(`insert into operation_events (operation_id, kind, actor) select o.id, 'vis_cambio', 'user' from operations o, generate_series(1, 3) where o.number = $1`, [topada.num]);
  const t = await abre(topada.u, movil); await t.goto(`${B0}/vis/${topada.num}`); ok(/Ya cambiaste la hora 3 veces/.test(await t.locator('[data-pieza="no-cambia"]').innerText()) && !(await t.getByRole('button', { name: 'Cambiar la hora', exact: true }).count()), 'con el tope, la pantalla dice por qué en vez del botón'); await foto(t, 'es-telefono-4-tope');
  await t.goto(`${B0}/vis/${topada.num}/cambiar`); ok(/Ya cambiaste la hora 3 veces/.test(await t.locator('[data-pieza="no-cambia"]:visible').innerText()), 'y por la dirección directa, igual'); await t.goto(`${B0}/vis/${m2.num}/cambiar`); ok(!/Apartamento en Alter/.test(await t.locator('body').innerText()), 'la de otra persona no se abre');
  const du = await abre(DL.dueno, escritorio); await du.goto(`${B0}/panel/${DL.id}/hoy?det=vis:${m1.num}`); await du.getByText(/Cambió la hora: /).first().waitFor(); await du.waitForTimeout(500); await du.screenshot({ path: `${OUT}vch-es-panel.png` }); ok(true, 'el panel del dealer lo enseña arriba y en la línea de tiempo');
  ok(!err.length, `sin errores en las pantallas (${err.slice(0, 2).join(' | ')})`); await b.close();

  // Lo de esta corrida no queda vivo.
  await cuadra('al final'); for (const x of TODOS) await db().query(`update businesses set status = 'closed' where id = $1`, [x]).catch(() => undefined);
  console.log(`LISTO visita-cambiar-hora: ${n} comprobaciones`); process.exit(0);
})().catch((e) => { console.error('ROJO', e.message, e.stack?.split('\n').slice(1, 6).join('\n')); process.exit(1); });
