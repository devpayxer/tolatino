import type { PoolClient } from "pg";
import { db } from "./db";
import { pasarela } from "./pagos/pasarela";

/* 23 dic (decisión IV, POR-6) · ¿Este negocio puede cobrar con tarjeta AHORA? La misma condición con la que cada motor cobra: su cuenta de cobro habilitada
   (negocio_cuenta_cobro) y usable en este entorno (una simulada, solo en el sandbox). Sin ella, un depósito puesto queda «esperando tu cuenta de cobro»: el
   panel lo dice y ningún lector del cliente recibe el monto (depositoVisible). No se guarda en ninguna parte: al activarse la cuenta, rige solo. */
export async function cuentaActiva(negocio: string, c: PoolClient | ReturnType<typeof db> = db()): Promise<boolean> {
  const a = (await c.query<{ acct: string }>(`select cuenta as acct from negocio_cuenta_cobro($1) where cobra`, [negocio])).rows[0]?.acct ?? null;
  return !!pasarela.cuentaUsable(a);
}
/* El monto que puede ver el cliente: el puesto si se va a cobrar; 0 si la cuenta no está activa. */
export const depositoVisible = (cents: number, activa: boolean): number => (activa ? cents : 0);
/* Noche, inscripciones, viajes y eventos privados cobran en la app solo con Pro. */
export const esPro = async (negocio: string, c: PoolClient | ReturnType<typeof db> = db()): Promise<boolean> =>
  !!(await c.query(`select 1 from business_stats_cache where business_id = $1 and plan = 'pro'`, [negocio])).rowCount;
/* La cuenta se activó mientras alguien reservaba: su pantalla decía «sin depósito» y ahora se pide. No se cobra nada; la pantalla se refresca y lo enseña. */
export const AHORA_PIDE: [string, string] = ["El negocio ahora pide un pago con tarjeta para apartar. Revisa el total y elige tu tarjeta; no se cobró nada.", "The business now asks for a card payment to hold it. Review the total and choose your card; nothing was charged."];
