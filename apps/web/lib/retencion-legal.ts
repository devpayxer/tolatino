import "server-only";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { join } from "node:path";
import { cifrarAparte, cifrarAparteArchivo, descifrarAparte, descifrarAparteArchivo } from "./cifrado";
import { db } from "./db";
import { bajarAArchivo, borrarCopiaAparte, copiaAparte, guardarCopiaAparte, guardarCopiaAparteArchivo, leerObjeto, mediosListos } from "./medios";

/* Seguridad · S-47 · Lo retenido por protección de menores se conserva aparte (1123, retencion_legal). La fila entra sola con el veredicto «rechazar ·
   menores» (disparador de photo_reviews); aquí se hace lo que la base no puede: su copia aparte (privado/legal/<id de la retención>.jpg) y los datos de la
   cuenta, los dos cifrados (lib/cifrado.ts › cifrarAparte), en la misma transacción que la retuvo y antes de confirmarla. Si el almacén no contesta, la retención queda igual y el barrido la
   completa; hasta entonces su fila y sus archivos no se vacían (retencion_espera: fotosDe y el disparador de media).
   Los demás contextos solo preguntan sí o no (fotoRetenida, contenidoRetenido). Nada de aquí escribe en el registro qué foto es ni por qué.
   Guardián retenidoSeConserva; al revés alrevesRetenido; prueba retenido-se-conserva. */
type Q = Pick<PoolClient, "query">;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;
const huella = (b: Buffer) => createHash("sha256").update(b).digest("hex");

/* ¿Esa foto (por su id o por una llave que lo lleva) está retenida, ella o su contenido? Falla cerrado: lo que no se puede leer cuenta como retenida. */
export async function fotoRetenida(idOLlave: string, c: Q = db()): Promise<boolean> {
  const id = UUID.exec(idOLlave)?.[0];
  if (!id) return false;
  return (await c.query<{ v: boolean }>(`select retencion_viva($1::uuid) as v`, [id])).rows[0]?.v !== false;
}
export async function contenidoRetenido(sha: string, c: Q = db()): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/.test(sha)) return false;
  return (await c.query<{ v: boolean }>(`select retencion_de_sha($1::text) as v`, [sha])).rows[0]?.v !== false;
}
/* El candado de su contenido: quien publica y quien retiene van uno detrás del otro. Antes de tomar la fila. */
export async function candadoRetencion(c: Q, mediaId: string, sha: string | null = null): Promise<void> {
  await c.query(`select retencion_candado($1::uuid, $2::text)`, [mediaId, sha]);
}

/* La base no deja visible un contenido retenido (hint foto_retenida), y aVisible lo dice antes: quien publica o aprueba lo contesta como un rechazo. */
export const esFotoRetenida = (e: unknown): boolean => (e as { hint?: string } | null)?.hint === "foto_retenida" || /esa foto está retenida/.test(String((e as Error)?.message ?? e));

/* La copia aparte, abierta y comparada con su huella; null si no abre o no es la misma. La llave no está en el almacén: sin la app no se ve. */
export function abrirCopia(b: Buffer, id: string, sha: string | null): Buffer | null {
  const d = descifrarAparte(b, id);
  return d && sha && huella(d) === sha ? d : null;
}

