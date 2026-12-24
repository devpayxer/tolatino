import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { db, tx } from "./db";
import { GRAVES, mensajeSubida, type MotivoRechazo } from "./fotos-decision";
import { deDonde, ultimaDecision, type DeDonde } from "./foto-propia";
import { borrarObjeto } from "./medios";
import { anotarVeredicto, guardarNoPublicada } from "./fotos-revision";
import { candadoRetencion, conservar, contenidoRetenido, esFotoRetenida } from "./retencion-legal";

/* Seguridad · S-47 · Toda foto que llega guarda la huella de su contenido (media.sha256) y pasa por aquí antes de anotarse: un contenido retenido por
   protección de menores se rechaza con la respuesta de cualquier foto rechazada y queda retenido otra vez, con quien lo subió. Las rutas de subida la usan
   (guardián retenidoSeConserva: toda ruta que anota una foto). */
export const huellaDe = (b: Buffer) => createHash("sha256").update(b).digest("hex");
/* Por qué no se acepta ese contenido: está retenido, o la última decisión del libro fue un rechazo grave (GRAVES). null = se acepta. */
async function rechazoGrave(sha: string): Promise<MotivoRechazo | null> {
  if (await contenidoRetenido(sha)) return "menores";
  const x = (await db().query<{ motivo: string | null }>(`select u.motivo from (${ultimaDecision("(select $1::text)", "motivo")}) u where (${ultimaDecision("(select $1::text)", "decision")}) = 'rechazar'`, [sha])).rows[0]?.motivo;
  return x && x !== "menores" && GRAVES.includes(x) ? (x as MotivoRechazo) : null;
}

/* El rechazo de una foto con ese contenido, o null si se acepta. Queda callada (guardarNoPublicada): su ruta contesta como a un archivo que no se pudo
   procesar y para la persona no hay nada más. `aLaVista`: solo la subida que sí rechaza fotos con su aviso (api/medios). El equipo tiene siempre su registro y
   su caso; de una misma cuenta y un mismo contenido, hasta TOPE_CALLADAS por hora (la respuesta no cambia). */
const TOPE_CALLADAS = 30;
export async function demasiadasCalladas(sha: string, quien: string, c: Pick<PoolClient, "query"> = db()): Promise<boolean> {
  return ((await c.query<{ n: number }>(`select count(*)::int as n from photo_reviews where sha256 = $1 and uploader_id = $2::uuid and decision = 'rechazar' and created_at > now() - interval '1 hour'`, [sha, quien])).rows[0]?.n ?? 0) >= TOPE_CALLADAS;
}
export async function rechazoPorHuella(x: { datos: Buffer; userId: string; ancho?: number; alto?: number; de?: DeDonde; sinC2?: boolean; aLaVista?: boolean }): Promise<{ id: string; mensaje: { es: string; en: string } } | null> {
  const sha = huellaDe(x.datos);
  const motivo = await rechazoGrave(sha);
  if (!motivo) return null;
  const d = { estado: "rechazada", capa: "memoria", motivo, puntaje: null } as const;
  if (!x.aLaVista && (await demasiadasCalladas(sha, x.userId))) return { id: randomUUID(), mensaje: mensajeSubida(d) };
  const id = randomUUID();
  await guardarNoPublicada({ r: { id, d, c2: null, modeloC1: null }, datos: x.datos, ancho: x.ancho ?? 1, alto: x.alto ?? 1, sha, userId: x.userId, sinC2: x.sinC2 ?? true, de: x.de ?? deDonde({}), callada: !x.aLaVista });
  return { id, mensaje: mensajeSubida(d) };
}
/* Lo que hace una ruta con su foto ya abierta: con su huella, si se puede guardar. Si ese contenido se retuvo entre medias (la base no la anota), lo mismo.
   `noSePudo` es la respuesta de esa ruta a una foto que no se pudo procesar: la única que da por contenido. */
export async function conHuella(x: { datos: Buffer; userId: string; de: DeDonde; noSePudo: () => Response }, guardar: (sha: string) => Promise<Response>): Promise<Response> {
  const no = async () => ((await rechazoPorHuella(x)) ? x.noSePudo() : null);
  const antes = await no();
  if (antes) return antes;
  try { return await guardar(huellaDe(x.datos)); } catch (e) {
    const r = esFotoRetenida(e) ? await no() : null;
    if (r) return r;
    throw e;
  }
}

/* Para un insert que no quedó: el archivo recién escrito sale y el error sigue su camino. */
export const soltar = (clave: string) => async (e: unknown): Promise<never> => {
  // borde: privado — lo recién subido en privado/ nunca se sirvió por /medios/.
  await borrarObjeto(clave).catch(() => undefined);
  throw e;
};

/* Quien publica o aprueba y la base (o aVisible) le dice que ese contenido está retenido: la foto queda rechazada y él lo contesta así. false = otro error. */
export async function quedoRetenida(e: unknown, mediaId: string | null): Promise<boolean> {
  if (!esFotoRetenida(e)) return false;
  if (mediaId) await pasarARetenida(mediaId);
  return true;
}
/* Una foto ya anotada que se iba a aprobar o publicar y cuyo contenido está retenido: queda rechazada como cualquier otra, con su retención y su copia. */
export async function pasarARetenida(mediaId: string): Promise<void> {
  await tx(async (c) => {
    await candadoRetencion(c, mediaId);
    const m = (await c.query<{ sha: string | null; subio: string | null }>(`select sha256 as sha, uploaded_by::text as subio from media where id = $1::uuid and purged_at is null for update`, [mediaId])).rows[0];
    if (!m) return;
    await anotarVeredicto(c, { mediaId, sha: m.sha, uploader: m.subio, capa: "memoria", decision: "rechazar", motivo: "menores" });
    await conservar(c, mediaId);
    await c.query(`update media set status = 'removed', removed_reason = case when owner_kind in ('chat', 'dm') then 'admin' else 'revision' end, removed_note = $2, removed_at = now(),
                          rev_at = now(), rev_capa = 'memoria', rev_motivo = 'reglas', rev_nota = $2, rev_siguiente = null where id = $1::uuid`, [mediaId, "No se publicó: no cumple las reglas de To'Latino."]);
  });
  await (await import("./retencion-decidir")).sacarDeLoPublico(mediaId).catch(() => console.error("[retencion] un archivo público queda para el barrido"));
}
