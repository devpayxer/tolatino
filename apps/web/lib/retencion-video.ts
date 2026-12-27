import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import type { PoolClient } from "pg";
import sharp from "sharp";
import { txAcceso } from "./acceso-db";
import { db } from "./db";
import { MOTIVO_TEXTO } from "./fotos-decision";
import { anotarVeredicto } from "./fotos-revision";
import { LIMITE_PIXELES } from "./formato-imagen";
import { bajarAArchivo, infoObjeto, listarObjetos, ORIGINAL_VIDEO, shaObjeto, urlPublica } from "./medios";
import { conservar } from "./retencion-legal";
import { demasiadasCalladas } from "./retencion-subida";
import { claveOriginal, conciliarVideo, uuidDeVideo } from "./video-archivo";

/* Seguridad · S-47 · Lo retenido por protección de menores, cuando es un video de presentación. Las mismas piezas de las fotos (retencion_legal, su copia aparte
   cifrada, su caso del Admin: lib/retencion-legal.ts y lib/retencion-decidir.ts); aquí solo lo que cambia:
   - Un contenido son tres huellas (el archivo como llegó, el MP4 procesado y la portada) y vale cualquiera de ellas. Una portada lisa no cuenta: la comparten
     videos que no tienen que ver.
   - Retener uno retiene todas las filas con ese contenido, sean del negocio que sean, y los archivos guardados al lado de cada original (lib/video-archivo.ts).
   - Todo pasa por archivos del disco, por partes: un video nunca está entero en memoria.
   - Lo que lee el dueño es lo de cualquier video: uno publicado sale como oculto, uno en revisión como no aprobado, uno ya oculto no cambia (oculto_at, oculto_motivo;
     lib/video-negocio.ts › videoPanel). El motivo de verdad vive solo en la retención.
   El original en privado/v/ no se borra ni se mueve. Orden de los candados: caso → huellas (ordenadas) → purga de cada cuenta → filas de video por id.
   Guardián retenidoSeConserva; al revés alrevesRetenido; prueba video-retenido. */
type Q = Pick<PoolClient, "query">;
export type VideoTocado = { video: string; negocio: string; antes: string };
export type RetenidaVideo = { id: string; owner_kind: "video"; subio: null; seVeia: boolean; video: VideoTocado };
type Fila = { id: string; url: string; status: string; negocio: string; subio: string; cuenta: string | null; sha_origen: string | null; sha_mp4: string | null; sha_portada: string | null };
const VIVOS = ["revision", "aprobado", "oculto"], NOTA = "El video no cumple las reglas de To'Latino.";
const unicos = (L: (string | null | undefined)[]) => [...new Set(L.filter((x): x is string => !!x))].sort();

/* ¿Esa imagen tiene detalle? Una portada negra o lisa sale igual de videos distintos. La que no se puede leer, tampoco cuenta. */
export async function conDetalle(imagen: string | Buffer): Promise<boolean> {
  try { return (await sharp(imagen, { limitInputPixels: LIMITE_PIXELES }).stats()).channels.some((c) => c.stdev >= 8); } catch { return false; }
}
async function enCarpeta<T>(f: (dir: string) => Promise<T>): Promise<T> {
  const { borrarCarpetaSubida, carpetaSubida } = await import("./video-negocio"), dir = await carpetaSubida();
  try { return await f(dir); } finally { await borrarCarpetaSubida(dir); }
}
const detalleDe = (clave: string) => enCarpeta(async (d) => (await bajarAArchivo(clave, join(d, "p"))) !== null && (await conDetalle(join(d, "p"))));

const COL = `v.id::text, v.url, v.status, v.business_id as negocio, v.uploaded_by::text as subio, cuenta_que_queda(v.uploaded_by)::text as cuenta, v.sha_origen, v.sha_mp4, v.sha_portada`;
const IGUALES = `select ${COL} from business_videos v where v.id = $2::bigint or v.sha_mp4 = any ($1::text[]) or v.sha_origen = any ($1::text[]) or v.sha_portada = any ($1::text[])
        or v.url in (select w.url from business_videos w where w.id = $2::bigint or w.sha_mp4 = any ($1::text[]) or w.sha_origen = any ($1::text[])) order by v.id`;

