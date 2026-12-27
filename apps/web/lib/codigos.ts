/* Seguridad · S-94 · Los códigos de 6 números que salen a un teléfono: el de entrar y todos los demás. Emitir y gastar pasan SOLO por aquí (otp_codes).
   Cada código es del aparato que lo pidió (su cookie tl_dev, que solo lee el servidor; aquí, su huella): solo vale desde ahí y solo desde ahí se le gastan intentos.
   Pedir otro anula el anterior del mismo aparato y fin en la misma transacción; usar uno anula todos los de ese teléfono y fin. Lo que pide
   un aparato nunca toca el código vivo de otro (S-116): cada uno tiene el suyo, con su vencimiento y sus intentos, y los fallos se cuentan además por cuenta. Vivos a la vez, 3 por teléfono y fin; con las plazas llenas, el nuevo no sale. Cada código sirve una vez y solo para el fin con que se pidió. Los candados son por
   teléfono, por aparato y por red, siempre en ese orden: dos usos a la vez van en fila y ningún tope se pasa pidiendo o probando a la vez. Se guarda solo la huella del código y se compara en tiempo constante. Guardián codigoUnaSolaVez; prueba codigos-una-vez. */
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { PoolClient } from "pg";
import { tx } from "./db";
import { secretoAuth } from "./entorno";

export type FinCodigo = "login" | "phone_change" | "account_delete" | "llavero" | "data_export" | "biz_transfer" | "bank_change" | "claim_call";
export type ResCodigo = "ok" | "codigo_incorrecto" | "codigo_vencido" | "demasiados";
type Q = Pick<PoolClient, "query">;
type Tope = { codigo: "espera" | "demasiados"; seg?: number; hoy?: boolean; vivo?: boolean } | null;
/* De quién es la petición: el aparato (tl_dev; sin él no hay código que valga) y la IP que puso nginx.
   `alLlegar`: qué hacer cuando un fallo llega al tope del día. `porHoy`: avisa que lo que frenó es ese tope. `porGarantia`: que el código sale por la vía garantizada. `trato`: con qué topes se midió, los de un conocido o los de uno nuevo. */
export type Quien = { aparato: string | null; ip: string | null; alLlegar?: () => void; porHoy?: () => void; porGarantia?: () => void; trato?: (conocido: boolean) => void };
export const CODIGO_MIN = 10;
export const REENVIO_SEG = 30;
export const MAX_INTENTOS_CODIGO = 5;
/* Vivos a la vez de un teléfono y un fin: 3, y de ellos 2 de aparatos conocidos y 1 de los nuevos. Las plazas van aparte: uno de fuera no le ocupa la suya a quien ya entró, y lo que se le contesta
   no depende de si ese número tiene cuenta. Uno con sus intentos acabados ya no ocupa. */
export const MAX_VIVOS = 3;
export const MAX_VIVOS_CONOCIDOS = 2;
export const MAX_VIVOS_NUEVOS = 1;
/* Fallos en una hora: por aparato, por red y, muy arriba, por teléfono entre los aparatos nuevos. A uno que ya entró a esa cuenta solo lo frenan los suyos: los de otros nunca lo
   dejan fuera, y los suyos no les cuentan a los demás. Con los topes de pedir, los aparatos nuevos no llegan solos al del teléfono:
   8 códigos (5 y 3 de reclamo) por 5 intentos son 40. */
export const MAX_INTENTOS_APARATO_HORA = 15;
export const MAX_INTENTOS_RED_HORA = 30;
export const MAX_INTENTOS_TELEFONO_HORA = 50;
/* S-116 · Los de una cuenta, sumados entre todos sus aparatos conocidos: tener varios códigos vivos no da más oportunidades que los 10 códigos de la hora (10 por 5). Uno solo no llega: lo frenan antes sus 15. */
export const MAX_INTENTOS_CUENTA_HORA = 50;
/* Fallos en un día con un teléfono desde aparatos nuevos: al llegar, solo se frenan ellos; el que ya entró sigue igual. */
export const MAX_FALLOS_DIA = 100;
/* Códigos en una hora para un teléfono desde una misma red, en aparatos nuevos: una sola red no se lleva los del teléfono. */
export const MAX_ENVIOS_RED_TELEFONO = 3;

