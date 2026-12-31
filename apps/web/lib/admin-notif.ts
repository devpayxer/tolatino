import "server-only";
import type { Staff } from "./admin";
import { db } from "./db";
import { usd } from "./dinero-comun";
import { claveReservada } from "./delicado-equipo";
import { nombreOTel } from "./nombre-equipo";

/* ADM-NOTIF · Notificaciones (Super Admin.dc.html secNotif): plantillas por evento (ES/EN, editables con auditoría), los
   envíos de tus ciudades con su estado de SMS, y las reglas. Las cifras salen de `notifications`, nunca inventadas. */
export type GrupoNotif = "crit" | "tx" | "support" | "events" | "community" | "mod" | "biz" | "mkt";
export type Plantilla = { key: string; grp: GrupoNotif; pref: string | null; sms: boolean; title: { es: string; en: string }; body: { es: string; en: string }; editada: boolean; n7: number | null; /* Ig-6 · nulo en los avisos de turno: ahí no se cuenta */
  // 8c · push: va por push; priv: texto genérico por Apple y Google; app: qué app lo abre; sms_mode: siempre (crit) / sin_push (respaldo) / nunca.
  push: boolean; priv: boolean; app: "cliente" | "negocio" | "delivery" | "checkin"; sms_mode: "siempre" | "sin_push" | "nunca"; fija: boolean };
export type Envio = { id: string; tpl: string; uid: string; quien: string; at: string; sms: string; leido: boolean; push: string; abierto: boolean; reservado?: boolean };
const CIUD = "(cardinality($1::text[]) = 0 or n.city_id = any($1::text[]))";

export type Correo = { id: string; tpl: string; to: string; uid: string | null; quien: string | null; at: string; status: string; error: string | null; reservado?: boolean };
/* Un correo de la bandeja para verlo como le llegó a la persona (sandbox y soporte). El enlace de «Confirma tu correo»
   se tapa: el equipo nunca puede confirmar el correo de otra persona. */
export async function correoDe(s: Staff, id: string) {
  if (!/^\d{1,18}$/.test(id)) return null;
  const r = (await db().query<{ id: string; tpl: string; to: string; status: string; at: string; uid: string | null }>(
    `select id::text, tpl, to_email::text as to, status, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, user_id::text as uid
       from email_outbox where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))
        and not (ref_kind = 'support' and exists (select 1 from support_cases sc where sc.number = ref_id and caso_reservado(sc.id, $3::uuid)))`, [id, s.cities, s.id])).rows[0];
  return r ? { ...r, ...sinClave(r.tpl), to: mascara(r.to) } : null; // S-73 · el registro dice qué tipo, cuándo y si salió; el asunto y el texto no se leen
}
/* Correo enmascarado para la lista: a***@dominio.com (el equipo no necesita verlo entero). */
const mascara = (e: string) => { const [u, d] = e.split("@"); return `${(u ?? "").slice(0, 1)}***@${d ?? ""}`; };
/* Seguridad · S-99 · Junto a una persona, la plantilla cuyo nombre ya dice el rubro sale como «Reservado» (la clave tampoco viaja). */
const sinClave = (tpl: string) => (claveReservada(tpl) ? { tpl: "", reservado: true } : { tpl });
export async function datosNotif(s: Staff, tab: "tpl" | "log" | "rules" | "mail" | "push", antes: string | null) {
  const cur = antes && /^\d{1,18}$/.test(antes) ? antes : null;
  const [k, T, L, M, K] = await Promise.all([
    db().query<{ hoy: number; sms: number; pruebas: number; frenados: number; fallos: number; leidos: number; push: number; ahorrados: number }>(
      `select count(*)::int as hoy, count(*) filter (where n.sms_status = 'enviado')::int as sms, count(*) filter (where n.sms_status in ('pruebas', 'pendiente'))::int as pruebas,
              count(*) filter (where n.sms_status in ('apagado', 'silencio', 'baja', 'sin_promo', 'turno'))::int as frenados, count(*) filter (where n.sms_status in ('fallo', 'sin_proveedor'))::int as fallos,
              count(*) filter (where n.read_at is not null)::int as leidos,
              count(*) filter (where n.push_status in ('enviado', 'pruebas'))::int as push, count(*) filter (where n.sms_status = 'ahorrado')::int as ahorrados
         from notifications n where n.created_at > now() - interval '1 day' and n.tpl not in ('turno_hora', 'turno_cambio') and ${CIUD}`, [s.cities]),
    // body: el texto que sale (0599): el que dice hasta cuándo contesta el negocio, si la plantilla lo tiene.
    db().query<Plantilla>(
      `select t.key, t.grp, t.pref, t.sms, t.title, coalesce(t.body_plazo, t.body) as body, t.edited_by is not null as editada, t.push, t.push_private as priv, t.app, t.sms_mode,
              (t.key ~ '^(sal_|biz_sal_|nin_|ninos_|cuenta_)' or t.grp in ('support', 'mod')) as fija,
              case when t.key not in ('turno_hora', 'turno_cambio') then (select count(*)::int from notifications n where n.tpl = t.key and n.tpl not in ('turno_hora', 'turno_cambio') and n.created_at > now() - interval '7 days' and ${CIUD}) end as n7
         from notif_templates t order by array_position(array['crit', 'tx', 'support', 'events', 'community', 'mod', 'biz', 'mkt'], t.grp), coalesce(array_position(array['ord_ok', 'ord_ready', 'ord_way', 'ord_no', 'rsv_ok', 'rsv_alt', 'rsv_otra', 'rsv_prop', 'rsv_prop_ret', 'rsv_no', 'rsv_biz_cx', 'job_reply', 'help_reply', 'help_done', 'mod_hide', 'biz_req', 'biz_help', 'biz_job'], t.key), 99), t.key`, [s.cities]),
    tab === "log" ? db().query<Envio>(
      `select n.id::text, n.tpl, u.id::text as uid, ${nombreOTel("u")} as quien,
              to_char(n.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, n.sms_status as sms, n.read_at is not null as leido, n.push_status as push, n.opened_via = 'push' as abierto
         from notifications n join users u on u.id = n.user_id where ${CIUD} and n.tpl not in ('turno_hora', 'turno_cambio') and ($2::bigint is null or n.id < $2::bigint)
          and not (n.ref_kind = 'support' and exists (select 1 from support_cases sc where n.ref_id = sc.number and caso_reservado(sc.id, $3::uuid))) order by n.id desc limit 41`, [s.cities, cur, s.id]) : Promise.resolve({ rows: [] as Envio[] }),
    tab === "mail" ? db().query<Correo>(
      `select e.id::text, e.tpl, e.to_email::text as to, u.id::text as uid, ${nombreOTel("u")} as quien,
              to_char(e.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, e.status, e.error
         from email_outbox e left join users u on u.id = e.user_id
        where (cardinality($1::text[]) = 0 or e.city_id = any($1::text[])) and ($2::bigint is null or e.id < $2::bigint)
          and not (e.ref_kind = 'support' and exists (select 1 from support_cases sc where sc.number = e.ref_id and caso_reservado(sc.id, $3::uuid))) order by e.id desc limit 41`, [s.cities, cur, s.id]) : Promise.resolve({ rows: [] as Correo[] }),
    db().query<{ hoy: number; pruebas: number; enviados: number; problemas: number }>(
      `select count(*)::int as hoy, count(*) filter (where status = 'pruebas')::int as pruebas, count(*) filter (where status = 'enviado')::int as enviados,
              count(*) filter (where status in ('fallo', 'sin_proveedor'))::int as problemas
         from email_outbox where created_at > now() - interval '1 day' and (cardinality($1::text[]) = 0 or city_id = any($1::text[]))`, [s.cities]),
  ]);
  const lista = tab === "mail" ? M.rows : L.rows;
  // 8c · Notificaciones › Push: cifras por plantilla, app y plataforma (7 días), sin personas.
  const push = tab === "push" ? await (await import("./push/admin")).cifrasPush(s.cities) : null;
  return { kpi: k.rows[0]!, plantillas: T.rows, envios: L.rows.slice(0, 40).map((x) => ({ ...x, ...sinClave(x.tpl) })), correos: M.rows.slice(0, 40).map((x) => ({ ...x, ...sinClave(x.tpl), to: mascara(x.to) })), kmail: K.rows[0]!,
    sig: lista.length > 40 ? lista[39]!.id : null, push };
}
export type DatosNotif = Awaited<ReturnType<typeof datosNotif>>;

