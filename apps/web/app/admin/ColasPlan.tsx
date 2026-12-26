"use client";
/* 24 dic (KG + JP, pieza 6a; dinero) · Colas › Meses de planes: el plan, su mes, por qué se revisa, su visita y su pago, y la decisión con el dinero dicho antes: se dio, no se dio o pasa al mes
   que viene. Qué puede hacerse y cuánto mueve lo dice el servidor (lib/plan-cola.ts); al confirmar lo vuelve a mirar. Se compone con las piezas de siempre (PanelBloques, ConfirmarMotivo). */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { Caso } from "@/lib/admin-colas";
import type { Decision, VisitaCola } from "@/lib/plan-cola";
import { usd } from "@/lib/dinero-comun";
import { mesCorto, mesLargo, motivoMes } from "@/lib/plan-cola-comun";
import { decidirPlanMes } from "./acciones-colas";
import type { Confirmar } from "./Colas";

type EF = (es: string, en: string) => string;
type Acc = { l: string; v?: string; icon?: string; off?: boolean; onClick: () => void };
/* El número de una operación (nada que alguien haya escrito) lleva a Transacciones. */
export const irTx = (abrir: (href: string) => void, x: { numero: string }) => abrir(`/admin/transacciones?q=${x.numero}`);
const bi = (E2: EF, x: { es: string; en: string }) => E2(x.es, x.en);

