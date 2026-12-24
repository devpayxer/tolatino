/* DO-4 · Doctores: la fila de hoy, lo que comparten el servidor y las pantallas (lib/salud-fila.ts). */
type Bi = { es: string; en: string };
export const FILA_PERSONAS = 4;
export type EstadoFila = "coming" | "here" | "called" | "done" | "gone";
export type FilaPublica = { on: boolean; n: number; mio: number | null };
export type MiLugar = { id: string; n: number; st: EstadoFila; personas: number; svc: Bi | null; antes: number };
export type FilaConsultorio = { on: boolean; n: number; L: { id: string; n: number; st: "coming" | "here" | "called"; personas: number; svc: Bi | null; quien: string | null; mostrador: boolean }[] };
export type MarcaFila = "llego" | "llamar" | "atendido" | "nollego" | "vuelve";
