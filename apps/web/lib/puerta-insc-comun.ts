/* 23 dic (Niños y Deporte) · Cuándo un servicio abierto deja de recibir solicitudes por la app (sin consultas: la usan el servidor, la ficha y la herramienta).
   - Niñera y nana, y el cuidado sin licencia vigente: lo decide porQueNoRecibe (ninos-comun, S-36), no esta regla.
   - El cuidado por semana o por mes necesita sus cupos por edad (o un grupo): sin eso no hay qué pedir.
   - Una liga: hasta su fecha límite (ese día incluido), en la hora de su ciudad; la cancha por hora no la mira.
   Quien decide es el servidor (lib/puerta-insc.ts); la pantalla solo lo dice. */
import type { Bi, KindInsc, RubroInsc } from "./inscripciones-comun";
import { esLiga, type KindDep } from "./deporte-comun";
import { esCuidado, type KindNinos } from "./ninos-comun";

export type DatosPuerta = { rubro: RubroInsc | null; kn: KindNinos | null; kd: KindDep | null; hasta: string | null; hoy: string; bandas: number };
export type Cierre = { cual: "edades" | "fecha"; msg: Bi; neg: Bi }; // msg: lo lee la familia o la persona; neg: el lugar
/* conGrupos: ese servicio tiene grupos con fecha abiertos (entonces el cupo es el del grupo). */
export function cierreInsc(d: DatosPuerta, k: KindInsc, conGrupos: boolean): Cierre | null {
  if (d.rubro === "ninos" && d.kn && esCuidado(d.kn) && (k === "semana" || k === "mes") && !d.bandas && !conGrupos) return { cual: "edades", msg: { es: "Este lugar todavía no dice qué edades recibe ni cuántos cupos tiene: llama al lugar.", en: "This place has not said which ages it takes or how many openings it has: call the place." }, neg: { es: "Primero pon tus cupos por edad en Tu herramienta.", en: "First set your openings by age in Your tool." } };
  if (d.rubro === "dep" && d.kd && esLiga(d.kd) && k === "curso" && d.hasta && d.hasta < d.hoy) return { cual: "fecha", msg: { es: "La inscripción de esta temporada ya cerró: llama al lugar.", en: "Signups for this season are closed: call the place." }, neg: { es: "La inscripción de esta temporada ya cerró. Si quieres recibir a alguien más, cambia la fecha en Tu herramienta.", en: "Signups for this season are closed. To take someone else, change the date in Your tool." } };
  return null;
}
