/* 24 dic · Seguridad · S-87 · Por qué se canceló una cita (operations.cancel_reason) y qué significa: UNA lista para el motor, el barrido, los planes y la Ayuda. Sin dependencias.
   - vuelve: se le devuelve todo lo pagado. «si_no_perdio» = depende de lo que se decidió al cancelar (details.perdio): tarde, lo que se perdió se queda.
   - llave: la de su única devolución · cx-<cita>: por la regla del cliente · cbx-<cita>: la canceló el negocio · ayr-<ayuda>: la de la Ayuda «No me atendieron».
     Cada cobro le suma lo suyo (<llave>-p<cobro>: lib/devolucion-sola.ts).
   - repone: si era la visita de un plan, se le da otra (lib/planes.ts).   - garantia: si era la visita sin cargo de una garantía, se puede volver a reservar (la misma cuenta la hace la base:
     garantia_perdida, 0735).   - cuenta: a quién se le anota que no se dio.   - sinAyuda: ya volvió todo y no queda qué ampliar en la Ayuda.   - prevista: todavía no la escribe nadie.
   Una razón nueva entra aquí primero. Guardián razonesDeCita. Prueba: pruebas/e2e/llegada-devuelve.cjs. */
export type Razon = "solicitud" | "a_tiempo" | "tarde" | "no_llego" | "negocio" | "no_atendio" | "lic_vencida" | "nadie_vino" | "silencio" | "no_entro";
export type Llave = "cx-" | "cbx-" | "ayr-";
export type QueRazon = { vuelve: true | "si_no_perdio"; llave: Llave; repone: boolean; garantia: boolean; cuenta: "negocio" | "cliente" | null; sinAyuda?: true; prevista?: true };
export const RAZON: Record<Razon, QueRazon> = {
  solicitud:   { vuelve: true, llave: "cx-", repone: false, garantia: false, cuenta: null },
  a_tiempo:    { vuelve: true, llave: "cx-", repone: false, garantia: false, cuenta: null },
  tarde:       { vuelve: "si_no_perdio", llave: "cx-", repone: false, garantia: false, cuenta: "cliente" },
  no_llego:    { vuelve: true, llave: "cx-", repone: true, garantia: true, cuenta: "negocio" },
  negocio:     { vuelve: true, llave: "cbx-", repone: true, garantia: true, cuenta: null },
  no_atendio:  { vuelve: true, llave: "ayr-", repone: false, garantia: true, cuenta: "negocio", sinAyuda: true },
  "lic_vencida": { vuelve: true, llave: "cx-", repone: true, garantia: true, cuenta: "negocio", sinAyuda: true },
  nadie_vino:  { vuelve: true, llave: "cx-", repone: true, garantia: true, cuenta: "negocio", sinAyuda: true },
  silencio:    { vuelve: true, llave: "cx-", repone: true, garantia: true, cuenta: "negocio", sinAyuda: true, prevista: true },
  no_entro:    { vuelve: true, llave: "cx-", repone: false, garantia: false, cuenta: null }, // S-134 · no se cancela: se cierra como «No pude entrar» en Hogar y el depósito vuelve (cita-no-llego › barrerNoEntro)
};
/* Para el sql, escritas a mano (así se comprueban las consultas que las usan); razonesDeCita exige que digan lo mismo que la lista. */
export const REPONEN_SQL = "('no_llego', 'negocio', 'nadie_vino', 'silencio', 'lic_vencida')"; // repone
export const SIN_AYUDA_SQL = "('no_atendio', 'nadie_vino', 'silencio', 'lic_vencida')";       // sinAyuda
/* ¿Vuelve todo el depósito? `perdio`: lo que se decidió al cancelar. */
export const vuelveTodo = (razon: Razon, perdio: boolean) => RAZON[razon].vuelve === true || (RAZON[razon].vuelve === "si_no_perdio" && !perdio);
/* La llave de lo que se debe de esa cita. `ayuda`: su solicitud «No me atendieron». */
export const llaveCita = (razon: Razon, numero: string, ayuda: string | null = null) => (RAZON[razon].llave === "ayr-" && ayuda ? `ayr-${ayuda}` : `${RAZON[razon].llave}${numero}`);
/* Por qué se devuelve, como lo lee el equipo en el cobro. */
export const CANCELADA = { es: "Cancelación de la cita", en: "Booking cancelled" };
export const MOTIVO: Partial<Record<Razon, { es: string; en: string }>> = {
  a_tiempo: { es: "Cancelación a tiempo", en: "Cancelled in time" }, no_llego: { es: "El negocio no llegó", en: "The business did not come" },
  negocio: { es: "El negocio canceló la cita", en: "The business cancelled the booking" }, no_atendio: { es: "No atendieron la cita", en: "The client was not seen" },
  nadie_vino: { es: "No llegó nadie a la visita", en: "Nobody came to the visit" },
  lic_vencida: { es: "La licencia del negocio venció", en: "The business license expired" },
  no_entro: { es: "No pudieron entrar y el cliente había avisado", en: "They could not get in and the customer had said so" },
};
