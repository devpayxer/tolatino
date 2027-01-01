// 1 ene · Un archivo de demostración entero en una sola transacción junta más candados (uno por cada cobro o evento) de los que la base permite de fábrica
// («out of shared memory»). Se guarda por trozos: cada archivo es repetible (llaves fijas, not exists), así que uno a medias se completa al repetirlo.
// Las tablas temporales no llevan «on commit drop»: viven hasta que termina la sesión de psql (una por archivo).
export const CORTE = "commit;\nbegin;";

/* La sentencia grande, en k partes por el resto de `col` (el id de la operación), cada una en su transacción. Termina en «;» y su último filtro es un where. */
export function porTrozos(sql, col, k = 12) {
  return CORTE + "\n" + Array.from({ length: k }, (_, i) => sql.replace(/(\s+on conflict do nothing)?;\s*$/, (_m, c) => `\n   and mod(${col}, ${k}) = ${i}${c ?? ""};`) + "\n" + CORTE).join("\n");
}
