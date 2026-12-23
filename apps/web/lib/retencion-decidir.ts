import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { cerrarPorElCaso, type ApelacionCerrada } from "./apelaciones";
import { avisar } from "./avisos";
import { anotarVeredicto, decidirFotoPorPersona, despuesDePersona, huella } from "./fotos-revision";
import { llaveDeUrl, moverAPrivada } from "./fotos-privadas";
import { copiaAparte, leerObjeto } from "./medios";
import { candadoRetencion, conservar, sacarCopiaLevantada } from "./retencion-legal";

/* Seguridad · S-47 · Lo que decide el equipo sobre lo retenido por protección de menores:
   - retener (quien ya puede decidir esa cola): la foto y todas las filas vivas de ese contenido o de esa dirección quedan quitadas, cada una con su veredicto
     (la base abre su retención y el caso) y con su copia aparte hecha antes de confirmar; el archivo público sale después (despuesDeRetener).
   - confirmar o levantar: solo un Admin (la base lo vuelve a exigir: retencion_confirmar, retencion_levantar).
   Quien la subió recibe el aviso de cualquier foto rechazada. Guardián retenidoSeConserva. */
const NOTA = "No se publicó: no cumple las reglas de To'Latino.";
const GENERICO = { es: "no cumple las reglas de To'Latino", en: "it doesn't follow To'Latino's rules" };
type FilaR = { id: string; url: string; status: string; razon: string | null; owner_kind: string; owner_id: string; subio: string | null; rev_llave: string | null; w: number | null; var_widths: number[] | null };
export type Retenida = Pick<FilaR, "id" | "owner_kind" | "subio"> & { seVeia: boolean };

const bytesDe = async (llaves: (string | null)[]): Promise<Buffer | null> => {
  for (const k of llaves) {
    if (!k) continue;
    try { return await leerObjeto(k); } catch (e) { if (!/^almacenamiento 404\b/.test(String((e as Error)?.message ?? e))) throw e; }
  }
  return null;
};

/* En la transacción de quien decide, con quién pide ya declarado (partesDelCaso). Con `retencion`, los bytes pueden salir de su copia aparte. */
export async function retenerFoto(c: PoolClient, staffId: string, mediaId: string, retencion: string | null = null): Promise<Retenida[]> {
  const m = (await c.query<{ url: string; rev: string | null; sha: string | null }>(`select url, rev_llave as rev, sha256 as sha from media where id = $1::uuid`, [mediaId])).rows[0];
  if (!m) return [];
  const datos = await bytesDe([m.rev, llaveDeUrl(m.url), retencion ? copiaAparte(retencion) : null]);
  if (!datos && !retencion) throw new Error("almacenamiento 404: la foto no está");
  const sha = m.sha ?? (datos ? huella(datos) : null);
  await candadoRetencion(c, mediaId, sha);
  // Las de ese contenido (por el libro, que tiene el índice) y las de esa dirección (la de su nombre y sus copias: media_url_ajena_idx).
  const ids = (await c.query<{ x: string }>(`select t.x::text as x from (select $1::uuid as x
        union select r.media_id from photo_reviews r where r.sha256 = $2::text
        union select x.id from media x where x.url = $3 and x.url like '/medios/%' and strpos(x.url, x.id::text) = 0
        union select x.id from media x where x.id = uuid_o_nulo(substring($3 from '^/medios/n/([0-9a-f-]{36})[.]jpg$')) and x.url = $3) t`, [mediaId, sha, m.url])).rows.map((r) => r.x);
  const filas = (await c.query<FilaR>(
    `select id::text, url, status, removed_reason as razon, owner_kind, owner_id, uploaded_by::text as subio, rev_llave, w, var_widths from media
      where purged_at is null and id = any ($1::uuid[]) order by media.id for update`, [ids])).rows;
  const out: Retenida[] = [];
  for (const f of filas) {
    const seVeia = f.status === "visible" || f.status === "review";
    await anotarVeredicto(c, { mediaId: f.id, sha, uploader: f.subio, capa: "persona", decision: "rechazar", motivo: "menores", staffId });
    await conservar(c, f.id, { datos: datos ?? undefined, exigir: !retencion });
    // También la que ya había quitado el equipo: nadie la devuelve por «Restaurar» ni por su apelación (devolverQuitada pide 'admin').
    if (seVeia || f.razon === "admin") await c.query(
      `update media set status = 'removed', removed_reason = case when owner_kind in ('chat', 'dm') then 'admin' else 'revision' end, removed_note = $2, removed_by = $3::uuid, removed_at = now(),
              rev_at = now(), rev_capa = 'persona', rev_motivo = 'reglas', rev_nota = $2, rev_siguiente = null where id = $1::uuid`, [f.id, NOTA, staffId]);
    out.push({ id: f.id, owner_kind: f.owner_kind, subio: f.subio, seVeia });
  }
  const quitadas = filas.map((f) => f.id), negocios = [...new Set(filas.filter((f) => f.owner_kind === "business").map((f) => f.owner_id))];
  await c.query(`update photo_reports set status = 'removed', decided_by = $2::uuid, decided_at = now(), decision_reason = $3 where media_id = any($1::uuid[]) and status = 'open'`, [quitadas, staffId, NOTA]);
  if (negocios.length) await c.query(
    `update business_stats_cache s set photo_count = (select count(*) from media where owner_kind = 'business' and owner_id = s.business_id and status = 'visible'), updated_at = now()
      where s.business_id = any($1::text[])`, [negocios]);
  return out;
}

