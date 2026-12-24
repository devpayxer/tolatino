/* 24 dic · Qué precio manda en Belleza según cómo trabaja el negocio. Con «Rentan silla», el de cada silla (staff_services.price_cents) y, sin él, el del negocio. Con
   «Empleados» o «A comisión», siempre el del negocio: el de cada silla se guarda por si vuelve, pero no se usa ni se ve. Una sola regla para lo que se cobra (lib/citas.ts),
   lo que se pasa de una persona a otra (lib/citas-negocio.ts), el panel (lib/servicios.ts) y lo que se avisa antes de cambiar. Guardián precioSegunModelo. */
export type Modelo = "emp" | "comm" | "chair";
export const cadaSilla = (m: string | null | undefined) => m === "chair";
export const precioDe = (m: string | null | undefined, silla: number | null, negocio: number) => (cadaSilla(m) ? silla ?? negocio : negocio);

/* Lo que cambia al pasar de un modelo a otro: por servicio y persona, el precio de hoy y el que tendrá. `firma` es lo que el panel enseñó: el servidor no cambia nada si no coincide. */
export type PrecioSilla = { item: string; member: string; cents: number | null; base: number };
export type Cambio = { item: string; member: string; de: number; a: number };
export function cambiosDePrecio(L: PrecioSilla[], de: string | null | undefined, a: string): Cambio[] {
  return L.map((x) => ({ item: x.item, member: x.member, de: precioDe(de, x.cents, x.base), a: precioDe(a, x.cents, x.base) })).filter((x) => x.de !== x.a)
    .sort((x, y) => (x.item === y.item ? (x.member < y.member ? -1 : 1) : Number(x.item) - Number(y.item)));
}
export const firmaCambios = (L: Cambio[]) => L.map((x) => `${x.item}:${x.member}:${x.de}:${x.a}`).join(",");
