import "server-only";
import { createHash, createHmac } from "node:crypto";
import { createReadStream } from "node:fs";
import { open, stat } from "node:fs/promises";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { pipeline } from "node:stream/promises";

/* Almacenamiento de fotos: S3 propio (Garage, autoalojado; decisión en infra/pruebas/docker-compose.yml). Firma SigV4
   escrita aquí (sin SDK). Las llaves vienen del entorno (las crea deploy.sh en el servidor; nunca en el repo). Las
   fotos se sirven públicas por nginx en /medios/<clave> (sitio web del bucket). */
const C = () => ({
  url: process.env.MEDIOS_S3_URL ?? "", key: process.env.MEDIOS_KEY_ID ?? "", secret: process.env.MEDIOS_SECRET ?? "",
  bucket: process.env.MEDIOS_BUCKET ?? "medios", region: process.env.MEDIOS_REGION ?? "garage",
});
export const mediosListos = () => { const c = C(); return !!(c.url && c.key && c.secret); };
export const urlPublica = (clave: string) => `/medios/${clave}`;

const h = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
const hmac = (k: Buffer | string, s: string) => createHmac("sha256", k).update(s).digest();

/* PUT de un objeto (path-style: <url>/<bucket>/<clave>). */
export async function guardarObjeto(clave: string, cuerpo: Buffer, tipo: string) {
  if (esCopiaAparte(clave)) throw new Error("almacenamiento: lo conservado aparte no se escribe por aquí");
  return pedir("PUT", clave, cuerpo, tipo);
}
/* GET de un objeto privado (documentos de reclamo): solo el servidor, con permiso revisado por quien llama. */
export async function leerObjeto(clave: string): Promise<Buffer> {
  return (await pedir("GET", clave)) as Buffer;
}
/* DELETE de un objeto: el borrado de fotos privadas que vencen (ayuda de Salud y Pro, 90 días después de cerrarse). */
export async function borrarObjeto(clave: string): Promise<"borrado" | "retenida"> {
  // Seguridad · S-47 · Lo que se conserva aparte no sale por aquí, lo pida quien lo pida: se decide por el nombre, sin consultar nada ni lanzar.
  if (esCopiaAparte(clave)) { console.error("[almacen] un objeto conservado no se borró"); return "retenida"; }
  // El original de un video tampoco: es lo que se vuelve a poner cuando el video se ve otra vez (lib/video-archivo.ts).
  if (esOriginalVideo(clave)) { console.error("[almacen] el original de un video no se borró"); return "retenida"; }
  await pedir("DELETE", clave);
  return "borrado";
}
/* Seguridad · S-47 · La copia aparte de lo retenido por protección de menores: su prefijo, su llave, quien la escribe y quien la saca. Solo lib/retencion-legal.ts
   llama a guardarCopiaAparte (una vez por retención) y a borrarCopiaAparte (la levantó un Admin). Guardián retenidoSeConserva. */
export const COPIA_APARTE = "privado/legal/";
export const esCopiaAparte = (clave: string) => clave.replace(/\/{2,}/g, "/").replace(/^\//, "").toLowerCase().startsWith(COPIA_APARTE);
/* Seguridad · S-47 · El original de cada video y su portada: su sitio fijo. Nadie lo borra. */
export const ORIGINAL_VIDEO = "privado/v/";
export const esOriginalVideo = (clave: string) => clave.replace(/\/{2,}/g, "/").replace(/^\//, "").toLowerCase().startsWith(ORIGINAL_VIDEO);
export const copiaAparte = (id: string) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) throw new Error("almacenamiento: esa copia no tiene su forma");
  return `${COPIA_APARTE}${id}.jpg`;
};
export async function guardarCopiaAparte(id: string, cuerpo: Buffer) { await pedir("PUT", copiaAparte(id), cuerpo, "image/jpeg"); }
export async function borrarCopiaAparte(id: string) { await pedir("DELETE", copiaAparte(id)); }
/* Lo mismo desde un archivo del disco (ya cifrado), por partes: la copia aparte de un video. */
export async function guardarCopiaAparteArchivo(id: string, ruta: string) {
  const s = await shaArchivo(ruta), { u, headers } = firmar("PUT", copiaAparte(id), s, "image/jpeg"), r = await enviarArchivo(u, { metodo: "PUT", ruta, bytes: (await stat(ruta)).size, headers, ms: 300_000 });
  const st = r.statusCode ?? 0, texto = await textoConTope(r, 4096);
  if (st < 200 || st >= 300) throw new Error(`almacenamiento ${st}: ${texto.slice(0, 200)}`);
}
async function shaArchivo(ruta: string): Promise<string> { const x = createHash("sha256"); for await (const c of createReadStream(ruta, { highWaterMark: 1 << 20 })) x.update(c as Buffer); return x.digest("hex"); }
/* HEAD de un objeto: ¿sigue ahí? (Fotos a la medida: después de guardar las variantes se confirma que la maestra no se borró mientras tanto
   —la purga de una cuenta—; si se borró, las variantes recién guardadas también salen). 404 → false; otro error, se lanza. */
