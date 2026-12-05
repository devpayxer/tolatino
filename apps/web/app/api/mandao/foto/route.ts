import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { guardarVariantesEn } from "@/lib/fotos-privadas";
import { guardarObjeto, mediosListos } from "@/lib/medios";
import { conFotoSubida } from "@/lib/subida";
import { entregarPrivado } from "@/lib/entrega-privada";
import { fotoRecogidaClave } from "@/lib/mandao-cliente";

/* 9w-11 · La foto al recoger de un tramo de TU Mandao (seguimiento). El servidor (mandao-cliente › fotoRecogidaClave) dice la llave y solo si el Mandao es de
   quien la pide; a cualquier otra persona, o si no existe: el MISMO 404 (no se dice si existe). Nunca se guarda (private, no-store). */
export const dynamic = "force-dynamic";
const no = () => new NextResponse(null, { status: 404, headers: { "cache-control": "private, no-store" } });
export async function GET(req: NextRequest) {
  const me = await yo();
  const numero = String(req.nextUrl.searchParams.get("numero") ?? ""), seq = Number(req.nextUrl.searchParams.get("tramo") ?? "");
  if (!me || !/^MD-\d{1,12}$/.test(numero) || !Number.isInteger(seq) || seq < 1 || seq > 2) return no();
  const llave = await fotoRecogidaClave(me.id, numero, seq);
  const ok = !!llave;
  if (!ok) return no();
  const ver = undefined; // (quien pide no deja renglón de auditoría: es su propio Mandao)
  const cab = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline" };
  const llaves = [{ clave: llave, tipo: "image/jpeg" }];
  return entregarPrivado(req, llaves, cab, no, ver).catch(() => no());
}

/* La foto de lo que MANDAS (paso «qué» de «Mandar algo», sale de tu casa): privada (privado/e/, la base lo exige: shipments_antes), de quien pide. Se endereza,
   se reduce y se recodifica sin metadatos (sin GPS). Va ANTES de que exista el Mandao: queda como dueña «mandao» hasta que el envío la toma. */
const MAX = 12 * 1024 * 1024;
const err = (status: number, es: string, en: string) => NextResponse.json({ ok: false, mensaje: { es, en } }, { status });
export async function POST(req: NextRequest) {
  if (!(await mismoOrigen())) return err(403, "No permitido.", "Not allowed.");
  const me = await yo();
  if (!me) return err(401, "Entra para subir la foto.", "Sign in to upload the photo.");
  if (!mediosListos()) return err(503, "Las fotos no están disponibles en este momento.", "Photos are not available right now.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX + 4096) return err(413, "La foto pesa demasiado (máximo 12 MB).", "The photo is too large (12 MB max).");
  const n = (await db().query<{ n: number }>(`select count(*)::int as n from media where uploaded_by = $1 and owner_kind = 'delivery' and owner_id = 'mandao' and created_at > now() - interval '1 hour'`, [me.id])).rows[0]?.n ?? 0;
  if (n >= 20) return err(429, "Subiste muchas fotos seguidas. Prueba en un rato.", "Too many photos in a row. Try again later.");
  return conFotoSubida(req, {
    tope: MAX,
    grande: () => err(413, "La foto pesa demasiado (máximo 12 MB).", "The photo is too large (12 MB max)."),
    sinArchivo: () => err(400, "No llegó la foto.", "The photo did not arrive."),
    // El tipo que declara el navegador, antes de abrirla (como Mensajes); sharp después es la prueba real (lo que no decodifica como imagen no pasa).
    antes: async (f) => (f.tipo && !/^image\//.test(f.tipo) ? err(415, "Eso no parece una foto. Prueba con otra.", "That doesn’t look like a photo. Try another one.") : null),
  }, async (f) => {
    let img: Buffer;
    try {
      img = await sharp(f.ruta, { limitInputPixels: 50_000_000 }).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    } catch {
      return err(415, "Eso no parece una foto. Prueba con otra.", "That doesn’t look like a photo. Try another one.");
    }
    const id = randomUUID(), clave = `privado/e/${id}.jpg`;
    await guardarObjeto(clave, img, "image/jpeg");
    await db().query(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values ($1, 'delivery', 'mandao', $2, $3, 'visible', true)`, [id, clave, me.id]);
    await guardarVariantesEn(clave, img);
    return NextResponse.json({ ok: true, id });
  });
}
