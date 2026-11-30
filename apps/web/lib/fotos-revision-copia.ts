import "server-only";
import { createHash } from "node:crypto";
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
   - quien devuelve a visible una foto quitada (devolverQuitada: Negocios 360° › Restaurar, la apelación de una foto que quitó el equipo), ESPERANDO, en
     su transacción, con la fila ya tomada y antes de cambiarla: así la capa 3 no la oculta a medias mientras tanto;
   - sacarCopiaRevision (después de publicar, y el barrido de huérfanas), SIN esperar (pg_try_advisory_xact_lock): si otro lo tiene (la capa 3
     escribiendo, otro borrado, una restauración) no toca nada («ocupada») y lo que sobre lo saca el barrido después.
   El orden de candados: quien ESPERA el de la copia lo espera de quien nunca espera una fila que tenga otro que también lo espera: la capa 3 lo toma
   antes que nada; sacarCopiaRevision no toma filas; las filas de la capa 3 y de quitarDeLoPublico se toman sin esperar (for update skip locked); una
   restauración lo toma después de su negocio o su apelación y de la fila quitada que devuelve, que la capa 3 nunca toca (solo toma visibles, sin
   esperar) y que quitarDeLoPublico y sacarOculta, si la ven tomada, saltan. Ninguno de aVisible, la purga, la fusión, moverAPrivada o el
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
type FilaFoto = { id: string; url: string; status: string; rev_llave: string | null; sha256: string | null; purgada: boolean };
const filasDeLaFoto = async (c: Q, uuid: string): Promise<FilaFoto[]> => (await c.query<FilaFoto>(
  `select id::text, url, status, rev_llave, sha256, purged_at is not null as purgada from media where id = $1::uuid
   union all
   select id::text, url, status, rev_llave, sha256, purged_at is not null as purgada from media where url = $2 and url like '/medios/%' and strpos(url, id::text) = 0`,
  [uuid, `/medios/n/${uuid}.jpg`])).rows;

/* 30 nov (revisión de Fable de 377d59e, 1) · Lo último que se decidió de una foto (photo_reviews, solo inserción): por cualquiera de sus filas (también las
   purgadas: la de su nombre por su llave primaria, y las copias purgadas por su fila de media_deletions, que guarda su url) o por su contenido (sha256 de
   sus filas y, si se pasa, el de la copia de revisión). «retener» no cuenta (es esperar). Por photo_reviews_foto_idx, photo_reviews_contenido_idx y
   media_deletions_url_idx. Un rechazo u ocultamiento como último veredicto = contenido que no vuelve a servirse por ninguna otra fila. */
const ultimoVeredicto = async (c: Q, uuid: string, filas: FilaFoto[], otroSha: string | null = null): Promise<string | null> => (await c.query<{ d: string }>(
  `select decision as d from photo_reviews
    where (media_id = any($1::uuid[]) or media_id in (select d.media_id from media_deletions d where d.url = $3 and d.media_id is not null) or sha256 = any($2::text[]))
      and decision in ('publicar', 'rechazar', 'ocultar') order by id desc limit 1`,
  [filas.map((r) => r.id), [...new Set([...filas.map((r) => r.sha256), otroSha].filter((x): x is string => !!x))], `/medios/n/${uuid}.jpg`])).rows[0]?.d ?? null;
const rechazada = (d: string | null) => d === "rechazar" || d === "ocultar";