/* Después de confirmar: lo público sale (maestra, variantes y borde: moverAPrivada; lo que falle lo repite el barrido) y el aviso de siempre. Nunca lanza. */
export async function despuesDeRetener(R: Retenida[]): Promise<void> {
  if (!R.length) return;
  const F = (await qAcceso<FilaR>({ sistema: "retencion" }, `select id::text, url, status, w, var_widths from media where id = any($1::uuid[]) and status = 'removed' and rev_llave is null
      and not private and purged_at is null and url like '/medios/n/%'`, [R.map((x) => x.id)]).catch(() => ({ rows: [] as FilaR[] }))).rows;
  for (const f of F) await moverAPrivada(f).catch(() => console.error("[retencion] un archivo público queda para el barrido"));
  for (const x of R) {
    if (!x.seVeia || !x.subio) continue;
    if (x.owner_kind === "chat" || x.owner_kind === "dm") await avisar(x.subio, "mod_hide", { tipo: { es: "foto", en: "photo" }, motivo: GENERICO }).catch(() => undefined);
    else await avisar(x.subio, "foto_rechazada", { motivo: GENERICO }, { href: `/cuenta/moderacion?k=media&id=${x.id}`, ref: ["media", x.id], sinSms: true }).catch(() => undefined);
  }
}

