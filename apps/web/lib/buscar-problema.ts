import "server-only";
import { db } from "./db";
import { N, subcategorias, type Sub } from "./buscar";
import { LINE911 } from "./solicitudes";
import DATOS from "./busqueda-datos.json";

/* Hogar H-2, pieza 6 · Del problema al oficio (como Angi y Thumbtack): «se me tapó el fregadero» llega a Destape de drenajes aunque ningún negocio tenga ese servicio con esas
   palabras. Las palabras y las reglas viven en la base (search_problem_words y search_problems; packages/taxonomy/problemas-hogar.json): cada palabra dice una idea («tapó»,
   «atascado» y «clogged» son la misma) y una combinación de ideas lleva a su oficio. Si se habla de otra cosa (carro, dientes, clases, empleo), no hay problema del hogar.
   Una sola consulta, por índice. Una palabra que no está se entiende con una falta (un cambio hasta 8 letras, dos desde 9) si no es palabra de otra cosa del buscador; sola, sin
   otra idea que la acompañe, tiene que estar bien escrita.
   La base decide qué oficio puede salir: viva, sin control (subcategorias_controladas), con su categoría encendida en la ciudad y con su catálogo encendido. Sin nada que
   decir devuelve null y Buscar es el de siempre. El peligro (gas, chispas, humo, monóxido) sale siempre: el 911 no depende de ningún interruptor. */
export type Peligro = { k: "gas" | "chispas" | "humo" | "monoxido"; linea: { es: string; en: string }; href: string | null };
export type Problema = { oficio: Sub | null; falta: Sub | null; peligro: Peligro | null };

/* El monóxido no huele ni se ve: su línea dice qué se nota. */
export const LINE911_CO = { es: "Si suena la alarma de monóxido, o alguien se marea o le duele la cabeza, sal de la casa y llama al 911.", en: "If the carbon monoxide alarm goes off, or anyone feels dizzy or has a headache, leave the house and call 911." };
/* Palabras que no cuentan para saber si se escribió algo más («hay chispas en la casa»). */
const RELLENO = new Set([...DATOS.vacias, "tengo", "esta", "estan", "muy", "mucho", "mucha", "muchas", "mis", "su", "sus", "there", "have", "got", "it", "its", "help", "ayuda", "urgente"]);
const CASA = "NEG-HOGAR";

/* ¿Manda el problema o la búsqueda de siempre? Si lo escrito ya encuentra entero algo de OTRA categoría («cambio de vidrio» en Auto), se queda como hoy. */
export const mandaProblema = (p: Problema | null, r: { parcial: boolean; items: { cat: string }[] }, platos: { cats: Record<string, number> }) =>
  !!p && !!(p.oficio ?? p.falta) && (r.parcial || r.items.every((x) => x.cat === CASA)) && Object.keys(platos.cats).every((c) => c === CASA);

export async function problema(q: string, ciudad: string, cat?: string | null): Promise<Problema | null> {
  if (cat && cat !== CASA) return null;
  const palabras = [...new Set(N(q).replace(/['’`´]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && w.length <= 20))].slice(0, 24);
  if (!palabras.length) return null;
  const r = await db().query<{ peligro: Peligro["k"] | null; ek: string | null; casa: boolean; oficios: string[] }>(
    `with e as (select w from unnest($1::text[]) w),
     x as (select e.w, z.concept from e join search_problem_words z on z.word = e.w and z.active),
     f as (select z.concept from e
             cross join lateral (select y.word from search_problem_words y
                where y.word % e.w and y.active and char_length(y.word) >= 5 and translate(left(y.word, 1), 'vykz', 'blcs') = translate(left(e.w, 1), 'vykz', 'blcs')
                  and levenshtein_less_equal(y.word, e.w, 2) <= case when char_length(e.w) <= 8 then 1 else 2 end
                order by levenshtein_less_equal(y.word, e.w, 2), similarity(y.word, e.w) desc, y.word limit 1) y
             join search_problem_words z on z.word = y.word and z.active
            where char_length(e.w) >= 5 and not exists (select 1 from x where x.w = e.w) and not exists (select 1 from search_vocab v where v.word = e.w)
              and not exists (select 1 from search_vocab_platos v where v.word = e.w)),
     c as (select coalesce(array_agg(distinct concept), '{}') as a from (select concept from x union all select concept from f) z),
     casa as (select k.id from categories k where k.id = $4 and k.status = 'on' and not ($3 = any (k.off_cities)))
     select p.danger as peligro, p.emergency as ek, exists (select 1 from casa) as casa,
            (select coalesce(array_agg(s.id order by o.n), '{}') from unnest(p.subcategory_id || p.also) with ordinality o(id, n)
               join subcategories s0 on s0.id = o.id
               join subcategorias_vivas s on s.id = coalesce(s0.merged_into, s0.id)
               join categories k on k.id = s.category_id and k.catalog_on and not ($3 = any (k.off_cities))
              where not exists (select 1 from subcategorias_controladas cs where cs.subcategory_id = s.id)) as oficios
       from search_problems p
      where p.active and p.concepts && (select a from c) and p.concepts <@ (select a from c) and not (p.unless && (select a from c))
        and (cardinality(p.concepts) > 1 or p.concepts <@ (select array_agg(concept) from x))
        and (not p.alone or $2::int <= cardinality(p.concepts))
      order by (p.danger is not null) desc, cardinality(p.concepts) desc, p.sort, p.key limit 6`,
    [palabras, palabras.filter((w) => !RELLENO.has(w) || w === "sin").length, ciudad, CASA]);
  const p = r.rows.find((x) => x.peligro), ids = r.rows.find((x) => x.oficios.length)?.oficios ?? [];
  const peligro: Peligro | null = p ? { k: p.peligro!, linea: p.peligro === "monoxido" ? LINE911_CO : LINE911, href: p.casa ? `/emergencia${p.ek ? `?ek=${encodeURIComponent(p.ek)}` : ""}` : null } : null;
  if (!ids.length) return peligro ? { oficio: null, falta: null, peligro } : null;
  // El primero con negocios en la ciudad; si el que toca no tiene, se dice cuál falta.
  const S = await subcategorias(ciudad), L = ids.map((id) => S.find((s) => s.id === id)).filter((s): s is Sub => !!s);
  if (!L.length) return peligro ? { oficio: null, falta: null, peligro } : null;
  const con = L.find((s) => s.n > 0) ?? null;
  return { oficio: con, falta: L[0]!.n > 0 ? null : L[0]!, peligro };
}
