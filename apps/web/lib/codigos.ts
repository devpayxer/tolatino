/* Seguridad · S-94 · Los códigos de 6 números que salen a un teléfono: el de entrar y todos los demás. Emitir y gastar pasan SOLO por aquí (otp_codes).
   Cada código es del aparato que lo pidió (su cookie tl_dev, que solo lee el servidor; aquí, su huella): solo vale desde ahí y solo desde ahí se le gastan intentos.
   Pedir otro anula el anterior del mismo aparato y fin en la misma transacción; usar uno anula todos los de ese teléfono y fin. Vivos a la vez, 3 como mucho: el
   de un aparato que ya entró a esa cuenta nunca lo desplaza uno nuevo. Cada código sirve una vez y solo para el fin con que se pidió. El candado es por fin y
   teléfono: dos usos a la vez van en fila. Se guarda solo la huella del código y se compara en tiempo constante. Guardián codigoUnaSolaVez; prueba codigos-una-vez. */
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PoolClient } from "pg";
import { tx } from "./db";
import { secretoAuth } from "./entorno";

export type FinCodigo = "login" | "phone_change" | "account_delete" | "llavero" | "data_export" | "bank_change" | "claim_call";
export type ResCodigo = "ok" | "codigo_incorrecto" | "codigo_vencido" | "demasiados";
type Q = Pick<PoolClient, "query">;
type Tope = { codigo: "espera" | "demasiados"; seg?: number } | null;
/* De quién es la petición: el aparato (tl_dev; sin él no hay código que valga) y la IP que puso nginx. */
export type Quien = { aparato: string | null; ip: string | null };
export const CODIGO_MIN = 10;
export const REENVIO_SEG = 30;
export const MAX_VIVOS = 3;
export const MAX_INTENTOS_CODIGO = 5;
/* Fallos en una hora: por aparato, por red y, muy arriba, por teléfono entre todos. Con los topes de pedir, los aparatos nuevos no llegan solos al del teléfono:
   8 códigos (5 y 3 de reclamo) por 5 intentos son 40. */
export const MAX_INTENTOS_APARATO_HORA = 15;
export const MAX_INTENTOS_RED_HORA = 30;
export const MAX_INTENTOS_TELEFONO_HORA = 50;

/* Cuántos se pueden pedir en una hora (y en un día). `conocido`: un aparato que ya entró a esa cuenta tiene su cupo propio, que nadie más gasta. El del reclamo va al
   teléfono de un NEGOCIO, que no es de quien lo pide: su cuenta es aparte y más corta. */
const TOPES = { normal: { tel: 5, dia: 1000, ip: 20 }, claim_call: { tel: 3, dia: 5, ip: 5 }, conocido: { tel: 5, dia: 1000 } } as const;

export const huellaCodigo = (tel: string, codigo: string) => createHmac("sha256", secretoAuth()).update(`${tel}:${codigo}`).digest("hex");
const huellaAparato = (a: string) => createHmac("sha256", secretoAuth()).update(`aparato:${a}`).digest("hex");
const candado = (c: PoolClient, tel: string, fin: FinCodigo) => c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`codigo:${fin}:${tel}`]);

/* Todos los vivos de ese teléfono y ese fin dejan de valer. */
export const anularCodigos = (c: PoolClient, tel: string, fin: FinCodigo) =>
  c.query(`update otp_codes set used_at = now() where phone = $1 and purpose = $2 and used_at is null`, [tel, fin]);

/* ¿Este aparato ya entró a la cuenta de ese teléfono? Uno bloqueado por el equipo no cuenta. Para reclamar un negocio, nunca: ese teléfono no es de quien pide. */
async function esConocido(c: Q, tel: string, fin: FinCodigo, aparato: string): Promise<boolean> {
  if (fin === "claim_call") return false;
  return !!(await c.query(`select 1 from sessions s join users u on u.id = s.user_id where u.phone = $1 and s.device = $2::uuid and not s.blocked
     and not exists (select 1 from blocked_devices b where b.device = s.device and b.lifted_at is null) limit 1`, [tel, aparato])).rowCount;
}

/* Los topes de pedir: null = puede. */
export async function topeDePedir(c: Q, tel: string, fin: FinCodigo, q: Quien): Promise<Tope> {
  if (!q.aparato) return { codigo: "demasiados" };
  if (await esConocido(c, tel, fin, q.aparato)) {
    const x = (await c.query<{ ultimo: number | null; hora: number }>(
      `select extract(epoch from clock_timestamp() - max(created_at))::float as ultimo, count(*)::int as hora
         from otp_codes where phone = $1 and aparato = $2 and conocido and created_at > now() - interval '1 hour'`, [tel, huellaAparato(q.aparato)])).rows[0];
    if (x?.ultimo != null && x.ultimo < REENVIO_SEG) return { codigo: "espera", seg: Math.ceil(REENVIO_SEG - x.ultimo) };
    return (x?.hora ?? 0) >= TOPES.conocido.tel ? { codigo: "demasiados" } : null;
  }
  const t = fin === "claim_call" ? TOPES.claim_call : TOPES.normal;
  const x = (await c.query<{ ultimo: number | null; hora: number; dia: number; ip: number }>(
    `select extract(epoch from clock_timestamp() - max(created_at) filter (where phone = $1))::float as ultimo,
            count(*) filter (where phone = $1 and created_at > now() - interval '1 hour')::int as hora,
            count(*) filter (where phone = $1)::int as dia,
            count(*) filter (where ip = $2::inet and created_at > now() - interval '1 hour')::int as ip
       from otp_codes where (phone = $1 or ip = $2::inet) and not conocido and created_at > now() - interval '1 day' and ($3::text <> 'claim_call' or purpose = 'claim_call')`, [tel, q.ip, fin])).rows[0];
  if (x?.ultimo != null && x.ultimo < REENVIO_SEG) return { codigo: "espera", seg: Math.ceil(REENVIO_SEG - x.ultimo) };
  return (x?.hora ?? 0) >= t.tel || (x?.dia ?? 0) >= t.dia || (x?.ip ?? 0) >= t.ip ? { codigo: "demasiados" } : null;
}

