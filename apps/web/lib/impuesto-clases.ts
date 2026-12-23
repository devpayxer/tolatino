/* C-b1 (22 dic, 0572) · Las clases de impuesto de un artículo (las de la 0571) y su nombre en pantalla. «exento» no lleva regla: siempre es 0. Sin server-only: la usan
   el Super Admin (Planes › Impuestos) y su acción. La tasa de un artículo no sale de aquí: sale de tasa_articulo, en la base. */
export const CLASES_CON_TASA = ["ropa", "comida_preparada", "comida_casa", "bebida_azucarada", "general"] as const;
export type ClaseConTasa = (typeof CLASES_CON_TASA)[number];
export const esClaseConTasa = (x: unknown): x is ClaseConTasa => (CLASES_CON_TASA as readonly unknown[]).includes(x);
export const NOMBRE_CLASE: Record<ClaseConTasa, { es: string; en: string }> = {
  ropa: { es: "Ropa y calzado", en: "Clothing and shoes" },
  comida_preparada: { es: "Comida preparada", en: "Prepared food" },
  comida_casa: { es: "Comida para la casa", en: "Groceries" },
  bebida_azucarada: { es: "Bebidas azucaradas", en: "Sugary drinks" },
  general: { es: "Productos en general", en: "General goods" },
};
