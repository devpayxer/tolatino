import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { cerrarPorElCaso, type ApelacionCerrada } from "./apelaciones";
import { leerMovida } from "./archivo-publico";
import { avisar } from "./avisos";
import { avisarVideoRetenido, levantarVideo, retenerPorContenido, retenerVideo, sacarVideoRetenido, videoQuedoRetenido, type VideoTocado } from "./retencion-video";
import { anotarVeredicto, copiaDeRetenida, decidirFotoPorPersona, despuesDePersona, huella, quitarRetenida } from "./fotos-revision";
import { llaveDeUrl } from "./fotos-privadas";
import { copiaAparte, infoObjeto, leerObjeto } from "./medios";
import { archivoDelCaso, avisarPapel, casoPapel, confirmarPapel, levantarPapel, soltarPapeles, type Clase } from "./retencion-papel";
import { abrirCopia, candadoRetencion, conservar, sacarCopiaLevantada } from "./retencion-legal";

/* Seguridad · S-47 · Lo que decide el equipo sobre lo retenido por protección de menores:
   - retener (quien ya puede decidir esa cola): la foto y todas las filas vivas de ese contenido o de esa dirección quedan quitadas, cada una con su veredicto
     (la base abre su retención y el caso) y con su copia aparte hecha antes de confirmar; el archivo público sale después (despuesDeRetener).
   - confirmar o levantar: solo un Admin (la base lo vuelve a exigir: retencion_confirmar, retencion_levantar).
   Quien la subió recibe el aviso de cualquier foto rechazada. Un video de presentación sigue el mismo camino con sus piezas (lib/retencion-video.ts).
   Guardián retenidoSeConserva. */
export { retenerPorContenido, retenerVideo, videoQuedoRetenido };
const NOTA = "No se publicó: no cumple las reglas de To'Latino.";
/* El texto común de «se mantiene» (lo que recibe quien apeló). */
const SE_MANTIENE = "Rompe las reglas del barrio";
const GENERICO = { es: "no cumple las reglas de To'Latino", en: "it doesn't follow To'Latino's rules" };
type FilaR = { id: string; url: string; status: string; razon: string | null; owner_kind: string; owner_id: string; subio: string | null };
export type Retenida = Pick<FilaR, "id" | "owner_kind" | "subio"> & { seVeia: boolean; video?: VideoTocado; papel?: { clase: Clase; id: string } };

const bytesDe = async (llaves: (string | null)[]): Promise<Buffer | null> => {
  for (const k of llaves) {
    if (!k) continue;
    try { return await leerObjeto(k); } catch (e) { if (!/^almacenamiento 404\b/.test(String((e as Error)?.message ?? e))) throw e; }
  }
  return null;
};

/* En la transacción de quien decide, con quién pide ya declarado (partesDelCaso). Con `retencion`, los bytes pueden salir de su copia aparte. Los bytes se leen
   primero; después, el candado de su contenido y el de la purga de cada cuenta: si una purga terminó entre medias, la foto se conserva igual con lo leído. */
