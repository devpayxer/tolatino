"use client";
/* Comida parte 2 · C-10, comida por semana: el panel del negocio y el Super Admin · pantallas COMPUESTAS con datos de ejemplo (solo /diseno-fogon; nada llama al servidor). Los bloques del panel,
   como PanelFogon.tsx y PanelPastel.tsx. Comparado (BU): Shef (la cocina publica su menú de la semana con fecha y tope) y Square (los planes con su estado de cobro y quién está en pausa). */
import { fotoFondo, type PanelFila as Fila } from "@tolatino/ui";
import { usd } from "@/lib/dinero-comun";
import { PLANES, PLATOS, SEMANA, TOTAL_SEMANA } from "./ClienteSemana";
import { Bq, chips, Dos, grupo } from "./PanelFogon";
import type { Ctx, Pantalla } from "./tipos";

const nada = () => undefined;
const foto = (src: string) => ({ img: fotoFondo(src, 360), imgW: "56px" });
/* 20 apuntados: una persona saltó y otra está en pausa; cobran 18 (6 de 3 platos, 9 de 5 y 3 de 7 = 84 platos, los de PLATOS). */
const GENTE = [6, 9, 3], COBRAN = 18, VENTA = PLANES.reduce((n, p, i) => n + p.cents * GENTE[i]!, 0), TOCAN = PLATOS.reduce((n, p) => n + p.van, 0);
const titulo = (c: Ctx) => c.E2("Comida por semana", "Weekly meals");
const paso = (t: string, v: string, s?: string) => ({ type: "step" as const, t, v, s, onM: nada, onP: nada });

