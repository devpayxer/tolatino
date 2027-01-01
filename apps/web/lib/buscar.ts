import "server-only";
import { SUBS_A_LA_VISTA, TIENE_SUB_A_LA_VISTA, DOC_A_LA_VISTA, CON_FILTRO } from "./visible-publico";
import { cacheConAviso } from "./cache-aviso";
import { db } from "./db";
import { CTE, COLUMNAS, DESDE, FOTOS, conFotos, POR_PAGINA, type ConFotosJ, type Resultado } from "./categoria";
import type { Punto } from "./punto";
import { slugCat } from "./directorio";
import type { Lang } from "./idioma";
import DATOS from "./busqueda-datos.json";
import { NEGOCIOS_POR_PLATO, soloNombre } from "./buscar-platos";

/* Motor de Buscar (APP-BUSCAR), en el servidor. Es el del prototipo (search-engine.js) llevado a Postgres:
   1) entender: frases → «intenciones» (abierto ahora, con delivery, que acepte Medicaid…), palabras sin las vacías,
      plural → singular y sinónimos (tabla `synonyms`, editable por el admin);
   2) tolerar errores: cada palabra de 5+ letras que no existe se corrige con el vocabulario (trigramas);
   3) buscar: cada palabra (o su sinónimo) tiene que aparecer en el documento del negocio (nombre > subcategoría y
      categoría > sobre nosotros > tarjeta); si nada encaja con todas, se muestran los que encajan con alguna («parcial»).
   El servidor decide todo; la pantalla solo pinta. */

export const N = (s: string) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const W = (n: string) => n.split(/[^a-z0-9]+/).filter(Boolean);
const STOP = new Set<string>(DATOS.vacias);
const INT = new Map(DATOS.intenciones.map((i) => [i.key, i]));
const stem = (w: string) => (w.length > 5 && w.endsWith("es") ? w.slice(0, -2) : w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);

type Dic = { syn: Map<string, string[]>; frases: [string, string][]; intenciones: [string, string][] };
/* Sinónimos, frases e intenciones activos (60 s en memoria: cambian solo cuando el admin los edita). */
const DICCIONARIO = cacheConAviso({ ttlMs: 60_000, cargar: async (): Promise<Dic> => {
  const r = await db().query<{ term: string; kind: string; target: string }>(
    `select lower(term) as term, target_kind as kind, lower(target) as target from synonyms where active and target_kind in ('query', 'filter')`);
  const syn = new Map<string, string[]>(), frases: [string, string][] = [], intenciones: [string, string][] = [];
  // Solo letras, números y espacios: lo que guarde el admin nunca puede romper la consulta de texto.
  const limpio = (v: string) => N(v).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  for (const x of r.rows) {
    const t = limpio(x.term);
    if (!t) continue;
    if (x.kind === "filter") intenciones.push([t, x.target]);
    else if (t.includes(" ")) frases.push([t, limpio(x.target)]);
    else if (limpio(x.target)) syn.set(t, [...(syn.get(t) ?? []), limpio(x.target)]);
  }
  intenciones.sort((a, b) => b[0].length - a[0].length);
  return { syn, frases, intenciones };
} });
const diccionario = (): Promise<Dic> => DICCIONARIO.leer();

export type Grupo = { w: string; a: string[]; corregida?: string };
export type Entendido = { intenciones: { k: string; frase: string; label: { es: string; en: string }; tipo: string }[]; grupos: Grupo[]; palabras: string[] };

