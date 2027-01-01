import "server-only";
import { TIENE_SUB_A_LA_VISTA, CON_FILTRO } from "./visible-publico";
import { db } from "./db";
import { CTE, DESDE_CONTAR, unaVez, LUGAR_SQL, LUGARES, OFERTA_VIVA, condiciones, filtroExtra, mosaicos, type Filtro, type Lugar, type Pagina, type PedidoGrupos, type Regla } from "./categoria";
import type { Punto } from "./punto";
import { FILTROS_DIETA } from "./dieta";
import { CON_ENVIO, CON_PLATO_DECLARADO, ENVIO, PREFIJO_DIETA, claveDieta, declarado } from "./dieta-sql";

/* C-018 · Comida y Bebidas: lo que la página nueva necesita del servidor además de resultados() — la configuración de «Qué se te antoja» y «Tipo de lugar»,
   los grupos de filtros, y los CONTADORES de cada fila (los que ve la persona, con lo ya marcado en los otros grupos: Yelp y DoorDash los cuentan así).
   Los contadores salen de consultas agregadas (count … filter) sobre la misma base que la lista, un número fijo de consultas por página; nunca una por
   negocio ni una por fila. El servidor decide: nada de aquí lo calcula el navegador. */

type Bi = { es: string; en: string };

/* «Qué se te antoja»: cada antojo suma las subcategorías de los mosaicos que nombra (Prototipo foodCat, lista ANT). `icono` = id de IconoCategoria. */
export const ANTOJOS: { id: string; icono: string; label: Bi; mosaicos: string[] }[] = [
  { id: "taco", icono: "fc-taco", label: { es: "Tacos", en: "Tacos" }, mosaicos: ["Tacos", "Mexicana"] },
  { id: "bread", icono: "fc-bread", label: { es: "Panadería", en: "Bakery" }, mosaicos: ["Panadería"] },
  { id: "cake", icono: "fc-cake", label: { es: "Pasteles", en: "Cakes" }, mosaicos: ["Repostería y pasteles", "Postres", "Decoración de pasteles"] },
  { id: "coffee", icono: "fc-coffee", label: { es: "Café", en: "Coffee" }, mosaicos: ["Cafetería"] },
  { id: "eggs", icono: "fc-eggs", label: { es: "Desayuno", en: "Breakfast" }, mosaicos: ["Desayunos"] },
  { id: "steak", icono: "fc-steak", label: { es: "Parrilla", en: "Grill" }, mosaicos: ["Parrilla y carnes", "BBQ y asados"] },
  { id: "pizza", icono: "fc-pizza", label: { es: "Pizza", en: "Pizza" }, mosaicos: ["Italiana y pizza"] },
  { id: "fish", icono: "fc-fish", label: { es: "Mariscos", en: "Seafood" }, mosaicos: ["Mariscos"] },
  { id: "smoothie", icono: "fc-smoothie", label: { es: "Jugos", en: "Juices" }, mosaicos: ["Jugos y batidos", "Aguas frescas y raspados"] },
  { id: "sundae", icono: "fc-sundae", label: { es: "Helados", en: "Ice cream" }, mosaicos: ["Heladería y paletería"] },
  { id: "bowl", icono: "fc-bowl", label: { es: "Casera", en: "Homestyle" }, mosaicos: ["Comida casera", "Comida preparada por semana", "Cocina de fin de semana"] },
  { id: "hotdog", icono: "fc-hotdog", label: { es: "Rápida", en: "Fast food" }, mosaicos: ["Hamburguesas", "Sandwiches y tortas", "Pollo frito y alitas", "Americana"] },
];
export const claveAntojo = (id: string) => `ant-${id}`;

