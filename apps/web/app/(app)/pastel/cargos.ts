import { usd } from "@/lib/dinero-comun";
import type { CuentaMedida } from "@/lib/medida";
/* Las líneas de la cuenta, como en cualquier pedido: el servidor la hizo. */
export const cargosDe = (c: CuentaMedida, E2: (a: string, b: string) => string, delivery: boolean): [string, string][] => [["Subtotal", usd(c.sub)], ...(delivery ? [[E2("Envío", "Delivery"), c.envio ? usd(c.envio) : E2("Gratis", "Free")] as [string, string]] : []), ...(c.propina ? [[E2("Propina", "Tip"), usd(c.propina)] as [string, string]] : []),
  [E2("Impuesto", "Tax"), usd(c.tax)], ...(c.cargos.servicio ? [[E2("Cargo de servicio", "Service fee"), usd(c.cargos.servicio)] as [string, string]] : []), ...(c.cargos.pequeno ? [[E2("Pedido pequeño", "Small order fee"), usd(c.cargos.pequeno)] as [string, string]] : [])];