/* Cuántos se pueden pedir en una hora (y en un día). `conocido`: un aparato que ya entró a esa cuenta tiene su cupo propio, que nadie de fuera gasta; `juntos`, entre todos los de esa cuenta. El del reclamo va al
   teléfono de un NEGOCIO, que no es de quien lo pide: su cuenta es aparte y más corta. */
const TOPES = { normal: { tel: 5, dia: 1000, ip: 20 }, claim_call: { tel: 3, dia: 5, ip: 5 }, conocido: { tel: 5, juntos: 8, dia: 24 } } as const;
/* El cupo de los conocidos es común: uno solo no gasta más que su parte (5 de 8 en la hora; en el día, la mitad, 12 de 24) y, acabado el común o su mitad, cada uno conserva un código por hora,
   3 al día como mucho. Los de esa vía tienen su sitio aparte: 2 por hora y 6 al día entre todos los de la cuenta, y solo los 5 aparatos usados más recientemente (S-116).
   Con el común suman 10 por hora y 30 al día: ningún SMS ni intento más por existir esa vía. */
export const MAX_GARANTIZADOS_DIA = 3;
export const MAX_GARANTIZADOS_CUENTA_DIA = 6;
export const MAX_GARANTIZADOS_CUENTA_HORA = 2;
export const APARATOS_GARANTIZADOS = 5;

export const huellaCodigo = (tel: string, codigo: string) => createHmac("sha256", secretoAuth()).update(`${tel}:${codigo}`).digest("hex");
const huellaAparato = (a: string) => createHmac("sha256", secretoAuth()).update(`aparato:${a}`).digest("hex");
const candado = (c: PoolClient, que: "tel" | "aparato" | "red", cual: string) => c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`codigo:${que}:${cual}`]);

/* Todos los vivos de ese teléfono y ese fin dejan de valer. */
export const anularCodigos = (c: PoolClient, tel: string, fin: FinCodigo) =>
  c.query(`update otp_codes set used_at = now() where phone = $1 and purpose = $2 and used_at is null`, [tel, fin]);

/* ¿Este aparato ya entró a la cuenta de ese teléfono? Uno bloqueado por el equipo, que hace más de lo que dura una sesión que no entra, o al que se le cerró la sesión a distancia después, no cuenta. Para reclamar un negocio, nunca: ese teléfono no es de quien pide. */
async function esConocido(c: Q, tel: string, fin: FinCodigo, aparato: string): Promise<boolean> {
  if (fin === "claim_call") return false;
  return !!(await c.query(`select 1 from sessions s join users u on u.id = s.user_id where u.phone = $1 and s.device = $2::uuid and not s.blocked and s.expires_at > now() and (s.signed_out_at is null or s.salio_solo)
     and not exists (select 1 from sessions r where r.user_id = s.user_id and r.device = s.device and r.signed_out_at >= s.created_at and not r.salio_solo)
     and not exists (select 1 from blocked_devices b where b.device = s.device and b.lifted_at is null) limit 1`, [tel, aparato])).rowCount;
}

/* ¿Está entre los aparatos conocidos de esa cuenta que se usaron más recientemente? La misma regla de conocido que esConocido. */
async function entreLosRecientes(c: Q, tel: string, aparato: string): Promise<boolean> {
  return !!(await c.query(`select 1 from (select s.device from sessions s join users u on u.id = s.user_id where u.phone = $1 and s.device is not null and not s.blocked and s.expires_at > now() and (s.signed_out_at is null or s.salio_solo)
     and not exists (select 1 from sessions r where r.user_id = s.user_id and r.device = s.device and r.signed_out_at >= s.created_at and not r.salio_solo)
     and not exists (select 1 from blocked_devices b where b.device = s.device and b.lifted_at is null)
     group by s.device order by max(s.last_seen_at) desc, s.device limit $3) d where d.device = $2::uuid`, [tel, aparato, APARATOS_GARANTIZADOS])).rowCount;
}

