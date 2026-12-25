import "server-only";
import { retenidoPor } from "./derechos-retencion";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { tx } from "./db";
import { llavePrivada, urlPrivada } from "./fotos-privadas";
import { guardarVariantes } from "./fotos-variantes";
import { borrarObjeto, guardarObjeto, infoObjeto, leerObjeto } from "./medios";
import { candadoRetencion, fotoRetenida } from "./retencion-legal";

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

/* 30 nov · Lo decidido de una foto y de su contenido (photo_reviews, solo inserción; «retener» no cuenta: es esperar). Devuelve por qué NO puede volver a
   servirse, o null si puede:
   - «propia» (revisión de Fable de 377d59e, 1): lo último A SECAS que se decidió de la foto misma, por cualquiera de sus filas (también las purgadas: la de
     su nombre por su llave primaria y las copias purgadas por su fila de media_deletions, que guarda su url), es rechazarla u ocultarla;
   - por su contenido (sha256 de sus filas y, si se pasa, el de la copia de revisión), con la precedencia de memoriaDe (lib/fotos-decision.ts): una
     PERSONA manda sobre los modelos. «persona»: lo último que decidió una persona de ese contenido es rechazarlo u ocultarlo; «modelo»: ninguna persona lo
     miró y un modelo (capa 1 o 2) lo rechazó (un rechazo vale para cualquiera). Tercera revisión de Fable (de efc63cf, 1): antes valía el último veredicto
     de CUALQUIER foto con ese contenido sin mirar la capa; si una persona aprobó la foto A y otra cuenta subía el mismo contenido (C) que la capa 1
     rechazaba, A ya no se podía restaurar y su copia de revisión salía;
   - «c3»: la fila que reportaron (la del «ocultar» de la capa 3 con ese contenido) sigue oculta AHORA por la capa 3 (en revisión, con su marca y su
     copia): no vuelve mientras se revisa, aunque una persona lo haya aprobado. Cuarta revisión de Fable (de 86d197b, 2): se mira el estado de esa fila y
     no la falta de un veredicto después sobre ella; la apelación levantada de una COPIA (aVisible publica la reportada y sus copias, pero anota
     «publicar» con el id de la copia) la dejaba bloqueando para siempre. No es definitivo.
   Cómo lee (cuarta revisión de Fable, de 86d197b, 1; medido con EXPLAIN en LAUNCH): lo propio con «= any (ids || array(select …))» por
   photo_reviews_foto_idx (un «in (select …)» dentro de un «or» es un subplan y no entra en el índice: el plan recorría photo_reviews entera hacia atrás
   por la llave); lo del contenido UNA vez (v, materializada) por su sha256, sin «order by id desc limit 1» sobre photo_reviews (con un
   contenido que mucha gente sube, el plan elegía la llave hacia atrás o la tabla entera y, sin veredicto de persona, la recorría completa); la fila
   reportada por su llave primaria. 30 nov (0261, LAUNCH 9b «Fotos: la lectura por contenido de `bloqueo` sin tope») · Y de ese contenido SOLO lo que se
   usa: de una persona, todo; de las capas 1, 2 y 3, sus rechazos y sus «ocultar» (el último «and (…)» de v, el predicado de photo_reviews_bloqueo_idx,
   por donde lee). Los «publicar» de los modelos (uno por subida de un contenido aprobado: con 1 M, 1,0–1,6 s → 0,09 ms) y lo de la memoria (uno por
   cada vez que se vuelve a subir uno rechazado) no le sirven a ninguna de las tres partes: el resultado es el mismo. Guardián purgaYFusionConIndice. */
