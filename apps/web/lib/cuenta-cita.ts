/* La cuenta de una cita de Auto u Hogar, en un solo sitio para el servidor y la pantalla. Decisión IP (23 dic): se paga lo mayor entre la visita (o el
   diagnóstico) y lo aprobado; la visita se descuenta, como máximo, hasta lo aprobado. `minimo` dice con qué regla se aprobó (estimates.visit_min): lo de antes
   se queda como se aprobó. La misma cuenta que cita_descuento en la base (0733); guardián minimoLaVisita. */
export function descuentoVisita(visita: number, lineas: number, aprobo: boolean, minimo: boolean): number {
  return !aprobo ? 0 : minimo ? Math.min(visita, Math.max(0, lineas)) : visita;
}
/* Lo que se paga con estas líneas: `aprobo` = aprobó al menos un arreglo del estimado (los extras solos no descuentan la visita). */
export function totalCita(x: { base: number; credit: number; lineas: number; aprobo: boolean; minimo: boolean }): number {
  return x.base - descuentoVisita(x.credit, x.lineas, x.aprobo, x.minimo) + x.lineas;
}