export async function candadosVideo(c: Q, shas: string[]): Promise<void> { await c.query(`select retencion_candados($1::text[])`, [unicos(shas)]); }
/* Por qué no se acepta un video con esas huellas (video_no_se_acepta, 1129); null = se acepta. */
export async function videoNoSeAcepta(shas: string[], c: Q = db()): Promise<string | null> {
  return (await c.query<{ m: string | null }>(`select video_no_se_acepta($1::text[]) as m`, [unicos(shas)])).rows[0]?.m ?? null;
}
const grupoDe = async (c: Q, shas: string[]) => (await c.query<{ sha: string | null; todas: string[] | null }>(`select sha, todas from retencion_grupo($1::text[])`, [shas])).rows[0] ?? { sha: null, todas: null };

/* La fila de media de un archivo retenido (nace aquí, quitada y sin nadie en uploaded_by). La que ya hubiera de ese dueño se vuelve a usar. */
async function mediaDe(c: Q, x: { dueno: string; url: string; sha: string | null; uuid?: string | null }): Promise<string> {
  const ya = (await c.query<{ id: string }>(`select id::text from media where owner_kind = 'video' and owner_id = $1 order by media.created_at, media.id limit 1`, [x.dueno])).rows[0]?.id;
  if (ya) return ya;
  // Su id es el del archivo si está libre: así se sabe de qué es sin guardar nada más.
  const libre = x.uuid && !(await c.query(`select 1 from media where id = $1::uuid`, [x.uuid])).rowCount ? x.uuid : randomUUID();
  return (await c.query<{ id: string }>(`insert into media (id, owner_kind, owner_id, url, status, removed_reason, removed_at, private, sha256) values ($1::uuid, 'video', $2, $3, 'removed', 'revision', now(), true, $4) returning id::text`,
    [libre, x.dueno, x.url, x.sha])).rows[0]!.id;
}
type Archivo = { dueno: string; url: string; sha: string | null; uuid?: string | null; huellas: string[]; antes: string | null };
/* Un archivo queda retenido: su veredicto (la base abre su retención y su caso), sus huellas y su copia aparte. */
async function retenerArchivo(c: PoolClient, a: Archivo, o: { grupo: string; quien: string | null; staff: string | null; exigir: boolean; archivo?: string }): Promise<string> {
  const id = await mediaDe(c, a);
  await anotarVeredicto(c, { mediaId: id, sha: o.grupo, uploader: o.quien, capa: o.staff ? "persona" : "memoria", decision: "rechazar", motivo: "menores", staffId: o.staff });
  await c.query(`select retencion_anotar_video($1::uuid, $2::text[], $3)`, [id, a.huellas.length ? a.huellas : [o.grupo], a.antes]);
  await conservar(c, id, { archivo: o.archivo, exigir: o.exigir });
  return id;
}
/* Los archivos guardados al lado del original de un video (`<uuid>.<16 de su huella>.<ext>`), y su portada si del MP4 no hay nada. */
async function deAlLado(id: string, uuid: string, sinMp4: boolean): Promise<Archivo[]> {
  const out: Archivo[] = [], L = await listarObjetos({ prefijo: `${ORIGINAL_VIDEO}${uuid}.`, max: 1000 });
  if (L.truncada) throw new Error("almacenamiento: demasiados archivos de un video");
  for (const { clave } of L.objetos) {
    const nombre = clave.slice(`${ORIGINAL_VIDEO}${uuid}.`.length), ext = /^(?:[0-9a-f]{16}\.)?(mp4|jpg)$/.exec(nombre)?.[1];
    if (!ext || nombre === "mp4" || (nombre === "jpg" && !sinMp4)) continue;
    const sha = await shaObjeto(clave);
    if (sha) out.push({ dueno: `${id}/${nombre === "jpg" ? "portada.jpg" : nombre}`, url: clave, sha, huellas: ext === "mp4" || (await detalleDe(clave)) ? [sha] : [], antes: null });
  }
  return out;
}

