import "server-only";
import { CON_ENVIO, CON_PLATO_DECLARADO, ENVIO, claveDieta, declarado } from "./dieta-sql";
import { hoyEn } from "./fecha-local";
import { centroSQL, DENTRO, PUNTO_PUBLICO, radioSQL, type Punto } from "./punto";
import { db } from "./db";
import { foto, slugCat } from "./directorio";
import type { Lang } from "./idioma";
import { ALGUIEN_LO_HACE, NOVEDAD_CONTROL_OK, SERVICIO_BELLEZA, SERVICIO_VIVO, SUBS_A_LA_VISTA, TIENE_SUB_A_LA_VISTA, CON_FILTRO, FILTROS_A_LA_VISTA } from "./visible-publico";
import type { Cta, Familia } from "./catalogo-sub";
import { MAS_BARATA_SQL, SIN_DESDE } from "./oficios-texto";
import { zonaDeCiudad } from "./zona-servidor";

/* Página de categoría (APP-NEG-CAT). El servidor decide: qué mosaico está elegido, qué filtros existen (solo los
   activos en filter_options), el orden y la página. La configuración sale de categories.page (+ page_admin). */

type Bi = { es: string; en: string };
export type Regla = { subs?: string[]; tag?: string; attr?: string; value?: string; cap_gte?: number;
  // 4u · «Tu fecha» de Fiestas: solo negocios con ese día libre (no marcado y sin llenar sus eventos del día con reservas).
  dia?: string };
export type Mosaico = { key: string; label: Bi; match: Regla | null; photo: string | null; flag: string | null };
export type Pagina = {
  title: Bi; hero: string | null; search_ph: Bi; craving: Bi; stats_tag: string; stats_label: Bi; map_label: Bi;
  band: { title: Bi; sub: Bi; cta: Bi; sub_key: string | null; match: Regla | null; code: string | null } | null;
  rows: { key: string; title: Bi; kind: "photo" | "chip"; all_first: boolean; all_photo: string | null; items: Mosaico[]; more: Mosaico[]; more_label: Bi | null }[];
  chapters: { key: string; title: Bi; items: Mosaico[] }[];
  quick5: { key: string; icon: string }[];
};
export type Filtro = { key: string; group: string; groupLabel: string; label: string; quick: boolean; icon: string | null };
export const ORDENES = ["rel", "near", "top", "rev"] as const;
export type Orden = (typeof ORDENES)[number];
export const POR_PAGINA = 10;
/* C-018 · La lista de una categoría: 12 tarjetas por página en escritorio y 8 en el teléfono. El tamaño llega como parámetro y el servidor solo acepta
   estos dos (cualquier otro valor = el de escritorio): nadie pide 500 por la URL. */
export const POR_PAGINA_CAT = { escritorio: 12, movil: 8 } as const;
export const porPaginaCat = (x: unknown): number => (Number(x) === POR_PAGINA_CAT.movil ? POR_PAGINA_CAT.movil : POR_PAGINA_CAT.escritorio);
const PAGINA_MAX = 100; // tope de páginas: nadie navega más allá; protege la base de offsets enormes.

/* 9n · Categoría activa por ciudad (categories.off_cities, Super Admin › Catálogo): una categoría apagada en una ciudad no se ofrece ahí. Toda
   lista pública de negocios lleva esta condición (DESDE la trae; guardián categoriaPorCiudad). */
export const CAT_EN_CIUDAD = (b: string) => `not exists (select 1 from categories k where k.id = ${b}.category_id and ${b}.city_id = any(k.off_cities))`;
export async function categoriaActivaEn(cat: string, ciudad: string) {
  return (await db().query<{ ok: boolean }>(`select status = 'on' and not ($2 = any(off_cities)) as ok from categories where id = $1`, [cat, ciudad])).rows[0]?.ok === true;
}

export async function categoriaPorSlug(slug: string) {
  const r = await db().query<{ id: string; es: string; short: { es: string; en: string }; page: Pagina; page_admin: Partial<Pagina> }>(
    `select k.id, k.short->>'es' as es, k.short, k.page, k.page_admin - 'tiles' as page_admin from categories k where k.status = 'on' order by k.sort`);
  const c = r.rows.find((x) => slugCat(x.es) === slug);
  if (!c || !c.page || !("title" in c.page)) return null;
  // 17 dic · Las fotos de los mosaicos que ponía el equipo (page_admin.tiles, 0217) ya no salen: la página nueva (C-018 → C-021) pinta iconos y banderas.
  // Lo subido sigue guardado (nada se borra); aquí solo no se lee.
  const sv = await db().query<{ id: string }>(`select id from subcategorias_vivas where category_id = $1`, [c.id]);
  const vivas = new Set(sv.rows.map((x) => x.id));
  return { id: c.id, corto: c.page_admin?.title ? null : c.short, page: sinApagadas({ ...c.page, ...c.page_admin } as Pagina, vivas) };
}