/* «Tipo de lugar»: los mismos cinco de LUGAR_SQL (la tarjeta y el filtro usan la misma expresión). */
export const TIPOS_LUGAR: { id: Lugar; icono: string; label: Bi }[] = [
  { id: "restaurante", icono: "fc-lugar-rest", label: { es: "Restaurante", en: "Restaurant" } },
  { id: "truck", icono: "fc-lugar-truck", label: { es: "Food truck", en: "Food truck" } },
  { id: "casa", icono: "fc-lugar-casa", label: { es: "Hecho en casa", en: "Home-made" } },
  { id: "cafe", icono: "fc-lugar-cafe", label: { es: "Cafetería", en: "Café" } },
  { id: "panaderia", icono: "fc-lugar-bakery", label: { es: "Panadería", en: "Bakery" } },
];

/* Los grupos de `f`: de qué grupo es cada clave (para contar «con lo de los demás grupos» y para sumar las etiquetas de «Cómo lo quieres»). */
export const ENTREGA = ["delivery", "pickup", "dinein", "catering"] as const;
export const AHORA = ["open", "oferta", "verified", "noche"] as const;
export const CALIFICACION = ["r40", "r45"] as const;
export const grupoDe = (k: string): "entrega" | "ahora" | "calif" | "dist" | "precio" | "lugar" | "dieta" | "envio" | "otro" =>
  (ENTREGA as readonly string[]).includes(k) ? "entrega" : (AHORA as readonly string[]).includes(k) ? "ahora"
    : (CALIFICACION as readonly string[]).includes(k) ? "calif" : /^mi[135]$/.test(k) ? "dist" : /^precio[123]$/.test(k) ? "precio" : k.startsWith("lugar-") ? "lugar" : claveDieta(k) ? "dieta" : (ENVIO as readonly string[]).includes(k) ? "envio" : "otro";

/* C-2 · Las familias de la especialidad («Restaurante», «Pan, pasteles y encargos», «Catering, chef y barra»…): las encendidas del catálogo, en su orden, con las
   subcategorías vivas de cada una. Vacío mientras la experiencia de la categoría esté apagada (categories.catalog_on): la página queda como estaba. */
export type FamiliaComida = { key: string; label: Bi; subs: string[] };
export async function familiasComida(cat: string): Promise<FamiliaComida[]> {
  const r = await db().query<{ key: string; name: { es: string; en?: string }; subs: string[] }>(
    `select f.key, f.name, array_agg(v.id order by v.id) as subs from categories k
       join catalog_families f on f.category_id = k.id and f.status = 'on'
       join subcategory_profiles p on p.family = f.key
       join subcategorias_vivas v on v.id = p.subcategory_id and v.category_id = k.id
      where k.id = $1 and k.catalog_on group by f.key, f.name, f.sort order by f.sort, f.key`, [cat]);
  return r.rows.map((x) => ({ key: x.key, label: { es: x.name.es, en: x.name.en || x.name.es }, subs: x.subs }));
}
export type EstadoComida = { sub: Regla | null; filtros: string[]; pais: string[]; tipo: string[]; famSubs: string[] }; // famSubs: las subcategorías de las familias marcadas
export type Contadores = {
  total: number; abiertos: number;
  /* Sin ningún filtro: lo que dice cada mosaico de «Qué se te antoja», «Por país» y «Tipo de lugar». */
  antojo: Record<string, number>; famTotal: Record<string, number>; paisTotal: Record<string, number>; lugarTotal: Record<string, number>; tipoTotal: Record<string, number>;
  /* Con lo marcado en los OTROS grupos. */
  pais: Record<string, number>; tipo: Record<string, number>; lugar: Record<string, number>; entrega: Record<string, number>; ahora: Record<string, number>;
  /* C-6 · Dieta: con lo ya marcado, cuántos quedan al sumar cada una (en el mismo plato). */
  dieta: Record<string, number>; envio: Record<string, number>;
};

/* Las subcategorías de un mosaico (por su clave, en las filas y en los capítulos de la página). */
export function subsDe(P: Pagina, clave: string): string[] {
  for (const r of P.rows) for (const x of [...r.items, ...r.more]) if (x.key === clave) return x.match?.subs ?? [];
  for (const g of P.chapters) for (const x of g.items) if (x.key === clave) return x.match?.subs ?? [];
  return [];
}
/* Antojo → regla (el sub de la página). */
export function reglaAntojo(P: Pagina, id: string): Regla | null {
  const a = ANTOJOS.find((x) => x.id === id);
  if (!a) return null;
  const subs = [...new Set(a.mosaicos.flatMap((m) => subsDe(P, m)))];
  return subs.length ? { subs } : null;
}

