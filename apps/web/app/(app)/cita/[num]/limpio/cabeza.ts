/* Lo que dice Tu cita arriba, con las palabras del dibujo aprobado: título, una línea y, aparte, lo de dinero o plazos que el dibujo no trae (va debajo de la caja). */
import { cubierta } from "@/lib/cita-cubierta";
import { antesDe } from "@/lib/plazo-txt";
import { hora12 } from "./comun";
import type { DatosCita } from "./tipos";

type E = (a: string, b: string) => string;
const las = (h: string) => `${/^1:/.test(h) ? "la" : "las"} ${h}`; // «la 1:00 PM», «las 4:30 PM»
export function cabeza(p: DatosCita, E2: E): { t: string; d: string; nota: string } {
  const { c } = p, hoy = { t: p.t, d: p.line, nota: "" }, auto = c.rubro === "auto";
  if (p.urg) return hoy; // una urgencia lleva lo suyo
  if (p.pend && p.sal?.seg) return { t: E2("No aceptan tu seguro", "They do not take your insurance"), d: p.sal.sin ? E2("Puedes ir sin seguro o cancelar gratis.", "You can go without insurance or cancel for free.") : E2("Aquí no atienden sin seguro. Cancelar es gratis.", "They do not see patients without insurance. Cancelling is free."),
    nota: p.sal.segHasta ? E2(`La hora sigue guardada hasta ${las(p.sal.segHasta)}. Si no escoges, se libera sola.`, `Your time is held until ${p.sal.segHasta}. If you do not choose, it frees up on its own.`) : E2("La hora sigue guardada. Si no escoges, se libera sola.", "Your time is held. If you do not choose, it frees up on its own.") };
  if (p.pend) return { t: E2("Esperando respuesta", "Waiting for a reply"), d: E2("Te avisamos cuando contesten.", "We let you know when they reply."), nota: p.dice.pend };
  if (p.alt && c.alt) return { t: c.alt.ymd === c.ymd ? E2(`Te proponen ${las(`${hora12(c.alt.m)}${p.enTz}`)}`, `They propose ${`${hora12(c.alt.m)}${p.enTz}`}`) : E2("Te proponen otro día", "They propose another day"), d: E2(`No pueden a ${las(`${hora12(c.m)}${p.enTz}`)}.`, `They cannot do ${`${hora12(c.m)}${p.enTz}`}.`), nota: "" };
  if (p.ok && !p.prof && !c.paso && !p.Q && c.mins > 120) return { t: c.rubro && p.aDom ? E2("Visita confirmada", "Visit confirmed") : E2("Cita confirmada", "Booking confirmed"), d: E2("Te avisamos dos horas antes.", "We let you know two hours before."), nota: p.dice.ok };
  if (p.ok && c.rubro && c.paso) {
    const fin = c.esperaEst && !c.esperaEst.pausa ? E2(` Contesta ${antesDe(c.esperaEst.hasta, true)}.`, ` Answer ${antesDe(c.esperaEst.hasta, false)}.`) : "", eta = c.eta && !c.eta.dia ? E2(`Listo a ${las(c.eta.hora)}. `, `Ready at ${c.eta.hora}. `) : "";
    if (c.parar) return { t: E2("To’Latino lo está revisando", "To’Latino is reviewing it"), d: E2("No se cobra nada mientras tanto.", "Nothing is charged meanwhile."), nota: "" };
    if (c.paso === "est") return { t: E2("Este es el precio completo", "This is the full price"), d: `${E2("Nada se hace ni se cobra sin tu sí.", "Nothing is done or charged without your yes.")}${fin}`, nota: "" };
    if (c.paso === "work") return { t: auto ? E2("Trabajando en tu carro", "Working on your car") : E2("Trabajando en tu casa", "Working at your home"), d: `${eta}${E2("Te avisamos.", "We let you know.")}`, nota: "" };
    if (c.paso === "xtra") return { t: E2("Pararon y te preguntan", "They stopped to ask you"), d: `${E2("Encontraron algo más.", "They found something else.")}${fin}`, nota: "" };
    if (c.paso === "ready" && cubierta(c) === "garantia") return { t: E2("Está cubierto", "It is covered"), d: E2("Lo paga la garantía.", "The warranty pays for it."), nota: p.line };
    if (c.paso === "ready") return { t: auto ? E2("Tu carro está listo", "Your car is ready") : E2("Ya terminaron", "They finished"), d: E2("Mira todo antes de pagar.", "Check everything before paying."), nota: p.line };
    return hoy;
  }
  if (p.done && !c.noshow && !p.prof) return { t: E2("Terminada", "Done"), d: "", nota: p.dice.done };
  if (c.st === "cx" && c.cxPor === "user" && c.cxRazon !== "no_llego" && c.cxRazon !== "alt_no" && !p.sal?.parada) return { t: E2("Cancelada", "Cancelled"), d: p.line.replace(/^(Cancelaste a tiempo|Cancelled in time)\. /, ""), nota: "" };
  return hoy;
}