/* Una subcategoría que el equipo quitó (Super Admin › Catálogo) no sale como mosaico ni como capítulo: la regla de
   cada mosaico pierde esa subcategoría y, si no le queda ninguna, el mosaico sale de la página. */
function sinApagadas(p: Pagina, vivas: Set<string>): Pagina {
  const ok = (t: Mosaico) => !t.match?.subs || t.match.subs.some((x) => vivas.has(x));
  const limpio = (t: Mosaico): Mosaico => (t.match?.subs ? { ...t, match: { ...t.match, subs: t.match.subs.filter((x) => vivas.has(x)) } } : t);
  return {
    ...p,
    rows: p.rows.map((r) => ({ ...r, items: r.items.filter(ok).map(limpio), more: r.more.filter(ok).map(limpio) })),
    chapters: p.chapters.map((g) => ({ ...g, items: g.items.filter(ok).map(limpio) })),
    band: p.band && p.band.match?.subs && !p.band.match.subs.some((x) => vivas.has(x)) ? null : p.band,
  };
}

export async function filtros(cat: string, lang: Lang): Promise<Filtro[]> {
  const r = await db().query<Filtro>(
    // Revisión E · En Auto, ASE, inspector de PA y seguros llevan el rótulo vigente de Catálogo › Etiquetas de Auto (esp_etiquetas), en esta misma lectura.
    `select f.key, f.group_key as "group", f.group_label->>$2 as "groupLabel", coalesce(case when $2 = 'en' then e.en else e.es end, f.label->>$2) as label, f.quick, f.icon
       from filter_options f
       left join esp_etiquetas e on f.category_id = 'NEG-AUTO' and e.clave = case f.key when 'ase' then 'ase' when 'inspector' then 'inspector_pa' when 'seguro' then 'seguro_choques' end
      where f.category_id = $1 and f.active order by f.sort`, [cat, lang]);
  return r.rows;
}

/* Todos los mosaicos que la página ofrece (filas, «ver todas», capítulos y la banda), por clave. */
export function mosaicos(p: Pagina): Map<string, Regla> {
  const m = new Map<string, Regla>();
  for (const r of p.rows) for (const t of [...r.items, ...r.more]) if (t.match) m.set(t.key, t.match);
  for (const g of p.chapters) for (const t of g.items) if (t.match) m.set(t.key, t.match);
  if (p.band?.sub_key && p.band.match) m.set(p.band.sub_key, p.band.match);
  return m;
}

/* C-018 · Lo que la página de Comida suma a un pedido: `subGrupos` = grupos de subcategorías (País, Tipo de comida): dentro de un grupo, cualquiera; entre
   grupos, todos. `tagsOr` = las etiquetas de `filtros` que se suman entre sí (Delivery, Pickup, Comer allí, Catering: «lo que ofrece cualquiera de ellas»). */
export type PedidoGrupos = { subGrupos?: string[][]; tagsOr?: string[]; sqls?: Cond[] };
/* C-019 → C-021 · Una condición ya armada por la vista de la categoría (grupo con «o» dentro, entre grupos «y»): recibe `add` para meter sus valores como parámetros
   ($n) y devuelve el texto SQL. La vista nunca arma SQL con texto de la URL: solo valores validados contra lo que la categoría ofrece. */
export type Cond = (add: (v: unknown) => string) => string;
export type Pedido = { punto: Punto; cat: string; sub: Regla | null; filtros: string[]; orden: Orden; pagina: number; porPagina?: number;
  /* 30 dic (MF) · Solo la app nueva: en «Relevancia», los abiertos van antes que los cerrados. Pro sigue primero. */ abiertosPrimero?: boolean } & PedidoGrupos;
/* C-018 · Tipo de lugar de Comida, derivado (sin columna): camión de comida (NEG-FOOD-06/07), hecho en casa (opera desde casa o «Comida casera»),
   cafetería (49), panadería (42) y restaurante (el resto). S-106 · Sale de sus especialidades a la vista; si la que lo decide no está a la vista, no se dice ninguno. La tarjeta lo muestra y el filtro «Tipo de lugar» lo usa: la MISMA expresión. */