/* Entender la búsqueda. `vivo` = mientras se escribe: la última palabra cuenta como prefijo. */
export async function entender(q: string, vivo = false, o: { corregir?: boolean } = {}): Promise<Entendido> {
  const D = await diccionario();
  let n = ` ${N(q).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim()} `;
  for (const [a, b] of D.frases) n = n.split(` ${a} `).join(` ${b} `);
  const intenciones: Entendido["intenciones"] = [];
  for (const [frase, k] of D.intenciones) {
    const pat = ` ${frase} `;
    let i = n.indexOf(pat);
    while (i >= 0) {
      const it = INT.get(k);
      if (it && !intenciones.some((x) => x.k === k)) intenciones.push({ k, frase, label: it.label, tipo: it.tipo });
      n = n.slice(0, i + 1) + n.slice(i + pat.length);
      i = n.indexOf(pat);
    }
  }
  const palabras = W(n).filter((w) => !STOP.has(w)).slice(0, 8);
  const grupos: Grupo[] = palabras.map((w) => {
    const s = stem(w), a = s !== w ? [w, s] : [w];
    for (const x of D.syn.get(w) ?? D.syn.get(s) ?? []) if (!a.includes(x)) a.push(x);
    return { w, a };
  });
  // Errores de escritura: palabra de 4+ letras que no es prefijo de nada del vocabulario → la más parecida. 9t · El vocabulario suma los platos y
  // servicios (search_vocab_platos, 0180): «mofngo» → mofongo. 24 nov (pedido del fundador: «como Amazon o DoorDash»): además del parecido por
  // trigramas, la distancia de edición (una letra de más, de menos o cambiada; dos en palabras de 6+), así «aroz» → arroz, «pizaa» → pizza,
  // «empanda» → empanada. Gana la de menos cambios y, entre iguales, la más parecida. Guardián buscarEntiendeFaltas.
  const dudosas = grupos.filter((g) => g.w.length >= 4);
  if (dudosas.length) {
    const r = await db().query<{ w: string; pre: string | null; fix: string | null }>(
      `select w, coalesce((select word from search_vocab v where v.word like w || '%' limit 1), (select word from search_vocab_platos v where v.word like w || '%' limit 1)) as pre,
              (select word from (select word from search_vocab union select word from search_vocab_platos) v
                where char_length(v.word) between char_length(w) - 2 and char_length(w) + 2
                  and (similarity(v.word, w) >= 0.4 or levenshtein_less_equal(v.word, w, 2) <= case when char_length(w) <= 5 then 1 else 2 end)
                order by levenshtein_less_equal(v.word, w, 3), similarity(v.word, w) desc, v.word limit 1) as fix
         from unnest($1::text[]) w`, [dudosas.map((g) => g.w)]);
    for (const x of r.rows) {
      const g = grupos.find((y) => y.w === x.w);
      if (g && !x.pre && x.fix && !g.a.includes(x.fix)) { g.corregida = x.fix; if (o.corregir !== false) g.a.push(x.fix); }
    }
  }
  return { intenciones, grupos, palabras };
}

/* 24 nov · La misma búsqueda con las faltas corregidas («aroz» → arroz): la página de resultados la usa solo si ni la palabra exacta ni completarla
   trajeron nada (una palabra a medias como «arro» no se «corrige» a «arco» antes de completarse a arroz). */
export const conCorrecciones = (E: Entendido): Entendido => ({ ...E, grupos: E.grupos.map((g) => (g.corregida && !g.a.includes(g.corregida) ? { ...g, a: [...g.a, g.corregida] } : g)) });

/* Una palabra → término de tsquery (todo ya viene normalizado a [a-z0-9]). */
const termino = (a: string, prefijo: boolean) => {
  const t = a.split(" ").filter(Boolean);
  if (t.length > 1) return `(${t.map((x, i) => (i === t.length - 1 ? `${x}:*` : x)).join(" <-> ")})`;
  if (a.length <= 2) return a;
  return prefijo || a.length >= 5 ? `${a}:*` : `(${a} | ${a}s | ${a}es)`;
};
export const tsq = (grupos: Grupo[], y: boolean, vivo = false) =>
  grupos.map((g, i) => `(${g.a.map((a) => termino(a, vivo && i === grupos.length - 1)).join(" | ")})`).join(y ? " & " : " | ");

