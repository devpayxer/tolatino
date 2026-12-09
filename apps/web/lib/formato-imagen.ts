import "server-only";
import sharp, { type Sharp } from "sharp";

/* Lista blanca de formatos en TODAS las subidas (LAUNCH «Lista blanca de formatos en todas las subidas», revisión 9w-5, clase previa).
   sharp abre como entrada mucho más que fotos (SVG, GIF, TIFF, PDF si la biblioteca lo trae…): lo que decide es el servidor, mirando lo que el
   archivo ES (metadata().format, leído de sus bytes), nunca la extensión ni el Content-Type que dice el cliente. Una sola pieza para todas las
   subidas (guardián formatosDeSubida): abrirImagenSubida abre, mira el formato contra FORMATOS_IMAGEN y los megapíxeles contra LIMITE_PIXELES, y solo
   entonces entrega el sharp para re-codificar. Todo `sharp(` sobre algo que subió una persona pasa por aquí. Prueba: pruebas/e2e/sub-formatos.cjs. */
export const FORMATOS_IMAGEN = ["jpeg", "png", "webp", "heif"] as const;
/* «heif» se acepta porque es el nombre que sharp da al contenedor de AVIF (la lista blanca de fotos que SÍ decodifica). Comprobado el 9 dic: el sharp instalado
   (0.35, libheif 1.23 con aom) abre solo .avif; NO decodifica HEVC (el HEIC del iPhone: «Unsupported compression» al intentarlo), así que el texto al usuario no
   promete HEIC. El iPhone manda JPEG desde el navegador (lib/subir-foto.ts reduce la foto a JPEG antes de subir); si algún día se instala un sharp con HEVC, el
   HEIC entra solo por esta misma entrada. */
export const LIMITE_PIXELES = 50_000_000;

export type Mensaje = { es: string; en: string };
export const MSJ_FORMATO: Mensaje = { es: "Ese formato no se acepta. Sube una foto en JPG, PNG o WebP.", en: "That format is not accepted. Upload a JPG, PNG or WebP photo." };
export const MSJ_ILEGIBLE: Mensaje = { es: "Eso no parece una foto. Prueba con otra.", en: "That doesn’t look like a photo. Try another one." };
export const MSJ_PIXELES: Mensaje = { es: "La foto tiene demasiados píxeles (máximo 50 megapíxeles). Prueba con una más chica.", en: "The photo has too many pixels (50 megapixels max). Try a smaller one." };

export type ImagenAbierta =
  | { ok: true; img: Sharp; formato: (typeof FORMATOS_IMAGEN)[number]; ancho: number; alto: number }
  | { ok: false; motivo: "formato" | "pixeles" | "ilegible"; formato: string | null; mensaje: Mensaje };

/* Abrir lo que subió una persona (ruta del archivo en disco, o sus bytes). Nada se re-codifica aquí: se devuelve el sharp ya verificado. */
export async function abrirImagenSubida(entrada: string | Buffer): Promise<ImagenAbierta> {
  let img: Sharp, formato: string | undefined, w = 0, h = 0;
  try {
    img = sharp(entrada, { limitInputPixels: LIMITE_PIXELES });
    const m = await img.metadata();
    formato = m.format; w = m.width ?? 0; h = m.height ?? 0;
  } catch (e) {
    // sharp ya corta lo que pasa de limitInputPixels (también al leer los metadatos): se dice como lo que es, no como «no es una foto».
    if (/pixel limit/i.test(String((e as Error)?.message ?? ""))) return { ok: false, motivo: "pixeles", formato: null, mensaje: MSJ_PIXELES };
    return { ok: false, motivo: "ilegible", formato: null, mensaje: MSJ_ILEGIBLE };
  }
  if (!formato || !(FORMATOS_IMAGEN as readonly string[]).includes(formato)) return { ok: false, motivo: "formato", formato: formato ?? null, mensaje: MSJ_FORMATO };
  if (!(w > 0 && h > 0)) return { ok: false, motivo: "ilegible", formato, mensaje: MSJ_ILEGIBLE };
  if (w * h > LIMITE_PIXELES) return { ok: false, motivo: "pixeles", formato, mensaje: MSJ_PIXELES };
  return { ok: true, img, formato: formato as (typeof FORMATOS_IMAGEN)[number], ancho: w, alto: h };
}

/* ¿Es de verdad un PDF? (donde ya se aceptan documentos PDF: el del repartidor). OJO: es una comprobación de cordura (que el archivo sea lo que dice ser y
   no esté cortado), NO una barrera de seguridad: un PDF malicioso puede cumplirla. La barrera es otra: pdfActivo (sin programas ni adjuntos), la entrega como
   descarga (`attachment`) y la caja de arena (`Content-Security-Policy: sandbox`) de app/api/repartidor/documento/[id]. No basta el «%PDF-» del principio: también la marca de fin
   («%%EOF» en el último tramo), al menos un objeto completo y su catálogo o tabla de referencias. Lo que no cumple no se guarda. */
export function esPdfDeVerdad(b: Buffer): boolean {
  if (b.length < 32 || !/^%PDF-[12]\.\d/.test(b.subarray(0, 8).toString("latin1"))) return false;
  const cola = b.subarray(Math.max(0, b.length - 2048)).toString("latin1");
  if (!cola.includes("%%EOF")) return false;
  const t = b.toString("latin1");
  return /\d+\s+\d+\s+obj\b/.test(t) && t.includes("endobj") && (/\/Type\s*\/Catalog\b/.test(t) || /\bxref\b/.test(t) || /\/Type\s*\/XRef\b/.test(t));
}
