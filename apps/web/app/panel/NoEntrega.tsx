"use client";
/* A-1 · «No se pudo entregar» y «En camino pasado su plazo» del panel, los mismos para Comida, Mercados y Tiendas con envío. Dos motivos, cuánto vuelve con
   cada uno y qué falta del repartidor: todo lo calcula el servidor (lib/encargo-no-entregado.ts) y aquí solo se muestra. Como DoorDash y Uber Eats
   («customer unavailable»). Lo ve quien puede cancelar un pedido aceptado; cada acción lo decide otra vez. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { faltaNadie, NO_ENTREGA, type NoEntrega, type PruebaNadie } from "@/lib/encargo-no-entregado-comun";
import type { VistaNoEntrega } from "@/lib/encargo-no-entregado";
import { dineroAlNegocio, type DevCancelar } from "@/lib/devolucion-cancelar";
import { usd as money } from "@/lib/dinero-comun";
import type { Res } from "./acciones";
import type { Ctx } from "./Panel";

export type CosaNoEntrega = "encargo" | "pedido" | "envio";
type Hecho = { devolucion?: DevCancelar; dinero?: { es: string; en: string }; faltan?: PruebaNadie[]; cambio?: number };
export const puedeCerrar = (c: Ctx) => c.d.kind === "owner" || c.d.partes.includes("all") || (c.d.partes.includes("ord") && c.d.partes.includes("pay"));
export const claveNoEntrega = (numero: string) => `noent:${numero}`;

/* El aviso de que lleva demasiado «En camino» (lib/entrega-tarde-comun.ts pone el plazo; el servidor dice si ya pasó). */
export function avisoTarde(c: Ctx, tarde: boolean | undefined): Bloque | null {
  if (!tarde) return null;
  return { type: "note", tone: "warn", icon: "clock", t: c.E2("Lleva más de lo esperado en camino. Si ya llegó, márcalo «Entregado»; si no se pudo, usa «No se pudo entregar». El cliente ya puede avisar que no le llegó.", "It has been on the way longer than expected. If it arrived, mark it “Delivered”; if it could not be delivered, use “Could not deliver”. The customer can now report it never arrived.") };
}

