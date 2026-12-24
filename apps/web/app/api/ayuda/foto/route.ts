import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { guardarVariantesEn } from "@/lib/fotos-privadas";
import { guardarObjeto, mediosListos } from "@/lib/medios";
import { abrirImagenSubida } from "@/lib/formato-imagen";
import { conFotoSubida } from "@/lib/subida";
import { conTopeDeFotos, fotosEnLaHora, TOPE_FOTOS_HORA } from "@/lib/tope-fotos";
import { conHuella } from "@/lib/retencion-subida";
import { CAMPOS_DE, COL_DE, deDonde, valoresDe } from "@/lib/foto-propia";

/* Foto de una ayuda de Salud o Pro (factura, recibo, total por escrito). PRIVADA (§3 de fase4-salud-pro): se guarda bajo
   «privado/a/» (nginx nunca la sirve) y solo la ven quien la subió, el negocio de esa cita y el equipo de To'Latino, por
   /api/ayuda/foto/{id}. Se endereza, se reduce y se vuelve a codificar sin metadatos. Se borra 90 días después de cerrar. */
export const dynamic = "force-dynamic";
const MAX = 12 * 1024 * 1024;
const err = (status: number, es: string, en: string) => NextResponse.json({ ok: false, mensaje: { es, en } }, { status });
/* Lo que contesta esta ruta a una foto que no se pudo procesar. */
const noEsFoto = () => err(415, "Eso no parece una foto. Prueba con otra.", "That doesn’t look like a photo. Try another one.");

export async function POST(req: NextRequest) {
  if (!(await mismoOrigen())) return err(403, "No permitido.", "Not allowed.");
  const me = await yo();
  if (!me) return err(401, "Entra para subir la foto.", "Sign in to upload the photo.");
  if (!mediosListos()) return err(503, "Las fotos no están disponibles en este momento.", "Photos are not available right now.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX + 4096) return err(413, "La foto pesa demasiado (máximo 12 MB).", "The photo is too large (12 MB max).");
  // Su tope (20 por hora) cuenta solo las fotos de ESTA ruta (privado/a/): desde F3 las de destino privado de /api/medios también son private y
  // tienen el suyo (lib/fotos-revision.ts topeSubidas). 9w-12c · Contado en la base con candado (lib/tope-fotos.ts, el mismo de la foto del Mandao): aquí
  // solo se rechaza antes de abrir la foto; la cuenta que decide es la de conTopeDeFotos, al anotarla.
  const MUCHAS = () => err(429, "Subiste muchas fotos seguidas. Prueba en un rato.", "Too many photos in a row. Try again later.");
  if ((await fotosEnLaHora(me.id, "ayuda")) >= TOPE_FOTOS_HORA) return MUCHAS();
  // 22 nov · La foto llega al disco y se abre con turno (lib/subida.ts conFotoSubida: lugar antes de leer, turno para sharp; 503 si está lleno).
  return conFotoSubida(req, {
    tope: MAX, textos: CAMPOS_DE,
    grande: () => err(413, "La foto pesa demasiado (máximo 12 MB).", "The photo is too large (12 MB max)."),
    sinArchivo: () => err(400, "No llegó la foto.", "The photo did not arrive."),
  }, async (f) => {
    let img: Buffer;
    const ab = await abrirImagenSubida(f.ruta);
    if (!ab.ok) return err(415, ab.mensaje.es, ab.mensaje.en);
    try {
      img = await ab.img.rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    } catch {
      return noEsFoto();
    }
    // S-47 · Su huella queda en la fila; un contenido retenido se rechaza aquí.
    const de = deDonde(f.textos, "help");
    return conHuella({ datos: img, userId: me.id, de, noSePudo: noEsFoto }, async (sha) => {
      const id = randomUUID(), clave = `privado/a/${id}.jpg`;
      const anotada = await conTopeDeFotos(me.id, "ayuda", (c) => c.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, sha256, ${COL_DE}) values ($1, 'user', $2, $3, $4, 'visible', true, $5, $6, $7::uuid, $8, $9)`, [id, me.id, clave, me.id, sha, ...valoresDe(de)]));
      if (!anotada) return MUCHAS();
      try { await guardarObjeto(clave, img, "image/jpeg"); } catch (e) {
        await db().query(`update media set status = 'removed', removed_reason = 'subida_fallida', purged_at = now() where id = $1::uuid and status = 'visible'`, [id]).catch(() => undefined);
        throw e;
      }
      // F3b · Sus variantes (las miniaturas piden ?w=), al lado de la maestra y con el mismo permiso; un fallo no tumba la subida.
      await guardarVariantesEn(clave, img);
      return NextResponse.json({ ok: true, id, url: `/api/ayuda/foto/${id}` });
    });
  });
}
