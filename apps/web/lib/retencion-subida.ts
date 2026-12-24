import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { tx } from "./db";
import { mensajeSubida } from "./fotos-decision";
import { deDonde, type DeDonde } from "./foto-propia";
import { borrarObjeto } from "./medios";
import { anotarVeredicto, guardarNoPublicada } from "./fotos-revision";
import { candadoRetencion, conservar, contenidoRetenido, esFotoRetenida } from "./retencion-legal";

/* Seguridad · S-47 · Toda foto que llega guarda la huella de su contenido (media.sha256) y pasa por aquí antes de anotarse: un contenido retenido por
   protección de menores se rechaza con la respuesta de cualquier foto rechazada y queda retenido otra vez, con quien lo subió. Las rutas de subida la usan
   (guardián retenidoSeConserva: toda ruta que anota una foto). */
export const huellaDe = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const RECHAZO = { estado: "rechazada", capa: "memoria", motivo: "menores", puntaje: null } as const;

/* El rechazo de una foto con ese contenido, o null si no está retenido. */
export async function rechazoPorHuella(x: { datos: Buffer; userId: string; ancho?: number; alto?: number; de?: DeDonde }): Promise<{ id: string; mensaje: { es: string; en: string } } | null> {
  const sha = huellaDe(x.datos);
  if (!(await contenidoRetenido(sha))) return null;
  const id = randomUUID();
  await guardarNoPublicada({ r: { id, d: RECHAZO, c2: null, modeloC1: null }, datos: x.datos, ancho: x.ancho ?? 1, alto: x.alto ?? 1, sha, userId: x.userId, sinC2: true, de: x.de ?? deDonde({}) });
  return { id, mensaje: mensajeSubida(RECHAZO) };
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
