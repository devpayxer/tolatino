/* C-4a (K1, regla 10) · «Aceptar al instante» se decide AQUÍ y en ningún otro sitio: lo usa el servidor al guardar (lib/pedir.ts) y la pantalla de pagar para decir
   si se cobra ya o se retiene. Un pedido grande (más de N de un mismo plato, o un subtotal por encima del monto del negocio) lo decide una persona, como en Toast.
   Sin «server-only»: la pantalla usa la misma. Guardián aceptarSoloEnUnSitio. */
export type TopeAuto = { platos: number; cents: number };
export const AUTO_MAX_FABRICA = 15000;
/* enciende: el negocio acepta al instante y puede ahora (abierto, sin pausa). cantidades: cuántos lleva de cada plato, sumando todas sus líneas. sub: la comida. */
export function decideAceptarSolo(x: { enciende: boolean; encargo: boolean; programado: boolean; cantidades: Iterable<number>; sub: number; tope: TopeAuto }): { auto: boolean; grande: boolean } {
  if (!x.enciende || x.encargo || x.programado) return { auto: false, grande: false };
  const grande = [...x.cantidades].some((q) => q > x.tope.platos) || x.sub > x.tope.cents;
  return { auto: !grande, grande };
}
