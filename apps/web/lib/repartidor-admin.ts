import "server-only";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { enmascarar } from "./reclamos";
import { efectivoFaltaSql, efectivoNegocioSql, KIND_REPARTO } from "./reparto-comun";
import { incidenciaEnLista, OPERACION_DELICADA } from "./delicado-equipo"; // S-99
import { dosIdiomas } from "@/lib/dos-idiomas";
import { esSuNegocio, esSuPersona, susNegocios } from "./su-persona";
import { ponerAcceso } from "./acceso-db";
import { avisarRevision, cerrarRevision, pagosSiguen } from "./repartidor-freno";

/* 9n · Super Admin › Repartidores (ADM-DLV; apps-delivery-checkin.md §1.5): la lista de las personas que reparten para un negocio (por
   persona, no por equipo: una puede repartir para varios), su 360° (equipos, entregas, pruebas, incidencias, sanciones), las incidencias
   de entrega (también en Colas, cola «entrega») y las sanciones (aviso, suspensión con fecha, baneo; levantar con motivo).
   El servidor decide: sección «dlv» de la matriz (ver; editar = trabajar incidencias; retirar = sancionar; el baneo y levantarlo, solo un
   Admin) y las ciudades del rol (staff_members.cities; vacío = todas). Cada acción deja su AuditEntry. Nunca se muestra el código del cliente
   ni la foto fuera de su ruta privada (/api/entrega/foto/{id}, auditada). */
type Bi = { es: string; en: string };
export type ResD = { ok: true; mensaje?: string } | { ok: false; mensaje: string; cobro?: string; numero?: string }; // cobro: el caso espera que se decida ese cobro en efectivo (0829)
const UUIDRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ciudades = (s: Staff) => (s.cities.length ? s.cities : null);
/* 5 dic (9w-12d; revisión de Opus a 9w-9b) · El teléfono del repartidor, TAPADO por defecto ((570) 5••-••67): entero solo con Usuarios › ver (el permiso de
   ver los datos de una cuenta), y lo decide el servidor (la pantalla recibe ya lo que le toca). Guardián: telRepartidorConPermiso. */
export const telDe = (s: Staff, p: string | null) => (s.puede("usr", "ver") ? (p ?? "") : (enmascarar(p) ?? ""));

/* La incidencia entra a la cola «entrega» (una abierta por incidencia).
   9w-12k1 (LAUNCH «"Nadie en el origen" reusa la incidencia "otro" abierta») · Si ya estaba en la cola (abierta), su prioridad SUBE cuando lo nuevo es «alta»
   (p. ej. «Nadie en el origen» sobre una incidencia «otro» que entró normal) y nunca baja: un aviso normal no le quita lo urgente a un caso ya en alta. Una
   sola sentencia (dos a la vez no se pisan). Lo decidido no se toca (solo la abierta). Guardián incidenciaSubePrioridad. */
export async function incidenciaACola(id: string, alta = false) {
  await db().query(
    `insert into queue_items as q (queue, subject_kind, subject_id, business_id, city_id, priority)
     select 'entrega', 'delivery_incident', i.id::text, i.business_id, i.city_id, $2 from delivery_incidents i where i.id = $1::bigint and i.status = 'open'
     on conflict (queue, subject_kind, subject_id) where status = 'open' do update set priority = 'alta' where excluded.priority = 'alta' and q.priority <> 'alta'`, [id, alta ? "alta" : "normal"]);
}

