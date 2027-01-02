import "server-only";
import type { Staff } from "./admin";
import { herramientaSP } from "./salud-pro";
import { SERVICIOS_CONTADOS } from "./visible-publico";
import { aceptaTexto, resumenSP } from "./salud-pro-comun";
import { herramientaRetail, rubroRetail } from "./retail";
import { resumenRetail } from "./retail-comun";
import { herramientaFiesta } from "./fiestas";
import { resumenFiesta } from "./fiestas-comun";
import { herramientaTrans } from "./transporte";
import { resumenTrans, tituloHerrTrans } from "./transporte-comun";
import { herramientaNoche, historialNoche, programaSemana } from "./noche";
import { postTexto, resumenNoche } from "./noche-comun";
import { qAcceso } from "./acceso-db";
import { db } from "./db";
import { AUDITORIA_DELICADA } from "./delicado-equipo";
import { COLA_RESERVADA } from "./admin-colas";
import { aPanel, fuerza, prueba } from "./panel-reglas";
import { TLOnbNeg } from "./onb/datos";
import { licenciasTodas } from "./licencias";
import { permisoNombre } from "./permisos-negocio";
import { telefonoBonito } from "./panel";
import { esSuNegocio } from "./su-persona";
import { opcionesEspecialidades } from "./admin-especialidades";
import { telTapado } from "./nombre-equipo";

/* ADM-NEG · Negocios: lista con filtros y el 360° de un negocio. Todo acotado a las ciudades de la persona
   (staff_members.cities; vacío = todas). 9n-3: paginado POR CURSOR (de a 14; el cursor es la llave de orden de la última fila, sin OFFSET ni tope de
   páginas) y «Exportar CSV» (neg:exportar, con motivo y auditoría). */
const ES = (es: string, _en: string) => es; // el 360° de la ficha va en español: los rótulos de las tablas por E2 salen con su texto en español
export const POR_PAGINA = 14;
export type FiltrosNeg = { q: string; cat: string | null; plan: string[]; est: string[]; mas: string[]; orden: string; pag: number; cur: string | null; ant: string[] };
const B64 = /^[A-Za-z0-9_-]{0,400}$/;
export const aCursor = (sk: string) => Buffer.from(sk, "utf8").toString("base64url");
const deCursor = (c: string | null) => (c && B64.test(c) ? Buffer.from(c, "base64url").toString("utf8") : null);

export function leerFiltros(sp: Record<string, string | undefined>): FiltrosNeg {
  const lista = (v: string | undefined, ok: string[]) => (v ?? "").split(",").filter((x) => ok.includes(x));
  return {
    q: (sp.q ?? "").trim().slice(0, 80),
    cat: /^NEG-[A-Z]+$/.test(sp.cat ?? "") ? sp.cat! : null,
    plan: lista(sp.plan, ["pro", "free", "prueba"]),
    est: lista(sp.est, ["activo", "temp", "oculto", "susp", "cerrado"]),
    mas: lista(sp.mas, ["ver", "nover", "rep", "weak", "norev", "noown", "tx", "stripe", "nostripe", "lic", "inact"]),
    orden: ["pro", "top", "new", "rep", "weak"].includes(sp.orden ?? "") ? sp.orden! : "pro",
    pag: 1,
    cur: sp.cur && B64.test(sp.cur) ? sp.cur : null,
    ant: (sp.ant ?? "").split("~").filter((x) => x && B64.test(x)).slice(0, 60),
  };
}

const ESTADO_SQL = `case when b.status = 'closed' then 'cerrado' when b.status = 'suspended' then 'susp' when b.status = 'hidden' then 'oculto'
  when b.temp_closed_until > now() then 'temp' else 'activo' end`;
/* La llave de orden de cada vista (texto que crece con el orden de la lista; lleva el nombre y el id al final para desempatar): el cursor es la de la última fila. */
const LLAVE_SQL: Record<string, string> = {
  pro: `(case when coalesce(s.plan, 'free') = 'pro' then '0' else '1' end) || lpad((999999 - least(999998, coalesce(s.review_count, -1) + 1))::text, 6, '0')`,
  top: `lpad((99999999 - least(99999998, floor(coalesce(s.rating_avg, 0) * 1000)::bigint + coalesce(s.review_count, 0)))::text, 8, '0')`,
  new: `lpad((9999999999 - extract(epoch from b.created_at)::bigint)::text, 10, '0')`,
  rep: `lpad((99999 - least(99999, (select count(*) from queue_items q where q.business_id = b.id and q.status = 'open' and q.queue in ('medios', 'repNeg'))))::text, 5, '0')`,
  weak: `lpad(coalesce(s.profile_strength, 0)::text, 3, '0')`,
};
const REPORTES_SQL = `(select count(*) from queue_items q where q.business_id = b.id and q.status = 'open' and q.queue in ('medios', 'repNeg'))`;

