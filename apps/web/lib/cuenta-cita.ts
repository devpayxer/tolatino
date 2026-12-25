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
/* 24 dic · Un solo número para el botón, la retención y el cobro. Lo que se paga en persona se queda en persona: la tarjeta cobra solo lo que se aprobó con ella.
   Al cerrar: `falta` = lo que queda por pagar con lo final; `vivo` = lo retenido; `local` = de lo aprobado, lo que quedó para pagar en persona; `bajaLocal` = lo que bajó de esas líneas.
   Lo que baja de lo que está en la tarjeta (o una rebaja) sale de la tarjeta: lo de en persona puede estar pagado ya. */
export function repartoAlCerrar(x: { falta: number; vivo: number; local: number; bajaLocal: number }): { tarjeta: number; local: number } {
  const tarjeta = Math.min(x.vivo, Math.max(0, x.falta - Math.max(0, x.local - x.bajaLocal)));
  return { tarjeta, local: x.falta - tarjeta };
}
/* Lo que sube la cuenta con «Algo más» y, de eso, lo que se retiene ahora. `pagado` = depósito y lo ya pagado en persona; si pasaba de la cuenta, cubre primero.
   `tope` = lo aprobado (con esto) que no está retenido: nunca se retiene más. */
export function retenerPorExtra(x: { antes: number; despues: number; pagado: number; tope: number }): { sube: number; retiene: number } {
  const falta = (n: number) => Math.max(0, n - x.pagado);
  return { sube: Math.max(0, x.despues - x.antes), retiene: Math.max(0, Math.min(x.tope, falta(x.despues) - falta(x.antes))) };
}