/* ── Lista ── */
export type FiltroDlv = { q: string; est: "" | "linea" | "sancion" | "incid"; antes: string | null };
export type FilaDlv = { id: string; nombre: string; tel: string; equipos: string[]; ciudad: string | null; enLinea: boolean; entregas30: number; problemas30: number; incid: number; sancion: string | null; desde: string; cursor: string };
export function leerFiltroDlv(sp: Record<string, string | undefined>): FiltroDlv {
  const est = (["linea", "sancion", "incid"] as const).find((x) => x === sp.est) ?? "";
  const antes = typeof sp.antes === "string" && /^\d{4}-\d\d-\d\dT[\d:.]+Z\|[0-9a-f-]{36}$/.test(sp.antes) ? sp.antes : null;
  return { q: String(sp.q ?? "").trim().slice(0, 60), est, antes };
}
export const POR_PAGINA_DLV = 30;
export async function listaRepartidores(s: Staff, f: FiltroDlv): Promise<{ filas: FilaDlv[]; mas: string | null; cab: { total: number; linea: number; sancion: number; incid: number } }> {
  const C = ciudades(s), q = f.q.replace(/[%_\\]/g, ""), dig = q.replace(/\D/g, "");
  const [ca, cid] = f.antes ? f.antes.split("|") : [null, null];
  const r = await db().query<FilaDlv & { desde_ts: string }>(
    `/* pantalla */ with p as (
       select d.user_id, min(coalesce(d.accepted_at, d.created_at)) as desde, bool_or(d.online and d.status = 'active') as en_linea,
              array_agg(distinct case when d.kind = 'independent' then 'To''Latino' else b.name end) filter (where d.status = 'active' and (b.name is not null or d.kind = 'independent')) as equipos,
              (array_agg(coalesce(b.city_id, d.city_id) order by coalesce(d.accepted_at, d.created_at) desc))[1] as ciudad
         from delivery_drivers d left join businesses b on b.id = d.business_id
        where d.user_id is not null and (d.accepted_at is not null or d.kind = 'independent') and ($1::text[] is null or coalesce(b.city_id, d.city_id) = any($1::text[]))
        group by d.user_id)
     select u.id::text, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), '(sin nombre)') as nombre, u.phone as tel,
            coalesce(p.equipos, '{}') as equipos, ci.name as ciudad, coalesce(p.en_linea, false) as "enLinea",
            (select count(*)::int from operations o join delivery_drivers d on d.id = o.driver_id where d.user_id = u.id and o.kind in ${KIND_REPARTO} and o.status = 'done' and o.done_at > now() - interval '30 days') as "entregas30",
            (select count(*)::int from operation_events e join operations o on o.id = e.operation_id join delivery_drivers d on d.id = o.driver_id
              where d.user_id = u.id and e.kind = 'driver_issue' and e.actor_id = u.id::text and e.at > now() - interval '30 days') as "problemas30",
            (select count(*)::int from delivery_incidents i where i.driver_user = u.id and i.status = 'open') as incid,
            repartidor_sancionado(u.id) as sancion,
            to_char(p.desde at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as desde_ts, to_char(p.desde at time zone 'UTC', 'YYYY-MM-DD') as desde
       from p join users u on u.id = p.user_id left join cities ci on ci.id = p.ciudad
      where ($2 = '' or u.first_name ilike '%' || $2 || '%' or u.last_name ilike '%' || $2 || '%' or ($3 <> '' and u.phone like '%' || $3 || '%'))
        and ($4 = '' or ($4 = 'linea' and p.en_linea) or ($4 = 'sancion' and repartidor_sancionado(u.id) is not null)
             or ($4 = 'incid' and exists (select 1 from delivery_incidents i where i.driver_user = u.id and i.status = 'open')))
        and ($5::timestamptz is null or (p.desde, u.id) < ($5::timestamptz, $6::uuid))
      order by p.desde desc, u.id desc limit ${POR_PAGINA_DLV + 1}`, [C, q, dig.length >= 3 ? dig : "", f.est, ca, cid]);
  if (f.q && !r.rows.length) await (await import("./admin-busqueda-rastro")).rastroSinResultado(s, { tel: dig, texto: f.q }, "repartidores.lista", { alEscribir: true }); // S-45
  const filas = r.rows.slice(0, POR_PAGINA_DLV).map(({ desde_ts, ...x }) => ({ ...x, tel: telDe(s, x.tel), cursor: `${desde_ts}|${x.id}` }));
  const cab = (await db().query<{ total: number; linea: number; sancion: number; incid: number }>(
    `select count(distinct d.user_id)::int as total, count(distinct d.user_id) filter (where d.online and d.status = 'active')::int as linea,
            count(distinct d.user_id) filter (where repartidor_sancionado(d.user_id) is not null)::int as sancion,
            (select count(*)::int from delivery_incidents i where i.status = 'open' and ($1::text[] is null or i.city_id = any($1::text[]))) as incid
       from delivery_drivers d left join businesses b on b.id = d.business_id
      where d.user_id is not null and (d.accepted_at is not null or d.kind = 'independent') and ($1::text[] is null or coalesce(b.city_id, d.city_id) = any($1::text[]))`, [C])).rows[0]!;
  return { filas, mas: r.rows.length > POR_PAGINA_DLV ? filas[filas.length - 1]!.cursor : null, cab };
}

/* ── Incidencias (la pestaña y la cola) ── */
export type Incidencia = { id: string; kind: string; nota: Bi; status: string; numero: string | null; negocio: string | null; negocioId: string | null; rep: string; repId: string;
  at: string; tz: string; resolucion: string | null; quien: string | null; foto: string | null; prueba: string | null;
  /* 30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (1)) · La entrega es de su persona (el repartidor) o de un negocio suyo: la pantalla no ofrece «Resolver»
     (resolverIncidencia lo exige) y lo dice. Una lectura de sus cuentas y otra de sus negocios por página. Guardián equipoNoActuaSobreSuNegocio. */
  suya?: boolean; suyoNeg?: boolean; reservado?: boolean;
  cobro?: string | null }; // 0829 · espera que se decida este cobro en efectivo: se resuelve decidiéndolo
