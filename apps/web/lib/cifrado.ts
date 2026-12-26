import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { open } from "node:fs/promises";
import { entornoActual } from "./entorno";

/* Cifrado de columna para lo sensible (op_private.note_enc · fase4-salud-pro.md §3): AES-256-GCM con la llave de los secretos
   del entorno (DATOS_SECRET, la crea infra/pruebas/deploy.sh en el servidor; nunca pasa por el chat). Formato:
   12 bytes iv · 16 bytes tag · texto cifrado. En el sandbox, sin DATOS_SECRET, se deriva de AUTH_SECRET; en producción
   es obligatoria (sin llave no se guarda la nota: falla y no se pierde nada a escondidas). */
function llave(): Buffer {
  const d = process.env.DATOS_SECRET;
  if (d && d.length >= 32) return createHash("sha256").update(`op_private:${d}`).digest();
  if (entornoActual() === "produccion") throw new Error("Falta DATOS_SECRET en los secretos del entorno");
  const a = process.env.AUTH_SECRET ?? "sandbox-sin-secreto";
  return createHash("sha256").update(`op_private:sandbox:${a}`).digest();
}
export function cifrar(texto: string): Buffer {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", llave(), iv);
  const ct = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}
export function descifrar(b: Buffer | null | undefined): string | null {
  if (!b || b.length < 29) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", llave(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  } catch { return null; } // llave cambiada o dato dañado: no se muestra nada (nunca el cifrado)
}

/* 6d · Huella de un dato sensible para buscarlo sin guardarlo en claro (el teléfono de una transferencia o una cortesía): HMAC-SHA256
   con la misma llave del entorno. Igual dato → igual huella; sin la llave no se puede adivinar. */
export function huella(texto: string): string {
  return createHmac("sha256", llave()).update(`huella:${texto}`).digest("hex");
}

/* 6h · Una llave derivada para un propósito y un dueño (HKDF-SHA256 de la llave del entorno): la del paquete sin conexión de UNA sesión de
   puerta. No se guarda en ningún lado: el servidor la vuelve a derivar cuando la sesión la pide, y solo se la da a esa sesión abierta. */
export function llaveDerivada(proposito: string, dueno: string): Buffer {
  return Buffer.from(hkdfSync("sha256", llave(), Buffer.from(`tl:${proposito}:v1`), Buffer.from(dueno), 32));
}

/* Seguridad · S-47 · Lo que se conserva aparte (la copia y los datos de la cuenta): AES-256-GCM con su propia llave, derivada por HKDF de la del entorno con
   su etiqueta. Formato: 1 byte de versión · 12 iv · 16 tag · cifrado. La versión dice con qué llave se abre: rotar es sumar una aquí y volver a cifrar lo
   anterior. `de` (la retención) va autenticado: lo de una no se abre como lo de otra. infra/comun/respaldos/abrir-conservado.mjs lo abre igual. */
const APARTE_VERSION = 1;
const llaveAparte = (version: number): Buffer | null => (version === 1 ? Buffer.from(hkdfSync("sha256", llave(), Buffer.from("tl:conservado:v1"), Buffer.from("S-47"), 32)) : null);
export function cifrarAparte(datos: Buffer, de: string): Buffer {
  const v = Buffer.from([APARTE_VERSION]), iv = randomBytes(12), c = createCipheriv("aes-256-gcm", llaveAparte(APARTE_VERSION)!, iv);
  c.setAAD(Buffer.concat([v, Buffer.from(de)]));
  const ct = Buffer.concat([c.update(datos), c.final()]);
  return Buffer.concat([v, iv, c.getAuthTag(), ct]);
}
export function descifrarAparte(b: Buffer | null | undefined, de: string): Buffer | null {
  if (!b || b.length < 30) return null;
  const k = llaveAparte(b[0]!);
  if (!k) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", k, b.subarray(1, 13));
    d.setAAD(Buffer.concat([b.subarray(0, 1), Buffer.from(de)]));
    d.setAuthTag(b.subarray(13, 29));
    return Buffer.concat([d.update(b.subarray(29)), d.final()]);
  } catch { return null; } // llave cambiada o dato dañado: nunca se entrega
}

/* Seguridad · S-99 · La llave con la que la pantalla pide abrir una operación: sellada (AES-GCM, distinta cada vez), para que no una dos pantallas. */
export const llaveOperacion = (id: string) => cifrar(`s99:op:${id}`).toString("base64url");
export function operacionDeLlave(k: string): string | null {
  if (!/^[A-Za-z0-9_-]{40,200}$/.test(k)) return null;
  return descifrar(Buffer.from(k, "base64url"))?.match(/^s99:op:(\d{1,18})$/)?.[1] ?? null;
}
/* Lo mismo con archivos del disco, por partes (un video): el formato es igual byte por byte; el tag se escribe al final, en su sitio. Devuelve el sha256 de lo que
   se cifró. */
export async function cifrarAparteArchivo(claro: string, salida: string, de: string): Promise<string> {
  const v = Buffer.from([APARTE_VERSION]), iv = randomBytes(12), c = createCipheriv("aes-256-gcm", llaveAparte(APARTE_VERSION)!, iv), sha = createHash("sha256");
  c.setAAD(Buffer.concat([v, Buffer.from(de)]));
  const fh = await open(salida, "w", 0o600);
  try {
    await fh.writeFile(Buffer.concat([v, iv, Buffer.alloc(16)]));
    for await (const t of createReadStream(claro, { highWaterMark: 1 << 20 })) { sha.update(t as Buffer); await fh.writeFile(c.update(t as Buffer)); }
    await fh.writeFile(c.final());
    await fh.write(c.getAuthTag(), 0, 16, 13);
  } finally { await fh.close(); }
  return sha.digest("hex");
}
/* Abre uno así y devuelve el sha256 de lo que había; null si no abre. Con `salida`, lo deja ahí: solo vale si esto no contestó null (el tag se comprueba al final). */
export async function descifrarAparteArchivo(cifrado: string, de: string, salida?: string): Promise<string | null> {
  const fh = await open(cifrado, "r"), cab = Buffer.alloc(29);
  try { if ((await fh.read(cab, 0, 29, 0)).bytesRead < 29) return null; } finally { await fh.close(); }
  const k = llaveAparte(cab[0]!);
  if (!k) return null;
  const d = createDecipheriv("aes-256-gcm", k, cab.subarray(1, 13)), sha = createHash("sha256"), out = salida ? await open(salida, "w", 0o600) : null;
  d.setAAD(Buffer.concat([cab.subarray(0, 1), Buffer.from(de)]));
  d.setAuthTag(cab.subarray(13, 29));
  const pasar = async (b: Buffer) => { sha.update(b); await out?.writeFile(b); };
  try {
    for await (const t of createReadStream(cifrado, { start: 29, highWaterMark: 1 << 20 })) await pasar(d.update(t as Buffer));
    let fin: Buffer;
    try { fin = d.final(); } catch { return null; } // llave cambiada o dato dañado
    await pasar(fin);
  } finally { await out?.close(); }
  return sha.digest("hex");
}
