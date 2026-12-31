"use client";
/* S-89 · Un pedido aceptado que pasó su hora, en el panel del negocio: qué ve el cliente, «Proponer otra hora» (solo las horas que da el servidor) y, si está listo y nadie viene,
   hasta cuándo se guarda, «Guardarlo hasta…» y «Nadie lo recogió». Como el tablero de DoorDash (ajustar el tiempo por pasos) y Uber Eats (avisar del retraso). Decide lib/pedido-tarde.ts. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { DetallePed } from "@/lib/pedidos";
import { aLas, MOTIVO_TARDE_L } from "@/lib/pedido-tarde-comun";
import type { Ctx } from "./Panel";
import { segunCobros, tieneCobros } from "./cobros-permiso";
import { puedeCerrar } from "./NoEntrega";
import { pedidoGuardarMas, pedidoNoRecogido, pedidoOtraHora } from "./acciones-pedidos";

export function tardeBloques(c: Ctx, x: Pick<DetallePed, "numero" | "otraHora" | "sinRecoger" | "cierreTarde"> & { pago: unknown }): (Bloque | null)[] {
  const { E2, es } = c, L = (b: { es: string; en: string }) => (es ? b.es : b.en), out: (Bloque | null)[] = [];
  const t = x.otraHora, kH = `hora:${x.numero}`, kN = `norec:${x.numero}`;
  if (t) {
    const cliente = t.acepto && !t.paso ? E2(`El cliente aceptó la otra hora: es para ${L(t.nueva!)}.`, `The client accepted the new time: it is for ${L(t.nueva!)}.`)
      : t.nueva && !t.paso ? E2(`Propusiste ${L(t.nueva)}. El cliente todavía no contesta; si no le sirve, puede cancelarlo y se le devuelve todo.`, `You suggested ${L(t.nueva)}. The client has not answered yet; if it does not work for them, they can cancel and are fully refunded.`)
      : t.puede ? E2("El cliente ya puede cancelarlo y se le devuelve todo.", "The client can already cancel it and is fully refunded.") : t.desde ? E2(`Desde ${L(t.desde)} el cliente puede cancelarlo y se le devuelve todo.`, `From ${L(t.desde)} the client can cancel it and is fully refunded.`) : "";
    if (t.dd) out.push({ type: "note", tone: "warn", icon: "clock", t: E2("Está listo y DoorDash todavía no lo recoge. El equipo de To’Latino lo está mirando.", "It is ready and DoorDash has not picked it up yet. The To’Latino team is looking at it.") });
    else if (t.paso) out.push({ type: "note", tone: "danger", icon: "warning", t: `${E2(`Va tarde: era para ${L(t.nueva ?? t.era)}. Márcalo en cuanto esté`, `Running late: it was for ${L(t.nueva ?? t.era)}. Mark it as soon as it is ready`)}${t.propone.length ? E2(" o propón otra hora", " or suggest another time") : ""}. ${cliente}${t.espera ? E2(" Dijo que sigue esperando.", " They said they are still waiting.") : ""}${t.sola ? E2(` Si nadie contesta, se cancela solo ${L(aLas(t.sola))}.`, ` If nobody answers, it is cancelled automatically ${L(aLas(t.sola))}.`) : ""}` });
    else if (t.nueva) out.push({ type: "note", tone: t.acepto ? "ok" : "info", icon: "clock", t: cliente });
    if (t.propone.length) {
      const h = c.ui[kH] as number | null | undefined, sel = t.propone.find((o) => o.min === h);
      if (h == null) out.push({ type: "acts", pt: "4px", items: [{ l: E2("Proponer otra hora", "Suggest another time"), v: "secondary", icon: "clock", off: c.pending, onClick: () => c.setUi({ [kH]: 0 }) }] });
      else out.push({ type: "chips", k: E2("¿PARA CUÁNDO ESTARÍA? · LO DECIDE EL CLIENTE", "WHEN WOULD IT BE READY? · THE CLIENT DECIDES"), items: t.propone.map((o) => ({ l: L(o.hora).replace(/^las? /, ""), v: o.min === h ? "selected" : "filter", onClick: () => c.setUi({ [kH]: o.min }) })) },
        { type: "acts", items: [{ l: sel ? E2(`Proponer ${L(sel.hora)}`, `Suggest ${L(sel.hora)}`) : E2("Elige una hora", "Choose a time"), v: "primary", icon: "check", off: c.pending || !sel,
          onClick: () => c.run(() => pedidoOtraHora(c.d.id, x.numero, sel!.min, sel!.at), E2("Listo: el cliente ya la ve y decide. Te avisamos.", "Done: the client can see it and decides. We will let you know."), () => c.setUi({ [kH]: null })) },
          { l: E2("Volver", "Go back"), v: "ghost", off: c.pending, onClick: () => c.setUi({ [kH]: null }) }] });
    }
  }
  const s = x.sinRecoger;
  if (s) {
    const h = s.hasta && L(s.hasta), alc = s.alcohol ? E2(" El alcohol vuelve al estante, no se da a otra persona, y se devuelve su parte.", " The alcohol goes back on the shelf, is not given to anyone else, and its part is refunded.") : "";
    out.push({ type: "note", tone: s.puede ? "warn" : "info", icon: "clock", t: s.puede ? `${E2("Está listo y nadie lo recogió. Ya pasó la hora que le dijimos al cliente.", "It is ready and nobody picked it up. The time we told the client has passed.")}${alc}`
      : h ? `${E2(`Está listo y todavía no pasan por él. Ya se lo recordamos: se le guarda hasta ${h}. ${s.devuelve ? x.pago && tieneCobros(c) ? "Después se cancela, tus cajas vuelven al inventario y se le devuelve lo que pagó. Si ya se lo llevó, márcalo." : "Después se cancela y tus cajas vuelven al inventario. Si ya se lo llevó, márcalo." : segunCobros(c, "Después queda como no recogido y no se devuelve, porque se preparó.", "Después queda como no recogido.")}`, `It is ready and they have not come yet. We reminded them: it is held until ${h}. ${s.devuelve ? x.pago && tieneCobros(c) ? "After that it is cancelled, your cases go back to stock and they get back what they paid. If they already took it, mark it." : "After that it is cancelled and your cases go back to stock. If they already took it, mark it." : segunCobros(c, "After that it is marked as not picked up and is not refunded, because it was prepared.", "After that it is marked as not picked up.")}`)}${alc}`
      : E2("Está listo y todavía no pasan por él. Se lo recordamos nosotros.", "It is ready and they have not come yet. We will remind them.") });
    if (s.mas) out.push({ type: "acts", pt: "4px", items: [{ l: E2(`Guardarlo hasta ${L(s.mas)}`, `Hold it until ${L(s.mas)}`), v: "secondary", icon: "clock", off: c.pending,
      onClick: () => c.run(() => pedidoGuardarMas(c.d.id, x.numero), (r: { hora?: { es: string; en: string } }) => E2(`Se guarda hasta ${r?.hora ? L(r.hora) : ""}. Ya se lo dijimos al cliente.`, `Held until ${r?.hora ? L(r.hora) : ""}. We told the client.`)) }] });
    if (s.puede && puedeCerrar(c)) {
      if (!c.ui[kN]) out.push({ type: "acts", pt: "4px", items: [{ l: E2("Nadie lo recogió", "Nobody picked it up"), v: "secondary", icon: "close", off: c.pending, onClick: () => c.setUi({ [kN]: true }) }] });
      else out.push({ type: "note", tone: "danger", icon: "warning", t: `${s.devuelve ? `${E2("El pedido se cancela y tus cajas vuelven al inventario.", "The order is cancelled and your cases go back to stock.")}${x.pago ? E2(" Se le devuelve todo lo que pagó.", " They get back everything they paid.") : ""}` : x.pago ? s.alcohol ? E2("El pedido se cierra y solo se le devuelve lo del alcohol: lo demás se preparó.", "The order is closed and only the alcohol is refunded: the rest was prepared.") : E2("El pedido se cierra y no se le devuelve nada: se preparó.", "The order is closed and nothing is refunded: it was prepared.") : E2("El pedido se cierra. Pagaba en el local: no se cobra nada.", "The order is closed. They were paying at the store: nothing is charged.")}${s.devuelve ? E2(" Queda anotado que lo dices tú. No se puede deshacer.", " It is recorded that you said so. It cannot be undone.") : ` ${E2("Queda anotado que lo dices tú, y el cliente puede pedir ayuda durante 7 días si no estaba listo. No se puede deshacer.", "It is recorded that you said so, and the client can ask for help for 7 days if it was not ready. This cannot be undone.")}`}` },
        { type: "acts", items: [{ l: E2("Confirmar y cerrar", "Confirm and close"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => pedidoNoRecogido(c.d.id, x.numero), (r: { dinero?: { es: string; en: string } }) => `${E2("Pedido cerrado.", "Order closed.")}${r?.dinero ? ` ${L(r.dinero)}` : ""}`, () => c.setUi({ [kN]: null })) },
          { l: E2("Volver", "Go back"), v: "ghost", off: c.pending, onClick: () => c.setUi({ [kN]: null }) }] });
    }
  }
  const z = x.cierreTarde;
  if (z) {
    const m = L(MOTIVO_TARDE_L[z.m]), q = z.m === "no_recogido" ? (z.por === "admin" ? E2("To’Latino cerró este pedido: nadie lo recogió.", "To’Latino closed this order: nobody picked it up.") : z.por === "business" ? E2("Cerraste este pedido: nadie lo recogió.", "You closed this order: nobody picked it up.") : E2("Este pedido se cerró solo: nadie lo recogió.", "This order closed automatically: nobody picked it up."))
      : z.por === "user" ? E2(`El cliente canceló este pedido. Motivo: ${m}.`, `The client cancelled this order. Reason: ${m}.`) : E2(`Este pedido se canceló solo. Motivo: ${m}.`, `This order was cancelled automatically. Reason: ${m}.`);
    out.push({ type: "note", tone: "ink", icon: "close", t: `${q} ${L(z.dinero)}`.trim() });
  }
  return out;
}
