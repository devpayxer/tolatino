/* 9n-5 · Un plazo de Sistema › Configuración dicho en palabras, con su plural en los dos idiomas: «1 hora» / «24 horas»,
   «1 hour» / «24 hours», «1 día» / «30 días». Sin servidor: el número llega de lib/config.ts (valor, valores o cfgSql) y la
   pantalla solo lo dice. Nunca un número fijo en el texto. */
import { dosIdiomas } from "@/lib/dos-idiomas";
export const horasTxt = (n: number, es: boolean) => `${n} ${es ? (n === 1 ? "hora" : "horas") : n === 1 ? "hour" : "hours"}`;
export const diasTxt = (n: number, es: boolean) => `${n} ${es ? (n === 1 ? "día" : "días") : n === 1 ? "day" : "days"}`;
export const minTxt = (n: number, es: boolean) => `${n} ${es ? (n === 1 ? "minuto" : "minutos") : n === 1 ? "minute" : "minutes"}`;
/* Un día de la semana de Configuración (ISO: 1 = lunes … 7 = domingo, como evt_pago_dia) en palabras: diaSemana(2, es) = «martes» /
   «Tuesday»; diaSemanaTxt(2, es) = «el martes» / «Tuesday» («te llega el martes después…» / «the Tuesday after…»). */
