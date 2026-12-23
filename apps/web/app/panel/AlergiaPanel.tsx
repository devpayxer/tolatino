"use client";
/* C-6, pieza 7 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 12 y 13) · La petición de alergia en el pedido del panel, con los bloques del panel (PanelBloques), sin pieza nueva: arriba
   del pedido y en rojo, aparte de la nota del plato, con Aceptar, Proponer un ajuste y Rechazar. Como Uber Eats Manager (en rojo en la cocina; el negocio contesta y la puede apagar) y la
   pantalla de cocina de Toast (la alergia separada de los modificadores). Aquí no se decide nada: cada botón llama a la acción del servidor, que vuelve a comprobar el permiso y contesta
   una sola vez (lib/alergia-pedido.ts). La petición llega ya filtrada: a quien no atiende pedidos y al equipo que mira el panel no les llega (null). */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { NOMBRES } from "@/lib/dieta";
import type { PeticionLeida, RespuestaAlergia } from "@/lib/alergia-comun";
import type { Ctx } from "./Panel";

type C = Pick<Ctx, "es" | "E2" | "pending">;
export type AlergiaVista = PeticionLeida & { respuesta: RespuestaAlergia; borrada: boolean };

export function alergiaBloques(c: C, p: AlergiaVista | null, acc: { aceptar: () => void; ajustar: () => void; rechazar: () => void }): Bloque[] {
  if (!p) return [];
  const { E2, es } = c;
  if (p.borrada) return [{ type: "note", tone: "info", icon: "lock", t: E2("Este pedido llevaba una petición de alergia. Su detalle ya se borró.", "This order had an allergy request. Its details were already deleted.") }];
  const que = p.alergenos.map((k) => (es ? NOMBRES[k].n.es : NOMBRES[k].n.en)).join(" · ");
  const out: Bloque[] = [{ type: "group", k: E2("PETICIÓN DE ALERGIA", "ALLERGY REQUEST"), first: true },
    { type: "note", tone: "danger", icon: "warning", t: [que && E2(`Alergia: ${que}.`, `Allergy: ${que}.`), p.nota && `«${p.nota}»`].filter(Boolean).join(" ") }];
  if (p.respuesta === "pendiente") out.push(
    { type: "note", tone: "info", icon: "clock", t: E2("Contéstala antes de aceptar el pedido. Acepta solo si tu cocina puede prepararlo sin eso; si dudas, propón un ajuste o recházalo. Al rechazar, al cliente no se le cobra.", "Answer it before accepting the order. Accept only if your kitchen can prepare it without that; if in doubt, suggest a change or decline. If you decline, the client is not charged.") },
    { type: "acts", items: [
      { l: E2("Aceptar", "Accept"), v: "primary", icon: "check", off: c.pending, onClick: acc.aceptar },
      { l: E2("Proponer un ajuste", "Suggest a change"), v: "secondary", icon: "edit", off: c.pending, onClick: acc.ajustar },
      { l: E2("Rechazar", "Decline"), v: "secondary", icon: "close", off: c.pending, onClick: acc.rechazar }] });
  else out.push({ type: "note", tone: p.respuesta === "aceptada" ? "ok" : p.respuesta === "ajuste" ? "warn" : "info", icon: p.respuesta === "aceptada" ? "check" : p.respuesta === "ajuste" ? "clock" : "lock",
    t: p.respuesta === "aceptada" ? E2("Petición aceptada: prepáralo sin eso y con utensilios limpios.", "Request accepted: prepare it without that and with clean utensils.")
      : p.respuesta === "ajuste" ? E2("Propusiste un ajuste. Espera a que el cliente lo apruebe antes de cocinar.", "You suggested a change. Wait for the client to approve it before cooking.")
        : E2("La petición se rechazó. Al cliente no se le cobra.", "The request was declined. The client is not charged.") });
  return out;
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
