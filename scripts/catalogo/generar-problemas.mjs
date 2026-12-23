#!/usr/bin/env node
/* Hogar H-2, pieza 6 (docs/diseno/plan/hogar-2.md) · De packages/taxonomy/problemas-hogar.json sale la migración con «del problema al oficio»: las palabras de cada idea
   (search_problem_words) y las combinaciones de ideas con su oficio (search_problems). Las lee apps/web/lib/buscar-problema.ts. Determinista y sin red. Valida antes de
   escribir: palabras [a-z0-9] de 2 a 20 letras, ideas que existen y se usan, oficios de la semilla (categorias.json), peligro y urgencia de su lista cerrada.
   Una combinación repetida se queda con la primera regla (el orden del archivo es la prioridad). La migración servida no se edita: un cambio sube «version» y sale otra, que
   además apaga (active = false) lo que ya no está en la lista.
   Uso: node scripts/catalogo/generar-problemas.mjs <NNNN>       escribe NNNN_problema_al_oficio_v<version>.sql
        node scripts/catalogo/generar-problemas.mjs --revisar     valida y compara con la migración de esa versión (sale con 1 si no es igual) */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", ".."), DM = join(RAIZ, "packages/db/migrations");
const CAT = "NEG-HOGAR", TEMA = "otro_tema", NEUTRA = "neutra", PELIGROS = ["gas", "chispas", "humo", "monoxido"], URGENCIAS = ["e:fuga", "e:calef", "e:luz", "e:tapado", "e:cerrado", "e:tormenta"];
const P = JSON.parse(readFileSync(join(RAIZ, "packages/taxonomy/problemas-hogar.json"), "utf8"));
const cat = JSON.parse(readFileSync(join(RAIZ, "packages/taxonomy/categorias.json"), "utf8"));
const errores = [], mal = (m) => errores.push(m);
const texto = JSON.stringify(cat);

const palabras = [], usadas = new Set([TEMA, NEUTRA]);
for (const [c, lista] of Object.entries(P.conceptos)) {
  if (!/^[a-z_]{2,20}$/.test(c)) mal(`idea «${c}»: nombre inválido`);
  for (const w of new Set(lista.split(" "))) { if (!/^[a-z0-9]{2,20}$/.test(w)) mal(`idea «${c}»: la palabra «${w}» va sin acentos, en minúsculas y de 2 a 20 letras`); palabras.push([w, c]); }
}
/* «falla» (frases) se abre en sus formas; «a+b» une ideas. */
const formas = (x) => (P.frases[x] ? P.frases[x].map((f) => f.split("+")) : [x.split("+")]);
const filas = new Map(); let repetidas = 0;
P.reglas.forEach((r, i) => {
  const n = `regla ${i + 1} (${r.cosas?.[0]} → ${r.oficio ?? r.peligro})`, id = (s) => `${CAT}-${s}`;
  for (const k of Object.keys(r)) if (!["oficio", "tambien", "cosas", "pasa", "salvo", "sola", "peligro", "urgencia"].includes(k)) mal(`${n}: clave desconocida «${k}»`);
  if (!r.cosas?.length || (!r.oficio && !r.peligro)) mal(`${n}: faltan las cosas o el oficio`);
  if (r.peligro && !PELIGROS.includes(r.peligro)) mal(`${n}: peligro «${r.peligro}»`);
  if (r.urgencia && (!r.peligro || !URGENCIAS.includes(r.urgencia))) mal(`${n}: urgencia «${r.urgencia}»`);
  const oficios = [r.oficio, ...(r.tambien ?? [])].filter(Boolean).map(id);
  if (new Set(oficios).size !== oficios.length) mal(`${n}: oficio repetido`);
  for (const o of oficios) if (!texto.includes(`"${o}"`)) mal(`${n}: ${o} no está en la semilla`);
  for (const c of [...(r.salvo ?? [])]) { if (!P.conceptos[c]) mal(`${n}: la idea «${c}» no existe`); usadas.add(c); }
  for (const a of r.cosas ?? []) for (const x of formas(a)) for (const b of r.pasa ?? [""]) for (const y of b ? formas(b) : [[]]) {
    const ideas = [...new Set([...x, ...y])].sort();
    for (const c of ideas) { if (!P.conceptos[c]) mal(`${n}: la idea «${c}» no existe`); usadas.add(c); }
    if (ideas.includes(TEMA) || ideas.includes(NEUTRA) || (r.salvo ?? []).some((c) => ideas.includes(c))) mal(`${n}: pide y excluye lo mismo`);
    const key = ideas.join("+");
    if (filas.has(key)) { repetidas++; continue; }
    filas.set(key, { key, ideas, oficios, peligro: r.peligro ?? null, urgencia: r.urgencia ?? null, sola: !!r.sola, salvo: [TEMA, ...(r.salvo ?? [])].sort(), sort: i + 1 });
  }
});
for (const c of Object.keys(P.conceptos)) if (!usadas.has(c)) mal(`la idea «${c}» no la usa ninguna regla`);
if (errores.length) { console.error(errores.join("\n")); process.exit(1); }