export async function existeObjeto(clave: string): Promise<boolean> {
  return (await pedir("HEAD", clave)) === true;
}
/* HEAD de un objeto: su tamaño (content-length), o null si no está (404); otro error, se lanza. El barrido de huérfanas compara con él la copia privada
   de una foto oculta antes de sacar su copia pública (lib/almacen-huerfanas.ts › sacarOculta). Con señal, como todo fetch del servidor. */
export async function tamanoObjeto(clave: string): Promise<number | null> {
  const { u, headers } = firmar("HEAD", clave, h(""));
  const r = await fetch(u, { method: "HEAD", headers, signal: AbortSignal.timeout(30_000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`almacenamiento ${r.status}`);
  const n = Number(r.headers.get("content-length") ?? "");
  return Number.isFinite(n) && n >= 0 ? n : null;
}
/* 30 nov (revisión de Fable de 8f52880, M6) · HEAD de un objeto: su tamaño y su ETag (en un PUT de una sola parte, el md5 de su contenido), o null si
   no está (404); otro error, se lanza. lib/fotos-revision-copia.ts compara con él la copia de revisión y la maestra antes de sacar la copia: el mismo
   tamaño con otro contenido no la reemplaza. Con señal, como todo fetch del servidor. */
export async function infoObjeto(clave: string): Promise<{ bytes: number; etag: string | null } | null> {
  const { u, headers } = firmar("HEAD", clave, h(""));
  const r = await fetch(u, { method: "HEAD", headers, signal: AbortSignal.timeout(30_000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`almacenamiento ${r.status}`);
  const n = Number(r.headers.get("content-length") ?? "");
  if (!Number.isFinite(n) || n < 0) return null;
  const e = (r.headers.get("etag") ?? "").replace(/^W\//, "").replace(/"/g, "").trim().toLowerCase();
  return { bytes: n, etag: e || null };
}
/* Un video publicado se guarda poco tiempo fuera (nginx manda lo mismo en /medios/v/): puede dejar de verse. */
const CACHE_VIDEO = "public, max-age=300";
/* La petición firmada (SigV4) a <url>/<bucket>/<clave>. `hp` es el sha256 del cuerpo (hex); `extra` son cabeceras que no se firman (If-None-Match).
   29 nov (LAUNCH 9b «Purga 0248: la fila de una foto se da por hecha cuando su lista de llaves está completa») · Con `consulta` (y la clave null) firma
   un pedido al BUCKET con su consulta (ListObjectsV2: listarObjetos): la consulta canónica de SigV4 es cada par codificado como pide RFC 3986 (todo
   menos A-Z a-z 0-9 - _ . ~), ordenado por nombre, y la URL lleva EXACTAMENTE esa misma cadena (el almacén la vuelve a armar de lo que recibe). */
const rfc3986 = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (x) => `%${x.charCodeAt(0).toString(16).toUpperCase()}`);
export function consultaCanonica(q: Record<string, string>): string {
  return Object.entries(q).map(([k, v]) => [rfc3986(k), rfc3986(v)] as const).sort(([a, x], [b, y]) => (a < b ? -1 : a > b ? 1 : x < y ? -1 : x > y ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join("&");
}
function firmar(metodo: "PUT" | "GET" | "DELETE" | "HEAD", clave: string | null, hp: string, tipo?: string, consulta?: Record<string, string>, extra?: Record<string, string>): { u: URL; headers: Record<string, string> } {
  const c = C();
  if (!mediosListos()) throw new Error("almacenamiento sin configurar");
  if (clave === null ? !consulta || metodo !== "GET" : !/^[a-z0-9][a-z0-9/._-]{2,120}$/.test(clave)) throw new Error("clave inválida");
  const u = new URL(`${c.url.replace(/\/$/, "")}/${c.bucket}${clave === null ? "" : `/${clave}`}`);
  const q = consulta ? consultaCanonica(consulta) : "";
  if (q) u.search = q;
  const ahora = new Date(), fecha = ahora.toISOString().replace(/[-:]|\.\d{3}/g, ""), dia = fecha.slice(0, 8);
  const privado = (clave ?? "").startsWith("privado/");
  const cab: Record<string, string> = metodo === "PUT"
    ? { host: u.host, "content-type": tipo ?? "application/octet-stream", "x-amz-content-sha256": hp, "x-amz-date": fecha, "cache-control": privado ? "private, no-store" : (clave ?? "").startsWith("v/") ? CACHE_VIDEO : "public, max-age=31536000, immutable", ...extra }
    : { host: u.host, "x-amz-content-sha256": hp, "x-amz-date": fecha };
  const nombres = Object.keys(cab).sort();
  const canon = [metodo, u.pathname, q, nombres.map((n) => `${n}:${cab[n]}`).join("\n") + "\n", nombres.join(";"), hp].join("\n");
  const alcance = `${dia}/${c.region}/s3/aws4_request`;
  const aFirmar = ["AWS4-HMAC-SHA256", fecha, alcance, h(canon)].join("\n");
  const kFirma = hmac(hmac(hmac(hmac(`AWS4${c.secret}`, dia), c.region), "s3"), "aws4_request");
  const firma = createHmac("sha256", kFirma).update(aFirmar).digest("hex");
  return { u, headers: { ...cab, authorization: `AWS4-HMAC-SHA256 Credential=${c.key}/${alcance}, SignedHeaders=${nombres.join(";")}, Signature=${firma}` } };
}
async function pedir(metodo: "PUT" | "GET" | "DELETE" | "HEAD", clave: string, cuerpo?: Buffer, tipo?: string): Promise<Buffer | boolean | void> {
  const { u, headers } = firmar(metodo, clave, h(cuerpo ?? ""), tipo);
  // GET con `signal`: sin ella Next parte el cuerpo en dos y guarda una copia entera hasta que el recolector la suelta (ver abrirObjeto).
  const r = await fetch(u, { method: metodo, body: metodo === "PUT" ? new Uint8Array(cuerpo!) : undefined, headers, signal: metodo === "GET" ? new AbortController().signal : undefined });
  if (metodo === "HEAD" && (r.ok || r.status === 404)) return r.ok;
  if (!r.ok && !(metodo === "DELETE" && r.status === 404)) throw new Error(`almacenamiento ${r.status}: ${(await r.text()).slice(0, 200)}`);
  if (metodo === "GET") return Buffer.from(await r.arrayBuffer());
}

/* 29 nov (LAUNCH 9b «Purga 0248…») · ListObjectsV2: una página de las llaves de `prefijo`, en orden, de hasta `max` (1–1000, lo que el almacén da por
   página). Se sigue desde una llave (`despuesDe`: start-after, la que el barrido guarda como cursor: sirve igual en otro proceso, después de un
   despliegue o de un día) o con el `token` de la página anterior (continuation-token, opaco: solo vale para la lista que lo dio). Devuelve cada
   llave con su tamaño y su fecha (LastModified: el barrido de huérfanas nunca saca algo más nuevo que su margen), si quedan más (`truncada`) y el
   token de la siguiente. El fetch lleva `signal` (Next parte el cuerpo de un GET sin señal) y la respuesta se lee con tope: 1000 llaves son ~250 KB.
   Solo el servidor (lib/almacen-huerfanas.ts); un error del almacén lanza con su código, como pedir(). */
export type Listado = { objetos: { clave: string; bytes: number; fecha: Date }[]; truncada: boolean; siguiente: string | null };
const RESPUESTA_LISTA_MAX = 4 << 20;
const xml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
export async function listarObjetos(o: { prefijo: string; despuesDe?: string | null; token?: string | null; max?: number }): Promise<Listado> {
  if (!/^[a-z0-9/._-]{0,120}$/.test(o.prefijo)) throw new Error("prefijo inválido");
  const max = Math.max(1, Math.min(1000, Math.floor(o.max ?? 1000)));
  const q: Record<string, string> = { "list-type": "2", prefix: o.prefijo, "max-keys": String(max) };
  // La llave del cursor la escribió el almacén (puede no ser una de las nuestras): solo se pide que sea texto corto sin controles (va codificada).
  if (o.despuesDe) { if (o.despuesDe.length > 1024 || /[\u0000-\u001f\u007f]/.test(o.despuesDe)) throw new Error("cursor inválido"); q["start-after"] = o.despuesDe; }
  if (o.token) { if (o.token.length > 1024 || /[\u0000-\u001f\u007f]/.test(o.token)) throw new Error("token inválido"); q["continuation-token"] = o.token; }
  const { u, headers } = firmar("GET", null, h(""), undefined, q);
  const r = await fetch(u, { method: "GET", headers, signal: AbortSignal.timeout(ESPERA_CABECERAS_MS) });
  const texto = await textoDeRespuesta(r, RESPUESTA_LISTA_MAX);
  if (!r.ok) throw new Error(`almacenamiento ${r.status}: ${texto.slice(0, 200)}`);
  if (!/<ListBucketResult\b/.test(texto)) throw new Error("almacenamiento: la lista no es un ListBucketResult");
  // Una respuesta cortada (la conexión se cayó a mitad) no es una página corta: sin su cierre ni su IsTruncated, se lanza. Si no, el barrido tomaría
  // «sin más páginas» por el fin del prefijo y la pasada daría por «ya no está» lo que nunca llegó a ver (revisión de Fable de 415550c).
  if (!/<\/ListBucketResult>\s*$/.test(texto) || !/<IsTruncated>(?:true|false)<\/IsTruncated>/.test(texto)) throw new Error("almacenamiento: la lista llegó cortada (sin su cierre)");
  const objetos: Listado["objetos"] = [];
  for (const m of texto.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const de = (k: string) => new RegExp(`<${k}>([\\s\\S]*?)</${k}>`).exec(m[1]!)?.[1] ?? null;
    const clave = de("Key"), fecha = new Date(de("LastModified") ?? ""), bytes = Number(de("Size") ?? "");
    if (clave === null || Number.isNaN(fecha.getTime())) throw new Error("almacenamiento: una llave de la lista sin nombre o sin fecha");
    objetos.push({ clave: xml(clave), bytes: Number.isFinite(bytes) ? bytes : 0, fecha });
  }
  const truncada = /<IsTruncated>true<\/IsTruncated>/.test(texto), sig = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(texto)?.[1];
  return { objetos, truncada, siguiente: truncada && sig ? xml(sig) : null };
}
/* El cuerpo de una respuesta de fetch como texto, con tope (sin juntar más de `tope` bytes en memoria). */
async function textoDeRespuesta(r: Response, tope: number): Promise<string> {
  if (!r.body) return "";
  const lector = r.body.getReader(), partes: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    n += value.length;
    if (n > tope) { void lector.cancel().catch(() => undefined); throw new Error(`almacenamiento: la respuesta pasa de ${tope} bytes`); }
    partes.push(value);
  }
  return Buffer.concat(partes).toString("utf8");
}

/* Seguridad · S-47 · Copiar un objeto dentro del almacén (CopyObject), con los metadatos del destino: los bytes no pasan por la app. El almacén puede
   contestar 200 con un error en el cuerpo: solo vale un CopyObjectResult. Quien llama comprueba la copia (tamaño y ETag, o sha por partes). */
export async function copiarObjeto(de: string, a: string, tipo: string): Promise<void> {
  if (esCopiaAparte(a) || esCopiaAparte(de)) throw new Error("almacenamiento: lo conservado aparte no se copia por aquí");
  if (!/^[a-z0-9][a-z0-9/._-]{2,120}$/.test(de)) throw new Error("clave inválida");
  const { u, headers } = firmar("PUT", a, h(""), tipo, undefined, { "x-amz-copy-source": `/${C().bucket}/${de}`, "x-amz-metadata-directive": "REPLACE" });
  const r = await fetch(u, { method: "PUT", headers, signal: AbortSignal.timeout(300_000) });
  const texto = await textoDeRespuesta(r, 64 * 1024);
  if (!r.ok || !/<CopyObjectResult\b/.test(texto)) throw new Error(`almacenamiento ${r.ok ? 500 : r.status}: ${texto.slice(0, 200)}`);
}
/* El sha256 de un objeto leyéndolo por partes (nunca entero en memoria); null si no está. */
export async function shaObjeto(clave: string): Promise<string | null> {
  const a = await abrirObjeto(clave);
  if (!a || a.estado !== 200) return null;
  const x = createHash("sha256"), lector = a.cuerpo.getReader();
  let n = 0;
  for (;;) { const { done, value } = await lector.read(); if (done) break; x.update(value); n += value.byteLength; }
  if (a.largo !== null && n !== a.largo) throw new Error("almacenamiento: el objeto llegó cortado");
  return x.digest("hex");
}

/* Un objeto a un archivo del disco, por partes, con su sha256 calculado al pasar; null si no está. Si llegó cortado, se lanza. */
export async function bajarAArchivo(clave: string, ruta: string): Promise<{ bytes: number; sha256: string } | null> {
  const a = await abrirObjeto(clave);
  if (!a || a.estado !== 200) return null;
  const x = createHash("sha256"), lector = a.cuerpo.getReader(), fh = await open(ruta, "w", 0o600);
  let n = 0;
  try { for (;;) { const { done, value } = await lector.read(); if (done) break; x.update(value); await fh.writeFile(value); n += value.byteLength; } }
  catch (e) { void lector.cancel().catch(() => undefined); throw e; } finally { await fh.close(); }
  if (a.largo !== null && n !== a.largo) throw new Error("almacenamiento: el objeto llegó cortado");
  return { bytes: n, sha256: x.digest("hex") };
}

/* 9t · Medios en flujo · PUT de un ARCHIVO del disco sin cargarlo en memoria (el video procesado: hasta decenas de MB). El sha256 que firma la
   petición sale de una pasada por partes (o del que ya se calculó al escribirlo); el cuerpo va por partes con su content-length. */
export async function guardarArchivo(clave: string, ruta: string, tipo: string, sha256?: string) {
  if (esCopiaAparte(clave)) throw new Error("almacenamiento: lo conservado aparte no se escribe por aquí");
  const bytes = (await stat(ruta)).size;
  const hp = sha256 || (await shaArchivo(ruta));
  const { u, headers } = firmar("PUT", clave, hp, tipo);
  const r = await enviarArchivo(u, { metodo: "PUT", ruta, bytes, headers, ms: 300_000 });
  const st = r.statusCode ?? 0, texto = await textoConTope(r, 4096);
  if (st < 200 || st >= 300) throw new Error(`almacenamiento ${st}: ${texto.slice(0, 200)}`);
}

/* Mandar un archivo del disco como cuerpo de un pedido HTTP, por partes y con el freno de la red (pipeline de node:http). No con fetch: la
   medida (scripts/carga/memoria-medios.mjs) vio al fetch de Node 22 (undici) leer el archivo a su cola mucho más rápido de lo que la red lo
   lleva, con cualquier cuerpo en flujo (~150 MB de memoria para un archivo de 120 MB); con node:http el mismo envío no pasa de unos pocos MB.
   Devuelve la respuesta (también en flujo: quien llama la lee o la suelta). */
export function enviarArchivo(url: URL | string, o: { metodo: "PUT" | "POST"; ruta: string; bytes: number; headers: Record<string, string>; ms?: number }): Promise<IncomingMessage> {
  const u = typeof url === "string" ? new URL(url) : url;
  return new Promise<IncomingMessage>((ok, no) => {
    const pedido = (u.protocol === "https:" ? httpsRequest : httpRequest)(u, {
      method: o.metodo, headers: { ...o.headers, "content-length": String(o.bytes) }, signal: o.ms ? AbortSignal.timeout(o.ms) : undefined,
    }, ok);
    pedido.on("error", no);
    pipeline(createReadStream(o.ruta, { highWaterMark: 1 << 20 }), pedido).catch(no);
  });
}
/* El cuerpo de una respuesta de enviarArchivo como texto, con tope (un error es chico; nunca una respuesta grande a memoria). */
export async function textoConTope(r: IncomingMessage, tope = 64 * 1024): Promise<string> {
  const partes: Buffer[] = [];
  let n = 0;
  for await (const c of r) { n += (c as Buffer).length; if (n > tope) { r.destroy(); break; } partes.push(c as Buffer); }
  return Buffer.concat(partes).toString("utf8").slice(0, tope);
}

/* 9t · Medios en flujo · GET de un objeto privado POR PARTES, para entregarlo tal cual (lib/entrega-privada.ts). `siNoCoincide` es el
   If-None-Match de quien pide: va al almacén (S3 contesta 304 sin cuerpo) y, si el almacén lo ignora y la versión es la misma, el cuerpo se
   suelta sin leerlo. El ETag es el del almacén (de la versión del objeto: cambia si el contenido cambia). 404 → null; otro error, se lanza.
   Solo el servidor, con el permiso ya revisado por quien llama (guardián mediosEnFlujo).
   21 nov (CI 44892361124: dm9t y rev9u2 colgadas) · Este fetch lleva SIEMPRE `signal`. Next envuelve cada fetch GET del servidor que no trae
   señal (su «dedupe»): parte el cuerpo en dos ramas (tee) y se queda con una. Con eso (a) soltar nuestra rama no termina nunca —el cancel de
   una rama se resuelve cuando se sueltan las dos—: una foto privada que no está en el almacén dejaba el pedido colgado en vez de responder;
   y (b) la rama de Next junta el objeto entero en memoria mientras la nuestra pasa en flujo. Con `signal` Next no lo toca. La señal corta
   solo la espera de las cabeceras (30 s); el cuerpo pasa a su ritmo. Y un cuerpo se suelta SIN esperar (soltar): nunca `await …cancel()`. */
const ESPERA_CABECERAS_MS = 30_000;
/* Soltar el cuerpo de una respuesta que no se va a leer, sin esperar a que termine (ver abrirObjeto). */
function soltar(r: Response) { void r.body?.cancel().catch(() => undefined); }
export type Abierto = { estado: 200; cuerpo: ReadableStream<Uint8Array>; etag: string | null; largo: number | null } | { estado: 304; etag: string };
/* `rango` (S-47, los videos): «bytes=a-b» ya comprobado por quien llama (lib/entrega-privada.ts); el almacén tiene que contestar 206 con ese trozo. */
export async function abrirObjeto(clave: string, siNoCoincide?: string | null, rango?: { desde: number; hasta: number }): Promise<Abierto | null> {
  const { u, headers } = firmar("GET", clave, h(""));
  const inm = (siNoCoincide ?? "").trim().slice(0, 200);
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), ESPERA_CABECERAS_MS);
  let r: Response;
  try { r = await fetch(u, { method: "GET", headers: { ...headers, ...(inm ? { "if-none-match": inm } : {}), ...(rango ? { range: `bytes=${rango.desde}-${rango.hasta}` } : {}) }, signal: corte.signal }); }
  finally { clearTimeout(reloj); }
  const etag = r.headers.get("etag");
  if (r.status === 304) return { estado: 304, etag: etag ?? inm };
  if (r.status === 404) { soltar(r); return null; }
  if (!r.ok || !r.body) throw new Error(`almacenamiento ${r.status}: ${(await r.text().catch(() => "")).slice(0, 200)}`);
  if (etag && inm && coincide(inm, etag)) { soltar(r); return { estado: 304, etag }; }
  if (rango && (r.status !== 206 || !(r.headers.get("content-range") ?? "").startsWith(`bytes ${rango.desde}-${rango.hasta}/`))) { soltar(r); throw new Error(`almacenamiento ${r.status}: no contestó el trozo pedido`); }
  const largo = Number(r.headers.get("content-length") ?? "");
  return { estado: 200, cuerpo: r.body, etag, largo: Number.isFinite(largo) && largo >= 0 ? largo : null };
}
/* If-None-Match: una lista de ETags (o «*»); comparación débil como pide RFC 9110 para If-None-Match. */
export function coincide(inm: string, etag: string): boolean {
  const limpio = (x: string) => x.trim().replace(/^W\//, "");
  if (inm.trim() === "*") return true;
  return inm.split(",").some((x) => limpio(x) === limpio(etag));
}
