import "server-only";
import type { Staff } from "./admin";
import { db } from "./db";
import { esSuNegocio } from "./su-persona";
import { equipo, incidencias, resumenFecha, ultimos } from "./puerta";
import { hora12, nombreCorto, type Bi, type Resultado, type Resumen } from "./puerta-comun";

/* 6g · Super Admin › Eventos y boletos › Modo puerta (secEvt L1005–1056: «en solo lectura, para disputas de "me cobraron y no entré"»):
   las puertas abiertas ahora y las fechas recientes con escaneos (ADENTRO · FALTAN · RECHAZADOS · REPETIDOS), y de una fecha: los últimos
   en la puerta, las sesiones de portero, las incidencias y cada escaneo de un boleto (auditoría de check-ins: quién escaneó qué y cuándo).
   Solo lectura; las ciudades del equipo limitan lo que se ve. Sin teléfonos ni montos. */
const ID = /^\d{1,18}$/;
const CIUDAD = `(cardinality($1::text[]) = 0 or d.city_id = any($1::text[]))`;
export type PuertaAdm = { fecha: string; titulo: Bi; negocio: string; ciudad: string; dia: string; h0: string; abiertas: number; r: Resumen; ahora: boolean };
export async function puertasAdmin(s: Staff): Promise<{ ahora: PuertaAdm[]; recientes: PuertaAdm[] }> {
  const r = (await db().query<{ fecha: string; titulo: Bi; negocio: string; ciudad: string; dia: string; h0: string; abiertas: number; ahora: boolean }>(
    `select d.id::text as fecha, e.title as titulo, b.name as negocio, c.name as ciudad, d.local_date::text as dia, to_char(d.starts_at at time zone c.timezone, 'HH24:MI') as h0,
            (select count(*) from door_sessions x where x.event_date_id = d.id and x.ended_at is null)::int as abiertas,
            now() between d.doors_at - make_interval(hours => cfg_int('puerta_ventana_h')) and d.ends_at + make_interval(hours => cfg_int('puerta_ventana_h')) as ahora
       from event_dates d join events e on e.id = d.event_id join businesses b on b.id = e.business_id join cities c on c.id = d.city_id
      where ${CIUDAD} and d.status in ('scheduled', 'done')
        and ((now() between d.doors_at - make_interval(hours => cfg_int('puerta_ventana_h')) and d.ends_at + make_interval(hours => cfg_int('puerta_ventana_h'))
              and (exists (select 1 from door_sessions x where x.event_date_id = d.id) or e.entry <> 'free'))
          or (d.starts_at > now() - interval '7 days' and d.starts_at < now() and exists (select 1 from door_counts k where k.event_date_id = d.id)))
      order by d.starts_at desc limit 60`, [s.cities])).rows;
  const R = await Promise.all(r.map((x) => resumenFecha(x.fecha)));
  const L = r.map((x, i) => ({ ...x, h0: hora12(x.h0), r: R[i]! }));
  return { ahora: L.filter((x) => x.ahora), recientes: L.filter((x) => !x.ahora) };
}
export async function puertaAdmin(s: Staff, fecha: string) {
  if (!ID.test(String(fecha ?? ""))) return null;
  const x = (await db().query<{ fecha: string; evento: string; titulo: Bi; negocio: string; nid: string; ciudad: string; tz: string; dia: string; h0: string }>(
    `select d.id::text as fecha, e.id::text as evento, e.title as titulo, b.name as negocio, b.id as nid, c.name as ciudad, c.timezone as tz, d.local_date::text as dia, to_char(d.starts_at at time zone c.timezone, 'HH24:MI') as h0
       from event_dates d join events e on e.id = d.event_id join businesses b on b.id = e.business_id join cities c on c.id = d.city_id where d.id = $2::bigint and ${CIUDAD}`, [s.cities, fecha])).rows[0];
  if (!x) return null;
  const [r, ult, eq, inc, pu] = await Promise.all([resumenFecha(fecha), ultimos(fecha, x.tz, true, 30), equipo(fecha, x.tz), incidencias(fecha, x.tz),
    db().query<{ puerta: string; adentro: number; entraron: number; rechazados: number; repetidos: number }>(`select door_name as puerta, inside_n as adentro, entered_n as entraron, rejected_n as rechazados, dup_n as repetidos from door_counts where event_date_id = $1::bigint order by entered_n desc`, [fecha])]);
  return { ...x, h0: hora12(x.h0), r, ultimos: ult, equipo: eq, incidencias: inc, puertas: pu.rows };
}
/* Cada escaneo de un boleto (la ficha del boleto en el Super Admin): resultado VIGENTE, puerta, quién y cuándo. 6h: los de sin conexión con
   la hora del teléfono corregida, cuándo llegaron al servidor, el desfase del reloj (marcado si es grande) y si una subida posterior los
   corrigió (otro portero lo había dejado entrar antes: «repetido»). */