async function marcarIncidencias(s: Staff, filas: Incidencia[]): Promise<Incidencia[]> {
  if (!filas.length) return filas;
  const cobros = await (await import("./cobro-tardio")).cobroDeIncidencias(db(), filas.map((x) => x.id));
  const [mias, mios] = await Promise.all([db().query<{ c: string[] | null }>(`select sus_cuentas(cuenta_que_queda($1::uuid)) as c`, [s.id]).then((r) => new Set(r.rows[0]?.c ?? [])), susNegocios(db(), s.id)]);
  return filas.map((x) => ({ ...x, suya: mias.has(x.repId), suyoNeg: !!x.negocioId && mios.has(x.negocioId), cobro: cobros.get(x.id) ?? null }));
}
// 9w-12i1 · La foto de la incidencia: la de la entrega del pedido o, en un Envío o Mandao, la del tramo (la devolución de «Nadie en el origen» primero).
const INC_SQL = `select /* pantalla */ i.id::text, coalesce(${OPERACION_DELICADA("o")}, false) as reservado, i.kind, i.note as nota, i.status, o.number as numero, b.name as negocio, b.id as "negocioId",
            coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Repartidor') as rep, u.id::text as "repId",
            to_char(i.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, zona_ciudad(i.city_id) as tz, i.resolution as resolucion,
            nullif(trim(coalesce(r.first_name, '') || ' ' || left(coalesce(r.last_name, ''), 1)), '') as quien,
            coalesce((select p.media_id::text from delivery_proofs p where p.operation_id = i.operation_id and p.kind = 'foto'),
                     (select lp.media_id::text from delivery_leg_proofs lp join delivery_legs l on l.id = lp.leg_id where l.operation_id = i.operation_id and lp.media_id is not null
                       order by lp.kind = 'devuelto' desc, lp.kind = 'puerta' desc, lp.id desc limit 1)) as foto,
            (select string_agg(p.kind, ',' order by p.kind) from delivery_proofs p where p.operation_id = i.operation_id) as prueba
       from delivery_incidents i join users u on u.id = i.driver_user left join operations o on o.id = i.operation_id left join businesses b on b.id = i.business_id
       left join users r on r.id = i.resolved_by`;
export async function incidencias(s: Staff, soloAbiertas = true): Promise<Incidencia[]> {
  return marcarIncidencias(s, (await db().query<Incidencia>(`${INC_SQL} where ($1::text[] is null or i.city_id = any($1::text[])) and (not $2 or i.status = 'open') order by i.status = 'open' desc, i.created_at desc limit 100`,
    [ciudades(s), soloAbiertas])).rows.map(incidenciaEnLista));
}
export async function incidencia(s: Staff, id: string): Promise<Incidencia | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  return (await db().query<Incidencia>(`${INC_SQL} where i.id = $1::bigint and ($2::text[] is null or i.city_id = any($2::text[]))`, [id, ciudades(s)])).rows[0] ?? null;
}

/* ── 5 dic (9w-9c) · El motivo de la pausa del independiente (plan §5.5.5; revisión de 9w-5) ──
   driver_profiles.indep_status_reason dice POR QUÉ está en pausa: «papeles:<tipo>», «antecedentes», «baneo»… «antecedentes» es un dato de su verificación
   (FCRA): solo lo ve quien tiene Confianza › ver. A los demás, la pausa por la verificación y la de un documento salen IGUAL («en pausa por sus papeles»),
   para que no se deduzca cuál fue. El servidor decide: toda lectura del motivo para el equipo pasa por INDEP_SQL y motivoIndep (guardián
   motivoAntecedentesSoloConfianza). La persona ve lo suyo en Cuenta › Documentos (misPapeles), con su propio texto. */
export const INDEP_SQL = `select p.indep_status as estado, p.indep_status_reason as crudo from driver_profiles p where p.user_id = $1::uuid`;
export type MotivoIndep = { codigo: "antecedentes" | "papeles" | "pagos" | "baneo" | "baneo_levantado" | "otro"; texto: Bi };
const PAPELES: Bi = { es: "En pausa por sus papeles", en: "Paused for their paperwork" };
const DOC: Record<string, Bi> = { license: { es: "licencia de conducir", en: "driver's license" }, insurance: { es: "seguro del vehículo", en: "vehicle insurance" }, registration: { es: "registro del vehículo", en: "vehicle registration" } };
export function motivoIndep(s: Pick<Staff, "puede">, crudo: string | null): MotivoIndep | null {
  if (!crudo) return null;
  const conf = s.puede("conf", "ver");
  if (crudo === "antecedentes" || crudo.startsWith("papeles:")) {
    if (!conf) return { codigo: "papeles", texto: PAPELES };
    if (crudo === "antecedentes") return { codigo: "antecedentes", texto: { es: "En pausa por su verificación de antecedentes", en: "Paused for their background check" } };
    const d = DOC[crudo.slice(8)];
    return { codigo: "papeles", texto: d ? { es: `En pausa por sus papeles: ${d.es}`, en: `Paused for their paperwork: ${d.en}` } : PAPELES };
  }
  if (crudo === "pagos") return { codigo: "pagos", texto: { es: "En pausa: su cuenta de pagos no está lista", en: "Paused: their payout account is not ready" } };
  if (crudo === "baneo") return { codigo: "baneo", texto: { es: "Suspendido por un baneo", en: "Suspended by a ban" } };
  if (crudo === "baneo levantado") return { codigo: "baneo_levantado", texto: { es: "En pausa: se levantó su baneo y vuelve a encenderlo él", en: "Paused: their ban was lifted and they turn it back on" } };
  return { codigo: "otro", texto: { es: "En pausa", en: "Paused" } };
}

