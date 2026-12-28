"use client";
/* Comida parte 2 · C-9, camión y ambulante: el panel del negocio y el Super Admin · pantallas COMPUESTAS con datos de ejemplo (solo /diseno-fogon; nada llama al servidor). Los bloques del panel,
   como PanelSemana.tsx. Comparado (BU): StreetFoodFinder (el camión publica su semana y la repite) y Square (los pedidos por lugar). Reglas: comida-parte-2.md, T1 a T11. */
import type { PanelFila as Fila } from "@tolatino/ui";
import { usd } from "@/lib/dinero-comun";
import { CAMION, Mapa, PARADAS, TOTAL_CAMION } from "./ClienteCamion";
import { Bq, chips, Dos, grupo, type Lista } from "./PanelFogon";
import type { Ctx, Pantalla } from "./tipos";

const nada = () => undefined;
const mapaDe = (c: Ctx, k: string, pie?: string): Lista[number] => ({ type: "pieza", el: <Mapa c={c} etiqueta={k} pie={pie} /> });
const PEDIDOS = 9, titulo = (c: Ctx) => c.E2("Tus paradas", "Your stops"), parque = (c: Ctx) => c.E2("Estacionamiento del parque", "The park’s parking lot");
const cab = (c: Ctx, eye: string, t: string): Lista => [{ type: "head", onBack: nada, eye, t }];
const siguen = (c: Ctx): Fila[] => PARADAS.slice(2).map((p, i) => ({ key: p.k, t: c.E2(...p.lugar), s: `${c.E2(...p.dow)} ${p.d} · ${p.hora}`, r: i ? undefined : c.E2("4 pedidos", "4 orders"), chev: true, onClick: nada }));
const pedidos = (c: Ctx): Fila[] => ([["Ana P.", "5:30 PM", "#1088"], ["Luis A.", "5:45 PM", "#1091"], ["Rosa M.", "6:00 PM", "#1092"]] as const).map(([n, h, k]) => ({ key: k, t: n, s: `${k} · ${h}`, compact: true, chev: true, onClick: nada }));

