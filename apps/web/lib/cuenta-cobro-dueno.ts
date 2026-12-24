import "server-only";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { db } from "./db";
import { qAcceso } from "./acceso-db";

/* 24 dic · Una cuenta de cobro por dueño (1144). Al cambiar businesses.owner_user_id la base guarda la cuenta viva en stripe_accounts_past (trigger negocio_cambia_cuenta) y el
   negocio queda sin cuenta: a la vista y sin cobrar con tarjeta, hasta que el dueño nuevo conecta la suya. Lo cobrado antes sigue con la cuenta que lo cobró (payments.cuenta_cobro).
   Guardián cuentaDelDuenoNuevo. */
type Q = { query: PoolClient["query"] };

/* La clave de la cuenta que se va a crear. idem lleva al dueño: dos personas (la que sale y la que llega) nunca reciben la misma cuenta de Stripe. */
export async function claveDeCuenta(negocio: string): Promise<{ clave: string; idem: string; dueno: string | null; anterior: boolean }> {
  const r = (await db().query<{ clave: string; dueno: string | null; anterior: boolean }>(`select clave, dueno::text as dueno, anterior from cuenta_cobro_clave($1)`, [negocio])).rows[0];
  if (!r) throw new Error("ese negocio no existe");
  return { ...r, idem: `${r.clave}-${createHash("sha256").update(r.dueno ?? "sin-dueno").digest("hex").slice(0, 12)}` };
}
/* Dentro de la transacción que guarda la cuenta: el dueño sigue siendo el mismo (el negocio queda tomado hasta el final). */
export async function mismoDueno(c: PoolClient, negocio: string, dueno: string | null): Promise<boolean> {
  const b = (await c.query<{ d: string | null }>(`select owner_user_id::text as d from businesses where id = $1 for update`, [negocio])).rows[0];
  return !!b && b.d === dueno;
}
/* ¿Hubo otra cuenta de cobro antes (de otro dueño)? Solo sí o no: el panel del dueño nuevo no ve cuál. */
export async function huboCuentaAnterior(negocio: string): Promise<boolean> {
  return !!(await db().query<{ a: boolean }>(`select anterior as a from cuenta_cobro_clave($1)`, [negocio])).rows[0]?.a;
}
/* La cuenta con la que se hizo el primer cobro de una operación: lo que se cobra o se devuelve después de ella va a la misma. `cobra`: si Stripe todavía la deja cobrar (si no, se
   arregla en el local; nunca se pasa a otra cuenta). Nula: no tiene cobros con tarjeta. */
export async function cuentaDeOperacion(c: Q, op: string): Promise<{ cuenta: string; cobra: boolean } | null> {
  const r = (await c.query<{ a: string | null; on: boolean }>(`select o.a, cuenta_cobra(o.a) as on from (select operacion_cuenta_cobro($1::bigint) as a) o`, [op])).rows[0];
  return r?.a ? { cuenta: r.a, cobra: r.on } : null;
}
/* Super Admin › Negocio 360° › Dinero: las cuentas de los dueños anteriores (lo que cobraron sigue siendo suyo; el equipo todavía puede pausar sus pagos al banco). */
export type CuentaAnterior = { id: string; dueno: string; banco: string | null; desde: string; hasta: string; pausada: boolean; motivo: string | null; recibe: boolean };
export async function cuentasAnteriores(staffId: string, negocio: string): Promise<CuentaAnterior[]> {
  return (await qAcceso<CuentaAnterior>({ equipo: staffId },
    `select p.id::text, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), '—') as dueno, p.bank_last4 as banco,
            to_char(p.from_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde, to_char(p.until_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hasta,
            p.payouts_paused as pausada, p.paused_reason as motivo, p.payouts_enabled as recibe
       from stripe_accounts_past p left join users u on u.id = p.owner_user_id where p.business_id = $1 and p.restored_at is null order by p.until_at desc, p.id desc limit 20`, [negocio])).rows;
}
