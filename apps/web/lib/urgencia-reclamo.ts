import "server-only";
import { esSuNegocio } from "./su-persona";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { avisar } from "./avisos";
import { cfgSql, valor } from "./config";
import { db, tx } from "./db";
import { notaLinea } from "./nota-linea";
import { PROMETIDA_SQL } from "./urgencia-ronda";

/* 24 dic · Urgencias (0738) · Lo que pasa DESPUÉS de que un negocio dejó una urgencia. Todo vive en su fila de request_targets y nada se borra:
   · «La dirección está mal» (motivo al soltar): no cuenta para la pausa. La persona lo ve y puede decir que no fue así: entonces sí cuenta. No es una puerta.
   · La pausa (em_suelta_n caídas en 24 horas): el negocio pide que el equipo la mire; el equipo la quita con un motivo, que queda en el registro.
   · «No ha llegado nadie»: el negocio contesta con su foto del lugar y una línea; el equipo ve los dos lados, y se le marca si se repite (del mismo negocio o de la misma persona).
   Comparado con DoorDash (una entrega mal marcada se disputa con la foto y deja de contar) y Uber (una cancelación con motivo válido no baja la tasa; la revisión se pide desde el aviso). */
type Bi = { es: string; en: string };
type R = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string): R => ({ ok: false, msg: { es, en } });
const E_NUM = /^E-\d{1,10}$/, C_NUM = /^C-\d{1,10}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CUENTA = "t.fell_at > now() - interval '24 hours' and t.fell_why in ('cancelled', 'late') and t.fell_forgiven_at is null";

/* La marca «la dirección está mal» sobre la caída que acaba de anotar la cancelación, en SU transacción (app/panel/acciones-urgencias.ts la llama desde alGuardar). */
export async function marcarDireccion(c: PoolClient, negocio: string, cita: string): Promise<void> {
  await c.query(`update request_targets t set fell_why = 'address' from operations o where o.number = $2 and o.business_id = $1 and t.fell_op = o.id and t.business_id = $1 and t.fell_why = 'cancelled'`, [negocio, cita]);
}

/* La persona: «La dirección está bien». */
export async function direccionBien(userId: string, numero: string): Promise<R> {
  if (!E_NUM.test(numero)) return no("Esa urgencia no existe.", "That emergency does not exist.");
  const u = await db().query(`update request_targets t set fell_why = 'cancelled', denied_at = now() from service_requests r where r.id = t.request_id and r.user_id = $1::uuid and r.number = $2 and r.mode = 'em' and t.fell_why = 'address' and t.denied_at is null`, [userId, numero]);
  return u.rowCount ? { ok: true } : no("Esto ya se anotó.", "This is already noted.");
}

