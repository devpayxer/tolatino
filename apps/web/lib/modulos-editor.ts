/* 22 dic (catálogo abierto, hallazgo G) · Qué platos o productos sabe editar el panel de cada categoría, en UNA sola lista. La leen el panel
   (app/panel/[id]/[[...r]]/page.tsx: Menú o Productos; acciones-menu.ts moduloDe), el Super Admin y su validador (catalogo-kinds.ts modulosDe), el alta y
   «Lo que sigue» (lib/onb/alta-catalogo.ts) y el generador (scripts/catalogo/generar.mjs, que lee este archivo). Una categoría que no está aquí no tiene
   dónde ponerle precio a un producto: ni se sugiere ni se crea (quedaría a $0 para siempre). Cuando a otra categoría le llegue su editor, entra aquí y en su
   panel en el mismo cambio. Guardián moduloConEditor. Sin importaciones: también la lee la pantalla. */
export type ModuloEditor = "menu" | "shop";
export const EDITOR_PRODUCTOS: Readonly<Record<string, ModuloEditor>> = {
  "NEG-FOOD": "menu",
  "NEG-MERC": "shop",
  "NEG-TIENDA": "shop",
};
export const editorDe = (cat: string): ModuloEditor | null => (Object.hasOwn(EDITOR_PRODUCTOS, cat) ? EDITOR_PRODUCTOS[cat]! : null);
