import type { PoolClient } from "pg";
/* E-4 · Una cita por asignar: la llevaba alguien que ya no está y nadie la tomó todavía. En su archivo, sin importar nada del ciclo: la usan constantes que se arman al cargar (citas-salidas ›
   SIN_MARCAR), y desde citas.ts, en el ciclo, llegaba vacía. */
export const POR_ASIGNAR = `(o.member_id is null and exists (select 1 from cita_relevos z where z.operation_id = o.id))`;
/* Quién hace un servicio son los marcados (staff_services s) que están en el equipo HOY: la marca de quien ya salió queda de historial y no cuenta. Si no queda nadie marcado, lo toma quien
   recibe citas. Pasó el 25 dic: salía la única persona marcada y su trabajo empezado no lo podía tomar nadie. */
export const MARCA_VIVA = `exists (select 1 from business_members eq where eq.id = s.member_id and eq.status = 'active')`;
/* Para darle una cita a alguien: tampoco cuenta la de quien ya está saliendo (no recibe nada nuevo). */
export const MARCA_LIBRE = `exists (select 1 from business_members eq where eq.id = s.member_id and eq.status = 'active' and eq.leaving is null)`;
/* El dueño, por su cuenta de hoy: es quien puede cancelar un trabajo empezado que quedó sin nadie. */
export const esDuenoHoy = async (c: Pick<PoolClient, "query">, negocio: string, usuario: string | null): Promise<boolean> => !!usuario && !!(await c.query(
  `select 1 from business_members where business_id = $1 and kind = 'owner' and status = 'active' and cuenta_que_queda(user_id) = cuenta_que_queda($2::uuid)`, [negocio, usuario])).rowCount;
export const SIN_QUIEN = { ok: false as const, msg: { es: "Primero asigna a alguien: quien la llevaba ya no está en tu equipo.", en: "Assign someone first: whoever had it is no longer on your team." } };
/* Ningún paso de la cita (marcarla, el estimado, el total por escrito) sin decir quién la atiende. */
export const sinNadie = async (c: Pick<PoolClient, "query">, op: string): Promise<boolean> => !!(await c.query(`select 1 from operations o where o.id = $1::bigint and ${POR_ASIGNAR}`, [op])).rowCount;
