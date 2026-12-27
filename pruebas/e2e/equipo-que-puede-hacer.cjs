// Equipo E-2 (docs/diseno/plan/carril-equipo.md) · «Qué puede hacer»: las acciones reales del panel, con sesiones reales, y lo que de verdad se sirve.
//   dar y quitar partes vale en la próxima acción; nadie se sube solo; nadie da lo que no tiene; al dueño nadie lo toca; la invitación trae sus partes y al aceptar se vuelve a mirar;
//   los teléfonos del equipo solo los lee quien tiene Equipo; queda el antes y el después, y la persona se entera.
// Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/equipo-que-puede-hacer.cjs
const ENT = require('../lib/entorno.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const P = panelAcciones(), { q1 } = P, B = ENT.B;
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
const partes = async (mid) => (await q1(`select array_to_string(array(select unnest(panel_access) order by 1), ',') as p from business_members where id = $1::uuid`, [mid])).p;
(async () => {
  let N;
  try {
    const u = {}; for (const k of ['duena', 'jefa', 'meche', 'estela', 'pagina', 'invitada', 'invitada2']) u[k] = await P.persona(k);
    N = (await P.negocio('NEG-BELL', u.duena, 'Salón Qué Puede')).id;
    const dm = (await q1(`select id::text from business_members where business_id = $1 and kind = 'owner'`, [N])).id;
    await q1(`update business_members set panel_access = '{all}' where id = $1::uuid returning id`, [dm]);
    const jefa = await P.equipoCon(N, u.jefa, ['ord', 'team'], 'Jefa'), meche = await P.equipoCon(N, u.meche, ['ord'], 'Meche'), estela = await P.equipoCon(N, u.estela, [], 'Estela'), pag = await P.equipoCon(N, u.pagina, ['page'], 'Página');
    await q1(`update business_members set phone = '+15705550177' where id = $1::uuid returning id`, [meche]);
    const E = P.equipo, como = (k) => P.sesion(u[k]);
    const da = async (quien, mid, L) => { await como(quien); return E.equipoPermisos(N, mid, L); };

    // La dueña da y quita
    let r = await da('duena', meche, ['ord', 'msg']);
    ok(r.ok && (await partes(meche)) === 'msg,ord', 'la dueña le da Mensajes a Meche', r);
    const A = await q1(`select after, meta from audit_entries where action = 'panel.equipo_permisos' and target_id = $1 order by id desc limit 1`, [N]);
    ok(A && A.after.antes.join() === 'ord' && A.after.partes.join() === 'msg,ord' && A.meta.member === meche, 'queda quién, el antes y el después', A);
    const av = await q1(`select body from notifications where user_id = $1 and tpl = 'equipo_permisos' order by id desc limit 1`, [u.meche]);
    ok(av && /Hoy y pedidos · Mensajes/.test(JSON.stringify(av)), 'a Meche le llega qué puede abrir ahora', av);
    r = await da('duena', meche, ['ord', 'all']); ok(!r.ok && (await partes(meche)) === 'msg,ord', '«all» no se da, ni pidiéndolo a mano', r);
    r = await da('duena', meche, 'ord'); ok(!r.ok, 'algo que no es una lista se rechaza', r);
    r = await da('duena', dm, ['ord']); ok(!r.ok && (await partes(dm)) === 'all', 'a la dueña no se le quita nada, ni ella misma', r);

    // Quien tiene Equipo, sin pasar de lo suyo
    r = await da('jefa', estela, ['ord']); ok(r.ok && (await partes(estela)) === 'ord', 'la jefa da lo que ella tiene', r);
    r = await da('jefa', estela, ['ord', 'pay']); ok(!r.ok && (await partes(estela)) === 'ord', 'no da Cobros si no lo tiene', r);
    r = await da('jefa', meche, ['ord']); ok(!r.ok && (await partes(meche)) === 'msg,ord', 'no toca a quien tiene una parte que a ella le falta', r);
    r = await E.equipoQuitar(N, meche); ok(!r.ok && (await q1(`select status from business_members where id = $1::uuid`, [meche])).status === 'active', 'ni la quita del equipo', r);
    r = await da('jefa', jefa, ['ord', 'team', 'msg']); ok(!r.ok && (await partes(jefa)) === 'ord,team', 'no cambia lo suyo', r);
    r = await da('jefa', dm, []); ok(!r.ok && (await partes(dm)) === 'all', 'ni lo de la dueña', r);
    // Sin Equipo no se maneja el equipo; Tu página no alcanza
    for (const k of ['meche', 'pagina']) { r = await da(k, estela, []); ok(!r.ok && (await partes(estela)) === 'ord', `${k} no maneja el equipo`, r); }
    // De otro negocio
    const otro = await P.negocio('NEG-BELL', u.invitada2, 'Otro Salón'); await como('invitada2');
    r = await E.equipoPermisos(otro.id, meche, []); ok(!r.ok && (await partes(meche)) === 'msg,ord', 'otro negocio no toca a esta persona', r);

    // «Sin panel» es una decisión: deja de faltar
    r = await da('duena', estela, []); const e1 = await q1(`select panel_said_at is not null as dicho from business_members where id = $1::uuid`, [estela]);
    ok(r.ok && e1.dicho && (await partes(estela)) === '', '«Sin panel» queda dicho', e1);
    ok(!!(await q1(`select 1 as x from notifications where user_id = $1 and tpl = 'equipo_sin_panel'`, [u.estela])), 'y Estela se entera');

    // Invitar con su puesto; aceptar vuelve a mirar a quien invitó
    const EI = P.accion('lib/equipo-invitacion');
    const invita = async (quien, k, L) => {
      const tel = (await q1(`select phone from users where id = $1`, [u[k]])).phone; await como(quien);
      const x = await E.equipoInvitar(N, { kind: 'emp', name: `Nueva ${k}`, phone: tel.slice(2), role: 'Recepción', partes: L });
      return { x, tel, m: await q1(`select id::text, invite_code as code from business_members where business_id = $1 and phone = $2 and status = 'invited'`, [N, tel]) };
    };
    let i = await invita('jefa', 'invitada', ['ord', 'msg']); ok(!i.x.ok && !i.m, 'al invitar tampoco da lo que no tiene', i.x);
    i = await invita('duena', 'invitada', ['ord', 'msg']); ok(i.x.ok && i.m, 'la dueña invita con su puesto', i.x);
    const P2 = P.accion('lib/panel');
    ok(!(await P2.misNegocios(u.invitada)).some((z) => z.id === N), 'mientras no acepta, no abre nada');
    r = await EI.aceptarEquipo(u.invitada, i.tel, i.m.code, {}); ok(r.ok && (await partes(i.m.id)) === 'msg,ord', 'al aceptar abre lo que le dieron', r);
    i = await invita('jefa', 'invitada2', ['ord']); ok(i.x.ok, 'la jefa invita con lo suyo', i.x);
    r = await da('duena', jefa, ['ord']); ok(r.ok, 'la dueña le quita Equipo a la jefa', r);
    r = await EI.aceptarEquipo(u.invitada2, i.tel, i.m.code, {}); const s2 = await q1(`select panel_said_at is not null as dicho from business_members where id = $1::uuid`, [i.m.id]);
    ok(r.ok && (await partes(i.m.id)) === '' && !s2.dicho, 'quien ella invitó entra sin partes: falta decir qué puede hacer', { r, s2 });
    r = await da('jefa', estela, ['ord']); ok(!r.ok && (await partes(estela)) === '', 'y la jefa ya no maneja el equipo, en su próxima acción', r);

    // La invitación queda a nombre de quien puso las partes por último
    const nueva = async (k) => { u[k] = await P.persona(k); return k; };
    await da('duena', jefa, ['ord', 'team']);
    i = await invita('jefa', await nueva('tercera'), ['ord']);
    r = await da('duena', i.m.id, ['ord', 'pay']); ok(r.ok && !(await q1(`select 1 as x from notifications where user_id = $1 and tpl = 'equipo_permisos'`, [u.tercera])), 'la dueña amplía la invitación que mandó la jefa; todavía no se le avisa', r);
    r = await EI.aceptarEquipo(u.tercera, i.tel, i.m.code, {}); ok(r.ok && (await partes(i.m.id)) === 'ord,pay', 'y al aceptar vale lo que puso la dueña', r);
    await da('duena', jefa, ['ord', 'pay', 'team']);
    i = await invita('duena', await nueva('cuarta'), ['ord']); r = await da('jefa', i.m.id, ['ord', 'pay']); ok(r.ok, 'la jefa, que tiene Cobros, los pone en una invitación', r);
    await da('duena', jefa, ['ord']); r = await EI.aceptarEquipo(u.cuarta, i.tel, i.m.code, {}); ok(r.ok && (await partes(i.m.id)) === '', 'si le quitan Cobros antes de que acepte, no pasan por la invitación', r);
    // Dos pantallas: la que llega tarde no pisa a la otra
    r = await E.equipoCancelar(N, i.m.id); ok(!r.ok && (await q1(`select status from business_members where id = $1::uuid`, [i.m.id])).status === 'active', 'cancelar una invitación ya aceptada no quita a la persona', r);
    // Dos pantallas de verdad a la vez ante una solicitud
    const pide = (await q1(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'staff', 'Pide', 'requested') returning id::text`, [N, await P.persona('pide')])).id;
    r = await da('duena', pide, ['ord']); ok(!r.ok && (await partes(pide)) === '', 'a una solicitud sin aceptar no se le ponen partes', r);
    const dr = await Promise.all([E.equipoResponder(N, pide, true), E.equipoResponder(N, pide, false)]);
    ok(dr.filter((x) => x.ok).length === 1, 'aceptar y no aceptar a la vez: gana una sola', dr);
    // A quien To'Latino le quitó el acceso no se le dice que ya puede abrir
    const fu = await P.persona('fuera'), fm = await P.equipoCon(N, fu, ['ord'], 'Fuera'); await q1(`update business_members set panel_off_at = now(), panel_off_by = $2, panel_off_reason = 'prueba' where id = $1::uuid returning id`, [fm, u.duena]);
    r = await da('duena', fm, ['ord', 'msg']); ok(r.ok && !(await q1(`select 1 as x from notifications where user_id = $1`, [fu])), 'con el acceso quitado por To’Latino se guarda, sin avisar de algo que no puede abrir', r);

    // A quien le quitan Equipo ya no alcanza a quitárselo a otra persona
    await da('duena', jefa, ['ord', 'team']); await da('duena', meche, ['ord', 'team']);
    const c1 = await da('jefa', meche, []), c2 = await da('meche', jefa, []);
    ok(c1.ok && !c2.ok && (await partes(jefa)) === 'ord,team' && (await partes(meche)) === '', 'a quien le quitaron Equipo no alcanza a quitárselo a otra', { c1, c2 });
    // Dos a la vez sobre la misma persona: van una detrás de la otra y queda una de las dos, entera
    await P.sesion(u.duena);
    const dos = await Promise.all([E.equipoPermisos(N, estela, ['ord', 'msg']), E.equipoPermisos(N, estela, ['cat'])]), fin = await partes(estela);
    const cad = (await P.db.query(`select after from audit_entries where action = 'panel.equipo_permisos' and target_id = $1 and meta->>'member' = $2 order by id desc limit 2`, [N, estela])).rows.map((x) => x.after);
    ok(dos.every((x) => x.ok) && ['msg,ord', 'cat'].includes(fin) && cad[0].partes.join() === fin && cad[0].antes.join() === cad[1].partes.join(), 'dos cambios a la vez van uno detrás del otro, sin pisarse', { dos, fin, cad });

    // JT · «Profesional» espera donde el cliente es reservado; el resto de puestos sí
    for (const [cat, subs] of [['NEG-SALUD', '{}'], ['NEG-NINOS', '{}'], ['NEG-PRO', '{NEG-PRO-01}'], ['NEG-PRO', '{NEG-PRO-07}'], ['NEG-PRO', '{NEG-PRO-61}'], ['NEG-PRO', '{}']]) {
      await q1(`update businesses set category_id = $2, subcategory_ids = $3::text[] where id = $1 returning id`, [N, cat, subs]); await da('duena', estela, []);
      r = await da('duena', estela, ['ord']); ok(!r.ok && /dale «Mis citas»/.test(r.mensaje.es) && (await partes(estela)) === '', `${cat} ${subs}: «Hoy y pedidos» sola no se da`, r);
      r = await da('duena', estela, ['ord', 'dlv', 'evt']); ok(!r.ok && (await partes(estela)) === '', 'ni sumándole Entrega o Eventos', r);
      r = await da('duena', estela, ['ord', 'msg']); ok(r.ok, `${cat}: Recepción sí`, r);
    }
    const nIv = (await q1(`select count(*)::int as n from business_members where business_id = $1`, [N])).n; const doc = await invita('duena', await nueva('doctora'), ['ord']);
    ok(!doc.x.ok && /dale «Mis citas»/.test(doc.x.mensaje.es) && (await q1(`select count(*)::int as n from business_members where business_id = $1`, [N])).n === nIv, 'ni al invitar', doc.x);
    await q1(`update businesses set category_id = 'NEG-PRO', subcategory_ids = '{NEG-PRO-19}' where id = $1 returning id`, [N]); r = await da('duena', estela, ['ord']); ok(r.ok, 'un contador sí lo puede dar', r);
    // Invitada en Belleza, acepta cuando el negocio ya es de Doctores: entra al equipo, sin partes
    await q1(`update businesses set category_id = 'NEG-BELL', subcategory_ids = '{}' where id = $1 returning id`, [N]); r = await da('duena', estela, ['ord']); ok(r.ok, 'en Belleza sí se da', r);
    i = await invita('duena', await nueva('cambia'), ['ord']); await q1(`update businesses set category_id = 'NEG-SALUD' where id = $1 returning id`, [N]);
    await P.sesion(u.duena); r = await E.equipoReenviar(N, i.m.id); let en0 = await E.equipoEnlace(N, i.m.id); ok(!r.ok && !en0.ok && !en0.ruta, 'ni se reenvía ni se copia su enlace', [r, en0]);
    r = await EI.aceptarEquipo(u.cambia, i.tel, i.m.code, {}); ok(r.ok && (await partes(i.m.id)) === '', 'la invitación de antes no trae Profesional a un consultorio', r);
    // JT · El negocio cambia de categoría: quien era Profesional pierde el puesto en ese momento, y el dueño recibe el aviso para que elija otro
    await q1(`update businesses set category_id = 'NEG-BELL' where id = $1 returning id`, [N]); await da('duena', estela, ['ord']); await da('duena', meche, ['ord', 'msg']);
    await q1(`update businesses set owner_user_id = $2 where id = $1 returning id`, [N, u.duena]); await da('duena', estela, ['ord']); await da('duena', meche, ['ord', 'msg']); await da('duena', jefa, ['ord', 'team']); const ci = await invita('duena', await nueva('citada'), ['ord']);
    const cat = async (a, dentro) => { const k = await P.db.connect(); try { await k.query('begin'); const t = await P.accion('lib/negocio-cambios').aplicarCategoria(k, { id: N, a }); if (!t.ok) throw new Error(t.msg); if (dentro) await dentro(); await k.query('commit'); return t; } catch (e) { await k.query('rollback'); throw e; } finally { k.release(); } };
    let en1; r = await cat('NEG-SALUD', async () => { await P.sesion(u.duena); en1 = E.equipoPermisos(N, pag, ['ord']); await new Promise((x) => setTimeout(x, 400)); }); en1 = await en1;
    ok((await partes(estela)) === '' && (await partes(ci.m.id)) === '' && !en1.ok && (await partes(pag)) !== 'ord', 'al pasar a Doctores pierde Profesional, y nadie lo da en ese instante', en1);
    ok((await partes(meche)) === 'msg,ord' && (await partes(jefa)) === 'ord,team', 'los demás puestos siguen');
    const ad = r.avisos.filter((x) => x.tpl === 'biz_equipo_sin_puesto'); ok(ad.length === 1 && ad[0].uid === u.duena && /Estela/.test(ad[0].vars.personas) && r.avisos.some((x) => x.tpl === 'equipo_sin_panel' && x.uid === u.estela), 'el dueño y la persona se enteran', r.avisos);
    ok(!!(await q1(`select 1 as x from audit_entries where target_id = $1 and meta->>'member' = $2 and meta->>'causa' = 'cambio_de_categoria' and after->'antes' = '["ord"]'::jsonb`, [N, estela])), 'y queda en la historia de la persona');
    // «Ver motivo y nota del paciente» (pac): solo en Doctores, sumado a «Hoy y pedidos», y apagado hasta que alguien lo dé
    const LP = P.accion('lib/equipo-partes').leePaciente; r = await da('duena', meche, ['ord', 'msg', 'pac']); ok(r.ok && (await partes(meche)) === 'msg,ord,pac' && LP(['ord', 'pac']) && LP(['all']) && !LP(['ord']) && !LP(['pac']), 'la dueña lo da, y solo así lee el motivo', r);
    r = await da('duena', estela, ['ord', 'pac']); ok(!r.ok && (await partes(estela)) === '', 'sumarlo no salta la espera de «Hoy y pedidos» sola', r); r = await da('duena', estela, ['msg', 'pac']); ok(r.ok && (await partes(estela)) === 'msg', 'sin «Hoy y pedidos» no se guarda', r); await da('duena', estela, []);
    r = await da('jefa', estela, ['ord', 'msg', 'pac']); ok(!r.ok && (await partes(estela)) === '', 'quien no lo tiene no lo da', r); r = await da('jefa', meche, ['ord']); ok(!r.ok && (await partes(meche)) === 'msg,ord,pac', 'ni toca a quien sí lo tiene', r);
    r = await cat('NEG-BELL'); ok(!r.avisos.some((x) => /equipo/.test(x.tpl)) && (await partes(estela)) === '', 'de vuelta en Belleza no se le quita nada a nadie, ni vuelve solo', r.avisos);

    ok((await partes(meche)) === 'msg,ord' && !!(await q1(`select 1 as x from audit_entries where target_id = $1 and meta->>'member' = $2 and meta->>'causa' = 'cambio_de_categoria' and after->'antes' ? 'pac'`, [N, meche])), 'al salir de Doctores se apaga solo, con su historia'); r = await da('duena', meche, ['ord', 'msg', 'pac']); ok(!r.ok, 'y fuera de Doctores no se da', r);

    // Fusionar especialidades: un contador pasa a una de abogados (dentro de una transacción que se deshace: el catálogo queda igual)
    await q1(`update businesses set category_id = 'NEG-PRO', subcategory_ids = '{NEG-PRO-19}' where id = $1 returning id`, [N]); await da('duena', estela, ['ord']);
    const kf = await P.db.connect(); try { await kf.query('begin'); const t = await P.accion('lib/equipo-permisos').quitarProfesionalTras(kf, [N], () => kf.query(`select catalogo_fusionar('NEG-PRO-19', 'NEG-PRO-01', $1::uuid, 'prueba')`, [u.duena]));
      const e2 = (await kf.query(`select panel_access as p from business_members where id = $1::uuid`, [estela])).rows[0].p; ok(!e2.length && t.avisos.some((x) => x.tpl === 'biz_equipo_sin_puesto'), 'al fusionar su especialidad con una reservada también se pierde', [e2, t.avisos]); } finally { await kf.query('rollback'); kf.release(); }
    await q1(`update businesses set category_id = 'NEG-BELL', subcategory_ids = '{}' where id = $1 returning id`, [N]);

    // JT · La cuenta del banco, solo el dueño; con Cobros se ve y se cambia el plan
    const AC = P.accion('app/panel/acciones-cobros'); await da('duena', jefa, ['ord', 'pay', 'team']); await P.sesion(u.jefa);
    r = await AC.cobrosConectar(N); ok(!r.ok && /solo el dueño/i.test(r.mensaje.es), 'con Cobros no conecta la cuenta del banco', r);
    r = await AC.cobrosStripe(N, '000000'); ok(!r.ok && /solo el dueño/i.test(r.mensaje.es), 'ni la cambia', r);
    r = await AC.cobrosActualizar(N); ok(r.ok, 'pero sí entra a Cobros', r);
    const CP = P.accion('lib/equipo-permisos'), h = await CP.cambiosDePartes(N, jefa); ok(h[0].quien && [...h[0].partes].sort().join() === 'ord,pay,team' && h[0].at, 'el dueño ve quién cambió qué y cuándo', h[0]);

    // La invitación de noche espera y sale en la mañana, una vez
    const AV = P.accion('lib/avisos');
    const telN = await nueva('nocturna'); await q1(`update users set notif_prefs = coalesce(notif_prefs, '{}'::jsonb) - 'quiet' where id = $1 returning id`, [u.nocturna]);
    i = await invita('duena', telN, ['ord']);
    await q1(`update notifications set sms_status = 'silencio', sms_id = null where user_id = $1 and tpl = 'equipo_invitado' returning id`, [u.nocturna]);
    const st = async () => q1(`select sms_status as s, sms_id::text as sms from notifications where user_id = $1 and tpl = 'equipo_invitado' order by id desc limit 1`, [u.nocturna]);
    // La hora la pone la prueba: la zona de la ciudad se mueve para que allí sean las 3 AM y después las 12 del día; al final vuelve la suya.
    const ciudad = await q1(`select c.id, c.timezone as tz from cities c join businesses b on b.city_id = c.id where b.id = $1`, [N]);
    const enHora = async (h) => { const d = ((h - new Date().getUTCHours() + 36) % 24) - 12, z = `Etc/GMT${d <= 0 ? '+' : '-'}${Math.abs(d)}`; await q1(`update cities set timezone = $2 where id = $1 returning id`, [ciudad.id, z]);
      await q1(`update business_members set invited_at = (date_trunc('day', now() at time zone $2) - interval '1 hour') at time zone $2 where id = $1::uuid returning id`, [i.m.id, z]); };
    try {
      await enHora(3); await AV.barrerInvitacionesDeNoche(); const s0 = await st(); ok(s0.s === 'silencio' && !s0.sms, 'a las 3 AM la invitación sigue esperando', s0);
      await enHora(12); await AV.barrerInvitacionesDeNoche(); const s1 = await st(); await AV.barrerInvitacionesDeNoche(); const s3 = await st();
      ok(s1.s !== 'silencio' && !!s1.sms && s3.sms === s1.sms, 'de día sale, una sola vez', { s1, s3 });
    } finally { await q1(`update cities set timezone = $2 where id = $1 returning id`, [ciudad.id, ciudad.tz]); }
    await P.sesion(u.duena); let en = await E.equipoEnlace(N, i.m.id); ok(en.ok && en.ruta === `/e/${i.m.code}`, 'la dueña copia el enlace', en);
    await P.sesion(u.meche); en = await E.equipoEnlace(N, i.m.id); ok(!en.ok && !en.ruta, 'quien no maneja el equipo no lee el enlace', en);

    // S-71 · Cambia el dueño: nadie más abre nada, la invitación muere y se avisa una vez
    await da('duena', jefa, ['ord', 'team']); await da('duena', meche, ['ord']);
    let tarde; await da('duena', estela, []);
    const NC = P.accion('lib/negocio-cambios'), tx1 = await P.db.connect(); u.nueva = await P.persona('nueva'); await q1(`update users set phone_verified_at = coalesce(phone_verified_at, now()) where id = $1 returning id`, [u.nueva]);
    try { await tx1.query('begin'); const t = await NC.aplicarTransferencia(tx1, { id: N, a: u.nueva }); if (!t.ok) throw new Error(t.msg);
      await P.sesion(u.jefa); tarde = E.equipoPermisos(N, estela, ['ord']); await new Promise((r) => setTimeout(r, 400)); await tx1.query('commit'); } catch (e) { await tx1.query('rollback'); throw e; } finally { tx1.release(); }
    tarde = await tarde; ok(!tarde.ok && (await partes(estela)) === '', 'dar una parte justo cuando cambia el dueño: espera y se rechaza', tarde);
    const ant = await q1(`select partes_antes, panel_said_at from business_members where id = $1::uuid`, [jefa]);
    ok((await partes(jefa)) === '' && (await partes(meche)) === '' && [...ant.partes_antes].sort().join() === 'ord,team' && !ant.panel_said_at, 'con otro dueño nadie más abre el panel; queda lo que abría', ant);
    ok((await q1(`select status from business_members where id = $1::uuid`, [i.m.id])).status === 'removed', 'la invitación sin aceptar se cancela');
    r = await EI.aceptarEquipo(u.nocturna, i.tel, i.m.code, {}); ok(!r.ok, 'y su enlace ya no sirve', r);
    r = await da('jefa', meche, ['ord']); ok(!r.ok, 'quien manejaba el equipo ya no da nada', r);
    const DN = P.accion('lib/equipo-cambio-dueno'); await DN.avisarCambioDeDueno(); await DN.avisarCambioDeDueno();
    ok((await q1(`select count(*)::int as n from notifications where user_id = $1 and tpl = 'equipo_dueno_nuevo'`, [u.jefa])).n === 1, 'a cada persona se le dice una vez');
    r = await da('duena', meche, ['ord']); ok(!r.ok && (await partes(meche)) === '', 'la dueña de antes ya no da nada', r);
    r = await da('nueva', jefa, ['ord', 'team']); ok(r.ok && (await partes(jefa)) === 'ord,team', 'la dueña nueva se lo devuelve', r);
    u.duena = u.nueva; await da('duena', meche, ['ord']);

    // Lo servido
    await da('duena', pag, ['page']); await da('duena', jefa, ['ord', 'team']);
    const html = async (k, ruta) => { const t = await P.sesion(u[k]); return (await fetch(`${B}/panel/${N}${ruta}`, { headers: { cookie: `tl_s=${t}` } })).text(); };
    const hp = await html('pagina', '/pagina/fotos'), he = await html('pagina', '/pagina/equipo'), hd = await html('pagina', `/pagina/fotos?det=per:${meche}`), hj = await html('jefa', '/pagina/equipo'), hj2 = await html('jefa', '/pagina/fotos');
    ok(/Fotos y portada/.test(hp) && !/555-0177|5705550177/.test(hp + hd), 'con Tu página sin Equipo no viaja el teléfono de nadie');
    ok(/Sin acceso/.test(he) && !/555-0177/.test(he), 'y Equipo dice «Sin acceso»');
    ok(/Meche/.test(hj) && !/Sin acceso/.test(hj), 'con Equipo se abre Equipo');
    ok(/Sin acceso/.test(hj2), 'pero no el resto de Tu página');
  } finally {
    if (N) await q1(`update businesses set status = 'closed' where id = $1 returning id`, [N]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await P.db.end().catch(() => undefined);
  }
  console.log(malas ? `✗ equipo-que-puede-hacer: ${malas} fallas` : '✓ equipo-que-puede-hacer');
  process.exit(malas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