export const LUGARES = ["truck", "casa", "cafe", "panaderia", "restaurante"] as const;
export type Lugar = (typeof LUGARES)[number];
export const LUGAR_SQL = (b: string) => `case when ${b}.category_id <> 'NEG-FOOD' then null
    when ${TIENE_SUB_A_LA_VISTA(b, "array['NEG-FOOD-06', 'NEG-FOOD-07']")} then 'truck'
    when ${b}.operation = 'casa' or ${TIENE_SUB_A_LA_VISTA(b, "array['NEG-FOOD-01']")} then 'casa'
    when ${TIENE_SUB_A_LA_VISTA(b, "array['NEG-FOOD-49']")} then 'cafe'
    when ${TIENE_SUB_A_LA_VISTA(b, "array['NEG-FOOD-42']")} then 'panaderia'
    when ${b}.subcategory_ids && array['NEG-FOOD-01', 'NEG-FOOD-06', 'NEG-FOOD-07', 'NEG-FOOD-42', 'NEG-FOOD-49'] then null else 'restaurante' end`;
/* La oferta viva de un negocio Pro: su Novedad «oferta» publicada, visible y de las últimas 24 horas (la misma regla que «Hoy en el barrio», lib/hoy.ts,
   que es la que la tarjeta ya mostraba). Usa business_posts_negocio_idx (business_id, status, publish_at). */
export const OFERTA_VIVA = (p: string, id: string) => `${p}.business_id = ${id} and ${p}.kind = 'oferta' and ${p}.status = 'live' and ${p}.hidden_at is null
    and ${p}.hoy_off_at is null and ${p}.publish_at > now() - interval '24 hours' and post_en_hoy(${p}) and ${NOVEDAD_CONTROL_OK(p)}`;
/* Los filtros de la página que no son etiquetas (filter_values): precio (precio1–3), tipo de lugar (lugar-…), distancia (mi1, mi3, mi5) y «con oferta».
   Los de un mismo grupo se suman (precio1 + precio2 = $ o $$); entre grupos, todos. La página los acepta con filtroExtra(). */
export const DISTANCIAS = [1, 3, 5] as const;
export const filtroExtra = (k: string) => k === "r40" || /^precio[123]$/.test(k) || /^mi[135]$/.test(k) || k === "oferta" || claveDieta(k) !== null || (ENVIO as readonly string[]).includes(k) || (k.startsWith("lugar-") && (LUGARES as readonly string[]).includes(k.slice(6)));
export type Resultado = {
  id: string; cat: string; name: string; pro: boolean; verified: boolean; rating: number | null; reviews: number; mi: number | null;
  radius: number | null; fromHome: boolean; phone: string | null; lat: number | null; lng: number | null;
  subs: string[]; tags: string[]; attrs: Record<string, unknown>; open: boolean; photo: string | null;
  // Vitrina (AK) · hasta 3 fotos de la galería (la portada primero) y cuántas fotos públicas tiene en total; salen de FOTOS(), en la misma consulta.
  fotos?: string[]; nfotos?: number;
  // C-018 · Lo que el negocio configura, para la tarjeta: nivel de precio (1–3, lo elige en su panel), años abierto (founded_year), tipo de lugar
  // (Comida); y, de EXTRAS() en la misma consulta, «desde $N» (Belleza: su servicio visible más barato), «llega hoy» (Auto/Hogar: antes de qué hora
  // y si atiende 24/7) y la oferta viva (Pro).
  precio?: 1 | 2 | 3 | null; anos?: number | null; lugar?: Lugar | null;
  desdeCents?: number | null; llegaHoy?: { antesDe: number | null; h24: boolean; tarifaCents?: number | null } | null; oferta?: string | null;
  // Auto (mandato B): el botón y la familia del perfil de su subcategoría PRINCIPAL (la primera de subcategory_ids); null sin perfil. «desdeCents» en Auto
  // = su servicio visible (SERVICIO_VIVO) más barato con precio.
  perfilSub?: { cta: Cta; familia: Familia; cita: boolean } | null;
};

/* El SQL de UNA clave de filtro simple (no precio, lugar ni distancia): las que no son etiquetas de filter_values y, si no, la etiqueta. */
export function condicionClave(f: string, add: (v: unknown) => string): string {
  if (f === "oferta") return `s.plan = 'pro' and exists (select 1 from business_posts p where ${OFERTA_VIVA("p", "b.id")})`;
  if (f === "y10") return `b.founded_year <= extract(year from t.t)::int - 10`;
  if (f === "open") return `negocio_abierto(b.id, t.t)`;
  if (f === "verified") return `s.verified`;
  if (f === "r45") return `s.rating_avg >= 4.5`;
  if (f === "r40") return `s.rating_avg >= 4`;
  const envio = ENVIO.find((k) => k === f), dieta = claveDieta(f); // C-6, pieza 2
  if (envio) return CON_ENVIO(envio);
  if (dieta) return CON_PLATO_DECLARADO(add(JSON.stringify(declarado([dieta]))));
  return CON_FILTRO("b", "@>", `array[${add(f)}]`);
}