/* 23 dic (BUS-3) · La dirección va en el documento con su propio peso (D, 1120: solo ella). «church» son las iglesias, no los 80 negocios de Church St: primero se
   busca SIN la dirección (pesos A, B y C) y solo si nada encaja se mira también la calle, así «wyoming» sigue encontrando lo de Wyoming St. */
export const sinDireccion = (q: string) => q.replace(/([a-z0-9]+)(:\*)?/g, (_m, w: string, p?: string) => `${w}:${p ? "*" : ""}ABC`);

/* Intenciones que filtran negocios (prototipo BZ). */
const FILTRO: Record<string, string> = {
  open: `negocio_abierto(b.id, t.t)`,
  near: `(b.geo_publico is not null and st_dwithin(b.geo_publico, c.center, 1609.34))`,
  ver: `s.verified`,
  dlv: `b.filter_values && array['delivery','envio']`,
  pk: `b.filter_values @> array['pickup']`,
  walk: `b.filter_values && array['walkin','walk']`,
  casa: `(${CON_FILTRO("b", "&&", "array['domicilio']")} or b.works_from_home)`,
  h24: `b.filter_values && array['h24','24h']`,
  // 31 dic · Los accesos «Con cita en línea» y «Pago en línea» de Negocios (app nueva).
  cita: CON_FILTRO("b", "@>", "array['cita']"),
  online: CON_FILTRO("b", "@>", "array['online']"),
  // «Habla español»: solo filtra en categorías donde algún negocio lo marca (en las demás, todos lo hablan).
  esp: `(b.filter_values && array['esp','medesp'] or not exists (select 1 from businesses x where x.category_id = b.category_id and x.filter_values && array['esp','medesp']))`,
  medicaid: `b.filter_values @> array['medicaid']`,
  medicare: `b.filter_values @> array['medicare']`,
  chip: `b.filter_values @> array['chip']`,
  ebt: `b.filter_values @> array['ebt']`,
  sinseg: `b.filter_values && array['sinseguro','escala']`,
  sinssn: CON_FILTRO("b", "&&", "array['sinssn','itin']"),
  free: CON_FILTRO("b", "&&", "array['gratis','sincover','gratis1','diagfree','presfree']"),
};

export type Opciones = { punto: Punto; cat?: string | null; quitar?: string[]; orden?: "rel" | "near" | "best"; pagina?: number; limite?: number; vivo?: boolean;
  /* H-2 · El oficio del problema (lib/buscar-problema.ts): además de lo que encaja por texto, los negocios que lo tienen; y nunca «lo que más se parece». */
  oficio?: string | null };
export type Hallado = Resultado & { score: number };

