import "server-only";
/* P-3 · La factura de un pedido al por mayor: quién la puede ver (quien lo pidió, o ese mayorista con «Hoy y pedidos») y sus renglones, los mismos en la pantalla y
   en el PDF. Los datos salen de lib/mayoreo.ts › facturaMayoreo: nada se calcula aquí. */
import { yo } from "./cuenta";
import { usd } from "./dinero-comun";
import { diaTexto } from "./encargos-comun";
import { facturaMayoreo, type FacturaMayoreo } from "./mayoreo";
import { cajasTexto, porUnaTexto, vieneTexto } from "./mayoreo-texto";
import { opcionesTexto } from "./merc-texto";
import { accesoPanel, telefonoBonito } from "./panel";
import { facturaSinCobros, llevaCobros } from "./sin-cobros";
import { dosIdiomas } from "@/lib/dos-idiomas";

export async function facturaDe(numero: string, negocio: string | null): Promise<FacturaMayoreo | null> {
  if (negocio) {
    const a = await accesoPanel(negocio, "ord"), f = a && (await facturaMayoreo(numero, { negocio }));
    return a && f && !llevaCobros(a) ? (f.cancelado ? null /* la de un cancelado existe solo si se cobró */ : facturaSinCobros(f)) : f;
  }
  const u = await yo();
  return u ? facturaMayoreo(numero, { userId: u.id }) : null;
}
export type Renglones = { titulo: string; partes: { t: string; L: string[] }[] };
export function renglones(f: FacturaMayoreo, es: boolean): Renglones {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), c = f.comprador, dia = (d: string) => `${nm(diaTexto(d))} ${d.slice(0, 4)}`;
  return {
    titulo: `${E2("Factura", "Invoice")} ${f.numero}${f.cancelado ? E2(" · pedido cancelado", " · cancelled order") : ""}`,
    partes: [
      { t: E2("Fecha del pedido", "Order date"), L: [dia(f.pedido)] },
      { t: f.modo === "delivery" ? E2("Día de entrega", "Delivery day") : E2("Día de recoger", "Pickup day"), L: [dia(f.fecha)] },
      { t: E2("Vendedor", "Seller"), L: [f.vendedor.nombre, f.vendedor.dir, telefonoBonito(f.vendedor.tel)].filter(Boolean) },
      { t: E2("Comprador", "Buyer"), L: [c.nombre, c.giro ?? "", c.dir ?? "", c.ordenCompra ? `${E2("Orden de compra", "Purchase order")}: ${c.ordenCompra}` : ""].filter(Boolean) },
      { t: E2("Cajas", "Cases"), L: f.lineas.flatMap((l) => [
        `${cajasTexto(l.empaque, l.cajas, es)} · ${nm(l.nombre)} · ${vieneTexto(l, es)} · ${l.unidades} ${nm(l.unidad)}`,
        `${l.cajas} x ${usd(l.precio)} = ${usd(l.total)} · ${porUnaTexto(l.porUnidad, l, es)} · ${E2("impuesto", "tax")} ${usd(l.impuesto)}`,
        ...(l.opciones.length ? [opcionesTexto(l.opciones, es, false)] : []),
        ...(l.faltaron ? [E2(`${l.faltaron === 1 ? "Faltó" : "Faltaron"} ${cajasTexto(l.empaque, l.faltaron, es)}: no se ${l.faltaron === 1 ? "cobra" : "cobran"}.`, `${cajasTexto(l.empaque, l.faltaron, es)} missing: not charged.`)] : []),
      ]) },
      { t: E2("Totales", "Totals"), L: [`${E2("Cajas", "Cases")}: ${usd(f.subtotal)}`, `${E2("Impuesto", "Tax")}: ${usd(f.impuesto)}`, ...(f.envio ? [`${E2("Envío", "Delivery")}: ${usd(f.envio)}`] : []),
        ...(f.cargos ? [`${E2("Cargos de To’Latino", "To’Latino fees")}: ${usd(f.cargos)}`] : []), `Total: ${usd(f.total)}`] },
      { t: E2("Pago", "Payment"), L: [nm(f.pagoTexto), ...(f.pago.porDevolver ? [E2(`Devolución en camino: ${usd(f.pago.porDevolver)}`, `Refund on its way: ${usd(f.pago.porDevolver)}`)] : [])] },
    ],
  };
}
