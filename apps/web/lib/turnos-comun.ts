/* Iglesias, Ig-6 · Lo que comparten la persona, el panel y el servidor en los turnos de un lugar que da ayuda (sin base ni secretos). */
import { horaFe } from "./fe-comun";
import type { Bi } from "./inscripciones-comun";

export type DiaTurnos = { ymd: string; horas: { min: number; quedan: number }[] };
export type MiTurno = { id: string; negocio: string; nombre: string; direccion: string | null; ymd: string; min: number; apodo: string; cuantos: number; estado: "vivo" | "llego" | "cancelado" | "cerrado" | "vencido" };
export type PuedoVolver = { negocio: string; nombre: string; vuelve: string | null; primero: boolean };
export type TurnoDeHoy = { id: string; min: number; apodo: string; cuantos: number; llego: boolean };
export type CupoCfg = { id: string; dow: number; min: number; fin: number; cada: number; por: number; on: boolean };
export type PanelTurnos = {
  negocio: { id: string; nombre: string }; hoy: string; dueno: boolean; miLista: boolean; cupos: CupoCfg[]; dias: (DiaTurnos & { estado: "cerrado" | "acabo" | null })[]; ahora: { min: number; quedan: number }[];
  equipo: { id: string; nombre: string; lista: boolean; yo: boolean }[];
};
export const CADA_MIN = [15, 20, 30, 60] as const;
export const PERSONAS_MAX = 12;
/** Un apodo: de 2 a 20 letras (con espacios, punto, guion o apóstrofo). Ni números, ni correo, ni enlaces. */
export const apodoOk = (t: string) => /^\p{L}[\p{L}\p{M} .'’-]{1,19}$/u.test(t);
export const limpiaApodo = (t: string) => t.replace(/[^\p{L}\p{M} .'’-]/gu, "").replace(/\s+/g, " ").replace(/^ /, "").slice(0, 20);
export const aLaHora = (min: number): Bi => ({ es: `${Math.floor(min / 60) % 12 === 1 ? "a la" : "a las"} ${horaFe(min)}`, en: `at ${horaFe(min)}` });
export const personasTexto = (n: number, es: boolean) => (es ? `${n} ${n === 1 ? "persona" : "personas"}` : `${n} ${n === 1 ? "person" : "people"}`);
const NO: Bi = { es: "No se pudo. Prueba otra vez.", en: "Could not do it. Try again." };
export const MSG_TURNO: Record<string, Bi> = {
  apagado: { es: "Este lugar no da turnos por aquí.", en: "This place does not give turns here." },
  apodo: { es: "Pon un apodo de 2 a 20 letras, sin números.", en: "Use a nickname of 2 to 20 letters, no numbers." },
  personas: { es: "Elige para cuántas personas, de 1 a 12.", en: "Pick for how many people, 1 to 12." },
  fecha: { es: "Elige un día de hoy a 7 días.", en: "Pick a day within 7 days." },
  cuenta: { es: "Tu cuenta no puede apartar ahora.", en: "Your account cannot book now." },
  telefono: { es: "Primero confirma tu teléfono.", en: "Confirm your phone first." },
  empezo: { es: "Esa hora ya empezó. Elige otra.", en: "That time already started. Pick another." },
  cerrado: { es: "Esa hora ya no está. Elige otra.", en: "That time is gone. Pick another." },
  lleno: { es: "Se llenó esa hora. Elige otra.", en: "That time just filled up. Pick another." },
  otro: { es: "Ya tienes un turno. Cancélalo en «Mis turnos» para apartar otro.", en: "You already have a turn. Cancel it in “My turns” to book another." },
  ventaja: { es: "Hoy eligen primero quienes perdieron su turno. Prueba mañana.", en: "People who lost their turn pick first today. Try tomorrow." },
  no: NO,
};
export const msgTurno = (k: string): Bi => MSG_TURNO[k] ?? NO;
