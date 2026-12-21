#!/usr/bin/env node
/* 18 dic · Catálogo por subcategoría: de packages/db/catalogo/<rubro>.json sale la migración de contenido (perfiles y servicios sugeridos).
   Determinista y sin red. Valida antes de escribir (falla con el detalle):
     · subcategoría NEG-<CAT>-NN, familia y botón de la lista cerrada (los mismos checks de 0484), formas de cobrar dentro de KINDS.<rubro>
       (apps/web/lib/oficios.ts), «ask» con sus claves y valores cerrados (pq: flota o traslado, 0499), biz_fields y equipo;
     · cada servicio: key único en su subcategoría (^[a-z0-9_]{2,40}$), nombre ES 2–60 y EN ≤ 60, forma de cobrar dentro de los kinds de su
       subcategoría, duración 5–480 o nula, attrs solo con claves de Attrs (oficios.ts), «w» válido y «pm» solo true (0498), máximo 3 preguntas {es, en}.
     · «servicios» es una lista; cada biz_fields es una clave de ESP (apps/web/lib/catalogo-sub-comun.ts); cada subcategoría existe en
       packages/db/seeds/catalogo.sql.
   «coordina»: true = se coordina por teléfono. Sin precio: el precio lo pone el negocio.
   Corregir un texto que ya está servido (un nombre, una descripción, una pregunta) NO se hace aquí: como esta migración solo inserta lo que falta,
   la corrección va como UPDATE en una migración aparte, escrita a mano y con su vuelta atrás.
   La migración se llama NNNN_catalogo_<rubro>_v<version>.sql (NNNN: el siguiente número libre). Una migración servida no se edita: si ya existe
   la de esa versión y el contenido cambió, falla (sube «version» en el JSON: la nueva solo inserta lo que falta, «on conflict … do nothing»).
   Uso: node scripts/catalogo/generar.mjs [auto]        escribe (o confirma) la migración
        node scripts/catalogo/generar.mjs [auto] --revisar  solo valida y compara (sale con 1 si algo no cumple) */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DM = join(RAIZ, "packages/db/migrations");
const args = process.argv.slice(2), revisar = args.includes("--revisar"), rubro = args.find((a) => !a.startsWith("--")) ?? "auto";
if (!/^[a-z]+$/.test(rubro)) throw new Error(`rubro inválido: ${rubro}`);

const FAMILIAS = ["taller", "rapido", "domicilio", "cotiza", "cristales", "estetica", "llantas", "urgencia", "piezas", "flota"];
const CTAS = ["reservar", "cotizar", "pedir", "llamar", "piezas"];
const ASK3 = ["veh", "vin", "fotos", "ubic"], ASKB = ["sintomas", "seguro"], W = ["espera", "deja", "ambos", "dom", "call"];
const PQ = ["flota", "traslado"]; // ask.pq: la misma regla que subcategory_profiles_ask_check (0499)

// La fuente de las formas de cobrar y de las claves de attrs es oficios.ts (lo que limpiarOficio acepta).
const of = readFileSync(join(RAIZ, "apps/web/lib/oficios.ts"), "utf8");
const kindsTxt = new RegExp(`\\b${rubro}: \\[([^\\]]*)\\]`).exec(/export const KINDS[^=]*= \{([\s\S]*?)\n\};/.exec(of)?.[1] ?? "")?.[1];
if (!kindsTxt) throw new Error(`no encuentro KINDS.${rubro} en apps/web/lib/oficios.ts`);
const KINDS = [...kindsTxt.matchAll(/"([a-z]+)"/g)].map((m) => m[1]);
const attrsTxt = /export type Attrs = \{([\s\S]*?)\n\};/.exec(of)?.[1];
if (!attrsTxt) throw new Error("no encuentro el tipo Attrs en apps/web/lib/oficios.ts");
const ATTRS = [...attrsTxt.matchAll(/([a-z]+)\?:/g)].map((m) => m[1]);

