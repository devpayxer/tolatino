import "server-only";
import type { PoolClient } from "pg";
import { tx } from "./db";
import { llavePrivada, urlPrivada } from "./fotos-privadas";
import { guardarVariantes } from "./fotos-variantes";
import { borrarObjeto, guardarObjeto, infoObjeto, leerObjeto } from "./medios";

/* 30 nov (LAUNCH 9b «Revisión de fotos: publicar y volver a ocultar a la vez puede perder la foto» y «Barrido de huérfanas: lo que queda «sin
   explicar» con su fila viva») · La copia de la revisión de una foto (privado/rev/<uuid>.jpg): su llave, su candado y el único que la saca (fuera de la
   purga de una cuenta, que saca lo de sus filas ya purgadas: lib/datos/purgar.ts).
   La carrera: después de publicar una foto retenida, despuesDePublicar / despuesDePersona (lib/fotos-revision.ts) borraban esa copia DESPUÉS del commit y
   sin candado. Si en ese instante la misma foto se volvía a ocultar por reportes (capa 3: revisarReportes), la capa 3 escribía esa misma llave, el
   borrado tardío se la llevaba y la capa 3 sacaba después la pública: la foto quedaba sin ninguna copia (prueba revcopia9b, casos A y B).
   El candado: uno por foto (pg_advisory_xact_lock de «foto-rev:<uuid>», el uuid del nombre del archivo), de transacción (se suelta solo con el commit o
   el rollback). Lo toman:
   - la capa 3, ESPERANDO (candadoCopia), lo primero de su transacción, antes de escribir la copia, y la escribe en esa misma transacción junto con
     ocultar sus filas: la copia existe y sus filas la nombran (rev_llave) a la vez para quien mire con el candado;
   - quien devuelve a visible una foto quitada (prepararVuelta: Negocios 360° › Restaurar, la apelación de una foto que quitó el equipo), ESPERANDO, en
     su transacción y antes de cambiar la fila: así la capa 3 no la oculta a medias mientras tanto;
   - sacarCopiaRevision (después de publicar, y el barrido de huérfanas), SIN esperar (pg_try_advisory_xact_lock): si otro lo tiene (la capa 3
     escribiendo, otro borrado, una restauración) no toca nada («ocupada») y lo que sobre lo saca el barrido después.
   El orden de candados: quien ESPERA el de la copia lo espera de quien nunca espera una fila que tenga otro que también lo espera: la capa 3 lo toma
   antes que nada; sacarCopiaRevision no toma filas; las filas de la capa 3 y de quitarDeLoPublico se toman sin esperar (for update skip locked); una
   restauración lo toma después de su negocio o su apelación, que la capa 3 nunca toca. Ninguno de aVisible, la purga, la fusión, moverAPrivada o el
   barrido de huérfanas lo toma. Guardián copiaRevisionBajoCandado; al revés alrevesCopiaRevision. */
type Q = Pick<PoolClient, "query">;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DE_URL = /^\/medios\/n\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jpg$/;
export const llaveRevision = (uuid: string) => `privado/rev/${uuid}.jpg`;
const CANDADO = (uuid: string) => `foto-rev:${uuid}`;

/* La capa 3 (y una restauración), antes de escribir la copia o de cambiar la fila: espera a quien la esté sacando (una transacción corta). */
export async function candadoCopia(c: Q, uuid: string): Promise<void> {
  await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [CANDADO(uuid)]);
}

/* ¿Esta fila necesita el archivo público de su foto? La visible, sí; la que espera la moderación de imágenes de la Comunidad (review SIN rev_llave:
   vuelve a visible sin pasar por el almacén), también. La oculta o rechazada por la revisión (rev_llave, en revisión o quitada) NO: su maestra vive en
   la copia de revisión. La quitada sin rev_llave (por su dueño, por el equipo, «autor», «replaced»…) TAMPOCO: no se sirve, y quien la devuelve a visible
   pasa por prepararVuelta. 30 nov (revisión de Fable de 8f52880, importante 1) · Antes una quitada sin rev_llave contaba como «viva»: la copia de la
   galería que el negocio sacó de una novedad (novedades.ts: 'autor', con la misma url) dejaba servida la foto que la capa 3 ocultaba o rechazaba. */
export const sirveLoPublico = (r: { status: string; rev_llave: string | null }) => r.status === "visible" || (r.status === "review" && r.rev_llave == null);
const oculta = (r: { status: string; rev_llave: string | null }) => r.rev_llave != null && (r.status === "review" || r.status === "removed");

/* Las filas de una foto: la de su nombre (llave primaria) y sus copias (media_url_ajena_idx, con su mismo predicado). Sin candado de fila. */
type FilaFoto = { url: string; status: string; rev_llave: string | null; purgada: boolean };
const filasDeLaFoto = async (c: Q, uuid: string): Promise<FilaFoto[]> => (await c.query<FilaFoto>(
  `select url, status, rev_llave, purged_at is not null as purgada from media where id = $1::uuid
   union all
   select url, status, rev_llave, purged_at is not null as purgada from media where url = $2 and url like '/medios/%' and strpos(url, id::text) = 0`,
  [uuid, `/medios/n/${uuid}.jpg`])).rows;