/* Lo marcado, listo para condiciones(): pais y tipo como grupos de subcategorías; las etiquetas de «Cómo lo quieres» se suman. */
export function pedidoGrupos(P: Pagina, e: Pick<EstadoComida, "filtros" | "pais" | "tipo" | "famSubs">): PedidoGrupos {
  return {
    subGrupos: [e.pais.flatMap((k) => subsDe(P, k)), e.tipo.flatMap((k) => subsDe(P, k)), e.famSubs].filter((g) => g.length),
    tagsOr: e.filtros.filter((k) => (ENTREGA as readonly string[]).includes(k)),
  };
}

/* Lo que pide la URL, validado contra lo que la categoría ofrece de verdad (filter_options activos + filtroExtra + mosaicos + «Qué se te antoja»). La lista
   (Comida.tsx) y el mapa (mapa/page.tsx) leen con ESTA función: así el mapa conserva lo mismo que la lista y nada de la URL llega crudo a la consulta. */
export const paisesDe = (P: Pagina) => (P.rows.find((r) => r.key === "pais")?.items ?? []).filter((x) => x.match?.subs?.length);
export const platosDe = (P: Pagina) => (P.chapters.find((g) => g.key === "platos")?.items ?? []).filter((x) => x.match?.subs?.length);
export const lista = (x: unknown) => (typeof x === "string" ? x.split(",").map((k) => k.trim()).filter(Boolean).slice(0, 40) : []);
export function leerUrlComida(P: Pagina, fs: Filtro[], fams: FamiliaComida[], sp: { sub?: string; f?: string; pais?: string; tipo?: string; need?: string }) {
  const reglas = mosaicos(P);
  for (const a of ANTOJOS) { const r = reglaAntojo(P, a.id); if (r) reglas.set(claveAntojo(a.id), r); }
  const sub = typeof sp.sub === "string" && reglas.has(sp.sub) ? sp.sub : null;
  const validos = new Set(fs.map((x) => x.key));
  /* Lo que el Super Admin apagó (filter_options) no se ofrece ni se acepta en la URL: Delivery, Pickup, Comer allí, Catering, De noche, Abierto, Verificados y 4.5. */
  const GESTIONADOS = new Set<string>([...ENTREGA, "noche", "open", "verified", "r45"]), activo = (k: string) => !GESTIONADOS.has(k) || validos.has(k);
  let f = [...new Set(lista(sp.f))].filter((k) => activo(k) && (validos.has(k) || filtroExtra(k)));
  const unaDe = (g: string) => { const v = f.filter((k) => grupoDe(k) === g); if (v.length > 1) f = f.filter((k) => grupoDe(k) !== g || k === v[v.length - 1]); };
  unaDe("dist");
  unaDe("envio");
  if (f.includes("r40") && f.includes("r45")) f = f.filter((k) => k !== "r40");
  const paises = paisesDe(P), platos = platosDe(P);
  const pais = [...new Set(lista(sp.pais))].filter((k) => paises.some((x) => x.key === k));
  const tipo = [...new Set(lista(sp.tipo))].filter((k) => platos.some((x) => x.key === k));
  const need = [...new Set(lista(sp.need))].filter((k) => fams.some((x) => x.key === k)); // el mismo parámetro que las demás categorías
  return { reglas, sub, regla: sub ? reglas.get(sub)! : null, f, pais, tipo, need, famSubs: fams.filter((x) => need.includes(x.key)).flatMap((x) => x.subs), activo };
}
/* Lo marcado, de vuelta a la URL (la lista, el mapa y «volver a la lista» escriben igual). */
export const urlComida = (e: { sub: string | null; f: string[]; pais: string[]; tipo: string[]; need: string[] }): Record<string, string> =>
  ({ ...(e.sub ? { sub: e.sub } : {}), ...(e.f.length ? { f: e.f.join(",") } : {}), ...(e.pais.length ? { pais: e.pais.join(",") } : {}), ...(e.tipo.length ? { tipo: e.tipo.join(",") } : {}), ...(e.need.length ? { need: e.need.join(",") } : {}) });

