import "server-only";
import { tx } from "./db";
import { candadoCosas } from "./derechos-retencion";

/* S-120 · Ningún borrado automático saca del almacén una foto que un caso abierto retiene: ni la que espera su copia aparte (1123) ni la que guarda un aviso de derechos
   de autor vivo (1227). La base ya no deja vaciar esas filas, pero el archivo salía ANTES que la fila. Todo barrido que borra fotos (a) no las elige: foto_se_queda (1357) en
   su consulta, así no se repiten en cada vuelta; y (b) borra dentro de conFotoLibre, con los candados de quien retiene puestos: o retiene primero y la foto se queda,
   o espera a que termine el borrado. Guardián retenidoNoSeBorra. */
type Q = Parameters<typeof candadoCosas>[0];
export async function fotoSeQueda(c: Q, id: string): Promise<boolean> {
  await c.query(`select retencion_candado($1::uuid)`, [id]);
  await candadoCosas(c, [{ kind: "media", target_id: id }]);
  return (await c.query<{ x: boolean }>(`select foto_se_queda($1::uuid) as x`, [id])).rows[0]?.x !== false;
}
/* false = se queda: no se borró nada. */
export async function conFotoLibre(id: string, borrar: () => Promise<void>): Promise<boolean> {
  return tx(async (c) => {
    if (await fotoSeQueda(c, id)) return false;
    await borrar();
    return true;
  });
}
