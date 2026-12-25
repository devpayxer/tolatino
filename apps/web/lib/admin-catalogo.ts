import "server-only";
import { rotulosEsp } from "./esp-etiquetas";
import type { Staff } from "./admin";
import { catalogoConfig, cfgSql } from "./config";
import { db } from "./db";
import { qAcceso } from "./acceso-db";
import { slugCat } from "./directorio";
import { familiasDe, perfilesDe, plantillasDe, type Perfil, type Plantilla } from "./catalogo-sub";
import { askDe, bizDe, kindsDe, kindsMinDe, modulosDe } from "./catalogo-kinds";
import { rubroDe } from "./oficios";
import { EMER_AUTO } from "./solicitudes";
import type { Control } from "./catalogo-sub-comun";

/* ADM-CAT · Catálogo (Super Admin.dc.html secCat / catDetail / filtDetail): las 17 categorías con sus subcategorías,
   los sinónimos de Buscar, lo que se busca sin oferta, los filtros de cada categoría y los módulos. Todo sale de la
   base: lo que se cambia aquí lo leen la página de categoría y Buscar. */
const NOMBRE = (a: string) => `nullif(trim(coalesce(${a}.first_name, '') || ' ' || coalesce(${a}.last_name, '')), '')`;

export async function categoriasAdmin() {
  return (await db().query<{ id: string; es: string; en: string; icon: string; op_kind: string | null; line: string | null; line_en: string | null; subs: number; off: number; negocios: number; pro: number; filtros: number; filtros_off: number }>(
    `select c.id, c.name->>'es' as es, c.name->>'en' as en, c.icon, c.op_kind, c.fixed_line->>'es' as line, c.fixed_line->>'en' as line_en,
            (select count(*)::int from subcategories s where s.category_id = c.id and s.status = 'on') as subs,
            (select count(*)::int from subcategories s where s.category_id = c.id and s.status = 'off') as off,
            (select count(*)::int from businesses b where b.category_id = c.id and b.status = 'active') as negocios,
            (select count(*)::int from businesses b join business_stats_cache st on st.business_id = b.id where b.category_id = c.id and b.status = 'active' and st.plan = 'pro') as pro,
            (select count(*)::int from filter_options f where f.category_id = c.id) as filtros,
            (select count(*)::int from filter_options f where f.category_id = c.id and not f.active) as filtros_off
       from categories c order by negocios desc, c.sort`)).rows;
}

export type Bi = { es: string; en: string };
/* CA-4 · Una familia y un tipo de negocio de la categoría, como los ve el Catálogo. */
export type FamiliaAdmin = { key: string; name: Bi; sort: number; on: boolean; perfiles: number };
export type TipoAdmin = { key: string; name: Bi; sort: number; on: boolean; defecto: boolean; subs: number; forzados: number };
/* Los tipos forzados por negocio (kind_override) de las seis tablas que lo tienen: un tipo así no se apaga (plan, cambio 7). */
export const FORZADOS = `select business_id, kind_override from trans_settings where kind_override is not null
  union all select business_id, kind_override from noche_settings where kind_override is not null
  union all select business_id, kind_override from insc_settings where kind_override is not null
  union all select business_id, kind_override from fe_settings where kind_override is not null
  union all select business_id, kind_override from inm_settings where kind_override is not null
  union all select business_id, kind_override from dealer_settings where kind_override is not null`;
/* C-0a (0570) · Una subcategoría entera con control: pide permiso, o la revisa un abogado y dice por qué. */
export type SubPide = { sub: string; es: string; en: string; control: Exclude<Control, "normal">; motivo: Bi | null; permiso: string | null; estados: string[] /* con una regla encendida; US = federal; vacío = en ninguno se puede comprobar */; desde: string | null };
export const PIDEN = `select s.id as sub, s.name->>'es' as es, coalesce(s.name->>'en', s.name->>'es') as en, p.control, p.reason as motivo, p.license_need as permiso, p.control_at as desde,
       array(select distinct r.scope from license_rules r where r.license_class = p.license_need and r.status = 'on' order by 1) as estados
  from subcategory_controls p join subcategories s on s.id = p.subcategory_id where s.category_id = $1 and s.status = 'on' order by p.control = 'abogado', s.sort, s.id`;