/* Los filtros (ciudades de la persona, búsqueda, categoría, plan, estado y «más») como condiciones SQL; `wCat` es lo mismo sin la categoría (para contar las pestañas). */
function armarFiltros(s: Staff, f: FiltrosNeg) {
  const w: string[] = ["b.status <> 'merged'"];
  const p: unknown[] = [];
  const add = (sql: string, ...v: unknown[]) => { for (const x of v) p.push(x); w.push(sql.replace(/\$(\d)/g, (_, n) => `$${p.length - v.length + Number(n)}`)); };
  if (s.cities.length) add("b.city_id = any($1::text[])", s.cities);
  if (f.q) {
    const dig = f.q.replace(/\D/g, "");
    add(`(lower(b.name) like '%' || lower($1) || '%' or b.id like '%' || lower($1) || '%' or coalesce(b.address, '') ilike '%' || $1 || '%'
          or ($2 <> '' and length($2) >= 4 and coalesce(b.phone, '') like '%' || $2 || '%')
          or exists (select 1 from subcategories sc where sc.id = any(b.subcategory_ids) and lower(sc.name->>'es') like '%' || lower($1) || '%'))`, f.q, dig);
  }
  const wCat = [...w], pCat = [...p];
  if (f.plan.length) add(`(($1 and coalesce(s.plan,'free') = 'pro') or ($2 and coalesce(s.plan,'free') = 'free') or ($3 and (b.category_attrs->'onb'->'trial'->>'until')::timestamptz > now()))`, f.plan.includes("pro"), f.plan.includes("free"), f.plan.includes("prueba"));
  if (f.est.length) add(`${ESTADO_SQL} = any($1::text[])`, f.est);
  if (f.mas.includes("ver")) w.push("coalesce(s.verified, false)");
  if (f.mas.includes("nover")) w.push("coalesce(s.plan,'free') = 'pro' and not coalesce(s.verified, false)");
  if (f.mas.includes("rep")) w.push(`${REPORTES_SQL} > 0`);
  if (f.mas.includes("weak")) w.push("coalesce(s.profile_strength, 0) < 70");
  if (f.mas.includes("norev")) w.push("coalesce(s.review_count, 0) = 0");
  if (f.mas.includes("noown")) w.push("b.owner_user_id is null");
  // 9n-3 · Transacciones, cobros con Stripe, licencias y «sin actividad».
  if (f.mas.includes("tx")) w.push("exists (select 1 from operations o where o.business_id = b.id and o.kind in ('order', 'market_order', 'hold', 'appointment', 'party', 'private_event', 'table', 'night', 'trip', 'enrollment', 'visit', 'tickets', 'rental', 'plan') and o.sent_at > now() - interval '30 days' and not o.is_test)");
  if (f.mas.includes("inact")) w.push("not exists (select 1 from operations o where o.business_id = b.id and o.kind in ('order', 'market_order', 'hold', 'appointment', 'party', 'private_event', 'table', 'night', 'trip', 'enrollment', 'visit', 'tickets', 'rental', 'plan') and o.sent_at > now() - interval '30 days') and coalesce(b.updated_at, b.created_at) < now() - interval '30 days'");
  if (f.mas.includes("stripe")) w.push("exists (select 1 from negocio_cuenta_cobro(b.id) z where z.cobra)");
  if (f.mas.includes("nostripe")) w.push("coalesce(s.plan, 'free') = 'pro' and not exists (select 1 from negocio_cuenta_cobro(b.id) z where z.cobra)");
  if (f.mas.includes("lic")) w.push("exists (select 1 from licenses l where l.business_id = b.id and l.status = 'valid' and l.kind <> 'inspeccion_sin_programa' and licencia_vale(l.id))");
  const whereCat = wCat.join(" and ");
  if (f.cat) add("b.category_id = $1", f.cat);
  return { w, p, wCat, pCat, whereCat };
}

export async function listaNegocios(s: Staff, f: FiltrosNeg) {
  const { w, p, pCat, whereCat } = armarFiltros(s, f);
  const where = w.join(" and ");
  const llave = `${LLAVE_SQL[f.orden]} || '|' || lower(b.name) || '|' || b.id`;
  const pc = [...p];
  const cur = deCursor(f.cur);
  const wl = [...w];
  if (cur !== null) { pc.push(cur); wl.push(`${llave} > $${pc.length}`); }
  const whereLista = wl.join(" and ");
  const [filas, total, cats, cab] = await Promise.all([
    db().query<{ sk: string; id: string; name: string; cat: string; cat_en: string; cat_id: string; subs: string | null; subs_en: string | null; plan: string; trial: boolean; verified: boolean; rating: number | null; reviews: number; perfil: number; estado: string; cover: string | null }>(
      // nosemgrep: tolatino-sql-con-texto-interpolado — armarFiltros() solo pone condiciones fijas con $n; la llave sale de LLAVE_SQL (mapa fijo)
      `select ${llave} as sk, b.id, b.name, c.name->>'es' as cat, b.category_id as cat_id,
              (select string_agg(sc.name->>'es', ', ' order by array_position(b.subcategory_ids, sc.id)) from subcategories sc where sc.id = any(b.subcategory_ids[1:2])) as subs,
            (select string_agg(coalesce(sc.name->>'en', sc.name->>'es'), ', ' order by array_position(b.subcategory_ids, sc.id)) from subcategories sc where sc.id = any(b.subcategory_ids[1:2])) as subs_en, coalesce(c.name->>'en', c.name->>'es') as cat_en,
              coalesce(s.plan,'free') as plan, coalesce((b.category_attrs->'onb'->'trial'->>'until')::timestamptz > now(), false) as trial,
              coalesce(s.verified, false) as verified, s.rating_avg::float as rating, coalesce(s.review_count, 0) as reviews, coalesce(s.profile_strength, 0) as perfil,
              ${ESTADO_SQL} as estado,
              (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as cover
         from businesses b join categories c on c.id = b.category_id left join business_stats_cache s on s.business_id = b.id
        where ${whereLista} order by ${llave} limit ${POR_PAGINA + 1}`, pc),
    // nosemgrep: tolatino-sql-con-texto-interpolado — armarFiltros() solo pone condiciones fijas con $n; la llave sale de LLAVE_SQL (mapa fijo)
    db().query<{ n: number }>(`select count(*)::int as n from businesses b left join business_stats_cache s on s.business_id = b.id where ${where}`, p),
    // nosemgrep: tolatino-sql-con-texto-interpolado — armarFiltros() solo pone condiciones fijas con $n; la llave sale de LLAVE_SQL (mapa fijo)
    db().query<{ cat: string; n: number }>(`select b.category_id as cat, count(*)::int as n from businesses b left join business_stats_cache s on s.business_id = b.id where ${whereCat} group by 1`, pCat),
    db().query<{ n: number; pro: number; ver: number }>(
      `select count(*)::int as n, count(*) filter (where s.plan = 'pro')::int as pro, count(*) filter (where s.verified)::int as ver
         from businesses b left join business_stats_cache s on s.business_id = b.id where b.status <> 'merged' and (cardinality($1::text[]) = 0 or b.city_id = any($1::text[]))`, [s.cities]),
  ]);
  if (f.q && total.rows[0]?.n === 0) await (await import("./admin-busqueda-rastro")).rastroSinResultado(s, { tel: f.q.replace(/\D/g, ""), texto: f.q }, "negocios.lista", { alEscribir: true }); // S-45
  const hayMas = filas.rows.length > POR_PAGINA, pagina = filas.rows.slice(0, POR_PAGINA);
  return { filas: pagina, siguiente: hayMas ? aCursor(pagina[pagina.length - 1]!.sk) : null, total: total.rows[0]?.n ?? 0, porCat: Object.fromEntries(cats.rows.map((x) => [x.cat, x.n])), cab: cab.rows[0] ?? { n: 0, pro: 0, ver: 0 } };
}

/* 9n-3 · «Exportar CSV» de lo filtrado: hasta 20,000 filas, las mismas que ve la persona (sus ciudades y sus filtros). Sin datos personales del dueño más allá de
   su nombre y teléfono de contacto del negocio; el motivo y la auditoría los pone la acción. */
