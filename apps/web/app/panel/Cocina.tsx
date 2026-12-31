"use client";
/* C-4a (K1, Cocina viva) · Lo que comparten Comida y Mercados en el panel: por qué no se acepta un pedido de Mercados (el de Comida, en Pedidos.tsx; la lista es la misma), «Más minutos», los pedidos vivos al «Cerrar por hoy» y el
   aviso de pedido grande. Con los bloques del sistema; el servidor decide todo (lib/pedido-cancelar-comun, lib/pedido-minutos, lib/cerrar-hoy, lib/aceptar-solo). */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { VivoHoy } from "@/lib/cerrar-hoy";
import { usd as money } from "@/lib/dinero-comun";
import { TOQUES_MIN, type MasMin } from "@/lib/pedido-minutos-comun";
import { MOTIVOS_CX_NEG, MOTIVO_CX_NEG_L, OTRO_MAX, OTRO_MIN, SOLO_ENTREGA_CX, type MotivoCxNeg } from "@/lib/pedido-cancelar-comun";
import { nombreVisible } from "@/lib/textos-cuenta";
import { pedidoMinutos } from "./acciones-pedidos";
import { tieneCobros } from "./cobros-permiso";
import { puedeCerrar } from "./NoEntrega";
import type { Ctx } from "./Panel";
import { verBloque } from "./ver-bloque";

const kRec = (numero: string) => `rec:${numero}`;
export const rechazoAbierto = (c: Ctx, numero: string) => !!c.ui[kRec(numero)];
/* «Rechazar» no rechaza: abre el detalle con la lista de motivos. */
export function abrirRechazo(c: Ctx, det: string, numero: string) {
  c.setUi({ [kRec(numero)]: { m: null } });
  if (c.ruta.det !== det) c.det(det);
  verBloque(kRec(numero));
}
export function rechazoBloques(c: Ctx, o: { numero: string; entrega: boolean; tarjeta: boolean; rechazar: (x: { m: string; t: string }) => void }): Bloque[] {
  const { E2, es } = c, key = kRec(o.numero), h = c.ui[key] as { m: MotivoCxNeg | null; t?: string } | null | undefined;
  if (!h) return [];
  const t = h.t ?? "", tOk = h.m !== "otro" || (t.trim().length >= OTRO_MIN && t.trim().length <= OTRO_MAX);
  return [{ type: "group", ancla: key, k: E2("NO ACEPTAR EL PEDIDO", "DECLINE THE ORDER") },
    { type: "chips", k: E2("¿POR QUÉ? · LO VE EL CLIENTE", "WHY? · THE CLIENT SEES IT"), items: MOTIVOS_CX_NEG.filter((m) => o.entrega || !SOLO_ENTREGA_CX.includes(m)).map((m) => ({ l: MOTIVO_CX_NEG_L[m][es ? "es" : "en"], v: h.m === m ? "selected" : "filter", onClick: () => c.setUi({ [key]: { m, t } }) })) },
    ...(h.m === "otro" ? [{ type: "field", k: E2("CUÉNTALE EL MOTIVO", "TELL THEM THE REASON"), val: t, max: OTRO_MAX, count: `${t.length}/${OTRO_MAX}`, ph: E2("Ej.: se dañó el refrigerador", "E.g. the fridge broke down"), onChange: (v: string) => c.setUi({ [key]: { m: h.m, t: v.slice(0, OTRO_MAX) } }) } as Bloque] : []),
    { type: "note", tone: "info", t: !tieneCobros(c) ? E2("El cliente recibe el aviso con el motivo. No se puede deshacer.", "The client gets the notice with the reason. This cannot be undone.") : o.tarjeta ? E2("El cliente recibe el aviso con el motivo y se suelta lo retenido en su tarjeta: no se le cobra, y su banco puede tardar unos días en mostrarlo.", "The client gets the notice with the reason and the hold on their card is released: they are not charged, and their bank may take a few days to show it.") : E2("El cliente recibe el aviso con el motivo. No hay dinero que devolver.", "The client gets the notice with the reason. There is no money to refund.") },
    { type: "acts", items: [{ l: E2("Rechazar pedido", "Decline order"), v: "primary", icon: "close", off: c.pending || !h.m || !tOk, onClick: () => { if (h.m) o.rechazar({ m: h.m, t }); } },
      { l: E2("No, volver", "No, go back"), v: "ghost", off: c.pending, onClick: () => c.setUi({ [key]: null }) }] }];
}