/* Condiciones SQL de un mosaico y de los filtros. Los valores siempre van como parámetros. */
export function condiciones(p: Pick<Pedido, "sub" | "filtros"> & PedidoGrupos, params: unknown[]) {
  const w: string[] = [];
  const add = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const s = p.sub;
  if (s) {
    if (s.subs?.length) w.push(TIENE_SUB_A_LA_VISTA("b", add(s.subs)));
    if (s.tag) w.push(CON_FILTRO("b", "@>", `array[${add(s.tag)}]`));
    if (s.attr && s.value != null) w.push(`(jsonb_typeof(b.category_attrs->${add(s.attr)}) = 'array' and b.category_attrs->$${params.length} ? ${add(String(s.value))})`);
    if (s.cap_gte != null) w.push(`(b.category_attrs->>'cap' is null or (b.category_attrs->>'cap')::numeric >= ${add(s.cap_gte)})`);
    if (s.dia && /^\d{4}-\d{2}-\d{2}$/.test(s.dia)) {
      const d = add(s.dia);
      w.push(`not exists (select 1 from party_days pd where pd.business_id = b.id and pd.day = ${d}::date and pd.removed_at is null
                and (pd.source = 'manual' or (select count(*) from party_days q where q.business_id = b.id and q.day = ${d}::date and q.source = 'booking' and q.removed_at is null)
                     >= coalesce((select events_per_day from fiesta_settings fs where fs.business_id = b.id), 1)))`);
    }
  }
  const precios: number[] = [], lugares: string[] = [], dietas: string[] = [];
  let mi: number | null = null;
  const orTags: string[] = [];
  for (const f of p.filtros) {
    if (/^precio[123]$/.test(f)) precios.push(Number(f.slice(6)));
    else if (f.startsWith("lugar-") && (LUGARES as readonly string[]).includes(f.slice(6))) lugares.push(f.slice(6));
    else if (claveDieta(f)) dietas.push(claveDieta(f)!);
    else if (/^mi[135]$/.test(f)) mi = Math.min(mi ?? 99, Number(f.slice(2)));
    else if (p.tagsOr?.includes(f) && !["oferta", "y10", "open", "verified", "r45", "r40"].includes(f)) orTags.push(f);
    else w.push(condicionClave(f, add));
  }
  for (const c of p.sqls ?? []) w.push(c(add));
  if (orTags.length) w.push(CON_FILTRO("b", "&&", add(orTags)));
  for (const g of p.subGrupos ?? []) if (g.length) w.push(TIENE_SUB_A_LA_VISTA("b", add(g)));
  if (dietas.length) { const d = declarado(dietas); w.push(d ? CON_PLATO_DECLARADO(add(JSON.stringify(d))) : "false"); } // todas en el mismo plato
  if (precios.length) w.push(`b.price_level = any(${add([...new Set(precios)])}::smallint[])`);
  if (lugares.length) w.push(`(${LUGAR_SQL("b")}) = any(${add([...new Set(lugares)])}::text[])`);
  if (mi != null) w.push(`b.geo_publico is not null and st_dwithin(b.geo_publico, c.center, ${add(mi * 1609.34)}::float8)`);
  return w.length ? " and " + w.join(" and ") : "";
}

/* Columnas de un negocio en una lista (todas derivadas del servidor; la tarjeta no calcula nada). */
/* c = el punto desde donde se mide y el radio que eligió la persona (APP-CIUDAD); t = la hora local de la ciudad. */
export const CTE = (p: Punto) => `with c as (select ${centroSQL(p)} as center, timezone, ${radioSQL(p)} as default_radius from cities where id = $1),
          t as (select (now() at time zone c.timezone) as t from c)`;
