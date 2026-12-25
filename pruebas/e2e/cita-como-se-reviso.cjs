// 24 dic · BEL-2 y BEL-3 (docs/diseno/plan/belleza-cierre.md, Pieza B) · La cita sale como se revisó: la persona elegida nunca se cambia por otra, y al cambiar una cita se guarda la hora,
//   la persona y la nota que enseñó «Revisa»; si lo decide el negocio, las ve antes y al aceptar se vuelve a mirar a la persona. Una prueba por regla, con las cuentas de verdad contra la base.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/cita-como-se-reviso.cjs
const X = require('../lib/citas-negocio-base.cjs'), { sql, primero, deOp } = X, { cargarApp } = require('../lib/ts-servidor.cjs'), { telLibre } = require('../lib/negocio-nuevo.cjs');
const app = (f) => cargarApp(`apps/web/lib/${f}.ts`);
let mal = 0;
const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) mal++; };
const TZ = X.TZ, clave = () => crypto.randomUUID();
const persona = (nom) => ({ id: primero(sql(`insert into users (phone, first_name, phone_verified_at, home_city_id, is_test) values ('+1${telLibre()}', '${nom}', now(), 'hzl', true) returning id`)) });
const uno = (num, q) => sql(`select ${q} from operations where number = '${num}'`);
const de = (num) => uno(num, 'member_id'), cuando = (num) => uno(num, `((scheduled_at at time zone '${TZ}')::date - (now() at time zone '${TZ}')::date) || '|' || to_char(scheduled_at at time zone '${TZ}', 'HH24:MI')`);
const nota = (num) => uno(num, `coalesce(customer_note, '')`), total = (num) => uno(num, `total_cents || '|' || deposit_cents`);
const prop = (num) => { const t = sql(`select proposed::text from change_proposals where operation_id = ${deOp(num)} order by id desc limit 1`); return t ? JSON.parse(t) : null; };
const pend = (n, cli, at, o) => { const c = X.cita(n, cli, '', at, { ...o, status: 'pending' }); sql(`update operations set sent_at = now(), respond_by = now() + interval '20 hours', confirmed_at = null, answered_at = null where number = '${c}'`); return c; };
const politica = (n, auto, dep = 0) => sql(`insert into booking_policies (business_id, deposit_cents, auto_approve) values ('${n}', ${dep}, ${auto}) on conflict (business_id) do update set deposit_cents = excluded.deposit_cents, auto_approve = excluded.auto_approve`);
const precioDe = (item, m, cents) => sql(`update staff_services set price_cents = ${cents} where item_id = ${item} and member_id = '${m}'`);

