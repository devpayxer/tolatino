/* C-018 · Nivel de precio ($ · $$ · $$$) de un negocio (businesses.price_level, 0479). Lo elige el negocio en su panel (Quiénes somos); el Super Admin
   lo corrige con motivo. Nulo = «Sin indicar» (la tarjeta no lo muestra y el filtro de precio no lo encuentra).
   La sugerencia del panel sale del promedio de lo que vende (items visibles de su módulo principal: menú en Comida, tienda en Mercados y Tiendas,
   servicios en el resto). Cortes (comparados con Yelp y DoorDash, donde $ es «barato», $$ «medio» y $$$ «caro» por persona o por servicio):
     menú      menos de $12 → $   ·  de $12 a $29.99 → $$   ·  $30 o más → $$$
     tienda    menos de $20 → $   ·  de $20 a $59.99 → $$   ·  $60 o más → $$$
     servicio  menos de $40 → $   ·  de $40 a $99.99 → $$   ·  $100 o más → $$$
   Sin productos con precio, no hay sugerencia. Es solo una ayuda: lo que guarda es lo que el negocio elige. */
import { editorDe } from "./modulos-editor";
export type NivelPrecio = 1 | 2 | 3;
export type ModuloPrecio = "menu" | "shop" | "svc";
export const CORTES_PRECIO: Record<ModuloPrecio, [number, number]> = { menu: [1200, 3000], shop: [2000, 6000], svc: [4000, 10000] };
export const moduloPrecio = (cat: string): ModuloPrecio => editorDe(cat) ?? "svc"; // la única lista (lib/modulos-editor.ts)
export function sugerirPrecio(promedioCents: number | null | undefined, modulo: ModuloPrecio): NivelPrecio | null {
  if (promedioCents == null || !Number.isFinite(promedioCents) || promedioCents <= 0) return null;
  const [a, b] = CORTES_PRECIO[modulo];
  return promedioCents < a ? 1 : promedioCents < b ? 2 : 3;
}
export const nivelValido = (x: unknown): NivelPrecio | null | undefined =>
  x === null ? null : x === 1 || x === 2 || x === 3 ? x : undefined;
export const signoPrecio = (n: NivelPrecio) => "$".repeat(n);
