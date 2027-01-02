// 5 dic (9w-12i2) · El Mandao del lado de quien lo pide: las salidas de «Nadie lo tomó», quitar el link, lo devuelto, el link que no salió, cancelar con
// minutos gratis y el Mandao viejo sin tope. De punta a punta con los archivos REALES (apps/web/lib/mandao-cliente.ts, mandao-vista.ts, reparto-envios.ts,
// repartidor-dinero.ts, repartidor-ofertas.ts, mandao-avisos.ts; pruebas/lib/mandao-prueba.cjs) en UNA transacción que se deshace al final
// (pruebas/lib/envios-prueba.cjs). Stripe, la ruta y el proveedor de SMS son de mentira (mandao-prueba.cjs); el despacho es el real (X.D).
//   1. «Intentar de nuevo»: el mismo precio (aunque la cotización ya venció, con su tarifa vigente), el que vio la persona, el tramo se mueve antes de
//      retener, doble toque, banco que rechaza, el banco que pide verificar, Stripe sin respuesta, lo retenido de antes sin soltar, el tope, la tarifa que
//      cambió y la cuenta en borrado.
//   2. «Programarlo»: la hora (15 min, 6 días), la base (solo con su marca y desde «nadie lo tomó»), doble toque y el banco que rechaza (se cancela sin cargo).
//   3. «Quitar el link»: solo de SU Mandao, deja de abrir, y «Reenviar link» manda otro.
//   4. Lo «Devuelto» no se califica ni deja propina (ni por la pantalla ni por la acción).
//   5. El tope de SMS que se llena entre el chequeo y el link: el Mandao queda pedido y se dice por qué (y «Reenviar link»).
//   6. Cancelar (B5): gratis los primeros minutos tras aceptar y mientras el repartidor no se acerca; con cargo acercándose o en «llegué a recoger».
//   7. El Mandao viejo de «la pone la otra persona» sin tope guardado: se cobra con el tope de hoy, nunca sin tope.
// Uso: DATABASE_URL=… node pruebas/e2e/mdo9w12i2.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();
const msg = (r) => (r && !r.ok ? r.msg.es : 'ok');

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { v1, suelta, falla, atrasar, pide, otroUsuario, P, D, SUELTA, asignar, indep, uIndep, punto } = X;
    const K = await montarMandao(X);
    const { M, E, H, SMS, PAGOS, casa, contacto, base, pedir, legs, op, cambiarTarifa } = K;
    const V = cargar('apps/web/lib/mandao-vista.ts', { './dinero-comun': cargar('apps/web/lib/dinero-comun.ts'), './zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }) });
    const dir = await casa(pide);
    // 9w-12l1 (B-1) · Cada Mandao manda SU link por SMS (antes solo con «la pone la otra persona»): esta prueba pide varios Mandaos a las mismas personas
    // en el día y no prueba los topes de SMS (son de mdo9w12h2 y mdo9w12l1): se suben a su máximo de Configuración.
    await X.suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    // 9w-12l1 (C-3/C-9) · «Intentar de nuevo» tiene tope (5 por Mandao de fábrica): esta prueba lo intenta más veces sobre el mismo Mandao para probar
    // el dinero de cada intento; el tope lo prueba mdo9w12l1.
    await X.suelta(`insert into platform_config (key, value) values ('mandao_otra_vez_pedido', '20'::jsonb), ('mandao_otra_vez_persona_dia', '50'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    const cfg = (k, v) => suelta(`insert into platform_config (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value`, [k, JSON.stringify(v)]);
    const estadoDe = async (leg) => (await v1(`select status from delivery_legs where id = $1::bigint`, [leg])).status;
    const vivos = async (leg) => (await suelta(`select idem_key as k, kind, status, failure_code as fc, pi from leg_charges where leg_id = $1::bigint and status in ('pending', 'held') order by id`, [leg])).rows;
    const todos = async (leg) => (await v1(`select count(*)::int as n from leg_charges where leg_id = $1::bigint`, [leg])).n;
    const seg = (numero) => M.seguimientoMandao(pide, numero);
    // «Nadie lo tomó» por el camino real: la búsqueda pasó sus minutos y el barrido del despacho la agota (y suelta lo retenido).
    const nadie = async (leg) => {
      await atrasar(`update delivery_searches set started_at = now() - interval '1 hour', deadline_at = now() - interval '1 second' where leg_id = $1::bigint and ended_at is null`, [leg]);
      await D.barrerDespacho();
      return estadoDe(leg);
    };
    const pedido = async (nombre, o = {}) => {
      const c = await contacto(pide, nombre);
      const { r } = await pedir(pide, base(pide, c, dir, o));
      if (!r.ok) throw new Error(`pedir (${nombre}): ${r.msg.es}`);
      const [l] = await legs(r.numero);
      return { numero: r.numero, leg: l.id, op: await op(r.numero) };
    };
    const precioQ = async (leg) => (await v1(`select q.customer_price_cents as p from delivery_legs l join delivery_quotes q on q.id = l.quote_id where l.id = $1::bigint`, [leg])).p;
    const rechazo = { ok: false, codigo: 'card_declined', mensaje: { es: 'Tu banco rechazó la tarjeta.', en: 'Your bank declined the card.' } };

    console.log('\n1. «Nadie lo tomó» → «Intentar de nuevo»');
    const a = await pedido('Ana Otra', { propinaCents: 300 });
    ok(await nadie(a.leg) === 'no_driver' && (await vivos(a.leg)).length === 0, 'nadie lo tomó (el despacho real) y lo retenido se soltó');
    const precioA = (await precioQ(a.leg)) + 300;
    const sA = await seg(a.numero);
    ok(sA.estado === 'sin_repartidor' && sA.sinRepartidor && sA.sinRepartidor.precioCents === precioA && sA.sinRepartidor.programar === true && sA.sinRepartidor.seq === 1,
      `el seguimiento ofrece «Intentar de nuevo · ${sA.sinRepartidor?.precioCents}» (el viaje que pagó + la propina) y «Programarlo»`);
    const vA = V.vistaSeg(sA, null, { mandao: [], llamar: false });
    ok(vA.otraVez && vA.otraVez.cents === precioA && /^\$\d/.test(vA.otraVez.precio) && /^\d{4}-\d{2}-\d{2}$/.test(vA.otraVez.hastaDia), `la vista lleva el precio en palabras (${vA.otraVez?.precio}) y hasta qué día se programa (${vA.otraVez?.hastaDia})`);
    // La cotización atada ya venció (con la MISMA tarifa): el precio es el que pagó, no se vuelve a cotizar.
    await atrasar(`update delivery_quotes set expires_at = now() - interval '1 hour' where id = (select quote_id from delivery_legs where id = $1::bigint)`, [a.leg]);
    const r0 = await M.reintentarMandao(pide, a.numero, precioA - 1);
    ok(!r0.ok && r0.precioCents === precioA && await estadoDe(a.leg) === 'no_driver', `con otro precio a la vista no se mueve ni se cobra nada: «${msg(r0)}»`);
    const r0b = await M.reintentarMandao(otroUsuario, a.numero, precioA);
    ok(!r0b.ok && /no existe/.test(msg(r0b)), 'el Mandao de otra persona «no existe»');
    const sqlOtro = await falla(`select mandao_reintentar($1::bigint, $2::uuid)`, [a.leg, otroUsuario]);
    ok(/mandao: ese Mandao no existe/.test(sqlOtro ?? ''), 'la base tampoco deja que otra persona lo mueva');
    const nPag = PAGOS.filter((p) => p.que === 'retener').length;
    const r1 = await M.reintentarMandao(pide, a.numero, precioA);
    const vA1 = await vivos(a.leg);
    ok(r1.ok && r1.estado === 'buscando' && ['searching', 'offered'].includes(await estadoDe(a.leg)), `otra vez buscando (${await estadoDe(a.leg)})`);
    ok(vA1.length === 2 && vA1.every((c) => c.status === 'held') && vA1.some((c) => c.kind === 'leg' && /^tramo:mdo-otra:[0-9a-f-]{36}:1:0$/.test(c.k)) && vA1.some((c) => c.kind === 'tip' && /:tip:0$/.test(c.k)),
      'se retuvo otra vez el viaje y la propina, con la llave de ese intento');
    const ev = (await v1(`select actor_role as r, note from delivery_leg_events where leg_id = $1::bigint and to_status = 'searching' order by id desc limit 1`, [a.leg]));
    ok(ev.r === 'requester' && /Intentar de nuevo/.test(ev.note), 'el paso queda en el historial del tramo como de quien lo pidió');
    const r1b = await M.reintentarMandao(pide, a.numero, precioA);
    ok(r1b.ok && (await vivos(a.leg)).length === 2 && PAGOS.filter((p) => p.que === 'retener').length === nPag + 2, 'doble toque: un solo cobro (nada más se retiene)');
    // Lo que se retuvo esta vez se suelta igual si otra vez nadie lo toma; el siguiente intento lleva otra llave.
    ok(await nadie(a.leg) === 'no_driver' && (await vivos(a.leg)).length === 0, 'otra vez nadie: lo retenido de este intento se suelta');
    // La cotización vencida solo vale para «otra vez» con el tramo recién movido por quien lo pidió: en «nadie lo tomó», o con otra llave, la base no la acepta.
    const vence = (k) => falla(`insert into leg_charges (leg_id, kind, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, idem_key, simulated)
      select l.id, 'leg', l.operation_id, $2::uuid, l.quote_id, 1, 1, 0, $3, true from delivery_legs l where l.id = $1::bigint`, [a.leg, pide, k]);
    const v1a = await vence('tramo:mdo-otra:prueba-nadie');
    await atrasar(`update delivery_legs set status = 'searching' where id = $1::bigint`, [a.leg]);
    const v1b = await vence('tramo:mdo:prueba-otra-llave');
    await atrasar(`update delivery_legs set status = 'no_driver' where id = $1::bigint`, [a.leg]);
    ok(/venció/.test(v1a ?? '') && /venció/.test(v1b ?? ''), 'la base no acepta la cotización vencida fuera de «otra vez» (tramo en «nadie lo tomó», u otra llave)');

    console.log('\n   El banco: rechaza, pide verificar, no contesta');
    H.alRetener = async () => rechazo;
    const r2 = await M.reintentarMandao(pide, a.numero, precioA);
    H.alRetener = null;
    ok(!r2.ok && /rechazó/.test(msg(r2)) && /No se te cobró nada/.test(msg(r2)) && await estadoDe(a.leg) === 'no_driver' && (await vivos(a.leg)).length === 0,
      `tarjeta rechazada: vuelve a «nadie lo tomó» sin cobrar nada: «${msg(r2)}»`);
    // El banco pide verificar: el tramo espera SIN ofrecerse (sin dinero retenido el despacho no ofrece) y la vuelta de la hoja usa la misma llave.
    let piV = null;
    H.alRetener = async (o) => { piV = `pi_3ds_${o.idem}`; return { ok: true, estado: 'accion', pi: piV }; };
    const r3 = await M.reintentarMandao(pide, a.numero, precioA);
    H.alRetener = null;
    const v3 = await vivos(a.leg);
    ok(r3.ok && r3.estado === 'buscando' && await estadoDe(a.leg) === 'searching' && v3.length === 1 && v3[0].status === 'pending' && v3[0].pi === piV && /:1:2$/.test(v3[0].k),
      'el banco pide verificar: el cobro queda pendiente con su intento (llave del intento 2) y el tramo no se ofrece todavía');
    ok(!(await v1(`select count(*)::int as n from delivery_offers where leg_id = $1::bigint and status = 'open'`, [a.leg])).n, 'sin dinero retenido, ninguna oferta abierta');
    // La misma llave en Stripe es el mismo intento (ya confirmado): devuelve ESE pi, retenido.
    H.alRetener = async (o) => (o.idem === `tramo-${v3[0] && (await v1(`select id::text from leg_charges where pi = $1`, [piV])).id}` ? { ok: true, estado: 'retenido', pi: piV } : null);
    const r3b = await M.reintentarMandao(pide, a.numero, precioA);
    H.alRetener = null;
    const v3b = await vivos(a.leg);
    ok(r3b.ok && v3b.length === 2 && v3b.every((c) => c.status === 'held') && v3b.some((c) => /:1:2$/.test(c.k)) && ['searching', 'offered'].includes(await estadoDe(a.leg)),
      'confirmado en la hoja: la misma llave retiene (no cobra dos veces) y ahora sí busca');
    ok(await nadie(a.leg) === 'no_driver', 'otra vez nadie');
    // Stripe no contesta: no se sabe si retuvo; el cobro sigue pendiente y el siguiente toque lo manda con la MISMA llave.
    H.alRetener = async () => ({ ok: false, codigo: 'sin_respuesta', mensaje: { es: 'Sin respuesta.', en: 'No answer.' } });
    const r4 = await M.reintentarMandao(pide, a.numero, precioA);
    H.alRetener = null;
    const v4 = await vivos(a.leg);
    ok(!r4.ok && /no respondió/.test(msg(r4)) && await estadoDe(a.leg) === 'no_driver' && v4.length === 1 && v4[0].status === 'pending' && !v4[0].pi && /:1:3$/.test(v4[0].k),
      `Stripe sin respuesta: vuelve a «nadie lo tomó» y el cobro queda pendiente (no se marca fallido a ciegas): «${msg(r4)}»`);
    const sA4 = await seg(a.numero);
    ok(sA4.sinRepartidor && 'precioCents' in sA4.sinRepartidor, 'con su propio cobro pendiente, se puede volver a intentar');
    const r4b = await M.reintentarMandao(pide, a.numero, precioA);
    const v4b = await vivos(a.leg);
    ok(r4b.ok && v4b.length === 2 && v4b.every((c) => c.status === 'held') && (await suelta(`select 1 from leg_charges where leg_id = $1::bigint and idem_key like '%:1:3'`, [a.leg])).rowCount === 1,
      'el siguiente toque usa la misma llave (un solo cobro de ese intento) y retiene');
    ok(await nadie(a.leg) === 'no_driver', 'otra vez nadie');
    // Revisión de 9w-12i2 · El banco pide verificar SOLO la propina (el viaje ya quedó retenido y el tramo busca): el siguiente toque la termina con la
    // misma llave (antes decía «buscando» y la propina se quedaba pendiente para siempre: el repartidor sin su propina).
    let piT = null;
    H.alRetener = async (o) => (o.meta.kind === 'tip' ? (piT = `pi_3ds_${o.idem}`, { ok: true, estado: 'accion', pi: piT }) : null);
    const r5 = await M.reintentarMandao(pide, a.numero, precioA);
    H.alRetener = null;
    const v5 = await vivos(a.leg), v5l = v5.find((c) => c.kind === 'leg'), v5t = v5.find((c) => c.kind === 'tip');
    ok(r5.ok && v5.length === 2 && v5l?.status === 'held' && v5t?.status === 'pending' && v5t.pi === piT && await estadoDe(a.leg) === 'searching',
      'el banco pide verificar la propina: el viaje queda retenido y la propina pendiente con su intento');
    H.alRetener = async (o) => (o.meta.kind === 'tip' ? { ok: true, estado: 'retenido', pi: piT } : null);
    const nPag5 = PAGOS.filter((p) => p.que === 'retener').length;
    const r5b = await M.reintentarMandao(pide, a.numero, precioA);
    H.alRetener = null;
    const v5b = await vivos(a.leg);
    ok(r5b.ok && v5b.length === 2 && v5b.every((c) => c.status === 'held') && v5b.find((c) => c.kind === 'tip').pi === piT && PAGOS.filter((p) => p.que === 'retener').length === nPag5 + 1
      && ['searching', 'offered'].includes(await estadoDe(a.leg)), 'confirmada en la hoja: el siguiente toque retiene la propina con la misma llave (y el viaje no se retiene otra vez)');
    // Con el viaje ya ofrecido a un repartidor, otro toque no le quita la oferta (buscarRepartidor solo si sigue buscando).
    const of5 = (await v1(`select coalesce(max(id), 0)::text as id, count(*) filter (where status = 'open')::int as n from delivery_offers where leg_id = $1::bigint`, [a.leg]));
    const r5c = await M.reintentarMandao(pide, a.numero, precioA);
    const of5b = (await v1(`select coalesce(max(id), 0)::text as id, count(*) filter (where status = 'open')::int as n from delivery_offers where leg_id = $1::bigint`, [a.leg]));
    ok(r5c.ok && of5b.id === of5.id && of5b.n === of5.n, 'otro toque con el viaje ya buscando u ofrecido no mueve nada');
    ok(await nadie(a.leg) === 'no_driver' && (await vivos(a.leg)).length === 0, 'otra vez nadie (todo suelto)');
    // Revisión de 9w-12i2 · La retención huérfana: mientras Stripe retiene, el cobro deja de estar pendiente (lo marca fallido quien cancela o el barrido,
    // sinRepartidorDetalle). Lo recién retenido se suelta en el acto y se dice que no (antes: «retenido» con la fila fallida y Stripe reteniendo).
    let piH = null;
    H.alRetener = async (o) => {
      if (o.meta.kind === 'leg') { piH = `pi_sim_${o.idem}`; await suelta(`update leg_charges set status = 'failed', failure_code = 'sin_repartidor' where id = $1::bigint and status = 'pending'`, [o.meta.leg_charge]); }
      return null;
    };
    const r6 = await M.reintentarMandao(pide, a.numero, precioA);
    H.alRetener = null;
    ok(!r6.ok && /ya terminó/.test(msg(r6)) && /No se te cobró nada/.test(msg(r6)) && !!piH && PAGOS.some((p) => p.que === 'soltar' && p.pi === piH) && await estadoDe(a.leg) === 'no_driver' && (await vivos(a.leg)).length === 0,
      `el cobro dejó de estar pendiente mientras Stripe retenía: lo retenido se suelta y no se cobra nada: «${msg(r6)}»`);

    console.log('\n   Lo que todavía no se soltó, el tope, la tarifa y la cuenta en borrado');
    const b = await pedido('Beto Suelta');
    const piB = (await v1(`select pi from leg_charges where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [b.leg])).pi;
    SUELTA.fallan[piB] = 1;
    ok(await nadie(b.leg) === 'no_driver' && (await vivos(b.leg)).length === 1, 'nadie lo tomó y Stripe todavía no soltó lo retenido');
    const sB = await seg(b.numero);
    const rB = await M.reintentarMandao(pide, b.numero, await precioQ(b.leg));
    ok(sB.sinRepartidor && 'no' in sB.sinRepartidor && /soltando/.test(sB.sinRepartidor.no.es) && !rB.ok && /soltando/.test(msg(rB)) && await estadoDe(b.leg) === 'no_driver',
      `con lo de antes sin soltar no se retiene otra vez (nunca dos retenciones): «${msg(rB)}»`);
    // Revisión de 9w-12i2 · Tampoco lo retenido de un «otra vez» anterior que el barrido todavía está soltando (con SU llave pasaba: el barrido lo soltaba
    // con el tramo ya buscando u ofrecido, un viaje sin dinero).
    const b2 = await pedido('Bea Otra');
    await nadie(b2.leg);
    const rB2 = await M.reintentarMandao(pide, b2.numero, await precioQ(b2.leg));
    const piB2 = (await v1(`select pi from leg_charges where leg_id = $1::bigint and kind = 'leg' and status = 'held'`, [b2.leg])).pi;
    SUELTA.fallan[piB2] = 1;
    ok(rB2.ok && await nadie(b2.leg) === 'no_driver' && (await vivos(b2.leg)).length === 1, 'otra vez nadie y Stripe todavía no soltó lo de ESE intento');
    const rB3 = await M.reintentarMandao(pide, b2.numero, await precioQ(b2.leg));
    ok(!rB3.ok && /soltando/.test(msg(rB3)) && await estadoDe(b2.leg) === 'no_driver' && (await vivos(b2.leg)).length === 1 && /:1:0$/.test((await vivos(b2.leg))[0].k),
      `lo retenido del intento anterior, sin soltar, no se reusa: «${msg(rB3)}»`);
    ok(await (async () => { await D.barrerDespacho(); return (await vivos(b2.leg)).length === 0; })(), 'el barrido lo suelta en la vuelta siguiente');
    const rB4 = await M.reintentarMandao(pide, b2.numero, await precioQ(b2.leg));
    ok(rB4.ok && /:1:1$/.test((await vivos(b2.leg)).find((c) => c.kind === 'leg')?.k ?? ''), 'ya suelto, el siguiente intento retiene con su llave nueva');
    const c = await pedido('Cata Tope');
    await nadie(c.leg);
    await atrasar(`update mandao_orders set cap_cents = 1 where operation_id = $1::bigint`, [c.op]);
    const rC = await M.reintentarMandao(pide, c.numero, await precioQ(c.leg));
    ok(!rC.ok && /más que aceptaste/.test(msg(rC)) && await estadoDe(c.leg) === 'no_driver', `nunca más de lo más que aceptó pagar: «${msg(rC)}»`);
    // La cuenta en borrado: «Intentar de nuevo» (sale ahora) sí; «Programarlo» no.
    const d = await pedido('Dora Borra');
    await nadie(d.leg);
    await suelta(`update users set delete_at = now() + interval '30 days' where id = $1::uuid`, [pide]);
    const sD = await seg(d.numero);
    const desde = new Date(Date.now() + 3 * 3600_000), ven = { desde: desde.toISOString(), hasta: new Date(desde.getTime() + 2 * 3600_000).toISOString() };
    const pD = await M.programarMandao(pide, d.numero, ven, await precioQ(d.leg));
    const sqlD = await falla(`select mandao_programar($1::bigint, $2::uuid, $3::timestamptz, $4::timestamptz)`, [d.leg, pide, ven.desde, ven.hasta]);
    ok(sD.sinRepartidor && sD.sinRepartidor.programar === false && !pD.ok && /borrando/.test(msg(pD)) && /la cuenta se está borrando/.test(sqlD ?? ''), `con la cuenta en borrado no se programa (la app y la base): «${msg(pD)}»`);
    const rD = await M.reintentarMandao(pide, d.numero, await precioQ(d.leg));
    ok(rD.ok && ['searching', 'offered'].includes(await estadoDe(d.leg)), 'pero «Intentar de nuevo» sí (sale ahora)');
    await suelta(`update users set delete_at = null where id = $1::uuid`, [pide]);

    console.log('\n2. «Nadie lo tomó» → «Programarlo»');
    const e = await pedido('Eva Programa');
    await nadie(e.leg);
    const pE = await precioQ(e.leg);
    const pronto = await M.programarMandao(pide, e.numero, { desde: new Date(Date.now() + 5 * 60_000).toISOString(), hasta: new Date(Date.now() + 2 * 3600_000).toISOString() }, pE);
    ok(!pronto.ok && /15 minutos/.test(msg(pronto)) && await estadoDe(e.leg) === 'no_driver', `una hora de aquí a 5 minutos no sirve: «${msg(pronto)}»`);
    const lejos = new Date(Date.now() + 7 * 86_400_000);
    const tarde = await M.programarMandao(pide, e.numero, { desde: lejos.toISOString(), hasta: new Date(lejos.getTime() + 7200_000).toISOString() }, pE);
    ok(!tarde.ok && /6 días/.test(msg(tarde)), `ni a más de 6 días desde que se pidió: «${msg(tarde)}»`);
    const sinMarca = await falla(`update shipments set when_mode = 'later', window_start = now() + interval '3 hours', window_end = now() + interval '5 hours' where operation_id = $1::bigint`, [e.op]);
    ok(/lo pedido no se edita/.test(sinMarca ?? ''), 'la base no deja cambiar la hora a mano (sin la marca de mandao_programar)');
    const p1 = await M.programarMandao(pide, e.numero, ven, pE);
    const sh = await v1(`select when_mode as m, window_start = $2::timestamptz as w from shipments where operation_id = $1::bigint`, [e.op, ven.desde]);
    const vE = await vivos(e.leg);
    ok(p1.ok && p1.estado === 'programado' && await estadoDe(e.leg) === 'scheduled' && sh.m === 'later' && sh.w, 'programado con su hora (modo «later» y la ventana nueva)');
    ok(vE.length === 1 && vE[0].status === 'held' && /:1:0$/.test(vE[0].k), 'se retuvo el mismo precio con la llave del intento');
    const p1b = await M.programarMandao(pide, e.numero, ven, pE);
    ok(!p1b.ok && /Nadie lo tomó/.test(msg(p1b)) && (await todos(e.leg)) === 2, `doble toque: no mueve ni cobra nada más («${msg(p1b)}»)`);
    await suelta(`select set_config('tl.mandao_programar', '1', true)`);
    const otraVez = await falla(`update shipments set window_start = now() + interval '4 hours' where operation_id = $1::bigint`, [e.op]);
    await suelta(`select set_config('tl.mandao_programar', '', true)`);
    ok(/solo lo que nadie tomó/.test(otraVez ?? ''), 'con la marca, solo desde «nadie lo tomó»');
    // El banco rechaza al programar: lo programado no vuelve a «nadie lo tomó» (la base no lo deja): el Mandao se cancela sin cargo.
    const f = await pedido('Fede Rechazo');
    await nadie(f.leg);
    H.alRetener = async () => rechazo;
    const pf = await M.programarMandao(pide, f.numero, ven, await precioQ(f.leg));
    H.alRetener = null;
    const opF = (await v1(`select status from operations where id = $1::bigint`, [f.op])).status;
    ok(!pf.ok && /canceló sin cargo/.test(msg(pf)) && await estadoDe(f.leg) === 'cancelled' && opF === 'cancelled' && (await vivos(f.leg)).length === 0, `tarjeta rechazada al programar: se cancela sin cobrar nada: «${msg(pf)}»`);

    console.log('\n3. «Quitar el link»');
    const g = await contacto(pide, 'Gabi Link', null);
    const { r: gR } = await pedir(pide, base(pide, g, dir, { direccion: 'laPone' }));
    const tokG = K.tokenDelSms();
    const sG = await seg(gR.numero);
    ok(gR.ok && !gR.linkNo && sG.link === 'vivo' && V.vistaSeg(sG, null, { mandao: [], llamar: false }).linkVivo === true && await E.mirarLink(tokG, null) === 'libre', 'pedido con su link vivo');
    const q0 = await M.revocarLinkMandao(otroUsuario, gR.numero);
    ok(!q0.ok && /no existe/.test(msg(q0)) && await E.mirarLink(tokG, null) === 'libre', 'otra persona no lo quita');
    const q1 = await M.revocarLinkMandao(pide, gR.numero);
    const sG1 = await seg(gR.numero);
    ok(q1.ok && await E.mirarLink(tokG, null) === 'no' && sG1.link === 'cerrado' && sG1.esperaLink && sG1.linkNo === null && V.vistaSeg(sG1, null, { mandao: [], llamar: false }).linkVivo === false,
      'quitado: el link ya no abre y el Mandao sigue esperando');
    const q2 = await M.revocarLinkMandao(pide, gR.numero);
    ok(!q2.ok && /ya no abre/.test(msg(q2)), `dos toques: «${msg(q2)}»`);
    const q3 = await M.mandarLink(pide, gR.numero);
    ok(q3.ok && (await seg(gR.numero)).link === 'vivo' && K.tokenDelSms() !== tokG, '«Reenviar link» manda uno nuevo');

    console.log('\n4. Lo «Devuelto» no se califica');
    const h = await pedido('Hugo Devuelto', { propinaCents: 0 });
    await asignar(h.leg, indep);
    for (const [p, x] of [['at_pickup'], ['foto'], ['picked_up', { bolsa: { revisados: 1, total: 1 } }], ['at_dropoff']]) {
      if (p === 'foto') { const fo = await E.pruebaTramo(uIndep, h.leg, 'recogida', await X.foto(uIndep, { leg: h.leg })); if (!fo.ok) throw new Error(`foto: ${fo.msg.es}`); continue; }
      if (p !== 'picked_up') await X.enElLugar(uIndep, h.leg, p === 'at_pickup' ? 'pickup' : 'dropoff');   // la geocerca (0290): su punto fresco en el lugar del paso
      const r = await E.moverTramo({ userId: uIndep, papel: 'driver' }, h.leg, p, x); if (!r.ok) throw new Error(`${p}: ${r.msg.es}`);
    }
    await K.capturar(h.leg);
    await atrasar(`update delivery_legs set at_dropoff_at = now() - interval '6 minutes' where id = $1::bigint`, [h.leg]);
    await X.intento(uIndep, h.leg);   // 9w-12i1 (0290) · «Nadie recibe» exige un intento de contacto desde «Llegué» (un mensaje fijo), en la puerta
    const rv = await E.moverTramo({ userId: uIndep, papel: 'driver' }, h.leg, 'returning'); if (!rv.ok) throw new Error(`returning: ${rv.msg.es}`);
    await K.MB.retenerVuelta(h.leg);
    const fd = await E.pruebaTramo(uIndep, h.leg, 'devuelto', await X.foto(uIndep, { leg: h.leg })); if (!fd.ok) throw new Error(`foto devuelto: ${fd.msg.es}`);
    await X.enElLugar(uIndep, h.leg, 'pickup');   // «Devuelto» se marca en el origen (0290)
    const rt = await E.moverTramo({ userId: uIndep, papel: 'driver' }, h.leg, 'returned'); if (!rt.ok) throw new Error(`returned: ${rt.msg.es}`);
    await K.MB.trasDevolver(h.leg);
    const sH = await seg(h.numero);
    const vH = V.vistaSeg(sH, null, { mandao: [], llamar: false });
    ok(sH.estado === 'devuelto' && sH.calificar.se === false && vH.puedeCalificar === false, `devuelto (${sH.estado}): sin tarjeta para calificar`);
    const tipsAntes = (await v1(`select count(*)::int as n from leg_charges where operation_id = $1::bigint and kind = 'tip'`, [h.op])).n;
    const cH = await M.calificarMandao(pide, h.numero, { estrellas: 5, propinaCents: 500, llave: X.randomUUID() });
    const yaH = await v1(`select stars from mandao_orders where operation_id = $1::bigint`, [h.op]);
    ok(!cH.ok && /entreguen/.test(msg(cH)) && yaH.stars === null && (await v1(`select count(*)::int as n from leg_charges where operation_id = $1::bigint and kind = 'tip'`, [h.op])).n === tipsAntes,
      `ni por la acción: no se califica ni se cobra propina («${msg(cH)}»)`);
    const sqlH = await falla(`update mandao_orders set stars = 5 where operation_id = $1::bigint`, [h.op]);
    ok(/mandao: se califica/.test(sqlH ?? ''), `ni en la base: «${sqlH}»`);

    console.log('\n5. El tope de SMS que se llena entre el chequeo y el link');
    const i = await contacto(pide, 'Iris Cupo');
    // Mientras se retiene (entre el chequeo de pedirMandao y el link), el tope de la persona se llena (ya mandó links hoy: el de Gabi y su reenvío).
    H.alRetener = async () => { await cfg('mandao_sms_persona_dia', 1); };
    const smsI = SMS.length;
    const { r: iR } = await pedir(pide, base(pide, i, dir, { cuando: 'counterpart' }));
    H.alRetener = null;
    const sI = iR.ok ? await seg(iR.numero) : null;
    ok(iR.ok && iR.linkNo && /muchos links hoy/.test(iR.linkNo.es) && SMS.length === smsI, `el Mandao queda pedido y dice por qué no salió el link: «${iR.linkNo?.es}»`);
    ok(sI && sI.esperaLink && sI.link === 'sin_link' && sI.linkNo && /muchos links hoy/.test(sI.linkNo.es), 'el seguimiento también lo dice (y deja «Reenviar link»)');
    await cfg('mandao_sms_persona_dia', 50);   // 9w-12l1 · el de esta prueba (arriba): cada Mandao de antes ya mandó su link
    const iL = await M.mandarLink(pide, iR.numero);
    const sI2 = await seg(iR.numero);
    ok(iL.ok && sI2.link === 'vivo' && sI2.linkNo === null && SMS.length === smsI + 1, 'con cupo otra vez, «Reenviar link» lo manda');

    console.log('\n6. Cancelar: minutos gratis y el repartidor que no se acerca');
    const j = await pedido('Juli Cancela');
    await punto(uIndep, P.sur);   // acepta desde lejos de la recogida (el caso 4 lo dejó en ella por la geocerca de 0290; a menos de mandao_cancelar_acerco_m ya contaría como acercado)
    const aj = await asignar(j.leg, indep);
    const tarifa = (await v1(`select r.cancel_cents as c from delivery_legs l join delivery_quotes q on q.id = l.quote_id join delivery_rates r on r.id = q.rate_id where l.id = $1::bigint`, [j.leg])).c;
    const sJ = await seg(j.numero);
    ok(aj.ok && tarifa > 0 && sJ.cancelar.se && sJ.cancelar.cargoCents === 0 && sJ.cancelar.gratis === 'minutos' && sJ.cancelar.cargoLuegoCents === tarifa && !!sJ.cancelar.gratisHasta,
      `recién aceptado: gratis hasta ${sJ.cancelar.gratisHasta} (después ${tarifa} ¢)`);
    const vJ = V.vistaSeg(sJ, null, { mandao: [], llamar: false });
    ok(vJ.cancelar && vJ.cancelar.cargoCents === 0 && vJ.cancelarPorQue && /gratis hasta las/.test(vJ.cancelarPorQue.es) && /free until/.test(vJ.cancelarPorQue.en), `antes de confirmar lo dice: «${vJ.cancelarPorQue?.es}»`);
    const sqlJ = await falla(`insert into leg_charges (leg_id, kind, city_id, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, idem_key, simulated)
      select l.id, 'cancel', l.city_id, l.operation_id, $2::uuid, l.quote_id, 1, 1, 0, 'prueba-cancel-' || l.id, true from delivery_legs l where l.id = $1::bigint`, [j.leg, pide]);
    ok(/cancelar todavía es gratis/.test(sqlJ ?? ''), `la base no deja nacer un cobro de cancelación en los minutos gratis: «${sqlJ}»`);
    await atrasar(`update delivery_legs set accepted_at = now() - interval '5 minutes' where id = $1::bigint`, [j.leg]);
    const sJ2 = await seg(j.numero);
    ok(sJ2.cancelar.se && sJ2.cancelar.cargoCents === 0 && sJ2.cancelar.gratis === 'quieto' && /todavía no va hacia la recogida/.test(V.vistaSeg(sJ2, null, { mandao: [], llamar: false }).cancelarPorQue?.es ?? ''),
      'pasados los minutos, el repartidor sin moverse: sigue gratis (y se dice por qué)');
    await punto(uIndep, P.norte);
    const sJ3 = await seg(j.numero);
    ok(sJ3.cancelar.se && sJ3.cancelar.cargoCents === tarifa && V.vistaSeg(sJ3, null, { mandao: [], llamar: false }).cancelarPorQue === null, `ya va hacia la recogida: cancelar cuesta ${tarifa} ¢`);
    // Revisión de 9w-12i2 · El punto vale por ser de este viaje (posterior a aceptar), no por ser de ahora: sin señal 4 minutos, el repartidor que ya se
    // acercó no pierde su cargo; un punto de ANTES de aceptar no dice nada de este viaje (gratis).
    await atrasar(`update driver_profiles set last_point_at = now() - interval '4 minutes' where user_id = $1::uuid`, [uIndep]);
    ok((await seg(j.numero)).cancelar.cargoCents === tarifa, 'sin señal 4 minutos después de acercarse: el cargo sigue (no se pierde por un punto viejo)');
    await atrasar(`update driver_profiles set last_point_at = now() - interval '10 minutes' where user_id = $1::uuid`, [uIndep]);
    ok((await seg(j.numero)).cancelar.cargoCents === 0, 'un punto de antes de aceptar no cuenta: gratis');
    await punto(uIndep, P.norte);
    const cj0 = await M.cancelarMandao(pide, j.numero, 0, X.randomUUID());
    ok(!cj0.ok && cj0.cargoCents === tarifa && await estadoDe(j.leg) === 'accepted', 'con «gratis» a la vista ya no se cancela gratis (se dice el cargo de ahora)');
    const freno = await falla(`select (tramo_mover($1::bigint, 'cancelled', $2::uuid, 'requester', null, 'prueba', null, null, null)).id`, [j.leg, pide]);
    ok(/cobra la cancelación/.test(freno ?? ''), 'la base tampoco lo deja cancelar sin el cobro');
    // La geocerca (0290): «Llegué a recoger» se marca en la recogida; después su punto se aleja y el cargo sigue (en «llegué a recoger» no depende del punto).
    await X.enElLugar(uIndep, j.leg, 'pickup');
    const mv = await E.moverTramo({ userId: uIndep, papel: 'driver' }, j.leg, 'at_pickup');
    await punto(uIndep, P.sur);
    ok(mv.ok && (await seg(j.numero)).cancelar.cargoCents === tarifa, '«llegué a recoger»: con cargo aunque su punto diga otra cosa');
    // Dentro de los minutos gratis se cancela de verdad sin cobrar nada.
    const k = await pedido('Kike Gratis');
    await asignar(k.leg, X.otroRep);
    const ck = await M.cancelarMandao(pide, k.numero, 0, X.randomUUID());
    ok(ck.ok && ck.cargoCents === 0 && await estadoDe(k.leg) === 'cancelled' && !(await v1(`select count(*)::int as n from leg_charges where leg_id = $1::bigint and kind = 'cancel'`, [k.leg])).n,
      'cancelado en los minutos gratis: sin cargo de cancelación');
    // Configuración › Repartidor: 0 minutos gratis (el límite de abajo) = desde que acepta cuenta solo si se acerca.
    await cfg('mandao_cancelar_gratis_min', 0);
    const l2 = await pedido('Lalo Cero');
    await punto(X.uOtroRep, P.sur);
    const al2 = await asignar(l2.leg, X.otroRep);
    const sL = await seg(l2.numero);
    ok(al2.ok && sL.cancelar.se && sL.cancelar.cargoCents === 0 && sL.cancelar.gratis === 'quieto', 'con 0 minutos: gratis solo mientras no se acerca');
    await cfg('mandao_cancelar_gratis_min', 2);

    console.log('\n7. El Mandao viejo de «la pone la otra persona» sin tope guardado');
    const m = await contacto(pide, 'Mimi Vieja', null);
    const { r: mR } = await pedir(pide, base(pide, m, dir, { direccion: 'laPone' }));
    const opM = await op(mR.numero);
    await atrasar(`update mandao_orders set cap_cents = null where operation_id = $1::bigint`, [opM]);
    const tok = K.tokenDelSms(), dev = 'dispositivo-9w12i2-0001';
    await E.verLink(tok, dev);
    const puesto = await E.actuarLink(tok, dev, { lugar: X.lugar(P.oeste, '45 W Broad St') });
    const [lm] = await legs(mR.numero);
    const vm = await vivos(lm.id);
    ok(puesto.ok && vm.some((x) => x.kind === 'leg' && x.status === 'held') && ['searching', 'offered'].includes(lm.status), 'sin tope guardado: se cobra dentro del tope de la tarifa de hoy (nunca sin tope)');

    console.log('\n   La tarifa que cambió');
    const n = await pedido('Nico Tarifa');
    await nadie(n.leg);
    await cambiarTarifa();
    const sN = await seg(n.numero);
    const rN = await M.reintentarMandao(pide, n.numero, await precioQ(n.leg));
    ok(sN.sinRepartidor && 'no' in sN.sinRepartidor && /tarifa cambió/.test(sN.sinRepartidor.no.es) && !rN.ok && /tarifa cambió/.test(msg(rN)) && await estadoDe(n.leg) === 'no_driver',
      `con otra tarifa vigente no se cobra el precio viejo: «${msg(rN)}»`);
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${fallas ? '✗' : '✓'} mdo9w12i2: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