(async () => {
  const CI = app('citas'), CF = app('citas-flujo'), CP = app('citas-panel'), NP = app('ninos-privado');
  const cli = persona('Rosa'), otraCli = persona('Mia'), due = persona('Dora');
  const pide = (n, svc, o, u = cli) => CI.enviarCita(u.id, n, { svc, opts: {}, adds: [], i: 5, m: 600, para: 'me', clave: clave(), ...o }, 'local');
  const cambia = (n, svc, num, o, u) => pide(n, svc, { cambiar: num, conNota: true, nota: '', ...o }, u);
  try {
    const N = X.negocio('NEG-BELL', 'rev', due), n = N.id; politica(n, false);
    const luis = X.miembro(n, 'Luis Mora'), ana = X.miembro(n, 'Ana Gil'), leo = X.miembro(n, 'Leo Paz'), S = X.servicio(n, null, 8900); X.hace(S, luis, ana);
    const base = { svc: S, total: 8900, con: luis };

    console.log('1 · La persona elegida ya no está');
    const horas = (con, sin) => CI.horasCita(n, { svc: S, opts: {}, adds: [], con, i: 5 }, sin);
    ok((await horas(luis)).dias.length > 0, 'con Luis, sus horas');
    for (const [como, quita, vuelve] of [['se fue del equipo', `status = 'removed'`, `status = 'active'`], ['ya no recibe citas', 'takes_bookings = false', 'takes_bookings = true']]) {
      sql(`update business_members set ${quita} where id = '${luis}'`);
      const antes = sql(`select count(*) from operations where business_id = '${n}'`), r = await pide(n, S, { con: luis });
      ok(!r.ok && r.persona === true && r.msg.es === 'Esa persona ya no recibe citas. Elige otra.' && r.msg.en === 'That person no longer takes bookings. Pick someone else.', `${como}: se para, con la marca para volver a elegir`);
      ok(sql(`select count(*) from operations where business_id = '${n}'`) === antes, 'y no nace ninguna cita con otra persona');
      const h = await horas(luis); ok(h.seFue === true && !h.dias.length && !h.grupos.length, 'ni se enseñan horas de otra gente como suyas');
      const a = await pide(n, S, { con: 'any', m: 600 }); ok(a.ok && de(a.numero) === ana, 'con «Cualquiera» sigue igual: la toma Ana'); sql(`update operations set status = 'cancelled' where number = '${a.numero}'`);
      sql(`update business_members set ${vuelve} where id = '${luis}'`);
    }
    let r = await pide(n, S, { con: leo }); ok(!r.ok && r.persona === true, 'quien no hace ese servicio, tampoco');

    console.log('2 · Cambiar una solicitud: hora, persona y nota');
    const p1 = pend(n, cli, { d: 5, h: 9 }, base); sql(`update operations set customer_note = 'Corto atrás' where number = '${p1}'`);
    r = await cambia(n, S, p1, { con: ana, m: 660, nota: 'Largo atrás' });
    ok(r.ok && r.st === 'pend' && de(p1) === ana && cuando(p1) === '5|11:00' && nota(p1) === 'Largo atrás', `queda como se revisó (${r.msg?.es ?? 'Ana, 11:00, la nota nueva'})`); ok(total(p1) === '8900|0', 'y el total no se toca');
    r = await pide(n, S, { cambiar: p1, con: ana, m: 720, nota: '' }); ok(r.ok && nota(p1) === 'Largo atrás', 'una página abierta de antes, que no enseñó la nota, no la borra');
    r = await cambia(n, S, p1, { con: ana, m: 780 }); ok(r.ok && nota(p1) === '', 'quitarla en la pantalla nueva sí la quita');
    r = await cambia(n, S, p1, { con: 'any', m: 840 }); ok(r.ok && de(p1) === ana, 'con «Cualquiera», si quien la tiene está libre, sigue siendo suya');
    sql(`update business_members set takes_bookings = false where id = '${ana}'`);
    r = await cambia(n, S, p1, { con: ana, m: 900 }); ok(!r.ok && r.persona === true && cuando(p1) === '5|14:00', 'si la suya ya no recibe citas, se para y la cita sigue como estaba'); sql(`update business_members set takes_bookings = true where id = '${ana}'`);
    r = await cambia(n, S, p1, { con: ana, m: 900 }, otraCli); ok(!r.ok && cuando(p1) === '5|14:00', 'nadie cambia la cita de otra persona');

    console.log('2 · Otra persona solo con el mismo precio y depósito');
    politica(n, false, 2000);
    r = await cambia(n, S, p1, { con: luis, m: 900 }); ok(!r.ok && r.persona && /depósito .* distinto/.test(r.msg.es) && de(p1) === ana, 'con otro depósito, no');
    r = await cambia(n, S, p1, { con: ana, m: 900 }); ok(r.ok && total(p1) === '8900|0', 'con la misma sí cambia de hora, y su depósito no se toca'); politica(n, false);
    sql(`update operations set total_cents = 5000, subtotal_cents = 5000 where number = '${p1}'`);
    r = await cambia(n, S, p1, { con: luis, m: 960 }); ok(!r.ok && /precio .* distinto/.test(r.msg.es) && de(p1) === ana, 'con otro precio, no');
    let V = await CI.personasAlCambiar(n, S, deOpId(p1)); ok(V.van.join() === ana && V.noVan.some((z) => z.corto === 'Luis' && z.por === 'precio'), 'y la pantalla no la ofrece, con su motivo');

    console.log('2 · Sillas rentadas');
    const K = X.negocio('NEG-BELL', 'revs', due, { chair: true }), k = K.id; politica(k, false);
    const r1 = X.miembro(k, 'Rita Sol', { kind: 'renter', silla: 1 }), r2 = X.miembro(k, 'Raúl Cruz', { kind: 'renter', silla: 2 }), e1 = X.miembro(k, 'Eva Ríos'), e2 = X.miembro(k, 'Ema Lara'), T = X.servicio(k, null, 8900); X.hace(T, r1, r2, e1, e2);
    const s1 = pend(k, cli, { d: 5, h: 9 }, { ...base, svc: T, con: r1 });
    r = await cambia(k, T, s1, { con: r2, m: 660 }); ok(!r.ok && r.persona && /sillas rentadas/.test(r.msg.es) && de(s1) === r1, 'de una silla a otra, no, aunque cueste lo mismo');
    r = await cambia(k, T, s1, { con: e1, m: 660 }); ok(!r.ok && de(s1) === r1, 'ni de una silla a alguien del local');
    r = await cambia(k, T, s1, { con: r1, m: 660 }); ok(r.ok && cuando(s1) === '5|11:00', 'con su misma silla, la hora sí');
    const s2 = pend(k, cli, { d: 6, h: 9 }, { ...base, svc: T, con: e1 }); precioDe(T, e2, 9900);
    r = await cambia(k, T, s2, { con: e2, i: 6, m: 660 }); ok(!r.ok && /precio .* distinto/.test(r.msg.es), 'entre dos del local con precio distinto, no'); precioDe(T, e2, 8900);
    r = await cambia(k, T, s2, { con: e2, i: 6, m: 660 }); ok(r.ok && de(s2) === e2, 'y con el mismo precio, sí');

    console.log('2 y 3 · Una cita confirmada');
    politica(n, true); const c1 = X.cita(n, cli, '', { d: 6, h: 9 }, base);
    r = await cambia(n, S, c1, { con: ana, i: 6, m: 660, nota: 'Con flequillo' }); ok(r.ok && r.st === 'ok' && !r.cambio && de(c1) === ana && nota(c1) === 'Con flequillo', 'el negocio confirma al instante: queda guardada con la persona y la nota');
    politica(n, false); const c2 = X.cita(n, cli, '', { d: 7, h: 9 }, base); sql(`update operations set customer_note = 'La de antes' where number = '${c2}'`);
    r = await cambia(n, S, c2, { con: ana, i: 7, m: 660, nota: 'Secreta 77' });
    ok(r.ok && r.cambio === 'pend' && de(c2) === luis && cuando(c2) === '7|09:00' && nota(c2) === 'La de antes', 'si lo decide el negocio, la cita sigue igual mientras tanto');
    let j = prop(c2); ok(j.member === ana && j.nota === true && !JSON.stringify(j).includes('Secreta'), 'la propuesta lleva a la persona y dice que la nota cambia, sin su texto');
    ok(!sql(`select coalesce(encode(note_enc, 'escape'), '') from op_private where operation_id = ${deOp(c2)}`).includes('Secreta') && sql(`select count(*) from operation_events where operation_id = ${deOp(c2)} and note::text like '%Secreta%'`) === '0', 'el texto va cifrado, y no queda en el historial');
    let v = await CP.citaPanel(n, c2, due.id); ok(v.cambio?.con === 'Ana Gil' && v.cambio.nota === 'Secreta 77' && v.cambio.cambiaNota && v.nota === 'La de antes', 'el negocio ve a la persona y la nota antes de aceptar');
    const mia = await CI.citaVista(cli.id, c2); ok(mia.chg?.con === 'Ana' && mia.chg.nota === true, 'y la clienta ve lo que pidió');
    r = await pide(n, S, { con: ana, i: 7, m: 660 }, otraCli); ok(!r.ok && r.hora === true, 'la hora pedida ocupa a Ana mientras el negocio contesta');
    r = await pide(n, S, { con: luis, i: 7, m: 660 }, otraCli); ok(r.ok, 'y no a Luis'); sql(`update operations set status = 'cancelled' where number = '${r.numero}'`);
    r = await cambia(n, S, c2, { con: luis, i: 7, m: 720 }); ok(!r.ok && X.abiertas(c2) === '1', 'un segundo cambio espera a que contesten el primero');

    console.log('3 · Al aceptar se vuelve a mirar');
    const acepta = (num) => CF.citaCambio(n, num, 'aceptar', due.id);
    for (const [como, a, b] of [['ya no recibe citas', `update business_members set takes_bookings = false where id = '${ana}'`, `update business_members set takes_bookings = true where id = '${ana}'`], ['se fue', `update business_members set status = 'removed' where id = '${ana}'`, `update business_members set status = 'active' where id = '${ana}'`],
      ['ya no hace el servicio', `delete from staff_services where item_id = ${S} and member_id = '${ana}'`, `insert into staff_services (item_id, member_id) values (${S}, '${ana}')`]]) {
      sql(a); r = await acepta(c2); ok(!r.ok && /ya no puede tomarla/.test(r.msg.es) && de(c2) === luis && nota(c2) === 'La de antes' && X.abiertas(c2) === '1', `${como}: no se acepta, y nada cambia`); sql(b);
    }
    const tapa = X.cita(n, otraCli, '', { d: 7, h: 11 }, { ...base, con: ana }); r = await acepta(c2); ok(!r.ok && /ya no está libre/.test(r.msg.es) && de(c2) === luis, 'si Ana ya no está libre a esa hora, tampoco'); sql(`update operations set status = 'cancelled' where number = '${tapa}'`);
    r = await acepta(c2); ok(r.ok && de(c2) === ana && cuando(c2) === '7|11:00' && nota(c2) === 'Secreta 77', `libre otra vez: la hora, la persona y la nota juntas (${r.msg?.es ?? 'bien'})`); ok(total(c2) === '8900|0' && sql(`select count(*) from op_private where operation_id = ${deOp(c2)} and note_enc is not null`) === '0', 'el total sigue igual y la copia de la nota se vació');
    r = await cambia(n, S, c2, { con: luis, i: 7, m: 720, nota: 'Otra' }); await CF.citaCambio(n, c2, 'rechazar', due.id); ok(de(c2) === ana && nota(c2) === 'Secreta 77' && cuando(c2) === '7|11:00', 'si dice que no, la cita sigue con su hora, su persona y su nota');

    console.log('Una cita de un niño');
    const enc = (num) => sql(`select encode(note_enc, 'hex') from op_private where operation_id = ${deOp(num)} and reason = 'nino'`), visto = async (num) => (await CI.citaVista(cli.id, num)).nota;
    const kid = { para: 'kid', nombre: 'Tobías', edad: '8–12', tutor: true, tutorV: app('inscripciones-comun').TUTOR.v, nota: 'Le da miedo la máquina' };
    r = await pide(n, S, { ...kid, con: luis, i: 8, m: 600 }); const q = r.numero; ok(r.ok && !!enc(q), `nace cifrada ${r.msg?.es ?? ''}`);
    r = await cambia(n, S, q, { con: ana, i: 8, m: 660, nota: 'Usa tijera' }); ok(r.ok && de(q) === ana && nota(q) === '' && (await visto(q)) === 'Usa tijera', 'solicitud: la nota nueva va a su sitio cifrado y nunca a la operación');
    r = await cambia(n, S, q, { con: ana, i: 8, m: 720, nota: 'Nació el 12/03/2019' }); ok(!r.ok && cuando(q) === '8|11:00' && (await visto(q)) === 'Usa tijera', 'una fecha de nacimiento no entra, y no cambia nada');
    sql(`update operations set status = 'confirmed', confirmed_at = now() where number = '${q}'`);
    r = await cambia(n, S, q, { con: luis, i: 8, m: 780, nota: 'Trae su peine' }); j = prop(q); ok(r.ok && r.cambio === 'pend' && j.nota === true && !JSON.stringify(j).includes('peine') && nota(q) === '', 'confirmada: ni la propuesta ni la operación llevan el texto');
    v = await CP.citaPanel(n, q, due.id); ok(v.cambio.nota === 'Trae su peine' && v.nota === 'Usa tijera' && v.nombre === 'Tobías', 'el negocio la ve en el detalle');
    ok(sql(`select count(*) > 0 from audit_entries where action = 'cita.ver_nino' and target_id = '${q}' and actor_id::text = '${due.id}'`) === 't', 'y queda anotado quién la abrió');
    r = await acepta(q); ok(r.ok && de(q) === luis && nota(q) === '' && (await visto(q)) === 'Trae su peine', `aceptada: sigue cifrada, con la nota nueva (${r.msg?.es ?? 'bien'})`);
    ok(/Trae su peine/.test(JSON.stringify(await NP.privadoDe(cli.id))), 'y sale en su propia copia de datos');

    console.log('El negocio se entera');
    const av = pend(n, cli, { d: 11, h: 9 }, base); r = await cambia(n, S, av, { con: ana, i: 11, m: 600 }); await CF.avisarCitaMovida(av);
    const cuerpo = sql(`select body::text from notifications where user_id = '${due.id}' and tpl = 'biz_cita_movida' order by id desc limit 1`);
    ok(r.movida === true && /cambió su cita/.test(cuerpo) && /10:00 AM con Ana/.test(cuerpo), `un cambio que se guarda solo le llega, con la hora y la persona (${cuerpo.slice(0, 90)})`);
    const FH = app('fuera-de-horario'), { tx } = app('db'), fh = X.cita(n, cli, '', { d: 12, h: 10 }, base); r = await cambia(n, S, fh, { con: ana, i: 12, m: 660 });
    const fuera = async () => (await tx((c) => FH.fueraDeHorario(c, n))).filter((z) => z.numero === fh);
    ok(r.ok && r.cambio === 'pend' && !(await fuera()).length, 'la hora pedida cabe en el horario de Ana');
    const turno = sql(`select same_as_business_hours || '~' || coalesce(weekly_schedule::text, '') from business_members where id = '${ana}'`).split('~');
    sql(`update business_members set same_as_business_hours = false, weekly_schedule = '[null,null,null,null,null,null,null]' where id = '${ana}'`);
    const f1 = await fuera(); ok(f1.length === 1 && f1[0].cual === 'suya', 'si Ana ya no trabaja ese día, la hora pedida queda fuera, aunque Luis sí trabaje');
    sql(`update business_members set same_as_business_hours = ${turno[0]}, weekly_schedule = ${turno[1] ? `'${turno[1]}'::jsonb` : 'null'} where id = '${ana}'`);

    console.log('Dos cambios a la vez');
    const d1 = pend(n, cli, { d: 9, h: 9 }, base), d2 = pend(n, otraCli, { d: 9, h: 10 }, base);
    let par = await Promise.all([cambia(n, S, d1, { con: ana, i: 9, m: 900 }), cambia(n, S, d2, { con: ana, i: 9, m: 900 }, otraCli)]);
    ok(par.filter((z) => z.ok).length === 1 && par.find((z) => !z.ok).hora === true && [d1, d2].filter((z) => de(z) === ana).length === 1, 'dos clientas piden a Ana a la misma hora: una la toma y a la otra se le dice');
    const d3 = X.cita(n, cli, '', { d: 10, h: 9 }, base); par = await Promise.all([cambia(n, S, d3, { con: ana, i: 10, m: 660, nota: 'una' }), cambia(n, S, d3, { con: ana, i: 10, m: 720, nota: 'dos' })]);
    ok(par.filter((z) => z.ok).length === 1 && X.abiertas(d3) === '1', 'la misma cita, dos veces: una sola propuesta');
    v = await CP.citaPanel(n, d3, due.id); ok(v.cambio.nota === (prop(d3).m === 660 ? 'una' : 'dos'), 'y su nota es la de esa propuesta');
    par = await Promise.all([acepta(d3), acepta(d3)]); ok(par.filter((z) => z.ok).length === 1 && de(d3) === ana && X.eventos(d3, 'change_accepted') === 1, 'aceptarla dos veces la mueve una');
  } finally { X.limpiar(); sql(`update operations set status = 'cancelled' where business_id like 'cn-rev%' and is_test and status in ('pending', 'change_proposed', 'confirmed')`); }
  console.log(mal ? `\n${mal} ROJAS` : '\nTODO BIEN'); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
function deOpId(num) { return sql(`select id from operations where number = '${num}'`); }
