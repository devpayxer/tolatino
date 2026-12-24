// 24 dic · CIT-3 (docs/diseno/plan/cierre-con-citas.md) · Qué reservas quedan fuera cuando el negocio cierra o cambia su horario, y que nadie lo guarda sin haberlas visto.
//   Con las cuentas de verdad (lib/fuera-de-horario.ts sobre citas, mesas y visitas) contra la base: una prueba por fila de las dos tablas del plan, y las reglas 1, 2, 9, 10, 11 y 13.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/fuera-de-horario.cjs
const X = require('../lib/citas-negocio-base.cjs'), { sql, primero } = X, { cargarApp } = require('../lib/ts-servidor.cjs'), { telLibre } = require('../lib/negocio-nuevo.cjs');
const app = (f) => cargarApp(`apps/web/lib/${f}.ts`);
let mal = 0;
const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) mal++; };
const TZ = X.TZ, D = (d) => sql(`select ((now() at time zone '${TZ}')::date + ${d})::text`), dow = (d) => Number(sql(`select extract(dow from (now() at time zone '${TZ}')::date + ${d})::int`));
const persona = (nom) => ({ id: primero(sql(`insert into users (phone, first_name, phone_verified_at, home_city_id, is_test) values ('+1${telLibre()}', '${nom}', now(), 'hzl', true) returning id`)) });
const cierra = (n, d, h = null) => primero(sql(`insert into special_hours (business_id, kind, date_from, date_to, closed, ranges) values ('${n}', 'own', '${D(d)}', '${D(d)}', ${!h}, '${JSON.stringify(h ? [h] : [])}'::jsonb) returning id`));
const quita = (id) => sql(`update special_hours set status = 'removed', removed_at = now() where id = ${id}`);
const semana = (n, a, z) => sql(`update business_hours set ranges = '[["${a}","${z}"]]'::jsonb, open = true where business_id = '${n}'`);
let seq = Number(String(Date.now()).slice(-7));
const otra = (n, cli, kind, d, h, o = {}) => {
  const num = `${kind === 'table' ? 'R' : 'D'}-${8}${String(++seq).padStart(7, '0')}`;
  sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, client_key, is_test, sent_at, respond_by, pay_mode)
       values ('${num}', '${kind}', 'hzl', '${n}', '${cli.id}', '${o.status ?? 'confirmed'}', ((date '${D(d)}' + make_interval(mins => ${h * 60})) at time zone '${TZ}'), ${kind === 'table' ? 90 : 60}, ${kind === 'table' ? 2 : 'null'}, '${JSON.stringify(kind === 'table' ? { area: 'salon', ...(o.det ?? {}) } : { what: o.what ?? 'cita', dia: D(d), min: h * 60, item: { es: 'Casa', en: 'House' }, ...(o.det ?? {}) })}'::jsonb, gen_random_uuid(), true, now(), now() + interval '4 hours', 'none')`);
  return num;
};
const propone = (num, side, p) => sql(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by) select id, 'time', '${JSON.stringify(p)}'::jsonb, user_id, '${side}', now() + interval '5 hours' from operations where number = '${num}'`);