/* ── La copia de revisión que sobra sale SOLO bajo su candado y si, mirando la base CON el candado tomado (lo que la capa 3 confirmó, se ve):
   - ninguna fila viva de la foto la nombra (rev_llave): una retenida, rechazada u oculta vive solo ahí → «en_uso»;
   - y la foto está publicada (una fila viva visible con su dirección pública o la de destino privado) con su maestra entera: el mismo tamaño y el mismo
     ETag que la copia (HEAD de las dos). Sin maestra, o distinta, la copia es la única que queda → «sin_maestra». Una foto que nadie ve ahora (quitada
     por su dueño o por el equipo) → «sin_publicar»: la copia se guarda por si se restaura (prepararVuelta la usa).
   Con `sinFilaViva` (solo el barrido de huérfanas, que ya decidió por una foto purgada o por su fila de media_deletions hecha): si no queda ninguna fila
   viva de la foto, sale sin buscar maestra; si apareció una viva, valen las reglas de arriba. ── */
export type CopiaSale = "sacada" | "ocupada" | "en_uso" | "sin_publicar" | "sin_maestra" | "no_esta";
export async function sacarCopiaRevision(uuid: string, o: { sinFilaViva?: boolean } = {}): Promise<CopiaSale> {
  if (!UUID.test(uuid)) return "sin_publicar";
  const llave = llaveRevision(uuid), publica = `/medios/n/${uuid}.jpg`, privada = urlPrivada(uuid);
  return tx(async (c) => {
    if (!(await c.query<{ ok: boolean }>(`select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok`, [CANDADO(uuid)])).rows[0]?.ok) return "ocupada";
    const vivas = (await filasDeLaFoto(c, uuid)).filter((r) => !r.purgada);
    if (vivas.some((r) => r.rev_llave === llave)) return "en_uso";
    if (vivas.length || !o.sinFilaViva) {
      const pub = vivas.filter((r) => r.status === "visible" && (r.url === publica || r.url === privada));
      if (!pub.length) return "sin_publicar";
      const maestra = pub.some((r) => r.url === publica) ? `n/${uuid}.jpg` : llavePrivada(uuid);
      const copia = await infoObjeto(llave);
      if (copia === null) return "no_esta";
      const m = await infoObjeto(maestra);
      if (!m || !m.bytes || m.bytes !== copia.bytes || !m.etag || m.etag !== copia.etag) return "sin_maestra";
    }
    await borrarObjeto(llave);
    return "sacada";
  });
}

/* ── Antes de devolver a visible una foto QUITADA (Negocios 360° › Restaurar; la apelación de una foto que quitó el equipo), en la transacción de quien
   la devuelve y ANTES de cambiar la fila. Una fila visible nunca apunta a un archivo que no está, y una foto oculta o rechazada por la revisión nunca
   vuelve a servirse por otra de sus filas:
   - con el candado de la copia (esperando: la capa 3 no la oculta a medias mientras tanto), si alguna fila viva de la foto está oculta o rechazada por
     la revisión → «oculta» (se decide en Medios marcados o en su apelación, no aquí);
   - si la maestra pública está → «lista»; si no está pero sí su copia de revisión (una sola imagen: la misma foto, que ya se publicó), la maestra vuelve
     de ella con sus variantes (si no se pueden hacer ahora, la fila queda sin ellas y el barrido de variantes las completa) → «repuesta»; si no está
     ninguna → «sin_maestra» (no se devuelve: que el negocio la vuelva a subir).
   Una fila que no está quitada, o cuya dirección no es la pública nuestra (n/<uuid>.jpg), no se mira aquí: «lista». ── */
export type Vuelta = "lista" | "repuesta" | "oculta" | "sin_maestra";
export const TEXTO_VUELTA: Record<"oculta" | "sin_maestra", { es: string; en: string }> = {
  oculta: { es: "Esa foto está oculta por la revisión automática: decídela en Medios marcados o en su apelación.", en: "That photo is hidden by automatic review: decide it in Flagged media or in its appeal." },
  sin_maestra: { es: "La foto ya no está en el almacén: pídele al negocio que la vuelva a subir.", en: "The photo is no longer in storage: ask the business to upload it again." },
};
export async function prepararVuelta(c: Q, mediaId: string): Promise<Vuelta> {
  if (!UUID.test(mediaId)) return "lista";
  const f = (await c.query<{ url: string; status: string }>(`select url, status from media where id = $1::uuid and purged_at is null`, [mediaId])).rows[0];
  const u = f && f.status === "removed" ? DE_URL.exec(f.url) : null;
  if (!u) return "lista";
  const uuid = u[1]!;
  await candadoCopia(c, uuid);
  if ((await filasDeLaFoto(c, uuid)).some((r) => !r.purgada && oculta(r))) return "oculta";
  const m = await infoObjeto(`n/${uuid}.jpg`);
  if (m && m.bytes > 0) return "lista";
  const k = await infoObjeto(llaveRevision(uuid));
  if (!k || !k.bytes) return "sin_maestra";
  const datos = await leerObjeto(llaveRevision(uuid));
  await guardarObjeto(`n/${uuid}.jpg`, datos, "image/jpeg");
  if ((await guardarVariantes(uuid, datos, null, [mediaId]).catch(() => "fallo")) !== "ok")
    await c.query(`update media set var_widths = null, var_bytes = null, var_at = null where id = $1::uuid`, [mediaId]);
  return "repuesta";
}
