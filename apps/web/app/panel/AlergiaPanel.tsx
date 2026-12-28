"use client";
/* C-6, pieza 7 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 12 y 13) · La petición de alergia en el pedido del panel, con los bloques del panel (PanelBloques), sin pieza nueva: arriba
   del pedido y en rojo, aparte de la nota del plato, con Aceptar, Proponer un ajuste y Rechazar. Como Uber Eats Manager (en rojo en la cocina; el negocio contesta y la puede apagar) y la
   pantalla de cocina de Toast (la alergia separada de los modificadores). Aquí no se decide nada: cada botón llama a la acción del servidor, que vuelve a comprobar el permiso y contesta
   una sola vez (lib/alergia-pedido.ts). La petición llega ya filtrada: a quien no atiende pedidos y al equipo que mira el panel no les llega (null). */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { NOMBRES } from "@/lib/dieta";
import { NOTA_ALERGIA_MAX, type PeticionLeida, type RespuestaAlergia } from "@/lib/alergia-comun";
import type { Ctx } from "./Panel";
import { dosIdiomas } from "@/lib/dos-idiomas";

type C = Pick<Ctx, "es" | "E2" | "pending">;
export type AlergiaVista = PeticionLeida & { ajuste: string | null; respuesta: RespuestaAlergia; borrada: boolean };

export function alergiaBloques(c: C, p: AlergiaVista | null, vivo: boolean, acc: { aceptar: () => void; ajustar: () => void; rechazar: () => void; texto: string | null; escribir: (t: string | null) => void }): Bloque[] {
  if (!p) return [];
  const { E2, es } = c;
  if (p.borrada) return [{ type: "note", tone: "info", icon: "lock", t: E2("Este pedido llevaba una petición de alergia. Su detalle ya se borró.", "This order had an allergy request. Its details were already deleted.") }];
  const que = p.alergenos.map((k) => (es ? NOMBRES[k].n.es : NOMBRES[k].n.en)).join(" · ");
  const out: Bloque[] = [{ type: "group", k: E2("PETICIÓN DE ALERGIA", "ALLERGY REQUEST"), first: true },
    { type: "note", tone: "danger", icon: "warning", t: [que && E2(`Alergia: ${que}.`, `Allergy: ${que}.`), p.nota && `«${p.nota}»`].filter(Boolean).join(" ") }];
  if (p.ajuste) out.push({ type: "note", tone: "info", icon: "edit", t: E2(`Propusiste: «${p.ajuste}»`, `You suggested: “${p.ajuste}”`) });
  if (p.respuesta === "pendiente" && !vivo) return out;
  if (p.respuesta === "pendiente" && acc.texto !== null) out.push(
    { type: "field", k: E2("QUÉ CAMBIO PROPONES", "WHAT CHANGE YOU SUGGEST"), val: acc.texto, area: true, rows: 3, max: NOTA_ALERGIA_MAX, count: `${acc.texto.length}/${NOTA_ALERGIA_MAX}`, ph: E2("Lo hacemos sin la salsa de maní y con aceite nuevo.", "We make it without the peanut sauce and with fresh oil."), onChange: acc.escribir },
    { type: "note", tone: "info", icon: "clock", t: E2("El cliente tiene 10 minutos o más para aprobarlo. El precio no cambia. Si no lo aprueba, el pedido se cancela y no se le cobra.", "The client has at least 10 minutes to approve it. The price does not change. If they do not approve it, the order is cancelled and they are not charged.") },
    { type: "acts", items: [{ l: E2("Enviar al cliente", "Send to the client"), v: "primary", icon: "check", off: c.pending || acc.texto.trim().length < 3, onClick: acc.ajustar }, { l: E2("No, volver", "No, go back"), v: "ghost", off: c.pending, onClick: () => acc.escribir(null) }] });
  else if (p.respuesta === "pendiente") out.push(
    { type: "note", tone: "info", icon: "clock", t: E2("Contéstala antes de aceptar el pedido. Acepta solo si tu cocina puede prepararlo sin eso; si dudas, propón un cambio o recházalo. Al rechazar, al cliente no se le cobra.", "Answer it before accepting the order. Accept only if your kitchen can prepare it without that; if in doubt, suggest a change or decline. If you decline, the client is not charged.") },
    { type: "acts", items: [
      { l: E2("Aceptar petición y pedido", "Accept request and order"), v: "primary", icon: "check", off: c.pending, onClick: acc.aceptar },
      { l: E2("Proponer un cambio", "Suggest a change"), v: "secondary", icon: "edit", off: c.pending, onClick: () => acc.escribir("") },
      { l: E2("Rechazar", "Decline"), v: "secondary", icon: "close", off: c.pending, onClick: acc.rechazar }] });
  else out.push({ type: "note", tone: p.respuesta === "aceptada" ? "ok" : p.respuesta === "ajuste" ? "warn" : "info", icon: p.respuesta === "aceptada" ? "check" : p.respuesta === "ajuste" ? "clock" : "lock",
    t: p.respuesta === "aceptada" ? E2("Petición aceptada: prepáralo sin eso y con utensilios limpios.", "Request accepted: prepare it without that and with clean utensils.")
      : p.respuesta === "ajuste" ? (vivo ? E2("Espera a que el cliente lo apruebe antes de cocinar.", "Wait for the client to approve it before cooking.") : E2("El cliente no lo aprobó. No se le cobró.", "The client did not approve it. They were not charged."))
        : E2("La petición se rechazó. Al cliente no se le cobra.", "The request was declined. The client is not charged.") });
  return out;
}