/* En la transacción de quien decide, con quién pide ya declarado. `video`: el que se está mirando (sin su copia no cambia nada); `retencion`: un caso que se
   confirma (todo lo que siga suelto con ese contenido). `staff` null: la base dijo que ese contenido ya estaba retenido. */
export async function retenerVideo(c: PoolClient, staff: string | null, o: { video: string } | { retencion: string }): Promise<RetenidaVideo[]> {
  let H: string[] = [], grupo: string | null = null;
  const elegido = "video" in o ? o.video : null;
  if ("video" in o) {
    const v = (await c.query<Fila>(`select ${COL} from business_videos v where v.id = $1::bigint`, [o.video])).rows[0], uuid = v ? uuidDeVideo(v.url) : null;
    if (!v || !uuid) return [];
    // Uno de antes puede no tener sus huellas todavía.
    const de = async (e: "mp4" | "jpg") => (await shaObjeto(claveOriginal(uuid, e))) ?? (await shaObjeto(`v/${uuid}.${e}`));
    const mp4 = v.sha_mp4 ?? (await de("mp4")), jpg = v.sha_portada ?? (await de("jpg"));
    if (!mp4 && !jpg) throw new Error("almacenamiento 404: el video no está");
    const portada = jpg && ((await detalleDe(claveOriginal(uuid, "jpg"))) || (await detalleDe(`v/${uuid}.jpg`))) ? jpg : null;
    H = unicos([v.sha_origen, mp4, portada]);
    grupo = mp4 ?? portada ?? createHash("sha256").update(v.url).digest("hex"); // solo una portada lisa: su grupo es él mismo
  } else grupo = (await c.query<{ sha: string | null }>(`select sha256 as sha from retencion_legal where id = $1::uuid`, [o.retencion])).rows[0]?.sha ?? null;
  if (!grupo) return [];
  const g = await grupoDe(c, unicos([...H, grupo]));
  grupo = g.sha ?? grupo;
  H = unicos([...H, grupo, ...(g.todas ?? [])]);
  // Todas las filas con ese contenido (y las de esa dirección), y las huellas que ellas suman.
  const buscar = async () => (await c.query<Fila>(IGUALES, [H, elegido])).rows;
  for (let i = 0; i < 5; i++) {
    const antes = H.length;
    H = unicos([...H, ...(await buscar()).flatMap((f) => [f.sha_origen, f.sha_mp4])]);
    if (H.length === antes) break;
  }
  await candadosVideo(c, H);
  if (!staff && "video" in o && !(await grupoDe(c, H)).sha) return []; // mientras se esperaba, un Admin lo levantó
  for (const u of unicos((await buscar()).map((f) => f.cuenta))) await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`purga:${u}`]);
  const F = (await c.query<Fila>(`${IGUALES} for update of v`, [H, elegido])).rows, out: RetenidaVideo[] = [];
  for (const f of F) {
    const uuid = uuidDeVideo(f.url);
    if (!uuid) continue;
    const hay = !!(await infoObjeto(claveOriginal(uuid, "mp4")))?.bytes || !!(await infoObjeto(`v/${uuid}.mp4`))?.bytes, comun = { grupo, quien: f.subio, staff };
    const propias = unicos([f.sha_origen, f.sha_mp4, f.sha_portada && H.includes(f.sha_portada) ? f.sha_portada : null, ...(f.id === elegido ? H : [])]);
    const lado = await deAlLado(f.id, uuid, !hay);
    if (f.id === elegido && !hay && !lado.length) throw new Error("almacenamiento 404: el video no está");
    // Uno sin su archivo queda anotado así (el equipo que mira ese video sí lo exige); si el almacén no contesta, no se confirma nada.
    const id = await retenerArchivo(c, { dueno: f.id, url: f.url, sha: f.sha_mp4 ?? (f.id === elegido ? grupo : null), uuid, huellas: propias, antes: f.status }, { ...comun, exigir: hay });
    for (const a of lado) await retenerArchivo(c, a, { ...comun, exigir: true });
    const seVeia = VIVOS.includes(f.status);
    if (seVeia) {
      await c.query(`update business_videos set status = 'rechazado', reject_reason = $3, motivo_codigo = case when status = 'oculto' then motivo_codigo else 'reglas' end, reviewed_by = $2::uuid, reviewed_at = now(), ended_at = now(),
                            oculto_at = case when status = 'aprobado' then now() else oculto_at end, oculto_motivo = case when status = 'aprobado' then $3 else oculto_motivo end,
                            conciliar_desde = now() where id = $1::bigint`, [f.id, staff, MOTIVO_TEXTO.reglas.es]);
      await c.query(`update queue_items set status = 'decided', decision = 'rechazar', reason = $2, decided_by = $3::uuid, decided_at = now() where queue = 'medios' and subject_kind = 'business_video' and subject_id = $1 and status = 'open'`, [f.id, NOTA, staff]);
    }
    out.push({ id, owner_kind: "video", subio: null, seVeia, video: { video: f.id, negocio: f.negocio, antes: f.status } });
  }
  // El que se decidió, primero (su nota va en su retención).
  return out.sort((a, b) => Number(b.video.video === elegido) - Number(a.video.video === elegido));
}

