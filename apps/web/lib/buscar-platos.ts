import "server-only";
import { db } from "./db";
import { cfgSql } from "./config";
import { CTE, DESDE } from "./categoria";
import { foto } from "./directorio";
import { tsq, type Entendido } from "./buscar";
import type { Punto } from "./punto";
import { FILTROS_DIETA, cumple, type Dietary } from "./dieta";
import { declarado } from "./dieta-sql";
import { ALGUIEN_LO_HACE, CURSO_INSC, PLATO_VIVO, SECCION_MENU_VISIBLE, SERVICIO_BELLEZA, SERVICIO_NOCHE, SERVICIO_VIVO } from "./visible-publico";

/* 9t · Buscar › «Platos y servicios» (diseño «To'Latino Buscar»: sección en Todo, pestaña con filtro por categoría y «Precio más bajo»,
   sugerencias mientras escribes y la vista previa del desplegable). En el servidor y con índice (items.search_doc, GIN, 0180).
   Encuentra SOLO lo que la página del negocio muestra, con las mismas reglas (lib/visible-publico.ts, las mismas que leen las fichas):
   - los negocios: los de Buscar (DESDE: la ciudad que se ve, activos, categoría encendida en la ciudad, dentro del radio);
   - Menú (Comida): el módulo Menú encendido y sin pausa de To'Latino; el plato vivo en una sección que se ve; un Free solo los primeros
     `free_items` platos en su orden (lib/pedir.ts armar(): el resto no sale en su página, tampoco aquí);
   - Servicios: Belleza (módulo de servicios o de citas encendido; alguien que recibe citas lo hace), Auto y Hogar (servicios encendidos y
     sin pausa), Doctores y Profesionales (sin pausa);
   - 9t-2 · las demás categorías que venden con servicios, cada una con la puerta de su ficha: Fiestas, Transporte e Iglesias (servicios sin
     pausa; lib/fiestas-publico.ts, trans-publico.ts, fe-publico.ts), Noche (sin pausa, sus tipos, la Lista solo encendida y la noche especial
     solo con su evento en vivo; lib/noche-publico.ts) y Educación, Niños y Deporte (sin pausa, solo cursos, programas o membresías;
     lib/inscripciones-publico.ts). Propiedades, carros y productos de Mercados y Tiendas no entran (REVISION «9t-2»).
   El precio de un plato es el de su ficha (con la oferta en vivo para quien mira, oferta_precio()). El de un servicio depende de quién lo
   hace, del seguro, del trabajo, de la fecha o del grupo: la fila dice «Precio en la ficha» (el texto del prototipo), nunca un número que la
   ficha no diga.
   9t-2 · Un negocio también encaja por lo que vende (prototipo search-engine: «mofongo» encuentra a Sabor Dominicano por su plato): negocios()
   suma NEGOCIOS_POR_PLATO (lo mismo de aquí: solo lo que su ficha muestra) y porQue() da la razón de la fila («Tiene Mofongo de chicharrón ·
   $12»). */

export type Plato = {
  id: string; biz: string; bname: string; cat: string; pro: boolean; plato: boolean;
  name: { es: string; en: string }; desc: { es: string; en: string }; sec: { es: string; en: string } | null;
  cents: number | null; unit: string; foto: string | null; mi: number | null; open: boolean; zona: number | null;
};
export type Platos = { items: Plato[]; total: number; hay: number /* cuántos hay sin ningún filtro */; cats: Record<string, number>; dietas: string[] /* C-6 · los filtros de dieta que algún plato encontrado cumple */ };