/* Permisos de comida (regla 7) · Las clases de permiso que esta categoría pide y no tienen ninguna regla encendida, en ningún estado: cuántas especialidades enteras y cuántos sugeridos
   encendidos se quedan sin salida al encenderla (un sugerido cuenta por su propio permiso o por el de su especialidad), y cuántos siguen apagados hasta que la clase tenga regla. Lo dice la hoja de encender y lo guarda la auditoría. */
export type ClaseSinRegla = { clase: string; subs: number; sugeridos: number; apagados: number };
export const SIN_REGLA = `with s as (select id from subcategories where category_id = $1 and status = 'on'),
  p as (select k.license_need as clase, k.subcategory_id as sub, null::bigint as tpl, null::bigint as off from subcategory_controls k join s on s.id = k.subcategory_id where k.control = 'permiso'
        union select t.license_need, null, case when t.status = 'on' then t.id end, case when t.status <> 'on' then t.id end from service_templates t join s on s.id = t.subcategory_id where t.control = 'permiso'
        union select k.license_need, null, t.id, null from subcategory_controls k join s on s.id = k.subcategory_id join service_templates t on t.subcategory_id = k.subcategory_id and t.status = 'on' and t.control <> 'abogado' where k.control = 'permiso')
  select p.clase, count(p.sub)::int as subs, count(p.tpl)::int as sugeridos, count(p.off)::int as apagados from p
   where not exists (select 1 from license_rules r where r.license_class = p.clase and r.status = 'on') group by p.clase order by p.clase`;
/* CA-7a · Un sugerido apagado por su control, con su subcategoría y su motivo. */
export type ApagadoAdmin = { id: string; sub: string; subEs: string; subEn: string; name: Bi; control: Control; motivo: Bi | null; permiso: string | null };
export type DiaPlantilla = { on: boolean; a: number; b: number };
export type OnbCategoria = { horario?: DiaPlantilla[] | null; ph_nombre?: Bi; ph_item?: Bi };