/* Un archivo que no se acepta porque su contenido está retenido: queda retenido otra vez, con quien lo subió y su copia aparte. No nace ningún video: en su panel
   no hay nada, y la ruta contesta lo de cualquier archivo que no es un video. `uuid`: el que ya se había guardado cuando se supo. */
export async function retenerResubido(x: { ruta: string; huellas: string[]; mp4: string; userId: string; negocio: string; uuid?: string }): Promise<void> {
  const utiles = unicos(x.huellas);
  await txAcceso({ sistema: "retencion" }, async (c) => {
    await candadosVideo(c, utiles);
    const grupo = (await grupoDe(c, utiles)).sha;
    if (!grupo || (await demasiadasCalladas(grupo, x.userId, c))) return;
    await retenerArchivo(c, { dueno: `negocio/${x.negocio}/${randomUUID()}`, url: x.uuid ? urlPublica(`v/${x.uuid}.mp4`) : "privado/borrada", sha: x.mp4, uuid: x.uuid, huellas: utiles, antes: null },
      { grupo, quien: x.userId, staff: null, exigir: true, archivo: x.ruta });
  });
}

/* Lo retenido sale de su dirección pública (lib/video-archivo.ts lo saca y guarda antes lo que haya), y lo que haya quedado al lado de su original se conserva
   también. true: ya no hay nada en v/. */
export async function sacarVideoRetenido(mediaId: string): Promise<boolean> {
  const m = (await db().query<{ dueno: string }>(`select owner_id as dueno from media where id = $1::uuid and owner_kind = 'video'`, [mediaId])).rows[0];
  if (!m) return false;
  if (!/^\d+$/.test(m.dueno)) return true; // un archivo de al lado o uno que no se aceptó: nunca tuvo dirección pública
  const v = (await db().query<{ url: string; subio: string }>(`select url, uploaded_by::text as subio from business_videos where id = $1::bigint`, [m.dueno])).rows[0], uuid = v ? uuidDeVideo(v.url) : null;
  if (!v || !uuid) return false;
  await conciliarVideo(m.dueno);
  for (const e of ["mp4", "jpg"]) if (await infoObjeto(`v/${uuid}.${e}`)) return false;
  await txAcceso({ sistema: "retencion" }, async (c) => {
    const r = (await c.query<{ sha: string; staff: string | null }>(`select sha256 as sha, puesta_por::text as staff from retencion_legal where media_id = $1::uuid and estado <> 'levantada'`, [mediaId])).rows[0];
    if (!r) return;
    const sinMp4 = !(await infoObjeto(claveOriginal(uuid, "mp4")))?.bytes;
    for (const a of await deAlLado(m.dueno, uuid, sinMp4)) {
      if ((await c.query(`select 1 from media x join retencion_legal y on y.media_id = x.id and y.estado <> 'levantada' where x.owner_kind = 'video' and x.owner_id = $1`, [a.dueno])).rowCount) continue;
      await retenerArchivo(c, a, { grupo: r.sha, quien: v.subio, staff: r.staff, exigir: true });
    }
  });
  return true;
}

