/* 23 dic (Niños y Deporte) · La única regla de cuándo un lugar recibe solicitudes por la app (sin consultas: la usan el servidor, la ficha y la herramienta).
   - Niñera y nana: solo contacto (GQ-4). Guardería y cuidado en casa: solo con la licencia del estado vigente.
   - El cuidado por semana o por mes necesita sus cupos por edad (o un grupo): sin eso no hay qué pedir.
   - Una liga: hasta su fecha límite (ese día incluido), en la hora de su ciudad; la cancha por hora no la mira.
   Quien decide es el servidor (lib/puerta-insc.ts); la pantalla solo lo dice. */
import type { Bi, KindInsc, RubroInsc } from "./inscripciones-comun";
import { esLiga, type KindDep } from "./deporte-comun";
import { esCuidado, type KindNinos } from "./ninos-comun";

export type DatosPuerta = { rubro: RubroInsc | null; kn: KindNinos | null; licencia: boolean; kd: KindDep | null; hasta: string | null; hoy: string; bandas: number };
export type Cierre = { cual: "contacto" | "licencia" | "edades" | "fecha"; msg: Bi; neg: Bi }; // msg: lo lee la familia o la persona; neg: el lugar
/* Lo que se pidió a tiempo se contesta aunque la fecha límite haya pasado; sin licencia vigente no se confirma ni se acepta a nadie. */
export const alConfirmar = (x: Cierre | null) => (x && (x.cual === "licencia" || x.cual === "contacto") ? x : null);
/* conGrupos: ese servicio tiene grupos con fecha abiertos (entonces el cupo es el del grupo). */
export function cierreInsc(d: DatosPuerta, k: KindInsc, conGrupos: boolean): Cierre | null {
  if (d.rubro === "ninos" && d.kn === "ninera") return { cual: "contacto", msg: { es: "Aquí no se pide por la app: llama o escribe.", en: "This is not requested in the app: call or message." }, neg: { es: "Niñeras y nanas no reciben solicitudes por la app: solo contacto.", en: "Babysitters and nannies do not take requests in the app: contact only." } };
  if (d.rubro === "ninos" && d.kn && esCuidado(d.kn) && !d.licencia) return { cual: "licencia", msg: { es: "Este lugar no recibe solicitudes por la app mientras su licencia no esté vigente: llama al lugar.", en: "This place does not take requests in the app until its license is current: call the place." }, neg: { es: "Tu licencia del estado no está vigente: hasta que lo esté no puedes recibir ni confirmar niños por la app.", en: "Your state license is not current: until it is, you cannot take or confirm children in the app." } };
  if (d.rubro === "ninos" && d.kn && esCuidado(d.kn) && (k === "semana" || k === "mes") && !d.bandas && !conGrupos) return { cual: "edades", msg: { es: "Este lugar todavía no dice qué edades recibe ni cuántos cupos tiene: llama al lugar.", en: "This place has not said which ages it takes or how many openings it has: call the place." }, neg: { es: "Primero pon tus cupos por edad en Tu herramienta.", en: "First set your openings by age in Your tool." } };
  if (d.rubro === "dep" && d.kd && esLiga(d.kd) && k === "curso" && d.hasta && d.hasta < d.hoy) return { cual: "fecha", msg: { es: "La inscripción de esta temporada ya cerró: llama al lugar.", en: "Signups for this season are closed: call the place." }, neg: { es: "La inscripción de esta temporada ya cerró. Si quieres recibir a alguien más, cambia la fecha en Tu herramienta.", en: "Signups for this season are closed. To take someone else, change the date in Your tool." } };
  return null;
}