type Col = { sql: string; param?: unknown };
/* Cuenta, en UNA consulta, cuántos negocios de la categoría cumplen cada columna, con las condiciones de `e` (menos las del grupo que se cuenta). */
async function contar(punto: Punto, cat: string, P: Pagina, e: EstadoComida, sin: "pais" | "tipo" | "lugar" | "entrega" | "ahora" | "dieta" | "envio" | "ninguno" | "todo", cols: Col[]): Promise<{ total: number; n: number[] }> {
  if (!cols.length) return { total: 0, n: [] };
  const quitar = (k: string) => (sin === "entrega" && grupoDe(k) === "entrega") || (sin === "ahora" && grupoDe(k) === "ahora") || ((sin === "lugar" || sin === "dieta" || sin === "envio") && grupoDe(k) === sin);
  const est: EstadoComida = sin === "todo" ? { sub: null, filtros: [], pais: [], tipo: [], famSubs: [] }
    : { sub: e.sub, filtros: e.filtros.filter((k) => !quitar(k)), pais: sin === "pais" ? [] : e.pais, tipo: sin === "tipo" ? [] : e.tipo, famSubs: e.famSubs };
  const params: unknown[] = [punto.ciudad, cat];
  const extra = condiciones({ sub: est.sub, filtros: est.filtros, ...pedidoGrupos(P, est) }, params);
  const sel = cols.map((c, i) => {
    let sql = c.sql;
    if (c.param !== undefined) { params.push(c.param); sql = sql.replaceAll("$?", `$${params.length}`); }
    return `count(*) filter (where ${sql})::int as c${i}`;
  });
  // nosemgrep: tolatino-sql-con-texto-interpolado — condiciones() y las columnas solo ponen $n; CTE validado; ninguna columna lleva texto de la persona
  const r = await db().query<Record<string, number>>(`${CTE(punto)} select count(*)::int as total, ${unaVez(sel.join(", "))} ${DESDE_CONTAR} and b.category_id = $2${unaVez(extra)}`, params);
  const f = r.rows[0] ?? {};
  return { total: Number(f.total ?? 0), n: cols.map((_, i) => Number(f[`c${i}`] ?? 0)) };
}

