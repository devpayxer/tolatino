/* REP-1 · Un cobro en efectivo que subió tarde, para quien lo decide (Panel y Super Admin). Solo pinta lo que manda el servidor: qué caso es, qué se puede decidir
   (puede/porque) y con qué monto. La decisión la vuelve a comprobar lib/cobro-tardio.ts. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { Caso, CobroTardio, Decision } from "@/lib/cobro-tardio";
import { usd } from "@/lib/dinero-comun";
import { numVisible } from "@/lib/reparto-comun";

type EF = (es: string, en: string) => string;
export type FormaCobro = { id: string; d: Decision; motivo: string; monto: number | null };
/* La fecha la formatea quien pinta: el panel en la zona de su ciudad, el Super Admin como el resto de Repartidores. */
export type Cuando = (iso: string) => string;
export const DECIDIDO = (E2: EF): Record<Decision, string> => ({ cobro: E2("Ya cobró", "Collected"), no_cobro: E2("No cobró", "Did not collect"), sin_efecto: E2("Sin efecto", "Set aside") });

const CASO = (E2: EF, x: CobroTardio): Record<Caso, string> => ({
  espera: E2("El pedido espera tu decisión: no se asigna, no se cobra ni se cierra. Con «Ya cobró» queda entregado y el efectivo a cuenta de quien lo cobró.", "The order is waiting for your decision: it can't be assigned, charged or closed. “Collected” marks it delivered and puts the cash on whoever collected it."),
  sin_efectivo: E2("El pedido ya está cerrado sin efectivo anotado: «Ya cobró» se lo anota a quien lo cobró.", "The order is already closed with no cash on it: “Collected” records it for whoever collected it."),
  corrige: E2(`El pedido ya tiene ${x.anotado === null ? "efectivo" : usd(x.anotado)} de esta persona. «Ya cobró» lo cambia por el monto que confirmes; no se suma.`, `The order already has ${x.anotado === null ? "cash" : usd(x.anotado)} from this person. “Collected” replaces it with the amount you confirm; it is not added.`),
  doble: E2("Posible cobro doble: el pedido ya se cobró o se cerró por otro lado. Decidir no cambia el pedido. Si el cliente pagó dos veces, devuélvele.", "Possible double charge: the order was already paid or closed another way. Deciding does not change the order. If the customer paid twice, give it back."),
  cancelado: E2("El pedido se canceló. Si cobró, el equipo de To'Latino recibe el caso para devolver ese efectivo al cliente.", "The order was cancelled. If they collected, the To'Latino team gets the case to return that cash to the customer."),
  doordash: E2("Este pedido va o fue por DoorDash. Si cobró, queda anotado a su nombre sin tocar el pedido.", "This order goes or went through DoorDash. If they collected, it is recorded under their name without touching the order."),
  alcohol: E2("Pedido con alcohol sin identificación revisada.", "Order with alcohol and no ID check."),
  pagado: E2("Este pedido no se cobraba en efectivo: solo marcó que lo entregó.", "This order was not paid in cash: they only marked it delivered."),
});