/* ── La copia de revisión que sobra sale SOLO bajo su candado y si, mirando la base CON el candado tomado (lo que la capa 3 confirmó, se ve):
   - ninguna fila viva de la foto la nombra (rev_llave): una retenida, rechazada u oculta vive solo ahí → «en_uso»;
   - y la foto está publicada (una fila viva visible con su dirección pública o la de destino privado) con su maestra entera: el mismo tamaño y el mismo
     ETag que la copia (HEAD de las dos). Sin maestra, o distinta, la copia es la única que queda → «sin_maestra». Una foto que nadie ve ahora (quitada
     por su dueño o por el equipo) → «sin_publicar»: la copia se guarda por si se restaura (prepararVuelta la usa), SALVO que lo último que se decidió de
     esa foto sea rechazarla u ocultarla (revisión de Fable de 377d59e, 1): entonces es contenido rechazado que nadie puede devolver (prepararVuelta
     tampoco lo repone) y sale. Así la purga de quien la subió no la deja viva aunque otra fila quitada comparta su dirección (purgar.ts › sacarAnotadas).
   Con `sinFilaViva` (solo el barrido de huérfanas, que ya decidió por una foto purgada o por su fila de media_deletions hecha): si no queda ninguna fila
   viva de la foto, sale sin buscar maestra; si apareció una viva, valen las reglas de arriba. ── */
export type CopiaSale = "sacada" | "ocupada" | "en_uso" | "sin_publicar" | "sin_maestra" | "no_esta";
export async function sacarCopiaRevision(uuid: string, o: { sinFilaViva?: boolean } = {}): Promise<CopiaSale> {
  if (!UUID.test(uuid)) return "sin_publicar";
  const llave = llaveRevision(uuid), publica = `/medios/n/${uuid}.jpg`, privada = urlPrivada(uuid);
  return tx(async (c) => {
    if (!(await c.query<{ ok: boolean }>(`select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok`, [CANDADO(uuid)])).rows[0]?.ok) return "ocupada";
    const filas = await filasDeLaFoto(c, uuid), vivas = filas.filter((r) => !r.purgada);
    if (vivas.some((r) => r.rev_llave === llave)) return "en_uso";
    if (vivas.length || !o.sinFilaViva) {
      const pub = vivas.filter((r) => r.status === "visible" && (r.url === publica || r.url === privada));
      if (!pub.length) {
        if (!rechazada(await ultimoVeredicto(c, uuid, filas))) return "sin_publicar";
      } else {
        const maestra = pub.some((r) => r.url === publica) ? `n/${uuid}.jpg` : llavePrivada(uuid);
        const copia = await infoObjeto(llave);
        if (copia === null) return "no_esta";
        const m = await infoObjeto(maestra);
        if (!m || !m.bytes || m.bytes !== copia.bytes || !m.etag || m.etag !== copia.etag) return "sin_maestra";
      }
    }
    await borrarObjeto(llave);
    return "sacada";
  });
}

/* ── Devolver a visible una foto QUITADA por el equipo (Negocios 360° › Restaurar foto; la apelación de una foto que quitó el equipo): el único camino
   (guardián copiaRevisionBajoCandado: nadie más pone status = 'visible' a una quitada). En la transacción de quien la devuelve:
   1) la fila con SU predicado completo, tomada (for update): quitada por el equipo (removed_reason 'admin'), sin purgar y, desde Negocios 360°, de ese
      negocio. Si no está así → «no_esta» y no se toca nada (revisión de Fable de 377d59e, 2: antes se reponía el archivo público de cualquier quitada por
      su id —la de otro negocio, la que quitó su dueño— y el update después no la cambiaba: el archivo quedaba servido);
   2) prepararVuelta con esa fila; «oculta» o «sin_maestra» → no vuelve (el porqué, en TEXTO_VUELTA);
   3) recién entonces, visible.
   Una fila visible nunca apunta a un archivo que no está, y una foto oculta o rechazada por la revisión nunca vuelve a servirse por otra de sus filas.
   El candado de la copia se toma con la fila ya tomada: quien tiene ese candado nunca espera esta fila (la capa 3 toma solo visibles, sin esperar;
   quitarDeLoPublico y sacarOculta, sin esperar; sacarCopiaRevision no toma filas). ── */
