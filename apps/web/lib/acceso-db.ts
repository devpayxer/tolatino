import "server-only";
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
   set_config(…, true) dura lo que la transacción: por eso solo dentro de una (txAcceso abre la suya; ponerAcceso exige que ya haya una abierta). */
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

/** Declara quién pide en la transacción ABIERTA de c (si no hay una, lanza: fuera de una transacción set_config local no dura ni a la consulta siguiente).
    Dentro de una, now() es la hora del begin y statement_timestamp() la de esta consulta; en una consulta suelta son la misma. */
export async function ponerAcceso(c: PoolClient, a: Acceso): Promise<void> {
  const r = await c.query<{ en_tx: boolean }>(
    `select set_config('tolatino.acceso', $1, true) is not null and now() < statement_timestamp() as en_tx`, [textoAcceso(a)]);
  if (r.rows[0]?.en_tx !== true) throw new Error("acceso: ponerAcceso va dentro de una transacción (tx/txAcceso)");
}

/** Si la transacción ABIERTA de c ya declaró quién pide. Quien completa la declaración de una transacción ajena (un cobro dentro de la de otro, el
    webhook) declara solo si no la hay: nunca cambia ni rebaja una declaración que ya está. */
export async function hayAcceso(c: PoolClient): Promise<boolean> {
  const r = await c.query<{ x: string | null }>(`select current_setting('tolatino.acceso', true) as x`);
  return !!r.rows[0]?.x;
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
