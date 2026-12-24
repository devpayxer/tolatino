import { NextResponse, type NextRequest } from "next/server";
import { cartaOn, guardarFotoCarta } from "@/lib/carta-foto";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { abrirImagenSubida } from "@/lib/formato-imagen";
import { canonica } from "@/lib/huella-foto";
import { mediosListos } from "@/lib/medios";
import { reglasMod } from "@/lib/moderacion";
import { revisarImagen } from "@/lib/moderacion-img";
import { editorDe } from "@/lib/modulos-editor";
import { accesoPanel } from "@/lib/panel";
import { deDonde } from "@/lib/foto-propia";
import { conHuella } from "@/lib/retencion-subida";
import { conFotoSubida } from "@/lib/subida";
import { dentroDelTope } from "@/lib/topes";

/* C-6, pieza 8 · Una foto de la carta de un negocio (?negocio=…), para leerla. Solo quien edita «Lo que vendes» de ESE negocio, con carta_foto encendido en su ciudad. Todo lo que
   decide se mira ANTES de leer el cuerpo. La foto se endereza, se reduce a 1568 px (lo que mira el modelo) y se rehace sin metadatos (sin GPS); queda en privado/carta/, fuera de media:
   ni galería ni revisión pública. Antes de guardarla la mira el modelo propio (el de las fotos de Mensajes): marcada, o si no responde, no se guarda y nunca sale al proveedor. Nunca devuelve una dirección: la pantalla enseña la del teléfono. */
export const dynamic = "force-dynamic";
const MAX = 12 * 1024 * 1024, SUBIDAS = 30, VENTANA_S = 600, LADO = 1568;
const err = (status: number, es: string, en: string) => NextResponse.json({ ok: false, mensaje: { es, en } }, { status });

/* Lo que contesta esta ruta a una foto que no se pudo procesar. */
const noEsFoto = () => err(415, "Eso no parece una foto. Prueba con otra.", "That doesn’t look like a photo. Try another one.");
export async function POST(req: NextRequest) {
  if (!(await mismoOrigen())) return err(403, "No permitido.", "Not allowed.");
  const me = await yo();
  if (!me) return err(401, "Entra para subir la foto.", "Sign in to upload the photo.");
  if (!mediosListos()) return err(503, "Las fotos no están disponibles en este momento.", "Photos are not available right now.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX + 4096) return err(413, "La foto pesa demasiado (máximo 12 MB).", "The photo is too large (12 MB max).");
  const a = await accesoPanel(req.nextUrl.searchParams.get("negocio") ?? "", "cat");
  if (!a || a.soloVer || a.yo.id !== me.id) return err(403, "No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
  if (editorDe(a.negocio.category_id) !== "menu" || !(await cartaOn(a.negocio.city_id))) return err(403, "Leer tu carta de una foto todavía no está disponible.", "Reading your menu from a photo is not available yet.");
  if (!(await dentroDelTope("carta_subir", me.id, SUBIDAS, VENTANA_S))) return err(429, "Subiste muchas fotos seguidas. Prueba en un rato.", "Too many photos in a row. Try again later.");
  return conFotoSubida(req, {
    tope: MAX,
    grande: () => err(413, "La foto pesa demasiado (máximo 12 MB).", "The photo is too large (12 MB max)."),
    sinArchivo: () => err(400, "No llegó la foto.", "The photo did not arrive."),
    antes: async (f) => (f.tipo && !/^image\//.test(f.tipo) ? noEsFoto() : null),
  }, async (f) => {
    let img: Buffer, paraLeer: Buffer;
    const ab = await abrirImagenSubida(f.ruta);
    if (!ab.ok) return err(415, ab.mensaje.es, ab.mensaje.en);
    try {
      img = await canonica(ab.img).toBuffer(); // la forma en que se compara y se revisa (S-47)
      paraLeer = await ab.img.clone().rotate().resize({ width: LADO, height: LADO, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    } catch {
      return noEsFoto();
    }
    // Siempre, aunque la regla `img` esté apagada para lo demás: esta foto sale a un tercero.
    const rv = await revisarImagen(img, (await reglasMod()).img.p.umbral ?? 0.6);
    if (rv.estado === "marcada") return err(422, "Esa foto no se puede usar. Sube una de tu carta.", "That photo can’t be used. Upload one of your menu.");
    if (rv.estado !== "ok") return err(503, "Ahora no podemos revisar tu foto. Prueba en un rato o escribe tus platos a mano.", "We can’t check your photo right now. Try again later or type your items by hand.");
    // S-47 · Como toda foto que llega: un contenido retenido se rechaza y no se guarda.
    return conHuella({ datos: img, userId: me.id, de: deDonde({}), noSePudo: noEsFoto }, async () => NextResponse.json({ ok: true, id: await guardarFotoCarta(a.negocio.id, me.id, paraLeer) }));
  });
}
