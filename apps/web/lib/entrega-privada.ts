import "server-only";
import { open } from "node:fs/promises";
import { Readable } from "node:stream";
import { abrirObjeto, coincide, infoObjeto } from "./medios";

/* 9t · Medios en flujo · Entregar un objeto PRIVADO del almacén (la foto de un mensaje, de una entrega, de una ayuda, de un destino privado, la que
   quedó en revisión, el documento de un reclamo). Quien llama YA comprobó el permiso (y respondió 404 a quien no puede): esto va después, nunca
   antes. Así un 304 también pasó por el permiso y no le dice a nadie que algo existe (guardián mediosEnFlujo).
   - En flujo: el cuerpo pasa del almacén a quien lo pidió por partes (antes se leía entero en la memoria del proceso con leerObjeto).
   - ETag fuerte: el del almacén (la versión del objeto; cambia si cambia el contenido). Con If-None-Match igual → 304 sin cuerpo: el almacén
     contesta 304 y el cuerpo no se lee.
   - La caché sigue igual que antes: «private, no-store» (nunca public: son privadas; no se guardan en el disco de un teléfono o computadora
     compartidos). Con no-store un navegador no vuelve a preguntar con If-None-Match; el 304 sirve a quien sí lo manda (la app, una descarga
     que se reanuda). Que el navegador las guarde («private, no-cache») es una decisión de privacidad pendiente (LAUNCH, 9t medios en flujo).
   - Sin Range: aquí solo salen fotos (1600 px como mucho, < 2 MB). Un video que no está publicado sale por entregarPorPartes (abajo), con Range.
   `llaves`: en orden; la primera que exista (la variante WebP y, si falta, la maestra). Ninguna → `siFalta()` (o se lanza «almacenamiento 404»).
   `siFalta`: lo que se contesta si NINGUNA llave está en el almacén (la fila vive pero el archivo no: 404 igual al de «no tienes permiso», nunca 500).
   `alEntregar` (22 nov): el renglón de auditoría de «vio la foto» del equipo. Se deja SOLO cuando el objeto existe y va a salir (también con 304): un
   404 por archivo ausente no deja renglón de que alguien vio algo. Si falla, el cuerpo se suelta y el error sube (no sale la foto sin su renglón).
   `cabeceras`: las de cada ruta, escritas en la ruta (sus guardianes las leen ahí); van también en el 304. Una caché que no empiece con
   «private» no sale nunca (se lanza: un error de código, no una foto privada en una caché compartida). */
export const CACHE_PRIVADA = "private, no-store";
/* `abrir` (S-47): un objeto guardado cifrado; se lee entero (una foto), se abre y se comprueba antes de contestar. null = no es la misma: como si no estuviera. */
type Llave = { clave: string; tipo: string; abrir?: (b: Buffer) => Buffer | null };
export async function entregarPrivado(req: Request, llaves: Llave[], cabeceras: Record<string, string>, siFalta?: () => Response, alEntregar?: () => Promise<unknown>): Promise<Response> {
  if (!/^private,/.test(cabeceras["cache-control"] ?? "") || /\b(public|s-maxage)\b/.test(cabeceras["cache-control"] ?? "")) throw new Error("entregarPrivado: la caché de un objeto privado es «private»");
  const inm = req.headers.get("if-none-match");
  const base: Record<string, string> = { "x-content-type-options": "nosniff", ...cabeceras };
  for (const l of llaves) {
    if (l.abrir) { const r = await entregarAbierto(l.clave, l.tipo, l.abrir, base, alEntregar); if (r) return r; continue; }
    const a = await abrirObjeto(l.clave, inm);
    if (!a) continue;
    if (alEntregar) { try { await alEntregar(); } catch (e) { if (a.estado === 200) void a.cuerpo.cancel().catch(() => undefined); throw e; } }
    if (a.estado === 304) return new Response(null, { status: 304, headers: { ...base, etag: a.etag } });
    const h: Record<string, string> = { ...base, "content-type": l.tipo };
    if (a.etag) h.etag = a.etag;
    // 26 nov · Sin content-length: Next 15 lo quita de toda respuesta de una ruta (FORBIDDEN_HEADERS); el cuerpo sale «chunked» (guardián exportacionEnFlujo).
    return new Response(a.cuerpo, { status: 200, headers: h });
  }
  if (siFalta) return siFalta();
  throw new Error("almacenamiento 404: el objeto no está");
}
/* S-47 · El guardado cifrado: entero (una foto, < 2 MB), abierto y comprobado antes de contestar; sin ETag ni 304. null = no está o no es la misma. */
async function entregarAbierto(clave: string, tipo: string, abrir: (b: Buffer) => Buffer | null, base: Record<string, string>, alEntregar?: () => Promise<unknown>): Promise<Response | null> {
  const a = await abrirObjeto(clave);
  if (!a) return null;
  const claro = a.estado === 200 ? abrir(Buffer.from(await new Response(a.cuerpo).arrayBuffer())) : null;
  if (!claro) return null;
  if (alEntregar) await alEntregar();
  return new Response(new Uint8Array(claro), { status: 200, headers: { ...base, "content-type": tipo } });
}

