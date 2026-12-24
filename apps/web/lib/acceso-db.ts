import "server-only";
import { createHmac } from "node:crypto";
import type { PoolClient, QueryResult, QueryResultRow } from "pg";
import { tx } from "./db";

/* E5 (decisión BM) · Quién pide, para las tablas con RLS (packages/db/rls.json; docs/diseno/plan/base-acceso.md §3).
   La app entra a la base con tolatino_app (sin bypassrls): en una tabla delicada (papeles y antecedentes del repartidor, op_private) la base solo deja
   ver o escribir las filas de quien la transacción declara, y sin declaración ninguna (falla cerrada). Este archivo es el ÚNICO que pone
   «tolatino.acceso» (guardián rlsTablasDelicadas): el servidor lo declara DESPUÉS de comprobar el permiso como siempre (la sesión, el dueño del negocio,
   puede() del equipo, la firma del webhook); la base es la segunda capa, no la que decide.
     usuario:<uuid>   la persona con su sesión: sus filas.
     negocio:<id>     el panel del negocio (ya se comprobó que la persona es del negocio): las filas de las operaciones de ese negocio.
     equipo:<uuid>    el Super Admin (ya pasó puede(); la ciudad la filtra la consulta): todas.
     sistema:<algo>   barrido, webhook verificado, purga, fusión, exportación: todas.
   set_config(…, true) dura lo que la transacción: por eso solo dentro de una (txAcceso abre la suya; ponerAcceso exige que ya haya una abierta).
   Seguridad · S-03 (0468) · La base solo cree lo que el servidor FIRMA: junto al texto va «tolatino.acceso_firma» = HMAC-SHA256 con la llave del entorno
   (DB_ACCESO_LLAVE, la misma que roles.sh deja en la tabla acceso_llave, que solo lee el dueño) sobre «<texto>|<pid de la conexión>|<now() en µs>».
   pid y now() los da la base en esta misma transacción: la firma vale solo para ella. Sin firma que case, acceso_texto() es '' y la base no deja ver
   ni escribir nada (cierra en falso). Sin llave en el entorno, ponerAcceso lanza: nunca declara sin firmar. */
export type Acceso = { usuario: string } | { negocio: string } | { equipo: string } | { sistema: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ETIQUETA = /^[a-z0-9][a-z0-9_.-]{0,59}$/;
const NEGOCIO = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/;

/** El texto de «tolatino.acceso» (lo que lee la base: acceso_usuario(), acceso_negocio(), acceso_ve_todo()). Un id que no tiene su forma no se declara. */
export function textoAcceso(a: Acceso): string {
  if ("usuario" in a && UUID.test(a.usuario)) return `usuario:${a.usuario.toLowerCase()}`;
  if ("equipo" in a && UUID.test(a.equipo)) return `equipo:${a.equipo.toLowerCase()}`;
  if ("negocio" in a && NEGOCIO.test(a.negocio)) return `negocio:${a.negocio}`;
  if ("sistema" in a && ETIQUETA.test(a.sistema)) return `sistema:${a.sistema}`;
  throw new Error("acceso: quién pide no tiene forma");
}

const LLAVE = /^[0-9a-f]{64,128}$/i;
/** La llave del entorno (hex de 32 a 64 bytes). Sin ella, lanza: ninguna declaración sale sin firma (cierra en falso). */
function llaveAcceso(): Buffer {
  const h = process.env.DB_ACCESO_LLAVE ?? "";
  if (!LLAVE.test(h)) throw new Error("acceso: falta DB_ACCESO_LLAVE (la llave que firma quién pide) en los secretos del entorno");
  return Buffer.from(h, "hex");
}

/** La firma de quién pide para UNA transacción: HMAC-SHA256 de «<texto>|<pid>|<now() en µs>» (lo mismo que calcula acceso_texto() en la base, 0468). */
export function firmaAcceso(texto: string, pid: string, microsegundos: string, llave: Buffer = llaveAcceso()): string {
  return createHmac("sha256", llave).update(`${texto}|${pid}|${microsegundos}`, "utf8").digest("hex");
}

/** Declara quién pide en la transacción ABIERTA de c (si no hay una, lanza: fuera de una transacción set_config local no dura ni a la consulta siguiente).
    Dentro de una, now() es la hora del begin y statement_timestamp() la de esta consulta; en una consulta suelta son la misma. */
export async function ponerAcceso(c: PoolClient, a: Acceso): Promise<void> {
  const texto = textoAcceso(a), llave = llaveAcceso();
  const t = await c.query<{ en_tx: boolean; pid: string; us: string }>(
    `select now() < statement_timestamp() as en_tx, pg_backend_pid()::text as pid, ((extract(epoch from now()) * 1000000)::bigint)::text as us`);
  const x = t.rows[0];
  if (x?.en_tx !== true) throw new Error("acceso: ponerAcceso va dentro de una transacción (tx/txAcceso)");
  const r = await c.query<{ ok: boolean }>(
    `select set_config('tolatino.acceso', $1, true) is not null and set_config('tolatino.acceso_firma', $2, true) is not null as ok`,
    [texto, firmaAcceso(texto, x.pid, x.us, llave)]);
  if (r.rows[0]?.ok !== true) throw new Error("acceso: la base no tomó quién pide");
}

/** Si la transacción ABIERTA de c ya declaró quién pide. Quien completa la declaración de una transacción ajena (un cobro dentro de la de otro, el
    webhook) declara solo si no la hay: nunca cambia ni rebaja una declaración que ya está. */
export async function hayAcceso(c: PoolClient): Promise<boolean> {
  // Por acceso_texto(): lo que la base da por declarado (con S-03, solo lo firmado); nunca el texto suelto.
  const r = await c.query<{ x: string | null }>(`select acceso_texto() as x`);
  return !!r.rows[0]?.x;
}

/** Quién pide ahora en la transacción de c, para volver a ponerlo con volverAcceso: quien trabaja dentro de la transacción de otro con su propia declaración
    le devuelve la suya al terminar. Se lee por acceso_texto() (solo lo firmado) y se vuelve a declarar con ponerAcceso, con su firma. */
export async function accesoPuesto(c: PoolClient): Promise<Acceso | null> {
  const x = (await c.query<{ x: string | null }>(`select acceso_texto() as x`)).rows[0]?.x ?? "", i = x.indexOf(":"), v = x.slice(i + 1);
  const k = x.slice(0, Math.max(i, 0));
  return k === "usuario" ? { usuario: v } : k === "equipo" ? { equipo: v } : k === "negocio" ? { negocio: v } : k === "sistema" ? { sistema: v } : null;
}
/** Sin declaración previa, se quita la firma: la transacción queda como si nadie hubiera declarado (acceso_texto() solo da por bueno lo firmado). */
export async function volverAcceso(c: PoolClient, a: Acceso | null): Promise<void> {
  if (a) return ponerAcceso(c, a);
  await c.query(`select set_config('tolatino.acceso_firma', '', true)`);
}

/** Una transacción con quién pide ya declarado. */
export function txAcceso<T>(a: Acceso, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  return tx(async (c) => { await ponerAcceso(c, a); return fn(c); });
}

/** Una sola consulta con quién pide (su propia transacción corta). */
export function qAcceso<R extends QueryResultRow = QueryResultRow>(a: Acceso, texto: string, valores: unknown[] = []): Promise<QueryResult<R>> {
  // nosemgrep: tolatino-sql-con-texto-interpolado — paso directo: el texto lo revisa la regla en cada llamada a qAcceso (sumidero propio en semgrep/tolatino.yml)
  return txAcceso(a, (c) => c.query<R>(texto, valores));
}