/* Una categoría → su regla (negocio + lo que vende). Las mismas que deciden si la ficha lo muestra. */
const OFF = (k: string) => `not (coalesce(n.off, '{}'::jsonb) ? '${k}')`;
const REGLA = `(
     (n.cat = 'NEG-FOOD' and 'menu' = any(n.mods) and ${OFF("menu")} and ${PLATO_VIVO("i")} and sec.id is not null and ${SECCION_MENU_VISIBLE("sec")}
        and (n.pro or (select count(*) from items i2 join item_sections s2 on s2.id = i2.section_id and ${SECCION_MENU_VISIBLE("s2")}
                        where i2.business_id = i.business_id and ${PLATO_VIVO("i2")} and (s2.sort, s2.id, i2.sort, i2.id) < (sec.sort, sec.id, i.sort, i.id)) < ${cfgSql("free_items")}))
  or (n.cat in ('NEG-BELL', 'NEG-TIENDA') and n.mods && array['svc', 'citas'] and (n.cat = 'NEG-BELL' or ${OFF("svc")}) and ${SERVICIO_BELLEZA("i")} and not i.is_extra and ${ALGUIEN_LO_HACE("i")})
  or (n.cat in ('NEG-AUTO', 'NEG-HOGAR') and 'svc' = any(n.mods) and ${OFF("svc")} and ${SERVICIO_VIVO("i")})
  or (n.cat in ('NEG-SALUD', 'NEG-PRO') and ${OFF("svc")} and ${SERVICIO_VIVO("i")})
  or (n.cat in ('NEG-FIESTA', 'NEG-TRANS', 'NEG-FE') and ${OFF("svc")} and ${SERVICIO_VIVO("i")})
  or (n.cat = 'NEG-NOCHE' and ${OFF("svc")} and ${SERVICIO_VIVO("i")} and ${SERVICIO_NOCHE("i")})
  or (n.cat in ('NEG-EDU', 'NEG-NINOS', 'NEG-DEPORTE') and ${OFF("svc")} and ${SERVICIO_VIVO("i")} and ${CURSO_INSC("i")})
)`;
export const CATS_PLATOS = ["NEG-FOOD", "NEG-BELL", "NEG-TIENDA", "NEG-AUTO", "NEG-HOGAR", "NEG-SALUD", "NEG-PRO", "NEG-FIESTA", "NEG-TRANS", "NEG-NOCHE", "NEG-EDU", "NEG-NINOS", "NEG-DEPORTE", "NEG-FE"] as const;
const CATS_SQL = `array[${CATS_PLATOS.map((c) => `'${c}'`).join(", ")}]::text[]`;

/* 9t-2 · Para el negocio cuenta el NOMBRE de lo que vende (peso A del documento), no su descripción (prototipo search-engine: el negocio encaja
   por it.fN; «viernes» no trae a una iglesia porque la descripción de «Jóvenes» dice «los viernes»). Cada término de la tsquery ya armada
   (solo [a-z0-9], `:*` de prefijo) pasa a buscar solo en el peso A. */
export const soloNombre = (q: string) => q.replace(/([a-z0-9]+)(:\*)?/g, (_m, w: string, p?: string) => `${w}:${p ? "*" : ""}A`);

/* CA-7a, porción H (H5) · Los alias de los servicios sugeridos («abonar césped» encuentra «Fertilización de césped»): los de la plantilla de la que salió el
   servicio (service_templates.alias_doc, 0528, con su GIN), nunca copiados a la fila. Van SIEMPRE en su propia rama, unida por items.template_id (items_template_idx):
   un «or» junto a items.search_doc dejaría sin usar items_search_gin.
   31 dic (paquete 23) · Los artículos se buscan plantilla por plantilla (lateral con «offset 0»): con el join suelto Postgres recorría los 32.000 artículos con plantilla (105 ms)
   para quedarse con los de 3. Las mismas puertas y la misma REGLA que la rama del nombre, y solo con la experiencia de la
   categoría encendida (catalog_on): apagada, Buscar es el de antes. Medido el 22 dic con 120,000 servicios (hallazgo de la revisión): dos cosas que esta rama rompía en la
   del nombre y no se quitan · (1) `n` se lee dos veces, así que va «not materialized»: si no, se arma la ciudad entera antes de buscar; (2) en porQue() cada rama dice
   «removed_at is null» (y el módulo): los índices de items son parciales y sin eso se lee la tabla entera. Prueba hogar-catalogo (planes de las tres consultas). Guardián catalogoApagadoInvisible; prueba hogar-catalogo. */
/* 9t-2 · Los negocios de la ciudad que se ve que tienen a la vista algo que encaja con `q` (el parámetro de la tsquery ya armada): con el
   índice (items_search_gin) y la misma REGLA. negocios() (lib/buscar.ts) lo suma a su documento: un negocio encaja por su nombre, su
   categoría… o por lo que vende. `$1` es la ciudad que se ve (la de negocios()). */
export const NEGOCIOS_POR_PLATO = (q: string) =>
  `select i.business_id as id from items i
     join businesses nb on nb.id = i.business_id and nb.city_id = $1 and nb.status = 'active' and nb.category_id = any(${CATS_SQL})
     join business_stats_cache nst on nst.business_id = nb.id
     cross join lateral (select nb.category_id as cat, nst.plan = 'pro' as pro, nb.modules_on as mods, nb.modules_off as off) n
     left join item_sections sec on sec.id = i.section_id
    where i.search_doc @@ to_tsquery('simple', ${q}) and i.removed_at is null and i.module in ('menu', 'svc') and ${REGLA}
   union
   select i.business_id as id from service_templates al
     cross join lateral (select x.* from items x where x.template_id = al.id offset 0) i
     join businesses nb on nb.id = i.business_id and nb.city_id = $1 and nb.status = 'active' and nb.category_id = any(${CATS_SQL})
     join categories ak on ak.id = nb.category_id and ak.catalog_on
     join business_stats_cache nst on nst.business_id = nb.id
     cross join lateral (select nb.category_id as cat, nst.plan = 'pro' as pro, nb.modules_on as mods, nb.modules_off as off) n
     left join item_sections sec on sec.id = i.section_id
    where al.alias_doc @@ to_tsquery('simple', ${q}) and i.removed_at is null and i.module in ('menu', 'svc') and ${REGLA}`;

