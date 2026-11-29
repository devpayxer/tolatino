/* Llaves hacia la base sin perder el índice (regla 12). Comparar `id::text = $1` convierte la columna y Postgres recorre la tabla entera
   (a 1M de filas, cientos de ms y un candado más largo); la forma buena es `id = $1::uuid` o `id = $1::bigint`, que usa la llave primaria.
   Esas formas fallan con un error de Postgres si el texto no es una llave, así que el texto se valida ANTES con estas dos funciones: lo que
   no es una llave devuelve null y `id = null` no encuentra nada, igual que antes («no encontrado»). Guardián: sinTextoEnLlave. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ENTERO = /^\d{1,18}$/;
/** El uuid en minúsculas, o null si no lo es (para `col = $N::uuid`). */
export const uuidONulo = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim().toLowerCase();
  return UUID.test(t) ? t : null;
};
/** El entero (1 a 18 dígitos) como texto, o null si no lo es (para `col = $N::bigint`). */
export const enteroONulo = (v: unknown): string | null => {
  const t = typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? String(v) : typeof v === "string" ? v.trim() : "";
  return ENTERO.test(t) ? t : null;
};