export function noEntregaBloques(c: Ctx, o: { numero: string; v: VistaNoEntrega | null | undefined; cosa: CosaNoEntrega; accion: (motivo: string, visto: number) => Promise<Res & Hecho>; desde?: NoEntrega }): (Bloque | null)[] {
  const { E2, es } = c, v = o.v;
  if (!v || !puedeCerrar(c)) return [];
  const enc = o.cosa === "encargo", key = claveNoEntrega(o.numero), h = c.ui[key] as { m: NoEntrega | null } | null | undefined;
  if (!h) return [{ type: "acts", pt: "4px", items: [{ l: E2("No se pudo entregar", "Could not deliver"), v: "secondary", icon: "close", off: c.pending, onClick: () => c.setUi({ [key]: { m: o.desde ?? null } }) }] }];
  // En un encargo «Nadie lo recibió» espera a su franja; en lo demás, a las pruebas del repartidor, y solo donde el servidor lo ofrece.
  const conNadie = enc || !!v.ofreceNadie, m: NoEntrega | null = h.m === "enc_nadie" && !conNadie ? null : h.m;
  const cents = m === "enc_nadie" ? v.nadie : v.negocio, faltan = !enc && m === "enc_nadie" ? v.pruebas?.faltan ?? [] : [], antes = enc && m === "enc_nadie" && !v.empezo, falta = antes || faltan.length > 0;
  const out: (Bloque | null)[] = [{ type: "group", k: E2("NO SE PUDO ENTREGAR", "COULD NOT DELIVER") },
    { type: "chips", k: E2("¿QUÉ PASÓ? · LO VE EL CLIENTE", "WHAT HAPPENED? · THE CLIENT SEES IT"), items: NO_ENTREGA.filter((x) => x === "enc_no_llevado" || conNadie).map((x) => ({ l: x === "enc_nadie" ? E2("Nadie lo recibió", "Nobody received it") : E2("No pudimos llevarlo", "We could not deliver it"), v: m === x ? "selected" : "filter", onClick: () => c.setUi({ [key]: { m: x } }) })) },
    { type: "kv", items: [
      ...(conNadie ? [{ k: E2("SI NADIE LO RECIBIÓ, VUELVE", "IF NOBODY RECEIVED IT, REFUNDS"), v: money(v.nadie) }] : []),
      { k: E2("SI NO PUDIMOS LLEVARLO, VUELVE", "IF WE COULD NOT DELIVER IT, REFUNDS"), v: money(v.negocio) }] }];
  if (antes) out.push({ type: "note", tone: "info", icon: "clock", t: E2("Su franja todavía no empieza: esto se marca desde esa hora.", "Its time window has not started: this can be marked from then on.") });
  else if (faltan.length) {
    const f = faltaNadie(faltan);
    out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Para marcar «Nadie lo recibió» falta del repartidor: ${f.es}. Sin eso, usa «No pudimos llevarlo».`, `To mark “Nobody received it”, the driver still needs: ${f.en}. Without that, use “We could not deliver it”.`) });
  } else if (m) {
    // Lo que solo estaba retenido no «se devuelve»: se suelta.
    const ret = v.retenido ?? 0, que = enc ? E2("El encargo queda cancelado y no se puede deshacer.", "The special order is cancelled and this cannot be undone.") : E2("Queda cancelado y no se puede deshacer.", "It is cancelled and this cannot be undone.");
    const dinero = cents <= 0 ? (!enc && m === "enc_nadie" && o.cosa === "pedido" && v.negocio > 0 ? E2("No se devuelve nada: el pedido se preparó y el viaje se hizo.", "Nothing is refunded: the order was prepared and the trip was made.") : E2("No queda nada por devolver.", "There is nothing left to refund."))
      : ret >= cents ? E2(`Son ${money(cents)} retenidos en la tarjeta del cliente: se sueltan y eso no se le cobra.`, `${money(cents)} held on the client's card is released and not charged.`)
        : E2(`Se devuelven ${money(cents)} a la tarjeta del cliente.`, `${money(cents)} goes back to the client's card.`);
    const porque = cents <= 0 ? "" : m === "enc_nadie" ? E2(" Es todo menos el envío y la propina, porque el viaje se hizo.", " That is everything except the delivery fee and tip, because the trip was made.")
      : E2(" Es todo lo que pagó, con el envío y la propina: un accidente, se dañó u otra causa del negocio.", " That is everything they paid, delivery fee and tip included: an accident, damage or another cause on your side.");
    const rastro = m === "enc_nadie" ? E2(" Queda anotado que lo dices tú, y el cliente puede pedir ayuda si no está de acuerdo.", " It is recorded that you said so, and the client can ask for help if they disagree.") : "";
    out.push({ type: "note", tone: "danger", icon: "warning", t: `${dinero}${porque}${rastro} ${que}` });
  }
  const suelta = cents > 0 && (v.retenido ?? 0) >= cents;
  out.push({ type: "acts", items: [{ l: m && !falta && cents > 0 ? (suelta ? E2(`Confirmar y soltar ${money(cents)}`, `Confirm and release ${money(cents)}`) : E2(`Confirmar y devolver ${money(cents)}`, `Confirm and refund ${money(cents)}`)) : E2("Confirmar", "Confirm"), v: "primary", icon: "check", off: c.pending || !m || falta,
    onClick: () => c.run(() => o.accion(m ?? "", cents), (r: Hecho) => {
      const t = r?.dinero ?? (r?.devolucion ? dineroAlNegocio(r.devolucion) : { es: "", en: "" });
      return `${enc ? E2("Encargo cerrado.", "Special order closed.") : o.cosa === "envio" ? E2("Envío cerrado.", "Shipment closed.") : E2("Pedido cerrado.", "Order closed.")}${es ? t.es : t.en}`;
    }, () => c.setUi({ [key]: null })) },
    { l: E2("Volver", "Go back"), v: "ghost", off: c.pending, onClick: () => c.setUi({ [key]: null }) }] });
  return out;
}