export async function retenerFoto(c: PoolClient, staffId: string, mediaId: string, retencion: string | null = null): Promise<Retenida[]> {
  const m = (await c.query<{ url: string; rev: string | null; sha: string | null }>(`select url, rev_llave as rev, sha256 as sha from media where id = $1::uuid`, [mediaId])).rows[0];
  if (!m) return [];
  const aparte = async () => {
    const r = retencion ? (await c.query<{ sha: string | null }>(`select copia_sha256 as sha from retencion_legal where id = $1::uuid`, [retencion])).rows[0] : null;
    const b = r ? await bytesDe([copiaAparte(retencion!)]) : null;
    return b ? abrirCopia(b, retencion!, r!.sha) : null;
  };
  const datos = (await bytesDe([m.rev, llaveDeUrl(m.url)])) ?? (await leerMovida(m.url)) ?? (await aparte());
  if (!datos && !retencion) throw new Error("almacenamiento 404: la foto no está");
  const sha = m.sha ?? (datos ? huella(datos) : null);
  if (!m.sha) await candadoRetencion(c, mediaId);
  await candadoRetencion(c, mediaId, sha);
  // Las de ese contenido (por su huella y por el libro) y las de esa dirección (la de su nombre y sus copias: media_url_ajena_idx).
  const H = (await c.query<{ x: string; cuenta: string | null; u: string | null }>(`select t.x::text as x, cuenta_que_queda(coalesce(m.uploaded_by, uuid_o_nulo(m.owner_id)))::text as cuenta, substring(m.url from '^/medios/n/([0-9a-f-]{36})[.]jpg$') as u from (select $1::uuid as x
        union select s.id from media s where s.sha256 = $2::text
        union select r.media_id from photo_reviews r where r.sha256 = $2::text
        union select x.id from media x where x.url = $3 and x.url like '/medios/%' and strpos(x.url, x.id::text) = 0
        union select x.id from media x where x.id = uuid_o_nulo(substring($3 from '^/medios/n/([0-9a-f-]{36})[.]jpg$')) and x.url = $3) t
      join media m on m.id = t.x where m.purged_at is null or m.id = $1::uuid`, [mediaId, sha, m.url])).rows;
  for (const u of [...new Set(H.map((x) => x.cuenta).filter((x): x is string => !!x))].sort()) await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`purga:${u}`]);
  // Las públicas quedan con su copia de revisión, como cualquier rechazada (escrita antes de quitarlas).
  const copias = new Map<string, string>();
  if (datos) for (const u of [...new Set(H.map((x) => x.u).filter((x): x is string => !!x))].sort()) copias.set(u, await copiaDeRetenida(c, u, datos));
  const filas = (await c.query<FilaR & { purgada: boolean }>(
    `select id::text, url, status, removed_reason as razon, owner_kind, owner_id, uploaded_by::text as subio, purged_at is not null as purgada from media
      where id = any ($1::uuid[]) order by media.id for update`, [H.map((x) => x.x)])).rows;
  const out: Retenida[] = [];
  for (const f of filas) {
    const seVeia = !f.purgada && (f.status === "visible" || f.status === "review");
    await anotarVeredicto(c, { mediaId: f.id, sha, uploader: f.subio, capa: "persona", decision: "rechazar", motivo: "menores", staffId });
    await conservar(c, f.id, { datos: datos ?? undefined, exigir: !retencion });
    // También la que ya había quitado el equipo: nadie la devuelve por «Restaurar» (devolverQuitada pide 'admin').
    if (seVeia || !f.purgada && f.razon === "admin") await c.query(
      `update media set status = 'removed', removed_reason = case when owner_kind in ('chat', 'dm') then 'admin' else 'revision' end, removed_note = $2, removed_by = $3::uuid, removed_at = now(),
              rev_at = now(), rev_capa = 'persona', rev_motivo = 'reglas', rev_nota = $2, rev_siguiente = null, sha256 = coalesce(sha256, $4), rev_llave = coalesce(rev_llave, $5) where id = $1::uuid`,
      [f.id, NOTA, staffId, sha, copias.get(/^\/medios\/n\/([0-9a-f-]{36})\.jpg$/.exec(f.url)?.[1] ?? "") ?? null]);
    out.push({ id: f.id, owner_kind: f.owner_kind, subio: f.purgada ? null : f.subio, seVeia });
  }
  const quitadas = filas.map((f) => f.id), negocios = [...new Set(filas.filter((f) => f.owner_kind === "business").map((f) => f.owner_id))];
  await c.query(`update photo_reports set status = 'removed', decided_by = $2::uuid, decided_at = now(), decision_reason = $3 where media_id = any($1::uuid[]) and status = 'open'`, [quitadas, staffId, NOTA]);
  if (negocios.length) await c.query(
    `update business_stats_cache s set photo_count = (select count(*) from media where owner_kind = 'business' and owner_id = s.business_id and status = 'visible'), updated_at = now()
      where s.business_id = any($1::text[])`, [negocios]);
  return out;
}

/* Lo retenido sale de lo público (maestra, variantes y borde) y queda anotado cuando ya no está. La privada nunca tuvo dirección pública. Lo que falle lo
   repite el barrido. */