/* Negocios que encajan. Pro primero; dentro, por puntaje (o distancia / calificación). */
export async function negocios(E: Entendido, o: Opciones): Promise<{ items: Hallado[]; total: number; parcial: boolean }> {
  const filtros = E.intenciones.filter((i) => FILTRO[i.k] && !(o.quitar ?? []).includes(i.k)).map((i) => FILTRO[i.k]!);
  const orden = o.orden ?? (E.intenciones.some((i) => i.k === "best") ? "best" : "rel");
  const ord = orden === "near" ? "mi asc nulls last" : orden === "best" ? "(case when reviews >= 5 then rating else 0 end) desc, reviews desc" : "score_q desc";
  // 9t · Entran al texto de la consulta (limit/offset): siempre enteros acotados aquí, venga de donde venga la llamada.
  const limite = Math.max(1, Math.min(50, Math.trunc(Number(o.limite ?? POR_PAGINA)) || POR_PAGINA)), off = Math.max(0, Math.min(Math.trunc(Number(o.pagina ?? 0)) || 0, 99)) * limite;
  const correr = async (y: boolean, calle = false, desde = off) => {
    const params: unknown[] = [o.punto.ciudad];
    const add = (v: unknown) => { params.push(v); return `$${params.length}`; };
    const conTexto = E.grupos.length > 0;
    const q = conTexto ? add(calle ? tsq(E.grupos, y, o.vivo) : sinDireccion(tsq(E.grupos, y, o.vivo))) : null;
    // 9t-2 · Por lo que vende cuenta su NOMBRE (prototipo: el negocio encaja por el nombre del plato, no por su descripción).
    const qn = conTexto ? add(soloNombre(tsq(E.grupos, y, o.vivo))) : null;
    const pre = conTexto ? add(`${E.grupos[0]!.w}%`) : null;
    const ofi = o.oficio ? add(o.oficio) : null;
    // 9t-2 · Un negocio encaja por su documento o por algo que su ficha muestra (pp: NEGOCIOS_POR_PLATO, la regla de Buscar › Platos y servicios).
    // El oficio se mira por lo que se enseña, y basta con él: quien lo tiene no necesita además que el texto encaje.
    const porOficio = ofi ? [TIENE_SUB_A_LA_VISTA("b", `array[${ofi}]`)] : [];
    const encaja = [...(q ? [`(b.search_doc @@ to_tsquery('simple', ${q}) or b.id in (select id from pp))`] : []), ...porOficio];
    const aLaVista = [...(q ? [`${DOC_A_LA_VISTA("b")} @@ to_tsquery('simple', ${q})`, "b.id in (select id from pp)"] : []), ...porOficio];
    const w = [...filtros, ...(o.cat ? [`b.category_id = ${add(o.cat)}`] : []), ...(encaja.length ? [`(${encaja.join(" or ")})`, `(${aLaVista.join(" or ")})`] : [])];
    const score = q
      ? `ts_rank('{0.15, 0.3, 0.7, 1.0}', ${DOC_A_LA_VISTA("b")}, to_tsquery('simple', ${q}), 1) * 100 + (case when lower(unaccent(b.name)) like ${pre} then 3 else 0 end) + (case when negocio_abierto(b.id, t.t) then 0.5 else 0 end)
         + (case when b.id in (select id from pp) then 2 else 0 end)`
      : `1 + (case when negocio_abierto(b.id, t.t) then 0.5 else 0 end)`;
    const r = await db().query<Hallado & ConFotosJ & { total: string; score_q: number }>(
      // nosemgrep: tolatino-sql-con-texto-interpolado — filtros de FILTRO (mapa fijo), add() devuelve $n (también qn de NEGOCIOS_POR_PLATO, fijo), orden por comparación, límite y página enteros acotados
      `${CTE(o.punto)},${qn ? ` pp as (${NEGOCIOS_POR_PLATO(qn)}),` : ""} base as (select ${COLUMNAS}, ${score} as score_q ${DESDE}${w.length ? " and " + w.join(" and ") : ""})
       select base.*, count(*) over () as total, ${FOTOS("base")} from base
        order by pro desc, ${ord}, id limit ${limite} offset ${desde}`, params);
    return { items: r.rows.map(({ total: _t, score_q, ...x }) => conFotos({ ...x, score: Number(score_q) }) as Hallado), total: Number(r.rows[0]?.total ?? 0) };
  };
  if (!E.grupos.length && !filtros.length && !o.oficio) return { items: [], total: 0, parcial: false };
  let a = await correr(true);
  // La calle, solo si nada más encaja. En una página que no es la primera, vacío puede ser «ya no hay más»: lo decide la primera.
  if (!a.total && E.grupos.length && (off === 0 || !(await correr(true, false, 0)).total)) a = await correr(true, true);
  if (a.total || E.grupos.length < 2 || o.oficio) return { ...a, parcial: false };
  const b = await correr(false);
  return { ...b, total: Math.min(b.total, 20), parcial: b.total > 0 };
}