export type Vuelta = "lista" | "repuesta" | "oculta" | "sin_maestra";
export const TEXTO_VUELTA: Record<"oculta" | "sin_maestra", { es: string; en: string }> = {
  oculta: { es: "Esa foto está oculta o rechazada por la revisión automática: no vuelve por aquí (se decide en Medios marcados o en su apelación).", en: "That photo is hidden or rejected by automatic review: it can’t come back from here (it is decided in Flagged media or in its appeal)." },
  sin_maestra: { es: "La foto ya no está en el almacén: pídele al negocio que la vuelva a subir.", en: "The photo is no longer in storage: ask the business to upload it again." },
};
export async function devolverQuitada(c: Q, x: { id: string; negocio: string | null }): Promise<Vuelta | "no_esta"> {
  if (!UUID.test(x.id)) return "no_esta";
  const f = (await c.query<{ id: string; url: string }>(
    `select id::text, url from media where id = $1::uuid and status = 'removed' and removed_reason = 'admin' and purged_at is null
        and ($2::text is null or (owner_kind = 'business' and owner_id = $2::text)) for update`, [x.id, x.negocio])).rows[0];
  if (!f) return "no_esta";
  const v = await prepararVuelta(c, f);
  if (v === "oculta" || v === "sin_maestra") return v;
  await c.query(`update media set status = 'visible', removed_reason = null, removed_note = null, removed_by = null, removed_at = null where id = $1::uuid and status = 'removed' and removed_reason = 'admin'`, [f.id]);
  return v;
}

/* La fila ya tomada (devolverQuitada). Con el candado de la copia (esperando: la capa 3 no la oculta a medias mientras tanto):
   - si alguna fila viva de la foto está oculta o rechazada por la revisión, o si lo último que se decidió de esa foto (por cualquiera de sus filas, también
     las purgadas, o por su contenido) es rechazarla u ocultarla → «oculta» (revisión de Fable de 377d59e, 1: la copia quitada por el equipo de una foto que
     después se rechazó y se purgó con la cuenta de quien la subió repondría el contenido rechazado desde su copia de revisión);
   - si la maestra pública está → «lista»; si no está pero sí su copia de revisión (la misma imagen; su veredicto mirado también por su contenido), la
     maestra vuelve de ella con sus variantes (la fila queda sin lo anotado de ellas: lo anota el barrido de variantes) → «repuesta»;
     si no está ninguna → «sin_maestra» (no se devuelve: que el negocio la vuelva a subir).
   Una fila cuya dirección no es la pública nuestra (n/<uuid>.jpg) no se mira aquí: «lista». */
async function prepararVuelta(c: Q, f: { id: string; url: string }): Promise<Vuelta> {
  const u = DE_URL.exec(f.url);
  if (!u) return "lista";
  const uuid = u[1]!;
  await candadoCopia(c, uuid);
  const filas = await filasDeLaFoto(c, uuid);
  if (filas.some((r) => !r.purgada && oculta(r))) return "oculta";
  if (rechazada(await ultimoVeredicto(c, uuid, filas))) return "oculta";
  const m = await infoObjeto(`n/${uuid}.jpg`);
  if (m && m.bytes > 0) return "lista";
  const k = await infoObjeto(llaveRevision(uuid));
  if (!k || !k.bytes) return "sin_maestra";
  const datos = await leerObjeto(llaveRevision(uuid));
  if (rechazada(await ultimoVeredicto(c, uuid, filas, createHash("sha256").update(datos).digest("hex")))) return "oculta";
  await guardarObjeto(`n/${uuid}.jpg`, datos, "image/jpeg");
  // Sus variantes (WebP) se guardan ya, sin tocar filas (la de esta foto la tiene tomada quien la devuelve: guardarVariantes la actualizaría desde otra
  // conexión y se esperarían para siempre); la fila queda sin lo anotado de ellas y el barrido de variantes lo anota en su vuelta.
  await guardarVariantes(uuid, datos, null, []).catch(() => "fallo");
  await c.query(`update media set var_widths = null, var_bytes = null, var_at = null where id = $1::uuid`, [f.id]);
  return "repuesta";
}
