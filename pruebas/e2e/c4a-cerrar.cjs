// C-4a (K1, regla 9) · «Cerrar por hoy»: cierra primero, con el candado de pedir; enseña los de hoy que siguen vivos (ni otro día ni encargos) y no cancela nada solo.
const crypto = require('crypto');
// Cada comprobación (✓ / ✗) la imprime y la cuenta pruebas/lib/c4a-comun.cjs, que también termina con error si falla una o si la prueba se cae.
require('../lib/c4a-comun.cjs')('Cerrar').then((T) => T.correr(async () => {
  const { P, PED, MERC, ok, q, q1, op } = T, DU = await T.persona('Duena'), F = await T.negocio('NEG-FOOD', DU), M = await T.negocio('NEG-MERC', DU), U = await T.persona('Clienta');
  const V = T.L('cerrar-hoy'), PEDIR = T.L('pedir'); await P.sesion(DU);
  const falta = (await q1(`select extract(epoch from (date_trunc('day', now() at time zone 'America/New_York') + interval '1 day') - (now() at time zone 'America/New_York'))::int / 60 as m`)).m, prog = Math.max(1, Math.min(60, falta - 3));
  const v = { pend: await T.pedido(F, U, { st: 'pending', listo: 1 }), cocina: await T.pedido(F, U, { listo: 1 }), listo: await T.pedido(F, U, { stage: 'ready', listo: 1 }), camino: await T.pedido(F, U, { stage: 'on_the_way', envio: true, listo: 1 }), prog: await T.pedido(F, U, { prog, listo: 1 }) };
  await T.pedido(F, U, { st: 'pending', vence: -1 }); await T.pedido(F, U, { st: 'done', stage: 'delivered' });
  const man = await T.pedido(M, U, { merc: true, prog: falta + 600, listo: falta + 600 }), hoyM = await T.pedido(M, U, { merc: true, prog });
  const enc = await T.pedido(F, U); { const c = await T.adm.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until) select $1::bigint, $2, 'hzl', current_date, now(), now()`, [enc.id, F]).catch(async (e) => { await c.query('rollback'); console.log('  (encargo no insertado: ' + e.message + ')'); throw e; }); await c.query('commit'); } finally { c.release(); } }
  const r = await P.acciones.cerrarPorHoy(F, true), L = await V.vivosDeHoy(F), LM = await V.vivosDeHoy(M), n = L.map((x) => x.numero);
  ok(r.ok && !!(await q1(`select closed_on from businesses where id = $1`, [F])).closed_on, 'cierra', r);
  ok(Object.values(v).every((x) => n.includes(x.num)) && L.length === 5, 'salen los cinco vivos de hoy; ni el vencido, ni el entregado, ni el encargo', L.map((x) => [x.numero, x.paso]));
  ok(['pend', 'cocina', 'listo', 'camino'].every((k) => L.find((x) => x.numero === v[k].num).paso === k) && L[0].paso === 'pend', 'cada uno con su paso, y los que esperan respuesta primero');
  ok(LM.length === 1 && LM[0].numero === hoyM.num && !LM.some((x) => x.numero === man.num), 'Mercados: el de hoy sale y el de mañana no', LM);
  ok((await Promise.all(Object.values(v).map((x) => op(x.id)))).every((o) => ['pending', 'confirmed'].includes(o.status)), 'nada se canceló solo');
  console.log('Permisos');
  { const ORD = await T.persona('Pedidos'), OTRO = await T.persona('Otro'); await P.equipoCon(F, ORD, ['ord']); await T.negocio('NEG-FOOD', OTRO);
    await q(`update operations set pay_mode = 'app', pay_status = 'captured' where id = $1::bigint`, [v.cocina.id]);
    await P.sesion(ORD); ok(!(await PED.pedidoCancelar(F, v.cocina.num, 'cierre', '')).ok && (await op(v.cocina.id)).status === 'confirmed', 'quien solo lleva los pedidos no cancela uno cobrado');
    await P.sesion(OTRO); ok(!(await P.acciones.cerrarPorHoy(F, false)).ok && !!(await q1(`select closed_on from businesses where id = $1`, [F])).closed_on, 'otro dueño no abre ni cierra este negocio');
    await P.sesion(DU); ok(!(await PED.pedidoCancelar(F, v.camino.num, 'cierre', '')).ok, 'el que va en camino no se cancela');
    ok((await PED.pedidoCancelar(F, v.listo.num, 'cierre', '')).ok && (await PED.pedidoPaso(F, v.pend.num, 'rechazar', false, { m: 'cierre', t: '' })).ok && (await V.vivosDeHoy(F)).length === 3, 'cancelar uno y rechazar el que esperaba: salen de la lista'); }
  console.log('Cerrar y pedir a la vez');
  const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [F])).id;
  const it = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, '{"es":"Sopa","en":"Soup"}', 1000, 0, '{pick,dlv}', 'none') returning id::text`, [F, sec])).id;
  let entra = 0, cierra = 0;
  for (let i = 0; i < 6; i++) { await P.acciones.cerrarPorHoy(F, false); const W = await T.persona('Carrera');
    const pide = () => PEDIR.crearPedido(W, { negocio: F, lineas: [{ item: it, opts: {}, q: 1 }], cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'efectivo' }, visto: { envio: 0, propina: 0, total: 1000 } }, 'pruebas');
    if (i === 0) { const a = await pide(); ok(a.ok, 'abierto, el pedido entra', a); }
    const [p, c] = await Promise.all(i % 2 ? [pide(), P.acciones.cerrarPorHoy(F, true)] : [new Promise((z) => setTimeout(z, 15)).then(pide), P.acciones.cerrarPorHoy(F, true)]), sale = p.ok && (await V.vivosDeHoy(F)).some((x) => x.numero === p.numero);
    if (p.ok) entra++; else cierra++;
    if (!c.ok || (p.ok && !sale)) ok(false, 'un pedido que entró tiene que salir en la lista', [p, c]);
    if (!(await pide()).ok === false) ok(false, 'cerrado, no entra ninguno más'); }
  ok(entra + cierra === 6, `seis carreras: ${entra} entraron antes y salen en la lista, ${cierra} leyeron «cerrado»; después de cerrar no entra ninguno`);
}));