export async function sacarDeLoPublico(mediaId: string): Promise<boolean> {
  const S = { sistema: "retencion" } as const;
  const x = (await qAcceso<{ r: string; id: string; url: string; status: string; rev: boolean; w: number | null; var_widths: number[] | null; donde: string }>(S,
    `select r.id::text as r, m.owner_kind as donde, m.id::text, m.url, m.status, m.rev_llave is not null as rev, m.w, m.var_widths from retencion_legal r join media m on m.id = r.media_id
      where r.media_id = $1::uuid and r.estado <> 'levantada' and r.fuera_at is null and (r.copiada_at is not null or r.sin_archivo_at is not null)`, [mediaId])).rows[0];
  if (!x) return false;
  const publica = /^\/medios\/(n\/[0-9a-f-]{36}\.jpg)$/.exec(x.url)?.[1];
  if (publica) {
    if (x.status !== "removed") return false;
    if (x.rev) await quitarRetenida(x);
    else await (await import("./fotos-privadas")).moverAPrivada(x);
    if (await infoObjeto(publica)) return false;
  } else if (x.donde === "video") {
    if (!(await sacarVideoRetenido(x.id))) return false;
  } else if (x.url.startsWith("/medios/")) throw new Error("una dirección pública que esto no sabe sacar"); // no se anota «fuera» lo que no salió
  await txAcceso(S, (c) => c.query(`select retencion_anotar_fuera($1::uuid)`, [x.r]));
  return true;
}

/* Después de confirmar: lo público sale (lo que falle lo repite el barrido) y el aviso de siempre. Nunca lanza. */
export async function despuesDeRetener(R: Retenida[]): Promise<void> {
  for (const x of R) {
    await sacarDeLoPublico(x.id).catch(() => console.error("[retencion] un archivo público queda para el barrido"));
    if (x.papel) { await avisarPapel(x.papel).catch(() => undefined); continue; }
    if (x.video && x.seVeia) { await avisarVideoRetenido(x.video).catch(() => undefined); continue; }
    if (!x.seVeia || !x.subio) continue;
    if (x.owner_kind === "chat" || x.owner_kind === "dm") await avisar(x.subio, "mod_hide", { tipo: { es: "foto", en: "photo" }, motivo: GENERICO }).catch(() => undefined);
    else await avisar(x.subio, "foto_rechazada", { motivo: GENERICO }, { href: `/cuenta/moderacion?k=media&id=${x.id}`, ref: ["media", x.id], sinSms: true }).catch(() => undefined);
  }
}

