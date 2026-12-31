// 24 dic · Belleza, pieza A (docs/diseno/plan/belleza-cierre.md) · Ninguna reserva queda suelta: qué deja dentro cada cambio, qué se puede decidir, y que decidir se cumple una vez.
//   Con el código de verdad contra la base: una prueba por fila de la tabla y por regla (1, 2, 3, 4, 5, 6, 7, 9, 10), y dos a la vez. Mismo patrón que fuera-de-horario.cjs.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/nada-suelto.cjs
const X = require('../lib/citas-negocio-base.cjs'), { sql, primero } = X, { cargarApp } = require('../lib/ts-servidor.cjs'), { telLibre } = require('../lib/negocio-nuevo.cjs'), ACCESO = cargarApp('apps/web/lib/acceso-db.ts');
const app = (f) => cargarApp(`apps/web/lib/${f}.ts`);
let mal = 0, vuelta = 0;
const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) mal++; };
const TZ = X.TZ, D = (d) => sql(`select ((now() at time zone '${TZ}')::date + ${d})::text`);
const persona = (nom) => ({ id: primero(sql(`insert into users (phone, first_name, phone_verified_at, home_city_id, is_test) values ('+1${telLibre()}', '${nom}', now(), 'hzl', true) returning id`)) });
const quien = (num) => X.op(num, `coalesce(member_id::text, '')`), hora = (num) => X.op(num, `to_char(scheduled_at at time zone '${TZ}', 'YYYY-MM-DD HH24:MI')`);
const solicita = (num) => sql(`update operations set respond_by = now() + interval '20 hours', sent_at = now(), confirmed_at = null, answered_at = null where number = '${num}'`);
const nums = (L) => L.map((x) => x.numero).sort().join(), de = (L, num) => L.find((x) => x.numero === num);

