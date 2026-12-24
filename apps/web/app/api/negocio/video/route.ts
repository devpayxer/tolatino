import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { mismoOrigen } from "@/lib/cuenta";
import { db, tx } from "@/lib/db";
import { valor } from "@/lib/config";
import { guardarArchivo, guardarObjeto, mediosListos, urlPublica } from "@/lib/medios";
import { claveOriginal } from "@/lib/video-archivo";
import { LIMITE_PIXELES } from "@/lib/formato-imagen";
import { recibirArchivo } from "@/lib/subida";
import { accesoPanel } from "@/lib/panel";
import { borrarCarpetaSubida, carpetaSubida, procesarVideo, turnoVideo, videoListo } from "@/lib/video-negocio";
import { rechazoPorHuella } from "@/lib/retencion-subida";
import { candadosVideo, conDetalle, retenerResubido, videoNoSeAcepta } from "@/lib/retencion-video";

/* C-001 · Subir el video de presentación (Panel › Tu página › Fotos · «Video de presentación · Pro»). Solo un miembro con acceso a «Tu
   página» de un negocio Pro, desde el mismo sitio. El servidor decide todo: el servicio propio (ffmpeg) lo recorta a video_max_s segundos,
   lo deja en 720p sin metadatos y saca la portada; si no es un video, no entra. Queda EN REVISIÓN (cola «Medios» del Super Admin): el que
   ya estaba aprobado sigue en la página hasta que este se apruebe. El archivo que llegó nunca se guarda (solo su huella).
   Seguridad · S-47 · El video procesado y su portada se guardan SOLO en su sitio privado (privado/v/); en su dirección pública los pone y los saca
   lib/video-archivo.ts, mientras se ven en la página. La respuesta no trae ninguna dirección. Hasta 95 MB (Cloudflare gratis corta en 100 MB; nginx abre solo esta ruta, con 96m).
   9t · Medios en flujo: el video NUNCA está entero en la memoria de la app. Llega por partes al disco (lib/subida.ts recibirArchivo, con el tope
   aplicado mientras llega), va por partes al servicio y su resultado vuelve por partes al disco y de ahí al almacén (guardarArchivo); la carpeta
   temporal se borra pase lo que pase (finally). Y hay cupo de videos a la vez (lib/video-negocio.ts turnoVideo: por proceso y entre procesos):
   con el cupo lleno, 503 + Retry-After antes de leer el cuerpo. Medida: scripts/carga/memoria-medios.mjs. Guardián mediosEnFlujo. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;
const MAX = 95 * 1024 * 1024;
const err = (status: number, es: string, en: string) => NextResponse.json({ ok: false, mensaje: { es, en } }, { status });
/* Lo que contesta esta ruta a un video que no se pudo procesar. */
const noEsVideo = () => err(415, "Eso no parece un video. Prueba con otro.", "That doesn’t look like a video. Try another one.");
const ocupado = () => NextResponse.json({ ok: false, mensaje: { es: "Estamos preparando otros videos en este momento. Prueba en un momento.", en: "We are processing other videos right now. Try again in a moment." } },
  { status: 503, headers: { "Retry-After": "30" } });

