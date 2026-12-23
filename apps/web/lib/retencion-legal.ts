import "server-only";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { cifrar } from "./cifrado";
import { db } from "./db";
import { borrarCopiaAparte, guardarCopiaAparte, leerObjeto, mediosListos } from "./medios";

/* Seguridad · S-47 · Lo retenido por protección de menores se conserva aparte (1123, retencion_legal). La fila entra sola con el veredicto «rechazar ·
   menores» (disparador de photo_reviews); aquí se hace lo que la base no puede: su copia aparte (privado/legal/<id de la retención>.jpg) y los datos de la
   cuenta, cifrados, en la misma transacción que la retuvo y antes de confirmarla. Si el almacén no contesta, la retención queda igual y el barrido la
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

/* Los datos de la cuenta, cifrados. «sin datos» si la cuenta ya se borró. */
async function datosDe(c: Q, quien: string | null): Promise<Buffer> {
  const u = quien ? (await c.query<{ phone: string | null; email: string | null; nombre: string | null; purgada: boolean }>(
    `select phone, email::text, nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), '') as nombre, purged_at is not null as purgada from users where id = $1::uuid`, [quien])).rows[0] : undefined;
  if (!u || u.purgada) return cifrar(JSON.stringify({ v: 1, datos: "sin datos" }));
  const S = (await c.query<{ ip: string | null; desde: string; hasta: string; app: string; agente: string | null }>(
    `select host(ip) as ip, created_at as desde, last_seen_at as hasta, app, left(user_agent, 300) as agente from sessions where user_id = $1::uuid order by last_seen_at desc limit 200`, [quien])).rows;
  return cifrar(JSON.stringify({ v: 1, cuenta: quien, telefono: u.phone, nombre: u.nombre, correo: u.email, sesiones: S }));
}

/* Completa la retención de una foto, si la tiene: su copia y los datos de la cuenta. En la transacción de quien la retuvo (o la del barrido). `datos`: los
   bytes, si quien llama ya los tiene. Con `exigir`, sin copia lanza (el equipo la quita de lo público después: sin copia no cambia nada). */
export async function conservar(c: PoolClient, mediaId: string, o: { datos?: Buffer; exigir?: boolean } = {}): Promise<"hecha" | "pendiente" | "nada"> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "retencion" });
  const r = (await c.query<{ id: string | null; copiada: boolean; con_datos: boolean; quien: string | null }>(
    `select id::text, copiada, con_datos, quien::text from retencion_por_hacer($1::uuid)`, [mediaId])).rows[0];
  if (!r?.id) return "nada";
  if (!r.con_datos) await c.query(`select retencion_anotar_datos($1::uuid, $2::bytea)`, [r.id, await datosDe(c, r.quien)]);
  if (r.copiada) return "hecha";
  let datos = o.datos ?? null, falta = false;
  try {
    if (!datos) {
      const m = (await c.query<{ url: string; rev: string | null }>(`select url, rev_llave as rev from media where id = $1::uuid`, [mediaId])).rows[0];
      const { llaveDeUrl } = await import("./fotos-privadas");
      const llaves = m ? [m.rev, llaveDeUrl(m.url)].filter((x): x is string => !!x) : [];
      for (const k of llaves) {
        try { datos = await leerObjeto(k); break; } catch (e) { if (!/^almacenamiento 404\b/.test(String((e as Error)?.message ?? e))) throw e; }
      }
      falta = !datos;
    }
    if (datos) await guardarCopiaAparte(r.id, datos);
  } catch (e) {
    if (o.exigir) throw e;
    console.error("[retencion] una copia queda para el barrido");
    return "pendiente";
  }
  if (falta && o.exigir) throw new Error("almacenamiento 404: la foto no está");
  await c.query(`select retencion_anotar_copia($1::uuid, $2::text)`, [r.id, datos ? huella(datos) : null]);
  return "hecha";
}

/* Antes de vaciar una cuenta: lo retenido que ella subió guarda sus datos (si no los tenía). La transacción de la purga ya declaró al sistema. */
export async function datosAntesDePurgar(c: PoolClient, cuenta: string): Promise<void> {
  await ponerAcceso(c, { sistema: "purga" });
  const F = (await c.query<{ id: string }>(`select id::text from retencion_legal where quien_subio = $1::uuid and estado <> 'levantada' and datos_cifrados is null`, [cuenta])).rows;
  for (const x of F) await c.query(`select retencion_anotar_datos($1::uuid, $2::bytea)`, [x.id, await datosDe(c, cuenta)]);
}

/* El barrido (lib/barrido.ts, cada minuto): completa lo que quedó sin copia o sin datos, saca de lo público lo retenido que siga ahí, y saca la copia de
   lo que un Admin levantó. Cada una por su cuenta. */
const TANDA = 20;
export async function barrerRetenciones(): Promise<{ copiadas: number; publicas: number; levantadas: number }> {
  const out = { copiadas: 0, publicas: 0, levantadas: 0 };
  if (!mediosListos()) return out;
  const U = await import("./barrido-uno"), B = new U.Fallos("retenciones"), S = { sistema: "barrido" } as const;
  const P = (await qAcceso<{ m: string }>(S, `select media_id::text as m from retencion_legal
      where estado <> 'levantada' and ((copiada_at is null and sin_archivo_at is null) or datos_cifrados is null) order by puesta_at limit ${TANDA}`)).rows;
  for (const x of P) await B.uno(`copia ${x.m}`, async () => { if ((await txAcceso(S, (c) => conservar(c, x.m))) === "hecha") out.copiadas++; });
  const V = (await qAcceso<{ id: string; url: string; status: string; w: number | null; var_widths: number[] | null }>(S,
    `select m.id::text, m.url, m.status, m.w, m.var_widths from retencion_legal r join media m on m.id = r.media_id
      where r.estado <> 'levantada' and (r.copiada_at is not null or r.sin_archivo_at is not null) and m.purged_at is null and m.status = 'removed' and m.rev_llave is null
        and not m.private and m.url like '/medios/n/%' order by r.puesta_at limit ${TANDA}`)).rows;
  const { moverAPrivada } = await import("./fotos-privadas");
  for (const x of V) await B.uno(`publica ${x.id}`, async () => { if ((await moverAPrivada(x)) !== null) out.publicas++; });
  const L = (await qAcceso<{ id: string }>(S, `select id::text from retencion_legal where estado = 'levantada' and copia_fuera_at is null order by levantada_at limit ${TANDA}`)).rows;
  for (const x of L) await B.uno(`levantada ${x.id}`, async () => { await sacarCopiaLevantada(x.id); out.levantadas++; });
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