/* Seguridad · S-47 · Lo que se pide de un archivo con Range (RFC 9110), PURA: «todo» sin Range, con varios trozos o con uno que no se entiende; «fuera» si el
   trozo empieza después del final; si no, sus dos orillas. */
export function rangoPedido(range: string | null, bytes: number): "todo" | "fuera" | { desde: number; hasta: number } {
  const m = /^bytes=(\d{0,15})-(\d{0,15})$/.exec((range ?? "").trim());
  if (!m || (!m[1] && !m[2])) return "todo";
  if (!m[1]) { const n = Number(m[2]); return n === 0 || bytes === 0 ? "fuera" : { desde: Math.max(0, bytes - n), hasta: bytes - 1 }; }
  const desde = Number(m[1]), hasta = m[2] ? Math.min(Number(m[2]), bytes - 1) : bytes - 1;
  if (m[2] && Number(m[2]) < desde) return "todo";
  return desde >= bytes ? "fuera" : { desde, hasta };
}
/* Un video privado, en flujo y con Range (el reproductor adelanta pidiendo trozos). Como entregarPrivado: el permiso va ANTES, la caché es «private, no-store»
   y `alEntregar` (la auditoría) solo cuando algo va a salir. If-Range con otra versión: entero. */
export async function entregarPorPartes(req: Request, o: { clave: string; tipo: string }, cabeceras: Record<string, string>, siFalta: () => Response, alEntregar?: () => Promise<unknown>): Promise<Response> {
  if (cabeceras["cache-control"] !== CACHE_PRIVADA) throw new Error("entregarPorPartes: la caché de un objeto privado es «private, no-store»");
  const i = await infoObjeto(o.clave);
  if (!i) return siFalta();
  const etag = i.etag ? `"${i.etag}"` : null, base: Record<string, string> = { "x-content-type-options": "nosniff", "accept-ranges": "bytes", ...cabeceras, ...(etag ? { etag } : {}) };
  const inm = req.headers.get("if-none-match"), si = req.headers.get("if-range");
  if (etag && inm && coincide(inm, etag)) { if (alEntregar) await alEntregar(); return new Response(null, { status: 304, headers: base }); }
  const r = si !== null && si.trim() !== etag ? "todo" : rangoPedido(req.headers.get("range"), i.bytes);
  if (r === "fuera") return new Response(null, { status: 416, headers: { ...base, "content-range": `bytes */${i.bytes}` } });
  const a = await abrirObjeto(o.clave, null, r === "todo" ? undefined : r);
  if (!a || a.estado !== 200) return siFalta();
  if (alEntregar) { try { await alEntregar(); } catch (e) { void a.cuerpo.cancel().catch(() => undefined); throw e; } }
  const h: Record<string, string> = { ...base, "content-type": o.tipo };
  if (r === "todo") return new Response(a.cuerpo, { status: 200, headers: h });
  return new Response(a.cuerpo, { status: 206, headers: { ...h, "content-range": `bytes ${r.desde}-${r.hasta}/${i.bytes}` } });
}
/* Seguridad · S-47 · Un video conservado aparte: `abrir` lo deja descifrado y comprobado en la carpeta que se le da (null = no es el mismo: como si no estuviera).
   Sale por partes y entero (sin Range: la pantalla lo baja completo). El archivo se borra del disco antes de contestar: queda solo abierto mientras sale. */
export async function entregarAbiertoEnDisco(o: { tipo: string; abrir: (dir: string) => Promise<string | null> }, cabeceras: Record<string, string>, siFalta: () => Response, alEntregar: () => Promise<unknown>): Promise<Response> {
  if (cabeceras["cache-control"] !== CACHE_PRIVADA) throw new Error("entregarAbiertoEnDisco: la caché de un objeto privado es «private, no-store»");
  const { borrarCarpetaSubida, carpetaSubida } = await import("./video-negocio"), dir = await carpetaSubida();
  try {
    const ruta = await o.abrir(dir);
    if (!ruta) return siFalta();
    await alEntregar();
    const fh = await open(ruta, "r");
    return new Response(Readable.toWeb(fh.createReadStream({ highWaterMark: 256 << 10 })) as ReadableStream<Uint8Array>, { status: 200, headers: { "x-content-type-options": "nosniff", ...cabeceras, "content-type": o.tipo } });
  } finally { await borrarCarpetaSubida(dir); }
}