/* ── 360° ── */
export type Rep360 = {
  id: string; nombre: string; tel: string; foto: string | null; creado: string; sancion: string | null;
  /* 9w-1 · negocio y negocioId nulos: la fila independiente (de To'Latino, sin negocio). */
  equipos: { id: string; negocio: string | null; negocioId: string | null; estado: string; vehiculo: string | null; enLinea: boolean; desde: string | null; motivo: string | null }[];
  kpi: { entregas30: number; enCurso: number; problemas30: number; conPrueba30: number; ofertas30: number; aceptadas30: number };
  entregas: { numero: string; negocio: string; estado: string; at: string; tz: string; prueba: string | null; foto: string | null; efectivo: number | null; alNegocio: number | null; falto: number | null }[];
  incid: Incidencia[];
  sanciones: { id: string; kind: string; until: string | null; reason: string; at: string; por: string | null; lifted: string | null; liftReason: string | null; vigente: boolean }[];
  /* 30 nov (0258 · revisión de Fable, I2) · Es su propia persona (su cuenta, una fusionada o la cuenta en que terminó): ni sancionar ni levantar desde aquí. */
  suya: boolean;
  /* 5 dic (9w-9c) · Su alta de independiente (null si nunca la pidió): el estado y el motivo YA pasado por motivoIndep (sin Confianza › ver, «antecedentes»
     sale como «en pausa por sus papeles»). */
  indep: { estado: string; motivo: MotivoIndep | null } | null;
  /* 9w-12l2 · La calificación de los Mandaos que llevó (mandao_orders.stars): el promedio y la cuenta de los de las ciudades del rol, y las 10 últimas (número, estrellas,
     cuándo y si trae nota; la nota escrita no sale: puede traer datos de quien lo pidió). Sin calificaciones: n = 0. */
  calif: { promedio: number | null; n: number; ultimas: { numero: string; estrellas: number; conNota: boolean; en: string; tz: string }[] };
};
export async function rep360(s: Staff, uid: string): Promise<Rep360 | null> {
  if (!UUIDRE.test(uid)) return null;
  const C = ciudades(s);
  const u = (await db().query<{ id: string; nombre: string; tel: string; foto: string | null; creado: string; sancion: string | null }>(
    `select /* pantalla */ u.id::text, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), '(sin nombre)') as nombre, u.phone as tel, u.photo_url as foto,
            to_char(u.created_at at time zone 'UTC', 'YYYY-MM-DD') as creado, repartidor_sancionado(u.id) as sancion
       from users u where u.id = $1 and exists (select 1 from delivery_drivers d left join businesses b on b.id = d.business_id where d.user_id = u.id and ($2::text[] is null or coalesce(b.city_id, d.city_id) = any($2::text[])))`, [uid, C])).rows[0];
  if (!u) return null;
  const [eq, k, en, inc, sa, ip, cr, cu] = await Promise.all([
    db().query<Rep360["equipos"][number]>(`select d.id::text, b.name as negocio, b.id as "negocioId", d.status as estado, d.vehicle as vehiculo, d.online and d.status = 'active' as "enLinea",
        to_char(coalesce(d.accepted_at, d.created_at) at time zone 'UTC', 'YYYY-MM-DD') as desde, d.removed_reason as motivo
        from delivery_drivers d left join businesses b on b.id = d.business_id where d.user_id = $1 order by d.status = 'active' desc, coalesce(d.accepted_at, d.created_at) desc`, [uid]),
    db().query<Rep360["kpi"]>(`select
        (select count(*)::int from operations o join delivery_drivers d on d.id = o.driver_id where d.user_id = $1 and o.kind in ${KIND_REPARTO} and o.status = 'done' and o.done_at > now() - interval '30 days') as "entregas30",
        (select count(*)::int from operations o join delivery_drivers d on d.id = o.driver_id where d.user_id = $1 and o.kind in ${KIND_REPARTO} and o.status = 'confirmed') as "enCurso",
        (select count(*)::int from operation_events e where e.kind = 'driver_issue' and e.actor_id = $1::text and e.at > now() - interval '30 days') as "problemas30",
        (select count(distinct p.operation_id)::int from delivery_proofs p join delivery_drivers d on d.id = p.driver_id where d.user_id = $1 and p.at > now() - interval '30 days') as "conPrueba30",
        (select count(*)::int from delivery_offers f join delivery_drivers d on d.business_id = f.business_id and d.user_id = $1 where f.leg_id is null and f.created_at > now() - interval '30 days' and f.created_at >= coalesce(d.accepted_at, d.created_at) and (f.driver_id is null or f.driver_id = d.id))
          + (select count(*)::int from delivery_offer_targets t where t.user_id = $1 and t.created_at > now() - interval '30 days') as "ofertas30",
        (select count(*)::int from delivery_offers f join delivery_drivers d on d.id = f.accepted_driver where d.user_id = $1 and f.created_at > now() - interval '30 days') as "aceptadas30"`, [uid]),
    db().query<Rep360["entregas"][number]>(`select case when ${OPERACION_DELICADA("o")} then '' else o.number end as numero, b.name as negocio, case when o.status = 'done' then 'Entregado' when o.status = 'confirmed' then 'En curso' else 'Cancelado' end as estado,
        to_char(coalesce(o.done_at, o.confirmed_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, zona_ciudad(o.city_id) as tz,
        (select string_agg(p.kind, ',' order by p.kind) from delivery_proofs p where p.operation_id = o.id) as prueba,
        (select p.media_id::text from delivery_proofs p where p.operation_id = o.id and p.kind = 'foto') as foto, o.cash_collected_cents as efectivo, ${efectivoNegocioSql()} as "alNegocio", ${efectivoFaltaSql()} as falto
        from operations o join delivery_drivers d on d.id = o.driver_id join businesses b on b.id = o.business_id where d.user_id = $1 and o.kind in ${KIND_REPARTO} order by o.id desc limit 20`, [uid]),
    db().query<Incidencia>(`${INC_SQL} where i.driver_user = $1 order by i.created_at desc limit 50`, [uid]).then((r) => ({ rows: r.rows.map(incidenciaEnLista) })),
    db().query<Rep360["sanciones"][number]>(`select s.id::text, s.kind, to_char(s.until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as until, s.reason, to_char(s.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
        nullif(trim(coalesce(p.first_name, '') || ' ' || left(coalesce(p.last_name, ''), 1)), '') as por, to_char(s.lifted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as lifted, s.lift_reason as "liftReason",
        s.lifted_at is null and s.kind <> 'aviso' and (s.until is null or s.until > now()) as vigente
        from driver_sanctions s left join users p on p.id = s.by_user where s.user_id = $1 order by s.at desc`, [uid]),
    db().query<{ estado: string; crudo: string | null }>(INDEP_SQL, [uid]),
    db().query<{ promedio: string | null; n: number }>(`select round(avg(m.stars)::numeric, 1)::text as promedio, count(*)::int as n from mandao_orders m
        where m.rated_driver = $1::uuid and m.stars is not null and ($2::text[] is null or m.city_id = any($2::text[]))`, [uid, C]),
    db().query<Rep360["calif"]["ultimas"][number]>(`select o.number as numero, m.stars::int as estrellas, m.note is not null as "conNota", to_char(m.rated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as en, zona_ciudad(m.city_id) as tz
        from mandao_orders m join operations o on o.id = m.operation_id where m.rated_driver = $1::uuid and m.stars is not null and ($2::text[] is null or m.city_id = any($2::text[]))
        order by m.rated_at desc, m.operation_id desc limit 10`, [uid, C]),
  ]);
  const p = ip.rows[0];
  return { ...u, tel: telDe(s, u.tel), equipos: eq.rows, kpi: k.rows[0]!, entregas: en.rows, incid: await marcarIncidencias(s, inc.rows), sanciones: sa.rows, suya: await esSuPersona(db(), s.id, u.id),
    indep: p && p.estado !== "none" ? { estado: p.estado, motivo: motivoIndep(s, p.crudo) } : null,
    calif: { promedio: cr.rows[0]?.promedio == null ? null : Number(cr.rows[0].promedio), n: cr.rows[0]?.n ?? 0, ultimas: cu.rows } };
}