/* 9t-2 · La razón de la fila de un negocio («Tiene Mofongo de chicharrón · $12»): para cada negocio de la lista (≤ 10, una sola consulta), lo
   que más encaja de lo que su ficha muestra, con su precio de ficha (los servicios sin número: «Precio en la ficha» no se repite aquí). */
export type Razon = { name: { es: string; en: string }; cents: number | null; unit: string };
export async function porQue(E: Entendido, o: { punto: Punto; ids: string[]; userId?: string | null; vivo?: boolean }): Promise<Map<string, Razon>> {
  if (!E.grupos.length || !o.ids.length) return new Map();
  const r = await db().query<Razon & { biz: string }>(
    `select distinct on (i.business_id) i.business_id as biz, i.name, i.unit,
            case when i.module = 'menu' then coalesce(oferta_precio(i.id, $4::uuid), i.price_cents) when i.is_free then 0 end as cents
       from (select x.id, x.search_doc as doc from items x where x.business_id = any($2::text[]) and x.removed_at is null and x.module in ('menu', 'svc') and x.search_doc @@ to_tsquery('simple', $3)
             union all
             select x.id, al.alias_doc from service_templates al join items x on x.template_id = al.id and x.removed_at is null and x.business_id = any($2::text[])
               join businesses ab on ab.id = x.business_id join categories ak on ak.id = ab.category_id and ak.catalog_on
              where al.alias_doc @@ to_tsquery('simple', $3) and x.search_doc @@ to_tsquery('simple', $3) is not true) h
       join items i on i.id = h.id
       join businesses nb on nb.id = i.business_id and nb.city_id = $1 and nb.status = 'active' and nb.category_id = any(${CATS_SQL})
       join business_stats_cache nst on nst.business_id = nb.id
       cross join lateral (select nb.category_id as cat, nst.plan = 'pro' as pro, nb.modules_on as mods, nb.modules_off as off) n
       left join item_sections sec on sec.id = i.section_id
      where i.removed_at is null and i.module in ('menu', 'svc') and ${REGLA}
      order by i.business_id, ts_rank('{0.1, 0.2, 0.4, 1.0}', h.doc, to_tsquery('simple', $3)) desc, i.module = 'menu' desc, i.sort, i.id`,
    [o.punto.ciudad, o.ids.slice(0, 20), soloNombre(tsq(E.grupos, true, o.vivo)), o.userId ?? null]);
  return new Map(r.rows.map(({ biz, ...x }) => [biz, x]));
}

export type OpcionesPlatos = { punto: Punto; cat?: string | null; filtro?: string | null; dieta?: readonly string[]; orden?: "rel" | "price"; limite?: number; vivo?: boolean; userId?: string | null };

