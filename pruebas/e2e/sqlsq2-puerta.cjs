// 2.ª tanda de «Consultas que ninguna prueba ejecuta» (30 nov, Sonnet) · lib/puerta-equipo.ts (porteros del negocio y el lado del panel de la puerta): las 9 consultas
// que ninguna prueba ejecutaba (la medida de pruebas/lib/consultas-medir.cjs), por el camino REAL de cada acción (pruebas/lib/panel-acciones.cjs: sesión real,
// accesoPanel(«evt») y yo() de verdad; sin servidor) y su EFECTO en la base:
//   1. Asignar un portero («todos tus eventos»; sumar un evento a uno de «solo algunos»: ya con cuenta, el aviso «Tienes una puerta» sale al portero) y quitarle un evento
//      (el último y el de «todos» se rechazan).
//   2. El portero acepta con su cuenta y el MISMO teléfono (puertaAceptar) y sale del equipo (puertaSalirEquipo): queda «removed» con motivo «salió»; otra salida se rechaza.
//   3. El modo puerta del panel abre una sesión, el panel la cierra (evtPuertaCerrarSesion) y una incidencia abierta se cierra con su nota (evtIncidenciaCerrar).
//   4. Permisos: sin sesión, de otro sitio, sin la parte «evt», el dueño de otro negocio (con el id de este y por el suyo) y un portero de otro negocio: nada cambia, y siempre sobre algo que con acceso sí cambiaría.
// Precondiciones propias (corre dos veces seguidas): su dueño, su negocio, sus dos eventos y su equipo nuevos en cada corrida; al salir se cierra lo abierto.
// Uso: node pruebas/e2e/sqlsq2-puerta.cjs   (la base y DATABASE_URL, como las demás: $PRUEBAS_SECRETOS). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/sq2-comun.cjs › ok) y el total al final.
const { arnes } = require('../lib/sq2-comun.cjs');

