/* KG + JP, pieza 6 (24 dic; HGR-18) · Lo que leen la persona y el negocio sobre el cobro de un plan con visita cada mes: «Se cobra el día de cada visita» y la fecha del próximo cobro.
   La fecha es SIEMPRE el dato (next_charge_on; con un cobro que no pasó, su retry_on; con el mes ya cobrado, `sigue`, el día del que viene: planes.ts › SIGUE_SQL): aquí no se calcula ninguna. Sin próximo cobro, se dice lo que pasa. Sin servidor: lo usan las pantallas.
   Los planes de meses fijos no pasan por aquí: dicen lo de siempre. «Se cobra el día de cada visita» solo con registro por mes (conFilas); los vendidos antes cobran en su día del mes. */
import { fechaEn } from "./zona";
export type CobroPlan = { st: string; fijos: boolean; conFilas: boolean; prox: string | null; fallos: number; reintento: string | null; revisa: boolean; pagada: boolean; sigue?: string | null; espera: boolean; parado: boolean };
type Bi = { es: string; en: string };
export const SE_COBRA: Bi = { es: "Se cobra el día de cada visita", en: "Charged on the day of each visit" };
export function fechaCobro(ymd: string): Bi {
  const F = { weekday: "long", day: "numeric", month: "long" } as const; // un día sin hora: sale tal cual en cualquier zona
  return { es: fechaEn(ymd, true, null, F).split(", ").join(" "), en: fechaEn(ymd, false, null, F) };
}
/* La frase del próximo cobro (o de por qué hoy no hay). `negocio`: la lee el negocio (de su cliente). */
export function proximoCobro(x: CobroPlan, negocio = false): Bi {
  const b = (es: string, en: string): Bi => ({ es, en });
  const dia = x.fallos && x.reintento ? x.reintento : x.prox, f = dia ? fechaCobro(dia) : null;
  const revisa = x.revisa ? b(" Un mes está en revisión.", " One month is in review.") : b("", "");
  const con = (t: Bi): Bi => b(t.es + revisa.es, t.en + revisa.en);
  if (x.st === "cancelled") {
    return con(f && x.conFilas && x.fallos < 3 ? b(`Queda un último cobro, por una visita que se dio o sigue en pie: ${f.es}.`, `One last charge remains, for a visit that happened or still stands: ${f.en}.`) : b("No hay más cobros.", "There are no more charges."));
  }
  if (x.espera) return con(b("En espera: hoy no hay próximo cobro.", "On hold: there is no next charge today."));
  if (x.st === "paused") {
    if (x.parado) return con(b("En pausa: hoy no hay próximo cobro.", "Paused: there is no next charge today."));
    if (x.fallos >= 3) return con(negocio ? b("En pausa por la tarjeta del cliente: no se cobra hasta que la cambie.", "Paused because of the customer's card: nothing is charged until they change it.")
      : b("En pausa por la tarjeta: no se cobra hasta que la cambies.", "Paused because of your card: nothing is charged until you change it."));
    return con(f ? b(`En pausa. Próximo cobro: ${f.es}.`, `Paused. Next charge: ${f.en}.`) : b("En pausa: hoy no hay próximo cobro.", "Paused: there is no next charge today."));
  }
  if (f) return con(x.fallos ? b(`Próximo intento de cobro: ${f.es}.`, `Next charge attempt: ${f.en}.`) : b(`Próximo cobro: ${f.es}.`, `Next charge: ${f.en}.`));
  if (x.revisa) return b("Hoy no hay próximo cobro: un mes está en revisión.", "There is no next charge today: one month is in review.");
  if (x.sigue) { const g = fechaCobro(x.sigue), y = x.pagada ? negocio ? b("Su próxima visita ya está pagada. ", "Their next visit is already paid for. ") : b("Tu próxima visita ya está pagada. ", "Your next visit is already paid for. ") : b("", "");
    return b(`${y.es}Próximo cobro: ${g.es}.`, `${y.en}Next charge: ${g.en}.`); }
  if (x.pagada) return negocio ? b("Su próxima visita ya está pagada: hoy no hay próximo cobro.", "Their next visit is already paid for: there is no next charge today.")
    : b("Tu próxima visita ya está pagada: hoy no hay próximo cobro.", "Your next visit is already paid for: there is no next charge today.");
  return b("Hoy no hay próximo cobro.", "There is no next charge today.");
}
/* La línea completa de un plan de cada mes. */
export function lineaCobro(x: CobroPlan, negocio = false): Bi {
  const p = proximoCobro(x, negocio);
  return x.conFilas && x.st !== "cancelled" ? { es: `${SE_COBRA.es}. ${p.es}`, en: `${SE_COBRA.en}. ${p.en}` } : p;
}
