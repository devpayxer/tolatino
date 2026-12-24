import type { PoolClient } from "pg";
/* E-4 · Una cita por asignar: la llevaba alguien que ya no está y nadie la tomó todavía. En su archivo, sin importar nada del ciclo: la usan constantes que se arman al cargar (citas-salidas ›
   SIN_MARCAR), y desde citas.ts, en el ciclo, llegaba vacía. */
export const POR_ASIGNAR = `(o.member_id is null and exists (select 1 from cita_relevos z where z.operation_id = o.id))`;
export const SIN_QUIEN = { ok: false as const, msg: { es: "Primero asigna a alguien: quien la llevaba ya no está en tu equipo.", en: "Assign someone first: whoever had it is no longer on your team." } };
/* Ningún paso de la cita (marcarla, el estimado, el total por escrito) sin decir quién la atiende. */
export const sinNadie = async (c: Pick<PoolClient, "query">, op: string): Promise<boolean> => !!(await c.query(`select 1 from operations o where o.id = $1::bigint and ${POR_ASIGNAR}`, [op])).rowCount;