/* El panel: cómo está este negocio. `n` en las últimas 24 horas contra el límite `max` (0 = sin límite); pausado; si ya pidió que la miren; y los «no había nadie» que puede contestar. */
// `cita`: la de una urgencia que se está mirando: a qué hora prometió y desde cuándo se le puede cambiar, o por qué ya no va.
export type PausaUrg = { n: number; max: number; pausado: boolean; pedida: boolean; nadie: { numero: string; cita: string; contestada: boolean }[]; cita: { caso: "espera" | "yo" | "otro" | "no" | null; hora: string; desde: string } | null };
export async function pausaDe(negocio: string, cita?: string): Promise<PausaUrg> {
  const C = cita && C_NUM.test(cita) ? (await db().query<NonNullable<PausaUrg["cita"]>>(
    `select case when t.fell_why in ('cancelled', 'address') then 'yo' when t.fell_why is not null then 'otro' when o.status = 'cancelled' and o.cancelled_by = 'user' then 'no'
                 when o.status = 'confirmed' and coalesce(o.status_detail, '') in ('', 'road') then 'espera' end as caso,
            to_char(${PROMETIDA_SQL} at time zone c.timezone, 'FMHH12:MI AM') as hora, to_char((${PROMETIDA_SQL} + make_interval(mins => ${cfgSql("em_nollego_min")})) at time zone c.timezone, 'FMHH12:MI AM') as desde
       from operations o join cities c on c.id = o.city_id left join request_targets t on t.fell_op = o.id and t.business_id = $1
      where o.number = $2 and o.business_id = $1 and o.kind = 'appointment' and o.details ? 'emer'`, [negocio, cita])).rows[0] ?? null : null;
  const max = await valor("em_suelta_n");
  const a = (await db().query<{ n: number; pedida: boolean }>(`select count(*)::int as n, coalesce(bool_or(t.review_asked_at is not null), false) as pedida from request_targets t where t.business_id = $1 and ${CUENTA}`, [negocio])).rows[0]!;
  const nadie = (await db().query<PausaUrg["nadie"][number]>(
    `select r.number as numero, o.number as cita, t.reply_at is not null as contestada from request_targets t join service_requests r on r.id = t.request_id join operations o on o.id = t.fell_op
      where t.business_id = $1 and t.fell_why = 'not_there' and t.fell_at > now() - interval '7 days' order by t.fell_at desc limit 5`, [negocio])).rows;
  return { n: a.n, max, pausado: max > 0 && a.n >= max, pedida: a.pedida, nadie, cita: C };
}
export async function pedirRevision(negocio: string): Promise<R> {
  const u = await db().query(`update request_targets t set review_asked_at = now() where t.business_id = $1 and ${CUENTA} and t.review_asked_at is null`, [negocio]);
  return u.rowCount ? { ok: true } : no("Ya se pidió, o no hay nada que mirar.", "It was already asked, or there is nothing to review.");
}
/* La foto es privada, subida por quien contesta y todavía sin dueño. */
export async function contestarNoHabia(negocio: string, cita: string, actorId: string, nota: string, foto: string): Promise<R> {
  if (!C_NUM.test(cita)) return no("Esa visita no existe.", "That visit does not exist.");
  if (!UUID.test(foto)) return no("Agrega tu foto del lugar.", "Add your photo of the place.");
  const texto = String(nota ?? "").replace(/\s+/g, " ").trim().slice(0, 200), limpio = notaLinea(texto, 200);
  if (!limpio.ok) return limpio;
  const u = await db().query(
    `update request_targets t set reply_at = now(), reply_note = nullif($3, ''), reply_photo = m.id from operations o, media m
      where o.number = $2 and o.business_id = $1 and t.fell_op = o.id and t.business_id = $1 and t.fell_why = 'not_there' and t.reply_at is null
        and m.id = $4::uuid and m.uploaded_by = $5::uuid and m.private and m.owner_kind = 'user' and m.status = 'visible'
        and not exists (select 1 from operations a where a.kind = 'appointment' and a.details ? 'ausencia' and a.details #>> '{ausencia,foto}' = m.id::text)`, [negocio, cita, texto, foto, actorId]);
  return u.rowCount ? { ok: true } : no("Ya contestaste, o la foto ya no está. Actualiza la pantalla.", "You already answered, or the photo is gone. Refresh the screen.");
}

/* ── El equipo ── Negocios en pausa o que piden revisión, y los «no había nadie» con los dos lados. Nunca la persona, su dirección ni su nota: solo el número de la urgencia, la ciudad y el
   negocio; «repite» cuenta en 90 días sin decir quién es. */