type Bloqueo = "propia" | "persona" | "modelo" | "c3";
const bloqueo = async (c: Q, uuid: string, filas: FilaFoto[], otroSha: string | null = null): Promise<Bloqueo | null> => {
  const r = (await c.query<{ propia: string | null; persona: string | null; modelo: boolean; c3: boolean }>(
    `with v as materialized (
       select id, media_id, capa, decision from photo_reviews
        where sha256 = any($2::text[]) and capa in ('persona', 'c1', 'c2', 'c3') and decision in ('publicar', 'rechazar', 'ocultar')
          and (capa = 'persona' or (capa in ('c1', 'c2', 'c3') and decision in ('rechazar', 'ocultar'))))
     select (select decision from photo_reviews
              where media_id = any($1::uuid[] || array(select d.media_id from media_deletions d where d.url = $3 and d.media_id is not null))
                and decision in ('publicar', 'rechazar', 'ocultar') order by id desc limit 1) as propia,
            (select decision from v where capa = 'persona' order by id desc limit 1) as persona,
            exists (select 1 from v where capa in ('c1', 'c2') and decision = 'rechazar') as modelo,
            exists (select 1 from v where capa = 'c3' and decision = 'ocultar'
                       and (select m.status = 'review' and m.rev_capa = 'c3' and m.rev_llave is not null and m.purged_at is null from media m where m.id = v.media_id)) as c3`,
    [filas.map((x) => x.id), [...new Set([...filas.map((x) => x.sha256), otroSha].filter((x): x is string => !!x))], `/medios/n/${uuid}.jpg`])).rows[0]!;
  if (rechazada(r.propia)) return "propia";
  if (r.persona !== null) { if (rechazada(r.persona)) return "persona"; }   // una persona lo miró: lo suyo manda sobre los modelos
  else if (r.modelo) return "modelo";
  return r.c3 ? "c3" : null;
};
const rechazada = (d: string | null) => d === "rechazar" || d === "ocultar";
/* Contenido que nadie puede devolver ya (sacarCopiaRevision saca su copia): solo lo decidido de la foto MISMA. Cuarta revisión de Fable (de 86d197b, 3):
   un rechazo de una persona o de un modelo sobre OTRA foto con ese contenido se puede levantar después (su apelación), y la capa 3 se decide después. */
const definitivo = (b: Bloqueo | null) => b === "propia";
/* Lo que dice quien la devuelve: lo de la capa 3 se decide pronto («en_revision»); lo demás, que se pida otra foto («rechazada»). */
const porBloqueo = (b: Bloqueo): "rechazada" | "en_revision" => (b === "c3" ? "en_revision" : "rechazada");

/* ── La copia de revisión que sobra sale SOLO bajo su candado y si, mirando la base CON el candado tomado (lo que la capa 3 confirmó, se ve):
   - ninguna fila viva de la foto la nombra (rev_llave): una retenida, rechazada u oculta vive solo ahí → «en_uso»;
   - y la foto está publicada (una fila viva visible con su dirección pública o la de destino privado) con su maestra entera: el mismo tamaño y el mismo
     ETag que la copia (HEAD de las dos). Sin maestra, o distinta, la copia es la única que queda → «sin_maestra». Una foto que nadie ve ahora (quitada
     por su dueño o por el equipo) → «sin_publicar»: la copia se guarda por si se restaura (prepararVuelta la usa), SALVO que lo último que se decidió de
     esa foto MISMA sea rechazarla u ocultarla (bloqueo «propia», definitivo; revisión de Fable de 377d59e, 1): entonces es contenido rechazado que nadie
     puede devolver (prepararVuelta tampoco lo repone) y sale. Lo decidido de otra foto con ese contenido no la saca (se puede levantar después).
     Así la purga de quien la subió no la deja viva aunque otra fila quitada comparta su dirección (purgar.ts › sacarAnotadas).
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
        if (!definitivo(await bloqueo(c, uuid, filas))) return "sin_publicar";
      } else {
        const maestra = pub.some((r) => r.url === publica) ? `n/${uuid}.jpg` : llavePrivada(uuid);
        const copia = await infoObjeto(llave);
        if (copia === null) return "no_esta";
        const m = await infoObjeto(maestra);
        if (!m || !m.bytes || m.bytes !== copia.bytes || !m.etag || m.etag !== copia.etag) return "sin_maestra";
      }
    }
    // borde: privado — la copia de revisión vive en privado/rev/ (llaveRevision): nunca se sirve por /medios/.
    await borrarObjeto(llave);
    return "sacada";
  });
}

/* ── Devolver a visible una foto QUITADA por el equipo (Negocios 360° › Restaurar foto; la apelación de una foto que quitó el equipo): el único camino
   (guardián copiaRevisionBajoCandado: nadie más pone status = 'visible' a una quitada). En la transacción de quien la devuelve:
   1) la fila con SU predicado completo, tomada (for update): quitada por el equipo (removed_reason 'admin'), sin purgar y, desde Negocios 360°, de ese
      negocio. Si no está así → «no_esta» y no se toca nada (revisión de Fable de 377d59e, 2: antes se reponía el archivo público de cualquier quitada por
      su id —la de otro negocio, la que quitó su dueño— y el update después no la cambiaba: el archivo quedaba servido);
   2) prepararVuelta con esa fila; «oculta», «rechazada», «en_revision» o «sin_maestra» → no vuelve (el porqué, textoVuelta);
   3) recién entonces, visible.
   Una fila visible nunca apunta a un archivo que no está, y una foto oculta o rechazada por la revisión nunca vuelve a servirse por otra de sus filas.
   El candado de la copia se toma con la fila ya tomada: quien tiene ese candado nunca espera esta fila (la capa 3 toma solo visibles, sin esperar;
   quitarDeLoPublico y sacarOculta, sin esperar; sacarCopiaRevision no toma filas). ── */
