import "server-only";
import type { Q } from "./citas";
import { topePersona } from "./tope-persona";

/* 23 dic (Hogar H-1b, regla 13 de docs/diseno/plan/plazo-del-negocio.md) · El tope por persona de una cita, uno solo para los cuatro envíos (Belleza, Doctores, Profesionales, Auto y Hogar).
   Va dentro de la transacción que guarda la cita, después del candado del negocio y antes de retener la tarjeta. `conDeposito`: esta cita lleva depósito. Cambiar una cita propia y la visita
   de garantía no pasan por aquí. */
export const topeSolicitudes = (c: Q, userId: string, negocio: { id: string; name: string }, conDeposito = false): Promise<{ es: string; en: string } | null> =>
  topePersona(c, userId, negocio, "appointment", { conDeposito });