(async () => {
  const H = arnes(), { P, q1, db, ok, igual, noOk, noMsg, sinAcceso, n1 } = H;
  const Pz = P.accion('app/panel/acciones-puerta'), Pu = P.accion('app/(puerta)/puerta/acciones');
  const ev = [];
  try {
    const dueno = await H.persona('Duena'), otro = await H.persona('Otro'), sinEvt = await H.persona('SinEvt'), p1 = await H.persona('Portera'), p2 = await H.persona('Portero');
    const N = await H.negocio('NEG-NOCHE', dueno), B = N.id, N2 = await H.negocio('NEG-NOCHE', otro), B2 = N2.id;
    await P.equipoCon(B, sinEvt, ['cat'], 'Sin evt');
    const tel = async (u) => (await q1(`select phone from users where id = $1::uuid`, [u])).phone;
    // Dos eventos en vivo que empezaron hace dos horas (la ventana de la puerta está abierta) y uno del otro negocio.
    const ini = (await q1(`select greatest(0, (extract(hour from now() at time zone 'America/New_York') * 60 + extract(minute from now() at time zone 'America/New_York'))::int - 120) as m`)).m;
    const evento = async (b, quien, nombre) => {
      const e = (await q1(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, rsvp_capacity, party_max, kind, span_days, day_cap)
        values ('', 'hzl', $1, 'noche', $2::jsonb, (now() at time zone 'America/New_York')::date, $4::int, least(1439, $4::int + 720), 'free', 'live', now(), now(), $3, 0, $3, 0, '[]'::jsonb, '[]'::jsonb, 0, 1, 'single', 1, 0) returning id::text`,
        [b, JSON.stringify({ es: `${nombre} [sq2 ${H.hex(3)}]`, en: `${nombre} EN` }), quien, ini])).id;
      await q1(`select evt_sincronizar_fechas($1::bigint) as x`, [e]);
      ev.push(e);
      return { id: e, fecha: (await q1(`select id::text from event_dates where event_id = $1::bigint order by starts_at limit 1`, [e])).id };
    };
    const E1 = await evento(B, dueno, 'Noche uno'), E2 = await evento(B, dueno, 'Noche dos'), EO = await evento(B2, otro, 'Noche ajena');
    const por = async (id) => q1(`select scope, event_ids::text[] as ids, status, user_id::text as uid, invite_code, removed_reason from door_staff where id = $1::bigint`, [id]);
    await P.sesion(dueno);

    console.log('1 · Asignar y desasignar porteros');
    const i1 = await Pz.evtPorteroInvitar(B, 'Portera Uno', await tel(p1), E1.id);
    ok(i1.ok && i1.codigo, 'invitar a la portera solo para el evento uno');
    const i2 = await Pz.evtPorteroInvitar(B, 'Portero Dos', await tel(p2), null);
    ok(i2.ok && i2.codigo, 'invitar al portero para todos tus eventos');
    const d1 = (await q1(`select id::text from door_staff where business_id = $1 and invite_code = $2`, [B, i1.codigo])).id, d2 = (await q1(`select id::text from door_staff where business_id = $1 and invite_code = $2`, [B, i2.codigo])).id;
    igual(await por(d1).then((x) => [x.scope, x.ids, x.status]), ['events', [E1.id], 'invited'], 'la portera nace «solo este evento», invitada');
    // Sumarle el evento dos a la portera invitada (todavía sin cuenta: sin aviso) …
    ok((await Pz.evtPorteroAsignar(B, d1, E2.id)).ok, 'asignar a la portera también al evento dos');
    igual((await por(d1)).ids, [E1.id, E2.id], 'su lista de eventos suma el dos (event_ids)');
    ok((await Pz.evtPorteroAsignar(B, d1, E2.id)).ok && (await por(d1)).ids.length === 2, 'asignar el mismo evento otra vez no lo repite');
    noOk(await Pz.evtPorteroAsignar(B, d1, EO.id), 'un evento de otro negocio no se puede asignar');
    igual((await por(d1)).ids, [E1.id, E2.id], 'y no cambió nada');
    noOk(await Pz.evtPorteroAsignar(B, '999999999', E1.id), 'asignar a un portero que no existe');
    // … y «todos tus eventos»: scope all y lista vacía.
    ok((await Pz.evtPorteroAsignar(B, d1, null)).ok, 'poner a la portera en «todos tus eventos»');
    igual(await por(d1).then((x) => [x.scope, x.ids]), ['all', []], 'queda scope «all» y sin lista de eventos');
    noOk(await Pz.evtPorteroDesasignar(B, d1, E1.id), 'quitarle un evento a quien escanea en todos se rechaza');
    // Un portero de «solo algunos» que ya tiene cuenta: asignarle otro evento le manda «Tienes una puerta».
    await P.sinSesion();
    await P.sesion(p2);
    const ac = await Pu.puertaAceptar(i2.codigo);
    ok(ac.ok, 'el portero acepta con SU cuenta y el mismo teléfono');
    igual(await por(d2).then((x) => [x.status, x.uid === p2, x.invite_code]), ['active', true, null], 'queda activo, con su cuenta y sin código vivo');
    await P.sinSesion();
    await P.sesion(dueno);
    const i3 = await Pz.evtPorteroInvitar(B, 'Portera Tres', await tel(sinEvt), E1.id);
    const d3 = (await q1(`select id::text from door_staff where business_id = $1 and invite_code = $2`, [B, i3.codigo])).id;
    // Activa a la tercera por la base (como si hubiera aceptado) para que el aviso salga: una cuenta propia y su teléfono.
    const u3 = sinEvt;
    await db.query(`update door_staff set user_id = $2::uuid, status = 'active', invite_code = null, accepted_at = now() where id = $1::bigint`, [d3, u3]);
    const av0 = await n1(`select count(*)::int as n from notifications where user_id = $1::uuid`, [u3]);
    ok((await Pz.evtPorteroAsignar(B, d3, E2.id)).ok, 'asignar el evento dos a una portera ya activa');
    igual((await por(d3)).ids, [E1.id, E2.id], 'su lista suma el dos');
    ok(await n1(`select count(*)::int as n from notifications where user_id = $1::uuid`, [u3]) === av0 + 1, 'y le llega el aviso «Tienes una puerta» (una notificación nueva)');
    // Quitar un evento (la lista baja) y el último se rechaza.
    ok((await Pz.evtPorteroDesasignar(B, d3, E2.id)).ok, 'quitarle el evento dos');
    igual((await por(d3)).ids, [E1.id], 'queda solo el uno');
    noOk(await Pz.evtPorteroDesasignar(B, d3, E1.id), 'su único evento no se quita (se quita al portero)');
    noOk(await Pz.evtPorteroDesasignar(B, '999999999', E1.id), 'quitar de un portero que no existe');
    igual((await por(d3)).ids, [E1.id], 'sigue con su evento');
    ok(await n1(`select count(*)::int as n from audit_entries where target_id = $1 and action in ('puerta.asignar', 'puerta.desasignar')`, [B]) >= 4, 'la auditoría anota cada asignación y desasignación');

    console.log('2 · El portero sale del equipo');
    await P.sinSesion();
    await P.sesion(p2);
    noMsg(await Pu.puertaSalirEquipo('999999999'), 'salir de un equipo que no existe');
    ok((await Pu.puertaSalirEquipo(d2)).ok, 'el portero sale del equipo del negocio');
    igual(await por(d2).then((x) => [x.status, x.removed_reason, x.invite_code]), ['removed', 'salió', null], 'queda «removed» con motivo «salió» (nada se borra)');
    noMsg(await Pu.puertaSalirEquipo(d2), 'salir otra vez: ya no está en ese equipo');
    await P.sinSesion();
    await P.sesion(otro);
    noMsg(await Pu.puertaSalirEquipo(d3), 'alguien que no es ese portero no lo puede sacar del equipo');
    igual((await por(d3)).status, 'active', 'la portera de otro equipo sigue activa');

    console.log('3 · El modo puerta del panel: cerrar su sesión y cerrar una incidencia');
    await P.sinSesion();
    await P.sesion(dueno);
    const ab = await Pz.evtPuertaAbrir(B, E1.fecha, 'Principal');
    ok(ab.ok && ab.sesion, 'el dueño abre su modo puerta (una sesión viva)');
    igual(await q1(`select ended_at is null as viva, member_user_id = $2::uuid as mia from door_sessions where id = $1::bigint`, [ab.sesion, dueno]), { viva: true, mia: true }, 'la sesión es del dueño y está abierta');
    noOk(await Pz.evtPuertaCerrarSesion(B, '999999999'), 'cerrar una sesión que no existe');
    ok((await Pz.evtPuertaCerrarSesion(B, ab.sesion)).ok, 'el panel cierra la sesión');
    igual(await q1(`select ended_at is not null as cerrada, ended_by from door_sessions where id = $1::bigint`, [ab.sesion]), { cerrada: true, ended_by: 'business' }, 'queda cerrada «por el negocio»');
    noOk(await Pz.evtPuertaCerrarSesion(B, ab.sesion), 'cerrarla otra vez: ya está cerrada');
    // Una incidencia (la deja la puerta): se cierra con su nota.
    const inc = (await q1(`insert into door_incidents (event_date_id, kind, note, by_user) values ($1::bigint, 'otro', 'Prueba sq2', $2::uuid) returning id::text`, [E1.fecha, dueno])).id;
    igual(await q1(`select status, business_id from door_incidents where id = $1::bigint`, [inc]), { status: 'open', business_id: B }, 'la incidencia nace abierta y es de este negocio');
    noOk(await Pz.evtIncidenciaCerrar(B, 'abc', 'x'), 'una incidencia con un número que no es');
    ok((await Pz.evtIncidenciaCerrar(B, inc, '  Se resolvió en la puerta  ')).ok, 'cerrar la incidencia con su nota');
    igual(await q1(`select status, closed_by::text, closed_note from door_incidents where id = $1::bigint`, [inc]), { status: 'closed', closed_by: dueno, closed_note: 'Se resolvió en la puerta' }, 'queda cerrada por quien la cerró, con la nota sin espacios de más');
    noOk(await Pz.evtIncidenciaCerrar(B, inc, 'otra vez'), 'cerrarla otra vez: ya se cerró');
    igual((await q1(`select closed_note from door_incidents where id = $1::bigint`, [inc])).closed_note, 'Se resolvió en la puerta', 'la nota de cierre no cambió');
    const inc2 = (await q1(`insert into door_incidents (event_date_id, kind, note, by_user) values ($1::bigint, 'otro', 'Prueba sq2 dos', $2::uuid) returning id::text`, [E1.fecha, dueno])).id;
    ok((await Pz.evtIncidenciaCerrar(B, inc2, '')).ok, 'cerrarla sin nota también vale');
    igual((await q1(`select closed_note from door_incidents where id = $1::bigint`, [inc2])).closed_note, null, 'sin nota queda vacía (null)');
    const inc3 = (await q1(`insert into door_incidents (event_date_id, kind, note, by_user) values ($1::bigint, 'otro', 'Prueba sq2 tres', $2::uuid) returning id::text`, [E1.fecha, dueno])).id;
    console.log('4 · Permisos (cada rechazo, sobre algo que CON acceso sí cambiaría)');
    // Objetos vivos de este negocio: una sesión de puerta abierta, un portero «solo uno» (asignarle el dos lo cambiaría), uno con dos eventos (quitarle el dos lo cambiaría) y una incidencia abierta.
    await P.sinSesion(); await P.sesion(dueno);
    const ab2 = await Pz.evtPuertaAbrir(B, E1.fecha, 'Segunda');
    ok(ab2.ok && ab2.sesion, 'el dueño abre otra sesión de puerta (viva) para las pruebas de permisos');
    const j4 = await Pz.evtPorteroInvitar(B, 'Portero Cuatro', await tel(await H.persona('Cuatro')), E1.id), j5 = await Pz.evtPorteroInvitar(B, 'Portero Cinco', await tel(await H.persona('Cinco')), E1.id);
    const d4 = (await q1(`select id::text from door_staff where business_id = $1 and invite_code = $2`, [B, j4.codigo])).id, d5 = (await q1(`select id::text from door_staff where business_id = $1 and invite_code = $2`, [B, j5.codigo])).id;
    ok((await Pz.evtPorteroAsignar(B, d5, E2.id)).ok, 'el quinto queda con dos eventos');
    const inc4 = (await q1(`insert into door_incidents (event_date_id, kind, note, by_user) values ($1::bigint, 'otro', 'Prueba sq2 cuatro', $2::uuid) returning id::text`, [E1.fecha, dueno])).id;
    const foto = async () => JSON.stringify([(await por(d4)).ids, (await por(d5)).ids, (await q1(`select ended_at is null as viva from door_sessions where id = $1::bigint`, [ab2.sesion])).viva, (await q1(`select status from door_incidents where id = $1::bigint`, [inc4])).status]);
    const antes = await foto();
    igual(JSON.parse(antes), [[E1.id], [E1.id, E2.id], true, 'open'], 'punto de partida: d4 solo el uno, d5 con dos, sesión viva, incidencia abierta');
    const intentos = async (m) => {
      sinAcceso(await Pz.evtPorteroAsignar(B, d4, E2.id), `${m}: no asigna`);
      sinAcceso(await Pz.evtPorteroDesasignar(B, d5, E2.id), `${m}: no quita un evento`);
      sinAcceso(await Pz.evtPuertaCerrarSesion(B, ab2.sesion), `${m}: no cierra la puerta`);
      sinAcceso(await Pz.evtIncidenciaCerrar(B, inc4, 'x'), `${m}: no cierra la incidencia`);
      sinAcceso(await Pz.evtPuertaRevocar(B, ab2.sesion), `${m}: no revoca el teléfono`);
      igual(await foto(), antes, `${m}: nada cambió`);
    };
    await P.sinSesion(); await intentos('sin sesión');
    await P.sesion(sinEvt); await intentos('el equipo sin la parte «evt»');
    await P.sinSesion(); await P.sesion(otro); await intentos('el dueño de otro negocio, con el id de este');
    P.otroOrigen(true); await P.sinSesion(); await P.sesion(dueno); await intentos('una petición de otro sitio'); P.otroOrigen(false);
    // El dueño de OTRO negocio entrando por SU negocio (tiene acceso) con ids de este: lo único que frena es el filtro «business_id» de cada consulta.
    await P.sinSesion(); await P.sesion(otro);
    noOk(await Pz.evtPorteroAsignar(B2, d4, E2.id), 'por su negocio, no asigna a un portero de este (ni con un evento suyo)');
    noOk(await Pz.evtPorteroAsignar(B2, d4, EO.id), 'ni con el evento de él');
    noOk(await Pz.evtPorteroDesasignar(B2, d5, E2.id), 'ni le quita un evento');
    noOk(await Pz.evtPuertaCerrarSesion(B2, ab2.sesion), 'ni cierra su sesión de puerta');
    noOk(await Pz.evtPuertaRevocar(B2, ab2.sesion), 'ni le revoca el teléfono');
    noOk(await Pz.evtIncidenciaCerrar(B2, inc4, 'x'), 'ni cierra su incidencia');
    noOk(await Pz.evtPorteroQuitar(B2, d4, 'sin permiso'), 'ni lo quita');
    igual(await foto(), antes, 'nada de este negocio cambió');
    igual((await por(d4)).status, 'invited', 'y el portero sigue invitado');
    // Un portero de OTRO negocio (con su cuenta) no saca del equipo a uno de este.
    const iO = await Pz.evtPorteroInvitar(B2, 'Portero Ajeno', await tel(p1), null);
    ok(iO.ok, 'el otro dueño invita a un portero suyo');
    await P.sinSesion(); await P.sesion(p1);
    ok((await Pu.puertaAceptar(iO.codigo)).ok, 'el portero del otro negocio acepta con su cuenta');
    noMsg(await Pu.puertaSalirEquipo(d3), 'ese portero no saca del equipo a la portera de este negocio');
    igual((await por(d3)).status, 'active', 'la portera sigue activa');
  } catch (e) { H.cae(e); }
  finally {
    // Lo que queda: porteros quitados, sesiones cerradas, incidencias cerradas y eventos cancelados (idempotente).
    try {
      await db.query(`update door_staff set status = 'removed', removed_at = now(), removed_reason = 'prueba sq2', invite_code = null where status <> 'removed' and business_id like 'sq2-%'`);
      await db.query(`update door_sessions set ended_at = now(), ended_by = 'system' where ended_at is null and business_id like 'sq2-%'`);
      await db.query(`update door_incidents set status = 'closed', closed_at = now(), closed_by = by_user, closed_note = 'prueba sq2' where status = 'open' and business_id like 'sq2-%'`);
      if (ev.length) await db.query(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba sq2' where id = any($1::bigint[]) and status <> 'cancelled'`, [ev]);
    } catch (e) { console.log('  (limpieza)', String(e.message).slice(0, 160)); }
    await H.fin();
  }
})();