/* ── El caso del Admin ── */
/* Qué hay en una copia aparte: una foto, o de un video, su MP4 o una imagen suya guardada al lado. */
export type TipoCopia = "foto" | "mp4" | "jpg" | "pdf";
const TIPO = (r: string) => `case when ${r}.owner_kind = 'papel' and ${r}.owner_id ~ '[.]pdf$' then 'pdf' when ${r}.owner_kind <> 'video' then 'foto' when ${r}.owner_id ~ '[.]jpg$' then 'jpg' else 'mp4' end`;
export type CasoLegal = { id: string; estado: "sin_confirmar" | "confirmada" | "levantada"; origen: "modelo" | "equipo"; puesta: string; copiada: boolean; sinArchivo: boolean; datos: boolean; donde: string; tipo: TipoCopia; papel?: Clase; otras: { id: string; tipo: TipoCopia }[]; subio: string | null; quien: string | null; cuentas: number; filas: number; nota: string | null; apelaciones: { numero: string; texto: string }[] };
export async function casoLegal(staffId: string, id: string): Promise<CasoLegal | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  return (await qAcceso<CasoLegal>({ equipo: staffId },
    `select r.id::text, r.estado, r.origen, to_char(r.puesta_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as puesta, r.copiada_at is not null as copiada, r.sin_archivo_at is not null as "sinArchivo",
            r.datos_cifrados is not null as datos, r.owner_kind as donde, ${TIPO("r")} as tipo, r.quien_subio::text as subio,
            coalesce((select json_agg(json_build_object('id', o.id, 'tipo', o.tipo) order by o.puesta_at, o.id) from (select distinct on (y.copia_sha256) y.id, y.puesta_at, ${TIPO("y")} as tipo from retencion_legal y
              where y.sha256 = r.sha256 and y.estado <> 'levantada' and y.copiada_at is not null and y.copia_sha256 is distinct from r.copia_sha256 order by y.copia_sha256, y.puesta_at) o), '[]'::json) as otras,
            (select nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') from users u where u.id = r.quien_subio) as quien,
            (select count(distinct o.quien_subio)::int from retencion_legal o where o.id = r.id or (o.sha256 = r.sha256 and o.estado <> 'levantada')) as cuentas,
            (select count(*)::int from retencion_legal o where o.id = r.id or (o.sha256 = r.sha256 and o.estado <> 'levantada')) as filas, r.puesta_nota as nota,
            coalesce((select json_agg(json_build_object('numero', a.number, 'texto', a.text) order by a.id) from appeals a where a.target_kind = 'media' and a.status = 'open'
              and a.target_id in (select o.media_id::text from retencion_legal o where o.id = r.id or (o.sha256 = r.sha256 and o.estado <> 'levantada'))), '[]'::json) as apelaciones
       from retencion_legal r where r.id = $1::uuid`, [id])).rows[0] ?? casoPapel(staffId, id);
}
/* De un video o una constancia: los negocios en que se subió ese contenido (quien es de uno no abre ni decide el caso). En la transacción de quien decide. */
export async function negociosDelCaso(c: PoolClient, id: string): Promise<string[]> {
  return (await c.query<{ n: string[] }>(`select retencion_negocios($1::uuid) || (select p.negocios from retencion_papel_partes($1::uuid) p) as n`, [id])).rows[0]?.n ?? [];
}
/* Para la ruta de su foto: la huella de su copia y todas las cuentas que subieron ese contenido (nadie abre lo de su persona). */
/* `clave`: un papel que espera a un Admin y todavía no tiene copia aparte: su archivo privado de siempre. */
export async function copiaDelCaso(staffId: string, id: string): Promise<{ sha: string; tipo: TipoCopia; cuentas: string[]; negocios: string[]; clave?: string } | null> {
  return (await qAcceso<{ sha: string; tipo: TipoCopia; cuentas: string[]; negocios: string[] }>({ equipo: staffId },
    `select r.copia_sha256 as sha, ${TIPO("r")} as tipo, retencion_negocios(r.id) || (select p.negocios from retencion_papel_partes(r.id) p) as negocios, (select p.cuentas::text[] from retencion_papel_partes(r.id) p) || array(select distinct o.quien_subio::text from retencion_legal o where o.quien_subio is not null and (o.id = r.id or (o.sha256 = r.sha256 and o.estado <> 'levantada'))) as cuentas
       from retencion_legal r where r.id = $1::uuid and r.estado <> 'levantada' and r.copiada_at is not null`, [id])).rows[0] ?? papelDelCaso(staffId, id);
}
async function papelDelCaso(staffId: string, id: string) {
  const p = await archivoDelCaso(staffId, id);
  return p ? { ...p, sha: "", tipo: p.clave.endsWith(".pdf") ? "pdf" as const : "foto" as const } : null;
}
const mediaDe = async (c: PoolClient, id: string) => (await c.query<{ media: string; sha: string | null; video: boolean; huellas: string[] | null }>(`select media_id::text as media, sha256 as sha, owner_kind = 'video' as video, (select todas from retencion_grupo(array[sha256])) as huellas from retencion_legal where id = $1::uuid and estado <> 'levantada'`, [id])).rows[0];
/* Las que siguen abiertas (las que esa persona no puede decidir) esperan a otro Admin en el mismo caso; las de lo levantado, su cola de siempre. */
const apelacionesAbiertas = async (c: PoolClient, M: string[]) => (await c.query<{ id: string; media: string; ciudad: string | null }>(`select id::text, target_id as media, city_id as ciudad from appeals where target_kind = 'media' and target_id = any($1::text[]) and status = 'open'`, [M])).rows;
/* Después de cerrar el caso (la cola admite uno abierto): lo llama la acción. */
export async function seguirApelaciones(c: PoolClient, M: string[], levantada: boolean): Promise<number> {
  const A = await apelacionesAbiertas(c, M);
  for (const a of A) {
    if (levantada) await c.query(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('apel', 'appeal', $1, coalesce($2, 'hzl'), 'normal') on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [a.id, a.ciudad]);
    else await c.query(`select retencion_reabrir($1::uuid)`, [a.media]);
  }
  return A.length;
}
export async function confirmarRetencion(c: PoolClient, staffId: string, id: string): Promise<{ retenidas: Retenida[]; medias: string[]; apelaciones: ApelacionCerrada[] } | null> {
  await ponerAcceso(c, { equipo: staffId });
  const r = await mediaDe(c, id);
  if (!r) return confirmarPapel(c, staffId, id);
  // Primero, toda fila viva de ese contenido; después se confirman todas juntas.
  const R: Retenida[] = r.video ? await retenerVideo(c, staffId, { retencion: id }) : await retenerFoto(c, staffId, r.media, id);
  const M = (await c.query<{ m: string }>(`select x::text as m from retencion_confirmar($1::uuid, $2::uuid) x`, [id, staffId])).rows.map((x) => x.m);
  return { retenidas: R, medias: M, apelaciones: await cerrarPorElCaso(c, M, staffId, "upheld", SE_MANTIENE) };
}