/* ── Acciones (las llama app/admin/acciones-repartidores.ts después de revisar el permiso) ── */
const motivoOk = (m: unknown) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 500) : "");
async function ciudadDe(uid: string): Promise<string | null> {
  // 9w-1 · También la del independiente (sin negocio: la ciudad de su fila, que es la de su perfil).
  return (await db().query<{ c: string | null }>(`select coalesce(b.city_id, d.city_id) as c from delivery_drivers d left join businesses b on b.id = d.business_id
    where d.user_id = $1 order by coalesce(d.accepted_at, d.created_at) desc nulls last limit 1`, [uid])).rows[0]?.c ?? null;
}
const enSusCiudades = (s: Staff, city: string | null) => !s.cities.length || (!!city && s.cities.includes(city));

export async function resolverIncidencia(s: Staff, id: string, motivo: string, E2: (a: string, b: string) => string = (a) => a): Promise<ResD> {
  const m = motivoOk(motivo);
  if (m.length < 3) return { ok: false, mensaje: "Escribe cómo se resolvió." };
  if (!/^\d{1,18}$/.test(id)) return { ok: false, mensaje: "Esa incidencia no existe." };
  return tx(async (c) => {
    const i = (await c.query<{ city: string; status: string; rep: string; negocio: string | null }>(`select city_id as city, status, driver_user::text as rep, business_id as negocio from delivery_incidents where id = $1::bigint for update`, [id])).rows[0];
    if (!i || !enSusCiudades(s, i.city)) return { ok: false, mensaje: "Esa incidencia no existe." } as const;
    // 30 nov (0260) · Ni la incidencia de su propia entrega (es el repartidor) ni la de un negocio suyo: la resuelve otra persona del equipo. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuPersona(c, s.id, i.rep)) return { ok: false, mensaje: E2("Esa entrega es tuya (tu cuenta o una que se juntó con la tuya es la del repartidor): la resuelve otra persona del equipo.", "That delivery is yours (your account or one merged with yours is the driver’s): another team member resolves it.") } as const;
    if (await esSuNegocio(c, s.id, i.negocio)) return { ok: false, mensaje: E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it.") } as const;
    if (i.status !== "open") return { ok: false, mensaje: "Ya estaba resuelta." } as const;
    // 0829 · El caso de un cobro en efectivo sin decidir no se cierra con un texto: el pedido seguiría parado y nadie lo vería. Se resuelve decidiendo el cobro.
    const cobro = (await (await import("./cobro-tardio")).cobroDeIncidencias(c, [id])).get(id);
    if (cobro) return { ok: false, mensaje: E2("Este caso espera que decidas si el repartidor cobró ese pedido. Al decidirlo se cierra solo.", "This case is waiting for you to decide whether the driver collected that order. Once you decide, it closes by itself."), cobro, numero: (await c.query<{ n: string }>(`select o.number as n from delivery_incidents i join operations o on o.id = i.operation_id where i.id = $1::bigint`, [id])).rows[0]!.n } as const;
    await c.query(`update delivery_incidents set status = 'resolved', resolution = $2, resolved_by = $3, resolved_at = now() where id = $1::bigint`, [id, m, s.id]);
    await c.query(`update queue_items set status = 'decided', decision = 'resuelta', reason = $2, decided_by = $3, decided_at = now() where queue = 'entrega' and subject_kind = 'delivery_incident' and subject_id = $1 and status = 'open'`, [id, m, s.id]);
    await auditar(c, { actor: s.id, action: "repartidor.incidencia.resolver", targetKind: "user", targetId: i.rep, city: i.city, after: { incidencia: id }, reason: m });
    return { ok: true, mensaje: "Resuelta. Quedó en la auditoría." } as const;
  });
}

export async function abrirIncidencia(s: Staff, uid: string, numero: string, nota: string): Promise<ResD> {
  const m = motivoOk(nota);
  if (!UUIDRE.test(uid)) return { ok: false, mensaje: "Ese repartidor no existe." };
  if (m.length < 3) return { ok: false, mensaje: "Escribe qué pasó." };
  // 9n · También el envío del mercado (M-6101): el número del mercado va tal cual; el de comida, solo los dígitos.
  const crudo = String(numero ?? "").trim().toUpperCase(), n0 = /^M-\d{1,10}$/.test(crudo) ? crudo : crudo.replace(/\D/g, "").slice(0, 12), n = /^0*$/.test(n0) ? "" : n0; // «0» = sin pedido
  const o = n ? (await db().query<{ id: string; did: string; biz: string; city: string }>(
    `select o.id::text, d.id::text as did, o.business_id as biz, o.city_id as city from operations o join delivery_drivers d on d.id = o.driver_id where o.number = $1 and d.user_id = $2`, [n, uid])).rows[0] : null;
  if (n && !o) return { ok: false, mensaje: "Ese pedido no lo llevó esta persona." };
  const city = o?.city ?? (await ciudadDe(uid));
  if (!city || !enSusCiudades(s, city)) return { ok: false, mensaje: "Ese repartidor no está en tus ciudades." };
  const id = await tx(async (c) => {
    const r = (await c.query<{ id: string }>(`insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note, created_by) values ($1::bigint, $2, $3::bigint, $4, $5, 'otro', $6::jsonb, $7)
      on conflict (operation_id, kind) where operation_id is not null and status = 'open' do nothing returning id::text`, [o?.id ?? null, uid, o?.did ?? null, o?.biz ?? null, city, JSON.stringify({ es: m, en: m }), s.id])).rows[0];
    if (r) await auditar(c, { actor: s.id, action: "repartidor.incidencia.abrir", targetKind: "user", targetId: uid, city, after: { incidencia: r.id, pedido: n || null }, reason: m });
    return r?.id ?? null;
  });
  if (!id) return { ok: false, mensaje: "Ese pedido ya tiene una incidencia abierta." };
  await incidenciaACola(id);
  return { ok: true, mensaje: "Incidencia abierta. Está en Colas." };
}

const QUE = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { aviso: E2("Te dejamos un aviso", "We left you a warning"), suspension: E2("Suspendimos tu cuenta de repartidor", "We suspended your driver account"), baneo: E2("Tu cuenta ya no puede repartir en To'Latino", "Your account can no longer deliver on To'Latino") }; };
/* 30 nov (0258 · LAUNCH 9b «Fusión 0258: lo que queda», revisión de Fable, I2) · Sancionar y levantar la sanción de un repartidor (driver_sanctions, aparte
   de las sanciones de la Comunidad) tampoco sobre su propia persona: alguien del equipo que también reparte no se levanta su suspensión ni se sanciona (su
   cuenta, una fusionada o la cuenta en que terminó). `E2`: el texto en el idioma de quien usa el Super Admin (lo pone la acción). Guardián
   equipoNoActuaSobreSuPersona. */