/* ¿Encaja la palabra con un texto? 2 = sí, 1 = casi (un error de letra), 0 = no (prototipo m()). */
// A un error de letra o menos (una de más, de menos o cambiada): distancia de edición ≤ 1. Se mira de una pasada, sin armar la
// tabla entera: con cientos de subcategorías, la tabla costaba ~0,2 s de procesador en cada búsqueda.
export const aUnaLetra = (a: string, b: string) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const de = a.length >= b.length ? 1 : 0, otro = b.length >= a.length ? 1 : 0;
  return a.slice(i + de) === b.slice(i + otro);
};
export function encaja(g: Grupo, texto: string, vivo = false): 0 | 1 | 2 {
  const n = N(texto), w = W(n);
  if (!w.length) return 0;
  for (const a of g.a) {
    if (a.includes(" ")) { if (` ${n.replace(/[^a-z0-9]+/g, " ")} `.includes(` ${a}`)) return 2; }
    else if (a.length <= 2 ? w.includes(a) : a.length >= 5 || vivo ? w.some((x) => x.startsWith(a)) : w.some((x) => x === a || x === `${a}s` || x === `${a}es`)) return 2;
  }
  const a = g.w;
  if (a.length >= 5 && w.some((x) => x.length >= a.length - 1 && (aUnaLetra(x.slice(0, a.length), a) || aUnaLetra(x, a)))) return 1;
  return 0;
}

/* Resalta la parte que encajó: [antes, resaltado, después] (prototipo hl). */
export function resaltar(orig: string, grupos: Grupo[]): [string, string, string] {
  const n = N(orig);
  let best: [number, number] | null = null;
  for (const g of grupos) for (const a of g.a) {
    let i = -1, from = 0;
    while ((i = n.indexOf(a, from)) >= 0) { if (i === 0 || !/[a-z0-9]/.test(n[i - 1]!)) break; from = i + 1; }
    if (i >= 0 && (!best || a.length > best[1])) best = [i, a.length];
  }
  return best ? [orig.slice(0, best[0]), orig.slice(best[0], best[0] + best[1]), orig.slice(best[0] + best[1])] : [orig, "", ""];
}

export type Sub = { id: string; cat: string; es: string; en: string; n: number; catEs: string; catEn: string; catCorto: string; catCortoEn: string; icon: string; foto: string | null };
let subsCache: { at: number; ciudad: string; subs: Sub[] } | null = null;
/* Subcategorías con cuántos negocios activos tienen en la ciudad (60 s en memoria). 9n · Sin las de una categoría apagada en la ciudad. */
export async function subcategorias(ciudad: string): Promise<Sub[]> {
  if (subsCache && subsCache.ciudad === ciudad && Date.now() - subsCache.at < 60_000) return subsCache.subs;
  const r = await db().query<Sub>(
    `with n as (select unnest(${SUBS_A_LA_VISTA("b")}) as id, count(*)::int as n from businesses b where b.city_id = $1 and b.status = 'active' group by 1)
     select s.id, s.category_id as cat, s.name->>'es' as es, s.name->>'en' as en, coalesce(n.n, 0) as n,
            c.name->>'es' as "catEs", c.name->>'en' as "catEn", c.short->>'es' as "catCorto", c.short->>'en' as "catCortoEn", c.icon,
            (select x.photo from jsonb_to_recordset(c.page->'rows'->0->'items') as x(match jsonb, photo text) where x.match->'subs' ? s.id limit 1) as foto
       from subcategorias_vivas s join categories c on c.id = s.category_id and not ($1 = any(c.off_cities)) left join n on n.id = s.id`, [ciudad]);
  subsCache = { at: Date.now(), ciudad, subs: r.rows };
  return r.rows;
}