export async function categoriaAdmin(id: string) {
  if (!/^NEG-[A-Z]+$/.test(id)) return null;
  const c = (await db().query<{ id: string; es: string; en: string; icon: string; op_kind: string | null; line: { es: string; en: string } | null; title: string | null; capitulos: number; onb: OnbCategoria; off: string[]; corto: string; catalogOn: boolean }>(
    `select k.id, k.name->>'es' as es, k.name->>'en' as en, k.icon, k.op_kind, k.fixed_line as line, k.page->'title'->>'es' as title,
            coalesce(jsonb_array_length(k.page->'chapters'), 0) as capitulos, k.onb, k.off_cities as off, k.catalog_on as "catalogOn",
            k.short->>'es' as corto
       from categories k where k.id = $1`, [id])).rows[0];
  if (!c) return null;
  /* 17 dic (decisión del fundador) · La portada y los mosaicos de fotos ya no salen en la página de la categoría (C-018 → C-021): el Catálogo no los
     ofrece. Lo subido sigue guardado (categories.page_admin y sus fotos, nada se borra). */
  const [subs, negocios, rapidos, hist, ciudades, otras, familias, tipos, apagados, piden, sinRegla] = await Promise.all([
    // 9n · Las fusionadas salen con el nombre de la que las recibió (Separar las devuelve).
    db().query<{ id: string; es: string; en: string; status: string; n: number; equipo: boolean; reason: string | null; into_id: string | null; into_es: string | null; plantillas: number; apagadas: number; familia: string | null; perfil: boolean; tipo: string | null }>(
      `select s.id, s.name->>'es' as es, s.name->>'en' as en, s.status, s.business_type as tipo, s.created_by is not null as equipo, s.status_reason as reason,
              s.merged_into as into_id, d.name->>'es' as into_es,
              -- A2 · cuántas plantillas encendidas tiene y si tiene perfil propio (dos subconsultas por fila, sin N+1 desde el código)
              (select count(*)::int from service_templates t where t.subcategory_id = s.id and t.status = 'on') as plantillas,
              -- CA-7a · los sugeridos apagados y la familia de su perfil
              (select count(*)::int from service_templates t where t.subcategory_id = s.id and t.status = 'off') as apagadas,
              (select p.family from subcategory_profiles p where p.subcategory_id = s.id) as familia,
              exists (select 1 from subcategory_profiles p where p.subcategory_id = s.id) as perfil,
              case when s.status = 'merged' then coalesce((select cardinality(m.business_ids) from subcategory_merges m where m.from_id = s.id and m.undone_at is null), 0)
                   else (select count(*)::int from businesses b where b.subcategory_ids @> array[s.id] and b.status = 'active') end as n
         from subcategories s left join subcategories d on d.id = s.merged_into where s.category_id = $1 order by s.sort, s.id`, [id]),
    db().query<{ id: string; name: string; plan: string; verified: boolean; cover: string | null }>(
      `select b.id, b.name, coalesce(st.plan, 'free') as plan, coalesce(st.verified, false) as verified,
              (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as cover
         from businesses b left join business_stats_cache st on st.business_id = b.id where b.category_id = $1 and b.status = 'active'
        order by (st.plan = 'pro') desc nulls last, st.review_count desc nulls last, b.name limit 4`, [id]),
    db().query<{ label: string }>(`select label->>'es' as label from filter_options where category_id = $1 and quick and active order by sort`, [id]),
    historial(["category", "subcategory"], id),
    // 9n · Activa por ciudad: cada ciudad con cuántos negocios activos de la categoría tiene (lo que afecta apagarla).
    db().query<{ id: string; name: string; status: string; negocios: number }>(
      `select ci.id, ci.name, ci.status, (select count(*)::int from businesses b where b.category_id = $1 and b.city_id = ci.id and b.status = 'active') as negocios
         from cities ci order by ci.sort, ci.id`, [id]),
    db().query<{ id: string; es: string; en: string }>(`select id, name->>'es' as es, name->>'en' as en from categories where id <> $1 order by sort`, [id]),
    // CA-4 · Las familias de la categoría (catalog_families, 0519) con cuántos perfiles las usan (apagar una en uso lo rechaza la base).
    db().query<FamiliaAdmin>(
      `select f.key, f.name, f.sort, f.status = 'on' as on,
              (select count(*)::int from subcategory_profiles p join subcategories s on s.id = p.subcategory_id where s.category_id = f.category_id and p.family = f.key) as perfiles
         from catalog_families f where f.category_id = $1 order by f.sort, f.key`, [id]),
    // CA-4 · Los tipos de negocio (catalog_business_types, 0520) con cuántas subcategorías los tienen y cuántos negocios los tienen forzados.
    db().query<TipoAdmin>(
      `select t.key, t.name, t.sort, t.status = 'on' as on, t.is_default as defecto,
              (select count(*)::int from subcategories s where s.category_id = t.category_id and s.business_type = t.key) as subs,
              (select count(*)::int from (${FORZADOS}) f join businesses b on b.id = f.business_id where b.category_id = t.category_id and f.kind_override = t.key) as forzados
         from catalog_business_types t where t.category_id = $1 order by t.sort, t.key`, [id]),
    // CA-7a, porción H · Lo que la lista trae apagado porque pide permiso o lo revisa un abogado (service_templates.control, 0528), con su motivo.
    db().query<ApagadoAdmin>(
      `select t.id::text, s.id as sub, s.name->>'es' as "subEs", coalesce(s.name->>'en', s.name->>'es') as "subEn", t.name, t.control, t.control_reason as motivo, t.license_need as permiso
         from service_templates t join subcategories s on s.id = t.subcategory_id where s.category_id = $1 and t.control <> 'normal' order by s.sort, s.id, t.sort, t.id limit 200`, [id]),
    // CA-7a (P3) · Las subcategorías enteras con control (piden permiso o las revisa un abogado), encendida o no la categoría, y en cuántos estados hay con qué comprobar el permiso (license_rules).
    db().query<SubPide>(PIDEN, [id]),
    db().query<ClaseSinRegla>(SIN_REGLA, [id]),
  ]);
  // CA-4 · Lo que pide encender la experiencia: al menos una familia encendida y un perfil que la use (la acción lo vuelve a comprobar con la categoría bloqueada).
  const perfiles = familias.rows.filter((f) => f.on).reduce((n, f) => n + f.perfiles, 0);
  return { ...c, slug: slugCat(c.corto), subs: subs.rows, negocios: negocios.rows, rapidos: rapidos.rows.map((x) => x.label), historial: hist,
    ciudades: ciudades.rows.map((x) => ({ ...x, on: !c.off.includes(x.id) })), otras: otras.rows,
    familias: familias.rows.map((f) => ({ ...f, name: { es: f.name.es, en: f.name.en || f.name.es } })), tipos: tipos.rows, perfiles, apagados: apagados.rows, piden: piden.rows, sinRegla: sinRegla.rows };
}

