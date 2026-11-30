import "server-only";
import type { PoolClient } from "pg";
import { tx } from "./db";
import { llavePrivada, urlPrivada } from "./fotos-privadas";
import { borrarObjeto, tamanoObjeto } from "./medios";

/* 30 nov (LAUNCH 9b «Revisión de fotos: publicar y volver a ocultar a la vez puede perder la foto» y «Barrido de huérfanas: lo que queda «sin
   explicar» con su fila viva») · La copia de la revisión de una foto (privado/rev/<uuid>.jpg): su llave, su candado y el único que la saca (fuera de la
   purga de una cuenta, que saca lo de sus filas ya purgadas: lib/datos/purgar.ts).
   La carrera: después de publicar una foto retenida, despuesDePublicar / despuesDePersona (lib/fotos-revision.ts) borraban esa copia DESPUÉS del commit y
   sin candado. Si en ese instante la misma foto se volvía a ocultar por reportes (capa 3: revisarReportes), la capa 3 escribía esa misma llave, el
   borrado tardío se la llevaba y la capa 3 sacaba después la pública: la foto quedaba sin ninguna copia (prueba revcopia9b, casos A y B).
   El candado: uno por foto (pg_advisory_xact_lock de «foto-rev:<uuid>», el uuid del nombre del archivo), de transacción (se suelta solo con el commit o
   el rollback). Lo toman:
   - la capa 3, ESPERANDO (candadoCopia), antes de escribir la copia, y la escribe en esa misma transacción junto con ocultar sus filas: la copia existe
     y sus filas la nombran (rev_llave) a la vez para quien mire con el candado;
   - sacarCopiaRevision (después de publicar, y el barrido de huérfanas), SIN esperar (pg_try_advisory_xact_lock): si otro lo tiene (la capa 3
     escribiendo, otro borrado) no toca nada («ocupada») y lo que sobre lo saca el barrido después.
   El orden de candados: el de la copia SIEMPRE primero, en una transacción que todavía no tomó nada. Quien espera por él (la capa 3) lo espera de
   quien nunca espera por otra cosa (sacarCopiaRevision no toma filas; las filas de la capa 3 se toman sin esperar: for update skip locked): no hay
   ciclo posible con aVisible, la purga, la fusión, moverAPrivada ni el barrido de huérfanas (ninguno lo toma). Guardián copiaRevisionBajoCandado;
   al revés alrevesCopiaRevision. */
type Q = Pick<PoolClient, "query">;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const llaveRevision = (uuid: string) => `privado/rev/${uuid}.jpg`;
const CANDADO = (uuid: string) => `foto-rev:${uuid}`;

/* La capa 3, antes de escribir la copia: espera a quien la esté sacando (una transacción corta: dos HEAD y un DELETE). */
export async function candadoCopia(c: Q, uuid: string): Promise<void> {
  await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [CANDADO(uuid)]);
}

/* ── La copia de revisión que sobra sale SOLO bajo su candado y si, mirando la base CON el candado tomado (lo que la capa 3 confirmó, se ve):
   - ninguna fila viva de la foto la nombra (rev_llave): una retenida, rechazada u oculta vive solo ahí → «en_uso»;
   - y la foto está publicada (una fila viva visible con su dirección pública o la de destino privado) con su maestra entera: del tamaño de la copia
     (HEAD de las dos). Sin maestra, o de otro tamaño, la copia es la única que queda → «sin_maestra» (no se borra; el barrido lo deja sin explicar).
   Con `sinFilaViva` (el barrido de huérfanas, que ya decidió por una foto purgada o por su fila de media_deletions hecha): si no queda ninguna fila
   viva de la foto, sale sin buscar maestra; si apareció una viva, valen las reglas de arriba.
   Las filas de la foto: la de su nombre (llave primaria) y sus copias (media_url_ajena_idx, con su mismo predicado), sin candado de fila. ── */
export type CopiaSale = "sacada" | "ocupada" | "en_uso" | "sin_publicar" | "sin_maestra" | "no_esta";
type FilaFoto = { url: string; status: string; rev_llave: string | null; purgada: boolean };
export async function sacarCopiaRevision(uuid: string, o: { sinFilaViva?: boolean } = {}): Promise<CopiaSale> {
  if (!UUID.test(uuid)) return "sin_publicar";
  const llave = llaveRevision(uuid), publica = `/medios/n/${uuid}.jpg`, privada = urlPrivada(uuid);
  return tx(async (c) => {
    if (!(await c.query<{ ok: boolean }>(`select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok`, [CANDADO(uuid)])).rows[0]?.ok) return "ocupada";
    const filas = (await c.query<FilaFoto>(
      `select url, status, rev_llave, purged_at is not null as purgada from media where id = $1::uuid
       union all
       select url, status, rev_llave, purged_at is not null as purgada from media where url = $2 and url like '/medios/%' and strpos(url, id::text) = 0`,
      [uuid, publica])).rows;
    const vivas = filas.filter((r) => !r.purgada);
    if (vivas.some((r) => r.rev_llave === llave)) return "en_uso";
    if (vivas.length || !o.sinFilaViva) {
      const pub = vivas.filter((r) => r.status === "visible" && (r.url === publica || r.url === privada));
      if (!pub.length) return "sin_publicar";
      const maestra = pub.some((r) => r.url === publica) ? `n/${uuid}.jpg` : llavePrivada(uuid);
      const copia = await tamanoObjeto(llave);
      if (copia === null) return "no_esta";
      const m = await tamanoObjeto(maestra);
      if (!m || m !== copia) return "sin_maestra";
    }
    await borrarObjeto(llave);
    return "sacada";
  });
}