/* Un Admin levantó la retención de este archivo (la base ya lo hizo): queda lo que dijo de cada huella («bien»: se puede volver a subir; «regla»: no), y con
   «bien» un video que se veía o esperaba vuelve a la cola de revisión; nunca directo a la página. Si el negocio ya tiene otro en revisión, sigue rechazado. */
export async function levantarVideo(c: PoolClient, staffId: string, retencion: string, destino: "bien" | "regla"): Promise<void> {
  const r = (await c.query<{ media: string; dueno: string; quien: string | null; antes: string | null; huellas: string[]; sha: string }>(
    `select media_id::text as media, owner_id as dueno, quien_subio::text as quien, video_antes as antes, coalesce(huellas, '{}') as huellas, sha256 as sha from retencion_legal where id = $1::uuid`, [retencion])).rows[0];
  if (!r) return;
  for (const sha of unicos([r.sha, ...r.huellas])) await anotarVeredicto(c, { mediaId: r.media, sha, uploader: r.quien, capa: "persona", decision: destino === "bien" ? "publicar" : "rechazar", motivo: destino === "bien" ? null : "reglas", staffId });
  if (destino !== "bien" || !/^\d+$/.test(r.dueno) || !r.antes || !VIVOS.includes(r.antes)) return;
  const v = (await c.query<{ status: string; negocio: string; ciudad: string; libre: boolean }>(
    `select v.status, v.business_id as negocio, v.city_id as ciudad, not video_retenido(v.id, array_remove(array[v.sha_origen, v.sha_mp4, v.sha_portada], null))
            and not exists (select 1 from business_videos o where o.business_id = v.business_id and o.status = 'revision') as libre from business_videos v where v.id = $1::bigint for update of v`, [r.dueno])).rows[0];
  if (!v || v.status !== "rechazado" || !v.libre) return;
  await c.query(`update business_videos set status = 'revision', reject_reason = null, motivo_codigo = null, reviewed_by = null, reviewed_at = null, ended_at = null, oculto_por = null, oculto_at = null, oculto_motivo = null where id = $1::bigint`, [r.dueno]);
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('medios', 'business_video', $1, $2, $3) on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [r.dueno, v.negocio, v.ciudad]);
}

/* Después de confirmar: quien lleva el negocio recibe el aviso de cualquier video que no cumple las reglas. */
export async function avisarVideoRetenido(x: VideoTocado): Promise<void> {
  if (x.antes === "oculto") return; // ya no salía, y ya se le había dicho
  const nombre = (await db().query<{ n: string }>(`select name as n from businesses where id = $1`, [x.negocio])).rows[0]?.n ?? "";
  await (await import("./avisos")).avisarNegocio(x.negocio, x.antes === "aprobado" ? "biz_video_oculto" : "biz_video_no", { negocio: nombre, motivo: MOTIVO_TEXTO.reglas }, { href: `/panel/${x.negocio}/pagina/fotos`, ref: ["business", x.negocio] });
}

/* Quien aprueba o restaura y la base le dice que ese contenido está retenido: el video queda retenido y él lo contesta como un rechazo. false = otro error. */
export async function videoQuedoRetenido(e: unknown, video: string): Promise<RetenidaVideo[] | false> {
  if (!(await import("./retencion-legal")).esFotoRetenida(e)) return false;
  return retenerPorContenido(video);
}
export async function retenerPorContenido(video: string): Promise<RetenidaVideo[]> {
  return txAcceso({ sistema: "retencion" }, (c) => retenerVideo(c, null, { video }));
}