/* Historial de lo que el equipo cambió en el catálogo (auditoría, solo inserción). `clave` acota a una categoría. */
export async function historial(kinds: string[], clave: string | null) {
  return (await db().query<{ action: string; target_id: string; before: unknown; after: unknown; reason: string | null; at: string; quien: string | null }>(
    `select e.action, e.target_id, e.before, e.after, e.reason, e.at, ${NOMBRE("a")} as quien
       from audit_entries e left join users a on a.id = uuid_o_nulo(e.actor_id)
      where e.target_kind = any($1::text[]) and ($2::text is null or e.target_id = $2 or e.target_id like $2 || '-%' or e.meta->>'categoria' = $2
             or (e.target_kind = 'subcategory' and e.target_id in (select id from subcategories where category_id = $2)))
      order by e.at desc limit 20`, [kinds, clave])).rows;
}

/* Sinónimos de Buscar, agrupados por lo que el vecino escribe: «pelado → corte, barberia». */
export const SIN_POR_PAGINA = 30;
export async function sinonimos(q: string, pag: number) {
  const t = q.trim().toLowerCase().slice(0, 60);
  const p = [t, SIN_POR_PAGINA, (Math.min(100, Math.max(1, pag)) - 1) * SIN_POR_PAGINA];
  const base = `select lower(s.term) as term, s.lang,
                       array_agg(case when s.target_kind = 'filter' then 'filtro: ' || s.target else s.target end order by s.target) as destinos,
                       bool_or(s.active) as on, bool_and(s.active) as todo_on, bool_or(s.created_by is not null and s.created_by <> 'semilla') as equipo
                  from synonyms s where s.target_kind in ('query', 'filter')
                 group by lower(s.term), s.lang
                having $1 = '' or lower(s.term) like '%' || $1 || '%' or bool_or(lower(s.target) like '%' || $1 || '%')`;
  const [filas, total] = await Promise.all([
    db().query<{ term: string; lang: string; destinos: string[]; on: boolean; todo_on: boolean; equipo: boolean }>(`${base} order by 1 limit $2 offset $3`, p),
    db().query<{ n: number }>(`select count(*)::int as n from (${base}) x`, [t]),
  ]);
  return { filas: filas.rows, total: total.rows[0]?.n ?? 0 };
}

/* Lo que los vecinos buscan y no existe (pidieron «Avísame cuando haya»), 30 días, en las ciudades de quien mira. */
export async function sinOferta(s: Staff) {
  return (await db().query<{ q: string; cat: string | null; n: number }>(
    `select min(a.query) as q, (array_agg(c.name->>'es') filter (where c.id is not null))[1] as cat, count(distinct a.user_id)::int as n
       from search_alerts a left join categories c on c.id = a.filters->>'cat'
         or trim(both '-' from regexp_replace(lower(unaccent(c.short->>'es')), '[^a-z0-9]+', '-', 'g')) = a.filters->>'cat'
      where a.removed_at is null and a.created_at > now() - interval '30 days' and (cardinality($1::text[]) = 0 or a.city_id = any($1::text[]))
      group by lower(a.query) order by n desc, 1 limit 50`, [s.cities])).rows;
}