// Las claves de los datos del negocio (biz_fields) salen de ESP; las subcategorías, de la semilla del catálogo.
const comun = readFileSync(join(RAIZ, "apps/web/lib/catalogo-sub-comun.ts"), "utf8");
const espTxt = /export const ESP: Record<string, EspClave> = \{([\s\S]*?)\n\};/.exec(comun)?.[1];
if (!espTxt) throw new Error("no encuentro ESP en apps/web/lib/catalogo-sub-comun.ts");
const ESP = [...espTxt.matchAll(/^\s{2}([a-z0-9_]+): \{/gm)].map((m) => m[1]);
const semilla = readFileSync(join(RAIZ, "packages/db/seeds/catalogo.sql"), "utf8");
const SUBS = new Set([...semilla.matchAll(/'(NEG-[A-Z]+-\d{2,3})'/g)].map((m) => m[1]));

const fuente = join(RAIZ, `packages/db/catalogo/${rubro}.json`);
const d = JSON.parse(readFileSync(fuente, "utf8"));
const errores = [];
const mal = (donde, que) => errores.push(`${donde}: ${que}`);
const bi = (v, min, max) => v && typeof v === "object" && typeof v.es === "string" && v.es.trim().length >= min && v.es.length <= max && (v.en === undefined || (typeof v.en === "string" && v.en.length <= max));
const cat = String(d.categoria ?? "");
if (!/^NEG-[A-Z]+$/.test(cat)) mal("categoria", `«${cat}» no es NEG-<CAT>`);
if (!Number.isInteger(d.version) || d.version < 1) mal("version", "entero desde 1");
if (!Array.isArray(d.subcategorias) || !d.subcategorias.length) mal("subcategorias", "vacía");
const vistos = new Set();
for (const s of d.subcategorias ?? []) {
  const id = String(s.id ?? ""), w = id || "(sin id)";
  if (!new RegExp(`^${cat}-\\d{2,3}$`).test(id)) mal(w, `el id no es ${cat}-NN`);
  if (vistos.has(id)) mal(w, "subcategoría repetida");
  if (!SUBS.has(id)) mal(w, "no existe en packages/db/seeds/catalogo.sql");
  vistos.add(id);
  if (!FAMILIAS.includes(s.familia)) mal(w, `familia «${s.familia}» fuera de ${FAMILIAS.join(", ")}`);
  if (!CTAS.includes(s.cta)) mal(w, `cta «${s.cta}» fuera de ${CTAS.join(", ")}`);
  if (!Array.isArray(s.kinds) || !s.kinds.length) mal(w, "kinds vacío");
  for (const k of s.kinds ?? []) if (!KINDS.includes(k)) mal(w, `kind «${k}» fuera de KINDS.${rubro} (${KINDS.join(", ")})`);
  const ask = s.ask ?? {};
  for (const [k, v] of Object.entries(ask)) {
    if (ASK3.includes(k)) { if (!["req", "opt", "no"].includes(v)) mal(w, `ask.${k} = «${v}» (req, opt o no)`); }
    else if (ASKB.includes(k)) { if (typeof v !== "boolean") mal(w, `ask.${k} va true o false`); }
    else if (k === "pq") { if (!PQ.includes(v)) mal(w, `ask.pq = «${v}» (${PQ.join(" o ")})`); }
    else mal(w, `ask.${k}: clave fuera de ${[...ASK3, ...ASKB, "pq"].join(", ")}`);
  }
  if (!Array.isArray(s.biz_fields) || s.biz_fields.length > 20 || s.biz_fields.some((x) => !/^[a-z0-9_]{2,40}$/.test(x))) mal(w, "biz_fields: hasta 20 claves ^[a-z0-9_]{2,40}$");
  else for (const x of s.biz_fields) if (!ESP.includes(x)) mal(w, `biz_fields: «${x}» no es una clave de ESP (${ESP.join(", ")})`);
  if (!Array.isArray(s.servicios)) mal(w, "servicios tiene que ser una lista");
  if (s.equipo != null && !bi(s.equipo, 2, 40)) mal(w, "equipo: {es 2–40, en ≤ 40}");
  const keys = new Set();
  (Array.isArray(s.servicios) ? s.servicios : []).forEach((t, i) => {
    const q = `${w} · servicio ${i + 1} (${t.key ?? "sin key"})`;
    if (!/^[a-z0-9_]{2,40}$/.test(String(t.key ?? ""))) mal(q, "key ^[a-z0-9_]{2,40}$");
    if (keys.has(t.key)) mal(q, "key repetida en la subcategoría");
    keys.add(t.key);
    if (!bi({ es: t.es, en: t.en }, 2, 60)) mal(q, "nombre: es 2–60, en ≤ 60");
    if (t.desc != null && !(typeof t.desc === "object" && (t.desc.es ?? "").length <= 200 && (t.desc.en ?? "").length <= 200)) mal(q, "desc: {es, en} ≤ 200");
    if (!KINDS.includes(t.kind)) mal(q, `kind «${t.kind}» fuera de KINDS.${rubro}`);
    else if (!(s.kinds ?? []).includes(t.kind)) mal(q, `kind «${t.kind}» fuera de los kinds de su subcategoría`);
    if (t.dur != null && !(Number.isInteger(t.dur) && t.dur >= 5 && t.dur <= 480)) mal(q, "dur: 5–480 o null");
    const a = t.attrs ?? {};
    if (typeof a !== "object" || Array.isArray(a)) mal(q, "attrs es un objeto");
    for (const k of Object.keys(a)) if (!ATTRS.includes(k)) mal(q, `attrs.${k}: clave fuera de Attrs (${ATTRS.join(", ")})`);
    if (a.w !== undefined && !W.includes(a.w)) mal(q, `attrs.w «${a.w}» fuera de ${W.join(", ")}`);
    if (a.pm !== undefined && a.pm !== true) mal(q, "attrs.pm solo va true (la regla de service_templates.attrs, 0498)");
    const p = t.preguntas ?? [];
    if (!Array.isArray(p) || p.length > 3) mal(q, "máximo 3 preguntas");
    else p.forEach((x, j) => { if (!bi(x, 2, 200)) mal(`${q} · pregunta ${j + 1}`, "{es 2–200, en ≤ 200}"); });
    if (t.coordina !== undefined && typeof t.coordina !== "boolean") mal(q, "coordina va true o false");
  });
}
if (errores.length) { console.error(`catálogo ${rubro}: ${errores.length} problemas\n  ${errores.join("\n  ")}`); process.exit(1); }

// ── La migración ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const js = (v) => `${lit(JSON.stringify(v))}::jsonb`;
const arr = (a) => `array[${a.map(lit).join(", ")}]::text[]`;
const subs = d.subcategorias, nT = subs.reduce((n, s) => n + s.servicios.length, 0);
let sql = `-- Catálogo ${cat} por subcategoría, versión ${d.version}: ${subs.length} perfiles y ${nT} servicios sugeridos (sin precio).
-- GENERADO por scripts/catalogo/generar.mjs desde packages/db/catalogo/${rubro}.json. No editar a mano (una migración servida no se edita:
-- lo nuevo va en otra versión del JSON).
-- Solo inserta lo que falta («on conflict … do nothing»): lo que el Super Admin cambió o apagó se queda como está.
-- compatible: solo inserta filas en tablas nuevas (0484) que la app anterior no lee.
-- Vuelta atrás: nada que deshacer (la app anterior no lee estas tablas); para retirar un servicio, status 'off'.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

insert into subcategory_profiles (subcategory_id, family, cta, kinds, ask, biz_fields, staff_label) values
${subs.map((s) => `  (${lit(s.id)}, ${lit(s.familia)}, ${lit(s.cta)}, ${arr(s.kinds)}, ${js(s.ask ?? {})}, ${arr(s.biz_fields ?? [])}, ${s.equipo ? js({ es: s.equipo.es, en: s.equipo.en ?? "" }) : "null"})`).join(",\n")}
on conflict (subcategory_id) do nothing;

insert into service_templates (subcategory_id, key, sort, name, descr, svc_kind, duration_min, attrs, questions, coordina) values
${subs.flatMap((s) => s.servicios.map((t, i) => `  (${lit(s.id)}, ${lit(t.key)}, ${i}, ${js({ es: t.es, en: t.en ?? "" })}, ${js(t.desc ?? {})}, ${lit(t.kind)}, ${t.dur ?? "null"}, ${js(t.attrs ?? {})}, ${js(t.preguntas ?? [])}, ${t.coordina === true})`)).join(",\n")}
on conflict (subcategory_id, key) do nothing;

commit;
`;

const nombre = `_catalogo_${rubro}_v${d.version}.sql`;
const ya = readdirSync(DM).find((f) => f.endsWith(nombre));
if (ya) {
  if (readFileSync(join(DM, ya), "utf8") === sql) { console.log(`${ya}: al día (${subs.length} perfiles, ${nT} servicios)`); process.exit(0); }
  console.error(`${ya} ya existe con otro contenido: una migración servida no se edita; sube «version» en packages/db/catalogo/${rubro}.json`);
  process.exit(1);
}
if (revisar) { console.error(`falta la migración de la versión ${d.version} (corre sin --revisar)`); process.exit(1); }
const ult = Math.max(...readdirSync(DM).filter((f) => /^\d{4}_.*\.sql$/.test(f)).map((f) => Number(f.slice(0, 4))));
const f = `${String(ult + 1).padStart(4, "0")}${nombre}`;
if (existsSync(join(DM, f))) throw new Error(`${f} ya existe`);
writeFileSync(join(DM, f), sql);
console.log(`${f}: ${subs.length} perfiles, ${nT} servicios`);