/* S-114 · «suspension_grave»: por seguridad o fraude. Como el baneo, pasa sus pagos a revisión (lo abre la base). */
export async function sancionar(s: Staff, uid: string, que: string, dias: number, motivo: string, incidente: string | null, E2: (a: string, b: string) => string = (a) => a): Promise<ResD> {
  const m = motivoOk(motivo);
  const grave = que === "suspension_grave" || que === "baneo", kind = que === "suspension_grave" ? "suspension" : que;
  if (!UUIDRE.test(uid) || !["aviso", "suspension", "baneo"].includes(kind)) return { ok: false, mensaje: "Elige la sanción." };
  if (m.length < 3) return { ok: false, mensaje: "Escribe el motivo: lo ve la persona." };
  if (kind === "baneo" && s.role !== "admin") return { ok: false, mensaje: "Solo un Admin banea a un repartidor." };
  const d = Math.round(Number(dias));
  if (kind === "suspension" && !(d >= 1 && d <= 90)) return { ok: false, mensaje: "La suspensión dura de 1 a 90 días." };
  const city = await ciudadDe(uid);
  if (!city || !enSusCiudades(s, city)) return { ok: false, mensaje: "Ese repartidor no está en tus ciudades." };
  const r = await tx(async (c): Promise<ResD & { quitados?: { biz: string; numero: string }[] }> => {
    if (await esSuPersona(c, s.id, uid)) return { ok: false, mensaje: E2("Esa cuenta de repartidor es tuya, o se juntó con la tuya: lo decide otra persona del equipo.", "That driver account is yours, or was merged with yours: another team member decides it.") };
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`dlv-sancion:${uid}`]);
    // S-113 · Una cuenta unida a otra ya no recibe sanciones: van a la que quedó (la base también lo exige, 0714). Si se está uniendo ahora, espera.
    if ((await c.query<{ status: string }>(`select status from users where id = $1::uuid for key share`, [uid])).rows[0]?.status === "merged") return { ok: false, mensaje: E2("Esa cuenta se unió con otra: sanciona la que quedó.", "That account was merged into another: sanction the one that stayed.") };
    if (kind !== "aviso" && (await c.query(`select repartidor_sancionado($1::uuid) as k`, [uid])).rows[0]?.k === (kind === "baneo" ? "baneo" : "suspension")) {
      // Una suspensión leve vigente puede pasar a grave; la misma, no.
      const g = kind === "suspension" && grave && !(await c.query(`select 1 from driver_sanctions where user_id = $1::uuid and lifted_at is null and grave and (until is null or until > now()) limit 1`, [uid])).rowCount;
      if (!g) return { ok: false, mensaje: "Ya tiene esa sanción vigente." };
    }
    const inc = incidente && /^\d{1,18}$/.test(incidente) ? incidente : null;
    await c.query(`insert into driver_sanctions (user_id, city_id, kind, until, reason, incident_id, by_user, grave) values ($1, $2, $3, case when $3 = 'suspension' then now() + make_interval(days => $4) end, $5, $6::bigint, $7, $8)`,
      [uid, city, kind, d || 0, m, inc, s.id, grave]);
    let quitados: { biz: string; numero: string }[] = [];
    if (kind !== "aviso") {
      // Suspendido o baneado: fuera de línea en todos sus equipos; las ofertas abiertas ya no le salen (repartidor_sancionado).
      await c.query(`update delivery_drivers set online = false where user_id = $1 and status = 'active'`, [uid]);
      // 9w-1 · Y su perfil (la app nueva y el independiente): fuera de línea y sin punto. La base además impide volver a línea mientras la sanción siga
      // (driver_profiles_antes y delivery_drivers_fuente miran repartidor_sancionado). El baneo, además, deja al independiente suspendido.
      await c.query(`update driver_profiles set online = false,
          indep_status = case when $2 and indep_status in ('applying', 'review', 'active', 'paused') then 'suspended' else indep_status end,
          indep_status_reason = case when $2 and indep_status in ('applying', 'review', 'active', 'paused') then 'baneo' else indep_status_reason end
        where user_id = $1`, [uid, kind === "baneo"]);
      if (kind === "baneo") {
        // Baneo: sale de todos sus equipos; lo que tenía asignado y no entregó vuelve a «sin repartidor» y el negocio lo sabe.
        quitados = (await c.query<{ biz: string; numero: string }>(
          `update operations o set driver_id = null, updated_at = now() from delivery_drivers d where d.id = o.driver_id and d.user_id = $1 and o.kind in ${KIND_REPARTO} and o.status = 'confirmed' and coalesce(o.stage, '') <> 'delivered'
           returning o.business_id as biz, o.number as numero`, [uid])).rows;
        await c.query(`update trip_runs r set driver_id = null, updated_at = now() from delivery_drivers d where d.id = r.driver_id and d.user_id = $1 and r.status = 'scheduled'`, [uid]);
        await c.query(`update delivery_drivers set status = 'removed', removed_at = now(), removed_reason = 'To''Latino', online = false, invite_code = null where user_id = $1 and status <> 'removed'`, [uid]);
      }
    }
    await auditar(c, { actor: s.id, action: `repartidor.sancion.${kind}`, targetKind: "user", targetId: uid, city, after: { sancion: kind, ...(kind === "suspension" ? { dias: d } : {}), ...(grave ? { pagos: "en revisión" } : {}), ...(inc ? { incidencia: inc } : {}) }, reason: m });
    return { ok: true, mensaje: kind === "aviso" ? "Aviso dejado. Le llegó el motivo." : kind === "suspension" ? `Suspendido ${d} ${d === 1 ? "día" : "días"}. Le llegó el motivo.` : "Baneado: salió de sus equipos. Le llegó el motivo.", quitados };
  });
  if (r.ok) {
    const { avisar, avisarNegocio } = await import("./avisos");
    const q = [QUE(true)[kind]!, QUE(false)[kind]!], hasta = kind === "suspension" ? ` por ${d} ${d === 1 ? "día" : "días"}` : "", hastaEn = kind === "suspension" ? ` for ${d} ${d === 1 ? "day" : "days"}` : "";
    await avisar(uid, "drv_sancion", { que: `${q[0]}${hasta}`, que_en: `${q[1]}${hastaEn}`, motivo: m }, { href: "/repartidor?t=perfil", actor: s.id }).catch(() => undefined);
    if (grave) await avisarRevision(uid).catch(() => undefined); // si se corta aquí, lo termina el barrido
    for (const x of ("quitados" in r ? r.quitados ?? [] : [])) await avisarNegocio(x.biz, "biz_dlv_issue", { repartidor: "To'Latino", num: x.numero, motivo: { es: "el repartidor ya no reparte en To'Latino: asígnalo a otro", en: "the driver no longer delivers on To'Latino: assign it to someone else" } }, { href: `/panel/${x.biz}/hoy?det=ped:${x.numero}`, ref: ["order", x.numero] }).catch(() => undefined);
  }
  return r.ok ? { ok: true, mensaje: r.mensaje } : r;
}