/* Filtros de una categoría, por grupo, con su interruptor. */
export async function filtrosAdmin(id: string) {
  if (!/^NEG-[A-Z]+$/.test(id)) return null;
  const c = (await db().query<{ es: string; short: string }>(`select name->>'es' as es, short->>'es' as short from categories where id = $1`, [id])).rows[0];
  if (!c) return null;
  const [r, hist] = await Promise.all([
    db().query<{ id: string; group_key: string; grupo: string; key: string; es: string; quick: boolean; active: boolean; negocios: number }>(
      `select f.id::text, f.group_key, f.group_label->>'es' as grupo, f.key, f.label->>'es' as es, f.quick, f.active,
              (select count(*)::int from businesses b where b.category_id = f.category_id and b.status = 'active' and b.filter_values @> array[f.key]) as negocios
         from filter_options f where f.category_id = $1 order by f.sort, f.id`, [id]),
    historial(["filter"], id),
  ]);
  return { id, es: c.es, slug: slugCat(c.short), opciones: r.rows, historial: hist };
}

/* 9n · Los módulos que se apagan por ciudad: los que la página pública y el servidor ya pausan con businesses.modules_off (la misma pausa que el equipo pone
   a un negocio en Negocios 360°). Son los 12 módulos del catálogo: Cotizaciones (cot) y Staff (staff) se sumaron el 18 nov (lib/modulo-pausa.ts dice qué apaga
   cada uno). El guardián moduloPorCiudad exige que cada clave de esta lista tenga su lector en la página y que no entre una que no lo tenga. */
export const MODULOS_POR_CIUDAD = ["menu", "pedidos", "rsv", "svc", "citas", "cot", "shop", "renta", "staff", "eventos", "nov", "jobs"] as const;

export async function modulosAdmin() {
  const [m, c, ci] = await Promise.all([
    db().query<{ key: string; es: string; en: string; off: string[] }>(`select key, name->>'es' as es, coalesce(name->>'en', name->>'es') as en, off_cities as off from module_types order by key`),
    db().query<{ id: string; short: string; mods: string[] }>(`select id, short->>'es' as short, array(select jsonb_array_elements_text(allowed_modules)) as mods from categories where status = 'on' order by sort`),
    db().query<{ id: string; name: string }>(`select id, name from cities order by sort, id`),
  ]);
  return m.rows.map((x) => ({ ...x, cats: c.rows.filter((k) => k.mods.includes(x.key)).map((k) => k.short), apagado: ci.rows.filter((k) => x.off.includes(k.id)).map((k) => k.name) }));
}

/* 9n · Un módulo: en qué ciudades está encendido (con cuántos negocios lo tienen encendido en cada una) y su historial. Cotizaciones y Staff no se
   «encienden» negocio por negocio (ningún negocio los trae en modules_on): cuentan los negocios activos de las categorías que los permiten. */
export async function moduloAdmin(key: string) {
  if (!/^[a-z]{2,12}$/.test(key)) return null;
  const m = (await db().query<{ key: string; es: string; en: string; off: string[] }>(`select key, name->>'es' as es, name->>'en' as en, off_cities as off from module_types where key = $1`, [key])).rows[0];
  if (!m) return null;
  const [ciudades, cats, hist] = await Promise.all([
    db().query<{ id: string; name: string; status: string; negocios: number }>(
      `select ci.id, ci.name, ci.status, (select count(*)::int from businesses b where b.city_id = ci.id and b.status = 'active'
                   and ($1 = any(b.modules_on) or ($1 in ('cot', 'staff') and exists (select 1 from categories k where k.id = b.category_id and k.allowed_modules ? $1)))) as negocios
         from cities ci order by ci.sort, ci.id`, [key]),
    db().query<{ short: string }>(`select short->>'es' as short from categories where status = 'on' and allowed_modules ? $1 order by sort`, [key]),
    historial(["module_type"], key),
  ]);
  return { ...m, cats: cats.rows.map((x) => x.short), ciudades: ciudades.rows.map((x) => ({ ...x, on: !m.off.includes(x.id) })), porCiudad: (MODULOS_POR_CIUDAD as readonly string[]).includes(key), historial: hist };
}

