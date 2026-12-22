// 22 dic · Guardián formaDePagoDelNegocio: la forma de pago de un pedido (efectivo al recoger, efectivo al entregar o tarjeta) es una de las que el negocio
// tiene encendidas, y lo decide el servidor en la misma transacción, antes de retener la tarjeta y de guardar el pedido. Un encargo con fecha lleva las suyas
// (guardián encargoConFecha). Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesFormaDePago.cjs.
const G = "formaDePagoDelNegocio";
export const NOMBRE = G;

export function formaDePagoDelNegocio({ falla, sinComent }) {
  const P = "apps/web/lib/pedir.ts", t = sinComent(P), no = (x) => falla(G, P, 0, x);
  const fn = (n) => { const i = t.search(new RegExp(`(?:async )?function ${n}\\(`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  const f = fn("formaDePago"), c = fn("crearPedido");
  if (!/if \(tarjeta\) return b\.pay_card && cuenta \? null : \{/.test(f)) no("formaDePago: con tarjeta, solo si el negocio la tiene encendida y su cuenta cobra");
  if (!/if \(modo === "delivery"\) return b\.pay_cash_delivery && b\.who !== "external" \? null : \{/.test(f)) no("formaDePago: efectivo al entregar, solo si el negocio lo tiene encendido y entrega con su equipo");
  if (!/return b\.pay_cash_pickup \? null : \{/.test(f)) no("formaDePago: efectivo al recoger, solo si el negocio lo tiene encendido");
  const i = c.search(/if \(!E\) \{\s*const F1 = formaDePago\(b, modo, conTarjeta, !!T\?\.cuenta\);\s*if \(F1\) \{ await c\.query\("rollback"\); return no\(/), r = c.indexOf("retenerPedido("), o = c.indexOf("insert into operations");
  if (i < 0 || r < i || o < i) no("crearPedido: la forma de pago se mira antes de retener la tarjeta y de guardar el pedido");
}
