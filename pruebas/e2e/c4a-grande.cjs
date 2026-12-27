// C-4a (K1, reglas 10 y 13) · Un pedido grande no se acepta solo: más de 20 de un plato o un subtotal por encima del monto del negocio. Hasta 99 por plato. Y lo que
// cobra por llevarlo, de $0 a $15 al centavo.
const crypto = require('crypto');
// Cada comprobación (✓ / ✗) la imprime y la cuenta pruebas/lib/c4a-comun.cjs, que también termina con error si falla una o si la prueba se cae.
require('../lib/c4a-comun.cjs')('Grande').then((T) => T.correr(async () => {
  const { P, PED, ok, q, q1 } = T, DU = await T.persona('Duena'), F = await T.negocio('NEG-FOOD', DU, { auto: true }), PEDIR = T.L('pedir'), LP = T.L('pedidos'); await P.sesion(DU);
  const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [F])).id;
  const plato = async (es, c) => (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, $3::jsonb, $4, 0, '{pick,dlv}', 'none') returning id::text`, [F, sec, JSON.stringify({ es, en: es }), c])).id;
  const PAN = await plato('Pan', 100), CENA = await plato('Cena', 5000);
  const pide = async (L, o = {}) => { const U = await T.persona('Clienta'), sub = L.reduce((a, [i, n]) => a + n * (i === PAN ? 100 : 5000), 0); const r = await PEDIR.crearPedido(U, { negocio: F, lineas: L.map(([item, n]) => ({ item, opts: {}, q: n })), cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'efectivo' }, visto: { envio: 0, propina: 0, total: sub }, ...o }, 'pruebas');
    return { r, o: r.ok ? await q1(`select id::text, status, details->>'grande' as g from operations where number = $1`, [r.numero]) : null }; };
  try {
  for (const [que, L, auto] of [['20 de un plato', [[PAN, 20]], true], ['21 de un plato', [[PAN, 21]], false], ['21 en dos líneas del mismo plato', [[PAN, 11], [PAN, 10]], false], ['$150 justos', [[CENA, 3]], true], ['$151', [[CENA, 3], [PAN, 1]], false], ['99 de un plato', [[PAN, 99]], false]]) {
    const { r, o } = await pide(L); ok(r.ok && o.status === (auto ? 'confirmed' : 'pending') && (o.g === 'true') === !auto, `${que}: ${auto ? 'se acepta solo' : 'espera a una persona'}`, [r, o]);
    if (que.startsWith('99')) ok((await LP.pedidoNegocio(F, r.numero))?.grande === true, 'el panel lo marca «Pedido grande»'); }
  for (const n of [100, 0, 1.5, -3]) ok(!(await pide([[PAN, n]])).r.ok, `${n} de un plato: no`);
  { const { r } = await pide([[PAN, 60], [PAN, 50]]); ok(!r.ok && /hasta 99 por pedido/.test(r.msg.es), 'más de 99 entre dos líneas: lo dice', r); }
  await q(`update delivery_settings set auto_accept = false where business_id = $1`, [F]); { const { o } = await pide([[PAN, 50]]); ok(o.status === 'pending' && o.g === null, 'si contesta cada pedido a mano, no se marca nada'); } await q(`update delivery_settings set auto_accept = true where business_id = $1`, [F]);
  console.log('Entrega');
  const E = { delivery: true, pickup: true, pkNote: '', zone: 3, fee: 350, free: 0, min: 0, travel: 15, dEnd: 0, who: 'team', ext: null }, lee = () => q1(`select fee_cents as fee, auto_max_cents as tope from delivery_settings where business_id = $1`, [F]);
  for (const [fee, bien] of [[0, true], [350, true], [499, true], [1500, true], [1501, false], [-1, false], [2.5, false], ['300', false], [null, false]]) { const r = await PED.entregaAjustes(F, { ...E, fee }); ok(r.ok === bien && (!bien || (await lee()).fee === fee), `cobrar ${JSON.stringify(fee)} centavos: ${bien ? 'sí' : 'no'}`, r); }
  await q(`update delivery_settings set fee_cents = 1800 where business_id = $1`, [F]); ok((await PED.entregaAjustes(F, { ...E, fee: 1800 })).ok && !(await PED.entregaAjustes(F, { ...E, fee: 1900 })).ok, 'lo que ya estaba guardado ($18) se puede volver a guardar; subirlo, no');
  for (const [m, bien] of [[3000, true], [99, false], [1000001, false], [10.5, false]]) { const r = await PED.entregaAjustes(F, { ...E, autoMax: m }); ok(r.ok === bien, `decidir desde ${m} centavos: ${bien ? 'sí' : 'no'}`, r); }
  ok((await lee()).tope === 3000 && (await PED.entregaAjustes(F, E)).ok && (await lee()).tope === 3000, 'sin mandar el monto (app anterior), se queda el que había');
  { const { o } = await pide([[CENA, 1]]); ok(o.status === 'pending', 'con su monto en $30, un pedido de $50 espera'); }
  { const MENU = await T.persona('Menu'); await P.equipoCon(F, MENU, ['cat']); await P.sesion(MENU); ok(!(await PED.entregaAjustes(F, { ...E, fee: 100 })).ok && (await lee()).fee !== 100, 'sin permiso no se cambia'); }
  } finally { await q(`update delivery_settings set auto_accept = false, auto_max_cents = 15000, fee_cents = 300 where business_id = $1`, [F]); } // su negocio, como estaba
}));