/* 9n · Límites del plan (config_keys de la sección «negocios» y el techo de Free): se leen con lib/config.ts; un Admin los cambia aquí o en
   Configuración (cambiarConfig: límites, auditoría antes → después). `mods` dice a qué módulos toca cada uno. */
export const LIMITES_PLAN = [
  { key: "free_items", mods: ["menu", "svc", "shop"] }, { key: "free_ops_cap", mods: ["pedidos", "citas"] },
  { key: "free_fotos", mods: [] }, { key: "pro_fotos", mods: [] }, { key: "free_equipo", mods: ["staff"] },
] as const;
/* Lo que el equipo cambió en los módulos (por ciudad) y en los límites del plan. */
export async function historialModulos() {
  return (await db().query<{ action: string; target_id: string; before: unknown; after: unknown; reason: string | null; at: string; quien: string | null }>(
    `select e.action, e.target_id, e.before, e.after, e.reason, e.at, ${NOMBRE("a")} as quien
       from audit_entries e left join users a on a.id = uuid_o_nulo(e.actor_id)
      where e.target_kind = 'module_type' or (e.target_kind = 'platform_config' and e.target_id = any($1::text[]))
      order by e.at desc limit 20`, [LIMITES_PLAN.map((l) => l.key)])).rows;
}
export async function limitesPlan() {
  const todas = await catalogoConfig();
  return LIMITES_PLAN.map((l) => {
    const f = todas.find((x) => x.key === l.key)!;
    return { key: l.key, mods: [...l.mods] as string[], label: f.label, help: f.help, unidad: f.unidad, min: f.min, max: f.max, def: f.def, v: f.v, at: f.at, quien: f.quien };
  });
}

/* Catálogo › Seguros (4h-3; por estado, DO-2): el catálogo de cada estado con cuántos consultorios de ahí lo aceptan y cuántas personas lo guardaron en Mis seguros.
   Ocultar uno lo saca de Tu herramienta, de la ficha y de «Tu seguro» (nada se borra). */
export type SeguroAdmin = { st: string; key: string; kind: "pub" | "priv"; es: string; en: string; hidden: boolean; plans: { key: string; name: Bi; hidden?: boolean }[]; consultorios: number; personas: number };
export async function segurosAdmin(staff: string): Promise<{ filas: SeguroAdmin[]; estados: { st: string; ciudades: number }[] }> {
  // Seguridad · S-02 · user_insurances tiene RLS: el Super Admin (Catálogo, ya pasó puede()) declara al equipo; solo cuenta personas por seguro.
  const [filas, estados] = await Promise.all([
    qAcceso<SeguroAdmin>({ equipo: staff },
      `with h as (select ci.state as st, k as key, count(*)::int as n from health_settings hs join businesses b on b.id = hs.business_id join cities ci on ci.id = b.city_id, unnest(hs.insurers) k group by 1, 2),
            u as (select coalesce(state, 'PA') as st, insurer as key, count(*)::int as n from user_insurances where removed_at is null and insurer is not null group by 1, 2)
       select i.state as st, i.key, i.kind, i.name->>'es' as es, i.name->>'en' as en, i.hidden, i.plans, coalesce(h.n, 0) as consultorios, coalesce(u.n, 0) as personas
         from insurers i left join h on h.st = i.state and h.key = i.key left join u on u.st = i.state and u.key = i.key order by i.state, i.kind desc, i.sort, i.key`, []),
    db().query<{ st: string; ciudades: number }>(`select st, max(n)::int as ciudades from (select state as st, count(*) as n from cities group by state union all select distinct state, 0 from insurers) x group by st order by 2 desc, 1`),
  ]);
  return { filas: filas.rows, estados: estados.rows };
}


