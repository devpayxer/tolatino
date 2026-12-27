import "server-only";
import type { Sharp } from "sharp";

/* Seguridad · S-47 · Cómo se reconoce el contenido de una imagen, escrito una sola vez.
   · canonica: la forma en que la app guarda una foto (enderezada, 1600 px, JPEG sin metadatos). La usan todas las rutas de fotos, los papeles del repartidor y la
     constancia RAMP.
   · firma: 256 bits de la imagen (lib/retencion-papel.ts); lo que sale de ella lo decide una persona.
   La imagen llega ya abierta por abrirImagenSubida (formato y píxeles comprobados).
   Guardián retenidoSeConserva (8 y 10). */
export const canonica = (img: Sharp): Sharp => img.clone().rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true });

const LADO = 64, FREC = 16, MINIMO = 6;
const COSENO = Array.from({ length: FREC }, (_, k) => Float64Array.from({ length: LADO }, (_, i) => Math.cos((Math.PI * (k + 1) * (2 * i + 1)) / (2 * LADO))));
export async function firma(img: Sharp): Promise<string | null> {
  let p: Buffer;
  try {
    p = await img.clone().rotate().flatten({ background: "white" }).greyscale().resize({ width: LADO, height: LADO, fit: "fill" }).raw().toBuffer();
  } catch { return null; }
  if (p.length !== LADO * LADO) return null;
  let suma = 0, cuadrados = 0;
  for (const v of p) { suma += v; cuadrados += v * v; }
  if (Math.sqrt(Math.max(0, cuadrados / p.length - (suma / p.length) ** 2)) < MINIMO) return null;
  // Las frecuencias bajas de la imagen (por filas y luego por columnas), cada una contra la del medio.
  const filas = COSENO.map((c) => Float64Array.from({ length: LADO }, (_, y) => { let s = 0; for (let x = 0; x < LADO; x++) s += p[y * LADO + x]! * c[x]!; return s; }));
  const f: number[] = [];
  for (const cy of COSENO) for (const fila of filas) { let s = 0; for (let y = 0; y < LADO; y++) s += fila[y]! * cy[y]!; f.push(s); }
  const medio = [...f].sort((x, y) => x - y), m = (medio[127]! + medio[128]!) / 2;
  return f.map((v) => (v > m ? "1" : "0")).join("");
}