/* Lo mismo con un video, por partes y en la carpeta `dir`: devuelve el archivo abierto y comprobado, o null. */
export async function abrirCopiaEnDisco(id: string, sha: string | null, dir: string): Promise<string | null> {
  const cifrada = join(dir, "aparte"), claro = join(dir, "claro");
  return sha && (await bajarAArchivo(copiaAparte(id), cifrada)) && (await descifrarAparteArchivo(cifrada, id, claro)) === sha ? claro : null;
}
/* ¿La copia abre y es la misma? Sin escribirla abierta en ningún sitio. */
async function copiaEntera(id: string, sha: string | null, dir: string): Promise<boolean> {
  const cifrada = join(dir, "aparte");
  return !!sha && (await bajarAArchivo(copiaAparte(id), cifrada)) !== null && (await descifrarAparteArchivo(cifrada, id)) === sha;
}
const enCarpeta = async <T>(f: (dir: string) => Promise<T>): Promise<T> => {
  const { borrarCarpetaSubida, carpetaSubida } = await import("./video-negocio"), dir = await carpetaSubida();
  try { return await f(dir); } finally { await borrarCarpetaSubida(dir); }
};
/* La copia aparte de un video, desde `archivo` o desde su sitio en el almacén, sin tenerlo nunca entero en memoria. Devuelve su huella; null: no está. */
const LLAVE_VIDEO = /^(?:\/medios\/)?((?:privado\/)?v\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\.[0-9a-f]{16})?\.(?:mp4|jpg))$/;
async function copiarVideoAparte(id: string, url: string, archivo?: string): Promise<string | null> {
  const k = LLAVE_VIDEO.exec(url)?.[1];
  return enCarpeta(async (dir) => {
    let claro = archivo ?? null;
    for (const l of claro || !k ? [] : k.startsWith("privado/") ? [k] : [`privado/${k}`, k]) if (await bajarAArchivo(l, join(dir, "original"))) { claro = join(dir, "original"); break; }
    if (!claro) return null;
    const sha = await cifrarAparteArchivo(claro, join(dir, "aparte"), id);
    await guardarCopiaAparteArchivo(id, join(dir, "aparte"));
    return sha;
  });
}

/* Su firma (lib/huella-foto.ts). */
async function anotarFirma(c: Q, id: string, datos: Buffer): Promise<void> {
  const f = await (await import("./retencion-papel")).firmaDeImagen(datos);
  if (f) await c.query(`select retencion_anotar_firma($1::uuid, $2)`, [id, f]);
}

/* Los datos de la cuenta, cifrados. Si la cuenta ya se borró, los que se guardaron antes (`guardados`) o «sin datos». */
async function datosDe(c: Q, quien: string | null, id: string, guardados: Buffer | null = null): Promise<Buffer> {
  const cifrar = (x: unknown) => cifrarAparte(Buffer.from(JSON.stringify(x)), `datos:${id}`);
  const u = quien ? (await c.query<{ phone: string | null; email: string | null; nombre: string | null; purgada: boolean }>(
    `select phone, email::text, nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), '') as nombre, purged_at is not null as purgada from users where id = $1::uuid`, [quien])).rows[0] : undefined;
  if (!u || u.purgada) return guardados ? cifrarAparte(guardados, `datos:${id}`) : cifrar({ v: 1, datos: "sin datos" });
  const S = (await c.query<{ ip: string | null; desde: string; hasta: string; app: string; agente: string | null }>(
    `select host(ip) as ip, created_at as desde, last_seen_at as hasta, app, left(user_agent, 300) as agente from sessions where user_id = $1::uuid order by last_seen_at desc limit 200`, [quien])).rows;
  return cifrar({ v: 1, cuenta: quien, telefono: u.phone, nombre: u.nombre, correo: u.email, sesiones: S });
}

/* Lo que cifró datosDe, abierto: pasa de un papel apartado a su retención. */
export const abrirDatos = (b: Buffer, id: string): Buffer | null => descifrarAparte(b, `datos:${id}`);
/* De los papeles que esperan a un Admin: los datos de la cuenta que los subió (la de `cuenta`, o cualquiera). Con el sistema declarado. */
export async function datosDePapeles(c: Q, cuenta: string | null, max: number | null): Promise<void> {
  const F = (await c.query<{ id: string; quien: string }>(`select id::text, quien_subio::text as quien from retencion_papeles where estado = 'espera' and datos_cifrados is null and quien_subio is not null and ($1::uuid is null or quien_subio = $1::uuid) order by puesta_at limit $2::int`, [cuenta, max])).rows;
  for (const x of F) await c.query(`update retencion_papeles set datos_cifrados = $2::bytea where id = $1::uuid and estado = 'espera' and datos_cifrados is null`, [x.id, await datosDe(c, x.quien, x.id)]);
}

