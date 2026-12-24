/* «Lo que hay en tu negocio»: en la base se guarda una clave estable, no la etiqueta. La clave sale del texto en
   español sin acentos; la misma función genera el catálogo (scripts/catalogo/generar-amenidades-sql.mjs). */
// La clave no cambia con el texto: «Pickup en tienda» pasó a «Recoger en tienda» y los negocios ya guardaron la de antes.
const CLAVE_DE_ANTES: Record<string, string> = { "recoger-en-tienda": "pickup-en-tienda" };
export const claveAmenidad = (es: string) => {
  const k = es.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return CLAVE_DE_ANTES[k] ?? k;
};
