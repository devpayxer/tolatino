/* CA-7a, porción C (C-a; ca7a-c.md, reglas 10, 11 y 14) · Las clases de impuesto de un plato o producto (items.tax_class y service_templates.tax_class, 0571), con palabras de
   quien vende. La clase dice QUÉ es; cuánto se cobra lo decide el servidor en cada lugar: aquí no hay ninguna tasa. Sin importaciones: la leen el panel y el servidor.
   Comparado (regla 4): Square y Shopify (la categoría de impuesto se elige por artículo, con un nombre claro, y la tasa sale del lugar). */
type Bi = { es: string; en: string };
export const CLASES_IMPUESTO = ["comida_preparada", "comida_casa", "bebida_azucarada", "ropa", "general", "exento"] as const;
export type ClaseImpuesto = (typeof CLASES_IMPUESTO)[number];
export const CLASE_IMPUESTO_NOMBRE: Record<ClaseImpuesto, Bi> = {
  comida_preparada: { es: "Comida lista para comer", en: "Ready-to-eat food" },
  comida_casa: { es: "Comida para la casa", en: "Groceries" },
  bebida_azucarada: { es: "Refrescos y bebidas con azúcar", en: "Soda and sugary drinks" },
  ropa: { es: "Ropa y calzado", en: "Clothing and shoes" },
  general: { es: "Otros productos", en: "Other products" },
  exento: { es: "No paga impuesto", en: "Not taxed" },
};
export const esClaseImpuesto = (x: unknown): x is ClaseImpuesto => typeof x === "string" && (CLASES_IMPUESTO as readonly string[]).includes(x);
/* Lo que puede llevar la marca EBT / SNAP: comida para la casa y bebidas. La base lo repite (0712 · items_ebt_de_su_clase). */
export const CLASES_EBT: ReadonlySet<string> = new Set(["comida_casa", "bebida_azucarada"]);