/* Cada toque avisa al cliente: se dice antes. */
export function minutosBloques(c: Ctx, numero: string, x: MasMin | null): Bloque[] {
  if (!x) return [];
  const { E2 } = c, queda = x.tope - x.extra, cabe = queda >= TOQUES_MIN[0] /* lo escogido al aceptar puede dejar 1 a 4: ya no cabe ni el toque más corto */, hora = x.entrega ? E2(`Llega antes de las ${x.hora}`, `Arrives before ${x.hora}`) : E2(`Listo a las ${x.hora}`, `Ready at ${x.hora}`);
  const pedidos = x.extra ? E2(` Ya pediste ${x.extra} de ${x.tope} minutos.`, ` You already asked for ${x.extra} of ${x.tope} minutes.`) : "";
  const out: Bloque[] = [{ type: "group", k: E2("¿NECESITAS MÁS TIEMPO?", "NEED MORE TIME?") }];
  if (cabe) out.push({ type: "chips", k: E2("MÁS MINUTOS", "MORE MINUTES"), items: TOQUES_MIN.filter((m) => m <= queda).map((m) => ({ l: `+${m} min`, v: "filter",
    onClick: () => { if (!c.pending) c.run(() => pedidoMinutos(c.d.id, numero, m), (r: { hora?: string }) => E2(`Listo: el cliente ya sabe la hora nueva, ${r?.hora ?? ""}.`, `Done: the client knows the new time, ${r?.hora ?? ""}.`)); } })) });
  out.push({ type: "note", tone: cabe ? "info" : "warn", icon: "clock", t: cabe ? `${hora}.${pedidos} ${E2("Cada toque le avisa al cliente con la hora nueva.", "Each tap tells the client the new time.")}`
    : `${hora}. ${!x.extra ? E2("A este pedido no le caben más minutos. Si va a tardar más, llama al cliente.", "This order can’t take more minutes. If it will take longer, call the client.") : E2(`Ya pediste ${x.extra} minutos, el máximo. Si va a tardar más, llama al cliente.`, `You already asked for ${x.extra} minutes, the most allowed. If it will take longer, call the client.`)}` });
  if (x.drive === "pidiendo") out.push({ type: "note", tone: "warn", icon: "truck", t: E2("Se está pidiendo el viaje a DoorDash. Si lo acepta, la hora del repartidor puede ser la de antes: si llega primero, pídele que espere.", "The DoorDash trip is being requested. If they accept it, the driver’s time may be the earlier one: if they arrive first, ask them to wait.") });
  if (x.drive === "pedido") out.push({ type: "note", tone: "warn", icon: "truck", t: E2("Lo lleva DoorDash y su viaje ya está pedido: la hora del repartidor no cambia. Si llega antes, pídele que espere.", "DoorDash is delivering it and the trip is already requested: the driver’s time does not change. If they arrive early, ask them to wait.") });
  return out;
}

export const grandeNota = (c: Ctx): Bloque => ({ type: "note", tone: "warn", icon: "bag", t: c.E2("Pedido grande: decídelo tú. Pasa de lo que se acepta solo; mira si te da tiempo y si tienes todo.", "Large order: you decide. It is over what gets accepted automatically; check you have the time and everything in it.") });

/* «Cerrar por hoy»: los que siguen vivos. Terminarlos es lo normal; cancelar uno abre su hoja de siempre, con motivo y dinero. */
export function vivosBloques(c: Ctx): Bloque[] {
  const L: VivoHoy[] = [...(c.ped?.vivos ?? []), ...(c.mped?.vivos ?? [])], { E2, es } = c;
  if (!c.d.st.closedToday || !L.length) return [];
  const total = (c.ped?.vivos?.[0]?.de ?? 0) + (c.mped?.vivos?.[0]?.de ?? 0);
  const cancela = puedeCerrar(c), PASO: Record<VivoHoy["paso"], [string, string]> = { pend: [E2("POR CONTESTAR", "TO ANSWER"), "action"], cocina: [E2("EN COCINA", "COOKING"), "ink"], listo: [E2("LISTO", "READY"), "signal"], camino: [E2("EN CAMINO", "ON THE WAY"), "signal"] };
  return [{ type: "rows", k: E2(`TODAVÍA TIENES ${total} ${total === 1 ? "PEDIDO" : "PEDIDOS"} DE HOY`, `YOU STILL HAVE ${total} ${total === 1 ? "ORDER" : "ORDERS"} TODAY`), items: L.map((x): Fila => {
    const det = `${x.merc ? "merc" : "ped"}:${x.numero}`, num = x.merc ? x.numero : `#${x.numero}`;
    return { key: `vivo${x.numero}`, icon: x.entrega ? "truck" : "bag", t: `${num} · ${nombreVisible(x.who, es)}`, s: `${x.entrega ? E2("Entrega", "Delivery") : E2("Recoger", "Pickup")}${x.hora ? ` · ${x.programado ? E2("para las", "for") : E2("listo a las", "ready at")} ${x.hora}` : ""}`,
      r: money(x.total), tag: PASO[x.paso][0], tone: PASO[x.paso][1], chev: true, onClick: () => c.det(det),
      acts: cancela && (x.paso === "cocina" || x.paso === "listo") ? [{ l: E2("Cancelar", "Cancel"), v: "secondary", icon: "close", onClick: () => { c.setUi({ [`${x.merc ? "cxm" : "cxp"}:${x.numero}`]: { m: null, t: "" } }); c.det(det); } }] : undefined };
  }) }, { type: "note", tone: "info", icon: "info", t: `${total > L.length ? E2(`Aquí salen los primeros ${L.length}; al cerrarlos salen los demás. `, `The first ${L.length} show here; the rest show as you finish these. `) : ""}${E2("Ya no entran pedidos nuevos. Termina estos como siempre: nada se cancela solo.", "No new orders come in. Finish these as usual: nothing is cancelled automatically.")}${L.some((x) => x.paso === "pend") ? E2(" Los que están por contestar, acéptalos o recházalos.", " Accept or decline the ones waiting for an answer.") : ""}${cancela ? E2(" Si uno no lo puedes hacer, cancélalo con su motivo.", " If you can’t make one, cancel it with its reason.") : E2(" Cancelar un pedido aceptado lo hace el dueño o quien tiene «Cobros».", " Cancelling an accepted order is done by the owner or someone with “Payouts”.")}` }];
}
