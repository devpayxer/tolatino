// 24 dic (C-4a, K1b, S-42) · La nota de la persona en el detalle y la lista de una mesa del panel y en el archivo del negocio: solo mientras le toca (lib/lugar-pedido.ts); a quien la escribió, siempre;
// en la vista del equipo, nunca. Código real contra la base; precondiciones propias.
// Cada comprobación (✓ / ✗) la imprime y la cuenta pruebas/lib/c4a-comun.cjs, que también termina con error si falla una o si la prueba se cae.
const { cargarApp } = require('../lib/ts-servidor.cjs');
require('../lib/c4a-comun.cjs')('Nota').then((T) => T.correr(async () => {
  const { ok, q, q1 } = T, F = await T.negocio('NEG-FOOD', await T.persona('Duena')), U = await T.persona('Clienta'), R = T.L('reservas'), num = `R-7${String(Date.now()).slice(-8)}`;
  const EQ = cargarApp('apps/web/lib/reservas.ts', { 'apps/web/lib/db.ts': T.P.D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => true } });
  const id = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, customer_note, pay_mode, confirmed_at, client_key, is_test)
    values ($1, 'table', 'hzl', $2, $3, 'confirmed', now() + interval '1 day', 90, 4, '{"occ":"cumple","needs":["bebe"],"otherName":"Ana"}', 'Silla de bebé', 'none', now(), gen_random_uuid(), true) returning id::text`, [num, F, U])).id;
  const ve = async (r) => { const d = await r.mesaDetalle(F, num), l = (await r.mesasPanel(F, 'es', { q: num })).filas[0]; return [d.nota, d.occ, d.needs.length, d.otro, l.nota, l.occ, l.needs.length].map((x) => (x ? 1 : 0)).join(''); };
  const suya = async () => (await R.rsvDe(U, num)).nota === 'Silla de bebé', pon = (s) => q(`update operations set ${s} where id = $1::bigint`, [id]);
  ok(await ve(R) === '1111111' && await suya(), 'por venir: el restaurante la ve', await ve(R)); ok(await ve(EQ) === '0000000', 'la vista del equipo, nunca', await ve(EQ));
  await pon(`status = 'done', done_at = now() - interval '3 days', scheduled_at = now() - interval '3 days'`); ok(await ve(R) === '0000000' && await suya(), 'cerrada hace 3 días: el restaurante no; quien la escribió, sí', await ve(R));
  await pon(`status = 'confirmed', done_at = null`); ok(await ve(R) === '0000000' && await suya(), 'hace 3 días y nadie la cerró: tampoco', await ve(R));
  const OPS = T.L('datos/exportar').datosDeNegocio(F).find((x) => x.nombre === 'operaciones'), P = await T.pedido(F, U, { st: 'confirmed' }), nota = async () => (await q(OPS.sql, OPS.args)).find((x) => x.numero === P.num)?.nota_del_cliente; await q(`update operations set customer_note = 'sin cebolla' where id = $1::bigint`, [P.id]);
  ok(await nota() === 'sin cebolla', 'el archivo del negocio: un pedido en marcha lleva su nota'); await q(`update operations set status = 'done', done_at = now() - interval '2 days' where id = $1::bigint`, [P.id]); ok(await nota() === null, 'entregado hace dos días: la fila sale y la nota no', await nota());
}));