export async function POST(req: NextRequest) {
  if (!(await mismoOrigen())) return err(403, "No permitido.", "Not allowed.");
  const negocio = req.nextUrl.searchParams.get("negocio") ?? "";
  const a = await accesoPanel(negocio, "page");
  if (!a) return err(403, "No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
  const plan = (await db().query<{ plan: string }>(`select plan from business_stats_cache where business_id = $1`, [a.negocio.id])).rows[0]?.plan ?? "free";
  if (plan !== "pro") return err(403, "El video de presentación no está en tu plan.", "The intro video is not in your plan.");
  if (!mediosListos() || !videoListo()) return err(503, "Subir videos no está disponible en este momento. Prueba en un rato.", "Video upload isn’t available right now. Try again later.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX + 64 * 1024) return err(413, "El video pesa demasiado (máximo 95 MB).", "The video is too large (95 MB max).");
  // Tope: 10 videos por negocio al día (el servicio de video es caro de correr).
  const n = (await db().query<{ n: number }>(`select count(*)::int as n from business_videos where business_id = $1 and created_at > now() - interval '1 day'`, [a.negocio.id])).rows[0]?.n ?? 0;
  if (n >= 10) return err(429, "Subiste muchos videos hoy. Prueba mañana.", "You uploaded many videos today. Try again tomorrow.");
  // Cupo de videos a la vez (por proceso y entre procesos), ANTES de leer el cuerpo. Desde aquí, todo sale por el finally: la carpeta
  // temporal se borra y el turno se suelta también si algo falla.
  const turno = await turnoVideo();
  if (!turno) return ocupado();
  let dir = "";
  try {
    dir = await carpetaSubida();
    const rec = await recibirArchivo(req, { campo: "video", tope: MAX, ruta: join(dir, "entrada"), huella: true });
    if (!rec.ok && rec.motivo === "grande") return err(413, "El video pesa demasiado (máximo 95 MB).", "The video is too large (95 MB max).");
    if (!rec.ok) return err(400, "No llegó el video.", "The video did not arrive.");
    const p = await procesarVideo({ ruta: join(dir, "entrada"), bytes: rec.bytes }, await valor("video_max_s"), dir);
    if (!p.ok) {
      if (p.error === "no_es_video") return noEsVideo();
      if (p.error === "muy_grande") return err(413, "El video pesa demasiado (máximo 95 MB).", "The video is too large (95 MB max).");
      return err(503, "No pudimos procesar el video. Prueba otra vez en un rato.", "We couldn’t process the video. Try again in a while.");
    }
    // La portada pasa por sharp como cualquier foto (JPEG limpio, sin metadatos, 1280 px como mucho).
    const portada = await sharp(p.portada, { limitInputPixels: LIMITE_PIXELES }).rotate().resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    // S-47 · Por sus huellas (el archivo como llegó, el MP4 y la portada): lo que no se acepta contesta lo mismo que un archivo que no es un video.
    const shaPortada = createHash("sha256").update(portada).digest("hex"), huellas = [rec.sha256!, p.mp4.sha256, ...((await conDetalle(portada)) ? [shaPortada] : [])];
    const noEntra = async (motivo: string, uuid?: string) => {
      if (motivo === "menores") await retenerResubido({ ruta: p.mp4.ruta, huellas, mp4: p.mp4.sha256, userId: a.yo.id, negocio: a.negocio.id, uuid });
      return noEsVideo();
    };
    const antes = await videoNoSeAcepta(huellas);
    if (antes) return await noEntra(antes);
    // La portada, además, como toda foto.
    if (await rechazoPorHuella({ datos: portada, userId: a.yo.id })) return noEsVideo();
    const id = randomUUID(), cv = claveOriginal(id, "mp4"), cp = claveOriginal(id, "jpg");
    await guardarArchivo(cv, p.mp4.ruta, "video/mp4", p.mp4.sha256);
    await guardarObjeto(cp, portada, "image/jpeg");
    const fila = await tx(async (c): Promise<{ id: string } | { no: string }> => {
      // Con el candado de su contenido se vuelve a mirar: pudo retenerse mientras este subía.
      await candadosVideo(c, huellas);
      const ahora = await videoNoSeAcepta(huellas, c);
      if (ahora) return { no: ahora };
      // El que estaba en revisión queda reemplazado por este (uno en revisión a la vez); su caso en la cola se cierra solo.
      const viejos = (await c.query<{ id: string }>(`update business_videos set status = 'reemplazado', ended_at = now() where business_id = $1 and status = 'revision' returning id::text`, [a.negocio.id])).rows;
      for (const v of viejos) {
        await c.query(`update queue_items set status = 'decided', decision = 'reemplazado', reason = 'El negocio subió otro video.', decided_at = now() where queue = 'medios' and subject_kind = 'business_video' and subject_id = $1 and status = 'open'`, [v.id]);
      }
      const r = (await c.query<{ id: string }>(
        `insert into business_videos (business_id, city_id, url, poster_url, seconds, width, height, bytes, uploaded_by, sha_origen, sha_mp4, sha_portada, privado_at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now()) returning id::text`,
        [a.negocio.id, a.negocio.city_id, urlPublica(`v/${id}.mp4`), urlPublica(`v/${id}.jpg`), p.segundos, p.ancho, p.alto, p.mp4.bytes, a.yo.id, rec.sha256, p.mp4.sha256, shaPortada])).rows[0]!;
      await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('medios', 'business_video', $1, $2, $3)`, [r.id, a.negocio.id, a.negocio.city_id]);
      await c.query(
        `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'negocio.video.subir', 'business', $2, $3, null, $4::jsonb)`,
        [a.yo.id, a.negocio.id, a.negocio.city_id, JSON.stringify({ video: r.id, segundos: p.segundos })]);
      return r;
    });
    if ("no" in fila) return await noEntra(fila.no, id);
    return NextResponse.json({ ok: true, id: fila.id, segundos: p.segundos });
  } finally {
    if (dir) await borrarCarpetaSubida(dir);
    await turno();
  }
}