function Lista(c: Ctx) {
  const { E2 } = c;
  const sem: Fila[] = [
    { key: "24", t: E2("Semana del 24 de enero", "Week of January 24"), s: E2("Menú publicado · 6 ya escogieron", "Menu published · 6 have chosen"), tag: E2("PUBLICADA", "PUBLISHED"), tone: "signal", chev: true, onClick: nada },
    { key: "31", t: E2("Semana del 31 de enero", "Week of January 31"), s: E2("Publica el menú antes del lunes 25", "Publish the menu before Monday the 25th"), tag: E2("SIN MENÚ", "NO MENU"), tone: "pro", chev: true, onClick: nada },
    { key: "7", t: E2("Semana del 7 de febrero", "Week of February 7"), s: E2("No cocinas · no se cobra a nadie", "You’re off · no one is charged"), tag: E2("SALTADA", "SKIPPED"), tone: "neutral", chev: true, onClick: nada }];
  const gente: Fila[] = [
    { key: "r", t: "Rosa M. · 5", s: E2("Falta que escoja: el menú choca con su alergia", "Still to choose: the menu clashes with an allergy"), tag: E2("SIN PLATOS", "NO MEALS"), tone: "pro", compact: true, chev: true, onClick: nada },
    { key: "m", t: "Marta G. · 3", s: E2("Saltó la semana del 17", "Skipped the week of the 17th"), compact: true, chev: true, onClick: nada },
    { key: "i", t: "Iván R. · 5", s: E2("En pausa hasta el 14 de febrero", "On pause until February 14"), compact: true, chev: true, onClick: nada }];
  return <Dos c={c}
    arriba={[{ type: "head", eye: E2("PEDIDOS", "ORDERS"), t: titulo(c), act: { l: E2("Ajustes", "Settings"), v: "secondary", onClick: nada } }]}
    izq={[grupo(E2("SEMANA DEL 17 · SE COBRA EL JUEVES 14, 8 PM", "WEEK OF THE 17TH · CHARGED THURSDAY 14, 8 PM")),
      { type: "kpis", items: [{ k: E2("SE COBRAN", "TO CHARGE"), v: String(COBRAN), s: E2("de 20 apuntados", "of 20 signed up") }, { k: E2("PLATOS", "MEALS"), v: String(TOCAN), s: E2("para el domingo", "for Sunday") }, { k: E2("SIN ESCOGER", "NOT CHOSEN"), v: "1", s: E2("por su alergia", "due to an allergy") }, { k: E2("RECIBES", "YOU GET"), v: usd(VENTA * 0.9), s: E2("después del 10 %", "after 10%") }] },
      { type: "acts", items: [{ l: E2("Ver el menú", "View the menu"), v: "primary", onClick: nada }, { l: E2("Saltar esta semana", "Skip this week"), v: "secondary", onClick: nada }] },
      grupo(E2("LAS QUE SIGUEN", "COMING UP")), { type: "rows", items: sem }]}
    der={[{ type: "group", k: E2("QUIÉN ESTÁ APUNTADO · 20", "SIGNED UP · 20"), first: true, link: E2("Ver todos", "See all"), onLink: nada }, { type: "rows", items: gente }]} />;
}
function Menu(c: Ctx) {
  const { E2 } = c;
  return <Dos c={c} arriba={[{ type: "head", onBack: nada, eye: E2("RECOGEN EL DOMINGO 31 DE ENERO", "PICKUP SUNDAY, JANUARY 31"), t: E2("El menú de la semana", "The week’s menu") }]}
    izq={[grupo(E2("PLATOS · 5", "MEALS · 5")), { type: "rows", items: PLATOS.map((p) => ({ key: p.k, ...foto(p.foto), t: E2(p.es, p.en), s: p.nuez ? E2("Lleva nueces", "Contains tree nuts") : E2(p.des, p.den), tag: E2(`COCINA · ${p.coc}`, `KITCHEN · ${p.coc}`), tone: "neutral", chev: true, onClick: nada })) },
      { type: "acts", items: [{ l: E2("Agregar un plato", "Add a meal"), v: "secondary", icon: "plus", onClick: nada }, { l: E2("Copiar la semana pasada", "Copy last week"), v: "secondary", onClick: nada }] }]}
    der={[grupo(E2("SI ALGUIEN NO ESCOGE", "IF SOMEONE DOESN’T CHOOSE")),
      { type: "note", tone: "info", icon: "info", t: E2("Va el menú de la cocina: los platos marcados, en este orden, hasta completar su plan. A quien tenga una alergia que choque no se le pone: tiene que escoger.", "They get the kitchen’s menu: the tagged meals, in this order, up to their plan. Anyone with a clashing allergy doesn’t get it: they have to choose.") },
      { type: "kv", cols: 2, items: [{ k: E2("SE COBRA", "CHARGED"), v: E2("Jue 28, 8 PM", "Thu 28, 8 PM") }, { k: E2("LES AVISAMOS", "WE REMIND THEM"), v: E2("Mié 27, 8 PM", "Wed 27, 8 PM") }] },
      { type: "acts", items: [{ l: E2("Publicar el menú", "Publish the menu"), v: "primary", icon: "check", onClick: nada }] }]} />;
}
function Cocinar(c: Ctx) {
  const { E2 } = c;
  const quien: [string, string, string, string?][] = [["Ana P.", E2("5 platos", "5 meals"), "12:15 PM"], ["Rosa M.", E2("5 platos", "5 meals"), "12:30 PM", E2("ALERGIA: NUECES", "ALLERGY: TREE NUTS")], ["Luis A.", E2("7 platos", "7 meals"), "1:00 PM"]];
  return <Dos c={c} arriba={[{ type: "head", onBack: nada, eye: E2("SEMANA DEL 17 · YA SE COBRÓ", "WEEK OF THE 17TH · ALREADY CHARGED"), t: E2("Qué cocinar", "What to cook") }]}
    izq={[grupo(E2(`${TOCAN} PLATOS`, `${TOCAN} MEALS`)), { type: "rows", items: PLATOS.map((p) => ({ key: p.k, ...foto(p.foto), t: E2(p.es, p.en), r: String(p.van), chev: false })) }]}
    der={[{ type: "group", k: E2(`QUIÉN RECOGE · ${COBRAN}`, `WHO’S PICKING UP · ${COBRAN}`), first: true, link: E2("Ver todos", "See all"), onLink: nada },
      { type: "rows", items: quien.map(([n, s, h, a]) => ({ key: n, t: n, s: `${s} · ${h}`, m: a, mFg: a ? "var(--tl-danger)" : undefined, compact: true, chev: true, onClick: nada })) },
      { type: "acts", items: [{ l: E2("No puedo cocinar esta semana", "I can’t cook this week"), v: "secondary", onClick: nada }] }]} />;
}
function Saltar(c: Ctx) {
  const { E2 } = c;
  return <Dos c={c} ancho="minmax(0,1fr) minmax(0,1fr)" arriba={[{ type: "head", onBack: nada, eye: E2("COMIDA POR SEMANA", "WEEKLY MEALS"), t: E2("Saltar la semana del 17", "Skip the week of the 17th") }]}
    izq={[{ type: "note", tone: "ok", icon: "check", t: E2(`Todavía no se cobra: nadie paga. Les avisamos a los ${COBRAN}.`, `Not charged yet: no one pays. We’ll let all ${COBRAN} know.`) },
      { type: "field", k: E2("MENSAJE (OPCIONAL)", "MESSAGE (OPTIONAL)"), area: true, rows: 3, val: E2("Esta semana descansamos. Volvemos el 24.", "We’re off this week. Back on the 24th."), max: 300, onChange: nada },
      { type: "acts", items: [{ l: E2("Saltar y avisar", "Skip and notify"), v: "primary", onClick: nada }, { l: E2("Volver", "Back"), v: "secondary", onClick: nada }] }]}
    der={[{ type: "note", tone: "warn", icon: "warning", t: E2(`Si la saltas después del jueves a las 8 PM, ya se cobró: se les devuelve todo a los ${COBRAN}.`, `If you skip after Thursday at 8 PM, it’s already charged: all ${COBRAN} are fully refunded.`) }]} />;
}
function Ajustes(c: Ctx) {
  const { E2 } = c;
  return <Dos c={c} ancho="minmax(0,1fr) minmax(0,1fr)" arriba={[{ type: "head", onBack: nada, eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: titulo(c) }]}
    izq={[...PLANES.map((p) => ({ type: "field" as const, k: E2(`${p.d} PLATOS A LA SEMANA`, `${p.d} MEALS A WEEK`), val: (p.cents / 100).toFixed(2), pre: "$", im: "decimal", onChange: nada, help: E2(`Recibes ${usd(p.cents * 0.9)}.`, `You get ${usd(p.cents * 0.9)}.`) })),
      chips(E2("QUIEN YA ESTÁ APUNTADO Y NO ACEPTA UN PRECIO NUEVO", "WHO’S ALREADY SIGNED UP AND DOESN’T ACCEPT A NEW PRICE"), [[E2("Sigue con el de antes", "Keeps the old one"), false], [E2("Su plan termina", "Their plan ends"), true]])]}
    der={[chips(E2("RECOGEN EL", "PICKUP DAY"), [[E2("Vie", "Fri"), false], [E2("Sáb", "Sat"), false], [E2("Dom", "Sun"), true], [E2("Lun", "Mon"), false]]),
      { type: "kv", cols: 2, items: [{ k: E2("HORA", "TIME"), v: "12:00 – 4:00 PM" }, { k: E2("SE COBRA", "CHARGED"), v: E2("Jue, 8:00 PM", "Thu, 8:00 PM") }] },
      paso(E2("Días entre el cobro y la comida", "Days from charge to pickup"), "3", E2("Después de cobrar nadie cambia ni salta.", "Once charged, no one can change or skip.")),
      paso(E2("Personas por semana", "People per week"), "25", E2("Hoy hay 20. Llena, se apuntan para la siguiente.", "20 today. When full, they sign up for the next one.")),
      { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "primary", icon: "check", onClick: nada }] }]} />;
}
function Vacia(c: Ctx) {
  const { E2 } = c;
  return <Bq B={[{ type: "head", eye: E2("PEDIDOS", "ORDERS"), t: titulo(c), act: { l: E2("Ajustes", "Settings"), v: "secondary", onClick: nada } },
    { type: "empty", icon: "calendar", t: E2("Nadie se ha apuntado todavía", "No one has signed up yet"), s: E2("Publica el menú de la semana y sale en tu página. Cocinas solo lo que ya te pagaron.", "Publish the week’s menu and it shows on your page. You only cook what’s already paid."), cta: E2("Publicar un menú", "Publish a menu"), onCta: nada }]} />;
}
/* ── Super Admin: Negocio 360 › Lo que vende ── */
function Admin(c: Ctx) {
  const { E2 } = c;
  const ver = { chev: true, onClick: nada };
  return <Bq B={[
    { type: "head", onBack: nada, eye: E2("NEGOCIO 360° · HAZLETON", "BUSINESS 360° · HAZLETON"), t: "Cocina Doña Lila" },
    { type: "tabs", items: [[E2("Resumen", "Overview"), 0], [E2("Lo que vende", "What they sell"), 1], [E2("Operación", "Operations"), 0], [E2("Dinero", "Money"), 0], [E2("Confianza", "Trust"), 0]].map(([l, on]) => ({ l: String(l), on: !!on, onClick: nada })) },
    grupo(E2("MÓDULOS", "MODULES")),
    { type: "rows", items: [{ key: "s", icon: "calendar", t: titulo(c), s: E2("20 apuntados · el próximo cobro es el jueves 14, 8 PM", "20 signed up · next charge is Thursday the 14th, 8 PM"), tag: E2("ACTIVO", "ACTIVE"), tone: "signal", chev: false, acts: [{ l: E2("Pausar", "Pause"), v: "secondary", onClick: nada }] }] },
    grupo(E2("SEMANAS", "WEEKS")),
    { type: "rows", items: [
      { key: "17", t: E2("Semana del 17 de enero", "Week of January 17"), s: E2("18 por cobrar · 84 platos", "18 to charge · 84 meals"), tag: E2("POR COBRAR", "TO CHARGE"), tone: "pro", ...ver },
      { key: "10", t: E2("Semana del 10 de enero", "Week of January 10"), s: E2("17 cobradas · 1 tarjeta no pasó y se saltó", "17 charged · 1 card declined and skipped"), tag: E2("COBRADA", "CHARGED"), tone: "signal", chev: false, acts: [{ l: E2("Devolver la semana", "Refund the week"), v: "secondary", onClick: nada }] },
      { key: "3", t: E2("Semana del 3 de enero", "Week of January 3"), s: E2("La cocina no pudo · 16 devueltas", "The kitchen couldn’t · 16 refunded"), tag: E2("DEVUELTA", "REFUNDED"), tone: "neutral", ...ver }] },
    grupo(E2("PLANES CON PROBLEMAS · 1", "PLANS WITH ISSUES · 1")),
    { type: "rows", items: [{ key: "p", t: E2("Plan de 5 platos · #S-204", "5-meal plan · #S-204"), s: E2("Dos semanas sin poder cobrar · en pausa", "Two weeks without payment · on hold"), tag: E2("EN PAUSA", "ON HOLD"), tone: "danger", ...ver }] },
  ]} />;
}
function AdminPlan(c: Ctx) {
  const { E2 } = c;
  return <Dos c={c} arriba={[{ type: "head", onBack: nada, eye: "COCINA DOÑA LILA · #S-198", t: E2("Plan de 5 platos", "5-meal plan") }]}
    izq={[{ type: "kv", cols: 2, items: [{ k: E2("ESTADO", "STATUS"), v: E2("Activo", "Active") }, { k: E2("CADA SEMANA", "EACH WEEK"), v: usd(TOTAL_SEMANA) }, { k: E2("ACEPTÓ EL COBRO", "AGREED TO CHARGES"), v: E2("28 dic, 3:12 PM", "Dec 28, 3:12 PM") }, { k: E2("PRÓXIMO COBRO", "NEXT CHARGE"), v: E2("Jue 14, 8 PM", "Thu 14, 8 PM") }] },
      grupo(E2("SEMANAS", "WEEKS")),
      { type: "rows", items: [{ key: "a", t: E2("17 de enero", "January 17"), s: E2("Se le avisa el mié 13, 8 PM", "Reminder goes out Wed 13, 8 PM"), r: usd(TOTAL_SEMANA), compact: true, chev: false }, { key: "b", t: E2("10 de enero", "January 10"), s: E2("Pagada · pedido #1064", "Paid · order #1064"), r: usd(TOTAL_SEMANA), compact: true, chev: true, onClick: nada }, { key: "c", t: E2("3 de enero", "January 3"), s: E2("Devuelta: la cocina no pudo", "Refunded: the kitchen couldn’t"), r: usd(0), compact: true, chev: true, onClick: nada }] }]}
    der={[grupo(E2("ACCIONES", "ACTIONS")),
      { type: "acts", items: [{ l: E2("Saltar la próxima", "Skip the next one"), v: "secondary", onClick: nada }, { l: E2("Devolver una semana", "Refund a week"), v: "secondary", onClick: nada }] },
      { type: "acts", items: [{ l: E2("Terminar el plan", "End the plan"), v: "secondary", onClick: nada }] },
      { type: "note", tone: "info", icon: "shield", t: E2("Cada acción pide un motivo, avisa a los dos y queda en la auditoría.", "Each action asks for a reason, notifies both and stays in the audit log.") }]} />;
}
export const PANEL_SEMANA: Pantalla[] = [
  { id: "semana-va", donde: "panel", grupo: "ped", es: "Cómo va la semana", en: "How the week is going", que: "Cuántos se cobran, cuándo y cuánto recibe.", v: Lista },
  { id: "semana-menu", donde: "panel", grupo: "ped", es: "Publicar el menú", en: "Publishing the menu", que: "Los platos y el menú de la cocina.", v: Menu },
  { id: "semana-cocinar", donde: "panel", grupo: "ped", es: "Qué cocinar", en: "What to cook", que: "Ya cobrado: cuántos de cada plato y quién recoge.", v: Cocinar },
  { id: "semana-saltar", donde: "panel", grupo: "ped", es: "Saltar una semana", en: "Skipping a week", que: "Nadie paga, o se devuelve todo.", v: Saltar },
  { id: "semana-ajustes", donde: "panel", grupo: "ven", es: "Sus ajustes", en: "Its settings", que: "Precios, día, cobro y cupo.", v: Ajustes },
  { id: "semana-vacia", donde: "panel", grupo: "ped", es: "Sin nadie todavía", en: "No one yet", que: "Qué hacer para empezar.", v: Vacia },
  { id: "semana-admin", donde: "admin", grupo: "neg", es: "Super Admin: el negocio", en: "Super Admin: the business", que: "Pausarlo y devolver una semana.", v: Admin },
  { id: "semana-admin-plan", donde: "admin", grupo: "neg", es: "Super Admin: un plan", en: "Super Admin: one plan", que: "Sus semanas y lo que se puede hacer.", v: AdminPlan },
];