export const COLUMNAS = `b.id, b.category_id as cat, b.name, s.plan = 'pro' as pro, s.verified, s.rating_avg::float as rating,
                   s.review_count as reviews,
                   case when b.geo_publico is null then null else round((st_distance(b.geo_publico, c.center) / 1609.34)::numeric, 1)::float end as mi,
                   b.service_radius_mi as radius, b.works_from_home as "fromHome", b.phone,
                   ${PUNTO_PUBLICO("b")},
                   ${SUBS_A_LA_VISTA("b")} as subs, ${FILTROS_A_LA_VISTA("b")} as tags, 
                   case when b.category_id = 'NEG-DEALER' and not forma_abierta('auto_financiamiento', b.id) then b.category_attrs #- '{tarjeta,fee}' else b.category_attrs end as attrs,
                   negocio_abierto(b.id, t.t) as open,
                   coalesce(s.rating_avg, 0) * ln(s.review_count + 2) as score,
                   b.price_level as precio, (extract(year from t.t)::int - b.founded_year) as anos, ${LUGAR_SQL("b")} as lugar,
                   extract(day from t.t)::int as dia`;
export const DESDE = `from businesses b join business_stats_cache s on s.business_id = b.id, c, t
             where b.city_id = $1 and b.status = 'active' and ${CAT_EN_CIUDAD("b")}
               and ${DENTRO("c.default_radius")}`;
/* 31 dic (paquete 23) · Los contadores de una categoría preguntan por decenas de filtros en una sola consulta, y cada CON_FILTRO volvía a calcular las etiquetas a la vista del
   mismo negocio (en Fiestas, forma_abierta 1.118 veces: 170 de 210 ms). Aquí se calculan una vez por negocio (`fv.v`, la misma expresión FILTROS_A_LA_VISTA) y las columnas
   y condiciones la leen. `offset 0` impide que Postgres la vuelva a meter en cada columna. */
export const DESDE_CONTAR = DESDE.replace("on s.business_id = b.id", `on s.business_id = b.id cross join lateral (select ${FILTROS_A_LA_VISTA("b")} as v offset 0) fv`);
export const unaVez = (sql: string) => sql.replaceAll(FILTROS_A_LA_VISTA("b"), "fv.v");
/* FI-1a · Fiestas: quien cancela fiestas confirmadas sale al final de su grupo (Pro o no) mientras dura su baja (lib/fiestas-vigilar.ts), sea cual sea el orden elegido. */
const BAJA_FIESTA = (cat: string) => (cat === "NEG-FIESTA" ? "(exists (select 1 from fiesta_settings f where f.business_id = r.id and f.baja_hasta > now())), " : "");
export const FOTO = (x: string) =>
  `(select m.url from media m where m.owner_kind = 'business' and m.owner_id = ${x}.id and m.status = 'visible' order by m.sort limit 1) as photo`;
export const conFoto = <X extends { photo: string | null }>(x: X) => ({ ...x, photo: foto(x.photo) });
/* Vitrina (AK) · La galería de la tarjeta: las tres primeras fotos que el público puede ver (visibles, no privadas, no purgadas; la portada es la de menor
   `sort`) y cuántas son en total, en UNA subconsulta por negocio de la página (nunca una consulta por tarjeta). Usa el mismo índice que FOTO
   (media_owner_idx: owner_kind, owner_id, status, sort) y se aplica después del límite de la página. `fotos_j` = {"u": [urls], "n": total}. */
export const FOTOS = (x: string) =>
  `(select jsonb_build_object('u', coalesce(jsonb_agg(q.url order by q.rn) filter (where q.rn <= 3), '[]'::jsonb), 'n', count(*))
      from (select m.url, row_number() over (order by m.sort, m.id) as rn
              from media m where m.owner_kind = 'business' and m.owner_id = ${x}.id and m.status = 'visible' and not m.private and m.purged_at is null) q) as fotos_j`;
export type ConFotosJ = { photo?: string | null; fotos_j?: { u: string[]; n: number } | null };
/* Lo que sale de FOTOS(): `photo` (la portada, como antes), `fotos` (hasta 3) y `nfotos` (el total). */
export const conFotos = <X extends ConFotosJ>({ fotos_j, ...x }: X) => {
  const u = (fotos_j?.u ?? []).map((f) => foto(f) ?? f);
  return { ...x, photo: u[0] ?? null, fotos: u, nfotos: Number(fotos_j?.n ?? 0) };
};

/* C-018 · Lo de la tarjeta que sale de otras tablas, en UNA subconsulta por negocio de la página (después del límite, como FOTOS; nunca una consulta
   por tarjeta). «desde $N» usa items_biz_idx (Belleza y Auto); el perfil de la principal, la llave de subcategory_profiles; «llega hoy», la llave de trade_settings; la oferta, business_posts_negocio_idx. */