/* Catálogo › Vivienda justa (4ib · §3): las frases que no pueden ir en un anuncio de Bienes Raíces. Las de fábrica (lib/vivienda-justa.ts)
   no se apagan; las demás las agrega o apaga un Admin con auditoría. Nada se borra. */
export async function frasesViviendaJusta() {
  const { esBase } = await import("./vivienda-justa");
  const L = (await db().query<{ id: string; phrase: string; lang: "es" | "en"; active: boolean; quien: string | null }>(
    `select f.id::text, f.phrase, f.lang, f.active, ${NOMBRE("u")} as quien from fair_housing_phrases f left join users u on u.id = f.created_by order by f.lang desc, f.phrase`)).rows;
  const frenadas = (await db().query<{ n: number }>(`select count(*)::int as n from audit_entries where action = 'inm.vivienda_justa.frenada' and at > now() - interval '30 days'`)).rows[0]?.n ?? 0;
  return { filas: L.map((x) => ({ ...x, base: esBase(x.phrase) })), frenadas, historial: await historial(["fair_housing"], null) };
}

/* Catálogo › Cargo del dealer (4ic · §3): el tope de PA del cargo del dealer (platform_config, A VERIFICAR cada año), cuántos dealers lo
   usan y quién está en el tope. Solo un Admin lo cambia; el cambio recalcula los totales en la puerta por lotes. Es un valor de
   Configuración (5i, lib/config.ts): se cambia aquí porque baja a los dealers que lo pasan. */
export async function cargoDealer() {
  const x = (await db().query<{ tope: number; nota: string | null; dealers: number; enTope: number; carros: number }>(
    `select ${cfgSql("dealer_doc_fee_cap_cents")} as tope,
            (select help->>'es' from config_keys where key = 'dealer_doc_fee_cap_cents') as nota,
            (select count(*)::int from dealer_settings) as dealers,
            (select count(*)::int from dealer_settings where doc_fee_cents >= ${cfgSql("dealer_doc_fee_cap_cents")}) as "enTope",
            (select count(*)::int from vehicle_listings where status in ('lot', 'pending')) as carros`)).rows[0]!;
  return { ...x, estados: await (await import("./admin-dealer-estado")).reglasDealerAdmin(), historialReglas: await historial(["dealer_rule"], null), historial: await historial(["platform_config"], "dealer_doc_fee_cap_cents") };
}


/* A2 · Catálogo › una subcategoría › «Experiencia y servicios»: su perfil (cómo se comporta) y sus plantillas de servicios, encendidas y apagadas, cada una con
   cuántos servicios de negocios la usan (una sola consulta agregada). `kinds` = las formas de cobrar que acepta su categoría (lib/catalogo-kinds.ts, la única
   lista); CA-2b · `catalogOn` (categories.catalog_on), sus familias (catalog_families, en orden) y lo que la categoría acepta en ask y biz_fields. */
/* CA-7a, porción H (0528) · Lo demás que trae la lista, solo para el equipo: el control con su motivo y la clase de permiso, la sección, las opciones (se guardan; el
   negocio todavía no las recibe), los alias de Buscar, las marcas y el aviso. No va en plantillasDe: esa la lee también el panel del negocio. */