export async function escaneosBoleto(s: Staff, code: string) {
  if (!/^TL-[A-HJ-NP-Z2-9]{3}-[2-9]{4}$/.test(String(code ?? ""))) return [];
  return (await db().query<{ res: Resultado; dir: string; k: number; puerta: string; quien: string; hora: string; dia: string; motivo: string | null; offline: boolean;
    resolucion: string; llego: string; desfase: number | null; desviado: boolean; corregido: boolean }>(
    `select x.result as res, x.direction as dir, x.admits_n as k, x.door_name as puerta, coalesce(f.display_name, nullif(u.first_name, ''), 'Equipo') as quien,
            to_char(x.at_eff at time zone c.timezone, 'HH24:MI') as hora, (x.at_eff at time zone c.timezone)::date::text as dia, x.manual_reason as motivo, x.offline,
            x.resolution as resolucion, to_char(x.at_server at time zone c.timezone, 'HH24:MI') as llego, x.clock_offset_ms as desfase, x.skew as desviado, x.corrected as corregido
       from ticket_scans_ef x join tickets t on t.id = x.ticket_id join cities c on c.id = x.city_id join door_sessions ss on ss.id = x.session_id
       left join door_staff f on f.id = ss.door_staff_id left join users u on u.id = x.user_id
      where t.code = $2 and (cardinality($1::text[]) = 0 or t.city_id = any($1::text[])) order by x.at_eff, x.at_server limit 100`, [s.cities, code])).rows.map((z) => ({ ...z, hora: hora12(z.hora), llego: hora12(z.llego) }));
}

/* 9a-adm · La cola de incidencias de puerta (Super Admin › Eventos y boletos › Incidencias de puerta) y la auditoría de una fecha: lo que las funciones de
   lib/puerta-flujo.ts no dan de una vez. Todo solo lectura, con las ciudades del equipo (s.cities: el selector del encabezado también) y evt:ver. Sin teléfonos,
   correos ni montos. Las cifras salen de UNA consulta que usa el índice de las abiertas (door_incidents_cola_idx): crece con lo abierto, no con la historia. */
export type ResumenInc = { abiertas: number; nuevas: number; enRevision: number; esperando: number; vencidas: number; sinTomar: number; ciudades: number; masVieja: string | null; vencidaEn: string | null };
export async function resumenIncidencias(s: Staff): Promise<ResumenInc> {
  const vacio: ResumenInc = { abiertas: 0, nuevas: 0, enRevision: 0, esperando: 0, vencidas: 0, sinTomar: 0, ciudades: 0, masVieja: null, vencidaEn: null };
  if (!s.puede("evt", "ver")) return vacio;
  const r = (await db().query<ResumenInc>(
    `select count(*)::int as abiertas, (count(*) filter (where i.admin_state = 'nueva'))::int as nuevas, (count(*) filter (where i.admin_state = 'en_revision'))::int as "enRevision",
            (count(*) filter (where i.admin_state = 'esperando_negocio'))::int as esperando, (count(*) filter (where i.due_at < now()))::int as vencidas,
            (count(*) filter (where i.admin_owner_id is null))::int as "sinTomar", count(distinct i.city_id)::int as ciudades,
            to_char(min(i.escalated_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "masVieja",
            (array_agg(c.name order by i.due_at) filter (where i.due_at < now()))[1] as "vencidaEn"
       from door_incidents i join cities c on c.id = i.city_id
      where i.escalated_at is not null and i.admin_state <> 'resuelta' and (cardinality($1::text[]) = 0 or i.city_id = any($1::text[]))`, [s.cities])).rows[0];
  return r ?? vacio;
}
/* A quién se le puede pasar una incidencia: el equipo con permiso para decidirla (evt:aprobar), con alcance sobre la ciudad de ESA incidencia y que no sea de su negocio
   (el equipo no decide lo suyo). */