/* «desde» de Auto: la misma regla que la ficha (lib/oficios-texto.ts desdeDe): fuera lo que se cotiza, por hora, planes, grúa y emergencia; el lavado
   cuenta con su precio del tamaño chico (svc_attrs.sz[0]); con opciones, la combinación más barata (MAS_BARATA_SQL), también en Belleza. El perfil es el de la PRIMERA subcategoría VIVA en el orden de subcategory_ids (como la ficha),
   en toda categoría con la experiencia encendida (categories.catalog_on, CA-2b; una lectura por su llave primaria). */
const SIN_DESDE_SQL = `array[${SIN_DESDE.map((k) => `'${k}'`).join(", ")}]::text[]`;
export const EXTRAS = (x: string) =>
  `case when ${x}.cat = 'NEG-BELL' then (select min(d.c) from (select i.price_cents + ${MAS_BARATA_SQL("i")} as c from items i where i.business_id = ${x}.id and ${SERVICIO_BELLEZA("i")}
                                            and not i.is_extra and i.price_cents > 0) d where d.c > 0)
        when ${x}.cat = 'NEG-AUTO' then (select min(d.c + d.o) from (select case when i.svc_kind = 'lav' and jsonb_typeof(i.svc_attrs->'sz') = 'array' then (i.svc_attrs->'sz'->>0)::int else i.price_cents end as c, ${MAS_BARATA_SQL("i")} as o
                                           from items i where i.business_id = ${x}.id and ${SERVICIO_VIVO("i")} and coalesce(i.svc_kind, 'fijo') <> all(${SIN_DESDE_SQL})) d where d.c > 0 and d.c + d.o > 0) end as "desdeCents",
   case when (select k.catalog_on from categories k where k.id = ${x}.cat) then (select case when p.subcategory_id is not null then jsonb_build_object('cta', p.cta, 'familia', p.family, 'cita', (select 'citas' = any(bb.modules_on) and coalesce(bb.modules_off->'citas', 'null'::jsonb) in ('null'::jsonb, 'false'::jsonb) and (bb.category_id <> 'NEG-TIENDA' or not (coalesce(bb.modules_off, '{}'::jsonb) ? 'svc') and exists (select 1 from items i where i.business_id = bb.id and ${SERVICIO_BELLEZA("i")} and not i.is_extra and ${ALGUIEN_LO_HACE("i")})) from businesses bb where bb.id = ${x}.id)) end
                                           from unnest(${x}.subs) with ordinality u(id, n) join subcategorias_vivas sv on sv.id = u.id
                                           left join subcategory_profiles p on p.subcategory_id = sv.id order by u.n limit 1) end as "perfilSub",
   case when ${x}.cat in ('NEG-AUTO', 'NEG-HOGAR') then (select jsonb_build_object('antesDe', ts.same_day_cutoff_h, 'h24', ts.h24, 'tarifaCents', ts.labor_rate_cents) from trade_settings ts where ts.business_id = ${x}.id) end as "llegaHoy",
   case when ${x}.pro then (select p.title from business_posts p where ${OFERTA_VIVA("p", `${x}.id`)} order by p.publish_at desc, p.id desc limit 1) end as oferta`;

/* Fiestas (4t): «Libre este sábado» cambia solo a medianoche; la primera vez del día que alguien mira la categoría en una
   ciudad se recalculan sus filtros de fechas (una vez por ciudad y día por proceso). */