export type DetallePlantilla = { control: Control; motivo: Bi | null; permiso: string | null; seccion: Bi | null; opts: { t: Bi; o: { n: Bi }[] }[]; alias: string[]; marcas: string[]; edad: number; aviso: Bi | null; cada: string | null /* H-1b (P3) · cada cuánto va el plan (service_templates.plan_cada); null = no lo dice: cada mes */ };
export type PlantillaAdmin = Plantilla & DetallePlantilla & { usos: number };
const SIN_DETALLE: DetallePlantilla = { control: "normal", motivo: null, permiso: null, seccion: null, opts: [], alias: [], marcas: [], edad: 0, aviso: null, cada: null };
export async function subExperiencia(id: string) {
  if (!/^NEG-[A-Z]+-\d{2,3}$/.test(id)) return null;
  const s = (await db().query<{ id: string; cat: string; catEs: string; catEn: string; es: string; en: string; status: string; catalogOn: boolean; main: string; mods: unknown }>(
    `select s.id, s.category_id as cat, k.name->>'es' as "catEs", k.name->>'en' as "catEn", s.name->>'es' as es, coalesce(s.name->>'en', s.name->>'es') as en, s.status, k.catalog_on as "catalogOn",
            k.main_module as main, k.allowed_modules as mods
       from subcategories s join categories k on k.id = s.category_id where s.id = $1`, [id])).rows[0];
  if (!s) return null;
  const rubro = rubroDe(s.cat), [perfiles, plantillas, hist, familias, det] = await Promise.all([perfilesDe([id]), plantillasDe([id], false), historial(["subcategory"], id), familiasDe(s.cat, false),
    db().query<DetallePlantilla & { id: string }>(`select id::text, control, control_reason as motivo, license_need as permiso, section as seccion, opts, alias, marks as marcas, age_min as edad, notice as aviso, plan_cada as cada from service_templates where subcategory_id = $1`, [id])]);
  // CA-7a (P3) · El control de la subcategoría entera, con su plazo para lo ya publicado; y las clases que hoy se pueden comprobar (con alguna regla encendida).
  const [ctl, cla, est] = await Promise.all([
    db().query<{ control: Exclude<Control, "normal">; permiso: string | null; motivo: Bi | null; desde: string | null; gracia: string | null }>(`select control, license_need as permiso, reason as motivo, control_at as desde, to_char(control_grace_until at time zone 'America/New_York', 'YYYY-MM-DD') as gracia from subcategory_controls where subcategory_id = $1`, [id]),
    db().query<{ k: string }>(`select distinct license_class as k from license_rules where status = 'on'`),
    db().query<{ st: string }>(`select distinct r.scope as st from license_rules r join subcategory_controls p on p.license_need = r.license_class where p.subcategory_id = $1 and r.status = 'on' order by 1`, [id])]);
  const detalle = new Map(det.rows.map(({ id: t, ...x }) => [t, x]));
  const ids = plantillas.map((t) => t.id);
  const usos = new Map((ids.length ? (await db().query<{ id: string; n: number }>(
    `select template_id::text as id, count(distinct business_id)::int as n from items where template_id = any($1::bigint[]) and removed_at is null group by template_id`, [ids])).rows : []).map((x) => [x.id, x.n]));
  const perfil: Perfil | null = perfiles.get(id) ?? null;
  const etq = s.cat === "NEG-AUTO" ? await rotulosEsp() : undefined; // Revisión E · el rótulo vigente de las etiquetas de Auto, una lectura
  // CA-4 · Qué clase de sugerido acepta la categoría (servicio, plato, producto; lib/catalogo-kinds.ts) y si su perfil cobra al menos de una forma.
  const { main, mods, ...sub } = s, modulos = modulosDe(s.cat, main, Array.isArray(mods) ? mods.map(String) : []);
  return { ...sub, control: ctl.rows[0] ?? null, clasesConRegla: cla.rows.map((x) => x.k), estadosControl: est.rows.map((x) => x.st), modulos, urg: s.cat === "NEG-AUTO" ? Object.entries(EMER_AUTO).map(([k, t]) => ({ k, es: t[0], en: t[1] })) : [], kindsMin: kindsMinDe(s.cat), rubro, kinds: [...kindsDe(s.cat)], askOk: [...askDe(s.cat)], bizOk: [...bizDe(s.cat)], familias, perfil, plantillas: plantillas.map((t) => ({ ...t, ...(detalle.get(t.id) ?? SIN_DETALLE), usos: usos.get(t.id) ?? 0 })) as PlantillaAdmin[], historial: hist, etq };
}