/* Completa la retención de una foto, si la tiene: su copia y los datos de la cuenta. En la transacción de quien la retuvo (o la del barrido). `datos`: los
   bytes, si quien llama ya los tiene. Con `exigir`, sin copia lanza (el equipo la quita de lo público después: sin copia no cambia nada). */
export async function conservar(c: PoolClient, mediaId: string, o: { datos?: Buffer; archivo?: string; exigir?: boolean; cuenta?: Buffer | null } = {}): Promise<"hecha" | "pendiente" | "nada"> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "retencion" });
  const r = (await c.query<{ id: string | null; copiada: boolean; con_datos: boolean; quien: string | null }>(
    `select id::text, copiada, con_datos, quien::text from retencion_por_hacer($1::uuid)`, [mediaId])).rows[0];
  if (!r?.id) return "nada";
  if (!r.con_datos) await c.query(`select retencion_anotar_datos($1::uuid, $2::bytea)`, [r.id, await datosDe(c, r.quien, r.id, o.cuenta)]);
  if (r.copiada) return "hecha";
  let datos = o.datos ?? null, falta = false, deVideo: string | null = null;
  try {
    const v = (await c.query<{ url: string }>(`select url from media where id = $1::uuid and owner_kind = 'video'`, [mediaId])).rows[0];
    if (v) { deVideo = await copiarVideoAparte(r.id, v.url, o.archivo); falta = !deVideo; }
    else if (!datos) {
      const m = (await c.query<{ url: string; rev: string | null }>(`select url, rev_llave as rev from media where id = $1::uuid`, [mediaId])).rows[0];
      const { llaveDeUrl } = await import("./fotos-privadas");
      const llaves = m ? [m.rev, llaveDeUrl(m.url)].filter((x): x is string => !!x) : [];
      for (const k of llaves) {
        try { datos = await leerObjeto(k); break; } catch (e) { if (!/^almacenamiento 404\b/.test(String((e as Error)?.message ?? e))) throw e; }
      }
      // Seguridad · S-84 · Una foto que ya no está en su dirección pública: la de su copia privada.
      if (!datos && m) datos = await (await import("./archivo-publico")).leerMovida(m.url);
      falta = !datos;
    }
    if (datos) { await guardarCopiaAparte(r.id, cifrarAparte(datos, r.id)); await anotarFirma(c, r.id, datos); }
  } catch (e) {
    if (o.exigir) throw e;
    console.error("[retencion] una copia queda para el barrido");
    return "pendiente";
  }
  if (falta && o.exigir) throw new Error("almacenamiento 404: la foto no está");
  await c.query(`select retencion_anotar_copia($1::uuid, $2::text)`, [r.id, deVideo ?? (datos ? huella(datos) : null)]);
  return "hecha";
}

/* Antes de vaciar una cuenta: lo retenido que ella subió guarda sus datos (si no los tenía). La transacción de la purga ya declaró al sistema. */
export async function datosAntesDePurgar(c: PoolClient, cuenta: string): Promise<void> {
  await ponerAcceso(c, { sistema: "purga" });
  const F = (await c.query<{ id: string }>(`select id::text from retencion_legal where quien_subio = $1::uuid and estado <> 'levantada' and datos_cifrados is null`, [cuenta])).rows;
  for (const x of F) await c.query(`select retencion_anotar_datos($1::uuid, $2::bytea)`, [x.id, await datosDe(c, cuenta, x.id)]);
  await datosDePapeles(c, cuenta, null);
}

/* El barrido (lib/barrido.ts, cada minuto): completa lo que quedó sin copia o sin datos, saca de lo público lo retenido que siga ahí, saca la copia de lo que
   un Admin levantó, y una vez al día abre cada copia y la compara con su huella: la que falta o no es la misma deja la tarea fallida (Sistema › Tareas y su
   alerta) hasta que vuelva. Cada una por su cuenta; el registro no dice cuál es. */
