// 2.ª tanda de «Consultas que ninguna prueba ejecuta» (30 nov, Sonnet) · lib/repartidor.ts: las 8 consultas que ninguna prueba ejecutaba (la medida de
// pruebas/lib/consultas-medir.cjs), por el camino REAL de cada acción (panel: acciones-repartidores.ts con accesoPanel(«dlv»/«ord») y yo() de verdad; la app del
// repartidor: app/repartidor/acciones.ts con la sesión del repartidor; sin servidor) y su EFECTO en la base:
//   1. Despacho: asignar un pedido a un repartidor y QUITARLO («sin repartidor»): el pedido queda sin repartidor y la línea de tiempo anota «driver_unassigned».
//   2. Quitar a un repartidor con motivo: queda «removed» (con su motivo, sin código, fuera de línea); lo que tenía asignado y no entregó vuelve a «sin repartidor»
//      (el pedido de comida y el del mercado; el entregado no se toca) y sus salidas de Transporte que todavía no salieron también (la que ya salió no).
//   3. Problema del repartidor: un accidente queda como incidencia para el equipo (una sola abierta por pedido); un problema normal no abre incidencia.
//   4. El repartidor sale del equipo: con entregas activas no sale; sin ellas queda «removed» («salió») y fuera de línea; otra vez se rechaza.
//   5. Permisos: sin sesión, de otro sitio, sin la parte del panel, el dueño de otro negocio, otro repartidor: nada cambia.
// Precondiciones propias (corre dos veces seguidas): su dueño, su negocio, sus repartidores y sus pedidos nuevos en cada corrida.
// Uso: node pruebas/e2e/sqlsq2-repartidor.cjs   (la base y DATABASE_URL, como las demás: $PRUEBAS_SECRETOS). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/sq2-comun.cjs › ok) y el total al final.
const crypto = require('crypto');
const { arnes } = require('../lib/sq2-comun.cjs');