/* Guarda el código nuevo y anula el anterior de ese aparato, en la misma transacción. Los topes se vuelven a mirar con el candado: dos pedidos a la vez no los pasan. */
export async function emitirCodigo(x: Quien & { tel: string; fin: FinCodigo; huella: string; canal: "sms" | "pruebas" | "revision" }): Promise<Tope> {
  return tx(async (c) => {
    await candado(c, x.tel, x.fin);
    const tope = await topeDePedir(c, x.tel, x.fin, x);
    if (tope || !x.aparato) return tope;
    const ap = huellaAparato(x.aparato), conocido = await esConocido(c, x.tel, x.fin, x.aparato);
    await c.query(`update otp_codes set used_at = now() where phone = $1 and purpose = $2 and aparato = $3 and used_at is null`, [x.tel, x.fin, ap]);
    // Con el nuevo quedan MAX_VIVOS como mucho: se van primero los de aparatos nuevos, del más viejo al más reciente.
    await c.query(`update otp_codes set used_at = now() where id in (select o.id from otp_codes o where o.phone = $1 and o.purpose = $2 and o.used_at is null and o.expires_at > clock_timestamp()
       order by o.conocido desc, o.created_at desc, o.id desc offset $3)`, [x.tel, x.fin, MAX_VIVOS - 1]);
    await c.query(`insert into otp_codes (phone, purpose, code_hash, ip, channel, aparato, conocido, created_at, expires_at) values ($1, $2, $3, $4::inet, $5, $6, $7, clock_timestamp(), clock_timestamp() + make_interval(mins => $8))`,
      [x.tel, x.fin, x.huella, x.ip, x.canal, ap, conocido, CODIGO_MIN]);
    return null;
  });
}

/* El vivo de ese teléfono y ese fin que pidió ESTE aparato, con el candado puesto hasta que termine la transacción de quien llama. */
export async function codigoVivo(c: PoolClient, tel: string, fin: FinCodigo, aparato: string | null) {
  await candado(c, tel, fin);
  if (!aparato) return null;
  return (await c.query<{ id: string; code_hash: string; attempts: number; channel: string; conocido: boolean }>(
    `select id::text, code_hash, attempts, channel, conocido from otp_codes where phone = $1 and purpose = $2 and aparato = $3 and used_at is null and expires_at > clock_timestamp()
      order by created_at desc, otp_codes.id desc limit 1 for update`, [tel, fin, huellaAparato(aparato)])).rows[0] ?? null;
}

/* Gasta el código dentro de la transacción de quien llama. Quien recibe algo distinto de «ok» RETORNA (no lanza): si se deshace, el intento fallido no contaría. */
export async function gastarCodigo(c: PoolClient, tel: string, fin: FinCodigo, codigo: string, q: Quien): Promise<ResCodigo> {
  if (!/^\d{6}$/.test(codigo)) return "codigo_incorrecto";
  const f = await codigoVivo(c, tel, fin, q.aparato);
  if (!f || !q.aparato) return "codigo_vencido";
  const n = (await c.query<{ tel: number; aparato: number; red: number }>(
    `select coalesce(sum(attempts) filter (where phone = $1), 0)::int as tel, coalesce(sum(attempts) filter (where aparato = $2), 0)::int as aparato,
            coalesce(sum(attempts) filter (where ip = $3::inet and not conocido), 0)::int as red
       from otp_codes where (phone = $1 or aparato = $2 or ip = $3::inet) and created_at > now() - interval '1 hour'`, [tel, huellaAparato(q.aparato), q.ip])).rows[0]!;
  if (f.attempts >= MAX_INTENTOS_CODIGO || n.tel >= MAX_INTENTOS_TELEFONO_HORA || n.aparato >= MAX_INTENTOS_APARATO_HORA || (!f.conocido && n.red >= MAX_INTENTOS_RED_HORA)) return "demasiados";
  const a = Buffer.from(f.code_hash, "hex"), b = Buffer.from(huellaCodigo(tel, codigo), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) { await c.query("update otp_codes set attempts = attempts + 1 where id = $1::bigint", [f.id]); return "codigo_incorrecto"; }
  await anularCodigos(c, tel, fin); // el usado y los de cualquier otro aparato
  return "ok";
}