export async function contadoresComida(punto: Punto, cat: string, P: Pagina, e: EstadoComida, fams: FamiliaComida[]): Promise<Contadores> {
  const paises = (P.rows.find((r) => r.key === "pais")?.items ?? []).filter((x) => x.match?.subs?.length);
  const platos = P.chapters.find((g) => g.key === "platos")?.items ?? [];
  const porSubs = (xs: { match: Regla | null }[]): Col[] => xs.map((x) => ({ sql: TIENE_SUB_A_LA_VISTA("b", "$?"), param: x.match?.subs ?? [] }));
  const lugarCols: Col[] = LUGARES.map((l) => ({ sql: `(${LUGAR_SQL("b")}) = '${l}'` }));
  const antCols: Col[] = ANTOJOS.map((a) => ({ sql: TIENE_SUB_A_LA_VISTA("b", "$?"), param: reglaAntojo(P, a.id)?.subs ?? [] }));
  const puestas = e.filtros.flatMap((k) => claveDieta(k) ?? []);
  const dietas = FILTROS_DIETA.flatMap((x) => { const d = declarado([...new Set([...puestas, x.id])]); return d ? [{ id: x.id, d }] : []; });
  const [tot, sinPais, sinTipo, sinLugar, sinEntrega, sinAhora, sinDieta, sinEnvio] = await Promise.all([
    // Sin ningún filtro: el total, los abiertos, y los mosaicos de las pestañas.
    contar(punto, cat, P, e, "todo", [{ sql: "negocio_abierto(b.id, t.t)" }, ...antCols, ...porSubs(paises), ...lugarCols, ...porSubs(platos), ...fams.map((x) => ({ sql: TIENE_SUB_A_LA_VISTA("b", "$?"), param: x.subs }))]),
    contar(punto, cat, P, e, "pais", porSubs(paises)),
    contar(punto, cat, P, e, "tipo", porSubs(platos)),
    contar(punto, cat, P, e, "lugar", lugarCols),
    contar(punto, cat, P, e, "entrega", ENTREGA.map((k) => ({ sql: CON_FILTRO("b", "@>", "array[$?]"), param: k }))),
    contar(punto, cat, P, e, "ahora", [
      { sql: "negocio_abierto(b.id, t.t)" },
      { sql: `s.plan = 'pro' and exists (select 1 from business_posts p where ${OFERTA_VIVA("p", "b.id")})` },
      { sql: "s.verified" },
      { sql: "b.filter_values @> array['noche']::text[]" },
    ]),
    contar(punto, cat, P, e, "dieta", dietas.map((x) => ({ sql: CON_PLATO_DECLARADO("$?"), param: JSON.stringify(x.d) }))),
    contar(punto, cat, P, e, "envio", ENVIO.map((k) => ({ sql: CON_ENVIO(k) }))),
  ]);
  const mapa = <T extends { key?: string; id?: string }>(xs: T[], n: number[], desde = 0) => Object.fromEntries(xs.map((x, i) => [x.key ?? x.id ?? String(i), n[desde + i] ?? 0]));
  return {
    total: tot.total, abiertos: tot.n[0] ?? 0,
    antojo: mapa(ANTOJOS, tot.n, 1), paisTotal: mapa(paises, tot.n, 1 + ANTOJOS.length),
    lugarTotal: Object.fromEntries(LUGARES.map((l, i) => [l, tot.n[1 + ANTOJOS.length + paises.length + i] ?? 0])),
    tipoTotal: mapa(platos, tot.n, 1 + ANTOJOS.length + paises.length + LUGARES.length),
    famTotal: mapa(fams, tot.n, 1 + ANTOJOS.length + paises.length + LUGARES.length + platos.length),
    pais: mapa(paises, sinPais.n), tipo: mapa(platos, sinTipo.n),
    lugar: Object.fromEntries(LUGARES.map((l, i) => [l, sinLugar.n[i] ?? 0])),
    entrega: Object.fromEntries(ENTREGA.map((k, i) => [k, sinEntrega.n[i] ?? 0])),
    ahora: Object.fromEntries(AHORA.map((k, i) => [k, sinAhora.n[i] ?? 0])),
    dieta: Object.fromEntries(dietas.map((x, i) => [PREFIJO_DIETA + x.id, sinDieta.n[i] ?? 0])), envio: Object.fromEntries(ENVIO.map((k, i) => [k, sinEnvio.n[i] ?? 0])),
  };
}

/* Lo de la tarjeta que sale de delivery_settings, en UNA consulta para los negocios de la página: «Entrega hoy», «Recoge en N min», «$N envío».
   Solo cuenta lo que el negocio configuró (el mismo interruptor que da los filtros Delivery y Pickup). */
export type Entrega = { delivery: boolean; pickup: boolean; prepMin: number; feeCents: number };
export async function entregasDe(ids: string[]): Promise<Map<string, Entrega>> {
  if (!ids.length) return new Map();
  const r = await db().query<{ business_id: string; delivery: boolean; pickup: boolean; prep_min: number; fee_cents: number }>(
    `select business_id, delivery, pickup, prep_min, fee_cents from delivery_settings where business_id = any($1::text[])`, [ids]);
  return new Map(r.rows.map((x) => [x.business_id, { delivery: x.delivery, pickup: x.pickup, prepMin: Number(x.prep_min), feeCents: Number(x.fee_cents) }]));
}