export type Vuelta = "lista" | "repuesta" | "oculta" | "rechazada" | "en_revision" | "sin_maestra";
/* El porqué de no devolverla, en el idioma de quien la devuelve: E2 es el de quien llama (Negocios 360° con dosIdiomas; la apelación, el suyo), y cada
   par va escrito aquí, fijo, para que salga al catálogo de cadenas (cms-cadenas-e2.json) y se edite en el Super Admin.
   - «oculta»: una fila de ESTA foto está oculta o rechazada por la revisión: tiene su caso en Medios marcados o su apelación;
   - «rechazada» (tercera revisión de Fable, de efc63cf, 2): la bloquea lo decidido de una fila ya purgada o de otra foto con el mismo contenido: no hay
     caso ni apelación de esta foto que lo decida, así que se pide otra;
   - «en_revision» (cuarta revisión, de 86d197b, 5): otra foto con ese contenido está oculta ahora por reportes: es temporal, se intenta cuando se decida;
   - «sin_maestra»: no están ni su archivo ni su copia. */
export const textoVuelta = (v: "oculta" | "rechazada" | "en_revision" | "sin_maestra", E2: (a: string, b: string) => string): string =>
  v === "oculta" ? E2("Esa foto está oculta o rechazada por la revisión automática: no vuelve por aquí (se decide en Medios marcados o en su apelación).", "That photo is hidden or rejected by automatic review: it can’t come back from here (it is decided in Flagged media or in its appeal).")
  : v === "rechazada" ? E2("Ese contenido fue rechazado u ocultado: pídele al negocio otra foto.", "That content was rejected or hidden: ask the business for another photo.")
  : v === "en_revision" ? E2("Esa foto está en revisión: inténtalo cuando se decida.", "That photo is under review: try again once it is decided.")
  : E2("La foto ya no está en el almacén: pídele al negocio que la vuelva a subir.", "The photo is no longer in storage: ask the business to upload it again.");
export async function devolverQuitada(c: Q, x: { id: string; negocio: string | null }): Promise<Vuelta | "no_esta"> {
  if (!UUID.test(x.id)) return "no_esta";
  await candadoRetencion(c, x.id); // S-47 · antes que la fila: quien retiene ese contenido y quien lo devuelve van uno detrás del otro
  const f = (await c.query<{ id: string; url: string }>(
    `select id::text, url from media where id = $1::uuid and status = 'removed' and removed_reason = 'admin' and purged_at is null
        and ($2::text is null or (owner_kind = 'business' and owner_id = $2::text)) for update`, [x.id, x.negocio])).rows[0];
  if (!f) return "no_esta";
  if (await retenidoPor(c, "media", f.id)) return "no_esta"; // 24 dic · lo que retiene un aviso de derechos de autor no vuelve
  const v = await prepararVuelta(c, f);
  if (v === "oculta" || v === "rechazada" || v === "en_revision" || v === "sin_maestra") return v;
  await c.query(`update media set status = 'visible', removed_reason = null, removed_note = null, removed_by = null, removed_at = null where id = $1::uuid and status = 'removed' and removed_reason = 'admin'`, [f.id]);
  return v;
}

