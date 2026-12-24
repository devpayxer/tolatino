// repartidor2-6 (24 dic, 1282) · Pasar un pedido que ya salió a otro repartidor, por el camino real de cada acción (panel y app del repartidor) y su efecto en la base:
// antes de recogerlo se cambia y lo saben los tres; después solo cambia de manos cuando la persona nueva confirma. Permisos, carreras, alcohol, vencimiento y quién firmó cada mensaje.
// Precondiciones propias (corre dos veces seguidas). Uso: node pruebas/e2e/repartidor-pase-base.cjs (DATABASE_URL).
// Cada comprobación sale con su ✓ (arnés de pruebas/lib/sq2-comun.cjs).
const crypto = require('crypto');
const { arnes } = require('../lib/sq2-comun.cjs');

(async () => {
  const H = arnes(), { P, q1, db, ok, igual, noOk, noMsg, sinAcceso, n1, filas } = H;
  const Pz = P.accion('app/panel/acciones-repartidores'), Rp = P.accion('app/repartidor/acciones'), PASE = P.accion('lib/repartidor-pase'), OF = P.accion('lib/repartidor-ofertas'), REP = P.accion('lib/repartidor');
  try {
    const dueno = await H.persona('Duena'), otro = await H.persona('Otro'), sinDlv = await H.persona('SinDlv'), r1 = await H.persona('Beto'), r2 = await H.persona('Carla'), r3 = await H.persona('Dani'), cli = await H.persona('Cliente');
    const B = (await H.negocio('NEG-FOOD', dueno, 'Cocina de prueba')).id, B2 = (await H.negocio('NEG-FOOD', otro)).id;
    await P.equipoCon(B, sinDlv, ['cat'], 'Sin entrega');
    const rep = async (b, u, nombre) => (await q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind, vehicle, online, accepted_at, invite_code)
      select $1, 'hzl', $2::uuid, $3, phone, 'active', 'fixed', 'auto', true, now(), null from users where id = $2::uuid returning id::text`, [b, u, nombre])).id;
    const d1 = await rep(B, r1, 'Beto Uno'), d2 = await rep(B, r2, 'Carla Dos'), d3 = await rep(B, r3, 'Dani Tres'), dx = await rep(B2, otro, 'Otro Cuatro');
    const pedido = async (o = {}) => {
      const num = (await q1(`select nextval('operations_order_seq')::text as n`)).n;
      await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, confirmed_at, client_key, is_test, alcohol, details)
        values ($1, 'order', 'hzl', $2, $3, 'confirmed', $4, 'delivery', 'entrega', 1000, 0, 1000, now(), now(), $5, true, false, '{"to":{"street":"123 Calle de prueba"}}'::jsonb) returning id`, [num, o.b ?? B, cli, o.stage ?? 'ready', crypto.randomUUID()]);
      return num;
    };
    const op = async (n) => q1(`select o.id::text, o.driver_id::text as driver, o.stage, o.status from operations o where o.number = $1`, [n]);
    const h = async (n) => q1(`select h.id::text, h.status, h.meet, h.told, h.from_driver::text as de, h.to_driver::text as para, h.reason, h.decided_at is not null as cuando from delivery_handoffs h join operations o on o.id = h.operation_id where o.number = $1 order by h.id desc limit 1`, [n]);
    const avis = async (n, tpl, u) => n1(`select count(*)::int as n from notifications where ref_id = $1 and tpl = $2 and ($3::uuid is null or user_id = $3::uuid)`, [n, tpl, u ?? null]);
    const como = async (u) => { await P.sinSesion(); await P.sesion(u); };
    const LUGAR = 'Gasolinera de Broad y Church', pasar = (n, a = d2, r = 'vehiculo', l = LUGAR) => Pz.repPasar(B, n, a, r, l);
    const enCamino = async (d = d1, u = r1) => { const n = await pedido(); await como(dueno); if (!(await Pz.repAsignar(B, n, d)).ok) throw new Error('no se asignó'); await como(u); const r = await Rp.repPaso(n, 'recogi'); if (!r.ok) throw new Error(`recogi: ${r.msg.es}`); await como(dueno); return n; };
    const cierra = (n) => q1(`update operations set status = 'cancelled', cancelled_at = now() where number = $1 returning id`, [n]);

    console.log('1 · Antes de recogerlo: cambia sin más, y lo saben los tres');
    await como(dueno); const a = await pedido();
    ok((await Pz.repAsignar(B, a, d1)).ok && await avis(a, 'drv_cambio') === 0, 'la primera vez no es un cambio: al cliente no se le dice nada');
    await como(r1); await Rp.repPaso(a, 'empezar'); await como(dueno);
    ok((await Pz.repAsignar(B, a, d2)).ok && (await op(a)).driver === d2, 'pasa a otra persona directamente');
    igual([await avis(a, 'drv_cambio', cli), await avis(a, 'drv_quitado', r1), await avis(a, 'drv_assigned', r2)], [1, 1, 1], 'avisos: al cliente, al de antes y al nuevo');
    igual((await REP.misEntregas(r2, a))[0].empezo, false, 'quien lo toma no aparece como si ya hubiera salido por él');
    ok((await Pz.repAsignar(B, a, d2)).ok && await avis(a, 'drv_cambio', cli) === 1, 'asignarlo a quien ya lo lleva no repite avisos');
    noOk(await pasar(a, d1), 'sin recoger no se «pasa»: se cambia directamente');
    ok((await Pz.repAsignar(B, a, null)).ok && await avis(a, 'drv_quitado', r2) === 1, 'al quitárselo, esa persona lo sabe'); ok((await Pz.repAsignar(B, a, d3)).ok && await avis(a, 'drv_cambio', cli) === 2, 'y al dárselo después a otra, el cliente también'); await cierra(a);

    console.log('2 · Ya salió: solo cambia cuando la persona nueva confirma');
    const n = await enCamino();
    noOk(await Pz.repAsignar(B, n, d2), 'asignarlo a otra persona directamente ya no se puede');
    igual((await op(n)).driver, d1, 'y sigue siendo del primero');
    noOk(await pasar(n, d2, 'porque sí'), 'la razón sale de la lista'); noOk(await pasar(n, d2, 'vehiculo', ''), 'sin punto de encuentro no'); noOk(await pasar(n, d2, 'vehiculo', 'llámame al 570-555-0199'), 'en el punto de encuentro no van teléfonos');
    noOk(await pasar(n, d1), 'no a quien ya lo lleva'); noOk(await pasar(n, dx), 'ni a un repartidor de otro negocio');
    await como(sinDlv); sinAcceso(await pasar(n), 'del equipo pero sin Entrega ni Pedidos: no'); igual(await Pz.repPasarVer(B, n), null, 'ni lo ve');
    await como(otro); sinAcceso(await pasar(n), 'el dueño de otro negocio: no'); noOk(await Pz.repPasar(B2, n, dx, 'vehiculo', LUGAR), 'ni desde el suyo');
    await como(dueno); ok((await pasar(n)).ok, 'el negocio lo pide');
    noOk(await pasar(n, d3), 'una petición a la vez');
    let x = await h(n); igual([x.status, x.de, x.para, x.reason, x.meet], ['open', d1, d2, 'vehiculo', LUGAR], 'queda la petición con su razón y su lugar');
    igual([(await op(n)).driver, await avis(n, 'drv_pasar', r2), await avis(n, 'drv_pasar_tu', r1), await avis(n, 'drv_cambio')], [d1, 1, 1, 0], 'lo saben los dos; el pedido no ha cambiado y el cliente no recibe nada todavía');
    const v2 = await PASE.misPases(r2), v1 = await PASE.misPases(r1);
    ok(v2.length === 1 && v2[0].entra && v2[0].otro === 'Beto' && v2[0].donde === LUGAR && !/123/.test(v2[0].calle), 'quien lo recibe ve de quién, dónde y la calle sin número'); ok(v1.length === 1 && !v1[0].entra && v1[0].otro === 'Carla', 'quien lo entrega ve a quién');
    igual((await Pz.repPasarVer(B, n)).para, 'Carla Dos', 'y el panel, a quién se espera'); igual((await PASE.misPases(r3)).length, 0, 'nadie más lo ve');
    await como(r3); noMsg(await Rp.repPaseResponder(x.id, true), 'otra persona no lo puede confirmar'); await como(r1); noMsg(await Rp.repPaseResponder(x.id, true), 'ni quien lo lleva');
    await P.sinSesion(); noMsg(await Rp.repPaseResponder(x.id, true), 'ni sin sesión');
    await como(r1); await q1(`insert into delivery_messages (operation_id, city_id, driver_id, kind, body) select id, city_id, driver_id, 'texto', 'Voy saliendo' from operations where number = $1 returning id`, [n]);
    await como(r2); const [t1, t2] = await Promise.all([Rp.repPaseResponder(x.id, true), Rp.repPaseResponder(x.id, true)]);
    ok(t1.ok && t2.ok, 'dos toques a la vez: los dos dicen que sí y cambia una vez'); x = await h(n);
    igual([(await op(n)).driver, (await op(n)).stage, x.status, x.meet, x.cuando], [d2, 'on_the_way', 'accepted', null, true], 'cambia de manos en camino, con su hora, y el punto de encuentro se borra');
    igual([await avis(n, 'drv_cambio', cli), await avis(n, 'drv_pasado', r1), await avis(n, 'biz_pasar_ok', dueno)], [1, 1, 1], 'lo saben el cliente, el primero y el negocio');
    ok((await OF.mensajesDelPedido((await op(n)).id, { usuario: cli })).every((m) => m.de === 'Beto'), 'lo que escribió el primero sigue firmado por el primero');
    await como(r1); noMsg(await Rp.repPaso(n, 'entregado', 1000), 'el primero ya no lo puede cerrar');
    // 0829 · Lo que dijo que cobró queda por decidir: hasta entonces el pedido espera; decidido que no, sigue con la persona nueva.
    await como(dueno); const co = (await Pz.repCobros(B, { numero: n })).filas; ok(co.length === 1 && co[0].loLleva === 'Carla Dos' && (await op(n)).driver === d2, 'su cobro queda por decidir y el pedido sigue con la persona nueva');
    ok((await Pz.repCobroDecidir(B, co[0].id, 'no_cobro', 'Lo cobra la persona nueva')).ok, 'el negocio dice que no cobró');
    await como(r2); ok((await Rp.repPaso(n, 'llegue')).ok && (await Rp.repPaso(n, 'entregado', 1000)).ok && (await op(n)).status === 'done', 'la persona nueva lo termina');
    await PASE.vencerPases(); igual(await avis(n, 'drv_pasar_no'), 0, 'y una que se hizo no avisa que no se hizo');

    console.log('3 · Las que no se hacen');
    let m = await enCamino(); await pasar(m); await como(r2); ok((await Rp.repPaseResponder((await h(m)).id, false)).ok, '«No puedo»');
    igual([(await op(m)).driver, (await h(m)).status, await avis(m, 'biz_pasar_no', dueno), await avis(m, 'drv_pasar_no', r1), await avis(m, 'drv_cambio')], [d1, 'declined', 1, 1, 0], 'sigue con el primero; lo saben el negocio y el primero');
    await como(dueno); ok((await pasar(m)).ok && (await Pz.repPasarCancelar(B, m)).ok, 'el negocio lo pide otra vez y lo cancela'); igual([(await h(m)).status, await avis(m, 'drv_pasar_no', r2)], ['cancelled', 1], 'y la otra persona lo sabe');
    noOk(await Pz.repPasarCancelar(B, m), 'cancelar dos veces: ya no está pendiente');
    await pasar(m); const viva = (await h(m)).id; await como(r1); ok((await Rp.repPaso(m, 'llegue')).ok && (await h(m)).status === 'open', 'mientras tanto el primero sigue: marcar «Llegué» no la cierra');
    ok((await Rp.repPaso(m, 'entregado', 1000)).ok, 'y puede entregarlo él'); igual((await h(m)).status, 'cancelled', 'entregado: la base cierra la petición');
    await como(r2); noMsg(await Rp.repPaseResponder(viva, true), 'y ya no se puede confirmar'); igual((await op(m)).driver, d1, 'un pedido entregado no cambia de repartidor');
    await PASE.vencerPases(); await PASE.vencerPases(); igual(await avis(m, 'drv_pasar_no', r2), 2, 'a quien esperaba se le dice una vez (más la de antes)');
    m = await enCamino(); await pasar(m); const cl = await db.connect(); try { await cl.query(`begin`); await cl.query(`set local session_replication_role = replica`); await cl.query(`update delivery_handoffs set expires_at = now() - interval '1 minute' where id = $1::bigint`, [(await h(m)).id]); await cl.query('commit'); } finally { cl.release(); }
    await como(r2); noMsg(await Rp.repPaseResponder((await h(m)).id, true), 'vencida no se confirma'); await Promise.all([PASE.vencerPases(), PASE.vencerPases()]);
    igual([(await h(m)).status, await avis(m, 'biz_pasar_no', dueno), await avis(m, 'drv_pasar_no', r2)], ['expired', 1, 1], 'el barrido la vence y avisa una sola vez');

    console.log('4 · Quién la puede recibir');
    const ocu = await enCamino(d3, r3); noOk(await pasar(m, d3), 'quien ya lleva un viaje: no');
    await pasar(m); const lleva = await pedido(); await q1(`update operations set driver_id = $2::bigint where number = $1 returning id`, [lleva, d2]);
    await como(r2); noMsg(await Rp.repPaseResponder((await h(m)).id, true), 'si tomó otro viaje entre medias, no lo confirma'); igual((await op(m)).driver, d1, 'y no cambia'); await cierra(lleva);
    await q1(`update delivery_drivers set status = 'removed' where id = $1::bigint returning id`, [d2]); noMsg(await Rp.repPaseResponder((await h(m)).id, true), 'quien salió del equipo tampoco'); await q1(`update delivery_drivers set status = 'active' where id = $1::bigint returning id`, [d2]);
    await como(dueno); await REP.quitarRepartidor(B, d2, 'prueba'); await PASE.vencerPases(); igual([(await h(m)).status, await avis(m, 'biz_pasar_no', dueno)], ['declined', 2], 'si lo quitan del equipo, la petición se cierra y el negocio lo sabe'); await q1(`update delivery_drivers set status = 'active' where id = $1::bigint returning id`, [d2]); await pasar(m);
    await cierra(m); igual((await h(m)).status, 'cancelled', 'cancelado el pedido, se cierra');

    console.log('5 · Nadie lo lleva y ya salió: se le pide a una persona, desde el local');
    await como(dueno); ok((await Pz.repAsignar(B, ocu, null)).ok, 'se lo quitan en camino'); noMsg(await OF.ofrecer(B, ocu, dueno, null), 'no se ofrece a todos');
    ok((await Pz.repAsignar(B, ocu, d2)).ok, 'asignarlo'); igual([(await op(ocu)).driver, (await h(ocu)).status, (await h(ocu)).de, await avis(ocu, 'drv_pasar', r2)], [null, 'open', null, 1], 'espera a que confirme que lo tiene');
    await como(r2); ok((await Rp.repPaseResponder((await h(ocu)).id, true)).ok && (await op(ocu)).driver === d2, 'confirma y es suyo'); await cierra(ocu);

    const dado = await pedido(); await como(dueno); await Pz.repAsignar(B, dado, d1); await q1(`insert into delivery_codes (operation_id, city_id, recogida, cliente, recogido_at) select id, city_id, '1111', '2222', now() from operations where number = $1 on conflict (operation_id) do update set recogido_at = now() returning operation_id`, [dado]);
    noOk(await Pz.repAsignar(B, dado, d2), 'el negocio ya se lo dio (sin «Recogí»): tampoco se asigna de un toque'); await Pz.repAsignar(B, dado, null);
    noMsg(await OF.ofrecer(B, dado, dueno, null), 'ni quitándoselo primero se ofrece a todos'); ok((await Pz.repAsignar(B, dado, d2)).ok && (await op(dado)).driver === null && (await h(dado)).status === 'open', 'ni se asigna sin que lo confirme'); await cierra(dado);
    igual(await n1(`select count(*)::int as n from notifications where ref_id = $1 and body like '%Broad%'`, [n]), 0, 'el lugar de encuentro no queda escrito en ningún aviso');

    console.log('5b · Sacarla del equipo justo cuando confirma: nadie se traba');
    let malas = 0; for (let k = 0; k < 12; k++) {
      const r9 = await H.persona(`Cruce${k}`), d9 = await rep(B, r9, `Cruce ${k}`), m9 = await enCamino(); await pasar(m9, d9); const h9 = (await h(m9)).id;
      const R = await Promise.allSettled([PASE.responderPase(r9, h9, true), REP.quitarRepartidor(B, d9, 'Prueba de cruce')]); malas += R.filter((z) => z.status === 'rejected').length;
      const f = await h(m9), o9 = await op(m9); if (f.status === 'open' || (f.status === 'accepted') !== (o9.driver !== d1)) malas++; await cierra(m9);
    }
    igual(malas, 0, 'doce cruces: siempre un final claro y ningún error');

    console.log('6 · La base');
    const lanza = async (s, v) => { try { await db.query(s, v); return false; } catch { return true; } };
    const cerrada = (await filas(`select id::text from delivery_handoffs where status = 'accepted' and business_id = $1 limit 1`, [B]))[0].id;
    ok(await lanza(`update delivery_handoffs set status = 'open', decided_at = null where id = $1::bigint`, [cerrada]) && await lanza(`delete from delivery_handoffs where id = $1::bigint`, [cerrada]), 'una decidida no se reabre ni se borra');
    ok(await n1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'pedido.pasar_repartidor' and after->>'razon' = 'vehiculo'`, [B]) >= 4, 'cada petición queda en la auditoría con su razón');
  } catch (e) { H.cae(e); }
  await H.fin();
})();