(async () => {
  const F = app('fuera-de-horario'), { tx } = app('db'), CF = app('citas-flujo'), CC = app('cierre-citas');
  const cli = persona('Rosa'), due = persona('Dora');
  const fuera = (n) => tx((c) => F.fueraDeHorario(c, n)), esta = async (n, num) => (await fuera(n)).find((x) => x.numero === num);
  try {
    console.log('Citas');
    const B = X.negocio('NEG-BELL', 'fh', due), n = B.id; semana(n, '09:00', '18:00');
    const a = X.cita(n, cli, '', { d: 3, h: 10 }), tarde = X.cita(n, cli, '', { d: 3, h: 17 }), sol = X.cita(n, cli, '', { d: 3, h: 12 }, { status: 'pending' }), otroDia = X.cita(n, cli, '', { d: 4, h: 10 });
    sql(`update operations set respond_by = now() + interval '20 hours', sent_at = now(), confirmed_at = null, answered_at = null where number = '${sol}'`);
    ok((await fuera(n)).length === 0, 'con su horario de siempre, ninguna queda fuera (la de 5 a 6 cabe justa)');
    let s = cierra(n, 3), L = await fuera(n);
    ok(L.map((x) => x.numero).sort().join() === [a, tarde, sol].sort().join(), 'día cerrado: las dos citas y la solicitud, no la del día siguiente');
    ok(L.find((x) => x.numero === sol).st === 'pend' && L.find((x) => x.numero === a).st === 'ok' && L[0].quien === 'Rosa', 'cada una con su estado y su nombre'); quita(s);
    s = cierra(n, 3, ['09:00', '17:30']); L = await fuera(n);
    ok(L.length === 1 && L[0].numero === tarde, 'ese día cierra a las 5:30: solo la de 5 a 6, porque no cabe entera'); quita(s);
    s = cierra(n, 5); propone(otroDia, 'business', { ymd: D(5), m: 600 }); let y = await esta(n, otroDia);
    ok(y?.cual === 'tuya' && y.ymd === D(5), 'su hora cabe, pero la que propuso el negocio no: se cuenta esa'); sql(`update change_proposals set side = 'customer' where operation_id = ${X.deOp(otroDia)}`);
    ok((await esta(n, otroDia))?.cual === 'suya', 'y también la que pidió la persona'); sql(`update change_proposals set status = 'declined' where operation_id = ${X.deOp(otroDia)}`); quita(s);
    const eli = X.miembro(n, 'Eli', { wk: Array.from({ length: 7 }, () => ({ on: true, a: 540, b: 780 })) }), suya = X.cita(n, cli, '', { d: 6, h: 15 }, { con: eli });
    y = await esta(n, suya); ok(!!y, 'quien tiene su propio horario (9 a 1) se mide con el suyo, no con el del negocio'); sql(`update operations set status = 'cancelled' where number = '${suya}'`);
    sql(`update businesses set closed_on = (now() at time zone '${TZ}')::date where id = '${n}'`); ok((await fuera(n)).length === 0, '«Cerrar por hoy» no toca los demás días'); sql(`update businesses set closed_on = null where id = '${n}'`);
    sql(`update businesses set temp_closed_until = now() + interval '3 days 12 hours' where id = '${n}'`); ok((await fuera(n)).length === 3, 'el cierre temporal de To’Latino también las deja fuera'); sql(`update businesses set temp_closed_until = null where id = '${n}'`);

    console.log('Guardar mirando');
    const poner = (h) => F.guardarMirando(n, h, (c) => c.query(`insert into special_hours (business_id, kind, date_from, date_to, closed, ranges) values ($1, 'own', $2::date, $2::date, true, '[]'::jsonb)`, [n, D(3)]));
    const vivo = () => sql(`select count(*) from special_hours where business_id = '${n}' and status = 'active' and date_from = '${D(3)}'`), estados = () => [a, tarde, sol].map(X.est).join(' ');
    const antes = estados(); let g = await poner(null);
    ok(!g.ok && g.lista.length === 3 && vivo() === '0', 'sin haber visto la lista no guarda, y la devuelve');
    const nueva = X.cita(n, cli, '', { d: 3, h: 14 }), g2 = await poner(g.huella);
    ok(!g2.ok && g2.lista.length === 4 && vivo() === '0', 'si entre tanto entró otra, tampoco: devuelve la lista nueva');
    const g3 = await poner(g2.huella); ok(g3.ok && g3.dentro === 4 && vivo() === '1', 'con la huella de esa lista, guarda'); ok(estados() === antes, 'y guardar no tocó ninguna reserva');
    ok((await F.guardarMirando(n, null, async () => 1)).ok, 'lo que ya estaba fuera no vuelve a frenar otro cambio');

    console.log('Aceptar una hora que ya cerró');
    let r = await CF.citaPaso(n, sol, 'confirmar', due.id); ok(!r.ok && /ya no abres/.test(r.msg.es) && X.est(sol).startsWith('pending'), 'el negocio no confirma por descuido una hora que ya cerró');
    propone(tarde, 'business', { ymd: D(3), m: 660 }); r = await CF.citaCliente(cli.id, tarde, 'aceptar'); ok(!r.ok && /ya no abre/.test(r.msg.es), 'la persona no acepta una hora que el negocio ya cerró'); sql(`update change_proposals set status = 'declined' where operation_id = ${X.deOp(tarde)}`);

    console.log('Resolver');
    const aud = async () => {};
    let P = await CC.porResolver(n); ok(P.length === 4, 'la tarea de Hoy las tiene todas');
    r = await CC.atenderIgual(n, sol, P.find((x) => x.numero === sol).clave, due.id, aud); ok(r.ok && X.est(sol).startsWith('confirmed'), '«La atiendo igual» en una solicitud: queda confirmada');
    r = await CC.atenderIgual(n, a, P.find((x) => x.numero === a).clave, due.id, aud); P = await CC.porResolver(n); ok(r.ok && P.length === 2 && !P.some((x) => [a, sol].includes(x.numero)), 'y salen de la tarea');
    ok(X.avisos(a, 'reserva_sigue') === 1 && /sigue en pie/.test(X.aviso(a, 'reserva_sigue')) && X.avisos(sol, 'reserva_sigue') === 0, `a la confirmada se le avisa que sigue en pie, y a la solicitud solo que está confirmada («${X.aviso(a, 'reserva_sigue')}»)`);
    await CC.atenderIgual(n, a, (await fuera(n)).find((x) => x.numero === a).clave, due.id, aud); ok(X.avisos(a, 'reserva_sigue') === 1, 'tocarlo otra vez no repite el aviso');
    { // Una solicitud que ya no se puede confirmar no se queda anotada como atendida: sigue en la tarea.
      const n2 = X.cita(n, cli, '', { d: 3, h: 15 }, { status: 'pending' }); sql(`update operations set respond_by = now() + interval '20 hours', sent_at = now(), confirmed_at = null, answered_at = null where number = '${n2}'`);
      const k = (await esta(n, n2)).clave; sql(`update operations set respond_by = now() - interval '1 minute' where number = '${n2}'`);
      r = await CC.atenderIgual(n, n2, k, due.id, aud); ok(!r.ok && sql(`select status <> 'pending' or not details ? 'igual' from operations where number = '${n2}'`) === 't', 'si no se pudo confirmar, no queda anotada como atendida'); sql(`update operations set status = 'cancelled' where number = '${n2}'`);
      propone(tarde, 'business', { ymd: D(4), m: 660 }); const e = await esta(n, tarde); r = await CC.atenderIgual(n, tarde, e.clave, due.id, aud); ok(e.espera && !r.ok && /Retírala/.test(r.msg.es), 'con otra hora propuesta, primero se retira'); sql(`update change_proposals set status = 'declined' where operation_id = ${X.deOp(tarde)}`); }
    s = primero(sql(`insert into special_hours (business_id, kind, date_from, date_to, closed, ranges) values ('${n}', 'vacation', '${D(2)}', '${D(5)}', true, '[]'::jsonb) returning id`));
    P = await CC.porResolver(n); ok(P.some((x) => x.numero === a), 'con otro cierre encima se vuelve a preguntar'); quita(s);
    const K = (await CC.porResolver(n)).map((x) => x.clave), R = await CC.cancelarDentro(n, K, 'Ese día no abrimos.', due.id, true, aud);
    ok(R.length === 2 && R.every((x) => x.ok) && [tarde, nueva].every((x) => X.est(x).startsWith('cancelled')) && X.avisos(tarde, 'cita_biz_cx') === 1, 'cancelar todas: las dos, cada una con su aviso');
    ok((await CC.cancelarDentro(n, K, 'Ese día no abrimos.', due.id, true, aud)).length === 0 && X.avisos(tarde, 'cita_biz_cx') === 1, 'repetir el toque no repite nada');

    console.log('Con depósito');
    const d1 = X.cita(n, cli, '', { d: 7, h: 10 }, { dep: 2000 }), d2 = X.cita(n, cli, '', { d: 7, h: 12 }); s = cierra(n, 7);
    let k = (await CC.porResolver(n)).map((x) => x.clave), z = await CC.cancelarDentro(n, k, 'Ese día no abrimos.', due.id, false, aud);
    ok(z.find((x) => x.numero === d1).ok === false && z.find((x) => x.numero === d2).ok, 'sin el permiso de Cobros: la que tiene depósito se queda con su motivo y la otra sí se cancela');
    ok((await CC.porResolver(n)).length === 1 && X.salio(d1) === '0|0', 'sigue en la tarea y no se movió dinero');
    await CC.cancelarDentro(n, k, 'Ese día no abrimos.', due.id, true, aud); ok(X.salio(d1) === '1|2000' && X.pago(d1).endsWith('2000'), 'con el permiso: vuelve completo ($20), una vez');

    console.log('El plazo que se alarga');
    const pl = X.cita(n, cli, '', { d: 9, h: 10 }, { status: 'pending' });
    sql(`update operations set respond_by = now() + interval '2 hours', sent_at = now(), answer_h = 24, confirmed_at = null, answered_at = null where number = '${pl}'`);
    const plazo = () => sql(`select extract(epoch from respond_by)::bigint || '|' || coalesce(details->>'plazoAntes', '') from operations where number = '${pl}'`), p0 = plazo().split('|')[0];
    [0, 1, 2].forEach((d) => cierra(n, d)); const [p1, dicho] = plazo().split('|');
    ok(Number(p1) > Number(p0) + 1800 && dicho === p0, 'cerrar hoy y los dos días que siguen alarga el plazo, y queda anotado el que se le había dicho');
    await CC.avisarPlazos(); ok(X.avisos(pl, 'cita_plazo') === 1 && plazo() === `${p1}|`, `un aviso con la fecha nueva («${X.aviso(pl, 'cita_plazo')}»)`);
    await CC.avisarPlazos(); ok(X.avisos(pl, 'cita_plazo') === 1, 'una sola vez');
    sql(`update operations set details = details || jsonb_build_object('plazoAntes', extract(epoch from respond_by)::bigint - 600) where number = '${pl}'`); await CC.avisarPlazos(); ok(X.avisos(pl, 'cita_plazo') === 1, 'por diez minutos no se avisa');
    sql(`update operations set respond_by = respond_by + interval '3 hours' where number = '${pl}'`); s = cierra(n, 9); await CC.avisarPlazos(); ok(X.avisos(pl, 'cita_plazo') === 1, 'si la solicitud quedó en un día cerrado, no: primero decide el negocio');

    console.log('Mesas');
    const M = X.negocio('NEG-FOOD', 'fhm', due), m = M.id; semana(m, '10:00', '23:00');
    sql(`update businesses set modules_on = '{rsv}' where id = '${m}'`);
    sql(`insert into reservation_settings (business_id, areas, periods) values ('${m}', '{"salon":{"on":true,"t":{"2":4}},"terraza":{"on":true,"t":{"2":2}}}'::jsonb, '{"cena":{"f":1050,"t":1260,"on":true},"almuerzo":{"f":720,"t":930,"on":true}}'::jsonb)`);
    const m1 = otra(m, cli, 'table', 3, 13), m2 = otra(m, cli, 'table', 3, 18), m3 = otra(m, cli, 'table', 4, 13, { det: { area: 'terraza' } });
    ok((await fuera(m)).length === 0, 'abierto, ninguna fuera');
    const bl = (d, p, ar) => primero(sql(`insert into reservation_blocks (business_id, day, period, area) values ('${m}', '${D(d)}', '${p}', '${ar}') returning id`)), abre = (id) => sql(`update reservation_blocks set removed_at = now() where id = ${id}`);
    let b1 = bl(3, 'cena', 'all'); L = await fuera(m); ok(L.length === 1 && L[0].numero === m2 && L[0].personas === 2, 'cerrar la cena: solo la de las 6'); abre(b1);
    b1 = bl(4, 'all', 'terraza'); L = await fuera(m); ok(L.length === 1 && L[0].numero === m3, 'cerrar la terraza: solo la de la terraza'); abre(b1);
    sql(`update reservation_settings set days = array[${[0, 1, 2, 3, 4, 5, 6].filter((x) => x !== dow(3)).join(',')}]::smallint[] where business_id = '${m}'`); L = await fuera(m);
    ok(L.map((x) => x.numero).sort().join() === [m1, m2].sort().join(), 'quitar ese día de las reservaciones: las dos de ese día'); sql(`update reservation_settings set days = null where business_id = '${m}'`);
    s = cierra(m, 3); ok((await fuera(m)).length === 2, 'un feriado del restaurante también'); quita(s);

    console.log('Visitas');
    const V = X.negocio('NEG-INMUEBLE', 'fhv', due), v = V.id; semana(v, '09:00', '17:00');
    const v1 = otra(v, cli, 'visit', 3, 16), v2 = otra(v, cli, 'visit', 3, 19, { what: 'visita' });
    ok((await fuera(v)).length === 0, 'la de cupo a las 7 PM no depende del horario; la cita de 4 a 5 cabe');
    semana(v, '09:00', '16:30'); L = await fuera(v); ok(L.length === 1 && L[0].numero === v1, 'si cierra a las 4:30, solo la cita sin cupo'); semana(v, '09:00', '17:00');
    s = cierra(v, 3); ok((await fuera(v)).length === 2, 'un día cerrado entero deja fuera las dos'); quita(s);
  } finally { X.limpiar(); sql(`update operations set status = 'cancelled' where number ~ '^[RD]-8' and is_test and business_id like 'cn-fh%' and status in ('pending', 'change_proposed', 'confirmed')`); }
  console.log(mal ? `\n${mal} ROJAS` : '\nTODO BIEN'); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