const TANDA = 20;
export async function barrerRetenciones(): Promise<{ copiadas: number; publicas: number; levantadas: number; vistas: number }> {
  const out = { copiadas: 0, publicas: 0, levantadas: 0, vistas: 0 };
  if (!mediosListos()) return out;
  const U = await import("./barrido-uno"), B = new U.Fallos("retencion_legal"), S = { sistema: "barrido" } as const;
  let n = 0;
  const P = (await qAcceso<{ m: string }>(S, `select media_id::text as m from retencion_legal
      where estado <> 'levantada' and ((copiada_at is null and sin_archivo_at is null) or datos_cifrados is null) order by puesta_at limit ${TANDA}`)).rows;
  for (const x of P) await B.uno(`copia ${++n}`, async () => { if ((await txAcceso(S, (c) => conservar(c, x.m))) === "hecha") out.copiadas++; });
  const V = (await qAcceso<{ m: string }>(S, `select media_id::text as m from retencion_legal
      where estado <> 'levantada' and fuera_at is null and (copiada_at is not null or sin_archivo_at is not null) order by puesta_at limit ${TANDA}`)).rows;
  for (const x of V) await B.uno(`publica ${++n}`, async () => { if (await (await import("./retencion-decidir")).sacarDeLoPublico(x.m)) out.publicas++; });
  const L = (await qAcceso<{ id: string }>(S, `select id::text from retencion_legal where estado = 'levantada' and copia_fuera_at is null order by levantada_at limit ${TANDA}`)).rows;
  for (const x of L) await B.uno(`levantada ${++n}`, async () => { await sacarCopiaLevantada(x.id); out.levantadas++; });
  // Un video que se ve o espera y cuyo contenido está retenido (se supo su huella después): queda retenido también.
  const W = (await qAcceso<{ id: string }>(S, `select id::text from videos_vivos_retenidos(${TANDA})`)).rows;
  for (const x of W) await B.uno(`igual ${++n}`, async () => { const D = await import("./retencion-decidir"); await D.despuesDeRetener(await D.retenerPorContenido(x.id)); });
  await B.uno("papeles", async () => { await (await import("./retencion-papel")).repasarPapeles(TANDA); });
  const C = (await qAcceso<{ id: string; sha: string | null; video: boolean; firmada: boolean }>(S, `select id::text, copia_sha256 as sha, owner_kind = 'video' as video, firma is not null as firmada from retencion_legal
      where estado <> 'levantada' and copiada_at is not null and (vista_at is null or vista_at < now() - interval '1 day' or falta_at is not null and vista_at < now() - interval '10 minutes')
      order by vista_at nulls first limit ${TANDA}`)).rows;
  for (const x of C) await B.uno(`vista ${++n}`, async () => {
    let foto: Buffer | null = null;
    const igual = x.video ? await enCarpeta((dir) => copiaEntera(x.id, x.sha, dir)) : (foto = abrirCopia(await leerObjeto(copiaAparte(x.id)).catch((e) => { if (/^almacenamiento 404\b/.test(String((e as Error)?.message ?? e))) return Buffer.alloc(0); throw e; }), x.id, x.sha)) !== null;
    // Completa su firma si le falta.
    await txAcceso(S, async (c) => { if (foto && !x.firmada) await anotarFirma(c, x.id, foto); await c.query(`select retencion_anotar_vista($1::uuid, $2::boolean)`, [x.id, igual]); });
    out.vistas++;
  });
  const F = (await qAcceso<{ n: number }>(S, `select count(*)::int as n from retencion_legal where estado <> 'levantada' and falta_at is not null`)).rows[0]?.n ?? 0;
  if (F) await B.uno("copias", async () => { throw new Error(`${F} copia(s) conservada(s) no están o no abren: recupéralas del respaldo (legal/)`); });
  B.fin();
  return out;
}

/* La única salida de una copia aparte: su retención la levantó un Admin (se mira aquí, con su fila tomada) y queda anotada. */
export async function sacarCopiaLevantada(id: string): Promise<void> {
  await txAcceso({ sistema: "retencion" }, async (c) => {
    const r = (await c.query(`select 1 from retencion_legal where id = $1::uuid and estado = 'levantada' and copia_fuera_at is null for update`, [id])).rowCount;
    if (!r) return;
    await borrarCopiaAparte(id);
    await c.query(`select retencion_copia_fuera($1::uuid)`, [id]);
  });
}