(async () => {
  const H = arnes(), { P, q1, db, ok, igual, noOk, noMsg, sinAcceso, n1, filas } = H;
  const Pz = P.accion('app/panel/acciones-repartidores'), Rp = P.accion('app/repartidor/acciones');
  try {
    const dueno = await H.persona('Duena'), otro = await H.persona('Otro'), sinDlv = await H.persona('SinDlv'), r1 = await H.persona('Rep1'), r2 = await H.persona('Rep2'), cli = await H.persona('Cliente');
    const N = await H.negocio('NEG-FOOD', dueno), B = N.id, N2 = await H.negocio('NEG-FOOD', otro), B2 = N2.id;
    await P.equipoCon(B, sinDlv, ['cat'], 'Sin entrega');
    const tel = async (u) => (await q1(`select phone from users where id = $1::uuid`, [u])).phone;
    const pedido = async (b, estado = 'confirmed', modo = 'delivery', kind = 'order', detalle = null) => {
      const num = kind === 'order' ? (await q1(`select nextval('operations_order_seq')::text as n`)).n : `M-${Math.floor(Math.random() * 1e8)}`;
      await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, confirmed_at, status_detail, client_key, is_test, details)
        values ($1, $2, 'hzl', $3, $4, $5, 'accepted', $6, 'entrega', 1000, 0, 1000, now(), now(), $8, $7, true, '{"to":{"street":"Calle de prueba 1"}}'::jsonb) returning id`,
        [num, kind, b, cli, estado, modo, crypto.randomUUID(), detalle]);
      return num;
    };
    const op = async (n) => q1(`select o.id::text, o.driver_id::text as driver from operations o where o.number = $1`, [n]);
    const evs = async (n, k) => n1(`select count(*)::int as n from operation_events e join operations o on o.id = e.operation_id where o.number = $1 and e.kind = $2`, [n, k]);

    // ── Los repartidores: invitar (el dueño) y aceptar (cada uno con su cuenta y su teléfono) ──
    await P.sesion(dueno);
    const i1 = await Pz.repInvitar(B, 'Repartidor Uno', await tel(r1)), i2 = await Pz.repInvitar(B, 'Repartidor Dos', await tel(r2));
    ok(i1.ok && i2.ok, 'invitar a dos repartidores');
    const did = async (c, b = B) => (await q1(`select id::text from delivery_drivers where business_id = $1 and invite_code = $2`, [b, c])).id;
    const d1 = await did(i1.codigo), d2 = await did(i2.codigo);
    await P.sinSesion(); await P.sesion(r1);
    ok((await Rp.repAceptar(i1.codigo, 'moto')).ok, 'el primero acepta con su cuenta');
    await P.sinSesion(); await P.sesion(r2);
    ok((await Rp.repAceptar(i2.codigo, 'auto')).ok, 'el segundo acepta con su cuenta');
    igual(await filas(`select status from delivery_drivers where id = any($1::bigint[]) order by id`, [[d1, d2]]).then((r) => r.map((x) => x.status)), ['active', 'active'], 'los dos quedan activos');

    console.log('1 · Despacho: asignar y quitar al repartidor de un pedido');
    await P.sinSesion(); await P.sesion(dueno);
    const n1p = await pedido(B);
    ok((await Pz.repAsignar(B, n1p, d1)).ok, 'asignar el pedido al primer repartidor');
    igual((await op(n1p)).driver, d1, 'el pedido queda con ese repartidor');
    ok((await Pz.repAsignar(B, n1p, null)).ok, 'quitarle el repartidor al pedido («sin repartidor»)');
    igual((await op(n1p)).driver, null, 'el pedido queda sin repartidor');
    igual(await evs(n1p, 'driver_unassigned'), 1, 'la línea de tiempo anota «driver_unassigned» una vez');
    ok(await n1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'pedido.quitar_repartidor'`, [B]) === 1, 'la auditoría anota «quitar_repartidor»');
    noOk(await Pz.repAsignar(B, '999999999', null), 'un pedido que no existe');
    const nRecogido = await pedido(B, 'done');
    noOk(await Pz.repAsignar(B, nRecogido, null), 'un pedido que ya no está aceptado y en camino (terminado) no se toca');
    const nOtro = await pedido(B2);
    noOk(await Pz.repAsignar(B, nOtro, null), 'el pedido de otro negocio no se toca');
    igual((await op(nOtro)).driver, null, 'y sigue igual');

    console.log('2 · Quitar a un repartidor');
    const nA = await pedido(B), nM = await pedido(B, 'confirmed', 'delivery', 'market_order', 'listo'), nD = await pedido(B, 'done');
    ok((await Pz.repAsignar(B, nA, d2)).ok, 'asignar el pedido de comida al segundo');
    await db.query(`update operations set driver_id = $2::bigint where number = $1`, [nM, d2]);
    await db.query(`update operations set status = 'confirmed' where number = $1`, [nD]); // para asignarlo por la base y marcarlo entregado después
    await db.query(`update operations set driver_id = $2::bigint where number = $1`, [nD, d2]);
    await db.query(`update operations set status = 'done', done_at = now(), stage = 'delivered' where number = $1`, [nD]);
    const it = (await q1(`insert into items (business_id, name, price_cents, sell, status) values ($1, '{"es":"Salida sq2","en":"Run sq2"}'::jsonb, 1000, true, 'live') returning id::text`, [B])).id;
    const salida = async (mas, estado, driver) => (await q1(`insert into trip_runs (business_id, city_id, item_id, run_at, seats_total, status, driver_id) values ($1, 'hzl', $2::bigint, now() + make_interval(days => $3::int), 4, $4, $5::bigint) returning id::text`, [B, it, mas, estado, driver])).id;
    const tProx = await salida(10, 'scheduled', d2), tYa = await salida(11, 'departed', d2), tOtro = await salida(12, 'scheduled', d1);
    noOk(await Pz.repQuitar(B, 'abc', 'Prueba'), 'un repartidor con un número que no es');
    noOk(await Pz.repQuitar(B, '999999999', 'Prueba'), 'un repartidor que no existe');
    ok((await Pz.repQuitar(B, d2, 'Ya no trabaja con nosotros')).ok, 'quitar al segundo repartidor con su motivo');
    igual(await q1(`select status, removed_reason, online, invite_code from delivery_drivers where id = $1::bigint`, [d2]), { status: 'removed', removed_reason: 'Ya no trabaja con nosotros', online: false, invite_code: null }, 'queda «removed» con su motivo, fuera de línea y sin código');
    igual((await op(nA)).driver, null, 'el pedido de comida que tenía vuelve a «sin repartidor»');
    igual((await op(nM)).driver, null, 'el envío del mercado que tenía también');
    igual((await op(nD)).driver, d2, 'el pedido que ya entregó se queda con quien lo entregó');
    igual(await q1(`select driver_id::text as d from trip_runs where id = $1::bigint`, [tProx]), { d: null }, 'su salida de Transporte que todavía no sale queda sin chofer');
    igual(await q1(`select driver_id::text as d from trip_runs where id = $1::bigint`, [tYa]), { d: d2 }, 'la que ya salió no se toca');
    igual(await q1(`select driver_id::text as d from trip_runs where id = $1::bigint`, [tOtro]), { d: d1 }, 'la de otro chofer tampoco');
    ok(await n1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'repartidor.quitar'`, [B]) === 1, 'la auditoría anota «quitar»');
    noOk(await Pz.repQuitar(B, d2, 'Otra vez'), 'quitarlo otra vez: ya no está');
    ok(await n1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'repartidor.quitar'`, [B]) === 1, 'y no repite la línea de auditoría');
    noOk(await Pz.repAsignar(B, nA, d2), 'ya no se le puede asignar un pedido (no está activo)');
    // Sin motivo: la columna queda vacía (null), no una cadena vacía.
    const i3 = await Pz.repInvitar(B, 'Repartidor Tres', await tel(sinDlv));
    const d3 = await did(i3.codigo);
    ok((await Pz.repQuitar(B, d3, '')).ok, 'quitar a quien ni aceptó, sin escribir motivo');
    igual((await q1(`select removed_reason, status from delivery_drivers where id = $1::bigint`, [d3])), { removed_reason: null, status: 'removed' }, 'sin motivo queda null (no una cadena vacía)');

    console.log('3 · El repartidor avisa un problema');
    await P.sinSesion(); await P.sesion(dueno);
    const nP = await pedido(B);
    ok((await Pz.repAsignar(B, nP, d1)).ok, 'el primer repartidor recibe otro pedido');
    await P.sinSesion(); await P.sesion(r1);
    const inc = async (n) => n1(`select count(*)::int as n from delivery_incidents i join operations o on o.id = i.operation_id where o.number = $1 and i.kind = 'accidente' and i.status = 'open'`, [n]);
    ok((await Rp.repProblema(nP, 'demora', 'Tarda el negocio')).ok, 'un problema de demora se avisa al negocio');
    igual(await inc(nP), 0, 'una demora no abre incidencia para To’Latino');
    igual(await evs(nP, 'driver_issue'), 1, 'pero queda en la línea de tiempo del pedido');
    ok((await Rp.repProblema(nP, 'accidente', 'Pinché una llanta')).ok, 'un accidente se avisa');
    igual(await inc(nP), 1, 'abre una incidencia «accidente» para el equipo de To’Latino');
    igual(await q1(`select i.driver_user::text as u, i.driver_id::text as d, i.business_id as b, i.city_id as c from delivery_incidents i join operations o on o.id = i.operation_id where o.number = $1 and i.kind = 'accidente'`, [nP]), { u: r1, d: d1, b: B, c: 'hzl' }, 'de ese repartidor, ese equipo y esa ciudad');
    ok((await Rp.repProblema(nP, 'accidente', 'Otra vez')).ok && await inc(nP) === 1, 'un segundo accidente en el mismo pedido no abre otra incidencia (una abierta por pedido)');
    ok(await n1(`select count(*)::int as n from queue_items q join delivery_incidents i on q.subject_id = i.id::text and q.subject_kind = 'delivery_incident' join operations o on o.id = i.operation_id where o.number = $1 and q.queue = 'entrega' and q.status = 'open'`, [nP]) === 1, 'y su caso queda abierto una sola vez en la cola «entrega»');
    // El código del cliente que falla (pasoRepartidor «Entregado»): al agotarse los intentos queda una incidencia «codigo» para el equipo (una abierta por pedido).
    const pasoOk = async (paso, ...r) => { const x = await Rp.repPaso(nP, paso, ...r); ok(x.ok, `el repartidor marca «${paso}»`); return x; };
    await pasoOk('empezar');
    await pasoOk('recogi');
    igual((await q1(`select stage from operations where number = $1`, [nP])).stage, 'on_the_way', 'el pedido va en camino');
    const mal = (await q1(`select case when c.cliente = '0000' then '1111' else '0000' end as m from delivery_codes c join operations o on o.id = c.operation_id where o.number = $1`, [nP])).m;
    const maxI = Number((await q1(`select cfg_int('entrega_codigo_intentos') as v`)).v);
    let ult = null;
    for (let i = 1; i <= maxI; i++) { ult = await Rp.repPaso(nP, 'entregado', 1000, { codigo: mal }); ok(ult.ok === false && ult.msg && ult.msg.es && ult.msg.en, `el código del cliente falla (${i} de ${maxI})`); }
    igual(await n1(`select count(*)::int as n from delivery_incidents i join operations o on o.id = i.operation_id where o.number = $1 and i.kind = 'codigo' and i.status = 'open'`, [nP]), 1, 'al agotarse los intentos queda una incidencia «codigo» abierta para el equipo');
    ok(ult && /ya no sirve/.test(ult.msg.es), 'y el repartidor lee que el código ya no sirve (toma la foto)');
    ok((await Rp.repPaso(nP, 'entregado', 1000, { codigo: mal })).ok === false && await n1(`select count(*)::int as n from delivery_incidents i join operations o on o.id = i.operation_id where o.number = $1 and i.kind = 'codigo'`, [nP]) === 1, 'otro intento no abre otra incidencia');
    igual((await q1(`select status from operations where number = $1`, [nP])).status, 'confirmed', 'el pedido sigue sin entregarse');
    noMsg(await Rp.repProblema(nP, 'no_existe', ''), 'un motivo que no existe');
    noMsg(await Rp.repProblema(nA, 'accidente', ''), 'un pedido que no es suyo («ya no es tuyo»)');
    await P.sinSesion(); await P.sesion(r2);
    noMsg(await Rp.repProblema(nP, 'accidente', 'ajeno'), 'quien no tiene ese pedido (ni está activo) no puede avisar un problema');
    igual(await inc(nP), 1, 'sin cambios');

    console.log('4 · El repartidor sale del equipo');
    await P.sinSesion(); await P.sesion(r1);
    noMsg(await Rp.repSalir(d1), 'con una entrega activa no sale');
    igual((await q1(`select status from delivery_drivers where id = $1::bigint`, [d1])).status, 'active', 'sigue activo');
    await db.query(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now(), cancel_reason = 'prueba sq2' where driver_id = $1::bigint and status = 'confirmed'`, [d1]);
    await db.query(`update delivery_drivers set online = true where id = $1::bigint`, [d1]);
    await P.sinSesion(); await P.sesion(r2);
    noMsg(await Rp.repSalir(d1), 'otra persona no saca a este repartidor del equipo («ya no estás»)');
    await P.sinSesion(); await P.sesion(r1);
    ok((await Rp.repSalir(d1)).ok, 'sin entregas activas sale del equipo');
    igual(await q1(`select status, removed_reason, online from delivery_drivers where id = $1::bigint`, [d1]), { status: 'removed', removed_reason: 'salió', online: false }, 'queda «removed» («salió») y fuera de línea');
    noMsg(await Rp.repSalir(d1), 'salir otra vez: ya no está en ese equipo');

    console.log('5 · Permisos (cada rechazo, sobre algo que CON acceso sí cambiaría)');
    // Un repartidor ACTIVO con un pedido, otro pedido sin repartidor, y un repartidor activo de OTRO negocio (el segundo de antes, ya fuera de este).
    await P.sinSesion(); await P.sesion(dueno);
    const r3 = await H.persona('Rep3'), i6 = await Pz.repInvitar(B, 'Repartidor Seis', await tel(r3));
    const d6 = await did(i6.codigo);
    await P.sinSesion(); await P.sesion(r3);
    ok((await Rp.repAceptar(i6.codigo, 'bici')).ok, 'un repartidor activo más (con un pedido)');
    await P.sinSesion(); await P.sesion(dueno);
    const nX = await pedido(B), nY = await pedido(B);
    ok((await Pz.repAsignar(B, nX, d6)).ok, 'el pedido X queda con él; el Y sin repartidor');
    await P.sinSesion(); await P.sesion(otro);
    const i7 = await Pz.repInvitar(B2, 'Repartidor Ajeno', await tel(r2)), d7 = await did(i7.codigo, B2);
    await P.sinSesion(); await P.sesion(r2);
    ok(i7.ok && (await Rp.repAceptar(i7.codigo, 'auto')).ok, 'el segundo repartidor trabaja ahora para el OTRO negocio');
    const foto = async () => JSON.stringify([(await op(nX)).driver, (await op(nY)).driver, (await q1(`select status from delivery_drivers where id = $1::bigint`, [d6])).status, (await q1(`select status from delivery_drivers where id = $1::bigint`, [d7])).status,
      await n1(`select count(*)::int as n from audit_entries where target_id = any($1::text[]) and action like '%repartidor%'`, [[B, B2]])]);
    const antes = await foto();
    igual(JSON.parse(antes).slice(0, 4), [d6, null, 'active', 'active'], 'punto de partida: X con su repartidor, Y libre, los dos repartidores activos');
    const intentos = async (m) => {
      sinAcceso(await Pz.repAsignar(B, nY, d6), `${m}: no asigna`);
      sinAcceso(await Pz.repAsignar(B, nX, null), `${m}: no le quita el pedido`);
      sinAcceso(await Pz.repQuitar(B, d6, 'sin permiso'), `${m}: no quita al repartidor`);
      igual(await foto(), antes, `${m}: nada cambió`);
    };
    await P.sinSesion(); await intentos('sin sesión');
    await P.sesion(sinDlv); await intentos('el equipo sin «Entrega» ni «Hoy y pedidos»');
    await P.sinSesion(); await P.sesion(otro); await intentos('el dueño de otro negocio, con el id de este');
    P.otroOrigen(true); await P.sinSesion(); await P.sesion(dueno); await intentos('una petición de otro sitio'); P.otroOrigen(false);
    // El dueño de OTRO negocio por el SUYO, con ids de este: solo lo frena el filtro «business_id» de cada consulta.
    await P.sinSesion(); await P.sesion(otro);
    noOk(await Pz.repQuitar(B2, d6, 'ajeno'), 'por su negocio no quita al repartidor de este');
    noOk(await Pz.repAsignar(B2, nX, null), 'ni le quita el pedido (X no es de su negocio)');
    noOk(await Pz.repAsignar(B2, nY, d6), 'ni asigna un pedido de este a un repartidor de este');
    igual(await foto(), antes, 'nada cambió');
    // El dueño de ESTE negocio con un repartidor de OTRO: no está activo aquí.
    await P.sinSesion(); await P.sesion(dueno);
    noOk(await Pz.repAsignar(B, nY, d7), 'este dueño no asigna su pedido a un repartidor del otro negocio');
    noOk(await Pz.repQuitar(B, d7, 'ajeno'), 'ni lo quita');
    igual(await foto(), antes, 'nada cambió');
    // La app del repartidor: sin sesión, o otra persona, ni sale del equipo ni avisa problemas sobre lo de este repartidor.
    await P.sinSesion();
    noMsg(await Rp.repSalir(d6), 'sin sesión el repartidor no sale');
    noMsg(await Rp.repProblema(nX, 'accidente', ''), 'sin sesión no avisa un problema');
    await P.sesion(r2);
    noMsg(await Rp.repSalir(d6), 'otro repartidor no lo saca del equipo');
    noMsg(await Rp.repProblema(nX, 'accidente', 'ajeno'), 'ni avisa un problema del pedido de otro');
    igual(await foto(), antes, 'nada cambió');
    igual(await n1(`select count(*)::int as n from delivery_incidents i join operations o on o.id = i.operation_id where o.number = $1`, [nX]), 0, 'y no hay incidencia en ese pedido');
  } catch (e) { H.cae(e); }
  finally {
    // Lo que queda abierto: repartidores quitados, pedidos cancelados, salidas canceladas, incidencias y casos cerrados (idempotente).
    try {
      await db.query(`update delivery_drivers set status = 'removed', removed_at = now(), removed_reason = coalesce(removed_reason, 'prueba sq2'), online = false, invite_code = null where status <> 'removed' and business_id like 'sq2-%'`);
      await db.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'prueba sq2' where business_id like 'sq2-%' and kind in ('order', 'market_order') and status in ('pending', 'confirmed')`);
      await db.query(`update trip_runs set status = 'cancelled', cancel_reason = 'prueba sq2' where business_id like 'sq2-%' and status = 'scheduled'`);
      await db.query(`update queue_items set status = 'decided', decision = 'prueba sq2', decided_at = now() where status = 'open' and queue = 'entrega' and business_id like 'sq2-%'`);
      await db.query(`update delivery_incidents set status = 'resolved', resolution = 'prueba sq2', resolved_at = now() where status = 'open' and business_id like 'sq2-%'`);
    } catch (e) { console.log('  (limpieza)', String(e.message).slice(0, 200)); }
    await H.fin();
  }
})();
