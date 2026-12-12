import "server-only";
import { db } from "./db";
import { cxAvisa, type AvisoCx } from "./cancelaciones-umbral";

/* BZ (fundador, 12 dic) · El AVISO del panel: «cancelaste N de M pedidos aceptados en 30 días». Una sola consulta (la función derivada de la base,
   tasa_cancelacion_negocio, 0433; sin N+1 ni tabla nueva) y la decide el SERVIDOR con el umbral compartido (cancelaciones-umbral): tasa en rojo y al menos
   dos cancelados. Devuelve null cuando no toca avisar: el cliente solo pinta lo que llega. Quién lo ve lo decide la página (quien tiene «Hoy y pedidos»). */
export async function avisoCancelaciones(negocio: string): Promise<AvisoCx | null> {
  const r = (await db().query<{ aceptados: number; cancelados: number; tasa: string }>(`select aceptados, cancelados, tasa::text from tasa_cancelacion_negocio($1, 30)`, [negocio])).rows[0];
  const x = { aceptados: r?.aceptados ?? 0, cancelados: r?.cancelados ?? 0, tasa: Number(r?.tasa ?? 0) };
  return cxAvisa(x) ? x : null;
}