/* Platos y servicios que encajan con TODAS las palabras (como los negocios); si nada encaja con todas, ninguno (no se muestran «parecidos»). */
export async function platos(E: Entendido, o: OpcionesPlatos): Promise<Platos> {
  if (!E.grupos.length) return { items: [], total: 0, hay: 0, cats: {}, dietas: [] };
  const params: unknown[] = [o.punto.ciudad];
  const add = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const q = add(tsq(E.grupos, true, o.vivo)), pre = add(`${E.grupos[0]!.w}%`), u = add(o.userId ?? null);
  const limite = Math.max(1, Math.min(o.limite ?? 40, 40));
  const catNeg = o.cat ? ` and b.category_id = ${add(o.cat)}` : "";
  // C-6, pieza 2 · La dieta se mira en cada plato, sobre lo encontrado (como el filtro de categoría): lo no dicho no sale.
  const dec = o.dieta?.length ? declarado(o.dieta) : null, deDieta = o.dieta?.length ? (dec ? `dietary @> ${add(JSON.stringify(dec))}::jsonb` : "false") : "", conds = [o.filtro ? `cat = ${add(o.filtro)}` : "", deDieta].filter(Boolean);
  const filtro = conds.length ? `where ${conds.join(" and ")}` : "";
  const ord = o.orden === "price" ? "cents asc nulls last, score desc, id" : "pro desc, score desc, id";
  const r = await db().query<Plato & { score: number; total: string; hay: number; cats: Record<string, number> | null; dietas: Dietary[] | null; dietary: Dietary; bfoto: string | null }>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — CTE(punto) revisado; REGLA y DESDE fijos; cat, filtro, q, pre y u entran por add() como $n; el orden es una de dos cadenas fijas y el límite un entero acotado
    `${CTE(o.punto)},
     n as not materialized (select b.id, b.name, b.category_id as cat, s.plan = 'pro' as pro, b.modules_on as mods, b.modules_off as off, b.service_radius_mi as zona,
                  case when b.geo_publico is null then null else round((st_distance(b.geo_publico, c.center) / 1609.34)::numeric, 1)::float end as mi,
                  negocio_abierto(b.id, t.t) as open ${DESDE}${catNeg} and b.category_id = any(${add([...CATS_PLATOS])}::text[])),
     hit as (select i.id::text as id, n.id as biz, n.name as bname, n.cat, n.pro, i.module = 'menu' as plato, i.name, coalesce(i.descr, '{}'::jsonb) as desc,
                    case when sec.id is null then null else sec.name end as sec, i.photos[1] as foto, n.mi, n.open, n.zona,
                    case when i.module = 'menu' then coalesce(oferta_precio(i.id, ${u}::uuid), i.price_cents) when i.is_free then 0 end as cents, i.unit, i.dietary,
                    ts_rank('{0.1, 0.2, 0.4, 1.0}', i.search_doc, to_tsquery('simple', ${q})) * 100
                      + (case when lower(unaccent(i.name->>'es')) like ${pre} or lower(unaccent(coalesce(i.name->>'en', ''))) like ${pre} then 3 else 0 end)
                      + (case when n.open then 0.5 else 0 end) as score
               from n join items i on i.business_id = n.id and i.removed_at is null and i.module in ('menu', 'svc')
               left join item_sections sec on sec.id = i.section_id
              where i.search_doc @@ to_tsquery('simple', ${q}) and ${REGLA}
             union all
             select i.id::text as id, n.id as biz, n.name as bname, n.cat, n.pro, i.module = 'menu' as plato, i.name, coalesce(i.descr, '{}'::jsonb) as desc,
                    case when sec.id is null then null else sec.name end as sec, i.photos[1] as foto, n.mi, n.open, n.zona,
                    case when i.module = 'menu' then coalesce(oferta_precio(i.id, ${u}::uuid), i.price_cents) when i.is_free then 0 end as cents, i.unit, i.dietary,
                    ts_rank('{0.1, 0.2, 0.4, 1.0}', al.alias_doc, to_tsquery('simple', ${q})) * 100 + (case when n.open then 0.5 else 0 end) as score
               from service_templates al join items i on i.template_id = al.id and i.removed_at is null and i.module in ('menu', 'svc')
               join n on n.id = i.business_id join categories ak on ak.id = n.cat and ak.catalog_on
               left join item_sections sec on sec.id = i.section_id
              where al.alias_doc @@ to_tsquery('simple', ${q}) and i.search_doc @@ to_tsquery('simple', ${q}) is not true and ${REGLA})
     select x.*, count(*) over () as total, (select count(*)::int from hit) as hay, (select jsonb_object_agg(cat, k) from (select cat, count(*)::int as k from hit ${deDieta ? `where ${deDieta}` : ""} group by cat) z) as cats,
            (select jsonb_agg(dietary) from (select distinct dietary from hit where plato and dietary <> '{}'::jsonb limit 200) z) as dietas,
            (select m.url from media m where m.owner_kind = 'business' and m.owner_id = x.biz and m.status = 'visible' order by m.sort limit 1) as bfoto
       from (select * from hit ${filtro}) x order by ${ord} limit ${limite}`, params);
  const deTodo = !r.rows.length && (o.filtro || o.dieta?.length) ? await contar(E, o) : null, dichos = r.rows[0]?.dietas ?? [];
  return {
    items: r.rows.map(({ score: _s, total: _t, hay: _h, cats: _c, dietas: _d, dietary: _x, bfoto, ...x }) => ({ ...x, foto: foto(x.foto ?? bfoto, 220) })),
    total: Number(r.rows[0]?.total ?? 0), hay: r.rows[0]?.hay ?? deTodo?.hay ?? 0, cats: r.rows[0]?.cats ?? deTodo?.cats ?? {},
    dietas: deTodo?.dietas ?? FILTROS_DIETA.filter((f) => dichos.some((d) => cumple(d, f.id))).map((f) => f.id),
  };
}

/* Cuando los filtros no dejan nada: cuántos hay en cada categoría con la dieta puesta (los números cuentan lo filtrado) y qué dietas se pueden elegir. */
async function contar(E: Entendido, o: OpcionesPlatos): Promise<Pick<Platos, "cats" | "dietas" | "hay">> {
  const todo = await platos(E, { ...o, filtro: null, dieta: [], limite: 1 });
  return { hay: todo.hay, dietas: todo.dietas, cats: o.dieta?.length ? (o.filtro ? (await platos(E, { ...o, filtro: null, limite: 1 })).cats : {}) : todo.cats };
}