/* ── El caso del Admin ── */
export type CasoLegal = { id: string; estado: "sin_confirmar" | "confirmada" | "levantada"; origen: "modelo" | "equipo"; puesta: string; copiada: boolean; sinArchivo: boolean; datos: boolean; donde: string; subio: string | null; quien: string | null; cuentas: number; filas: number };
export async function casoLegal(staffId: string, id: string): Promise<CasoLegal | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  return (await qAcceso<CasoLegal>({ equipo: staffId },
    `select r.id::text, r.estado, r.origen, to_char(r.puesta_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as puesta, r.copiada_at is not null as copiada, r.sin_archivo_at is not null as "sinArchivo",
            r.datos_cifrados is not null as datos, r.owner_kind as donde, r.quien_subio::text as subio,
            (select nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') from users u where u.id = r.quien_subio) as quien,
            (select count(distinct o.quien_subio)::int from retencion_legal o where o.id = r.id or (o.sha256 = r.sha256 and o.estado <> 'levantada')) as cuentas,
            (select count(*)::int from retencion_legal o where o.id = r.id or (o.sha256 = r.sha256 and o.estado <> 'levantada')) as filas
       from retencion_legal r where r.id = $1::uuid`, [id])).rows[0] ?? null;
}
const mediaDe = async (c: PoolClient, id: string) => (await c.query<{ media: string; sha: string | null }>(`select media_id::text as media, sha256 as sha from retencion_legal where id = $1::uuid and estado = 'sin_confirmar'`, [id])).rows[0];
export async function confirmarRetencion(c: PoolClient, staffId: string, id: string): Promise<{ retenidas: Retenida[]; apelaciones: ApelacionCerrada[] } | null> {
  await ponerAcceso(c, { equipo: staffId });
  const r = await mediaDe(c, id);
  if (!r) return null;
  // Primero, toda fila viva de ese contenido; después se confirman todas juntas.
  const R = await retenerFoto(c, staffId, r.media, id);
  const M = (await c.query<{ m: string }>(`select x::text as m from retencion_confirmar($1::uuid, $2::uuid) x`, [id, staffId])).rows.map((x) => x.m);
  return { retenidas: R, apelaciones: await cerrarPorElCaso(c, M, staffId, "upheld", NOTA) };
}

/* Levantarla: se vacían los datos (la base), sale su copia (después de confirmar), y queda lo que dijo una persona de ese contenido: «bien» (puede volver)
   o «regla» (rompe otra: sigue rechazada). */
export type Levantada = { retenciones: string[]; publicadas: { media: string; quien: string | null }[]; apelaciones: ApelacionCerrada[] };
export async function levantarRetencion(c: PoolClient, staffId: string, id: string, motivo: string, destino: "bien" | "regla"): Promise<Levantada | null> {
  await ponerAcceso(c, { equipo: staffId });
  const r = await mediaDe(c, id);
  if (!r) return null;
  await candadoRetencion(c, r.media, r.sha);
  const L = (await c.query<{ retencion: string; media: string }>(`select retencion::text, media::text from retencion_levantar($1::uuid, $2::uuid, $3::text) l order by l.media`, [id, staffId, motivo.slice(0, 500)])).rows;
  const publicadas: Levantada["publicadas"] = [];
  for (const x of L) {
    const f = (await c.query<{ subio: string | null; rev: boolean }>(`select uploaded_by::text as subio, rev_llave is not null and purged_at is null as rev from media where id = $1::uuid`, [x.media])).rows[0];
    if (destino === "bien" && f?.rev && (await decidirFotoPorPersona(c, x.media, staffId, "lifted", motivo))) { publicadas.push({ media: x.media, quien: f.subio }); continue; }
    await anotarVeredicto(c, { mediaId: x.media, sha: r.sha, uploader: f?.subio ?? null, capa: "persona", decision: destino === "bien" ? "publicar" : "rechazar", motivo: destino === "bien" ? null : "reglas", staffId });
  }
  const pub = new Set(publicadas.map((x) => x.media)), M = L.map((x) => x.media);
  const apelaciones = [...(await cerrarPorElCaso(c, M.filter((x) => pub.has(x)), staffId, "lifted", "La foto está bien.")), ...(await cerrarPorElCaso(c, M.filter((x) => !pub.has(x)), staffId, "upheld", NOTA))];
  return { retenciones: L.map((x) => x.retencion), publicadas, apelaciones };
}
export async function despuesDeLevantar(x: Levantada): Promise<void> {
  for (const id of x.retenciones) await sacarCopiaLevantada(id).catch(() => console.error("[retencion] una copia levantada queda para el barrido"));
  for (const p of x.publicadas) {
    await despuesDePersona(p.media).catch(() => undefined);
    if (p.quien) await avisar(p.quien, "foto_aprobada", {}, { href: `/cuenta/moderacion?k=media&id=${p.media}`, ref: ["media", p.media], sinSms: true }).catch(() => undefined);
  }
}