function Va({ c, como }: { c: Ctx; como: "antes" | "aqui" | "sin" }) {
  const { E2 } = c, aqui = como === "aqui";
  return <Dos c={c} arriba={[{ type: "head", eye: E2("PEDIDOS", "ORDERS"), t: titulo(c), act: como === "sin" ? undefined : { l: E2("Agregar parada", "Add a stop"), v: "secondary", icon: "plus", onClick: nada } }]}
    izq={[grupo(aqui ? E2("ESTÁS AQUÍ · DESDE LAS 4:52 PM", "YOU’RE HERE · SINCE 4:52 PM") : E2("HOY · 5:00 A 8:00 PM", "TODAY · 5:00 TO 8:00 PM")),
      { type: "rows", items: [{ key: "p", icon: "pin", t: parque(c), s: aqui ? E2("Sales en el mapa hasta las 8:00 PM", "You’re on the map until 8:00 PM") : E2(`${PEDIDOS} pedidos para recoger`, `${PEDIDOS} orders to pick up`), tag: aqui ? E2("AHORA", "NOW") : null, tone: "signal", chev: true, onClick: nada }] },
      como === "sin" ? { type: "note", tone: "info", icon: "info", t: E2("«Estoy aquí» lo toca el dueño o quien maneja los pedidos. Pídele a quien lleva el equipo que te dé «Hoy y pedidos».", "“I’m here” is for the owner or whoever handles orders. Ask whoever manages the team to give you “Today and orders”.") }
        : { type: "acts", items: aqui ? [{ l: E2("Me voy", "I’m leaving"), v: "secondary", onClick: nada }] : [{ l: E2("Estoy aquí", "I’m here"), v: "primary", icon: "pin", onClick: nada }, { l: E2("Cambiar o cancelar", "Change or cancel"), v: "secondary", onClick: nada }] },
      aqui ? { type: "note", tone: "ok", icon: "check", t: E2(`Les avisamos a los ${PEDIDOS} que pidieron. A quienes te siguen ya les salió su aviso de hoy, en la primera parada.`, `We told the ${PEDIDOS} who ordered. Your followers already got today’s alert, at the first stop.`) } : null,
      grupo(E2("LAS QUE SIGUEN", "COMING UP")), { type: "rows", items: siguen(c) }]}
    der={como === "sin" ? [] : [{ type: "group", k: E2(`QUIÉN RECOGE · ${PEDIDOS}`, `WHO’S PICKING UP · ${PEDIDOS}`), first: true, link: E2("Ver todos", "See all"), onLink: nada }, { type: "rows", items: pedidos(c) }]} />;
}
function Nueva({ c, no }: { c: Ctx; no?: "lejos" | "permiso" }) {
  const { E2 } = c;
  return <Dos c={c} ancho="minmax(0,1fr) minmax(0,1fr)" arriba={cab(c, E2("TUS PARADAS", "YOUR STOPS"), E2("Nueva parada", "New stop"))}
    izq={[{ type: "field", k: E2("LUGAR", "PLACE"), val: no === "lejos" ? E2("Feria de Filadelfia", "Philadelphia fair") : parque(c), onChange: nada, help: E2("Así lo ve la gente. Abajo, el punto exacto.", "This is what people see. The exact point is below.") },
      mapaDe(c, E2("EL PUNTO", "THE POINT"), E2("Mueve el mapa hasta que el pin quede donde te estacionas.", "Move the map until the pin is where you park."))]}
    der={[no === "lejos" ? { type: "note", tone: "danger", icon: "warning", t: E2("Ese lugar está fuera de tu ciudad. Solo se publican paradas en Hazleton y sus alrededores.", "That place is outside your city. Stops can only be published in and around Hazleton.") }
      : no === "permiso" ? { type: "note", tone: "danger", icon: "shield", t: E2("Tu permiso de comida móvil venció el 10 de enero. Sube el nuevo para publicar paradas.", "Your mobile food permit expired on January 10. Upload the new one to publish stops."), cta: E2("Subir permiso", "Upload permit"), onCta: nada } : null,
      chips(E2("DÍA", "DAY"), [[E2("Hoy", "Today"), true], [E2("Sáb 16", "Sat 16"), false], [E2("Dom 17", "Sun 17"), false], [E2("Otro", "Other"), false]]),
      { type: "kv", cols: 2, items: [{ k: E2("LLEGAS", "YOU ARRIVE"), v: "5:00 PM" }, { k: E2("TE VAS", "YOU LEAVE"), v: "8:00 PM" }] },
      { type: "step", t: E2("Pedidos cada 15 minutos", "Orders every 15 minutes"), v: "4", s: E2("Una hora llena ya no se puede escoger.", "A full time can’t be picked."), onM: nada, onP: nada },
      { type: "rows", items: [{ key: "r", icon: "calendar", t: E2("Repetir cada semana", "Repeat every week"), s: E2("Se publica sola; la cambias cuando quieras.", "It publishes itself; change it anytime."), tgOn: !no, onTg: nada }] },
      { type: "acts", items: [{ l: E2("Publicar parada", "Publish stop"), v: "primary", icon: "check", off: !!no, onClick: nada }] }]} />;
}
function Pregunta(c: Ctx) {
  const { E2 } = c;
  return <Dos c={c} ancho="minmax(0,1fr) minmax(0,1fr)" arriba={cab(c, E2("5:30 PM · ESTACIONAMIENTO DEL PARQUE", "5:30 PM · THE PARK’S PARKING LOT"), E2("¿Ya llegaste?", "Are you there?"))}
    izq={[{ type: "note", tone: "warn", icon: "clock", t: E2(`Tenías que estar desde las 5:00 PM y hay ${PEDIDOS} pedidos. Si no respondes antes de las 5:40 PM, les avisamos que vas tarde y pueden cancelar gratis.`, `You were due from 5:00 PM and there are ${PEDIDOS} orders. If you don’t reply by 5:40 PM, we tell them you’re late and they can cancel for free.`) },
      { type: "acts", items: [{ l: E2("Estoy aquí", "I’m here"), v: "primary", icon: "pin", onClick: nada }, { l: E2("Voy tarde", "I’m running late"), v: "secondary", onClick: nada }] }]}
    der={[{ type: "rows", items: [{ key: "x", icon: "close", t: E2("No voy a llegar", "I won’t make it"), s: E2("Cancela la parada y devuelve todo.", "Cancels the stop and refunds everything."), chev: true, onClick: nada }] }]} />;
}
function Mover({ c, tarde }: { c: Ctx; tarde?: boolean }) {
  const { E2 } = c;
  return <Dos c={c} ancho="minmax(0,1fr) minmax(0,1fr)" arriba={cab(c, E2("HOY · 5:00 A 8:00 PM", "TODAY · 5:00 TO 8:00 PM"), E2("Cambiar de lugar", "Change the place"))}
    izq={[{ type: "field", k: E2("LUGAR NUEVO", "NEW PLACE"), val: E2("Frente a la biblioteca", "In front of the library"), onChange: nada }, mapaDe(c, E2("EL PUNTO", "THE POINT"))]}
    der={[{ type: "note", tone: "warn", icon: "warning", t: tarde ? E2(`Faltan 5 minutos y hay ${PEDIDOS} pedidos. Cada cliente tiene hasta las 5:25 PM para contestar; guarda su comida hasta entonces. A quien diga que no, o no responda, se le devuelve todo.`, `It’s 5 minutes away and there are ${PEDIDOS} orders. Each customer has until 5:25 PM to answer; hold their food until then. Anyone who says no, or doesn’t reply, is fully refunded.`) : E2(`Hay ${PEDIDOS} pedidos. Les preguntamos si les sirve; a quien diga que no, o no responda antes de las 5:00 PM, se le devuelve todo.`, `There are ${PEDIDOS} orders. We’ll ask if it works for them; anyone who says no, or doesn’t reply by 5:00 PM, is fully refunded.`) },
      { type: "acts", items: [{ l: E2("Cambiar y avisar", "Change and notify"), v: "primary", onClick: nada }, { l: E2("Volver", "Back"), v: "secondary", onClick: nada }] }]} />;
}
/* Son las 5:40 PM: a Ana (5:30) ya le pasó la hora; Luis y Rosa todavía no recogen. */
function MeVoy(c: Ctx) {
  const { E2 } = c;
  return <Dos c={c} arriba={cab(c, E2("5:40 PM · LA PARADA ES HASTA LAS 8:00 PM", "5:40 PM · THE STOP RUNS UNTIL 8:00 PM"), E2("Faltan 3 por recoger", "3 still to pick up"))}
    izq={[grupo(E2("SI TE VAS AHORA", "IF YOU LEAVE NOW")),
      { type: "rows", items: [
        { key: "l", t: "Luis A.", s: E2("#1091 · recoge a las 5:45 PM", "#1091 · picks up at 5:45 PM"), tag: E2("SE DEVUELVE", "REFUNDED"), tone: "danger", chev: false },
        { key: "r", t: "Rosa M.", s: E2("#1092 · recoge a las 6:00 PM", "#1092 · picks up at 6:00 PM"), tag: E2("SE DEVUELVE", "REFUNDED"), tone: "danger", chev: false },
        { key: "a", t: "Ana P.", s: E2("#1088 · era a las 5:00 PM", "#1088 · was at 5:00 PM"), tag: E2("NO RECOGIÓ", "NOT PICKED UP"), tone: "neutral", chev: false }] }]}
    der={[{ type: "note", tone: "warn", icon: "warning", t: E2("Te vas antes de la hora que publicaste: se le devuelve todo a quien no le ha tocado o lleva menos de 30 minutos tarde. A quien ya se le pasó la hora por más le vale la regla de «no lo recogió».", "You’re leaving before the time you published: anyone whose time hasn’t come, or who is less than 30 minutes late, is fully refunded. For anyone later than that, the “not picked up” rule applies.") },
      { type: "acts", items: [{ l: E2("Quedarme", "Stay"), v: "primary", onClick: nada }, { l: E2("Irme y devolver 2", "Leave and refund 2"), v: "danger", onClick: nada }] }]} />;
}
function Cancelar(c: Ctx) {
  const { E2 } = c;
  return <Dos c={c} ancho="minmax(0,1fr) minmax(0,1fr)" arriba={cab(c, E2("HOY · ESTACIONAMIENTO DEL PARQUE", "TODAY · THE PARK’S PARKING LOT"), E2("Cancelar la parada", "Cancel the stop"))}
    izq={[{ type: "field", k: E2("QUÉ PASÓ (LO VE EL CLIENTE)", "WHAT HAPPENED (CUSTOMERS SEE IT)"), area: true, rows: 3, val: E2("Se dañó el generador.", "The generator broke down."), max: 200, onChange: nada }]}
    der={[{ type: "note", tone: "warn", icon: "warning", t: E2(`Se devuelven los ${PEDIDOS} pedidos completos y les avisamos. No se puede deshacer.`, `All ${PEDIDOS} orders are fully refunded and we let them know. This can’t be undone.`) },
      { type: "acts", items: [{ l: E2("Cancelar y devolver", "Cancel and refund"), v: "danger", onClick: nada }, { l: E2("Dejarla", "Keep it"), v: "secondary", onClick: nada }] }]} />;
}
const Vacia = (c: Ctx) => <Bq B={[{ type: "head", eye: c.E2("PEDIDOS", "ORDERS"), t: titulo(c) }, { type: "empty", icon: "pin", t: c.E2("Todavía no tienes paradas", "You don’t have any stops yet"), s: c.E2("Publica dónde vas a estar esta semana. La gente pide antes y tú llegas con pedidos pagados.", "Publish where you’ll be this week. People order ahead and you arrive with paid orders."), cta: c.E2("Agregar parada", "Add a stop"), onCta: nada }]} />;
/* ── Super Admin: Negocio 360 › Lo que vende ── */
function Admin(c: Ctx) {
  const { E2 } = c, ver = { chev: true, onClick: nada };
  return <Bq B={[
    { type: "head", onBack: nada, eye: E2("NEGOCIO 360° · HAZLETON", "BUSINESS 360° · HAZLETON"), t: CAMION },
    { type: "tabs", items: [[E2("Resumen", "Overview"), 0], [E2("Lo que vende", "What they sell"), 1], [E2("Operación", "Operations"), 0], [E2("Dinero", "Money"), 0], [E2("Confianza", "Trust"), 0]].map(([l, on]) => ({ l: String(l), on: !!on, onClick: nada })) },
    grupo(E2("MÓDULOS", "MODULES")),
    { type: "rows", items: [{ key: "m", icon: "pin", t: E2("Paradas del camión", "Truck stops"), s: E2("4 publicadas · permiso móvil al día hasta el 30 de junio", "4 published · mobile permit valid until June 30"), tag: E2("ACTIVO", "ACTIVE"), tone: "signal", chev: false, acts: [{ l: E2("Pausar", "Pause"), v: "secondary", onClick: nada }] }] },
    grupo(E2("PARADAS", "STOPS")),
    { type: "rows", items: [
      { key: "1", t: parque(c), s: E2("Hoy, 5:00 a 8:00 PM · 9 pedidos", "Today, 5:00 to 8:00 PM · 9 orders"), tag: E2("NO HA LLEGADO", "NOT THERE YET"), tone: "pro", ...ver },
      { key: "2", t: E2("Main St y Broad St", "Main St and Broad St"), s: E2("Hoy, 11:00 AM a 2:00 PM · 14 pedidos", "Today, 11:00 AM to 2:00 PM · 14 orders"), tag: E2("TERMINADA", "FINISHED"), tone: "neutral", ...ver },
      { key: "3", t: E2("Feria del barrio", "Neighborhood fair"), s: E2("9 de enero · nunca llegó · 6 devueltos", "January 9 · never came · 6 refunded"), tag: E2("DEVUELTA", "REFUNDED"), tone: "danger", ...ver }] }]} />;
}
function AdminParada(c: Ctx) {
  const { E2 } = c;
  return <Dos c={c} arriba={cab(c, E2("CAMIÓN DOÑA LILA · HOY", "CAMIÓN DOÑA LILA · TODAY"), parque(c))}
    izq={[{ type: "kv", cols: 2, items: [{ k: E2("ESTADO", "STATUS"), v: E2("No ha llegado", "Not there yet") }, { k: E2("HORAS", "HOURS"), v: "5:00 – 8:00 PM" }, { k: E2("PEDIDOS", "ORDERS"), v: `${PEDIDOS}` }, { k: E2("COBRADO", "CHARGED"), v: usd(TOTAL_CAMION * PEDIDOS) }] },
      grupo(E2("QUÉ HA PASADO", "WHAT HAS HAPPENED")),
      { type: "rows", items: [{ key: "a", t: E2("Se avisó a los 9 que va tarde", "All 9 were told it’s late"), r: "5:40 PM", compact: true, chev: false }, { key: "b", t: E2("Se le preguntó al negocio; no respondió", "The business was asked; no reply"), r: "5:30 PM", compact: true, chev: false }, { key: "c", t: E2("Parada publicada", "Stop published"), r: E2("Lun 11", "Mon 11"), compact: true, chev: false }] }]}
    der={[grupo(E2("ACCIONES", "ACTIONS")), { type: "acts", items: [{ l: E2("Cancelar y devolver", "Cancel and refund"), v: "secondary", onClick: nada }] },
      { type: "note", tone: "info", icon: "shield", t: E2("Pide un motivo, avisa a los dos y queda en la auditoría. Aquí no se guarda por dónde anduvo el camión, solo si llegó a su parada.", "It asks for a reason, notifies both and stays in the audit log. We don’t keep where the truck has been, only whether it reached its stop.") }]} />;
}
const p = (id: string, grupoNav: string, es: string, en: string, que: string, v: Pantalla["v"], donde: Pantalla["donde"] = "panel"): Pantalla => ({ id: `camion-${id}`, donde, grupo: grupoNav, neg: CAMION, es, en, que, v });
export const PANEL_CAMION: Pantalla[] = [
  p("va", "ped", "Sus paradas", "Their stops", "La de hoy, con «Estoy aquí».", (c) => <Va c={c} como="antes" />),
  p("estoy", "ped", "Tocó «Estoy aquí»", "Tapped “I’m here”", "Sale en el mapa y se avisa.", (c) => <Va c={c} como="aqui" />),
  p("equipo", "ped", "Alguien del equipo sin permiso", "A team member without access", "Quién puede tocarlo.", (c) => <Va c={c} como="sin" />),
  p("nueva", "ped", "Agregar una parada", "Adding a stop", "Lugar, día, horas y cupo.", (c) => <Nueva c={c} />),
  p("lejos", "ped", "Fuera de la ciudad", "Outside the city", "No se publica.", (c) => <Nueva c={c} no="lejos" />),
  p("permiso", "ped", "Permiso vencido", "Expired permit", "No se publica hasta subirlo.", (c) => <Nueva c={c} no="permiso" />),
  p("pregunta", "ped", "30 minutos y no ha llegado", "30 minutes late", "Primero se le pregunta.", Pregunta),
  p("mover", "ped", "Cambiar de lugar con pedidos", "Moving with orders in", "Se pregunta a cada cliente.", (c) => <Mover c={c} />),
  p("mover-tarde", "ped", "Cambiar de lugar a última hora", "Moving at the last minute", "Cada cliente tiene 30 minutos.", (c) => <Mover c={c} tarde />),
  p("mevoy", "ped", "«Me voy» con pedidos sin recoger", "“I’m leaving” with orders left", "Cuántos faltan y qué pasa con cada uno.", MeVoy),
  p("cancelar", "ped", "Cancelar la parada", "Canceling the stop", "Se devuelve todo.", Cancelar),
  p("vacia", "ped", "Sin paradas todavía", "No stops yet", "Qué hacer para empezar.", Vacia),
  p("admin", "neg", "Super Admin: el negocio", "Super Admin: the business", "Pausarlo y ver sus paradas.", Admin, "admin"),
  p("admin-parada", "neg", "Super Admin: una parada", "Super Admin: one stop", "Qué pasó y devolver.", AdminParada, "admin"),
];
