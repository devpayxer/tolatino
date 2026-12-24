import { segundaEtapaAbierta } from "@/lib/reparto-etapa";
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { guardarVariantesEn } from "@/lib/fotos-privadas";
import { guardarObjeto, mediosListos } from "@/lib/medios";
import { abrirImagenSubida } from "@/lib/formato-imagen";
import { conFotoSubida } from "@/lib/subida";
import { entregarPrivado } from "@/lib/entrega-privada";
import { fotoRecogidaClave } from "@/lib/mandao-cliente";
import { fotoRetenida } from "@/lib/retencion-legal";
import { conTopeDeFotos, fotosEnLaHora, TOPE_FOTOS_HORA } from "@/lib/tope-fotos";
import { ubicacion } from "@/lib/ubicacion";
import { conHuella } from "@/lib/retencion-subida";
import { CAMPOS_DE, COL_DE, deDonde, valoresDe } from "@/lib/foto-propia";

/* 9w-11 · La foto al recoger de un tramo de TU Mandao (seguimiento). El servidor (mandao-cliente › fotoRecogidaClave) dice la llave y solo si el Mandao es de
   quien la pide; a cualquier otra persona, o si no existe: el MISMO 404 (no se dice si existe). Nunca se guarda (private, no-store). */
export const dynamic = "force-dynamic";
const no = () => new NextResponse(null, { status: 404, headers: { "cache-control": "private, no-store" } });
export async function GET(req: NextRequest) {
  if (!(await segundaEtapaAbierta())) return no(); // 9dd-5 · segunda etapa
  const me = await yo();
  const numero = String(req.nextUrl.searchParams.get("numero") ?? ""), seq = Number(req.nextUrl.searchParams.get("tramo") ?? "");
  if (!me || !/^MD-\d{1,12}$/.test(numero) || !Number.isInteger(seq) || seq < 1 || seq > 2) return no();
  const llave = await fotoRecogidaClave(me.id, numero, seq);
  const ok = !!llave;
  if (!ok) return no();
  if (await fotoRetenida(llave)) return no(); // S-47 · lo retenido no se entrega a nadie por aquí, tampoco a quien la subió
  const ver = undefined; // (quien pide no deja renglón de auditoría: es su propio Mandao)
  const cab = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline" };
  const llaves = [{ clave: llave, tipo: "image/jpeg" }];
  return entregarPrivado(req, llaves, cab, no, ver).catch(() => no());
}

/* La foto de lo que MANDAS (paso «qué» de «Mandar algo», sale de tu casa): privada (privado/e/, la base lo exige: shipments_antes), de quien pide. Se endereza,
   se reduce y se recodifica sin metadatos (sin GPS). Va ANTES de que exista el Mandao: queda como dueña «mandao» hasta que el envío la toma; al pedir,
   lib/mandao-cliente.ts la ata a la operación (owner_id) y se purga como las fotos de entrega (repartidor-barrido.ts › purgarFotosEntrega); la que nunca
   llegó a un Mandao la purga el barrido del Mandao (lib/mandao-barrido.ts › purgarFotosSinMandao). 9w-12c · El tope de 20 por hora se cuenta en la base
   con candado (lib/tope-fotos.ts): la fila se anota dentro de conTopeDeFotos y, si el almacén falla después, queda quitada (nada se borra). */
const MAX = 12 * 1024 * 1024;
const err = (status: number, es: string, en: string) => NextResponse.json({ ok: false, mensaje: { es, en } }, { status });
/* Lo que contesta esta ruta a una foto que no se pudo procesar. */
const noEsFoto = () => err(415, "Eso no parece una foto. Prueba con otra.", "That doesn’t look like a photo. Try another one.");
export async function POST(req: NextRequest) {
  if (!(await mismoOrigen())) return err(403, "No permitido.", "Not allowed.");
  const me = await yo();
  if (!me) return err(401, "Entra para subir la foto.", "Sign in to upload the photo.");
  if (!(await segundaEtapaAbierta())) return err(403, "Mandao llega pronto. Todavía no está disponible.", "Mandao is coming soon. It is not available yet."); // 9dd-5 · segunda etapa
  if (!mediosListos()) return err(503, "Las fotos no están disponibles en este momento.", "Photos are not available right now.");
  // 9w-12k3 (C-12) · Solo se sube la foto de un Mandao donde el Mandao está encendido: la ciudad es la de quien pide (la misma con la que se arma el pedido,
  // app/(app)/mandao/acciones.ts › borrador) y la base la mira con el interruptor por ciudad (flag_en_ciudad). Apagado: nada se lee ni se guarda.
  const ciudad = (await ubicacion(me)).c.id;
  const on = (await db().query<{ on: boolean }>(`select flag_en_ciudad('reparto.mandao', $1) as on`, [ciudad])).rows[0]?.on === true;
  if (!on) return err(403, "El Mandao no está disponible en tu ciudad por ahora.", "Mandao is not available in your city right now.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX + 4096) return err(413, "La foto pesa demasiado (máximo 12 MB).", "The photo is too large (12 MB max).");
  const MUCHAS = () => err(429, "Subiste muchas fotos seguidas. Prueba en un rato.", "Too many photos in a row. Try again later.");
  if ((await fotosEnLaHora(me.id, "mandao")) >= TOPE_FOTOS_HORA) return MUCHAS();
  return conFotoSubida(req, {
    tope: MAX, textos: CAMPOS_DE,
    grande: () => err(413, "La foto pesa demasiado (máximo 12 MB).", "The photo is too large (12 MB max)."),
    sinArchivo: () => err(400, "No llegó la foto.", "The photo did not arrive."),
    // El tipo que declara el navegador, antes de abrirla (como Mensajes); sharp después es la prueba real (lo que no decodifica como imagen no pasa).
    antes: async (f) => (f.tipo && !/^image\//.test(f.tipo) ? noEsFoto() : null),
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
      const anotada = await conTopeDeFotos(me.id, "mandao", (c) => c.query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, sha256, ${COL_DE}) values ($1, 'delivery', 'mandao', $2, $3, 'visible', true, $4, $5, $6::uuid, $7, $8)`, [id, clave, me.id, sha, ...valoresDe(de)]));
      if (!anotada) return MUCHAS();
      try { await guardarObjeto(clave, img, "image/jpeg"); } catch (e) {
        await db().query(`update media set status = 'removed', removed_reason = 'subida_fallida', purged_at = now() where id = $1::uuid and status = 'visible'`, [id]).catch(() => undefined);
        throw e;
      }
      await guardarVariantesEn(clave, img);
      return NextResponse.json({ ok: true, id });
    });
  });
}