const CSV_MAX = 20_000;
const celda = (v: unknown) => { let t = v == null ? "" : String(v).replace(/\r?\n/g, " "); if (/^[=+\-@\t]/.test(t)) t = `'${t}`; return /[",;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export async function negociosCsv(s: Staff, f: FiltrosNeg): Promise<{ csv: string; n: number }> {
  const { w, p } = armarFiltros(s, f);
  const r = await db().query<{ id: string; name: string; ciudad: string; cat: string; plan: string; verified: boolean; rating: number | null; reviews: number; perfil: number; estado: string; pedidos30: number; stripe: boolean; licencia: boolean; creado: string }>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — armarFiltros() solo pone condiciones fijas con $n; la llave sale de LLAVE_SQL (mapa fijo)
    `select b.id, b.name, ci.name as ciudad, c.name->>'es' as cat, coalesce(s.plan, 'free') as plan, coalesce(s.verified, false) as verified, s.rating_avg::float as rating,
            coalesce(s.review_count, 0) as reviews, coalesce(s.profile_strength, 0) as perfil, ${ESTADO_SQL} as estado,
            (select count(*)::int from operations o where o.business_id = b.id and o.kind in ('order', 'market_order', 'hold', 'appointment', 'party', 'private_event', 'table', 'night', 'trip', 'enrollment', 'visit', 'tickets', 'rental', 'plan') and o.sent_at > now() - interval '30 days' and not o.is_test) as pedidos30,
            exists (select 1 from negocio_cuenta_cobro(b.id) z where z.cobra) as stripe,
            exists (select 1 from licenses l where l.business_id = b.id and l.status = 'valid' and l.kind <> 'inspeccion_sin_programa' and licencia_vale(l.id)) as licencia, to_char(b.created_at at time zone ci.timezone, 'YYYY-MM-DD') as creado
       from businesses b join categories c on c.id = b.category_id join cities ci on ci.id = b.city_id left join business_stats_cache s on s.business_id = b.id
      where ${w.join(" and ")} order by b.city_id, b.name, b.id limit ${CSV_MAX}`, p);
  const cab = ["id", "negocio", "ciudad", "categoria", "plan", "verificado", "calificacion", "resenas", "perfil_pct", "estado", "pedidos_30d", "cobros_stripe", "licencia_verificada", "creado"];
  const filas = r.rows.map((x) => [x.id, x.name, x.ciudad, x.cat, x.plan, x.verified ? "si" : "no", x.rating?.toFixed(1) ?? "", x.reviews, x.perfil, x.estado, x.pedidos30, x.stripe ? "si" : "no", x.licencia ? "si" : "no", x.creado]);
  return { csv: [cab, ...filas].map((l) => l.map(celda).join(",")).join("\n") + "\n", n: r.rows.length };
}