export function resumenCobro(E2: EF, x: CobroTardio): string {
  return x.monto === null ? E2(`${x.repartidor.nombre} marcó que lo entregó`, `${x.repartidor.nombre} marked it delivered`) : E2(`${x.repartidor.nombre} dice que cobró ${usd(x.otroMonto ?? x.monto)}`, `${x.repartidor.nombre} says they collected ${usd(x.otroMonto ?? x.monto)}`);
}
/* La lista (Hoy, Entrega, Super Admin): una fila por cobro abierto, que abre su pedido. */
export function filasCobro(E2: EF, cuando: Cuando, L: CobroTardio[], abrir: (x: CobroTardio) => void, conNegocio = false): Fila[] {
  return L.map((x) => ({ key: `ct${x.id}`, icon: "dollar", t: `${numVisible(x.numero)}${conNegocio ? ` · ${x.negocio.nombre}` : ""}`, s: `${resumenCobro(E2, x)} · ${cuando(x.llego)}`,
    tag: E2("POR DECIDIR", "TO DECIDE"), tone: "action", chev: true, onClick: () => abrir(x) }));
}
export function bloquesCobroTardio({ E2, es, cuando, x, forma, set, off, decidir, devuelto }: {
  E2: EF; es: boolean; cuando: Cuando; x: CobroTardio; forma: FormaCobro | null; set: (f: FormaCobro | null) => void; off: boolean; decidir: (f: FormaCobro) => void; devuelto: (cobro: string, monto: number) => void;
}): Bloque[] {
  const abierto = x.estado === "abierto", quien = x.repartidor.nombre + (x.repartidor.enEquipo ? "" : E2(" (ya no está en el equipo)", " (no longer on the team)"));
  const B: Bloque[] = [{ type: "group", k: abierto ? E2(`COBRO EN EFECTIVO POR DECIDIR · ${numVisible(x.numero)}`, `CASH PAYMENT TO DECIDE · ${numVisible(x.numero)}`) : E2(`COBRO DECIDIDO · ${numVisible(x.numero)}`, `PAYMENT DECIDED · ${numVisible(x.numero)}`) },
    { type: "kv", items: [{ k: E2("LO DICE", "SAID BY"), v: quien },
      ...(x.monto === null ? [] : [{ k: E2("DICE QUE COBRÓ", "SAYS THEY COLLECTED"), v: x.otroMonto === null ? usd(x.monto) : E2(`${usd(x.monto)} y después ${usd(x.otroMonto)}`, `${usd(x.monto)}, later ${usd(x.otroMonto)}`) }, { k: E2("TOTAL DEL PEDIDO", "ORDER TOTAL"), v: usd(x.total) }]),
      { k: E2("HORA DE SU TELÉFONO", "TIME ON THEIR PHONE"), v: `${x.horaTelefono ? cuando(x.horaTelefono) : "—"}${x.horaDudosa && x.horaTelefono ? E2(" · no cuadra con cuando lo tuvo", " · does not match when they had it") : ""}` },
      { k: E2("LLEGÓ AL SISTEMA", "REACHED US"), v: cuando(x.llego) }] }];
  if (!abierto) {
    B.push({ type: "note", tone: "ok", icon: "check", t: `${x.decision ? DECIDIDO(E2)[x.decision] : ""}${x.montoDecidido === null ? "" : ` · ${usd(x.montoDecidido)}`}${x.decidioEquipo ? E2(" · lo decidió el equipo de To'Latino", " · decided by the To'Latino team") : ""}${x.motivo ? ` · ${x.motivo}` : ""}` });
    if (x.porDevolver) {
      B.push({ type: "note", tone: "warn", icon: "dollar", t: E2(`Falta devolverle ${usd(x.porDevolver)} al cliente, en persona.`, `${usd(x.porDevolver)} still has to go back to the customer, in person.`) });
      if (x.puedeMarcar) B.push({ type: "acts", items: [{ l: E2(`Ya le devolví ${usd(x.porDevolver)}`, `I gave back ${usd(x.porDevolver)}`), v: "primary", icon: "check", off, onClick: () => { if (window.confirm(E2(`¿Ya le devolviste ${usd(x.porDevolver!)} al cliente?`, `Did you give ${usd(x.porDevolver!)} back to the customer?`))) devuelto(x.id, x.porDevolver!); } }] });
    } else if (x.devueltoAt && x.devuelto !== null) B.push({ type: "note", tone: "ok", icon: "check", t: E2(`Devuelto al cliente: ${usd(x.devuelto)} · ${cuando(x.devueltoAt)}`, `Given back to the customer: ${usd(x.devuelto)} · ${cuando(x.devueltoAt)}`) });
    if (x.devueltoDeMas) B.push({ type: "note", tone: "warn", icon: "info", t: E2(`Con el monto corregido, al cliente se le devolvieron ${usd(x.devueltoDeMas)} de más. No se descuenta de nada: acláralo con él.`, `With the corrected amount, the customer was given back ${usd(x.devueltoDeMas)} too much. It is not deducted from anything: sort it out with them.`) });
    if (x.recibidoDeMas) B.push({ type: "note", tone: "warn", icon: "info", t: E2(`Con el monto corregido, ${x.repartidor.nombre} entregó ${usd(x.recibidoDeMas)} de más. No se descuenta de otro corte: acláralo con esa persona.`, `With the corrected amount, ${x.repartidor.nombre} handed in ${usd(x.recibidoDeMas)} too much. It is not deducted from another day: sort it out with them.`) });
    return B;
  }
  if (x.yaDecidido !== null) B.push({ type: "note", tone: "warn", icon: "info", t: E2(`Ya se le dio por cobrado ${usd(x.yaDecidido)} de este pedido. «Ya cobró» lo cambia por el monto nuevo; no se suma.`, `${usd(x.yaDecidido)} was already recorded for this order. “Collected” replaces it with the new amount; it is not added.`) });
  B.push({ type: "note", tone: x.caso === "doble" ? "danger" : "info", icon: x.caso === "doble" ? "warning" : "info", t: CASO(E2, x)[x.caso] });
  if (x.loLleva) B.push({ type: "note", tone: "warn", icon: "truck", t: E2(`${x.loLleva} lo lleva ahora. «Ya cobró» se lo quita y lo cierra: avísale antes.`, `${x.loLleva} has it now. “Collected” takes it away and closes it: tell them first.`) });
  if (x.desacuerdo) B.push({ type: "note", tone: "warn", icon: "chat", t: E2(`El repartidor no está de acuerdo${x.notaRepartidor ? `: «${x.notaRepartidor}»` : "."}`, `The driver disagrees${x.notaRepartidor ? `: “${x.notaRepartidor}”` : "."}`) });
  if (x.porque) B.push({ type: "note", tone: "ink", icon: "lock", t: es ? x.porque.es : x.porque.en });
  if (!x.puede.length) return B;
  const f = forma?.id === x.id ? forma : null;
  if (!f) {
    const L: Record<Decision, string> = { cobro: x.caso === "corrige" ? E2("Ya cobró: corregir el monto", "Collected: fix the amount") : E2("Ya cobró", "Collected"), no_cobro: E2("No cobró", "Did not collect"), sin_efecto: E2("Sin efecto", "Set aside") };
    B.push({ type: "acts", items: x.puede.map((d, i) => ({ l: L[d], v: i === 0 ? "primary" : "secondary", off, onClick: () => set({ id: x.id, d, motivo: "", monto: x.otroMonto ?? x.monto }) })) });
    return B;
  }
  if (f.d === "cobro" && x.otroMonto !== null && x.monto !== null) B.push({ type: "chips", k: E2("¿CUÁNTO COBRÓ?", "HOW MUCH DID THEY COLLECT?"), items: [x.monto, x.otroMonto].map((m) => ({ l: usd(m), v: f.monto === m ? "selected" : "filter", onClick: () => set({ ...f, monto: m }) })) });
  if (f.d !== "cobro") B.push({ type: "field", k: E2("¿POR QUÉ? · LO VE EL REPARTIDOR", "WHY? · THE DRIVER SEES IT"), val: f.motivo, area: true, rows: 2, max: 500, onChange: (v: string) => set({ ...f, motivo: v.slice(0, 500) }) });
  B.push({ type: "acts", items: [{ l: f.d === "cobro" ? E2(`Confirmar: ya cobró ${f.monto === null ? "" : usd(f.monto)}`, `Confirm: collected ${f.monto === null ? "" : usd(f.monto)}`) : f.d === "no_cobro" ? E2("Confirmar: no cobró", "Confirm: did not collect") : E2("Confirmar: sin efecto", "Confirm: set aside"),
    v: "primary", icon: "check", off: off || (f.d !== "cobro" && f.motivo.trim().length < 3), onClick: () => decidir(f) }, { l: E2("Volver", "Back"), v: "secondary", off, onClick: () => set(null) }] });
  return B;
}