const DIA_SEM = (E2: (a: string, b: string) => string) => [E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday"), E2("domingo", "Sunday")];
export const diaSemana = (n: number, es: boolean) => DIA_SEM((a, b) => dosIdiomas(es, a, b))[(((Math.round(n) - 1) % 7) + 7) % 7]!;
export const diaSemanaTxt = (n: number, es: boolean) => (es ? `el ${diaSemana(n, true)}` : diaSemana(n, false));
/* 23 dic (Hogar H-1b, P5) · La hora límite de una respuesta, con el día cuando no es hoy: «antes de las 5:00 PM», «antes de mañana a las 2:42 AM», «antes del 26 dic a las 2:42 AM». Los
   días y la hora llegan de la base, en la hora de la ciudad (lib/citas-salidas.ts › LIMITE_SQL). limiteAviso es para un aviso, que se puede leer al día siguiente: siempre la fecha. */
export type Limite = { h: string; dias: number; ymd: string };
/* Una hora del día, en minutos (0 a 1439; lo que se pasa da la vuelta): «2:00 PM». */
export const horaL = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export const laHora = (h: string) => `${/^1:/.test(h) ? "la" : "las"} ${h}`;
/* El mes en letras, «3 ene» / «Jan 3»: con números, 3/1 y 1/3 se confunden. Las mismas cadenas de los meses que ya usa el resto (evt-comun, fiestas-comun). */
const MES_C = (E2: (a: string, b: string) => string) => [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")];
const diaMes = (ymd: string, es: boolean) => { const d = Number(ymd.slice(8, 10)), m = MES_C((a, b) => dosIdiomas(es, a, b))[Number(ymd.slice(5, 7)) - 1]!; return es ? `${d} ${m}` : `${m} ${d}`; };
export const antesDe = (x: Limite, es: boolean) => es ? (x.dias <= 0 ? `antes de ${laHora(x.h)}` : x.dias === 1 ? `antes de mañana a ${laHora(x.h)}` : `antes del ${diaMes(x.ymd, true)} a ${laHora(x.h)}`)
  : x.dias <= 0 ? `before ${x.h}` : x.dias === 1 ? `before tomorrow at ${x.h}` : `before ${diaMes(x.ymd, false)} at ${x.h}`;
export const hastaEl = (x: Limite, es: boolean) => es ? (x.dias <= 0 ? `hasta ${laHora(x.h)}` : x.dias === 1 ? `hasta mañana a ${laHora(x.h)}` : `hasta el ${diaMes(x.ymd, true)} a ${laHora(x.h)}`)
  : x.dias <= 0 ? `until ${x.h}` : x.dias === 1 ? `until tomorrow at ${x.h}` : `until ${diaMes(x.ymd, false)} at ${x.h}`;
export const limiteAviso = (x: Limite) => (x.dias <= 0 ? { es: x.h, en: x.h } : { es: `${x.h} del ${diaMes(x.ymd, true)}`, en: `${x.h} on ${diaMes(x.ymd, false)}` });
/* 23 dic (Hogar D-3) · Una visita «Lista»: cuándo se cierra sola (lib/citas-salidas › CIERRE_SQL). Con una Ayuda que la frena, se dice que no se cierra; si nadie la va a cerrar sola, nada. */
export type Cierre = { k: "horas"; h: number } | { k: "fecha"; el: Limite } | { k: "ayuda" } | null;
export const cierraSola = (x: Cierre, es: boolean) => !x ? "" : x.k === "horas" ? (es ? ` Si no dices nada en ${x.h} horas, se cierra sola.` : ` If you say nothing in ${x.h} hours, it closes on its own.`)
  : x.k === "fecha" ? (es ? ` Si no dices nada más ${antesDe(x.el, true)}, se cierra sola.` : ` If you say nothing else ${antesDe(x.el, false)}, it closes on its own.`)
  : es ? " Con tu solicitud de ayuda pendiente no se cierra sola: antes te avisamos." : " With your help request pending it does not close on its own: we let you know first.";
/* 23 dic (Hogar H-1b, reglas 6 y 7) · Los momentos de una solicitud de cita, dichos al cliente antes de enviar y en su cita. Solo pinta lo que calculó la base (lib/plazo-negocio.ts):
   abierto; fuera de su horario (nunca «está cerrado»: también vale para un local de 24 horas de noche); poco margen; y sin horario de apertura a la vista. */
export type PlazoVista = { hasta: Limite; abierto: boolean; abre: Limite | null; poco: boolean };
const desdeEl = (x: Limite, es: boolean) => es ? (x.dias <= 0 ? `a partir de ${laHora(x.h)}` : x.dias === 1 ? `a partir de mañana a ${laHora(x.h)}` : `a partir del ${diaMes(x.ymd, true)} a ${laHora(x.h)}`)
  : x.dias <= 0 ? `from ${x.h}` : x.dias === 1 ? `from tomorrow at ${x.h}` : `from ${diaMes(x.ymd, false)} at ${x.h}`;
/* El mismo día de la apertura no se repite: «a partir de mañana a las 8:00 AM, antes de las 10:00 AM». */
const antesTras = (h: Limite, abre: Limite, es: boolean) => antesDe(h.ymd === abre.ymd ? { ...h, dias: 0 } : h, es);
/* cambio: se pide otra hora para una cita ya confirmada. Lo que vence es el cambio: la cita (y su depósito) sigue. */
export function plazoFrase(p: PlazoVista, quien: string, es: boolean, cambio = false): string {
  const fin = cambio ? (es ? "tu cita sigue a la hora de ahora" : "your booking stays at its current time") : es ? "la solicitud vence y no se cobra nada" : "the request expires and nothing is charged";
  if (p.poco && cambio) return es ? `Puede que ${quien} no alcance a confirmar el cambio. Si no contesta, ${fin}.` : `${quien} may not be able to confirm the change. If there is no reply, ${fin}.`;
  if (p.poco) return es ? `Puede que ${quien} no alcance a confirmarte antes de tu cita. Si no contesta, ${fin}.` : `${quien} may not be able to confirm before your appointment. If there is no reply, ${fin}.`;
  if (p.abierto) return es ? `${quien} te contesta ${antesDe(p.hasta, true)}.` : `${quien} replies ${antesDe(p.hasta, false)}.`;
  if (p.abre) return es ? `${quien} te contesta ${desdeEl(p.abre, true)}, ${antesTras(p.hasta, p.abre, true)}.` : `${quien} replies ${desdeEl(p.abre, false)}, ${antesTras(p.hasta, p.abre, false)}.`;
  return es ? `${quien} no abre en los próximos días. Si no contesta ${antesDe(p.hasta, true)}, ${fin}.` : `${quien} does not open in the next few days. If there is no reply ${antesDe(p.hasta, false)}, ${fin}.`;
}
/* Un pedido de Comida: «tiene hasta las 8:24 PM para contestar» y, con el local cerrado, «abre a las 10:00 AM; tiene hasta las 10:10 AM para contestar». */
const aLas = (x: Limite, es: boolean) => es ? (x.dias <= 0 ? `a ${laHora(x.h)}` : x.dias === 1 ? `mañana a ${laHora(x.h)}` : `el ${diaMes(x.ymd, true)} a ${laHora(x.h)}`) : x.dias <= 0 ? `at ${x.h}` : x.dias === 1 ? `tomorrow at ${x.h}` : `on ${diaMes(x.ymd, false)} at ${x.h}`;
export function plazoPedidoFrase(p: { hasta: Limite; abierto: boolean; abre: Limite | null }, quien: string, es: boolean): string {
  const h = p.abre && p.abre.ymd === p.hasta.ymd ? { ...p.hasta, dias: 0 } : p.hasta, fin = es ? `tiene ${hastaEl(h, true)} para contestar` : `has ${hastaEl(h, false)} to answer`;
  return p.abierto || !p.abre ? `${quien} ${fin}.` : es ? `${quien} abre ${aLas(p.abre, true)}; ${fin}.` : `${quien} opens ${aLas(p.abre, false)}; it ${fin}.`;
}
export const sueleContestar = (min: number, es: boolean) => { const t = min >= 60 ? `${Math.round(min / 60)} h` : `${min} min`; return es ? `Suele contestar en ${t}.` : `Usually replies in ${t}.`; };
/* C-11a · Lo mismo para una mesa que se pide fuera de horario. poco: abre a la hora de la mesa, o casi. */
export const plazoMesaFrase = (p: PlazoVista, quien: string, es: boolean) => p.poco ? (es ? `Puede que ${quien} no alcance a confirmarte antes de tu mesa. Si no contesta, la solicitud vence.` : `${quien} may not be able to confirm before your table. If there is no reply, the request expires.`) : plazoFrase(p, quien, es);
