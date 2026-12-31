import { usd } from "@/lib/dinero-comun";
/* La cuenta de algo para otro día, con los nombres y el orden del dibujo aprobado. Solo la escribe: los montos los hizo el servidor. */
export type CuentaF = { sub: number; tax: number; envio: number; propina: number; cargos: { servicio: number; pequeno: number } };
export const cargosF = (c: CuentaF, E2: (a: string, b: string) => string, delivery: boolean): [string, string][] => [[E2("Comida", "Food"), usd(c.sub)], ...(delivery ? [["Delivery", c.envio ? usd(c.envio) : E2("Gratis", "Free")] as [string, string]] : []),
  ...(c.cargos.servicio ? [[E2("Servicio", "Service"), usd(c.cargos.servicio)] as [string, string]] : []), [E2("Impuesto", "Tax"), usd(c.tax)], ...(c.cargos.pequeno ? [[E2("Pedido pequeño", "Small order fee"), usd(c.cargos.pequeno)] as [string, string]] : []), ...(c.propina ? [[E2("Propina", "Tip"), usd(c.propina)] as [string, string]] : [])];