/* La red de una IP: en IPv6, su /64 (a cada conexión le dan el bloque entero, así que cambiar de dirección dentro de él no es cambiar de red); en IPv4, la IP. */
export function redDe(ip: string | null): string | null {
  if (!ip || isIP(ip) !== 6) return ip;
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip); if (v4) return v4[1]!;
  const [a, b] = ip.split("::"), A = a ? a.split(":") : [], B = b ? b.split(":") : [];
  return (b === undefined ? A : [...A, ...Array<string>(Math.max(0, 8 - A.length - B.length)).fill("0"), ...B]).slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":") + "::";
}

/* ¿Queda plaza para otro código vivo? El de este mismo aparato no cuenta: el nuevo lo reemplaza. Llena = el nuevo no sale; el de otro aparato no se toca. */
async function sinPlaza(c: Q, tel: string, fin: FinCodigo, aparato: string, conocido: boolean): Promise<Tope> {
  const x = (await c.query<{ todos: number; suyos: number; seg: number | null }>(
    `select count(*)::int as todos, count(*) filter (where conocido = $4)::int as suyos, extract(epoch from coalesce(min(expires_at) filter (where conocido = $4), min(expires_at)) - clock_timestamp())::float as seg
       from otp_codes where phone = $1 and purpose = $2 and aparato is distinct from $3 and used_at is null and expires_at > clock_timestamp() and attempts < $5`, [tel, fin, huellaAparato(aparato), conocido, MAX_INTENTOS_CODIGO])).rows[0]!;
  return x.todos >= MAX_VIVOS || x.suyos >= (conocido ? MAX_VIVOS_CONOCIDOS : MAX_VIVOS_NUEVOS) ? { codigo: "espera", seg: Math.max(1, Math.ceil(x.seg ?? 1)), vivo: true } : null;
}

