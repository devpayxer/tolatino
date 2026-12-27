// Equipo E-3 (docs/diseno/plan/carril-equipo.md) · Los avisos del negocio le llegan a quien puede atenderlos: citas, pedidos, solicitudes, viajes, inscripciones, noche y mensajes.
//   La dueña siempre; quien tiene la parte; lo que ya lleva alguien, a ella y a la dueña; cada quien apaga lo suyo; fuera de turno queda en la campana sin sonar;
//   quien ya no está, o perdió la parte, no lo ve, no le cuenta, no lo abre y no le sale (ni push ni SMS).
// Funciones reales (lib/avisos, lib/citas, lib/mensajes, acciones del panel), datos propios, vale dos veces seguidas. Uso: node pruebas/e2e/equipo-avisos.cjs
const crypto = require('crypto');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const P = panelAcciones(), { q1, db } = P;
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
(async () => {
  try {
    const u = {}; for (const k of ['duena', 'ana', 'beto', 'caja', 'chat', 'nada', 'todo', 'silla', 'cliente']) u[k] = await P.persona(k);
    const N = (await P.negocio('NEG-BELL', u.duena, 'Salón Avisos')).id;
    const m = { duena: (await q1(`select id::text from business_members where business_id = $1 and kind = 'owner'`, [N])).id };
    for (const [k, L] of [['ana', ['ord']], ['beto', ['ord']], ['caja', ['pay']], ['chat', ['msg']], ['nada', []], ['todo', ['ord', 'msg', 'cat', 'page', 'evt', 'team']], ['silla', ['ord']]]) m[k] = await P.equipoCon(N, u[k], L, k);
    await q1(`update business_members set kind = 'renter' where id = $1::uuid returning id`, [m.silla]);
    const AV = P.accion('lib/avisos'), quien = Object.fromEntries(Object.entries(u).map(([k, v]) => [v, k]));
    let n = 0;
    const leLlego = async (tpl, ref) => (await db.query(`select user_id::text as u from notifications where tpl = $1 and ref_id = $2`, [tpl, ref])).rows.map((r) => quien[r.u] ?? '?').sort().join();
    const manda = async (tpl, kind = 'x', o = {}) => { const ref = o.ref ?? `${N}-${++n}`; await AV.avisarNegocio(N, tpl, { cliente: 'Rosa' }, { href: `/panel/${N}/hoy`, ref: [kind, ref], ...(o.asignada ? { asignada: o.asignada } : {}) }); return leLlego(tpl, ref); };

    // 1 · Lo que hay que atender, a todo el que puede
    for (const [tpl, que] of [['biz_req', 'pedido o mesa'], ['biz_cita', 'cita'], ['biz_pq', 'solicitud'], ['biz_viaje', 'viaje'], ['biz_insc', 'inscripción'], ['biz_noche_mesa', 'mesa de noche'], ['biz_help', 'pide ayuda']]) {
      const r = await manda(tpl); ok(r === 'ana,beto,duena,todo', `${que}: la dueña y quien lleva Hoy`, r);
    }
    { const v = (await q1(`select coalesce(string_agg(key, ',' order by key), '') as k from notif_templates where app = 'negocio' and biz_pref is not null and biz_parte is null`)).k; ok(v === 'evt_venta_congelada', 'todo aviso con su grupo dice qué parte del panel lo abre (1326), menos la venta que congela To’Latino: es una sanción, solo del dueño (1242)', v); }
    // 25 dic (1381) · Y ninguno nace solo para el dueño sin que alguien lo haya decidido: lo que no dice su parte está en esta lista (cobros, plan, licencias, decisiones de To'Latino, y los que llevan montos).
    { const DUENO = /^(biz_(alc_(licencia_\w+|pausa|ramp_vence|reanuda)|licencia_\w+|dmca_\w+|cupon_(free|no|ok|pausa)|patevt_\w+|patrocinio_\w+|plan_\w+|pro_sin_tarjeta|seg_\w+|silla_cobro|stripe_on|vivienda_aviso|mayores_(no|ok)|rep_oculto|dato_(no|ok)|help_(pausa|reanuda|sancion)|dispute|dispute_end|(cita|sal)_disputa(_fin)?|ayuda_decidida|ayuda_devuelto|sin_fotos|may_(conf|desconf)|cx_tarde|dev_sola|dlv_falta|may_cx|no_recogido|sin_recoger|pst_vend|(del|sal)_compa)|compa_auto_(apagado|levantado)|evt_(ajuste_admin|bloqueado|cambios|desbloqueado|oculto|oculto_seguridad|pago|pago_retenido|pagos_sueltos|rechazado|venta_congelada|verificado|visible|visible_cancelado)|fog_pago|hoy_retirada|pay_(hold|resume)|pro_(charged|d25|failed|free|sube))$/;
      const v = (await db.query(`select key from notif_templates where app = 'negocio' and biz_parte is null order by 1`)).rows.map((x) => x.key).filter((k) => !DUENO.test(k)); ok(v.length === 0, 'todo aviso del negocio dice su parte, o está en la lista de los que son solo del dueño', v); }
    let r = await manda('biz_rsv_cx'); ok(r === 'ana,beto,duena,todo', 'mesa que canceló el cliente: el dueño y quien lleva Hoy, no todo el equipo', r);
    r = await manda('biz_msg'); ok(r === 'chat,duena,todo', 'mensaje: la dueña y quien lleva Mensajes', r);
    for (const tpl of ['biz_dispute', 'biz_ayuda_devuelto', 'pay_hold', 'biz_licencia_no', 'evt_bloqueado', 'biz_msg_equipo', 'evt_venta_congelada']) { r = await manda(tpl); ok(r === 'duena', `${tpl}: solo la dueña`, r); }

    // 1b · En un negocio delicado el aviso cambia de texto, no de gente: quien lleva Mensajes lo ve
    const D = (await P.negocio('NEG-BELL', u.duena, 'Delicado Avisos')).id, md = await P.equipoCon(D, u.chat, ['msg'], 'chat'), mo = await P.equipoCon(D, u.beto, ['ord'], 'beto');
    for (const t of ['biz_sal_compa', 'biz_del_compa', 'biz_sal_msg', 'biz_del_msg']) { const v = await q1(`select aviso_vive($1::uuid, $3) as si, aviso_vive($2::uuid, $3) as no`, [md, mo, t]); ok(v.si && !v.no, `${t}: vive para quien lleva Mensajes, y para nadie más`, v); }

    // 2 · Una cita de verdad, con su persona
    const cita = async (st, mid) => { const num = `C-${crypto.randomInt(1e8, 1e9)}`; await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, pay_mode, details, scheduled_at, client_key) values ($1, 'appointment', 'hzl', $2, $3, $4::uuid, $5, 'app', '{"svc":{"es":"Corte","en":"Cut"}}'::jsonb, now() + interval '3 days', gen_random_uuid()) returning id`, [num, N, u.cliente, mid, st]); return num; };
    const CI = P.accion('lib/citas');
    let c = await cita('confirmed', m.ana); await CI.avisarCitaNueva(c, 'Rosa'); r = await leLlego('biz_cita_ok', c); ok(r === 'ana,duena', 'cita confirmada con Ana: Ana y la dueña', r);
    c = await cita('pending', m.ana); await CI.avisarCitaNueva(c, 'Rosa'); r = await leLlego('biz_cita', c); ok(r === 'ana,beto,duena,todo', 'cita por contestar: todo el que lleva Hoy', r);
    c = await cita('confirmed', null); await CI.avisarCitaNueva(c, 'Rosa'); r = await leLlego('biz_cita_ok', c); ok(r === 'ana,beto,duena,todo', 'cita sin persona: todo el que lleva Hoy', r);
    c = await cita('confirmed', m.nada); await CI.avisarCitaNueva(c, 'Rosa'); r = await leLlego('biz_cita_ok', c); ok(r === 'ana,beto,duena,todo', 'si quien la lleva no abre Hoy, no le llega, y la atienden los demás', r);
    c = await cita('confirmed', m.silla); await CI.avisarCitaNueva(c, 'Rosa'); r = await leLlego('biz_cita_ok', c); ok(r === 'ana,beto,duena,todo', 'quien renta su espacio no abre Hoy: la ven los demás', r);
    for (let i = 0; i < 6; i++) await P.accion('lib/citas-quien').avisarMisCitas(); r = await leLlego('mi_cita_nueva', c); ok(r === 'silla', 'y a quien renta le llega la suya por «Mis citas»', r);
    // S-118 · El dueño con la cuenta suspendida: lo suyo se guarda sin sonar y lo ve al volver.
    { const pon = (st) => db.query(`update users set status = $2, status_until = null where id = $1`, [u.duena, st]), vive = async () => (await q1(`select aviso_vive($1::uuid, 'biz_dispute') as v`, [m.duena])).v;
      await pon('suspended'); r = await manda('biz_dispute'); const antes = await vive(); await pon('active'); ok(r === 'duena' && !antes && await vive(), 'con la cuenta del dueño suspendida el aviso no se pierde: lo ve al volver', r); }
    const sms = async (tpl, ref) => Object.fromEntries((await db.query(`select user_id::text as u, sms_to is not null as s from notifications where tpl = $1 and ref_id = $2`, [tpl, ref])).rows.map((x) => [quien[x.u], x.s]));
    c = await cita('pending', m.ana); await CI.avisarCitaNueva(c, 'Rosa'); r = await sms('biz_cita', c); ok(r.duena && r.ana && !r.beto && !r.todo, 'el SMS de respaldo, solo para la dueña y la persona asignada', r);

    // 3 · Mensajes de verdad: sin asignar, a todos; asignado, a esa persona y la dueña
    const ME = P.accion('lib/mensajes'); await db.query(`update businesses set status = 'active' where id = $1`, [N]);
    r = await ME.enviarCliente(u.cliente, N, 'Hola, ¿abren hoy?'); const hilo = r.id; ok(r.ok, 'el cliente escribe', r);
    r = await leLlego('biz_msg', String(hilo)); ok(r === 'chat,duena,todo', 'el mensaje les llega a quienes llevan Mensajes', r);
    r = await manda('compa_te_paso', 'chat', { asignada: u.chat }); ok(r === 'chat,duena', 'lo de una conversación que lleva alguien: esa persona y la dueña', r);

    // 4 · Cada quien apaga lo suyo
    await P.sesion(u.ana); r = await P.acciones.avisoNegocio(N, 'citas', false); ok(r.ok, 'Ana apaga las citas', r);
    r = await manda('biz_cita'); ok(r === 'beto,duena,todo', 'y solo Ana deja de recibirlas', r);
    r = await P.acciones.avisoNegocio(N, 'mensajes', false); ok(!r.ok, 'no toca un grupo de una parte que no lleva', r);
    r = await P.acciones.avisoNegocio(N, 'toString', false); ok(!r.ok, 'un grupo que no existe se rechaza', r);
    await P.sesion(u.duena); r = await P.acciones.avisoNegocio(N, 'citas', false); ok(r.ok, 'la dueña apaga las suyas', r);
    r = await manda('biz_cita'); ok(r === 'beto,todo', 'y a los demás les siguen llegando', r);
    r = await P.acciones.avisoNegocio(N, 'turno', true); ok(!r.ok, 'la dueña no tiene turno', r);
    await P.sesion(u.ana); await P.acciones.avisoNegocio(N, 'citas', true); await P.sesion(u.duena); await P.acciones.avisoNegocio(N, 'citas', true);
    await P.sesion(u.cliente); r = await P.acciones.avisoNegocio(N, 'citas', false); ok(!r.ok, 'quien no es del equipo no cambia nada', r);

    // 5 · Fuera de su turno: en la campana, sin sonar
    const estado = async (ref) => Object.fromEntries((await db.query(`select user_id::text as u, push_status as p, sms_status as s from notifications where ref_id = $1`, [ref])).rows.map((x) => [quien[x.u], x]));
    await q1(`update business_members set same_as_business_hours = false, weekly_schedule = '[null,null,null,null,null,null,null]'::jsonb where id = $1::uuid returning id`, [m.beto]);
    await manda('biz_req', 'x', { ref: `${N}-turno` }); r = await estado(`${N}-turno`); ok(r.beto?.p === 'turno' && r.ana?.p !== 'turno' && r.duena?.p !== 'turno', 'a Beto, en su día libre, le queda en la campana sin sonar', r);
    await P.sesion(u.beto); r = await P.acciones.avisoNegocio(N, 'turno', true); ok(r.ok, 'Beto pide que suene también fuera de su turno', r);
    await manda('biz_req', 'x', { ref: `${N}-turno2` }); r = await estado(`${N}-turno2`); ok(r.beto && r.beto.p !== 'turno', 'y desde ahí suena', r);
    r = await q1(`with h as (select (now() at time zone 'America/New_York') as t) select equipo_en_turno($1::uuid) as libre`, [m.beto]); ok(r.libre === false, 'sin día de trabajo, no está en turno', r);
    await q1(`update business_members set weekly_schedule = '[[0,24],[0,24],[0,24],[0,24],[0,24],[0,24],[0,24]]'::jsonb where id = $1::uuid returning id`, [m.beto]);
    r = await q1(`select equipo_en_turno($1::uuid) as si`, [m.beto]); ok(r.si === true, 'con su horario puesto, sí', r);

    // 6 · Quien ya no está, o perdió la parte
    const deAna = async () => ({ lista: (await AV.misAvisos(u.ana, null)).filas.filter((x) => x.tpl.startsWith('biz_')).length, cuenta: await AV.noLeidos(u.ana) });
    r = await deAna(); ok(r.lista > 0 && r.cuenta > 0, 'Ana ve sus avisos del negocio', r);
    const uno = await q1(`select id::text from notifications where user_id = $1 and tpl = 'biz_req' order by notifications.id desc limit 1`, [u.ana]);
    ok(!!(await AV.abrirAviso(u.ana, uno.id)), 'y abre uno');
    const cola = await q1(`insert into notifications (user_id, city_id, tpl, title, body, href, sms_status, sms_to, push_status, member_id) values ($1, 'hzl', 'biz_req', 'x', 'x', $2, 'respaldo', '+15705550100', 'pendiente', $3::uuid) returning id::text`, [u.ana, `/panel/${N}/hoy`, m.ana]);
    const otra = await q1(`insert into notifications (user_id, city_id, tpl, title, body, href, sms_status, sms_to, push_status, member_id) values ($1, 'hzl', 'biz_req', 'x', 'x', $2, 'respaldo', '+15705550100', 'no', $3::uuid) returning id::text`, [u.ana, `/panel/${N}/hoy`, m.ana]);
    await P.sesion(u.duena); r = await P.equipo.equipoPermisos(N, m.ana, ['msg']); ok(r.ok, 'la dueña le quita Hoy a Ana', r);
    r = await deAna(); ok(r.lista === 0, 'los avisos de Hoy dejan de verse', r);
    ok((await AV.abrirAviso(u.ana, uno.id)) === null, 'y ya no se abren');
    await P.accion('lib/push/cola').encolar([cola.id]); r = await q1(`select push_status as p, sms_status as s from notifications where id = $1::bigint`, [cola.id]); ok(r.p === 'apagado' && r.s === 'apagado', 'el que estaba por salir no sale: ni push ni SMS', r);
    // El SMS que ya estaba en la cola de salida (lib/sms), reintentado después de quitarle la parte: no sale. El de quien sí la tiene, sí.
    for (const x of [u.ana, u.beto]) await q1(`update users set notif_prefs = notif_prefs || '{"quiet": false}' where id = $1 returning id`, [x]);
    const SMS = P.accion('lib/sms/index'), enCola = async (uid, mid) => { const a = await q1(`insert into notifications (user_id, city_id, tpl, title, body, href, sms_status, sms_to, push_status, member_id) values ($1, 'hzl', 'biz_req', 'x', 'x', $2, 'pendiente', '+15705550100', 'no', $3::uuid) returning id::text`, [uid, `/panel/${N}/hoy`, mid]);
      const z = await SMS.enviarSms({ tel: '+15705550100', texto: 'x', tpl: 'biz_req', origen: { kind: 'aviso', id: a.id }, ciudad: 'hzl', test: true }); return { a: a.id, ...z }; };
    const s1 = await enCola(u.ana, m.ana), s2 = await enCola(u.beto, m.beto); ok(s1.estado === 'fallo' && s2.estado !== 'fallo', 'el SMS en la cola de salida no sale para quien perdió la parte, y sí para quien la tiene', [s1, s2]);
    r = await q1(`select error_code as e, attempts as n from sms_outbox where id = $1::bigint`, [s1.id]); ok(r.e === 'ya_no_es_suyo' && r.n === 0, 'y queda dicho por qué, sin gastar un intento', r);
    r = await AV.smsRespaldo(otra.id); ok(r === 'apagado', 'el SMS de respaldo tampoco', r);
    r = await manda('biz_req'); ok(r === 'beto,duena,todo', 'y los nuevos ya no le llegan', r);
    // 25 dic · Quien SALE del negocio (lo quitan, o se va): ni la lista, ni el contador, ni el enlace directo le enseñan nada de ese negocio, tampoco lo que ya le había llegado.
    const RUTA = P.accion('app/(cascara)/app/aviso/[id]/route'), suyos = async (uid) => (await db.query(`select id::text, href from notifications where user_id = $1 and member_id is not null and href like $2 order by notifications.id`, [uid, `/panel/${N}%`])).rows;
    const mira = async (uid) => { const S = await suyos(uid); await db.query(`update notifications set read_at = null, seen_at = null, opened_at = null where user_id = $1`, [uid]); await P.sesion(uid); let abre = 0, lleva = 0;
      for (const a of S) { if ((await AV.abrirAviso(uid, a.id)) !== null) abre++; const z = await RUTA.GET(new Request(`http://localhost/app/aviso/${a.id}?v=push`), { params: Promise.resolve({ id: a.id }) }); if ((z.headers.get('location') ?? '').includes('/panel/')) lleva++; }
      await db.query(`update notifications set read_at = null, seen_at = null where user_id = $1`, [uid]);
      const propios = (await db.query(`select tpl from notifications where user_id = $1 and member_id is null`, [uid])).rows.map((x) => x.tpl); // los de su propia cuenta («ya no estás en el equipo»)
      return { hay: S.length, lista: (await AV.misAvisos(uid, null)).filas.filter((x) => S.some((y) => y.id === String(x.id))).length, cuenta: await AV.noLeidos(uid) - propios.length, propios, abre, lleva }; };
    const an = await mira(u.todo); ok(an.hay > 0 && an.lista > 0 && an.cuenta === an.hay && an.abre === an.hay && an.lleva === an.hay, 'mientras está en el equipo, los ve, los cuenta y los abre', an);
    await P.sesion(u.duena); r = await P.equipo.equipoQuitar(N, m.todo); ok(r.ok, 'la dueña quita a otra persona', r);
    ok(!(await AV.misAvisos(u.todo, null)).filas.some((x) => x.tpl.startsWith('biz_')), 'no le queda ni uno del negocio');
    r = await mira(u.todo); ok(r.hay > 0 && r.lista === 0 && r.cuenta === 0 && r.abre === 0 && r.lleva === 0, 'a quien quitan: ni lista, ni contador, ni enlace directo', r);
    r = await manda('biz_req'); ok(r === 'beto,duena', 'ni le llega otro', r);
    await P.sesion(u.beto); r = await P.equipo.equipoSalir(m.beto); if (!r.ok) r = await P.equipo.equipoSalir(N); ok(r.ok, 'Beto se va por su cuenta', r);
    r = await mira(u.beto); ok(r.hay > 0 && r.lista === 0 && r.cuenta === 0 && r.abre === 0 && r.lleva === 0, 'a quien se va: tampoco', r);
  } catch (e) { malas++; console.log('  ✗', String(e?.stack ?? e).slice(0, 900)); }
  finally { await P.cerrarSesiones().catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(malas ? `✗ equipo-avisos: ${malas} fallo(s)` : 'OK equipo-avisos'); process.exit(malas ? 1 : 0);
})();
