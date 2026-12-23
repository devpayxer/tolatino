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
/* 23 dic (Hogar H-1b, P5) · La hora límite de una respuesta, con el día cuando no es hoy: «antes de las 5:00 PM», «antes de mañana a las 2:42 AM», «antes del 26/12 a las 2:42 AM». Los
   días y la hora llegan de la base, en la hora de la ciudad (lib/citas-salidas.ts › LIMITE_SQL). limiteAviso es para un aviso, que se puede leer al día siguiente: siempre la fecha. */
export type Limite = { h: string; dias: number; ymd: string };
const laHora = (h: string) => `${/^1:/.test(h) ? "la" : "las"} ${h}`;
const diaMes = (ymd: string, es: boolean) => { const d = Number(ymd.slice(8, 10)), m = Number(ymd.slice(5, 7)); return es ? `${d}/${m}` : `${m}/${d}`; };
export const antesDe = (x: Limite, es: boolean) => es ? (x.dias <= 0 ? `antes de ${laHora(x.h)}` : x.dias === 1 ? `antes de mañana a ${laHora(x.h)}` : `antes del ${diaMes(x.ymd, true)} a ${laHora(x.h)}`)
  : x.dias <= 0 ? `before ${x.h}` : x.dias === 1 ? `before tomorrow at ${x.h}` : `before ${diaMes(x.ymd, false)} at ${x.h}`;
export const hastaEl = (x: Limite, es: boolean) => es ? (x.dias <= 0 ? `hasta ${laHora(x.h)}` : x.dias === 1 ? `hasta mañana a ${laHora(x.h)}` : `hasta el ${diaMes(x.ymd, true)} a ${laHora(x.h)}`)
  : x.dias <= 0 ? `until ${x.h}` : x.dias === 1 ? `until tomorrow at ${x.h}` : `until ${diaMes(x.ymd, false)} at ${x.h}`;
export const limiteAviso = (x: Limite) => (x.dias <= 0 ? { es: x.h, en: x.h } : { es: `${x.h} del ${diaMes(x.ymd, true)}`, en: `${x.h} on ${diaMes(x.ymd, false)}` });