const q = (s) => (s == null ? "null" : `'${String(s).replace(/'/g, "''")}'`), arr = (a) => (a.length ? `array[${a.map(q).join(", ")}]::text[]` : `'{}'::text[]`);
const R = [...filas.values()];
const sql = (archivo) => `-- ${archivo} · Del problema al oficio (Hogar H-2, pieza 6; docs/diseno/plan/hogar-2.md), versión ${P.version}: ${palabras.length} palabras y ${R.length} combinaciones.
-- GENERADO por scripts/catalogo/generar-problemas.mjs desde packages/taxonomy/problemas-hogar.json. No editar a mano (una migración servida no se edita).
--   · search_problem_words: cada palabra (sin acentos, ES y EN) con la idea que dice. search_problems: qué ideas juntas llevan a qué oficio (y a cuáles más, en orden), si es un
--     peligro (primero el 911) y con qué urgencia. Buscar las lee con sus índices (lib/buscar-problema.ts); un oficio apagado o con control no sale, lo decide esa consulta.
--   · Lo que alguien apagó a mano (active = false) se queda apagado.
-- compatible: dos tablas nuevas que la app anterior no lee.
-- Vuelta atrás: la app anterior no las usa; para apagarlo sin volver atrás, active = false.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists search_problem_words (
  word    text not null check (word ~ '^[a-z0-9]{2,20}$'),
  concept text not null check (concept ~ '^[a-z_]{2,20}$'),
  active  boolean not null default true,
  primary key (word, concept)
);
create index if not exists search_problem_words_trgm on search_problem_words using gin (word gin_trgm_ops);

create table if not exists search_problems (
  key            text primary key,
  concepts       text[] not null check (cardinality(concepts) between 1 and 8),
  unless         text[] not null default '{}',
  alone          boolean not null default false,
  subcategory_id text references subcategories (id),
  also           text[] not null default '{}',
  danger         text check (danger in ('gas', 'chispas', 'humo', 'monoxido')),
  emergency      text check (emergency ~ '^e:[a-z]{2,12}$'),
  sort           smallint not null default 0,
  active         boolean not null default true,
  updated_at     timestamptz not null default now(),
  constraint search_problems_lleva check (subcategory_id is not null or danger is not null)
);
create index if not exists search_problems_concepts_gin on search_problems using gin (concepts);

-- La subcategoría que hoy hace ese trabajo: si la fusionaron en otra, la que quedó (también en cadena).
create or replace function subcategoria_de_hoy(p_id text) returns text language sql stable set search_path = public, pg_temp as $$
  with recursive f as (select id, merged_into, 1 as n from subcategories where id = p_id
    union all select s.id, s.merged_into, f.n + 1 from f join subcategories s on s.id = f.merged_into where f.n < 10)
  select id from f where merged_into is null limit 1 $$;

insert into search_problem_words (word, concept) values
${palabras.reduce((L, [w, c], i) => { if (i % 8 === 0) L.push([]); L.at(-1).push(`(${q(w)}, ${q(c)})`); return L; }, []).map((l) => `  ${l.join(", ")}`).join(",\n")}
on conflict (word, concept) do nothing;

insert into search_problems (key, concepts, unless, alone, subcategory_id, also, danger, emergency, sort)
select v.key, v.concepts, v.unless, v.alone, s.id, v.also, v.danger, v.emergency, v.sort from (values
${R.map((r) => `  (${q(r.key)}, ${arr(r.ideas)}, ${arr(r.salvo)}, ${r.sola}, ${q(r.oficios[0])}, ${arr(r.oficios.slice(1))}, ${q(r.peligro)}, ${q(r.urgencia)}, ${r.sort})`).join(",\n")}
) v (key, concepts, unless, alone, sub, also, danger, emergency, sort)
  left join subcategories s on s.id = v.sub
 where s.id is not null or v.danger is not null
on conflict (key) do update set concepts = excluded.concepts, unless = excluded.unless, alone = excluded.alone, subcategory_id = excluded.subcategory_id, also = excluded.also,
  danger = excluded.danger, emergency = excluded.emergency, sort = excluded.sort, updated_at = now()
 where (search_problems.unless, search_problems.alone, search_problems.subcategory_id, search_problems.also, search_problems.danger, search_problems.emergency, search_problems.sort)
       is distinct from (excluded.unless, excluded.alone, excluded.subcategory_id, excluded.also, excluded.danger, excluded.emergency, excluded.sort);
${P.version > 1 ? `
-- Lo que ya no está en la lista.
update search_problems set active = false, updated_at = now() where active and key <> all (${arr(R.map((r) => r.key))});
update search_problem_words set active = false where active and word || ':' || concept <> all (${arr(palabras.map((x) => x.join(":")))});
` : ""}
select tolatino_privilegios();
commit;
`;
const YA = readdirSync(DM).find((f) => f.endsWith(`_problema_al_oficio_v${P.version}.sql`));
if (process.argv.includes("--revisar")) {
  if (!YA || readFileSync(join(DM, YA), "utf8") !== sql(YA.slice(0, 4))) { console.error(`${YA ?? "no hay migración"}: no es lo que sale de problemas-hogar.json (versión ${P.version})`); process.exit(1); }
  console.log(`${YA}: al día (${palabras.length} palabras, ${R.length} combinaciones)`);
} else {
  const n = process.argv[2];
  if (!/^\d{4}$/.test(n ?? "")) { console.error("Uso: generar-problemas.mjs <NNNN> | --revisar"); process.exit(1); }
  const f = `${n}_problema_al_oficio_v${P.version}.sql`;
  if (existsSync(join(DM, f)) && !process.argv.includes("--otra-vez")) { console.error(`${f} ya existe: si ya se sirvió, sube «version»; si no, --otra-vez`); process.exit(1); }
  writeFileSync(join(DM, f), sql(n));
  console.log(`${f}: ${palabras.length} palabras, ${R.length} combinaciones (${repetidas} repetidas)`);
}