const FIESTAS_HOY = new Map<string, string>();
async function fechasFiestas(ciudad: string) {
  const hoy = hoyEn(await zonaDeCiudad(ciudad));   // 9b-1 · la medianoche de la ciudad, no la de UTC (antes se recalculaba a las 7 u 8 PM)
  if (FIESTAS_HOY.get(ciudad) === hoy) return;
  FIESTAS_HOY.set(ciudad, hoy);
  await (await import("./fiestas")).refrescarFiestasCiudad(ciudad).catch(() => FIESTAS_HOY.delete(ciudad));
}
/* Transporte (4w): «Disponible hoy» vence a medianoche; la primera vista del día en la ciudad lo recalcula. */
const TRANS_HOY = new Map<string, string>();
async function hoyTrans(ciudad: string) {
  const hoy = hoyEn(await zonaDeCiudad(ciudad));
  if (TRANS_HOY.get(ciudad) === hoy) return;
  TRANS_HOY.set(ciudad, hoy);
  await (await import("./transporte")).refrescarTransCiudad(ciudad).catch(() => TRANS_HOY.delete(ciudad));
}
/* Lo del día que se recalcula al primer vistazo (Fiestas: fechas libres; Transporte: «Disponible hoy»): se hace ANTES de contar, para que los contadores y la lista hablen de lo mismo. */
export async function prepararCategoria(cat: string, ciudad: string) {
  if (cat === "NEG-FIESTA") await fechasFiestas(ciudad);
  if (cat === "NEG-TRANS") await hoyTrans(ciudad);
}
export async function resultados(p: Pedido): Promise<{ items: Resultado[]; total: number; pagina: number; paginas: number; porPagina: number }> {
  if (p.cat === "NEG-FIESTA") await fechasFiestas(p.punto.ciudad);
  if (p.cat === "NEG-TRANS") await hoyTrans(p.punto.ciudad);
  const params: unknown[] = [p.punto.ciudad, p.cat];
  const extra = condiciones(p, params);
  const pagina = Math.max(0, Math.min(p.pagina, PAGINA_MAX - 1)), n = porPaginaCat(p.porPagina);
  params.push(pagina * n);
  const off = `$${params.length}`;
  // Pro primero siempre (prototipo negVals). En «Relevancia» los Pro rotan cada día para repartir la vitrina.
  const orden = BAJA_FIESTA(p.cat) + {
    rel: `${p.abiertosPrimero ? "open desc, " : ""}case when pro then mod(rn - mod(dia, greatest(npro, 1)) + npro, greatest(npro, 1)) end, score desc, id`,
    near: `mi asc nulls last, id`,
    top: `rating desc nulls last, id`,
    rev: `reviews desc, id`,
  }[p.orden];
  const r = await db().query<Resultado & ConFotosJ & { total: string }>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — condiciones() solo pone $n; BAJA_FIESTA es un texto fijo; el orden sale de un mapa fijo; CTE validado; offset como $n
    `${CTE(p.punto)},
          base as (select ${COLUMNAS} ${DESDE} and b.category_id = $2${extra}),
          r as (
            select *, (row_number() over (partition by pro order by score desc, id) - 1)::int as rn,
                   (count(*) filter (where pro) over ())::int as npro, count(*) over () as total
              from base)
     select r.*, ${FOTOS("r")}, ${EXTRAS("r")} from r order by pro desc, ${orden} limit ${n} offset ${off}`,
    params,
  );
  const total = Number(r.rows[0]?.total ?? 0);
  const paginas = Math.max(1, Math.min(PAGINA_MAX, Math.ceil(total / n)));
  const items = r.rows.map(({ total: _t, ...x }) => conFotos(x));
  return { items, total, pagina, paginas, porPagina: n };
}

/* Destacados de la ciudad (APP-NEG-HOME): Pro, con foto y abiertos ahora; la vitrina rota cada día.
   9h · Super Admin › Crecimiento › Destacados (featured, 0138): lo FIJADO por el equipo sale primero (activo, en el radio, en el orden en que se fijó) y lo
   QUITADO no entra a la rotación, mientras dure (destacados_dias). Sin destacados vivos, la vitrina es exactamente la de siempre. */
export async function destacados(p: Punto, n: number): Promise<Resultado[]> {
  const r = await db().query<Resultado & ConFotosJ>(
    `${CTE(p)},
          fx as (select business_id, mode, created_at from featured where city_id = $1 and placement = 'negocios' and retired_at is null and from_at <= now() and to_at > now()),
          fij as (select ${COLUMNAS}, 0 as rn, 0 as npro, 0 as grupo, (select extract(epoch from min(f.created_at)) from fx f where f.business_id = b.id)::float8 as orden
                    ${DESDE} and b.id in (select business_id from fx where mode = 'fijar')),
          base as (select ${COLUMNAS} ${DESDE} and s.plan = 'pro'
                     /* 31 dic · El horario se mira solo de los Pro: sin el «case», Postgres lo preguntaba de TODOS los negocios de la ciudad antes de mirar el plan. */
                     and case when s.plan = 'pro' then negocio_abierto(b.id, t.t) else false end
                     and exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible')
                     and b.id not in (select business_id from fx)),
          r as (select *, (row_number() over (order by id) - 1)::int as rn, count(*) over ()::int as npro from base),
          rot as (select r.*, 1 as grupo, mod(rn - mod(dia, greatest(npro, 1)) + npro, greatest(npro, 1))::float8 as orden from r)
     select x.*, ${FOTOS("x")} from (select * from fij union all select * from rot) x order by x.grupo, x.orden limit $2`,
    [p.ciudad, n],
  );
  return r.rows.map(conFotos);
}

/* Nuevos en el barrio: los que se unieron en los últimos 60 días, el más reciente primero. */
export async function nuevos(p: Punto, n: number): Promise<Resultado[]> {
  const r = await db().query<Resultado & ConFotosJ>(
    `${CTE(p)}
     select ${COLUMNAS}, ${FOTOS("b")} ${DESDE} and b.created_at > now() - interval '60 days'
      order by b.created_at desc, s.plan = 'pro' desc, b.id limit $2`,
    [p.ciudad, n],
  );
  return r.rows.map(conFotos);
}