/* Subcategorías y categorías que encajan con TODAS las palabras (prototipo: subs, cats, emptySubs). */
export async function sugerirCatalogo(E: Entendido, ciudad: string, cat?: string | null) {
  if (!E.grupos.length) return { subs: [] as (Sub & { score: number })[], vacias: [] as (Sub & { score: number })[], cats: [] as Sub[] };
  const todas = (await subcategorias(ciudad)).filter((s) => !cat || s.cat === cat);
  const subs: (Sub & { score: number })[] = [];
  for (const s of todas) {
    let propias = 0, ok = true, inicio = 0;
    E.grupos.forEach((g, gi) => {
      if (encaja(g, `${s.es} ${s.en}`) === 2) { propias++; if (gi === 0 && g.a.some((a) => N(s.es).startsWith(a))) inicio = 5; }
      else if (!encaja(g, `${s.catEs} ${s.catEn} ${s.catCorto}`)) ok = false;
    });
    if (ok && propias) subs.push({ ...s, score: propias * 10 + inicio + Math.min(s.n, 20) / 10 });
  }
  subs.sort((a, b) => b.score - a.score);
  const catsVistas = new Map<string, Sub>();
  for (const s of todas) if (!catsVistas.has(s.cat)) catsVistas.set(s.cat, s);
  const cats = [...catsVistas.values()].filter((c) => E.grupos.every((g) => encaja(g, `${c.catEs} ${c.catEn} ${c.catCorto} ${c.catCortoEn}`) === 2));
  return { subs: subs.filter((s) => s.n > 0), vacias: subs.filter((s) => s.n === 0), cats };
}

/* Categoría dominante: la que reúne la mitad o más del peso de lo encontrado (para el «Entendimos» y la portada). */
export function dominante(items: Hallado[], subs: { cat: string }[], vacias: { cat: string; score: number }[], cats: { cat: string }[], primeraVaciaGana: boolean) {
  const t: Record<string, number> = {};
  items.slice(0, 12).forEach((x) => { t[x.cat] = (t[x.cat] ?? 0) + x.score; });
  subs.slice(0, 2).forEach((x) => { t[x.cat] = (t[x.cat] ?? 0) + 30; });
  if (primeraVaciaGana && vacias[0]) t[vacias[0].cat] = (t[vacias[0].cat] ?? 0) + 80;
  cats.forEach((c) => { t[c.cat] = (t[c.cat] ?? 0) + 40; });
  const suma = Object.values(t).reduce((a, b) => a + b, 0);
  let dom: string | null = null;
  for (const k of Object.keys(t)) if (t[k]! / suma >= 0.5 && (!dom || t[k]! > t[dom]!)) dom = k;
  return dom;
}

/* Lo más buscado en la ciudad en los últimos 7 días (de búsquedas reales con resultados). */
export async function tendencias(ciudad: string, lang: Lang) {
  const r = await db().query<{ q: string; veces: number; cat: string | null }>(
    `select min(query) as q, count(*)::int as veces, mode() within group (order by understood->>'cat') as cat
       from search_logs where city_id = $1 and at > now() - interval '7 days' and results > 0 and char_length(query) between 2 and 60
      group by lower(unaccent(query)) having count(*) >= 2 order by veces desc limit 8`, [ciudad]);
  const cats = r.rows.length ? (await db().query<{ id: string; c: string }>(`select id, short->>$1 as c from categories`, [lang])).rows : [];
  return r.rows.map((x) => ({ q: x.q, cat: cats.find((c) => c.id === x.cat)?.c ?? null }));
}

/* Registro de la búsqueda (SearchLog): alimenta tendencias y «búsquedas sin oferta» del admin. */
export async function registrar(ciudad: string, userId: string | null, q: string, E: Entendido, cat: string | null, resultados: number) {
  await db().query(
    `insert into search_logs (city_id, user_id, query, understood, results) values ($1, $2, left($3, 120), $4::jsonb, $5)`,
    [ciudad, userId, q, JSON.stringify({ palabras: E.palabras, intenciones: E.intenciones.map((i) => i.k), cat }), resultados]);
}

export const ejemplos = DATOS.ejemplos;
export const slugDe = (cortoEs: string) => slugCat(cortoEs);

/* 9b-3 · El vocabulario de «¿Quisiste decir…?» (search_vocab): el barrido lo refresca si pasó una hora (search_vocab_refreshed_at en
   platform_config), sin bloquear a quien busca. Devuelve true si refrescó. */
export async function vocabularioAlDia(): Promise<boolean> {
  return (await db().query<{ r: boolean }>(`select buscar_al_dia() as r`)).rows[0]?.r ?? false;
}