/* COM-31 · En la tarjeta de «En cocina»: la petición ya aceptada en una línea, entera. */
export function alergiaLinea(c: Pick<C, "es" | "E2">, p: Pick<AlergiaVista, "alergenos" | "nota" | "ajuste">): string {
  const que = p.alergenos.map((k) => (c.es ? NOMBRES[k].n.es : NOMBRES[k].n.en)).join(", ");
  return [`${c.E2("ALERGIA", "ALLERGY")}: ${[que, p.nota && `«${p.nota}»`].filter(Boolean).join(" · ")}`, p.ajuste && `${c.E2("ACORDADO", "AGREED")}: «${p.ajuste}»`].filter(Boolean).join(" · ");
}

/* C-10 · Comida por semana: la alergia de quien está apuntado, por contestar. Las mismas piezas que la de un pedido; se contesta una vez y vale mientras la persona no la cambie. */
export function alergiaSemana(c: C, p: Pick<PeticionLeida, "alergenos" | "nota"> & { quien: string; platos: string }, contestar: ((si: boolean) => void) | null): Bloque[] {
  const { E2, es } = c, que = p.alergenos.map((k) => (es ? NOMBRES[k].n.es : NOMBRES[k].n.en)).join(" · ");
  return [{ type: "note", tone: "danger", icon: "warning", t: `${p.quien} · ${p.platos}. ${[que && E2(`Alergia: ${que}.`, `Allergy: ${que}.`), p.nota && `«${p.nota}»`].filter(Boolean).join(" ")}` },
    ...(contestar ? [{ type: "acts" as const, items: [
      { l: E2("Puedo prepararlo así", "I can make it"), v: "primary" as const, icon: "check", off: c.pending, onClick: () => contestar(true) },
      { l: E2("No puedo", "I can’t"), v: "secondary" as const, icon: "close", off: c.pending, onClick: () => contestar(false) }] }] : [])];
}

/* Super Admin › Soporte: la petición del pedido ligado al caso, solo para leer. */
export function alergiaEquipo(es: boolean, p: AlergiaVista): Bloque[] {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), que = p.alergenos.map((k) => (es ? NOMBRES[k].n.es : NOMBRES[k].n.en)).join(" · ");
  const r: Record<RespuestaAlergia, string> = { pendiente: E2("Sin contestar", "Not answered"), aceptada: E2("Aceptada", "Accepted"), ajuste: E2("El negocio propuso un cambio", "The business suggested a change"), rechazada: E2("Rechazada", "Declined") };
  return [{ type: "group", k: E2("PETICIÓN DE ALERGIA DEL PEDIDO", "ORDER’S ALLERGY REQUEST") }, p.borrada
    ? { type: "note", tone: "info", icon: "lock", t: E2(`Su detalle ya se borró. Respuesta: ${r[p.respuesta]}.`, `Its details were already deleted. Answer: ${r[p.respuesta]}.`) }
    : { type: "kv", cols: 2, items: [{ k: E2("ALERGIA", "ALLERGY"), v: que || E2("Solo en la nota", "Only in the note") }, { k: E2("RESPUESTA", "ANSWER"), v: r[p.respuesta] },
      ...(p.nota ? [{ k: E2("LO QUE ESCRIBIÓ", "WHAT THEY WROTE"), v: p.nota }] : []), ...(p.ajuste ? [{ k: E2("CAMBIO PROPUESTO", "SUGGESTED CHANGE"), v: p.ajuste }] : [])] }];
}

/* Lo que vendes › Menú › ajustes: atenderlas o no. Encendido de fábrica: así toda alergia la lee una persona antes de aceptar. */
export function alergiaAjuste(c: C, atiende: boolean, cambiar: (v: boolean) => void): Bloque[] {
  const { E2 } = c;
  return [{ type: "chips", k: E2("PETICIONES DE ALERGIA", "ALLERGY REQUESTS"),
    help: atiende ? E2("El cliente te dice su alergia al pagar y tú la contestas antes de que se le cobre. Un pedido con petición no se acepta solo.", "The client tells you their allergy at checkout and you answer before they are charged. An order with a request is not accepted automatically.")
      : E2("Al pagar le decimos al cliente que no las atiendes y que te llame si tiene una alergia.", "At checkout we tell the client you don’t take them and to call you if they have an allergy."),
    items: [{ l: E2("Las atiendo", "I take them"), v: atiende ? "selected" : "filter", onClick: () => { if (!atiende && !c.pending) cambiar(true); } },
      { l: E2("No las atiendo", "I don’t take them"), v: atiende ? "filter" : "selected", onClick: () => { if (atiende && !c.pending) cambiar(false); } }] }];
}