/* La fila ya tomada (devolverQuitada). Con el candado de la copia (esperando: la capa 3 no la oculta a medias mientras tanto):
   - si alguna fila viva de la foto está oculta o rechazada por la revisión → «oculta» (se decide en Medios marcados o en su apelación);
   - si lo decidido de esa foto (por cualquiera de sus filas, también las purgadas) o de su contenido la bloquea (bloqueo: una persona lo rechazó, un modelo
     y ninguna persona) → «rechazada» (revisión de Fable de 377d59e, 1: la copia quitada por el equipo de una foto que después se rechazó y se purgó con la
     cuenta de quien la subió repondría el contenido rechazado desde su copia de revisión; tercera revisión, de efc63cf, 2: no es «oculta», que manda a un
     caso que no existe); si la capa 3 lo tiene oculto ahora en otra foto → «en_revision» (temporal);
   - si la maestra pública está → «lista»; si no está pero sí su copia de revisión (la misma imagen; su veredicto mirado también por su contenido), la
     maestra vuelve de ella con sus variantes (la fila queda sin lo anotado de ellas: lo anota el barrido de variantes) → «repuesta»;
     si no está ninguna → «sin_maestra» (no se devuelve: que el negocio la vuelva a subir).
   Una fila cuya dirección no es la pública nuestra (n/<uuid>.jpg) no se mira aquí: «lista». */
async function prepararVuelta(c: Q, f: { id: string; url: string }): Promise<Vuelta> {
  if (await fotoRetenida(f.id, c)) return "rechazada"; // S-47 · lo retenido no vuelve (bajo su candado, antes de escribir nada)
  const u = DE_URL.exec(f.url);
  if (!u) return "lista";
  const uuid = u[1]!;
  await candadoCopia(c, uuid);
  const filas = await filasDeLaFoto(c, uuid);
  if (filas.some((r) => !r.purgada && oculta(r))) return "oculta";
  const b1 = await bloqueo(c, uuid, filas);
  if (b1) return porBloqueo(b1);
  const m = await infoObjeto(`n/${uuid}.jpg`);
  if (m && m.bytes > 0) return "lista";
  const k = await infoObjeto(llaveRevision(uuid));
  if (!k || !k.bytes) return "sin_maestra";
  const datos = await leerObjeto(llaveRevision(uuid));
  const b2 = await bloqueo(c, uuid, filas, createHash("sha256").update(datos).digest("hex"));
  if (b2) return porBloqueo(b2);
  await guardarObjeto(`n/${uuid}.jpg`, datos, "image/jpeg");
  // Sus variantes (WebP) se guardan ya, sin tocar filas (la de esta foto la tiene tomada quien la devuelve: guardarVariantes la actualizaría desde otra
  // conexión y se esperarían para siempre); la fila queda sin lo anotado de ellas y el barrido de variantes lo anota en su vuelta.
  await guardarVariantes(uuid, datos, null, []).catch(() => "fallo");
  await c.query(`update media set var_widths = null, var_bytes = null, var_at = null where id = $1::uuid`, [f.id]);
  return "repuesta";
}

/* Seguridad · S-84 · Una foto visible que algo vuelve a usar y no está en su dirección (lib/archivo-publico.ts › conciliar, con sus filas ya tomadas): los
   mismos bloqueos que una restauración. Lo rechazado, lo retenido y lo oculto por la revisión no vuelve. */
export async function volverEnUso(c: Q, f: { id: string; url: string }): Promise<Vuelta> { const v = await prepararVuelta(c, f); return v; }
