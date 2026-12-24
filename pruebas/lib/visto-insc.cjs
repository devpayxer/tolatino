// Seguridad · S-48 (23 dic) · Lo que la pantalla de inscribirse enseña y manda SIEMPRE con el toque: el precio y la matrícula de ahora, leídos del servicio como lo hace la ficha.
// v1(sql, params) devuelve la primera fila. En Iglesias nada se cobra en la app: { fe: true }.
module.exports = async (v1, item, { fe = false } = {}) => {
  const i = await v1(`select price_cents as t, svc_kind as k, case when is_free then 0 else coalesce(deposit_cents, 0) end as m from items where id = $1::bigint`, [item]);
  return { total: fe ? 0 : Number(i.t), deposito: !fe && i.k === 'curso' ? Number(i.m) : 0 };
};