/* Las variables que una plantilla puede usar: las de su texto original (ES y EN). Un texto nuevo no puede inventar otras,
   porque el sistema no sabría con qué llenarlas. */
export const variables = (t: string) => [...new Set([...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))];

/* Valores de muestra para «Probar en mi teléfono». */
export const MUESTRA: Record<string, string | { es: string; en: string }> = { resumen: "Hoy en la Comunidad: 3 respuestas y 1 seguidor nuevo.", negocio: "Sabor Dominicano", num: "1042", hora: "7:30 PM", dia: "14/11", alt: "8:00 PM", estado: "te van a llamar", puesto: "Cocinero", tipo: "pedido", cliente: "Marisol", min: "10", motivo: "lenguaje ofensivo",
  // 6j · Eventos
  evento: "Noche de bachata", lugar: "La Terraza", que: "Entrada general: cupo de 100 a 120", pct: "90", vendidos: "90", total: "100", cuantos: "2 boletos", codigo: "TL-KQX-4821",
  // 7i · Soporte y El Compa
  cuando: "hoy antes de las 6 PM", quien: "Dayana", horas: "8", gastado: usd(8000), tope: usd(10000), texto: "¿Abren el domingo?",
  // 0599 · Los avisos al negocio dicen hasta cuándo contesta, con su día (lib/plazo-negocio.ts › venceTxt).
  vence: { es: "las 4:30 PM del 14/11", en: "4:30 PM on 11/14" }, servicio: { es: "Corte", en: "Haircut" }, con: { es: " con Luis", en: " with Luis" }, cuantas: { es: "2 solicitudes de cita", en: "2 booking requests" },
  // 0616 · Otra hora para una visita confirmada: la que tiene y hasta cuándo se contesta.
  antes: { es: "vie 14 nov · 10:00 AM", en: "Fri Nov 14 · 10:00 AM" }, hasta: { es: "4:30 PM del 13/11", en: "4:30 PM on 11/13" },
  // 9l · Avisos y canales
  ultimos: "0123", enlace: "https://tolatino.com/soporte", ciudad: "Hazleton", vistas: "120", ops: "14", resenas: "3", n: "2", item: "Flan de leche", estrellas: "5", rol: "barbero",
  // 9v · Lo que pasó con el dinero (0219, 0220): la prueba no sale con «{dinero}» escrito; en el idioma de quien la recibe.
  dinero: { es: `Te devolvimos ${usd(4500)} a tu tarjeta; tu banco lo muestra en 3–5 días hábiles.`, en: `We refunded ${usd(4500)} to your card; your bank shows it in 3–5 business days.` } };
