import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { guardarVariantesEn } from "@/lib/fotos-privadas";
import { guardarObjeto, mediosListos } from "@/lib/medios";
import { abrirImagenSubida } from "@/lib/formato-imagen";
import { conFotoSubida } from "@/lib/subida";
import { NUM_REPARTO, repartoSql } from "@/lib/reparto-comun";
import { conTopeDeFotos, fotosEnLaHora, TOPE_FOTOS } from "@/lib/tope-fotos";
import { conHuella } from "@/lib/retencion-subida";
import { CAMPOS_DE, COL_DE, deDonde, valoresDe } from "@/lib/foto-propia";

/* 9n · La foto de la entrega (prueba de entrega; fase9 §6 #21). PRIVADA: se guarda bajo «privado/e/» (nginx nunca la sirve), dueña la entrega
   (media.owner_kind 'delivery', owner_id = la operación). Solo la sube el repartidor ASIGNADO a un delivery ACTIVO (?numero=…); se endereza, se
   reduce y se vuelve a codificar sin metadatos (sin GPS de la foto). La ven el cliente de ese pedido, el negocio y el equipo de To'Latino por
   /api/entrega/foto/{id} (auditado). Se borra a los `entrega_foto_dias` (Configuración › Repartidor) salvo con una disputa abierta. */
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
  // 9w-7 · O la foto de un viaje (?viaje=): el tramo en curso de quien sube; dueña la operación del envío (la base exige que la foto sea de ESE envío, tomada en
  // este viaje y una sola vez: delivery_leg_proofs_antes). El tramo ya entregado no recibe fotos nuevas. 9w-7b (M3) · Solo en un paso que lleva foto (en la
  // recogida, en la puerta, al devolver) y si ese paso todavía no tiene la suya: nada de fotos privadas huérfanas.
  const viaje = String(req.nextUrl.searchParams.get("viaje") ?? "");
  const numero = String(req.nextUrl.searchParams.get("numero") ?? "");
  let o: { id: string } | undefined;
  if (viaje) {
    if (!/^\d{1,18}$/.test(viaje)) return err(400, "Ese viaje no existe.", "That trip does not exist.");
    const t = (await db().query<{ id: string; ya: boolean }>(
      `select l.operation_id::text as id, exists (select 1 from delivery_leg_proofs p where p.leg_id = l.id and p.driver_id = l.driver_id
                and p.kind = case l.status when 'at_pickup' then 'recogida' when 'returning' then 'devuelto' else 'puerta' end) as ya
         from delivery_legs l join delivery_drivers d on d.id = l.driver_id
        where l.id = $1::bigint and d.user_id = $2 and d.status = 'active'
          and (l.status in ('at_pickup', 'returning') or (l.status = 'at_dropoff' and l.delivery_mode = 'door'))`, [viaje, me.id])).rows[0];
    if (!t) return err(404, "Este viaje ya no es tuyo o este paso no lleva foto.", "This trip is no longer yours or this step takes no photo.");
    if (t.ya) return err(409, "Ya quedó la foto de este paso: esa es la que vale.", "The photo for this step is already in: that one counts.");
    o = { id: t.id };
  } else {
    if (!NUM_REPARTO.test(numero)) return err(400, "Ese pedido no existe.", "That order does not exist.");
    o = (await db().query<{ id: string }>(
      `select o.id::text from operations o join delivery_drivers d on d.id = o.driver_id
        where o.number = $1 and d.user_id = $2 and d.status = 'active' and ${repartoSql("o")} and o.status = 'confirmed'`, [numero, me.id])).rows[0];
    if (!o) return err(404, "Este pedido ya no es tuyo.", "This order is no longer yours.");
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX + 4096) return err(413, "La foto pesa demasiado (máximo 12 MB).", "The photo is too large (12 MB max).");
  // 9w-12k3 (C-11) · El tope de 30 por hora se cuenta en la base con candado (lib/tope-fotos.ts): esta cuenta solo rechaza ANTES de abrir la foto (barato);
  // la que decide es la de conTopeDeFotos, al anotar la fila (antes, contar y anotar eran dos pasos: dos subidas a la vez pasaban las dos).
  const MUCHAS = () => err(429, "Subiste muchas fotos seguidas. Prueba en un rato.", "Too many photos in a row. Try again later.");
  if ((await fotosEnLaHora(me.id, "entrega")) >= TOPE_FOTOS.entrega) return MUCHAS();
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
    const de = deDonde(f.textos, "delivery");
    return conHuella({ datos: img, userId: me.id, de, noSePudo: noEsFoto }, async (sha) => {
      const id = randomUUID(), clave = `privado/e/${id}.jpg`;
      const anotada = await conTopeDeFotos(me.id, "entrega", (c) => c.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, sha256, ${COL_DE}) values ($1, 'delivery', $2, $3, $4, 'visible', true, $5, $6, $7::uuid, $8, $9)`, [id, o!.id, clave, me.id, sha, ...valoresDe(de)]));
      if (!anotada) return MUCHAS();
      // Si el almacén falla después de anotar, la fila queda quitada (nada se borra), como en la foto del Mandao.
      try { await guardarObjeto(clave, img, "image/jpeg"); } catch (e) {
        await db().query(`update media set status = 'removed', removed_reason = 'subida_fallida', purged_at = now() where id = $1::uuid and status = 'visible'`, [id]).catch(() => undefined);
        throw e;
      }
      // F3b · Sus variantes, al lado de la maestra y con el mismo permiso; un fallo no tumba la subida.
      await guardarVariantesEn(clave, img);
      return NextResponse.json({ ok: true, id });
    });
  });
}