(async () => {
  const F = app('fuera-de-horario'), CC = app('cierre-citas'), CF = app('citas-flujo'), CN = app('citas-negocio'), ES = app('equipo-salida'), P = app('panel'), { tx } = app('db');
  const cli = persona('Rosa'), due = persona('Dora'), aud = async () => {};
  const cambia = (n, q, a = []) => F.guardarMirando(n, async (c) => { await ACCESO.ponerAcceso(c, { sistema: 'prueba' }); return c.query(q, [n, ...a]); }) /* como quien suspende o cierra: dice quién pide (la pausa de los pagos) */, hoy = (n) => CC.porResolver(n);
  const decide = (n, D1, mot = 'No podemos atenderte ese día.', pay = true) => CC.decidir(n, D1, mot, due.id, pay, aud);
  try {
    console.log('Quitar a alguien (dos tiempos)');
    const B = X.negocio('NEG-BELL', 'ns', due), n = B.id, it = X.servicio(n, null, 4000), ana = X.miembro(n, 'Ana Sol'), eva = X.miembro(n, 'Eva Mar'), luz = X.miembro(n, 'Luz Paz'); X.hace(it, ana, eva);
    const c1 = X.cita(n, cli, '', { d: 3, h: 10 }, { con: ana, svc: it }), c2 = X.cita(n, cli, '', { d: 3, h: 12 }, { con: ana, svc: it, status: 'pending' }), c3 = X.cita(n, cli, '', { d: 4, h: 10 }, { con: ana, svc: it, dep: 2000 }), ajena = X.cita(n, cli, '', { d: 3, h: 16 }, { con: eva, svc: it }); solicita(c2);
    let g = await F.guardarMirando(n, (c) => ES.empezarSalida(c, ana, due.id)); await ES.terminarSalidas(n);
    const miembro = (m) => sql(`select status || '|' || takes_bookings || '|' || (leaving is not null) || '|' || cardinality(panel_access) from business_members where id = '${m}'`);
    ok(nums(g.dentro) === [c1, c2, c3].sort().join() && g.dentro.every((x) => x.tipo === 'ida'), 'guarda y devuelve sus tres citas, no la de otra persona');
    ok(miembro(ana) === 'active|false|true|0', 'deja de recibir y pierde su acceso al momento, y sigue en el equipo mientras le queden citas');
    let L = (await CC.listaCompleta(n, await hoy(n), true)).lista;
    ok(de(L, c1).aQuien.map((p) => p.id).join() === eva && de(L, c1).salidas.join() === 'pasar,mover,cancelar', 'se puede pasar solo a quien hace el servicio; atenderla igual, no');
    ok((await CF.citaPaso(n, c2, 'confirmar', due.id, async (c) => { const f = await F.frenoPersona(c, n, c2); if (f) throw new CC.Freno(f); }).catch(CC.alFreno)).ok === false && X.est(c2).startsWith('pending'), 'una solicitud no se confirma a nombre de quien ya no está');
    let r = await decide(n, [{ clave: de(L, c1).clave, que: 'pasar', a: luz }]); ok(!r[0].ok && quien(c1) === ana, 'a quien no hace el servicio, no');
    L = (await CC.listaCompleta(n, await hoy(n), true)).lista; ok(!!de(L, c1).error, 'la que no se pudo sigue en Hoy con su motivo');
    const antes = hora(c1); r = await decide(n, [{ clave: de(L, c1).clave, que: 'pasar', a: eva }, { clave: de(L, c2).clave, que: 'pasar', a: eva }]);
    ok(r.every((x) => x.ok) && quien(c1) === eva && quien(c2) === eva && hora(c1) === antes && X.est(c2).startsWith('pending'), 'la confirmada y la solicitud pasan, a su misma hora; la solicitud sigue sin contestar');
    ok(X.avisos(c1, 'cita_pasada_libre') === 1 && /Eva/.test(X.aviso(c1, 'cita_pasada_libre')), `el cliente recibe el nombre y que puede cancelar gratis («${X.aviso(c1, 'cita_pasada_libre')}»)`);
    ok((await CC.cancelarDentro(n, [de(L, c1).clave], 'No podemos.', due.id, true, aud)).every((x) => !x.ok) && X.est(c1).startsWith('confirmed'), 'repetir sobre la que ya se resolvió no hace nada');
    ok(miembro(ana).startsWith('active'), 'con una todavía por decidir, sigue en el equipo');
    r = await decide(n, [{ clave: de(L, c3).clave, que: 'cancelar' }], 'No podemos atenderte.', false); ok(!r[0].ok && X.salio(c3) === '0|0', 'sin el permiso de Cobros, la del depósito no se cancela');
    const dos = await Promise.all([decide(n, [{ clave: de(L, c3).clave, que: 'cancelar' }]), decide(n, [{ clave: de(L, c3).clave, que: 'cancelar' }])]);
    ok(X.est(c3).startsWith('cancelled') && X.salio(c3) === '1|2000' && X.avisos(c3, 'cita_biz_cx') === 1 && dos.flat().filter((x) => x.ok).length >= 1, 'dos a la vez: una cancelación, una devolución y un aviso');
    await ES.terminarSalidas(n); ok(miembro(ana).startsWith('removed'), 'al decidir la última, sale del equipo');
    g = await F.guardarMirando(n, (c) => ES.empezarSalida(c, luz, due.id)); await ES.terminarSalidas(n); ok(g.dentro.length === 0 && miembro(luz).startsWith('removed'), 'quien no tenía citas sale en el momento');

    console.log('Cancelar gratis la que se pasó');
    const gr = X.cita(n, cli, '', X.sinCruzar(60), { con: eva, svc: it, dep: 1000 }), DU = B.dueno; X.hace(it, DU); r = await CN.pasarCita(n, gr, DU, due.id); ok(r.ok, 'pasar una de dentro de una hora');
    r = await CF.citaCliente(cli.id, gr, 'cancelar', undefined, 'user', 0); ok(r.ok && X.salio(gr) === '1|1000', 'la persona la cancela a última hora y le vuelve todo');

    console.log('Las de antes, a nombre de quien ya no está');
    const vieja = X.miembro(n, 'Vera Ida'), v1 = X.cita(n, cli, '', { d: 5, h: 11 }, { con: vieja, svc: it }); sql(`update business_members set status = 'removed' where id = '${vieja}'`);
    ok(quien(v1) === '' && sql(`select count(*) from cita_relevos where de_member = '${vieja}'`) === '1', 'hoy, al salir, su cita queda por asignar');
    sql(`delete from cita_relevos where de_member = '${vieja}'`); sql(`set session_replication_role = replica; update operations set member_id = '${vieja}' where number = '${v1}'`); // como quedaban antes de la 1245
    L = await hoy(n); ok(de(L, v1)?.tipo === 'ida', 'salen en Hoy aunque nadie las anotara, y el horario del negocio no las da por buenas');
    r = await decide(n, [{ clave: de(L, v1).clave, que: 'pasar', a: eva }]); ok(r[0].ok && !de(await hoy(n), v1), 'pasada, sale de Hoy');

    console.log('Servicios');
    const s2 = X.servicio(n, null, 5000), s3 = X.servicio(n, null, 6000), x2 = X.cita(n, cli, '', { d: 6, h: 10 }, { con: eva, svc: s2 }), x3 = X.cita(n, cli, '', { d: 6, h: 13 }, { con: eva, svc: s3 });
    g = await cambia(n, `update items set sell = false where business_id = $1 and id = $2`, [s2]); ok(nums(g.dentro) === x2 && g.dentro[0].tipo === 'oculto', 'ocultar un servicio: solo las suyas');
    g = await cambia(n, `update items set sell = false where business_id = $1 and id = $2`, [s2]); ok(g.dentro.length === 0, 'guardar lo mismo otra vez no vuelve a preguntar');
    L = await hoy(n); r = await decide(n, [{ clave: de(L, x2).clave, que: 'igual' }]); ok(r[0].ok && !de(await hoy(n), x2) && X.est(x2).startsWith('confirmed'), '«La atiendo igual»: sale de Hoy y la cita no cambia');
    g = await cambia(n, `update items set removed_at = now() where business_id = $1 and id = $2`, [s3]); L = await CC.listaCompleta(n, await hoy(n), true); ok(nums(g.dentro) === x3 && !de(L.lista, x3).salidas.includes('igual'), 'quitarlo: las suyas, sin «la atiendo igual»');
    r = await decide(n, [{ clave: de(L.lista, x3).clave, que: 'cancelar' }]); ok(r[0].ok && X.est(x3).startsWith('cancelled'), 'cancelar y avisar');
    const x4 = X.cita(n, cli, '', { d: 7, h: 10 }, { con: eva, svc: it }); g = await F.guardarMirando(n, (c) => c.query(`delete from staff_services where item_id = $1 and member_id = $2`, [it, eva])); ok(de(g.dentro, x4)?.tipo === 'nohace', 'quitarle un servicio a alguien: sus citas de ese servicio'); X.hace(it, eva);

    console.log('Dejar de recibir, y proponer otra hora con otra persona');
    const N = X.negocio('NEG-BELL', 'ns2', due), m = N.id, i2 = X.servicio(m, null, 4000), paz = X.miembro(m, 'Paz Rey'), sol = X.miembro(m, 'Sol Rey'); X.hace(i2, paz, sol);
    const p1 = X.cita(m, cli, '', { d: 3, h: 10 }, { con: paz, svc: i2 }), p2 = X.cita(m, cli, '', { d: 3, h: 10 }, { con: paz, svc: i2, status: 'pending' }); solicita(p2);
    g = await cambia(m, `update business_members set takes_bookings = false where business_id = $1 and id = $2`, [paz]); ok(nums(g.dentro) === [p1, p2].sort().join() && g.dentro.every((x) => x.tipo === 'norecibe'), 'dejar de recibir: sus citas');
    let V = await CC.proponerTodas(m, g.dentro.map((x) => x.clave), true);
    ok(V.length === 2 && V.every((x) => x.hora && x.con === 'Sol') && new Set(V.map((x) => `${x.hora.ymd} ${x.hora.m}`)).size === 2 && V.every((x) => x.hora.ymd > D(3) || x.hora.m > 600), 'la vista previa: la primera hora de cada una, desde la suya, con quien sí puede y sin repetirla');
    ok(X.abiertas(p1) === '0' && X.est(p2).startsWith('pending'), 'y mirar no propone nada');
    r = await decide(m, V.map((x) => ({ clave: x.clave, que: 'mover', hora: x.hora }))); ok(r.every((x) => x.ok) && X.abiertas(p1) === '1' && X.est(p2).startsWith('change_proposed'), 'al confirmar se mandan las dos');
    L = await hoy(m); ok(!de(L, p1) || de(L, p1).espera, 'mientras espera la respuesta no pide otra decisión');
    sql(`update business_members set same_as_business_hours = false, weekly_schedule = null where id = '${paz}'`); // Paz ya no tiene ni horario: al aceptar cuenta el de Sol, que es con quien se propuso
    r = await CF.citaCliente(cli.id, p1, 'aceptar'); ok(r.ok && quien(p1) === sol && !de(await hoy(m), p1), 'la persona acepta: cambian la hora y quien atiende');
    r = await CF.citaCliente(cli.id, p2, 'aceptar'); ok(r.ok && quien(p2) === sol && X.est(p2).startsWith('confirmed'), 'la solicitud también');
    sql(`update business_members set takes_bookings = true where id = '${paz}'`); const p3 = X.cita(m, cli, '', { d: 5, h: 10 }, { con: paz, svc: i2 }); g = await cambia(m, `update business_members set takes_bookings = false where business_id = $1 and id = $2`, [paz]);
    V = await CC.proponerTodas(m, [g.dentro[0].clave], true); await decide(m, [{ clave: V[0].clave, que: 'mover', hora: V[0].hora }]); await CF.citaCliente(cli.id, p3, 'nogracias'); L = await hoy(m);
    ok(quien(p3) === paz && de(L, p3) && !de(L, p3).espera, 'si no la acepta, vuelve a pedir una decisión');

    console.log('Módulos, modelo y To’Latino');
    const M = X.negocio('NEG-BELL', 'ns3', due), k = M.id, q1 = X.cita(k, cli, '', { d: 3, h: 10 }), q2 = X.cita(k, cli, '', { d: 4, h: 10 });
    g = await cambia(k, `update businesses set modules_on = array_remove(modules_on, 'citas') where id = $1`); ok(nums(g.dentro) === [q1, q2].sort().join() && CC.salidasDe(g.dentro[0], true).join() === 'igual,cancelar', 'apagar Citas: todas, se atienden igual o se cancelan');
    sql(`update businesses set modules_on = '{}' where id = '${k}'`); ok((await P.primeraSeccion({ negocio: { id: k }, partes: ['ord'] })) === '/hoy', 'con algo vivo, Hoy sigue a mano aunque todo esté apagado');
    r = await decide(k, g.dentro.map((x) => ({ clave: x.clave, que: 'igual' }))); ok(r.every((x) => x.ok) && (await hoy(k)).length === 0, 'las atiende igual');
    g = await cambia(k, `update businesses set modules_off = jsonb_build_object('citas', jsonb_build_object('reason', 'Revisión', 'at', now())) where id = $1`); ok(g.dentro.length === 2 && g.dentro[0].tipo === 'pausa', 'To’Latino pausa el módulo: todas, por decidir en Hoy');
    ok((await F.guardarMirando(k, (c) => c.query(`update businesses set modules_off = jsonb_build_object('svc', jsonb_build_object('reason', 'Pausa por revisión de To''Latino (H-1): posible estafa.')) where id = $1`, [k]))).dentro.length === 0, 'la pausa por posible estafa sigue su propio camino');
    sql(`update businesses set modules_off = '{}' where id = '${k}'`);
    g = await cambia(k, `update businesses set svc_model = 'chair' where id = $1`); ok(g.dentro.length === 2 && g.dentro[0].tipo === 'modelo', 'cambiar cómo trabaja el equipo: todas');
    g = await cambia(k, `update businesses set status = 'suspended', status_at = now() where id = $1`); ok(g.dentro.length === 2 && g.dentro[0].tipo === 'cerrado', 'suspenderlo: todas');
    r = await decide(k, g.dentro.map((x) => ({ clave: x.clave, que: 'cancelar' }))); ok(r.every((x) => x.ok) && [q1, q2].every((x) => X.est(x).startsWith('cancelled')), 'y se cancelan todas aunque el negocio ya no esté a la vista');

    console.log('Lo que se corta, y el recordatorio');
    const R = X.negocio('NEG-BELL', 'ns4', due), z = R.id, z1 = X.cita(z, cli, '', { d: 3, h: 10 }); g = await cambia(z, `update businesses set modules_on = '{svc}' where id = $1`);
    sql(`update booking_decisions set what = 'cancelar', reason = 'No podemos atenderte.', by_user = '${due.id}', can_pay = true, tries = 1, decided_at = now(), next_at = now() - interval '1 minute' where operation_id = ${X.deOp(z1)}`);
    await CC.barrerDecisiones(); ok(X.est(z1).startsWith('cancelled') && X.avisos(z1, 'cita_biz_cx') === 1, 'una decisión cortada a la mitad la termina el barrido'); await CC.barrerDecisiones(); ok(X.avisos(z1, 'cita_biz_cx') === 1, 'y no la repite');
    { // S-118 · A quien canceló le quitan Cobros antes de que se cumpla: no se devuelve nada y vuelve a quien pueda
      const enc = persona('Encargada'), mE = X.miembro(z, 'Encargada', { uid: enc.id }), da = (p) => sql(`update business_members set panel_access = '${p}' where id = '${mE}'`), aviso = () => +sql(`select count(*) from notifications where user_id = '${due.id}' and tpl = 'biz_por_decidir'`);
      sql(`update businesses set modules_on = '{svc,citas}' where id = '${z}'`); const zp = [3, 4, 5].map((d) => X.cita(z, cli, '', { d, h: 15 }, { dep: 2000 })), pago = (q) => sql(`select status || '|' || refunded_cents from payments where operation_id = ${X.deOp(q)}`); await cambia(z, `update businesses set modules_on = '{svc}' where id = $1`);
      const cortada = (q) => sql(`update booking_decisions set what = 'cancelar', reason = 'No podemos atenderte.', by_user = '${enc.id}', can_pay = true, tries = 1, decided_at = now(), next_at = now() - interval '1 minute' where operation_id = ${X.deOp(q)}`);
      da('{ord,pay}'); cortada(zp[0]); await CC.barrerDecisiones(); ok(X.est(zp[0]).startsWith('cancelled'), 'con Cobros todavía, el barrido la termina');
      da('{ord}'); const antes = pago(zp[1]), n0 = aviso(); cortada(zp[1]); await CC.barrerDecisiones(); ok(X.est(zp[1]).startsWith('confirmed') && pago(zp[1]) === antes && X.avisos(zp[1], 'cita_biz_cx') === 0, `sin Cobros ya: ni se cancela ni se devuelve (${pago(zp[1])})`);
      ok(aviso() === n0 + 1 && /permiso de Cobros/.test(de(await hoy(z), zp[1])?.error?.es ?? ''), 'vuelve a Hoy con el motivo, y la dueña recibe el aviso'); await CC.barrerDecisiones(); ok(aviso() === n0 + 1, 'una sola vez');
      da('{ord,pay}'); sql(`update users set status = 'suspended', status_until = null where id = '${enc.id}'`); cortada(zp[2]); await CC.barrerDecisiones(); ok(X.est(zp[2]).startsWith('confirmed'), 'con la cuenta suspendida, tampoco');
      r = await decide(z, zp.slice(1).map((q) => ({ clave: sql(`select clave from booking_decisions where operation_id = ${X.deOp(q)}`), que: 'cancelar' }))); ok(r.every((x) => x.ok) && zp.slice(1).every((q) => X.est(q).startsWith('cancelled')), 'y la dueña las cancela cuando decide'); }
    const z2 = X.cita(z, cli, '', X.sinCruzar(20 * 60)); sql(`insert into special_hours (business_id, kind, date_from, date_to, closed, ranges) select '${z}', 'own', (scheduled_at at time zone '${TZ}')::date, (scheduled_at at time zone '${TZ}')::date, true, '[]'::jsonb from operations where number = '${z2}'`);
    const barre = async () => { const real = Date.now, a = real() + 61_000 * ++vuelta; Date.now = () => a; try { await CF.vencerCitas({}); } finally { Date.now = real; } }; // los recordatorios salen como mucho una vez por minuto
    await barre(); ok(X.avisos(z2, 'cita_rec') === 0 && X.op(z2, `details ? 'rec24'`) === 'f', 'la cita de un día cerrado no recibe su recordatorio');
    L = await hoy(z); r = await decide(z, [{ clave: de(L, z2).clave, que: 'igual' }]); await barre(); ok(r[0].ok && X.avisos(z2, 'cita_rec') === 1, 'con «La atiendo igual», sí');
    const z3 = X.cita(z, cli, '', { d: 6, h: 10 }); sql(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status) values ('H-' || (90000000 + ${X.deOp(z3)}), ${X.deOp(z3)}, '${z}', 'hzl', '${cli.id}', 'otro', 'open')`);
    g = await cambia(z, `update businesses set modules_off = jsonb_build_object('citas', jsonb_build_object('reason', 'Revisión', 'at', now())) where id = $1`); ok(de(g.dentro, z3)?.reclamo && CC.salidasDe(de(g.dentro, z3), true).length === 0, 'con una ayuda abierta no se decide aquí, y no frena el cambio');
    void tx;
  } finally { sql(`update help_requests set status = 'resolved' where business_id like 'cn-ns%' and status = 'open'`); X.limpiar(); }
  console.log(mal ? `\n${mal} ROJAS` : '\nTODO BIEN'); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