/* Los negocios de una lista ya elegida (p. ej. abiertoAhora), en su orden y con lo que pide la tarjeta. */
export async function negociosPorId(p: Punto, ids: string[]): Promise<Resultado[]> {
  if (!ids.length) return [];
  const r = await db().query<Resultado & ConFotosJ>(`${CTE(p)} select ${COLUMNAS}, ${FOTOS("b")} ${DESDE} and b.id = any($2::text[]) limit 48`, [p.ciudad, ids.slice(0, 48)]);
  const por = new Map(r.rows.map((x) => [x.id, conFotos(x)]));
  return ids.flatMap((id) => por.get(id) ?? []);
}

/* Cuántos negocios activos tiene cada categoría desde el punto y radio elegidos (tarjetas de Negocios). */
export async function conteos(p: Punto): Promise<Map<string, number>> {
  const r = await db().query<{ cat: string; n: number }>(
    `${CTE(p)} select b.category_id as cat, count(*)::int as n from businesses b, c
      where b.city_id = $1 and b.status = 'active' and ${CAT_EN_CIUDAD("b")} and ${DENTRO("c.default_radius")} group by b.category_id`, [p.ciudad]);
  return new Map(r.rows.map((x) => [x.cat, x.n]));
}

/* Línea de la portada: cuántos hay, cuántos abiertos y cuántos con el atributo estrella de la categoría. */
export async function cifras(p: Punto, cat: string, tag: string) {
  const r = await db().query<{ total: number; abiertos: number; con: number }>(
    `${CTE(p)}
     select count(*)::int as total, (count(*) filter (where negocio_abierto(b.id, t.t)))::int as abiertos,
            (count(*) filter (where ${CON_FILTRO("b", "@>", "array[$3]")}))::int as con
       from businesses b, c, t where b.city_id = $1 and b.category_id = $2 and b.status = 'active' and ${DENTRO("c.default_radius")}`,
    [p.ciudad, cat, tag],
  );
  return r.rows[0] ?? { total: 0, abiertos: 0, con: 0 };
}

/* Horario de la semana de los negocios listados (una sola consulta) y la hora local de la ciudad. */
export async function horarios(ciudad: string, ids: string[]) {
  const [h, t, c] = await Promise.all([
    db().query<{ id: string; weekday: number; open: boolean; ranges: [string, string][] }>(
      `select business_id as id, weekday, open, ranges from business_hours where module = '' and business_id = any($1::text[])`, [ids]),
    db().query<{ dow: number; hm: string }>(
      `select extract(dow from t)::int as dow, to_char(t, 'HH24:MI') as hm from (select now() at time zone timezone as t from cities where id = $1) x`, [ciudad]),
    // «Cerrar por hoy» desde el panel: la tarjeta dice «Cerrado hoy».
    db().query<{ id: string; temp: boolean }>(
      `select b.id, b.temp_closed_until > now() as temp from businesses b join cities c on c.id = b.city_id
        where b.id = any($1::text[]) and (b.closed_on = (now() at time zone c.timezone)::date or b.temp_closed_until > now())`, [ids]),
  ]);
  const porId = new Map<string, { weekday: number; open: boolean; ranges: [string, string][] }[]>();
  for (const x of h.rows) (porId.get(x.id) ?? porId.set(x.id, []).get(x.id)!).push(x);
  return { porId, ahora: t.rows[0] ?? { dow: 0, hm: "00:00" }, cerrados: new Set(c.rows.filter((x) => !x.temp).map((x) => x.id)), temporales: new Set(c.rows.filter((x) => x.temp).map((x) => x.id)) };
}

/* Nombres de subcategorías (para la línea de la tarjeta). */
export async function nombresSub(ids: string[], lang: Lang) {
  if (!ids.length) return new Map<string, string>();
  const r = await db().query<{ id: string; n: string }>(`select id, name->>$2 as n from subcategorias_vivas where id = any($1::text[])`, [ids, lang]);
  return new Map(r.rows.map((x) => [x.id, x.n]));
}

export async function guardados(userId: string | null, ids: string[]) {
  if (!userId || !ids.length) return new Set<string>();
  const r = await db().query<{ id: string }>(
    `select target_id as id from favorites where user_id = $1 and kind = 'business' and target_id = any($2::text[])`, [userId, ids]);
  return new Set(r.rows.map((x) => x.id));
}