export type CaidasAdmin = {
  negocios: { id: string; nombre: string; ciudad: string; n: number; pausado: boolean; pide: boolean; suyo: boolean }[];
  nadie: { numero: string; negocio: string; ciudad: string; at: string; nota: string | null; foto: string | null; delNegocio: number; deLaPersona: number; contestada: boolean; tz: string }[];
};
export async function caidasAdmin(s: Staff, ciudad: string | null): Promise<CaidasAdmin | null> {
  if (!s.puede("colas", "ver")) return null;
  const c = ciudad && /^[a-z0-9-]{2,20}$/.test(ciudad) ? ciudad : null, max = await valor("em_suelta_n");
  const negocios = (await db().query<CaidasAdmin["negocios"][number]>(
    `select b.id, b.name as nombre, b.city_id as ciudad, count(*)::int as n, ($3::int > 0 and count(*) >= $3::int) as pausado, bool_or(t.review_asked_at is not null) as pide, b.id = any(sus_negocios($4::uuid)) as suyo
       from request_targets t join businesses b on b.id = t.business_id where ${CUENTA} and ($1::text is null or b.city_id = $1) and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[]))
      group by b.id, b.name, b.city_id having bool_or(t.review_asked_at is not null) or ($3::int > 0 and count(*) >= $3::int) order by 6 desc, 4 desc, b.id limit 30`, [c, s.cities, max, s.id])).rows;
  const nadie = (await db().query<CaidasAdmin["nadie"][number]>(
    `select r.number as numero, b.name as negocio, r.city_id as ciudad, to_char(t.fell_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, t.reply_note as nota, t.reply_at is not null as contestada, (select z.timezone from cities z where z.id = r.city_id) as tz,
            case when t.reply_photo is not null and not (b.id = any(sus_negocios($3::uuid))) then '/api/medios/privada/' || t.reply_photo::text end as foto,
            (select count(*)::int from request_targets z where z.business_id = t.business_id and z.fell_why = 'not_there' and z.fell_at > now() - interval '90 days') as "delNegocio",
            (select count(*)::int from request_targets z join service_requests y on y.id = z.request_id where y.user_id = r.user_id and z.fell_why = 'not_there' and z.fell_at > now() - interval '90 days') as "deLaPersona"
       from request_targets t join service_requests r on r.id = t.request_id join businesses b on b.id = t.business_id
      where t.fell_why = 'not_there' and t.fell_at > now() - interval '7 days' and ($1::text is null or r.city_id = $1) and (cardinality($2::text[]) = 0 or r.city_id = any($2::text[]))
      order by t.fell_at desc limit 30`, [c, s.cities, s.id])).rows;
  return { negocios, nadie };
}
export async function quitarPausa(s: Staff, negocio: string, motivo: string): Promise<R> {
  if (!s.puede("colas", "aprobar")) return no("No tienes ese permiso.", "You do not have that permission.");
  const m = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 300);
  if (m.length < 4) return no("Escribe el motivo: queda en el registro.", "Write the reason: it goes in the log.");
  const r = await tx(async (c): Promise<R> => {
    const b = (await c.query<{ ciudad: string }>(`select city_id as ciudad from businesses where id = $1`, [negocio])).rows[0];
    if (!b || (s.cities.length && !s.cities.includes(b.ciudad))) return no("Ese negocio no existe.", "That business does not exist.");
    if (await esSuNegocio(c, s.id, negocio)) return no("Es un negocio tuyo: lo mira otra persona del equipo.", "This is your business: another team member reviews it.");
    const u = await c.query(`update request_targets t set fell_forgiven_at = now(), fell_forgiven_by = $2::uuid, fell_forgiven_why = $3 where t.business_id = $1 and ${CUENTA}`, [negocio, s.id, m]);
    if (!u.rowCount) return no("Ya no tiene nada que contar.", "There is nothing counting any more.");
    await auditar(c, { actor: s.id, action: "urgencias.quitar_pausa", targetKind: "business", targetId: negocio, city: b.ciudad, after: { caidas: u.rowCount }, reason: m });
    return { ok: true };
  });
  if (r.ok) {
    const L = (await db().query<{ id: string }>(`select user_id::text as id from business_members where business_id = $1 and status = 'active' and kind = 'owner'`, [negocio])).rows;
    for (const u of L) await avisar(u.id, "biz_em_libre", {}, { href: `/panel/${negocio}/hoy` });
  }
  return r;
}