/* El 360° de un negocio: lo que ve el cliente, lo que hizo el dueño, lo que hizo el equipo. */
/* MER-0b · Si un mercado cobra con tarjeta en la app (su ajuste y su cuenta de cobro) y quién lo cambió por última vez, para su 360°: solo se mira; lo cambia él en su panel. */
async function tarjetaEnApp(id: string): Promise<{ tarjeta: boolean; cobra: boolean; cambio: { at: string; quien: string | null; a: boolean } | null }> {
  const r = (await qAcceso<{ tarjeta: boolean; cobra: boolean }>({ negocio: id },
    `select coalesce((select pay_card from delivery_settings where business_id = $1), false) as tarjeta, coalesce((select charges_enabled from stripe_accounts where business_id = $1), false) as cobra`, [id])).rows[0]!;
  const k = (await db().query<{ at: string; quien: string | null; a: boolean }>(
    `select to_char(e.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1), '')), '') as quien, e.after->>'tarjeta' = 'Sí' as a
       from audit_entries e left join users u on u.id = uuid_o_nulo(e.actor_id) where e.target_kind = 'business' and e.target_id = $1 and e.action = 'pedidos.tarjeta' order by e.at desc, e.id desc limit 1`, [id])).rows[0] ?? null;
  return { ...r, cambio: k };
}
export async function negocio360(s: Staff, id: string) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 80) return null;
  const b = (await db().query<{
    id: string; name: string; cat: string; cat_en: string; cat_id: string; city: string; ciudad: string; subs: string | null; subs_en: string | null; status: string; estado: string; tz: string;
    status_reason: string | null; causa: string | null; parada: boolean; status_at: string | null; temp_until: string | null; temp_reason: string | null; closed_today: boolean;
    phone: string | null; address: string | null; email: string | null; about: { es: string; en: string } | null; amen: string[]; logo: string | null;
    created: string; updated: string; plan: string; verified: boolean; rating: number | null; reviews: number; perfil: number; origin: string;
    owner_id: string | null; owner: string | null; owner_phone: string | null; trial_until: string | null; trial_days: number | null;
    mi: number | null; admin_edits: Record<string, { at: string; by: string }>; staff_hidden: boolean; op: string; from_home: boolean; precio: 1 | 2 | 3 | null; fundado: number | null; who: unknown;
    items: number; email_ok: boolean; faqs: number; crit: number; itemsw: [string, string] | null;
    lat: number | null; lng: number | null; clat: number; clng: number; geo_fixed: string | null; geo_fixed_reason: string | null; merged_into: string | null; merged_name: string | null;
  }>(
    `select b.id, b.name, c.name->>'es' as cat, b.category_id as cat_id, b.city_id as city, ci.name as ciudad, ci.timezone as tz,
            (select string_agg(sc.name->>'es', ', ' order by array_position(b.subcategory_ids, sc.id)) from subcategories sc where sc.id = any(b.subcategory_ids[1:2])) as subs,
            (select string_agg(coalesce(sc.name->>'en', sc.name->>'es'), ', ' order by array_position(b.subcategory_ids, sc.id)) from subcategories sc where sc.id = any(b.subcategory_ids[1:2])) as subs_en, coalesce(c.name->>'en', c.name->>'es') as cat_en,
            b.status, b.hidden_cause as causa, ${ESTADO_SQL} as estado, b.status_reason, b.safety_stop_at is not null as parada, b.status_at, b.temp_closed_until as temp_until, b.temp_closed_reason as temp_reason,
            coalesce(b.closed_on = (now() at time zone ci.timezone)::date, false) as closed_today,
            b.phone, b.address, b.email, b.about, b.amenities as amen, b.logo_url as logo, b.created_at as created, b.updated_at as updated,
            coalesce(s.plan,'free') as plan, coalesce(s.verified,false) as verified, s.rating_avg::float as rating, coalesce(s.review_count,0) as reviews,
            perfil_fuerza(b.id) as perfil, b.origin, b.owner_user_id as owner_id,
            nullif(trim(coalesce(u.first_name,'') || ' ' || coalesce(u.last_name,'')), '') as owner, u.phone as owner_phone,
            b.category_attrs->'onb'->'trial'->>'until' as trial_until, (b.category_attrs->'onb'->'trial'->>'days')::int as trial_days,
            case when b.geo is null then null else round((st_distance(b.geo, ci.center) / 1609.34)::numeric, 1)::float end as mi,
            st_y(b.geo::geometry) as lat, st_x(b.geo::geometry) as lng, st_y(ci.center::geometry) as clat, st_x(ci.center::geometry) as clng,
            to_char(b.geo_fixed_at at time zone ci.timezone, 'MM/DD/YYYY') as geo_fixed, b.geo_fixed_reason,
            b.admin_edits, b.price_level as precio, b.founded_year as fundado, b.category_attrs->'who' as who, b.staff_hidden, b.operation as op, b.works_from_home as from_home, b.merged_into, (select m.name from businesses m where m.id = b.merged_into) as merged_name,
            ${SERVICIOS_CONTADOS("b")} as items,
            coalesce(u.email_verified, false) as email_ok, (select count(*)::int from faqs f where f.business_id = b.id) as faqs,
            (select count(*)::int from reviews rv where rv.business_id = b.id and rv.status = 'visible' and rv.reply is null and rv.stars <= 3) as crit, null as itemsw
       from businesses b join categories c on c.id = b.category_id join cities ci on ci.id = b.city_id
       left join business_stats_cache s on s.business_id = b.id left join users u on u.id = b.owner_user_id
      where b.id = $1 and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[]))`, [id, s.cities])).rows[0];
  if (!b) return null;
  const suyo = await esSuNegocio(db(), s.id, b.id);
  const [fotos, horas, equipo, notas, historial, casos, sello, cifras, lic, menu, mods] = await Promise.all([
    db().query<{ id: string; url: string; status: string; removed_reason: string | null; removed_note: string | null; sort: number }>(
      `select id, url, status, removed_reason, removed_note, sort from media where owner_kind = 'business' and owner_id = $1
         and (status = 'visible' or removed_reason = 'admin') order by status = 'visible' desc, sort, created_at`, [id]),
    db().query<{ weekday: number; open: boolean; ranges: [string, string][] }>(`select weekday, open, ranges from business_hours where business_id = $1 and module = '' order by weekday`, [id]),
    db().query<{ id: string; kind: string; status: string; name: string; role: { es: string } | null; since: number | null; phone: string | null; show: boolean; hidden: boolean; hidden_reason: string | null; causa: string | null;
      panel: boolean; panel_off: string | null; partes: string[]; dicho: boolean; uid: string | null; visto: string | null; seat: number | null; cauto: boolean | null; cdep: number | null }>(
      `select id, kind, status, chair_seat as seat, chair_auto as cauto, chair_deposit_cents as cdep, display_name as name, role, since_year as since, ${telTapado("m")} as phone, show_on_page as show, hidden_by_admin is not null as hidden, hidden_reason, hidden_cause as causa,
              (user_id is not null and cardinality(panel_access) > 0) as panel, panel_off_reason as panel_off, case when kind = 'renter' then partes_de_renta(panel_access) else panel_access end as partes, panel_said_at is not null as dicho, user_id::text as uid, panel_visto_at as visto
         from business_members m where business_id = $1 and status <> 'removed' order by (kind = 'owner') desc, sort, id`, [id]),
    db().query<{ text: string; quien: string | null; at: string }>(
      `select n.text, u.first_name as quien, n.at from admin_notes n left join users u on u.id = n.by_staff where n.target_kind = 'business' and n.target_id = $1 order by n.at desc limit 20`, [id]),
    db().query<{ action: string; before: unknown; after: unknown; reason: string | null; at: string; quien: string | null; actor_kind: string }>(
      `select a.action, case when not ${AUDITORIA_DELICADA("a")} then a.before end as before, case when not ${AUDITORIA_DELICADA("a")} then a.after end as after, case when not ${AUDITORIA_DELICADA("a")} then a.reason end as reason, a.at, coalesce(nullif(trim(coalesce(u.first_name,'') || ' ' || coalesce(left(u.last_name,1),'')), ''), 'Sistema') as quien, a.actor_kind
         from audit_entries a left join users u on u.id = uuid_o_nulo(a.actor_id)
        where a.target_kind = 'business' and a.target_id = $1 and a.actor_kind = 'staff' order by a.at desc limit 6`, [id]),
    // Seguridad · S-99 · Lo reservado que sigue abierto: solo cuántos hay en cada cola, sin su caso.
    qAcceso<{ id: string; queue: string; opened_at: string; status: string; n: number | null }>({ equipo: s.id },
      `with c as materialized (select q.id, q.queue, q.opened_at, q.status, ${COLA_RESERVADA} as del from queue_items q where q.business_id = $1 and (q.status = 'open' or q.id in (select z.id from queue_items z where z.business_id = $1 order by z.opened_at desc limit 10)))
       (select id::text, queue, opened_at, status, null::int as n from c where not del order by status = 'open' desc, opened_at desc limit 10)
       union all (select '', queue, null, 'open', count(*)::int from c where del and status = 'open' group by queue order by queue)`, [id]),
    db().query<{ status: string; note: string | null; at: string }>(`select status, note, created_at as at from verification_requests where business_id = $1 order by created_at desc limit 1`, [id]),
    db().query<{ v30: number; c30: number }>(
      `select (select coalesce(sum(n),0)::int from business_views_daily where business_id = $1 and day > (select (now() at time zone ci.timezone)::date from businesses b join cities ci on ci.id = b.city_id where b.id = $1) - 30) as v30,
              (select count(*)::int from contact_taps where business_id = $1 and at > now() - interval '30 days') as c30`, [id]),
    licenciasTodas(id),
    // Menú (Comida): los platos con su estado, para ocultar uno con motivo (el dueño lo ve en su panel).
    db().query<{ id: string; name: string; en: string | null; sec: string | null; cents: number; hidden: boolean; reason: string | null; module: string; dur: number | null; extra: boolean; own: boolean; k: string | null; a: Record<string, unknown>; tipo: string | null; sk: string | null; edad: number; tienda: boolean; tallas: string | null; porTipo: string[] | null }>(
      `select i.id::text, i.name->>'es' as name, i.name->>'en' as en, s.name->>'es' as sec, i.price_cents as cents, i.status = 'hidden' as hidden, i.hidden_reason as reason, i.module,
              i.duration_min as dur, i.is_extra as extra, i.sell as own, i.svc_kind as k, i.svc_attrs as a, case when i.svc_attrs->>'fe' = 'don' then fe_tipo_de(i.subcategory_id, i.template_id) end as tipo, i.shop_kind as sk, i.age_min as edad, i.in_store_only as tienda,
              (select string_agg(v.label || ' ' || v.stock_left, ' · ' order by v.sort) from item_variants v where v.item_id = i.id and v.removed_at is null) as tallas,
              case when i.kinds_before <> '{}' and viaje_por_revisar(i.id) then array(select k from viaje_clases_antes(i.id) k where k not in (select viaje_clases_hoy(i.id)) order by k) end as "porTipo"
         from items i left join item_sections s on s.id = i.section_id where i.business_id = $1 and i.module in ('menu', 'svc', 'shop') and i.removed_at is null order by i.module, s.sort, i.sort, i.id`, [id]),
    // Pedidos en línea de este mes (mes de la ciudad): los que cuentan para el techo Free y todos.
    db().query<{ off: Record<string, { reason: string; at: string }>; mes: number; free: number; cap: number | null; rmes: number; rpend: number; rsv: boolean; fon: boolean; fviva: number; fhoy: number; fsent: number; fsal: number }>(
      `select b.modules_off as off,
              (select count(*)::int from operations o where o.business_id = b.id and o.kind = 'order' and o.sent_at >= date_trunc('month', now() at time zone c.timezone) at time zone c.timezone) as mes,
              (select count(*)::int from operations o where o.business_id = b.id and o.kind = 'table' and o.sent_at >= date_trunc('month', now() at time zone c.timezone) at time zone c.timezone) as rmes,
              (select count(*)::int from operations o where o.business_id = b.id and o.kind = 'table' and o.status = 'pending') as rpend, 'rsv' = any(b.modules_on) as rsv,
              coalesce((select r.queue_on from reservation_settings r where r.business_id = b.id), false) as fon,
              (select count(*)::int from walkin_queue q where q.business_id = b.id and q.status in ('waiting', 'called', 'coming')) as fviva,
              (select count(*)::int from walkin_queue q where q.business_id = b.id and q.joined_at >= date_trunc('day', now() at time zone c.timezone) at time zone c.timezone) as fhoy,
              (select count(*)::int from walkin_queue q where q.business_id = b.id and q.status = 'seated' and q.joined_at >= date_trunc('day', now() at time zone c.timezone) at time zone c.timezone) as fsent,
              (select count(*)::int from walkin_queue q where q.business_id = b.id and q.status in ('left', 'removed') and q.joined_at >= date_trunc('day', now() at time zone c.timezone) at time zone c.timezone) as fsal,
              (select count(*)::int from operations o where o.business_id = b.id and o.kind = 'order' and o.free_quota_month = to_char(now() at time zone c.timezone, 'YYYY-MM')) as free,
              cfg_int('free_ops_cap') as cap
         from businesses b join cities c on c.id = b.city_id where b.id = $1`, [id]),
  ]);
  const tr = prueba(b.trial_until, b.trial_days);
  const dias = aPanel(horas.rows), visibles = fotos.rows.filter((x) => x.status === "visible").length;
  const fz = fuerza({
    items: b.items, itemsW: ((TLOnbNeg.CFG?.[b.cat_id]?.items as [string, string] | undefined) ?? ["servicios", "services"]), galeria: visibles, about: !!b.about?.es, logo: !!b.logo,
    sello: b.verified, correo: b.email_ok, faqs: b.faqs, resenasSinResponder: b.crit ?? 0, equipo: equipo.rows.filter((m) => m.kind !== "owner" && m.status === "active").length,
    aDomicilio: b.op === "casa", diasAbiertos: dias.filter((d) => d.on).length, amenidades: b.amen.length, pro: b.plan === "pro",
  });
  // Ig-2 · Con qué es el lugar se sabe si un «donativo» de su tienda es su precio de caja (igual que en su página y en su panel).
  const CFe = await import("./fe-comun"), hFe = b.cat_id === "NEG-FE" ? await (await import("./fe")).herramientaFe(id) : null;
  return {
    fuerza: fz,
    ...b, phone: telefonoBonito(b.phone), owner_phone: telefonoBonito(b.owner_phone), trial: tr && tr.on ? tr : null,
    fotos: fotos.rows, horas: dias, equipo: equipo.rows, notas: notas.rows, historial: historial.rows,
    casos: casos.rows.filter((x) => x.n === null), casosReservados: casos.rows.flatMap((x) => (x.n === null ? [] : [{ queue: x.queue, n: x.n }])), sello: sello.rows[0] ?? null, licencias: lic, cifras: cifras.rows[0] ?? { v30: 0, c30: 0 },
    menu: menu.rows.filter((x) => x.module === 'menu'), servicios: menu.rows.filter((x) => x.module === 'svc' && x.k !== 'renta' && x.k !== 'venta' && x.k !== 'auto').map((x) => ({ ...x, porTipo: x.porTipo?.map((k) => ({ k, ...permisoNombre(k) })) ?? null }))
      .map((x) => (hFe && CFe.cajaAlLeer(hFe, { k: x.k, fe: x.a?.fe as string | undefined, cents: x.cents, tipo: x.tipo, name: { es: x.name, en: x.en ?? "" } }) ? { ...x, a: { ...x.a, fe: "pcaja" } } : x)), productos: menu.rows.filter((x) => x.module === 'shop'), modsOff: mods.rows[0]?.off ?? {}, otroDia: b.cat_id === "NEG-FOOD" ? await otroDiaDe(id) : null, fogon: b.cat_id === "NEG-FOOD" ? await (await import("./fogon-equipo")).fogon360(id) : null, medida: b.cat_id === "NEG-FOOD" ? await (await import("./medida-equipo")).medida360(id) : null, semana: b.cat_id === "NEG-FOOD" ? await (await import("./semana-equipo")).semana360(id) : null, camion: b.cat_id === "NEG-FOOD" ? await (await import("./camion-equipo")).camion360(id) : null, pedidosMes: mods.rows[0]?.mes ?? 0, pedidosFree: mods.rows[0]?.free ?? 0, pedidosCap: mods.rows[0]?.cap ?? 10,
    // CA-3 · El tipo de negocio (las 9 categorías con tipos): el que vale, el de sus subcategorías, el forzado y los tipos encendidos de su categoría.
    tipoNegocio: await (await import("./tipo-negocio")).tipoDelNegocio(id),
    sinEspecialidad: await (await import("./especialidad-servicio")).especialidadAdmin(id), // S-91
    // Tu herramienta (Auto y Hogar, 4a): solo lectura en el Super Admin.
    // B-0 · Belleza: cómo trabaja su equipo y su regla de citas (lo de cada silla va en equipo), en solo lectura.
    comoTrabaja: b.cat_id === "NEG-BELL" ? (await db().query<{ model: string; auto: boolean; resp: number; dep: number; cxh: number; tol: number }>(
      `select z.svc_model as model, coalesce(p.auto_approve, false) as auto, coalesce(p.response_min, 30) as resp, coalesce(p.deposit_cents, 0) as dep, coalesce(p.cancel_free_h, 2) as cxh, coalesce(p.tolerance_min, 15) as tol
         from businesses z left join booking_policies p on p.business_id = z.id where z.id = $1`, [id])).rows[0] ?? null : null,
    herramienta: (await db().query<{ rate: number; warrM: number | null; warrMi: number | null; cut: number | null; h24: boolean; zone: number | null }>(`select t.labor_rate_cents as rate, t.warranty_months as "warrM", t.warranty_miles as "warrMi", t.same_day_cutoff_h as cut, t.h24, b.service_radius_mi as zone from trade_settings t join businesses b on b.id = t.business_id where t.business_id = $1`, [id])).rows[0] ?? null,
    // Tu herramienta de Doctores y Profesionales (4h-2): el mismo resumen que ve el dueño, en solo lectura.
    // Mercados y Tiendas (4n): Tu herramienta en solo lectura.
    herramientaRetail: rubroRetail(b.cat_id) ? await (async () => { const h = await herramientaRetail(id); return h ? { merc: h.rubro === "merc" ? { pesa: h.pesa, ...(await tarjetaEnApp(id)) } : null, titulo: h.rubro === "merc" ? "Balanza y pedidos" : "Tallas y apartados", resumen: resumenRetail(h, true) } : null; })() : null,
    herramientaTrans: b.cat_id === "NEG-TRANS" ? await (async () => { const h = await herramientaTrans(id); return h ? { titulo: tituloHerrTrans(h, true), resumen: resumenTrans(h, true), kind: h.kind, forzado: h.forzado } : null; })() : null,
    // Noche (4na · MEM 164 «Super Admin ve "Esta noche" siempre»): el resumen, el tipo y lo que publicó (historial).
    // Educación (4ea): «Grupos y cupos» siempre en solo lectura (summary L306) y cada curso con sus grupos.
    herramientaEdu: b.cat_id === "NEG-EDU" ? await (async () => { const h = await (await import("./edu")).herramientaEdu(id); if (!h) return null;
      const C = await import("./inscripciones-comun");
      return { resumen: C.resumenEdu(h, true), how: [h.how.presencial ? "presencial" : "", h.how.linea ? "en línea" : "", h.how.hibrido ? "híbrido" : "", h.how.esp ? "en español" : ""].filter(Boolean).join(" · "),
        cursos: h.cursos.map((x) => ({ id: x.id, t: x.name.es, vende: x.vende, s: [C.precioInsc(x.cents, x.k, true), x.k === "curso" ? `${x.sem ?? 0} semanas · ${x.hrs ?? 0} h` : "", x.mat ? `matrícula ${C.usdI(x.mat)}` : "", x.plan ? `${x.plan} pagos` : "", x.g1 ? "primera clase gratis" : "",
          x.cert ? `${x.oficial ? "certificado oficial" : "constancia"}: ${x.cert.es}` : "", `${x.grupos.filter((g) => g.estado === "open").length} grupos · ${x.grupos.reduce((a, g) => a + (g.estado === "open" ? g.libres : 0), 0)} cupos libres`].filter(Boolean).join(" · ") })) }; })() : null,
    // Niños (4eb): «Cupos y licencia» en solo lectura (summary L307), el tipo, la licencia del DHS y si recibe por la app.
    herramientaNinos: b.cat_id === "NEG-NINOS" ? await (async () => { const h = await (await import("./ninos")).herramientaNinos(id); if (!h) return null;
      const C = await import("./ninos-comun"), I = await import("./inscripciones-comun");
      return { kind: C.KINDS_NINOS.find((k) => k[0] === h.kind)?.[1] ?? h.kind, cuidado: h.cuidado, resumen: h.cuidado ? C.resumenNinos(h, true) : h.edu ? I.resumenEdu(h.edu, true) : "Solo contacto",
        edad: C.edadTexto(h.edad, true), lic: C.licTexto(h.lic, true), recibe: h.recibe,
        bandas: h.bandas.map((b) => `${b.label.es}: ${b.libres}`).join(" · ") }; })() : null,
    // Deporte (4ec): «Membresías y contrato» o «Liga e inscripciones» en solo lectura (summary L308).
    // Iglesias (4ia): «Horarios y ayuda», «La ayuda de hoy» o «Precios y repatriación» en solo lectura (summary L315–317).
    // Ig-7 · Sus avisos de velorio: cuántos y en qué estado, sin nombres. Esconder y devolver, con la misma puerta que la cola (acciones-velorio.ts) y nunca los de un negocio suyo.
    puedeVelorio: !suyo && s.puede("colas", "aprobar") && s.colas.includes("velorio"),
    velorios: b.cat_id === "NEG-FE" ? await (await import("./velorio")).velorios360(id) : [],
    herramientaFe: b.cat_id === "NEG-FE" ? await (async () => { const h = hFe; if (!h) return null;
      const C = CFe;
      return { titulo: h.kind === "tienda" ? "Por contacto" : C.tituloFe(h, true), resumen: C.resumenFe(h, true), kind: h.kind, forzado: h.forzado,
        horarios: h.horarios.map((x) => `${x.label.es} · ${C.cortoFe(x.dow, x.min, true)} · ${C.LANG_FE[x.lang].es}`), linea: C.lineaFe(h.kind, h.subs).es,
        // Ig-1 e Ig-4 · Lo que su página dice de más: fechas, ayuda, transmisión, cuándo confirmó y qué contestó (lo no contestado se cuenta).
        mas: [...h.fechas.map((x) => ({ t: C.fechaFeTexto(x, true), k: "fecha" as const })), ...h.ayudaHor.map((x) => ({ t: `${x.que === "ropa" ? "Ropa" : "Despensa"} · ${C.DIA_FE(true)[x.dow]![1]} ${C.rangoFe(x.min, x.fin, true)}`, k: "ayuda" as const })),
          ...(h.transmision ? [{ t: h.transmision, k: "video" as const }] : []), ...(C.conHorarios(h.kind) ? [{ t: h.confirmado ?? "Sin confirmar", k: "confirmado" as const }] : []),
          // Ig-6 · Cuántos turnos hubo por día (de 1 a 4 no se guarda el número). Nunca de quién.
          ...(await (await import("./turnos")).conteoTurnos(id)).map((x) => ({ t: `${x.ymd} · ${x.n ?? "menos de 5"}`, en: `${x.ymd} · ${x.n ?? "fewer than 5"}`, k: "turnos" as const })),
          ...C.preguntasDe(h).map((q) => ({ t: `${q.q.es} ${C.respuestaFe(h.resp, q.k, true) ?? "Sin contestar"}`, k: "respuesta" as const })),
          // Ig-2 · La funeraria: su lista de precios, sus piezas sueltas y a qué países repatría.
          ...(h.kind === "fun" ? [{ t: ((al) => (al ? C.listaTexto(al, h.hoy, true) : "Sin lista: su página dice «Pregunta el precio»"))(C.listaAl(h.preciosAl, [...h.totales, ...h.piezas].filter((x) => x.vende))), k: "lista" as const },
            ...h.paises.map((x) => ({ t: C.paisTexto(x, true), k: "pais" as const }))] : [])] }; })() : null,
    // Bienes Raíces (4ib): «Propiedades y visitas» y sus variantes en solo lectura (summary L319), cada propiedad con su estado y sus montos
    // (calculados por el servidor), la línea fija y la declaración de mayores por revisar. La dirección exacta no sale aquí.
    herramientaInm: b.cat_id === "NEG-INMUEBLE" ? await (async () => { const h = await (await import("./inmuebles")).herramientaInm(id); if (!h) return null;
      const esp = await (await import("./visitas-inm")).enEspera(id);
      const C = await import("./inmuebles-comun");
      return { titulo: C.sinPropiedades(h.kind) ? "Por servicios" : C.tituloInm(h, true), resumen: C.resumenAdminInm(h), kind: h.kind, forzado: h.forzado, linea: C.lineaInm(h.kind, h.subs).es,
        props: h.props.map((p) => ({ id: p.id, rev: p.rev, name: p.name.es, adm: p.adm, espera: esp[p.id] ?? 0, senior: p.senior ? p.seniorSt : null,
          sub: [C.PROP[p.kind].es, p.rent != null ? `${C.usd(p.rent)}${C.porL(p.kind, true)}` : p.price != null ? C.usd(p.price) : "", p.moveIn != null ? `Para mudarte ${C.usd(p.moveIn)}` : "",
            p.cuota != null ? C.cuotaTexto(p.cuota, p.downPct, true) : "", C.ESTADO(ES)[p.status], p.deal === "renta" ? (p.ssnReq ? "piden seguro social" : "sin seguro social") : "",
            p.addrPublic ? "dirección en su página" : "solo la zona", `${p.horas} horas de visita`].filter(Boolean).join(" · ") })) }; })() : null,
    // Venta de Autos (4ic): «Inventario del lote» en solo lectura (summary L321), cada vehículo con su total en la puerta (del servidor), la
    // línea fija y el cargo del dealer con el tope de PA.
    herramientaAutos: b.cat_id === "NEG-DEALER" ? await (async () => { const h = await (await import("./autos")).herramientaAutos(id); if (!h) return null;
      const esp = await (await import("./visitas-inm")).enEspera(id);
      const C = await import("./autos-comun");
      return { titulo: C.conInventario(h.kind) ? C.tituloAutos(h, true) : "Por servicios", resumen: C.resumenAutos(h, true), kind: h.kind, forzado: h.forzado, linea: C.lineaAutos(h.kind, h.pro).es,
        anuncio: h.anuncio, // S-58
        cargo: `Cargo del dealer ${C.usd(h.fee)} · tope del estado ${C.usd(h.tope)} · placas y título ${h.tags == null ? "aparte" : C.usd(h.tags)}${h.taxBp != null ? ` · impuesto ${C.pctBp(h.taxBp)}` : " · falta el impuesto de la ciudad"}`,
        carros: h.carros.map((x) => ({ id: x.id, name: x.name.es, adm: x.adm, espera: esp[x.id] ?? 0, sub: [C.BODY[x.body].es, x.vin ? `VIN ${x.vin}` : "sin VIN", C.TITULO(ES)[x.title], x.miles != null ? `${x.miles.toLocaleString("en-US")} millas` : "",
          C.puertaTexto(x.puerta, true), x.est ? C.pagoTexto(x.est, true) : "", x.bhph ? C.bhphTexto(x.bhph, true) : "", x.title === "salvage" ? C.SALVAGE.es : "", C.ESTADO_CARRO(ES)[x.status]].filter(Boolean).join(" · ") })) }; })() : null,
    herramientaDep: b.cat_id === "NEG-DEPORTE" ? await (async () => { const h = await (await import("./deporte")).herramientaDeporte(id); if (!h) return null;
      const C = await import("./deporte-comun");
      return { titulo: h.memb || h.liga ? C.tituloDep(h, true) : "Por contacto", resumen: h.memb || h.liga ? C.resumenDep(h, true) : "Visita, club, tiro o nutrición: la gente llama o escribe", kind: h.kind,
        contrato: h.memb ? C.contratoTexto(h, true) : null }; })() : null,
    herramientaNoche: b.cat_id === "NEG-NOCHE" ? await (async () => { const h = await herramientaNoche(id); if (!h) return null;
      const H = await historialNoche(id, null, 12), S = await programaSemana(id, h.hoy);
      // La semana anunciada (quién toca), en solo lectura.
      const semana = h.noches.flatMap((n) => { const p = S.get(n.fecha); return p ? [{ fecha: n.fecha, abre: n.abre, artista: p.artista, nota: p.nota, fijo: p.fijo, evento: !!p.href }] : []; });
      return { semana, resumen: resumenNoche(h, true), kind: h.kind, forzado: h.forzado, hist: H.map((p) => ({ t: postTexto(p.field, p.value, true), at: p.at, quien: p.quien })) }; })() : null,
    confianzaHogar: b.cat_id === "NEG-HOGAR" ? await (await import("./confianza")).confianzaPanel(id) : null, // H-3 · lo que declara y su garantía
    herramientaFiesta: b.cat_id === "NEG-FIESTA" ? await (async () => { const h = await herramientaFiesta(id); return h ? { resumen: resumenFiesta(h, true, !(await (await import("./cuenta-activa")).cuentaActiva(id))) } : null; })() : null,
    herramientaSP: b.cat_id === "NEG-SALUD" || b.cat_id === "NEG-PRO" ? await (async () => { const h = await herramientaSP(id, b.cat_id === "NEG-SALUD" ? "salud" : "pro"); return h ? { resumen: resumenSP(h, true, { ok: lic.filter((l) => l.status === "valid").length, rev: lic.filter((l) => l.status === "review").length }), gov: h.rubro === "pro" ? h.gov : [], acepta: h.rubro === "salud" && h.ins.length ? aceptaTexto(h, true) : null } : null; })() : null,
    rsvMes: mods.rows[0]?.rmes ?? 0, rsvPend: mods.rows[0]?.rpend ?? 0, rsvOn: !!mods.rows[0]?.rsv,
    filaOn: !!mods.rows[0]?.fon, filaViva: mods.rows[0]?.fviva ?? 0, filaHoy: mods.rows[0]?.fhoy ?? 0, filaSent: mods.rows[0]?.fsent ?? 0, filaSal: mods.rows[0]?.fsal ?? 0, // C-11a · la fila de hoy: cuántos, nunca quiénes
    // 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda», (3)) · Su propio negocio (su persona es la dueña o es de su equipo con algo del panel): sin
    // ningún permiso y el candado arriba (hacer() lo exige en cada acción). Guardián equipoNoActuaSobreSuNegocio.
    puede: suyo ? { editar: false, retirar: false, cerrar: false, destacar: false } : { editar: s.puede("neg", "editar"), retirar: s.puede("neg", "retirar"), cerrar: s.puede("neg", "retirar") && s.role === "admin", destacar: s.puede("mkt", "editar"), fogon: s.puede("tx", "aprobar"), permisos: s.puede("neg", "editar") && s.puede("cat", "encender") },
    suyo,
    // IV (POR-6) · ¿rige ya lo que pide de depósito? Sin cuenta de cobro activa espera, y el 360° lo dice.
    cobraActiva: await (await import("./cuenta-activa")).cuentaActiva(id),
    // A6 · Especialidades (subcategorías): la lista ordenada, las que se pueden elegir y qué trae cada una (perfil y servicios del negocio ligados).
    esp: await opcionesEspecialidades(b.id, b.cat_id),
    // Contenido · reseñas (las 8 más recientes, visibles u ocultas; el caso abierto si alguien la reportó).
    resenas: (await db().query<{ id: string; name: string; stars: number; body: string; reply: boolean; status: string; hidden_reason: string | null; caso: string | null }>(
      `select r.id::text, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1), '')), ''), 'Vecino') as name, r.stars, r.body,
              r.reply is not null as reply, r.status, r.hidden_reason,
              (select q.id::text from queue_items q where q.queue = 'rep' and q.subject_kind = 'review' and q.subject_id = r.id::text and q.status = 'open' limit 1) as caso
         from reviews r join users u on u.id = r.user_id where r.business_id = $1 and r.status <> 'removed' order by r.id desc limit 8`, [b.id])).rows,
    videos: await (await import("./video-negocio")).videosDe360(id),
    // Contenido · novedades (hasta 20: primero las que no quitó el dueño, con su estado y votos).
    novedades: (await db().query<{ id: string; kind: string; title: string; body: string; st: string; hidden_reason: string | null; up: number; dn: number; h: number }>(
      `select p.id::text, p.kind, p.title, p.body, p.hidden_reason,
              case when p.hidden_at is not null then 'adm' when p.status = 'removed' then 'quitada' when p.status = 'stopped' then 'detenida'
                   when p.ends_at is not null and p.ends_at <= now() then 'terminada' when p.publish_at > now() then 'programada' else 'live' end as st,
              (select count(*)::int from post_votes v where v.post_id = p.id and v.v = 1) as up, (select count(*)::int from post_votes v where v.post_id = p.id and v.v = -1) as dn,
              floor(extract(epoch from now() - p.publish_at) / 3600)::int as h
         from business_posts p where p.business_id = $1 order by (p.status = 'removed'), p.id desc limit 20`, [b.id])).rows,
    // Contenido · vacantes (hasta 20: primero las abiertas), con sus solicitudes.
    vacantes: (await db().query<{ id: string; title: string; pay: number; payTo: number | null; st: string; hidden_reason: string | null; apps: number; h: number }>(
      `select j.id::text, j.title->>'es' as title, j.pay_from_cents as pay, j.pay_to_cents as "payTo", j.hidden_reason,
              case when j.hidden_at is not null then 'adm' else j.status end as st,
              (select count(*)::int from job_applications a where a.job_id = j.id) as apps,
              floor(extract(epoch from now() - coalesce(j.published_at, j.created_at)) / 3600)::int as h
         from job_postings j where j.business_id = $1 order by (j.status = 'removed'), (j.status = 'live') desc, j.id desc limit 20`, [b.id])).rows,
    resenasN: (await db().query<{ n: number; rep: number }>(`select count(*)::int as n, count(*) filter (where reply is not null)::int as rep from reviews where business_id = $1 and status <> 'removed'`, [b.id])).rows[0]!,
  };
}
export type Negocio360 = NonNullable<Awaited<ReturnType<typeof negocio360>>>;

/* F-1 · «Recibir pedidos cuando estás cerrado» de un negocio de Comida, para Negocios 360° (se pausa con motivo: moduloPausar «otrodia»). */
async function otroDiaDe(id: string) {
  return (await db().query<{ ciudad: boolean; dias: number; cierreMin: number; capDia: number | null; capMedia: number | null; vivos: number }>(
    `select flag_en_ciudad('comida.proxima_apertura', b.city_id) as ciudad, coalesce(s.dias, 0)::int as dias, coalesce(s.cierre_min, 0)::int as "cierreMin", s.cap_dia::int as "capDia", s.cap_media::int as "capMedia",
            (select count(*)::int from operation_encargos e join operations o on o.id = e.operation_id where e.business_id = b.id and e.clase = 'apertura' and (o.status = 'confirmed' or o.status = 'pending' and o.respond_by > now())) as vivos
       from businesses b left join apertura_settings s on s.business_id = b.id where b.id = $1`, [id])).rows[0] ?? null;
}
