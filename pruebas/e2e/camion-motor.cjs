// C-9 (LM) · Camión y ambulante, lo que pasa de verdad (lib/camion.ts, camion-panel.ts, camion-equipo.ts y pedir.ts sobre la 1433): publicar, pedir para una parada, lo que se le dice a cada quien, el cambio de lugar, el camión
// que no llega y lo que se devuelve. Contra la base y el simulador de pagos. Datos propios; corre dos veces seguidas. Escribe ✓ o ✗ por comprobación (_fogon.cjs). Uso: node pruebas/e2e/camion-motor.cjs
const X = require('./_fogon.cjs')();
const { ok, db, q1, L } = X, J = JSON.stringify, crypto = require('crypto');
X.correr(async () => {
  const FL = 'comida.camion', antes = await q1(`select enabled, scope, cities from feature_flags where key = $1`, [FL]), flag = (e, s = 'all', c = []) => db.query(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [FL, e, s, c]);
  const C = L('camion'), P = L('camion-panel'), E = L('camion-equipo'), PI = L('pedir'), EN = L('encargos'), PED = L('pedidos'), CO = L('margenes');
  const quieta = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, v); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
  const barre = () => C.barrerCamiones(), avisos = async (u, t) => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = $2`, [u, t])).n;
  const camion = async (nombre, o = {}) => { const r = await X.negocio({ nombre, ...o }); await db.query(`update businesses set subcategory_ids = $2 where id = $1`, [r.id, o.subs ?? ['NEG-FOOD-06']]);
    if (o.permiso !== 0) await db.query(`insert into licenses (business_id, kind, title, city_id, status, checked_at, expires_on) values ($1, 'comida_movil', '{"es":"Permiso de comida móvil","en":"Mobile food permit"}', 'hzl', 'valid', now(), (now() at time zone 'America/New_York')::date + $2::int)`, [r.id, o.permiso ?? 90]);
    if (o.alergias) await db.query(o.alergias, [r.id]);
    const s = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Tacos","en":"Tacos"}') returning id::text`, [r.id])).id;
    r.it = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, '{"es":"Tacos","en":"Tacos"}', 1200, 0, '{pick}', 'none') returning id::text`, [r.id, s])).id; return r; };
  const LUGAR = { lugar: 'Estacionamiento del parque', lat: 40.9584, lng: -75.9746 }, OTRO = { lugar: 'Frente a la biblioteca', lat: 40.9568, lng: -75.9801 };
  const enDias = async (n) => (await q1(`select ((now() at time zone 'America/New_York')::date + $1::int)::text as d`, [n])).d;
  const publica = async (k, n = 1, o = {}) => { const r = await P.publicarParada(k.id, k.du, { ...LUGAR, dia: await enDias(n), desde: '17:00', hasta: '20:00', cupo: 4, repite: false, ...o }); if (!r.ok) throw new Error(J(r)); return (await q1(`select max(id)::text as id from camion_paradas where business_id = $1`, [k.id])).id; };
  // El reloj de la prueba: la parada entera se corre de lugar en el tiempo, con sus pedidos (como dueña, sin los disparadores; en la app no se puede).
  const correr = async (id, min) => { const d = (await q1(`select extract(epoch from (date_trunc('hour', now()) + make_interval(mins => $2) - desde)) as s from camion_paradas where id = $1::bigint`, [id, min])).s;
    await quieta(`update camion_paradas set desde = desde + make_interval(secs => $2), hasta = hasta + make_interval(secs => $2), dia = ((desde + make_interval(secs => $2)) at time zone 'America/New_York')::date where id = $1::bigint`, [id, d]);
    await quieta(`update operations o set scheduled_at = o.scheduled_at + make_interval(secs => $2) from camion_pedidos q where q.operation_id = o.id and q.parada_id = $1::bigint`, [id, d]);
    await quieta(`update operation_encargos o set fecha = ((select desde from camion_paradas where id = $1::bigint) at time zone 'America/New_York')::date, prep_from = o.prep_from + make_interval(secs => $2), cancel_until = o.cancel_until + make_interval(secs => $2) from camion_pedidos q where q.operation_id = o.operation_id and q.parada_id = $1::bigint`, [id, d]);
    await quieta(`update camion_pedidos set hora = hora + make_interval(secs => $2), contesta_hasta = contesta_hasta + make_interval(secs => $2) where parada_id = $1::bigint`, [id, d]); };
  // La pantalla manda el total que enseñó: si el servidor dice otro, se le vuelve a mandar el suyo.
  const pide = async (u, k, parada, hora, o = {}) => { const R = await CO.reglaCargos(db, 'hzl'), manda = (total) => PI.crearPedido(u, { negocio: k.id, lineas: [{ item: k.it, ch: {}, q: o.q ?? 1 }], cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' }, regla: R.regla, visto: { envio: 0, propina: 0, total }, ...(parada ? { parada: { id: parada, hora, lugar: o.lugar ?? LUGAR.lugar } } : {}), ...o.p }, 'pruebas');
    const r = await manda(1200 * (o.q ?? 1)); return r.precio ? manda(r.precio.total) : r; };
  const est = async (n) => X.op(n), par = (id) => q1(`select *, id::text as id from camion_paradas where id = $1::bigint`, [id]);
  try {
    console.log('1 · Publicar desde el panel');
    await flag(false); const K = await camion('Camión Lila'); ok(!(await P.publicarParada(K.id, K.du, { ...LUGAR, dia: await enDias(1), desde: '17:00', hasta: '20:00', cupo: 4, repite: false })).ok, 'apagado, no se publica'); await flag(true);
    for (const [o, t] of [[{ lugar: 'x' }, 'sin lugar'], [{ hasta: '17:30' }, 'menos de una hora'], [{ desde: '17:07' }, 'a una hora que no es de 15 en 15'], [{ cupo: 0 }, 'sin cupo'], [{ lat: 39.9526, lng: -75.1652 }, 'en otra ciudad'], [{ dia: '2020-01-01' }, 'en el pasado']]) ok(!(await P.publicarParada(K.id, K.du, { ...LUGAR, dia: await enDias(1), desde: '17:00', hasta: '20:00', cupo: 4, repite: false, ...o })).ok, `${t}: no`);
    const p1 = await publica(K, 1, { cupo: 2 }); { const v = await P.panelCamion(K.id); ok(v.encendido && v.permiso.al && v.paradas.length === 1 && v.paradas[0].desde === '17:00' && v.paradas[0].hasta === '20:00' && !v.paradas[0].puedeLlegar, `sale en su panel (${v.paradas[0].desde} a ${v.paradas[0].hasta})`); }
    ok((await C.paradasDe(K.id)).length === 1, 'y en su página'); { const n = await publica(K, 2, { desde: '22:00', hasta: '01:00' }); const x = await par(n); ok((x.hasta - x.desde) === 3 * 3600e3, 'una de noche cruza la medianoche'); }

    console.log('2 · Pedir para una parada');
    const A = await X.persona('Ana'), Z = await X.persona('Zoe'), R = await X.persona('Rosa');
    ok(!(await pide(A, K, null)).ok && (await pide(A, K, null)).parada, 'un camión con paradas no recibe pedidos sueltos: se elige la parada');
    { const h = await C.horasParada(K.id, p1, 20); ok(h.ok && h.horas[0].h === '17:00' && h.horas.at(-1).h === '19:30' && h.horas.length === 11, `sus horas, de 15 en 15 (${h.ok && h.horas.length})`); }
    ok(!(await pide(A, K, p1, '17:05')).ok && !(await pide(A, K, p1, '19:45')).ok && !(await pide(A, K, '1', '17:30')).ok && !(await pide(A, K, p1, '17:30', { p: { pago: { tipo: 'efectivo' } } })).ok && !(await pide(A, K, p1, '17:30', { p: { modo: 'delivery' } })).ok, 'otra hora, otra parada, en efectivo o a domicilio: no');
    ok((await pide(A, K, p1, '17:30', { lugar: 'Otro sitio' })).parada, 'si la parada ya no está donde la vio, tampoco');
    const r1 = await pide(A, K, p1, '17:30', { q: 2 }); ok(r1.ok, `Ana pide para las 5:30 (${J(r1)})`); if (!r1.ok) throw new Error('sin pedido');
    { const o = await est(r1.numero); ok(o.status === 'confirmed' && o.pst === 'captured' && o.clase === 'parada' && o.cobrado === o.total_cents, `queda pagado al pedir, sin que nadie lo acepte (${o.status}, ${o.pst})`); }
    ok(await avisos(A, 'cam_ok') === 1 && await avisos(K.du, 'biz_cam_pedido') === 1, 'los dos reciben su aviso, una vez'); { const n = await q1(`select body from notifications where user_id = $1::uuid and tpl = 'cam_ok'`, [A]); ok(n.body.includes(LUGAR.lugar) && !n.body.includes('{'), 'con el lugar de la parada'); }
    const dos = await Promise.all([pide(Z, K, p1, '17:30'), pide(R, K, p1, '17:30')]); ok(dos.filter((x) => x.ok).length === 1 && dos.find((x) => !x.ok).parada, `cabe uno más a esa hora: de dos a la vez entra uno (${J(dos.map((x) => x.ok))})`);
    ok((await q1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.business_id = $1`, [K.id])).n === 2, 'y a quien no entró no se le cobra');
    const quien = dos[0].ok ? Z : R, otra = dos[0].ok ? R : Z, r2 = dos.find((x) => x.ok), r3 = await pide(otra, K, p1, '18:00'); ok(r3.ok, 'la otra persona escoge otra hora');
    { const v = await C.camionDelPedido(A, r1.numero); ok(v.hora === '17:30' && v.lugar === LUGAR.lugar && !v.cambio && await C.camionDelPedido(Z, r1.numero) === null, 'cada quien ve el suyo'); }
    { const o = await est(r1.numero), k = await q1(`select cliente from delivery_codes where operation_id = $1::bigint`, [o.id]); ok(await L('medida').codigoMedida(A, r1.numero) === k.cliente, 'Ana ve su código'); }
    ok((await EN.puedeCancelar(db, (await est(r1.numero)).id, A))?.puede, 'y antes de que lo preparen puede cancelar');
    const alergia = await pide(A, K, p1, '19:00', { p: { alergia: { alergenos: ['nueces'], nota: '' } } }); { const o = alergia.ok ? await est(alergia.numero) : null; ok(!alergia.ok || (o.status === 'pending' && o.pst === 'held'), `con una petición de alergia lo contesta una persona; hasta entonces no se cobra (${alergia.ok ? o.status : alergia.msg.es})`); if (alergia.ok) ok((await EN.cancelarEncargo(A, alergia.numero, null)).ok, 'y la puede cancelar'); }

    console.log('3 · Cambia de lugar');
    { const m = await P.moverParada(K.id, p1, OTRO); ok(m.ok && m.preguntados >= 3, `se les pregunta (${J(m)})`); } ok(await avisos(A, 'cam_cambio') === 1, 'Ana recibe la pregunta'); await barre(); ok(await avisos(A, 'cam_cambio') === 1, 'una sola vez');
    { const v = await C.camionDelPedido(A, r1.numero); ok(v.cambio?.antes === LUGAR.lugar && v.cambio.lugar === OTRO.lugar, 've el de antes y el de ahora'); }
    ok(!(await C.aceptarLugar(Z, r1.numero)).ok && (await C.aceptarLugar(A, r1.numero)).ok && (await C.camionDelPedido(A, r1.numero)).cambio === null, 'dice que sí; nadie contesta por ella');
    ok((await C.aceptarLugar(otra, r3.numero)).ok, 'la otra persona también'); await quieta(`update camion_pedidos set contesta_hasta = now() - interval '1 second' from operations o where o.id = operation_id and o.number = $1`, [r2.numero]); await Promise.all([barre(), barre(), C.seguir(p1)]);
    { const o = await est(r2.numero); ok(o.status === 'cancelled' && o.pst === 'refunded' && o.devuelto === o.cobrado && o.cancelled_by === 'system', `quien no contesta recibe todo de vuelta, una vez aunque corran tres (${o.status}, ${o.devuelto}/${o.cobrado})`); } ok(await avisos(quien, 'cam_devuelto') === 1 && await avisos(K.du, 'biz_cam_contesto') === 1, 'con un aviso a cada uno');
    ok((await est(r1.numero)).status === 'confirmed', 'y el de Ana sigue');

    console.log('4 · No ha llegado');
    await correr(p1, 0); await quieta(`update camion_paradas set desde = now() - interval '20 minutes', hasta = now() + interval '150 minutes' where id = $1::bigint`, [p1]); await barre(); ok(await avisos(K.du, 'biz_cam_pregunta') === 0, 'a los 20 minutos todavía no se pregunta');
    await quieta(`update camion_paradas set desde = now() - interval '31 minutes' where id = $1::bigint`, [p1]); await barre(); await barre(); ok(await avisos(K.du, 'biz_cam_pregunta') === 1 && await avisos(A, 'cam_tarde') === 0, 'a los 30, primero se le pregunta al negocio');
    ok((await P.panelCamion(K.id)).paradas[0].pregunta !== null, 'y su panel se lo pregunta'); await quieta(`update camion_paradas set pregunta_at = now() - interval '11 minutes' where id = $1::bigint`, [p1]); await barre(); await barre();
    ok(await avisos(A, 'cam_tarde') === 1 && (await C.camionDelPedido(A, r1.numero)).tarde, 'sin respuesta en 10, se le avisa a Ana'); 
    ok(!(await PED.cambiarPaso(K.id, r1.numero, 'entregado', K.du)).ok, 'sin el código no se entrega');
    const nl = await est(r3.numero); await quieta(`update camion_paradas set desde = now() - interval '3 hours', hasta = now() - interval '1 minute' where id = $1::bigint`, [p1]); await Promise.all([barre(), barre()]);
    { const a = await est(r1.numero), b = await est(r3.numero); ok((await par(p1)).estado === 'no_llego' && a.devuelto === a.cobrado && b.devuelto === b.cobrado && a.status === 'cancelled' && nl.status === 'confirmed', 'se acabó la hora y nunca llegó: todo de vuelta a todos'); } ok(await avisos(A, 'cam_devuelto') === 1 && await avisos(K.du, 'biz_cam_fin') === 1, 'con su aviso, uno');
    ok((await q1(`select count(*)::int as n from operations o join camion_pedidos q on q.operation_id = o.id join payments p on p.operation_id = o.id where q.parada_id = $1::bigint and p.refunded_cents > p.amount_cents`, [p1])).n === 0, 'y a nadie se le devolvió de más');

    console.log('5 · Llega');
    const K2 = await camion('Camión Dos'), S1 = await X.persona('Sigue'), S2 = await X.persona('Callada'), B = await X.persona('Beto'); await db.query(`insert into follows (follower_user_id, target_kind, target_id) values ($1::uuid, 'business', $3), ($2::uuid, 'business', $3), ($4::uuid, 'business', $3)`, [S1, S2, K2.id, B]); await db.query(`update users set notif_prefs = '{"hoy": false}' where id = $1::uuid`, [S2]);
    const p2 = await publica(K2, 1), b1 = await pide(B, K2, p2, '18:00'); if (!b1.ok) throw new Error(J(b1)); ok(!(await P.estoyAqui(K2.id, p2)).ok && !(await P.voyTarde(K2.id, p2)).ok, 'un día antes no se puede decir «Estoy aquí» ni «Voy tarde»');
    await correr(p2, 0); ok(!(await P.estoyAqui(K.id, p2)).ok, 'nadie llega por otro camión'); ok((await P.estoyAqui(K2.id, p2)).ok && !(await P.estoyAqui(K2.id, p2)).ok, 'llega'); ok(await avisos(B, 'cam_llego') === 1 && await avisos(S1, 'cam_aqui') === 1 && await avisos(S2, 'cam_aqui') === 0 && await avisos(B, 'cam_aqui') === 0, `a quien pidió, el suyo; a quien lo sigue, uno; a quien lo apagó, ninguno (${await avisos(B, 'cam_llego')}, ${await avisos(S1, 'cam_aqui')}, ${await avisos(S2, 'cam_aqui')}, ${await avisos(B, 'cam_aqui')})`);
    ok((await C.camionesHoy('hzl')).some((x) => x.negocio === K2.id && x.estado === 'aqui' && x.lugar === LUGAR.lugar), 'sale entre los camiones de hoy');
    ok(!(await P.meVoy(K2.id, p2)).ok, 'con un pedido por recoger no se va antes de su hora');
    { const o = await est(b1.numero), k = await q1(`select cliente from delivery_codes where operation_id = $1::bigint`, [o.id]), r = await PED.cambiarPaso(K2.id, b1.numero, 'entregado', K2.du, undefined, { recoge: { codigo: k.cliente } }); ok(r.ok, `se entrega con el código (${J(r)})`); }
    ok((await P.meVoy(K2.id, p2)).ok && (await par(p2)).estado === 'terminada', 'sin nadie esperando, se va'); await barre(); ok(await avisos(S1, 'cam_aqui') === 1, 'y a quien lo sigue no le llega otro ese día');

    console.log('6 · Cancela, o la cancela el equipo');
    const p3 = await publica(K2, 2), b2 = await pide(B, K2, p3, '18:00'); ok(!(await P.cancelarParada(K2.id, p3, '')).ok, 'sin decir qué pasó, no'); ok((await P.cancelarParada(K2.id, p3, 'Se dañó el generador')).ok && !(await P.cancelarParada(K2.id, p3, 'otra vez')).ok, 'cancela');
    { const o = await est(b2.numero); ok(o.status === 'cancelled' && o.devuelto === o.cobrado && o.cancelled_by === 'business', 'todo de vuelta'); const n = await q1(`select body from notifications where user_id = $1::uuid and tpl = 'cam_devuelto'`, [B]); ok(n.body.includes('Se dañó el generador') && !n.body.includes('{'), 'con el motivo'); }
    const p4 = await publica(K2, 3), b3 = await pide(B, K2, p4, '18:00'), staff = (o = {}) => ({ id: o.id ?? A, ciudadesRol: o.c ?? [], puede: (m, x) => o.no !== `${m}:${x}` });
    ok(!(await E.cancelarParadaEquipo(staff({ no: 'tx:aprobar' }), { parada: p4, motivo: 'Sin permiso' })).ok && !(await E.cancelarParadaEquipo(staff({ c: ['sct'] }), { parada: p4, motivo: 'Otra ciudad' })).ok && !(await E.cancelarParadaEquipo(staff({ id: K2.du }), { parada: p4, motivo: 'Es suyo' })).ok && !(await E.cancelarParadaEquipo(staff(), { parada: p4, motivo: '' })).ok, 'el equipo: con permiso de dinero, en su ciudad, sin ser suyo y con motivo');
    ok((await E.cancelarParadaEquipo(staff(), { parada: p4, motivo: 'Queja del parque' })).ok, 'la cancela'); { const o = await est(b3.numero); ok(o.devuelto === o.cobrado && o.cancelled_by === 'admin' && await avisos(K2.du, 'biz_cam_equipo') === 1, `se devuelve y el negocio lo sabe (${o.cancelled_by})`); }
    ok((await q1(`select count(*)::int as n from audit_entries where action = 'camion.cancelar_equipo' and target_id = $1`, [p4])).n === 1, 'queda en la auditoría'); { const v = await E.camion360(K2.id); ok(v.es && v.paradas.length === 3 && v.paradas.some((x) => x.equipo && x.devueltos === 1), 'y en su ficha'); }

    console.log('7 · Cada semana');
    const K3 = await camion('Camión Tres'); await publica(K3, 3, { repite: true }); const serie = async () => (await q1(`select count(*)::int as n, max(dia)::text as d from camion_paradas where business_id = $1 and estado = 'publicada'`, [K3.id])); await barre(); ok((await serie()).n === 1, 'la de la otra semana sale una semana antes, no ahora');
    await quieta(`update camion_paradas set dia = dia - 7, desde = desde - interval '7 days', hasta = hasta - interval '7 days', estado = 'terminada' where business_id = $1`, [K3.id]); await Promise.all([barre(), barre()]); await barre(); ok((await serie()).n === 1 && (await serie()).d === await enDias(3), 'cuando toca, se publica sola, una');
    await quieta(`update camion_paradas set dia = dia - 14, desde = desde - interval '14 days', hasta = hasta - interval '14 days', estado = 'terminada' where business_id = $1 and estado = 'publicada'`, [K3.id]); await db.query(`update licenses set expires_on = (now() at time zone 'America/New_York')::date + 1, checked_at = now(), status = 'valid' where business_id = $1`, [K3.id]); await barre(); await barre(); ok((await serie()).n === 0 && await avisos(K3.du, 'biz_cam_permiso') === 1, 'con el permiso por vencer no sale, y se le dice una vez');
    await db.query(`update licenses set expires_on = (now() at time zone 'America/New_York')::date + 90, checked_at = now(), status = 'valid' where business_id = $1`, [K3.id]); await barre(); ok((await serie()).n === 1, 'al renovarlo, sale sola');
    { const id = (await q1(`select id::text from camion_paradas where business_id = $1 and estado = 'publicada'`, [K3.id])).id; ok((await P.dejarDeRepetir(K3.id, id)).ok && !(await P.panelCamion(K3.id)).paradas[0].repite, 'deja de repetirse cuando quiere'); }

    console.log('8 · Un restaurante que además tiene camión');
    const K4 = await camion('Casa y Camión', { subs: ['NEG-FOOD-03', 'NEG-FOOD-06'] }), p5 = await publica(K4, 1); { const r = await pide(A, K4, null); ok(!r.parada, `sigue recibiendo pedidos en su local (${r.ok ? 'ok' : r.msg.es})`); } ok((await pide(A, K4, p5, '18:00')).ok, 'y para su parada');
  } finally { await flag(antes.enabled, antes.scope, antes.cities); }
});