export async function equipoPuerta(s: Staff, id: string): Promise<{ id: string; nombre: string }[]> {
  if (!s.puede("evt", "ver") || !ID.test(String(id ?? ""))) return [];
  return (await db().query<{ id: string; nombre: string }>(
    `select m.user_id::text as id, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Alguien') || ' · ' || (r.name->>'es') as nombre
       from door_incidents i join staff_members m on m.status = 'active' and (cardinality(m.cities) = 0 or i.city_id = any(m.cities)) join users u on u.id = m.user_id join staff_roles r on r.key = m.role
      where i.id = $2::bigint and i.escalated_at is not null and (cardinality($1::text[]) = 0 or i.city_id = any($1::text[]))
        and exists (select 1 from role_permissions p where p.role = m.role and p.section = 'evt' and p.action = 'aprobar' and p.allowed) and not es_su_negocio(m.user_id, array[i.business_id])
      order by u.first_name, m.user_id limit 50`, [s.cities, id])).rows;
}
/* Lo que hizo el negocio en la puerta de esta fecha (auditoría solo inserción: audit_entries «puerta.*» del evento o del negocio, y lo que el negocio escribió en las
   incidencias de la fecha, leído de la vista del negocio: sin la nota interna). Solo el nombre de quien lo hizo; nunca su teléfono. */
export type AccionNegocio = { key: string; quien: string; accion: string; motivo: string | null; antes: string | null; despues: string | null; hora: string; dia: string; seccion: string | null };
export async function accionesNegocio(s: Staff, fecha: string): Promise<AccionNegocio[]> {
  if (!s.puede("evt", "ver") || !ID.test(String(fecha ?? ""))) return [];
  const r = (await db().query<AccionNegocio & { orden: string }>(
    `with f as (select d.id, d.event_id, e.business_id as neg, c.timezone as tz from event_dates d join events e on e.id = d.event_id join cities c on c.id = d.city_id
                 where d.id = $2::bigint and (cardinality($1::text[]) = 0 or d.city_id = any($1::text[])))
     select * from (
       select 'a' || a.id::text as key, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Equipo') as quien, a.action as accion, a.reason as motivo,
              coalesce(a.before->>'aforo', a.before->>'cierre') as antes, coalesce(a.after->>'aforo', a.after->>'cierre', a.after->>'alcance') as despues,
              to_char(a.at at time zone f.tz, 'HH24:MI') as hora, to_char(a.at at time zone f.tz, 'YYYY-MM-DD') as dia, a.target_kind as seccion, extract(epoch from a.at)::text as orden
         from f join audit_entries a on a.actor_kind = 'user' and a.action like 'puerta.%' and ((a.target_kind = 'event' and a.target_id = f.event_id::text) or (a.target_kind = 'business' and a.target_id = f.neg))
         left join users u on u.id = uuid_o_nulo(a.actor_id)
       union all
       select 'i' || x.id::text, bn.name, 'incidencia.' || x.kind, nullif(x.body, ''), null, null,
              to_char(x.at at time zone f.tz, 'HH24:MI'), to_char(x.at at time zone f.tz, 'YYYY-MM-DD'), 'PI-' || x.incident_id::text, extract(epoch from x.at)::text
         from f join door_incident_events_negocio x on x.event_date_id = f.id and x.by_role = 'negocio' and x.kind in ('escalada', 'respuesta_negocio', 'cerrada') join businesses bn on bn.id = f.neg
     ) z order by z.orden::numeric desc limit 60`, [s.cities, fecha])).rows;
  return r.map(({ orden: _o, ...x }) => ({ ...x, hora: hora12(x.hora) }));
}
/* Lo que el detalle de una incidencia escalada necesita y incidenciaAdmin (puerta-flujo) no trae: la ciudad, quién la tiene y quién la escaló (su nombre corto),
   la puerta y el portero, el plazo exacto y lo que se dijo al resolverla. Una consulta, solo de una incidencia que ya es de las ciudades del equipo. */