export async function levantarSancion(s: Staff, id: string, motivo: string, E2: (a: string, b: string) => string = (a) => a): Promise<ResD> {
  const m = motivoOk(motivo);
  if (!/^\d{1,18}$/.test(id)) return { ok: false, mensaje: "Esa sanción no existe." };
  if (m.length < 3) return { ok: false, mensaje: "Escribe el motivo." };
  const r = await tx(async (c): Promise<ResD & { uid?: string; rev?: number }> => {
    const x = (await c.query<{ uid: string; kind: string; city: string | null; lifted: boolean; by: string }>(`select user_id::text as uid, kind, city_id as city, lifted_at is not null as lifted, by_user::text as by from driver_sanctions where id = $1::bigint for update`, [id])).rows[0];
    if (!x || !enSusCiudades(s, x.city)) return { ok: false, mensaje: "Esa sanción no existe." };
    if (await esSuPersona(c, s.id, x.uid)) return { ok: false, mensaje: E2("Esa cuenta de repartidor es tuya, o se juntó con la tuya: lo decide otra persona del equipo.", "That driver account is yours, or was merged with yours: another team member decides it.") };
    if (x.lifted) return { ok: false, mensaje: "Ya estaba levantada." };
    if (x.kind === "baneo" && s.role !== "admin") return { ok: false, mensaje: "Solo un Admin levanta un baneo." };
    if (x.kind === "baneo" && x.by === s.id) return { ok: false, mensaje: "Otra persona del equipo levanta un baneo (no quien lo puso)." };
    await c.query(`update driver_sanctions set lifted_at = now(), lifted_by = $2, lift_reason = $3 where id = $1::bigint`, [id, s.id, m]);
    // El baneo había suspendido su perfil independiente: al levantarlo (y si no queda otro baneo) vuelve a «en pausa», nunca a activo directo
    // (para volver a recibir pedidos independientes los vuelve a prender él, y el despacho comprueba los requisitos).
    if (x.kind === "baneo")
      await c.query(`update driver_profiles set indep_status = 'paused', indep_status_reason = 'baneo levantado'
                      where user_id = $1 and indep_status = 'suspended' and indep_status_reason = 'baneo' and repartidor_sancionado($1) is distinct from 'baneo'`, [x.uid]);
    // S-114 · Levantar la sanción grave cierra su revisión solo si quien levanta puede decidir pagos; si no, sigue en la cola del equipo de dinero.
    await ponerAcceso(c, { equipo: s.id });
    const rev = s.puede("tx", "aprobar") ? await cerrarRevision(c, s.id, x.uid, m, id) : 0;
    await auditar(c, { actor: s.id, action: "repartidor.sancion.levantar", targetKind: "user", targetId: x.uid, city: x.city, after: { sancion: ({ aviso: "aviso", suspension: "suspensión", baneo: "baneo" } as Record<string, string>)[x.kind] ?? "sanción" }, reason: m });
    return { ok: true, mensaje: x.kind === "baneo" ? "Levantado. Para volver a repartir, el negocio lo invita otra vez." : "Levantada. Ya puede ponerse en línea.", uid: x.uid, rev };
  });
  if (r.ok && "uid" in r && r.uid) await (await import("./avisos")).avisar(r.uid, "drv_sancion", { que: "Levantamos la sanción de tu cuenta de repartidor", que_en: "We lifted the sanction on your driver account", motivo: m }, { href: "/repartidor", actor: s.id }).catch(() => undefined);
  if (r.ok && "rev" in r && r.uid && r.rev) await pagosSiguen(r.uid);
  return r.ok ? { ok: true, mensaje: r.mensaje } : r;
}
