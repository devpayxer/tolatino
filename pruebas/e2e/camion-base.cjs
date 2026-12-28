// C-9 (LM) · Camión y ambulante, la base sola (1433), saltándose la app: quién publica y quién lee, dentro de la ciudad y con el permiso al día, el cupo de cada hora con pedidos a la vez, «Estoy aquí», el cambio de lugar que cada
// persona contesta, y a quién se le devuelve. Datos propios; corre dos veces seguidas. Escribe ✓ o ✗ por comprobación (_fogon.cjs). Uso: node pruebas/e2e/camion-base.cjs
const X = require('./_fogon.cjs')();
const { ok, db, q1, L } = X, J = JSON.stringify;
X.correr(async () => {
  const antes = await q1(`select enabled, scope, cities from feature_flags where key = 'comida.camion'`), flag = (x) => db.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'comida.camion'`, [x.enabled, x.scope, x.cities]);
  try {
    const { txAcceso } = L('acceso-db'), SIS = { sistema: 'camion' }, como = (de, q, v = []) => txAcceso(de, async (c) => (await c.query(q, v)).rows), pista = (p) => p.then(() => '', (e) => e.hint ?? e.message);
    const quieta = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, v); await c.query('commit'); } finally { c.release(); } };
    const { id: B } = await X.negocio({ nombre: 'Camión Base' }), { id: B2 } = await X.negocio({ nombre: 'Otro Camión' }), A = await X.persona('Ana'), Z = await X.persona('Zoe'), C = await X.persona('Ciro');
    await db.query(`update businesses set subcategory_ids = '{NEG-FOOD-06}' where id = any ($1::text[])`, [[B, B2]]);
    const permiso = (b, vence) => db.query(`insert into licenses (business_id, kind, title, city_id, status, checked_at, expires_on) values ($1, 'comida_movil', '{"es":"Permiso de comida móvil","en":"Mobile food permit"}', 'hzl', 'valid', now(), (now() at time zone 'America/New_York')::date + $2::int)`, [b, vence]);
    const PUNTO = [-75.9746, 40.9584], FILA = [-75.1652, 39.9526];
    // dias: cuántos días después de hoy; de y a: horas de esa parada.
    const pub = (de, b, o = {}) => como(de, `insert into camion_paradas (business_id, city_id, lugar, punto, dia, desde, hasta, cupo) select $1, 'hzl', $2, st_setsrid(st_makepoint($3, $4), 4326)::geography, d, (d + make_interval(hours => $6)) at time zone 'America/New_York', (d + make_interval(hours => $7)) at time zone 'America/New_York', $8
        from (select (now() at time zone 'America/New_York')::date + $5::int as d) x returning id::text`, [b, o.lugar ?? 'Estacionamiento del parque', ...(o.punto ?? PUNTO), o.dias ?? 2, o.de ?? 17, o.a ?? 20, o.cupo ?? 2]).then((r) => r[0]?.id);
    const parada = (id) => q1(`select *, id::text as id from camion_paradas where id = $1::bigint`, [id]), pon = (de, id, set) => como(de, `update camion_paradas set ${set} where id = $1::bigint returning 1`, [id]);

    console.log('1 · Publicar');
    await flag({ enabled: false, scope: 'all', cities: [] }); await permiso(B, 60); ok(await pista(pub({ negocio: B }, B)) === 'camion_apagado', 'apagado en la ciudad, no se publica');
    await flag({ enabled: true, scope: 'city', cities: ['hzl'] });
    ok(await pista(pub({ negocio: B2 }, B2)) === 'camion_permiso', 'sin permiso de comida móvil, tampoco'); await permiso(B2, 1); ok(await pista(pub({ negocio: B2 }, B2)) === 'camion_permiso', 'ni si vence antes de ese día');
    ok(await pista(pub({ negocio: B }, B, { punto: FILA })) === 'camion_lejos', 'fuera de la ciudad, no');
    ok(await pista(pub({ negocio: B2 }, B)) !== '' && await pista(pub({ usuario: A }, B)) !== '', 'nadie publica por otro negocio');
    ok(await pista(pub({ negocio: B }, B, { dias: -1 })) === 'camion_hora' && await pista(pub({ negocio: B }, B, { dias: 40 })) === 'camion_hora', 'ni en el pasado ni a más de cuatro semanas');
    const P1 = await pub({ negocio: B }, B); ok(!!P1, 'con todo en orden, sale');
    ok(await pista(pub({ negocio: B }, B, { de: 19, a: 22 })) === 'camion_choca', 'y a esa hora no puede estar en otra');
    const dos = await Promise.all([pista(pub({ negocio: B }, B, { dias: 3 })), pista(pub({ negocio: B }, B, { dias: 3, de: 18, a: 21 }))]); ok(dos.sort().join() === ',camion_choca', `dos teléfonos a la vez: una (${J(dos)})`);
    ok(await pista(pon({ negocio: B }, P1, `hasta = hasta + interval '1 hour'`)) === 'camion_paso' && await pista(db.query(`delete from camion_paradas where id = $1::bigint`, [P1])) !== '', 'sus horas no cambian y nada se borra');
    ok((await pon({ negocio: B2 }, P1, `estado = 'cancelada', motivo = 'porque sí'`)).length === 0, 'otro negocio no la toca');

    console.log('2 · Pedir');
    const pide = (u, id, min, o = {}) => txAcceso({ usuario: u }, async (c) => { const p = (await c.query(`select business_id as b, dia::text as dia, desde + make_interval(mins => $2) as h from camion_paradas where id = $1::bigint`, [id, min])).rows[0];
      const op = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test, details, confirmed_at) values (nextval('operations_order_seq')::text, 'order', 'hzl', $1, $2::uuid, 'confirmed', 'accepted', $4, $3, 1000, 60, 1060, $5, gen_random_uuid(), true, '{}', now()) returning id::text`, [p.b, u, p.h, o.modo ?? 'pickup', o.pago ?? 'app'])).rows[0].id;
      await c.query(`insert into operation_encargos (operation_id, clase, business_id, city_id, fecha, prep_from, cancel_until, modo, cobro_pct) values ($1::bigint, 'parada', $2, 'hzl', $3::date, $4::timestamptz - interval '15 minutes', $4::timestamptz - interval '15 minutes', $5, 100)`, [op, p.b, p.dia, p.h, o.modo ?? 'pickup']);
      if (!o.sinParada) await c.query(`insert into camion_pedidos (operation_id, parada_id, business_id, city_id, hora, lugar, vez) values ($1::bigint, $2::bigint, $3, 'hzl', $4, 'x', 0)`, [op, id, p.b, p.h]); return op; });
    const a1 = await pide(A, P1, 30); ok(!!a1 && (await q1(`select lugar from camion_pedidos where operation_id = $1::bigint`, [a1])).lugar === 'Estacionamiento del parque', 'el pedido guarda el lugar de la base, no el que se manda');
    ok(await pista(pide(A, P1, 30, { sinParada: true })) === 'encargo_forma', 'nunca queda un pedido sin su parada');
    ok(await pista(pide(A, P1, 30, { pago: 'local' })) === 'encargo_forma', 'sin pagar en la app, no'); { const op = (await q1(`select max(operation_id)::text as id from camion_pedidos where parada_id = $1::bigint`, [P1])).id; ok(await pista(como({ usuario: Z }, `insert into camion_pedidos (operation_id, parada_id, business_id, city_id, hora, lugar, vez) select operation_id, parada_id, business_id, city_id, hora, lugar, vez from (values ($1::bigint, $2::bigint, $3, 'hzl', now(), 'x', 0::smallint)) v(operation_id, parada_id, business_id, city_id, hora, lugar, vez)`, [op, P1, B])) !== '', 'nadie pone la parada del pedido de otro'); }
    ok(await pista(pide(A, P1, 40)) === 'camion_hora' && await pista(pide(A, P1, 165)) === 'camion_hora' && await pista(pide(A, P1, -15)) === 'camion_hora', 'solo a los cuartos de hora de la parada');
    const tres = await Promise.all([pista(pide(Z, P1, 30)), pista(pide(C, P1, 30)), pista(pide(Z, P1, 30))]); ok(tres.filter((x) => x === '').length === 1 && tres.filter((x) => x === 'camion_lleno').length === 2, `caben dos por hora: de tres a la vez entra uno (${J(tres)})`);
    const z2 = await pide(Z, P1, 60);
    const ve = async (de) => (await como(de, `select operation_id::text as id from camion_pedidos where parada_id = $1::bigint`, [P1])).map((r) => r.id);
    ok((await ve({ usuario: A })).join() === a1 && (await ve({ negocio: B })).length === 3 && (await ve({ negocio: B2 })).length === 0, 'cada quien ve el suyo; el negocio, los de su camión; otro, nada');
    ok(await pista(como({ negocio: B }, `update camion_pedidos set vez = 9 where parada_id = $1::bigint returning 1`, [P1]).then((r) => { if (r.length) throw new Error('cambió'); })) === '', 'ni el negocio los cambia a mano');

    console.log('3 · Cambiar de lugar');
    const mover = (de, id, lugar, punto) => como(de, `select camion_mover($1::bigint, $2, st_setsrid(st_makepoint($3, $4), 4326)::geography) as n`, [id, lugar, ...punto]).then((r) => r[0].n);
    ok(await pista(mover({ negocio: B2 }, P1, 'Otro lado', PUNTO)) !== '' && await pista(mover({ usuario: A }, P1, 'Otro lado', PUNTO)) !== '', 'solo lo mueve su negocio'); ok(await pista(mover({ negocio: B }, P1, 'Feria lejos', FILA)) === 'camion_lejos', 'ni a otra ciudad');
    ok(await mover({ negocio: B }, P1, 'Frente a la biblioteca', [-75.9801, 40.9568]) === 3, 'se les pregunta a los tres');
    const q = (id) => q1(`select q.*, p.desde, p.vez as pvez from camion_pedidos q join camion_paradas p on p.id = q.parada_id where q.operation_id = $1::bigint`, [id]); let x = await q(a1);
    ok(x.vez < x.pvez && +x.contesta_hasta === +x.desde && x.lugar === 'Estacionamiento del parque', 'el pedido no cambia solo: contesta hasta la hora de la parada');
    const acepta = (u, op) => como({ usuario: u }, `select camion_acepta($1::bigint) as r`, [op]).then((r) => r[0].r); ok(await pista(acepta(Z, a1)) !== '', 'nadie contesta por otro');
    ok(await acepta(A, a1) === true && (await q(a1)).lugar === 'Frente a la biblioteca' && await acepta(A, a1) === true, 'dice que sí, dos veces: queda en el lugar nuevo');
    const vuelve = async () => (await como(SIS, `select operation_id::text as id, por from camion_por_devolver(500) where parada_id = $1::bigint`, [P1])).map((r) => `${r.id}:${r.por}`);
    ok((await vuelve()).length === 0 && await pista(como({ negocio: B }, `select * from camion_por_devolver(5)`)) !== '', 'mientras contestan no se devuelve nada, y la lista es solo del sistema');
    await quieta(`update camion_pedidos set contesta_hasta = now() - interval '1 second' where operation_id = $1::bigint`, [z2]); ok(await acepta(Z, z2) === false && (await vuelve()).join() === `${z2}:cambio`, 'sin respuesta a tiempo, todo de vuelta; tarde ya no puede decir que sí');

    console.log('4 · Estoy aquí');
    ok(await pista(pon({ negocio: B }, P1, `estado = 'aqui'`)) === 'camion_hora', 'faltan dos días: todavía no');
    // La prueba adelanta el reloj de la parada (en la app no se puede).
    const reloj = (id, de, a) => quieta(`update camion_paradas set desde = now() + make_interval(mins => $2), hasta = now() + make_interval(mins => $3) where id = $1::bigint`, [id, de, a]);
    await reloj(P1, -40, 100); ok(await pista(pon({ negocio: B }, P1, `pregunta_at = now()`)) === 'camion_paso' && (await pon(SIS, P1, `pregunta_at = now()`)).length === 1 && await pista(pon(SIS, P1, `pregunta_at = now() + interval '1 minute'`)) === 'camion_paso', 'se le pregunta una sola vez, y solo el sistema');
    ok((await pon({ negocio: B }, P1, `estado = 'aqui'`)).length === 1 && !!(await parada(P1)).llego_at, 'llegó: queda la hora'); ok(await pista(mover({ negocio: B }, P1, 'Otra vez', PUNTO)) === 'camion_paso', 'ya estando ahí no se cambia de lugar');
    ok(await pista(pon({ negocio: B }, P1, `estado = 'terminada'`)) === 'camion_faltan' && (await q1(`select enabled from feature_flags where key = 'comida.camion_irse'`)).enabled === false, 'con pedidos por recoger no se puede ir, mientras «irse antes» siga apagado');
    { const g = async (min, si = true) => (await q1(`select camion_le_toca(now() + make_interval(secs => $1), now(), $2) as r`, [min * 60, si])).r; ok(await g(20) && await g(0) && await g(-29.9) && !(await g(-30)) && !(await g(-31)) && await g(-31, false), 'a quién se le devuelve: al que no le toca, al que lleva menos de 30 minutos, y al que no contestó el lugar nuevo'); } ok(await pista(pon(SIS, P1, `estado = 'no_llego'`)) === 'camion_paso', 'y ya no se puede decir que no llegó');
    await reloj(P1, -200, -1); ok((await pon(SIS, P1, `estado = 'terminada'`)).length === 1 && (await parada(P1)).se_fue_at <= new Date(), 'a su hora, termina sola');

    console.log('5 · No llegó, o la cancela');
    const P5 = await pub({ negocio: B }, B, { dias: 5 }), c5 = await pide(C, P5, 0), v5 = async () => (await como(SIS, `select operation_id::text as id, por from camion_por_devolver(500) where parada_id = $1::bigint`, [P5])).map((r) => `${r.id}:${r.por}`).join();
    ok(await pista(pon(SIS, P5, `estado = 'no_llego'`)) === 'camion_paso', 'antes de que termine no se da por no llegada'); await reloj(P5, -200, -1); ok(await pista(pon({ negocio: B }, P5, `estado = 'no_llego'`)) === 'camion_paso' && (await pon(SIS, P5, `estado = 'no_llego'`)).length === 1 && await v5() === `${c5}:no_llego`, 'terminó y nunca llegó: todo de vuelta');
    const P6 = await pub({ negocio: B }, B, { dias: 6 }), c6 = await pide(C, P6, 0); ok(await pista(pon({ negocio: B }, P6, `estado = 'cancelada'`)) === 'camion_motivo', 'para cancelar hay que decir qué pasó');
    // Pedir y cancelar a la vez: o entra y vuelve, o no entra. Nunca un pedido cobrado en una parada que ya no existe sin devolverse.
    const a6 = pide(A, P6, 15).then((id) => id, (e) => e.hint); await pon({ negocio: B }, P6, `estado = 'cancelada', motivo = 'Se dañó el generador.'`); const r6 = await a6, L6 = (await como(SIS, `select operation_id::text as id from camion_por_devolver(500) where parada_id = $1::bigint`, [P6])).map((r) => r.id);
    ok(L6.includes(c6) && (r6 === 'camion_cerrada' ? L6.length === 1 : L6.includes(r6)), `canceló mientras alguien pedía: nadie se queda sin su dinero (${r6 === 'camion_cerrada' ? 'no entró' : 'entró y vuelve'})`);
    ok(await pista(pide(A, P6, 30)) === 'camion_cerrada', 'cancelada, no se le pide'); const P7 = await pub({ negocio: B }, B, { dias: 7 }); await reloj(P7, -60, 29); await quieta(`update camion_paradas set desde = date_trunc('hour', desde) where id = $1::bigint`, [P7]); ok(await pista(pide(A, P7, 75)) !== '', 'a menos de 30 minutos de terminar, tampoco');
    await flag({ enabled: false, scope: 'all', cities: [] }); ok((await pon({ negocio: B }, P7, `estado = 'cancelada', motivo = 'Se acabó'`)).length === 1, 'apagado, lo que ya había se puede seguir cerrando');
  } finally { await flag(antes); }
});
