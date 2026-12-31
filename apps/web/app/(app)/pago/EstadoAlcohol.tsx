"use client";
/* 9al-8 (plan docs/diseno/plan/alcohol.md §4.3, §4.4, §7.3; maqueta app/diseno-alcohol/EdadPago.tsx › TuPedido, aprobada con «Ok todas») · «Tu pedido» con alcohol:
   el recordatorio de la identificación mientras viene en camino (o para recoger), «no se entregó el alcohol» cuando vuelve a la tienda y «devuelto» con lo que se
   cobra y lo que se devuelve. Con las piezas del sistema (OrderTracker, Icon) y la misma forma de aviso del pago. El estado lo dice el servidor
   (lib/alcohol-pedido.ts); aquí solo se muestra, sin dinero ni decisión. Lo comparten el pedido de comida y el del mercado. */
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import type { AlcoholDelPedido } from "@/lib/alcohol-pedido";
import { DEVUELTO_CON_MONTO, DEVUELTO_PICKUP, DEVUELTO_SIN_COBRO, FASE, bi } from "@/lib/alcohol-pantallas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";
import { AvisoAlcohol } from "./EdadAlcohol";

type N = "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-4";

export const alcoholSinEntregar = (a: AlcoholDelPedido | null) => !!a && (a.fase === "vuelta" || a.fase === "devuelto");

/* El título y lo que pasa con el dinero, según la fase. */
export function resumenAlcohol(a: AlcoholDelPedido, es: boolean): { t: string; s: string } | null {
  if (a.fase === "entregado") return null;
  if (a.fase === "recoger") return { t: dosIdiomas(es, "Ten tu identificación a la mano", "Have your ID ready"), s: dosIdiomas(es, "En el mostrador te la piden antes de entregarte el alcohol. Debe recibirlo la persona del pedido, con 21 años o más. Sin ella, el alcohol se queda en la tienda y no se te cobra.", "At the counter they ask for it before handing you the alcohol. It must be received by the person who placed the order, aged 21 or older. Without it, the alcohol stays at the store and is not charged.") };
  if (a.fase === "camino") return { t: bi(es, FASE.camino.titulo), s: bi(es, FASE.camino.sub) };
  if (a.fase === "vuelta") return { t: bi(es, FASE.vuelta.titulo), s: bi(es, FASE.vuelta.sub) };
  const s = a.devuelto > 0 ? bi(es, DEVUELTO_CON_MONTO(usd(a.devuelto))) : a.modo === "pickup" ? bi(es, DEVUELTO_PICKUP) : a.conTarjeta ? bi(es, FASE.devuelto.sub) : bi(es, DEVUELTO_SIN_COBRO);
  return { t: bi(es, FASE.devuelto.titulo), s };
}
/* El aviso de arriba mientras el pedido sigue en camino o para recoger (con el alcohol ya devuelto, lo dice el encabezado del pedido). */
export function AvisoEstadoAlcohol({ a, es }: { a: AlcoholDelPedido; es: boolean }) {
  const r = resumenAlcohol(a, es);
  if (!r || alcoholSinEntregar(a)) return null;
  return <AvisoAlcohol tono="info" icon="shield" id={a.fase} t={r.t} s={r.s} />;
}

/* La línea de tiempo cuando el alcohol no se entregó (en lugar de «Entregado»). */
export function pasosAlcohol(a: AlcoholDelPedido, es: boolean, enviado: string): { label: string; time: string; state: string }[] {
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y);
  const vuelta = a.fase === "vuelta";
  return a.modo === "delivery"
    ? [{ label: E2("Pedido enviado", "Order sent"), time: enviado, state: "done" }, { label: E2("En camino", "On the way"), time: "", state: "done" },
        { label: E2("No se pudo entregar el alcohol", "The alcohol could not be handed over"), time: E2("Sin identificación verificada", "No ID verified"), state: "done" },
        { label: vuelta ? E2("De vuelta a la tienda", "Back to the store") : E2("Devuelto a la tienda", "Returned to the store"), time: vuelta ? E2("En camino", "On the way") : "", state: vuelta ? "current" : "done" }]
    : [{ label: E2("Pedido enviado", "Order sent"), time: enviado, state: "done" }, { label: E2("Listo para recoger", "Ready for pickup"), time: "", state: "done" },
        { label: E2("No se pudo entregar el alcohol", "The alcohol could not be handed over"), time: E2("Sin identificación verificada", "No ID verified"), state: "done" },
        { label: E2("Se quedó en la tienda", "It stayed at the store"), time: "", state: "done" }];
}
export function PasosAlcoholNoEntregado({ a, es, enviado, horizontal = false }: { a: AlcoholDelPedido; es: boolean; enviado: string; horizontal?: boolean }) {
  const pasos = pasosAlcohol(a, es, enviado);
  return <div data-alcohol-pasos className={horizontal ? "hidden lg:block " + caja : "lg:hidden " + caja}><OrderTracker steps={pasos} horizontal={horizontal} /></div>;
}
