// S-48 y S-62 · Las e2e de la tienda que no prueban lo visto mandan lo que enseña la pantalla de apartar: el total y, en un plan, el abono, cada pago y la regla.
// Lo que sí lo prueba pasa su propio `visto`.
const { cargarApp } = require('./ts-servidor.cjs');
let LAY;
module.exports = async (APT, negocio, persona, lineas, x = {}) => {
  if (x.visto !== undefined && !x.plan) return x;
  const o = await APT.opcionesApartar(negocio, persona), total = lineas.reduce((s, l) => s + (o.arts.find((a) => a.id === l.item)?.precio ?? 0) * l.qty, 0);
  if (!x.plan) return { ...x, visto: total };
  const cu = (LAY ??= cargarApp('apps/web/lib/layaway.ts')).cuotas(total, o.plan);
  return { ...x, visto: total, plan: { visto: { abono: cu.abono, cuota: cu.pagos[0], regla: o.plan }, ...x.plan } };
};