export type ExtraInc = { ciudad: string; dueno: string | null; duenoId: string | null; escalo: string | null; motivoEscala: string | null; puerta: string | null; portero: string | null; origen: string; dia: string; h0: string; venceIso: string; resolucion: string | null; fecha: string; suya: boolean };
export async function extraIncidencia(s: Staff, id: string): Promise<ExtraInc | null> {
  if (!s.puede("evt", "ver") || !ID.test(String(id ?? ""))) return null;
  const r = (await db().query<Omit<ExtraInc, "suya"> & { neg: string; dn: string | null; dl: string | null; en: string | null; el: string | null; pn: string | null }>(
    `select c.name as ciudad, ow.first_name as dn, ow.last_name as dl, i.admin_owner_id::text as "duenoId", esc.first_name as en, esc.last_name as el, i.escalation_reason as "motivoEscala",
            ss.door_name as puerta, coalesce(f.display_name, nullif(pu.first_name, '')) as pn, i.source as origen, d.local_date::text as dia, to_char(d.starts_at at time zone c.timezone, 'HH24:MI') as h0,
            to_char(i.due_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "venceIso", i.resolution_reason as resolucion, i.event_date_id::text as fecha, i.business_id as neg
       from door_incidents i join cities c on c.id = i.city_id join event_dates d on d.id = i.event_date_id left join users ow on ow.id = i.admin_owner_id left join users esc on esc.id = i.escalated_by
       left join door_sessions ss on ss.id = i.session_id left join door_staff f on f.id = ss.door_staff_id left join users pu on pu.id = ss.user_id
      where i.id = $2::bigint and i.escalated_at is not null and (cardinality($1::text[]) = 0 or i.city_id = any($1::text[]))`, [s.cities, id])).rows[0];
  if (!r) return null;
  const { dn, dl, en, el, pn, neg, ...x } = r;
  return { ...x, suya: await esSuNegocio(db(), s.id, neg), dueno: dn ? nombreCorto(dn, dl) : null, escalo: en ? nombreCorto(en, el) : null, portero: pn ?? null, h0: hora12(x.h0) };
}
/* El negocio de una incidencia escalada (para preguntar si es SU negocio antes de decidirla: el equipo no decide lo suyo). */
export async function negocioDeIncidencia(id: string): Promise<string | null> {
  if (!ID.test(String(id ?? ""))) return null;
  return (await db().query<{ b: string }>(`select business_id as b from door_incidents where id = $1::bigint and escalated_at is not null`, [id])).rows[0]?.b ?? null;
}
/* Lo que escribió quien reportó cada incidencia de una página de la cola (una sola consulta por los ids de esa página; los ids ya salieron de la cola de las ciudades del equipo). */
export async function notasDeIncidencias(ids: string[]): Promise<Record<string, string>> {
  const L = ids.filter((x) => ID.test(x)).slice(0, 60);
  if (!L.length) return {};
  return Object.fromEntries((await db().query<{ id: string; note: string }>(`select id::text, note from door_incidents where id = any($1::bigint[])`, [L])).rows.map((x) => [x.id, x.note]));
}