/* Los topes de pedir: null = puede. */
export async function topeDePedir(c: Q, tel: string, fin: FinCodigo, q: Quien): Promise<Tope> {
  q = { ...q, ip: redDe(q.ip) };
  if (!q.aparato) return { codigo: "demasiados" };
  const conoce = await esConocido(c, tel, fin, q.aparato);
  q.trato?.(conoce);
  if (conoce) {
    const x = (await c.query<{ ultimo: number | null; hora: number; juntos: number; dia: number; mia: number; gar: number; gart: number; garh: number }>(
      `select extract(epoch from clock_timestamp() - max(created_at) filter (where aparato = $2))::float as ultimo,
              count(*) filter (where aparato = $2 and created_at > now() - interval '1 hour')::int as hora,
              count(*) filter (where created_at > now() - interval '1 hour' and not garantizado)::int as juntos, count(*) filter (where not garantizado)::int as dia,
              count(*) filter (where aparato = $2 and not garantizado)::int as mia, count(*) filter (where aparato = $2 and garantizado)::int as gar, count(*) filter (where garantizado)::int as gart,
              count(*) filter (where garantizado and created_at > now() - interval '1 hour')::int as garh
         from otp_codes where phone = $1 and conocido and created_at > now() - interval '1 day'`, [tel, huellaAparato(q.aparato)])).rows[0];
    if (x?.ultimo != null && x.ultimo < REENVIO_SEG) return { codigo: "espera", seg: Math.ceil(REENVIO_SEG - x.ultimo) };
    const lleno = (x?.hora ?? 0) >= TOPES.conocido.tel || (x?.juntos ?? 0) >= TOPES.conocido.juntos || (x?.dia ?? 0) >= TOPES.conocido.dia || (x?.mia ?? 0) >= TOPES.conocido.dia / 2;
    if (!lleno) return sinPlaza(c, tel, fin, q.aparato, true);
    if ((x?.hora ?? 0) > 0 || (x?.gar ?? 0) >= MAX_GARANTIZADOS_DIA || (x?.gart ?? 0) >= MAX_GARANTIZADOS_CUENTA_DIA || (x?.garh ?? 0) >= MAX_GARANTIZADOS_CUENTA_HORA) return { codigo: "demasiados" };
    if (!(await entreLosRecientes(c, tel, q.aparato))) return { codigo: "demasiados" };
    q.porGarantia?.(); return sinPlaza(c, tel, fin, q.aparato, true);
  }
  const t = fin === "claim_call" ? TOPES.claim_call : TOPES.normal;
  const x = (await c.query<{ ultimo: number | null; hora: number; dia: number; ip: number; mia: number; fallos: number }>(
    `select extract(epoch from clock_timestamp() - max(created_at) filter (where phone = $1))::float as ultimo,
            count(*) filter (where phone = $1 and created_at > now() - interval '1 hour')::int as hora,
            count(*) filter (where phone = $1)::int as dia,
            count(*) filter (where ip = $2::inet and created_at > now() - interval '1 hour')::int as ip,
            count(*) filter (where phone = $1 and ip = $2::inet and created_at > now() - interval '1 hour')::int as mia,
            (select coalesce(sum(f.attempts), 0)::int from otp_codes f where f.phone = $1 and not f.conocido and f.created_at > now() - interval '1 day') as fallos
       from otp_codes where (phone = $1 or ip = $2::inet) and not conocido and created_at > now() - interval '1 day' and ($3::text <> 'claim_call' or purpose = 'claim_call')`, [tel, q.ip, fin])).rows[0];
  if ((x?.fallos ?? 0) >= MAX_FALLOS_DIA) return { codigo: "demasiados", hoy: true };
  if (x?.ultimo != null && x.ultimo < REENVIO_SEG) return { codigo: "espera", seg: Math.ceil(REENVIO_SEG - x.ultimo) };
  return (x?.hora ?? 0) >= t.tel || (x?.dia ?? 0) >= t.dia || (x?.ip ?? 0) >= t.ip || (x?.mia ?? 0) >= MAX_ENVIOS_RED_TELEFONO ? { codigo: "demasiados" } : sinPlaza(c, tel, fin, q.aparato, false);
}

/* Guarda el código nuevo y anula el anterior de ese aparato, en la misma transacción. Los topes se vuelven a mirar con el candado: dos pedidos a la vez no los pasan. */
export async function emitirCodigo(x: Quien & { tel: string; fin: FinCodigo; huella: string; canal: "sms" | "pruebas" | "revision" }): Promise<Tope> {
  x = { ...x, ip: redDe(x.ip) };
  let garantizado = false, medido = false; x.porGarantia = () => { garantizado = true; }; x.trato = (k) => { medido = k; };
  return tx(async (c) => {
    await candado(c, "tel", x.tel);
    if (x.ip) await candado(c, "red", x.ip);
    const tope = await topeDePedir(c, x.tel, x.fin, x);
    if (tope || !x.aparato) return tope;
    const ap = huellaAparato(x.aparato), conocido = await esConocido(c, x.tel, x.fin, x.aparato);
    if (conocido !== medido || (garantizado && !conocido)) return { codigo: "espera", seg: 1 }; // lo olvidaron o entró justo ahora: los topes que pasó no son los suyos
    await c.query(`update otp_codes set used_at = now() where phone = $1 and purpose = $2 and aparato = $3 and used_at is null`, [x.tel, x.fin, ap]);
    await c.query(`insert into otp_codes (phone, purpose, code_hash, ip, channel, aparato, conocido, created_at, expires_at, garantizado) values ($1, $2, $3, $4::inet, $6, $7, $8, clock_timestamp(), clock_timestamp() + make_interval(mins => $9), $5)`,
      [x.tel, x.fin, x.huella, x.ip, garantizado, x.canal, ap, conocido, CODIGO_MIN]);
    return null;
  });
}

