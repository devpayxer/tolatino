import { diaTexto, horaPared } from "./encargos-comun";

/* P-3 (plan docs/diseno/plan/productos-p3.md, A1 a A5) · Los puestos del mercado de agricultores: lo que comparten la pantalla y el servidor. Pura (sin base ni
   reloj). La pantalla pinta con esto; el servidor lo vuelve a correr y decide (lib/puestos.ts), y la base cierra lo que importa (0558). */
export type Bi = { es: string; en: string };
/* «El próximo día» se puede apartar si es en estos días; más lejos (otra temporada) solo se dice cuándo vuelve. */
export const APARTAR_DIAS = 30;
export const CANT_MAX = 99;
export const LINEAS_MAX = 20;

export const POR: Record<string, Bi> = {
  unidad: { es: "cada uno", en: "each" }, lb: { es: "por libra", en: "per pound" }, manojo: { es: "el manojo", en: "per bunch" }, docena: { es: "la docena", en: "per dozen" },
  canasta: { es: "la canasta", en: "per basket" }, bolsa: { es: "la bolsa", en: "per bag" }, frasco: { es: "el frasco", en: "per jar" }, caja: { es: "la caja", en: "per box" },
};
export const PAGOS: Record<string, Bi> = {
  efectivo: { es: "Efectivo", en: "Cash" }, tarjeta: { es: "Tarjeta", en: "Card" }, zelle: { es: "Zelle", en: "Zelle" }, venmo: { es: "Venmo", en: "Venmo" }, cashapp: { es: "Cash App", en: "Cash App" }, cheque: { es: "Cheque", en: "Check" },
};
export const MOTIVOS: Record<string, Bi> = {
  no_hay: { es: "no hay", en: "it is not available" }, clima: { es: "por el clima", en: "because of the weather" }, no_viene: { es: "el puesto no viene ese día", en: "the stall is not coming that day" },
  cerrado: { es: "el mercado no abre ese día", en: "the market is not open that day" }, otro: { es: "surgió algo en el puesto", en: "something came up at the stall" },
};
/* Los que se pueden elegir al cancelar uno (los otros los pone el sistema). */
export const MOTIVOS_CANCELAR = ["no_hay", "clima", "otro"] as const;

export type EstadoApartado = "pendiente" | "aceptado" | "recogido" | "no_recogido" | "cancelado" | "vencido";
export const ESTADOS: Record<EstadoApartado, Bi> = {
  pendiente: { es: "Esperando respuesta", en: "Waiting for an answer" }, aceptado: { es: "Te lo guardan", en: "On hold for you" }, recogido: { es: "Recogido", en: "Picked up" },
  no_recogido: { es: "No recogido", en: "Not picked up" }, cancelado: { es: "Cancelado", en: "Canceled" }, vencido: { es: "Venció sin respuesta", en: "Expired without an answer" },
};

/* SNAP y vales: solo informan. `confirmado` es el día en que quien lo dice lo confirmó; pasado un año no se devuelve nada. */
export type Programas = { snap: boolean; wic: boolean; mayores: boolean; confirmado: string };
export const programasTexto = (p: Programas, quien: "mercado" | "puesto"): Bi => {
  const L: Bi[] = [], d = diaLargo(p.confirmado);
  if (p.snap) L.push({ es: "SNAP (EBT)", en: "SNAP (EBT)" });
  if (p.wic) L.push({ es: "vales de WIC para mercados", en: "WIC farmers market checks" });
  if (p.mayores) L.push({ es: "vales para personas mayores", en: "senior farmers market checks" });
  return { es: `${L.map((x) => x.es).join(", ")}. Lo dice el ${quien} · confirmado el ${d.es}. Pregunta antes de pagar.`, en: `${L.map((x) => x.en).join(", ")}. According to the ${quien === "mercado" ? "market" : "stall"} · confirmed ${d.en}. Ask before you pay.` };
};
export const diaLargo = (ymd: string): Bi => {
  const f = (l: string) => new Intl.DateTimeFormat(l, { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${ymd}T12:00:00Z`));
  return { es: f("es-US"), en: f("en-US") };
};

/* Un día de mercado, con su hora de pared; `cruza` = cierra después de medianoche. El próximo lo busca el servidor (lib/puestos.ts › proximoDia). */
export type Dia = { fecha: string; abre: string; cierra: string; cruza: boolean };
export const abiertoAhora = (d: Dia | null, ahora: { fecha: string; hora: string }): boolean =>
  !!d && (d.fecha === ahora.fecha ? ahora.hora >= d.abre && (d.cruza || ahora.hora < d.cierra) : d.cruza && d.fecha < ahora.fecha && ahora.hora < d.cierra);
/* «jue, 24 de dic, 8:00 AM–1:00 PM» */
export const diaConHora = (d: Dia): Bi => { const t = diaTexto(d.fecha), h = `${horaPared(d.abre)}–${horaPared(d.cierra)}`; return { es: `${t.es}, ${h}`, en: `${t.en}, ${h}` }; };

/* «Esta semana»: lo hay hasta un día que alcanza al próximo de ese puesto. Pasado ese día, sin que nadie toque nada, es «Suele traer». */
export const estaSemana = (hasta: string | null, proximo: string | null): boolean => !!hasta && !!proximo && hasta >= proximo;

/* Lo que se escribe de un producto: un objeto de límites por campo, el mismo en la caja y en el servidor (el precio, en dólares). El tope vacío es «sin tope». */
export const PRECIO_PUESTO = { min: 0.01, max: 10000 }, TOPE_PUESTO = { min: 1, max: 999 };
