/* REP-1 · App Repartidor: los cobros que subieron tarde (qué se decidió), los pasos parados en el teléfono y el pedido que dejó de ser suyo. Todo lo decide el servidor. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { MiCobroTarde } from "@/lib/cobro-tardio";
import { usd } from "@/lib/dinero-comun";
import { numVisible } from "@/lib/reparto-comun";
import type { Cola } from "./sin-conexion/local";

type EF = (es: string, en: string) => string;
export type FormaNo = { id: string; nota: string } | null;

export function bloquesMisCobros({ E2, filas, forma, set, pend, enviar }: { E2: EF; filas: MiCobroTarde[]; forma: FormaNo; set: (f: FormaNo) => void; pend: boolean; enviar: (f: { id: string; nota: string }) => void }): Bloque[] {
  if (!filas.length) return [];
  const que = (x: MiCobroTarde) => (x.estado === "abierto"
    ? (x.desacuerdo ? E2("Dijiste que no estás de acuerdo: lo revisa el equipo de To'Latino.", "You said you disagree: the To'Latino team is reviewing it.") : E2("Lo guardamos: lo aclara el negocio.", "We saved it: the business will sort it out."))
    : x.decision === "cobro" ? E2("Decidido: quedó como cobrado por ti.", "Decided: recorded as collected by you.")
      : x.decision === "no_cobro" && x.sigue ? E2(`Decidido: este monto no cuenta. Sigue lo ya decidido: ${usd(x.sigue)}.`, `Decided: this amount does not count. What was already decided stands: ${usd(x.sigue)}.`)
      : x.decision === "no_cobro" ? E2("Decidido: dicen que no lo cobraste.", "Decided: they say you did not collect it.") : E2("Decidido: quedó sin efecto.", "Decided: set aside."));
  const B: Bloque[] = [{ type: "rows", k: E2("COBROS QUE SUBIERON TARDE", "PAYMENTS SENT LATE"), items: filas.map((x) => ({ key: x.id, icon: x.estado === "abierto" ? "clock" : x.decision === "cobro" ? "check" : "info",
    t: `${numVisible(x.numero)} · ${x.negocio}${x.monto === null ? "" : ` · ${usd(x.monto)}`}`, s: `${que(x)}${x.estado === "decidido" && x.motivo ? ` ${E2("Motivo", "Reason")}: ${x.motivo}` : ""}`,
    tag: x.estado === "abierto" ? E2("POR ACLARAR", "OPEN") : E2("DECIDIDO", "DECIDED"), tone: x.estado === "abierto" ? "action" : "neutral", chev: false,
    acts: x.puedeNoEstarDeAcuerdo && forma?.id !== x.id ? [{ l: E2("No estoy de acuerdo", "I disagree"), v: "secondary", onClick: () => set({ id: x.id, nota: "" }) }] : undefined })) }];
  if (forma && filas.some((x) => x.id === forma.id && x.puedeNoEstarDeAcuerdo)) {
    B.push({ type: "field", k: E2("¿QUÉ PASÓ? · LO VE EL EQUIPO DE TO'LATINO", "WHAT HAPPENED? · THE TO'LATINO TEAM SEES IT"), val: forma.nota, area: true, rows: 2, max: 500, onChange: (v: string) => set({ ...forma, nota: v.slice(0, 500) }) });
    B.push({ type: "acts", items: [{ l: E2("Enviar al equipo", "Send to the team"), v: "primary", icon: "check", off: pend, onClick: () => enviar(forma) }, { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => set(null) }] });
  }
  return B;
}

/* Los cobros que el servidor no pudo guardar (`alto`): no se envían solos; salen del teléfono solo si la persona los quita. */
export function bloquesParados({ E2, es, cola, quitar }: { E2: EF; es: boolean; cola: Cola; quitar: (numero: string, at: number) => void }): Bloque[] {
  return cola.filter((x) => x.alto).flatMap((x): Bloque[] => [
    { type: "note", tone: "danger", icon: "warning", t: E2(`${numVisible(x.numero)}: este cobro${x.efectivo === undefined ? "" : ` de ${usd(x.efectivo)}`} no se envió y no se va a enviar solo. ${x.alto!.es} Apúntalo y habla con el negocio.`,
      `${numVisible(x.numero)}: this payment${x.efectivo === undefined ? "" : ` of ${usd(x.efectivo)}`} was not sent and will not send on its own. ${x.alto!.en} Write it down and talk to the business.`) },
    { type: "acts", items: [{ l: E2(`Quitar ${numVisible(x.numero)} del teléfono`, `Remove ${numVisible(x.numero)} from this phone`), v: "secondary", onClick: () => {
      if (window.confirm(es ? "El negocio no lo recibió. Si lo quitas, se borra de este teléfono. ¿Quitarlo?" : "The business did not get it. If you remove it, it is deleted from this phone. Remove it?")) quitar(x.numero, x.at);
    } }] },
  ]);
}