/* El vivo de ese teléfono y ese fin que pidió ESTE aparato, con el candado puesto hasta que termine la transacción de quien llama. */
export async function codigoVivo(c: PoolClient, tel: string, fin: FinCodigo, aparato: string | null) {
  await candado(c, "tel", tel);
  if (!aparato) return null;
  return (await c.query<{ id: string; code_hash: string; attempts: number; channel: string; conocido: boolean; ip: string | null }>(
    `select id::text, code_hash, attempts, channel, conocido, host(ip) as ip from otp_codes where phone = $1 and purpose = $2 and aparato = $3 and used_at is null and expires_at > clock_timestamp()
      order by created_at desc, otp_codes.id desc limit 1 for update`, [tel, fin, huellaAparato(aparato)])).rows[0] ?? null;
}

/* Gasta el código dentro de la transacción de quien llama. Quien recibe algo distinto de «ok» RETORNA (no lanza): si se deshace, el intento fallido no contaría. */
export async function gastarCodigo(c: PoolClient, tel: string, fin: FinCodigo, codigo: string, q: Quien): Promise<ResCodigo> {
  if (!/^\d{6}$/.test(codigo)) return "codigo_incorrecto";
  const f = await codigoVivo(c, tel, fin, q.aparato);
  if (!f || !q.aparato) return "codigo_vencido";
  // La red cuenta por donde se pidió y por donde se prueba: pedir desde una y adivinar desde otra no la salta.
  const redes = [...new Set([f.ip, q.ip].map(redDe).filter((x): x is string => !!x))].sort();
  await candado(c, "aparato", q.aparato);
  const conocido = f.conocido && (await esConocido(c, tel, fin, q.aparato)); // si le cerraron la sesión después de pedirlo, ya no
  if (!conocido) for (const r of redes) await candado(c, "red", r);
  const n = (await c.query<{ tel: number; aparato: number; red: number; dia: number; cuenta: number }>(
    `select coalesce(sum(attempts) filter (where phone = $1 and not conocido and hora), 0)::int as tel, coalesce(sum(attempts) filter (where aparato = $2 and hora), 0)::int as aparato,
            coalesce(sum(attempts) filter (where ip = any($3::inet[]) and not conocido and hora), 0)::int as red, coalesce(sum(attempts) filter (where phone = $1 and not conocido), 0)::int as dia,
            coalesce(sum(attempts) filter (where phone = $1 and conocido and hora), 0)::int as cuenta
       from (select o.*, o.created_at > now() - interval '1 hour' as hora from otp_codes o where (o.phone = $1 or o.aparato = $2 or o.ip = any($3::inet[])) and o.created_at > now() - interval '1 day') x`, [tel, huellaAparato(q.aparato), redes])).rows[0]!;
  if (f.attempts >= MAX_INTENTOS_CODIGO || n.aparato >= MAX_INTENTOS_APARATO_HORA || (conocido && n.cuenta >= MAX_INTENTOS_CUENTA_HORA) || (!conocido && (n.tel >= MAX_INTENTOS_TELEFONO_HORA || n.red >= MAX_INTENTOS_RED_HORA || n.dia >= MAX_FALLOS_DIA))) { if (!conocido && n.dia >= MAX_FALLOS_DIA) q.porHoy?.(); return "demasiados"; }
  const a = Buffer.from(f.code_hash, "hex"), b = Buffer.from(huellaCodigo(tel, codigo), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) { await c.query("update otp_codes set attempts = attempts + 1, conocido = $2 where id = $1::bigint", [f.id, conocido]); if (!conocido && n.dia + 1 >= MAX_FALLOS_DIA) q.alLlegar?.(); return "codigo_incorrecto"; }
  await anularCodigos(c, tel, fin); // el usado y los de cualquier otro aparato
  return "ok";
}
