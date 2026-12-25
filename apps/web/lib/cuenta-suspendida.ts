import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cookieSegura } from "./cookie-segura";
import { qAcceso } from "./acceso-db";
import { db } from "./db";
import { secretoAuth } from "./entorno";
import { totalPagaSql } from "./reparto-comun";

/* 24 dic (S-92) · Una cuenta suspendida (o baneada) entra SOLO a lo suyo que nadie le puede quitar: ver por qué y hasta cuándo, apelar, bajar sus datos, borrar su cuenta
   y mirar lo que tiene con dinero en curso. No es una sesión: yo() (lib/cuenta.ts) sigue diciendo que no hay nadie, así que todo lo demás está cerrado en el servidor sin
   que cada pantalla se acuerde. Es una ficha firmada (HMAC con AUTH_SECRET, separada por «cuenta-suspendida:») que verificarCodigo da a quien acaba de probar su teléfono
   con el código por SMS: 60 min, solo en ese dispositivo (tl_dev) y en una cookie httpOnly que el navegador solo manda bajo RUTA_SUSPENDIDA. Cada uso vuelve a mirar la
   base: si la suspensión terminó, la cuenta se borró o el dispositivo está bloqueado, ya no sirve. Guardián cuentaSuspendidaSoloLoSuyo. */
export const RUTA_SUSPENDIDA = "/entrar/suspendida";
const COOKIE = "tl_sp", MINUTOS = 60, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const firma = (cuerpo: string, dev: string) => createHmac("sha256", secretoAuth()).update(`cuenta-suspendida:${cuerpo}:${dev}`).digest("base64url");

export async function abrirSuspendida(uid: string, dev: string): Promise<void> {
  const cuerpo = `${uid}.${Math.floor(Date.now() / 1000) + MINUTOS * 60}`;
  (await cookies()).set(COOKIE, `${cuerpo}.${firma(cuerpo, dev)}`, { httpOnly: true, sameSite: "strict", secure: await cookieSegura(), path: RUTA_SUSPENDIDA, maxAge: MINUTOS * 60 });
}
export async function cerrarSuspendida(): Promise<void> { (await cookies()).delete({ name: COOKIE, path: RUTA_SUSPENDIDA }); }

export type Suspendida = { id: string; phone: string; first_name: string | null; last_name: string | null; nick: string | null; hasta: string | null; baneada: boolean; tz: string; sancion: string | null };
export async function yoSuspendido(): Promise<Suspendida | null> {
  const jar = await cookies(), m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(jar.get(COOKIE)?.value ?? "");
  const dev = jar.get("tl_dev")?.value ?? "";
  if (!m || !UUID.test(dev)) return null;
  const a = Buffer.from(m[3]!), b = Buffer.from(firma(`${m[1]}.${m[2]}`, dev));
  if (a.length !== b.length || !timingSafeEqual(a, b) || Number(m[2]) * 1000 < Date.now()) return null;
  return (await db().query<Suspendida>(
    `select u.id::text, u.phone, u.first_name, u.last_name, u.nick, to_char(u.status_until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hasta, u.status = 'banned' as baneada, zona_persona(u.id) as tz,
            (select s.id::text from sanctions s where s.target_kind = 'user' and s.target_id = u.id::text and s.lifted_at is null and s.kind in ('susp14', 'ban') order by s.starts_at desc limit 1) as sancion
       from users u where u.id = $1::uuid and u.phone is not null and cuenta_estado(u.status, u.status_until) in ('suspended', 'banned') and (u.delete_at is null or u.delete_at > now())
        and not exists (select 1 from blocked_devices d where d.device = $2::uuid and d.lifted_at is null)`, [m[1], dev])).rows[0] ?? null;
}

/* Lo suyo con dinero de por medio, solo para mirar: lo que sigue en curso y sus reembolsos (los que van en camino, los detenidos y los que ya salieron en los últimos 30 días,
   también a mano o por fuera: la misma cuenta que lib/ayuda-cita.ts y lib/boletos.ts). */
export type EnCurso = { num: string; kind: string; negocio: string; fecha: string | null; total: number; curso: boolean; devuelve: number; parado: number; hecho: number; hechoEl: string | null };
export async function dineroEnCurso(uid: string): Promise<EnCurso[]> {
  return (await qAcceso<EnCurso>({ usuario: uid },
    `select x.number as num, x.kind, x.negocio, to_char(x.scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as fecha, x.total_cents as total, x.curso, x.devuelve, x.parado, x.hecho,
            to_char(x.hecho_el at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "hechoEl"
       from (select o.id, o.number, o.kind, b.name as negocio, o.scheduled_at, coalesce(${totalPagaSql("o")}, 0) as total_cents, r.*,
                    o.status in ('pending', 'change_proposed', 'confirmed') and operacion_en_curso(o.id) and (coalesce(o.total_cents, 0) > 0 or exists (select 1 from payments p where p.operation_id = o.id)) as curso
               from operations o left join businesses b on b.id = o.business_id
               cross join lateral (select coalesce(sum(f.amount_cents) filter (where f.status = 'pending' and f.manual_at is null), 0)::int as devuelve,
                                          coalesce(sum(f.amount_cents) filter (where f.status = 'failed' and f.manual_at is null and f.outside_at is null and f.chargeback_at is null and not exists (select 1 from refunds g where g.retry_of = f.id)), 0)::int as parado,
                                          coalesce(sum(f.amount_cents) filter (where (f.status = 'done' or f.manual_at is not null or f.outside_at is not null) and coalesce(f.done_at, f.manual_at, f.outside_at) > now() - interval '30 days'), 0)::int as hecho,
                                          max(coalesce(f.done_at, f.manual_at, f.outside_at)) filter (where (f.status = 'done' or f.manual_at is not null or f.outside_at is not null) and coalesce(f.done_at, f.manual_at, f.outside_at) > now() - interval '30 days') as hecho_el
                                     from payments p join refunds f on f.payment_id = p.id where p.operation_id = o.id) r
              where o.user_id = $1::uuid) x
      where x.curso or x.devuelve > 0 or x.parado > 0 or x.hecho > 0 order by x.scheduled_at desc nulls last, x.id desc limit 50`, [uid])).rows;
}
