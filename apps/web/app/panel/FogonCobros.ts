/* F-3 · Panel › Cobros › PAGOS DEL FOGÓN. El mismo patrón que PAGOS DE EVENTOS (EventosCambios.tsx): lo de una venta con fecha se cobra en To’Latino y se transfiere el día
   después de entregarlo. Los montos y las razones son los del servidor (lib/fogon-liquidacion.ts): esta pantalla no calcula dinero. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { FogonCobros } from "@/lib/fogon-liquidacion";
import { usd } from "@/lib/dinero-comun";
import { diaTexto } from "@/lib/encargos-comun";
import type { Ctx } from "./Panel";

const DETENIDO = new Set(["disputa", "seguridad", "cuenta", "reclamo"]);
export function pagosFogonBloques(c: Ctx, x: FogonCobros | undefined): Bloque[] {
  const { E2, es } = c;
  if (!x || (!x.pagos.length && !x.espera.length)) return [];
  const pedidos = (n: number) => `${n} ${n === 1 ? E2("pedido", "order") : E2("pedidos", "orders")}`;
  const filas: Fila[] = [
    ...x.espera.map((w): Fila => ({ key: `fe-${w.razon}`, icon: DETENIDO.has(w.razon) ? "lock" : "clock", chev: false, t: `${E2("Por recibir", "To receive")} · ${pedidos(w.pedidos)}`, s: es ? w.texto.es : w.texto.en, r: usd(w.neto),
      tag: DETENIDO.has(w.razon) ? E2("RETENIDO", "HELD") : E2("PENDIENTE", "PENDING"), tone: DETENIDO.has(w.razon) ? "danger" : "action" })),
    ...x.pagos.map((p): Fila => ({ key: `fp-${p.id}`, icon: "dollar", chev: false, t: `${es ? diaTexto(p.dia).es : diaTexto(p.dia).en} · ${pedidos(p.pedidos)}`,
      s: [`${E2("Bruto", "Gross")} ${usd(p.cobrado)}`, `${E2("comisión", "fee")} −${usd(p.comision)}`, ...(p.impuesto ? [`${E2("impuesto que To’Latino le paga al estado", "tax To’Latino pays the state")} −${usd(p.impuesto)}`] : []),
        ...(p.cargos ? [`${E2("cargos del cliente", "customer fees")} −${usd(p.cargos)}`] : []), ...(p.devuelto ? [`${E2("devuelto", "refunded")} −${usd(p.devuelto)}`] : []), ...(p.resta ? [`${E2("ajuste anterior", "earlier adjustment")} −${usd(p.resta)}`] : [])].join(" · "),
      r: usd(p.neto), tag: p.estado === "paid" ? E2("PAGADO", "PAID") : E2("EN CAMINO", "ON ITS WAY"), tone: p.estado === "paid" ? "signal" : "action" })),
  ];
  return [
    { type: "rows", k: E2("PAGOS DEL FOGÓN · POR DÍA", "FOGÓN PAYOUTS · BY DAY"), items: filas },
    { type: "note", tone: "info", icon: "info", t: E2("Lo del Fogón se cobra en To’Latino al pedir y se te transfiere el día después de entregarlo, menos la comisión y lo devuelto. Así, si cancelas una venta, siempre se devuelve todo.",
      "Fogón money is charged by To’Latino when people order and transferred to you the day after you hand it over, minus the fee and refunds. That way, if you cancel a sale, everything is always refunded.") },
  ];
}