export function tituloPlan(k: Caso, E2: EF): string | null {
  if (k.queue !== "plan") return null;
  const m = "planMes" in k ? k.planMes : null;
  return m ? `${bi(E2, m.servicio)} · ${mesLargo(m.mes, E2("", "x") === "x")}` : E2("Mes de un plan", "Plan month");
}
export function filaPlan(x: { numero: string; mes: string; motivo: string; cents: number }, negocio: string, E2: EF): { title: string; sub: string } {
  return { title: `${x.numero} · ${usd(x.cents)} · ${mesCorto(x.mes, E2("", "x") === "x")}`, sub: `${bi(E2, motivoMes(x.motivo))} · ${negocio}` };
}
function estadoVisita(v: VisitaCola, E2: EF): string {
  if (v.repuesta) return E2("Se repuso con otra", "Made up with another one");
  if (v.tarde) return v.clase === "dada" ? E2("Cancelada tarde: cuenta como hecha", "Cancelled late: counts as done") : E2("La persona la canceló tarde", "The customer cancelled it late");
  if (v.clase === "dada") return v.st === "done" || v.st === "cancelled" ? E2("Se dio", "It happened") : E2("Ya empezó", "Already started");
  if (v.clase === "perdida") return E2("No había nadie", "Nobody was home");
  if (v.clase === "sin_marcar" || v.st === "expired") return E2("Pasó sin marcar", "Passed unmarked");
  if (v.clase === "viva") return E2("En pie", "Still standing");
  return E2("Cancelada", "Cancelled");
}
export function cuerpoPlan(k: Caso, x: { setConf: (c: Confirmar) => void; abrir: (href: string) => void; E2: EF }): { bloques: Bloque[]; acts: Acc[] } | null {
  if (k.queue !== "plan" || !("planMes" in k)) return null;
  const { E2 } = x, en = E2("", "x") === "x", m = k.planMes;
  if (!m) return { bloques: [{ type: "empty", icon: "calendar", t: E2("Ese mes ya no está", "That month is gone"), s: E2("No hay nada que decidir.", "There is nothing to decide.") }], acts: [] };
  const dia = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(en ? "en-US" : "es-US", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const PST: Record<string, string> = { active: E2("Activo", "Active"), paused: E2("En pausa", "Paused"), cancelled: E2("Cancelado", "Cancelled") }, tx = (x2: { numero: string }) => irTx(x.abrir, x2);
  const bloques: Bloque[] = [
    { type: "note", tone: "warn", icon: "warning", t: bi(E2, motivoMes(m.motivo)) },
    { type: "kv", cols: 3, items: [{ k: "PLAN", v: `${m.numero} · ${PST[m.planSt] ?? m.planSt}` }, { k: E2("PERSONA", "CUSTOMER"), v: m.cliente ?? "—" }, { k: E2("MES", "MONTH"), v: mesLargo(m.mes, en) },
      { k: E2("PRECIO AL MES", "MONTHLY PRICE"), v: usd(m.precio) }, { k: E2("PAGADO", "PAID"), v: m.pago ? usd(m.pago.monto) : E2("Sin cobro", "No charge") }, { k: E2("QUEDA DE ESE COBRO", "LEFT ON THAT CHARGE"), v: m.pago ? usd(m.pago.queda) : "—" }] },
    m.visitas.length ? { type: "rows", k: E2("SUS VISITAS DEL MES", "ITS VISITS THIS MONTH"), items: m.visitas.map((v) => ({ key: v.id, icon: "calendar", t: `${dia(v.dia)} · ${v.numero}`, s: estadoVisita(v, E2), compact: true, chev: true, onClick: () => tx(v) })) }
      : { type: "note", tone: "info", icon: "calendar", t: E2("Ese mes no tiene ninguna visita.", "That month has no visits.") },
  ];
  const suya = "suya" in k && !!k.suya;
  if (m.traba) bloques.push({ type: "note", tone: "warn", icon: "clock", t: bi(E2, m.traba) });
  else if (!m.abierto) bloques.push({ type: "note", tone: "info", icon: "check", t: E2("Ese mes ya no espera una decisión.", "That month is no longer waiting for a decision.") });
  if (!k.puedeDinero) bloques.push({ type: "note", tone: "warn", icon: "lock", t: E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.") });
  if (suya) bloques.push({ type: "note", tone: "warn", icon: "lock", t: E2("Ese plan es tuyo (de tu cuenta o de una que se juntó con la tuya): lo decide otra persona del equipo.", "That plan is yours (from your account or one merged with yours): another team member decides it.") });
  const D: { que: Decision; l: string; v: string; icon: string; titulo: string; cta: string; peligro?: boolean; plantillas: string[] }[] = [
    { que: "dio", l: E2("Se dio", "It happened"), v: "action", icon: "check", titulo: E2("¿Cómo sabes que se dio?", "How do you know it happened?"), cta: E2("Confirmar que se dio", "Confirm it happened"), plantillas: [E2("La persona y el negocio lo confirman.", "The customer and the business confirm it."), E2("El negocio mandó fotos del trabajo.", "The business sent photos of the work.")] },
    { que: "no_dio", l: E2("No se dio", "It did not happen"), v: "danger", icon: "close", titulo: E2("¿Por qué no se dio?", "Why did it not happen?"), cta: E2("Confirmar que no se dio", "Confirm it did not happen"), peligro: true, plantillas: [E2("El negocio confirma que no fue.", "The business confirms they did not go."), E2("El negocio no contesta y la persona dice que nadie llegó.", "The business does not answer and the customer says nobody came.")] },
    { que: "mes", l: E2("Pasar al mes que viene", "Move to next month"), v: "secondary", icon: "calendar", titulo: E2("¿Por qué pasa al mes que viene?", "Why does it move to next month?"), cta: E2("Pasar el pago", "Move the payment"), plantillas: [E2("La persona prefiere usarla el mes que viene.", "The customer prefers to use it next month."), E2("El negocio ofrece darla el mes que viene.", "The business offers to do it next month.")] },
  ];
  const acts: Acc[] = !k.puedeDinero || suya ? [] : D.flatMap((d) => { const o = m.opciones[d.que]; return o ? [{ l: d.l, v: d.v, icon: d.icon, onClick: () => x.setConf({ titulo: d.titulo, sub: `${bi(E2, o.dice)} ${E2("La persona y el negocio reciben el resultado, sin tu motivo.", "The customer and the business get the result, without your reason.")}`, peligro: d.peligro, cta: d.cta, plantillas: d.plantillas, nota: "interna", hacer: (t) => decidirPlanMes(k.id, d.que, t, o.visto) }) }] : []; });
  if (acts.length) bloques.push({ type: "rows", k: E2("QUÉ PASA CON EL DINERO", "WHAT HAPPENS WITH THE MONEY"), items: D.flatMap((d) => { const o = m.opciones[d.que]; return o ? [{ key: d.que, icon: "dollar", t: d.l, s: bi(E2, o.dice), compact: true, chev: false }] : []; }) });
  acts.push({ l: E2("Ver el plan", "See the plan"), v: "secondary", icon: "search", onClick: () => tx(m) });
  return { bloques, acts };
}