/* Levantarla: se vacían los datos (la base), sale su copia (después de confirmar), y queda lo que dijo una persona de ese contenido: «bien» (puede volver)
   o «regla» (rompe otra: sigue rechazada). */
export type Levantada = { papel?: true; activos?: { u: string; caso: string }[]; retenciones: string[]; medias: string[]; publicadas: { media: string; quien: string | null }[]; apelaciones: ApelacionCerrada[] };
export async function levantarRetencion(c: PoolClient, staffId: string, id: string, motivo: string, destino: "bien" | "regla"): Promise<Levantada | null> {
  await ponerAcceso(c, { equipo: staffId });
  const r = await mediaDe(c, id);
  if (!r) return levantarPapel(c, staffId, id);
  if (r.huellas) await c.query(`select retencion_candados($1::text[])`, [r.huellas]); else await candadoRetencion(c, r.media, r.sha);
  const L = (await c.query<{ retencion: string; media: string }>(`select retencion::text, media::text from retencion_levantar($1::uuid, $2::uuid, $3::text) l order by l.media`, [id, staffId, motivo.slice(0, 500)])).rows;
  const publicadas: Levantada["publicadas"] = [];
  for (const x of L) {
    if ((await c.query(`select 1 from media where id = $1::uuid and owner_kind = 'video'`, [x.media])).rowCount) { await levantarVideo(c, staffId, x.retencion, destino); continue; }
    // Una callada (lib/retencion-subida.ts) no se publica ni avisa: su contenido puede volver, y el libro dice de quién era.
    const f = (await c.query<{ subio: string | null; rev: boolean; callada: string | null }>(`select uploaded_by::text as subio, rev_llave is not null and purged_at is null as rev,
        case when uploaded_by is null then uuid_o_nulo(owner_id)::text end as callada from media where id = $1::uuid`, [x.media])).rows[0];
    if (destino === "bien" && f?.rev && !f.callada && (await decidirFotoPorPersona(c, x.media, staffId, "lifted", motivo))) { publicadas.push({ media: x.media, quien: f.subio }); continue; }
    await anotarVeredicto(c, { mediaId: x.media, sha: r.sha, uploader: f?.subio ?? f?.callada ?? null, capa: "persona", decision: destino === "bien" ? "publicar" : "rechazar", motivo: destino === "bien" ? null : "reglas", staffId });
  }
  const pub = new Set(publicadas.map((x) => x.media)), M = L.map((x) => x.media);
  await soltarPapeles(c, staffId, M);
  // La que se publicó cierra su apelación; las demás siguen su curso normal (seguirApelaciones).
  const apelaciones = await cerrarPorElCaso(c, M.filter((x) => pub.has(x)), staffId, "lifted", "La foto está bien.");
  return { retenciones: L.map((x) => x.retencion), medias: M, publicadas, apelaciones };
}
export async function despuesDeLevantar(x: Levantada): Promise<void> {
  for (const id of x.retenciones) await sacarCopiaLevantada(id).catch(() => console.error("[retencion] una copia levantada queda para el barrido"));
  for (const a of x.activos ?? []) await avisar(a.u, "drv_indep_activo", {}, { href: "/repartidor", unaVez: `indep-activo:revision-${a.caso}` }).catch(() => undefined);
  for (const p of x.publicadas) {
    await despuesDePersona(p.media).catch(() => undefined);
    if (p.quien) await avisar(p.quien, "foto_aprobada", {}, { href: `/cuenta/moderacion?k=media&id=${p.media}`, ref: ["media", p.media], sinSms: true }).catch(() => undefined);
  }
}
