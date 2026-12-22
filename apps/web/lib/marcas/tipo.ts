/* Las marcas informativas de un sugerido (service_templates.marks): UN archivo por categoría en esta carpeta, y UNA tabla en la base, catalog_marks (0535). Agregar una
   marca es una línea en el archivo de su categoría (o en comunes.ts si la usan varias) y un insert en la migración de ese carril: dos carriles no tocan la misma línea.
   Una marca dice algo del servicio a quien lo revisa; no obliga a nada. Lo que la app tiene que hacer cumplir no es una marca (reglas.ts). Datos puros: lo leen el
   Super Admin, el generador (scripts/catalogo) y el guardián marcasDelCatalogo, que lo ata a la base. */
export type NombreMarca = { es: string; en: string };
export type MarcasCat = {
  cat: string;
  /* clave → nombre, el mismo de catalog_marks.name (es y en, de 2 a 40). Cada clave la nombra un solo archivo. */
  nombres: Readonly<Record<string, NombreMarca>>;
  /* Una palabra de la lista de ESTA categoría que en otra ya quiere decir otra cosa → su clave. */
  palabras?: Readonly<Record<string, string>>;
};
