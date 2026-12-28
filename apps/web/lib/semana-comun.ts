import { usd } from "./dinero-comun";

/* C-10 · Comida por semana: lo que comparten la pantalla y el servidor. Pura, sin base. Reglas: docs/diseno/plan/comida-parte-2.md (W1 a W15). */
type Bi = { es: string; en: string };
export const TAMANOS = [3, 5, 7] as const;
export type Tamano = (typeof TAMANOS)[number];
export const PAUSA_MAX = 8;
/* Lo que la persona marca al apuntarse; se guarda tal cual, con su monto y su fecha. El monto es lo MÁS que se le cobra: si sube, se le pregunta otra vez. */
export const textoAcepto = (total: number): Bi => ({
  es: `Acepto que se cobren ${usd(total)} cada semana a mi tarjeta hasta que yo lo termine.`,
  en: `I agree to a ${usd(total)} charge to my card every week until I end it.` });
export type EstadoCaja = "abierta" | "saltada" | "por_cobrar" | "cobrada" | "no_paso";
export type MotivoCaja = "persona" | "pausa" | "fin" | "cocina" | "sin_menu" | "escoger" | "monto" | "precio" | "tarjeta" | "apagada" | "cuenta" | "sin_aviso" | "tarde" | "equipo" | "detenido" | "peticion_no" | "peticion_sin";
/* Lo que la cocina contestó a la alergia que la persona tiene escrita hoy. null: no tiene ninguna. */
export type PeticionSemana = "pendiente" | "aceptada" | "rechazada" | null;
/* Por qué una semana no se cobró, dicho a la persona. */
export const PORQUE: Record<MotivoCaja, Bi> = {
  persona: { es: "La saltaste.", en: "You skipped it." }, pausa: { es: "Está en tu pausa.", en: "It’s during your pause." }, fin: { es: "Terminaste tu plan.", en: "You ended your plan." },
  cocina: { es: "La cocina no cocina esa semana.", en: "The kitchen isn’t cooking that week." }, sin_menu: { es: "La cocina no publicó su menú.", en: "The kitchen didn’t publish its menu." },
  escoger: { es: "Faltó que escogieras tus platos.", en: "Your meals weren’t chosen." }, monto: { es: "El total subió y no lo aceptaste.", en: "The total went up and you didn’t accept it." },
  precio: { es: "No aceptaste el precio nuevo.", en: "You didn’t accept the new price." }, tarjeta: { es: "Tu tarjeta no pasó.", en: "Your card was declined." },
  apagada: { es: "El negocio no podía cobrar.", en: "The business couldn’t take payment." }, cuenta: { es: "Tu cuenta no estaba activa.", en: "Your account wasn’t active." }, sin_aviso: { es: "No pudimos avisarte a tiempo.", en: "We couldn’t let you know in time." },
  tarde: { es: "No se pudo cobrar a tiempo.", en: "It couldn’t be charged in time." }, equipo: { es: "La saltó To’Latino.", en: "To’Latino skipped it." }, detenido: { es: "Tu plan está en pausa por la tarjeta.", en: "Your plan is on hold because of the card." },
  peticion_no: { es: "La cocina no puede prepararlo con tu alergia.", en: "The kitchen can’t make it with your allergy." }, peticion_sin: { es: "La cocina no contestó tu alergia a tiempo.", en: "The kitchen didn’t answer your allergy in time." } };
