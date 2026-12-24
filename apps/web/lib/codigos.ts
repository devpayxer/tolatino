/* Seguridad · S-94 · Los códigos de 6 números que salen a un teléfono: el de entrar y todos los demás. Emitir y gastar pasan SOLO por aquí (otp_codes).
   Por teléfono y por fin hay a lo más UN código vivo: pedir otro anula los anteriores en la misma transacción, y al usar uno no queda ninguno. Cada código sirve una
   vez y solo para el fin con que se pidió. Tope de intentos por código y por teléfono. El candado es por fin y teléfono: dos usos a la vez van en fila.
   El código se guarda solo como huella y se compara en tiempo constante. Guardián codigoUnaSolaVez; prueba codigos-una-vez. */
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PoolClient } from "pg";
import { tx } from "./db";
import { secretoAuth } from "./entorno";

export type FinCodigo = "login" | "phone_change" | "account_delete" | "llavero" | "data_export" | "bank_change" | "claim_call";
export type ResCodigo = "ok" | "codigo_incorrecto" | "codigo_vencido" | "demasiados";
export const CODIGO_MIN = 10;
export const REENVIO_SEG = 30;
export const MAX_INTENTOS_CODIGO = 5;
export const MAX_INTENTOS_TELEFONO_HORA = 15;

/* Cuántos se pueden pedir. El del reclamo va al teléfono de un NEGOCIO, que no es de quien lo pide: su cuenta es aparte y más corta. */
const TOPES = { normal: { tel: 5, dia: 1000, ip: 20 }, claim_call: { tel: 3, dia: 5, ip: 5 } } as const;

export const huellaCodigo = (tel: string, codigo: string) => createHmac("sha256", secretoAuth()).update(`${tel}:${codigo}`).digest("hex");
/* El tope por teléfono se cuenta en tres grupos: entrar, reclamar un negocio (lo pide otra persona) y lo que se confirma con la sesión abierta. Así los fallos de un
   tercero en uno no dejan a la persona sin los otros. */
const GRUPO = (x: string) => `(case when ${x} in ('login', 'claim_call') then ${x} else 'sesion' end)`;
const candado = (c: PoolClient, tel: string, fin: FinCodigo) => c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`codigo:${fin}:${tel}`]);

/* Los vivos de ese teléfono y ese fin dejan de valer. */
export const anularCodigos = (c: PoolClient, tel: string, fin: FinCodigo) =>
  c.query(`update otp_codes set used_at = now() where phone = $1 and purpose = $2 and used_at is null`, [tel, fin]);

/* Los topes de pedir: null = puede. */
export async function topeDePedir(c: Pick<PoolClient, "query">, tel: string, fin: FinCodigo, ip: string | null): Promise<{ codigo: "espera" | "demasiados"; seg?: number } | null> {
  const t = fin === "claim_call" ? TOPES.claim_call : TOPES.normal;
  const x = (await c.query<{ ultimo: number | null; hora: number; dia: number; ip: number }>(
    `select extract(epoch from clock_timestamp() - max(created_at) filter (where phone = $1))::float as ultimo,
            count(*) filter (where phone = $1 and created_at > now() - interval '1 hour')::int as hora,
            count(*) filter (where phone = $1)::int as dia,
            count(*) filter (where ip = $2::inet and created_at > now() - interval '1 hour')::int as ip
       from otp_codes where (phone = $1 or ip = $2::inet) and created_at > now() - interval '1 day' and ($3::text <> 'claim_call' or purpose = 'claim_call')`, [tel, ip, fin])).rows[0];
  if (x?.ultimo != null && x.ultimo < REENVIO_SEG) return { codigo: "espera", seg: Math.ceil(REENVIO_SEG - x.ultimo) };
  return (x?.hora ?? 0) >= t.tel || (x?.dia ?? 0) >= t.dia || (x?.ip ?? 0) >= t.ip ? { codigo: "demasiados" } : null;
}

/* Guarda el código nuevo y anula los anteriores, en la misma transacción. Los topes se vuelven a mirar con el candado: dos pedidos a la vez no dejan dos vivos. */
export async function emitirCodigo(x: { tel: string; fin: FinCodigo; huella: string; ip: string | null; canal: "sms" | "pruebas" | "revision" }): Promise<{ codigo: "espera" | "demasiados"; seg?: number } | null> {
  return tx(async (c) => {
    await candado(c, x.tel, x.fin);
    const tope = await topeDePedir(c, x.tel, x.fin, x.ip);
    if (tope) return tope;
    await anularCodigos(c, x.tel, x.fin);
    await c.query(`insert into otp_codes (phone, purpose, code_hash, ip, channel, created_at, expires_at) values ($1, $2, $3, $4::inet, $5, clock_timestamp(), clock_timestamp() + make_interval(mins => $6))`,
      [x.tel, x.fin, x.huella, x.ip, x.canal, CODIGO_MIN]);
    return null;
  });
}

/* El vivo de ese teléfono y ese fin, con el candado puesto hasta que termine la transacción de quien llama. */
export async function codigoVivo(c: PoolClient, tel: string, fin: FinCodigo) {
  await candado(c, tel, fin);
  return (await c.query<{ id: string; code_hash: string; attempts: number; channel: string }>(
    `select id::text, code_hash, attempts, channel from otp_codes where phone = $1 and purpose = $2 and used_at is null and expires_at > clock_timestamp() order by created_at desc, otp_codes.id desc limit 1 for update`, [tel, fin])).rows[0] ?? null;
}

/* Gasta el código dentro de la transacción de quien llama. Quien recibe algo distinto de «ok» RETORNA (no lanza): si se deshace, el intento fallido no contaría. */
export async function consumirCodigo(c: PoolClient, tel: string, fin: FinCodigo, codigo: string): Promise<ResCodigo> {
  if (!/^\d{6}$/.test(codigo)) return "codigo_incorrecto";
  const f = await codigoVivo(c, tel, fin);
  if (!f) return "codigo_vencido";
  const n = (await c.query<{ n: number }>(`select coalesce(sum(attempts), 0)::int as n from otp_codes where phone = $1 and ${GRUPO("purpose")} = ${GRUPO("$2::text")} and created_at > now() - interval '1 hour'`, [tel, fin])).rows[0]!.n;
  if (f.attempts >= MAX_INTENTOS_CODIGO || n >= MAX_INTENTOS_TELEFONO_HORA) return "demasiados";
  const a = Buffer.from(f.code_hash, "hex"), b = Buffer.from(huellaCodigo(tel, codigo), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) { await c.query("update otp_codes set attempts = attempts + 1 where id = $1::bigint", [f.id]); return "codigo_incorrecto"; }
  await anularCodigos(c, tel, fin); // el usado y cualquier otro que quedara vivo
  return "ok";
}
