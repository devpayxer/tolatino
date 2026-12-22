#!/usr/bin/env node
/* 21 dic (CA-1b · catálogo abierto, plan del 21 dic, revisión 4, 5 y 13) · El tipo de negocio de hoy, sacado de los 9 mapas por NOMBRE del código
   (proKind por id en Profesionales), para pasarlo a la base (subcategories.business_type, migración 0520) sin cambiar nada de lo que ve la gente.
   Lee los mapas TAL CUAL del código (el árbol de TypeScript, sin copiarlos a mano) y, donde el código exporta su función (kindInmDe, kindFeDe,
   kindAutosDe, kindDepDe, kindNinosDe, proKind), usa la REAL para la referencia; Noche, Transporte y Educación no la exportan: se comprueba que su
   vuelta sigue escrita igual (si cambia, falla) y se repite aquí.
   Escribe:
     · el relleno de la 0520 (entre «tipos:relleno:inicio» y «tipos:relleno:fin»): cada mapa como lista (categoría, clave, tipo, rango) y el tipo por
       defecto de cada categoría; la migración empareja por categoría y nombre (Profesionales, por id) en la base donde corre, para TODAS las filas
       (on, off y merged); lo que no empareja recibe el tipo por defecto con rango 1000;
     · pruebas/catalogo/tipos-referencia.json: el tipo de hoy de cada subcategoría y de cada combinación real de businesses.subcategory_ids de las 9
       categorías (lo que da hoy el código para ese negocio, sin tipo forzado). Se congela: sobrevive al quitar los mapas (CA-3);
     · pruebas/catalogo/tipos-sin-emparejar.json: las subcategorías que no emparejan con ninguna clave (caen al valor por defecto), para revisión.
   Rango (business_type_rank): gana el menor; a igual rango, el primero en el orden del negocio. Los mapas que toman «la primera del negocio» dan 0 a
   toda clave; los que toman «la primera del mapa» (Educación, Deporte, Niños) dan la posición de la clave en el mapa; sin clave, 1000.
   Uso (con la base de pruebas: PRUEBAS_DB_CONT…, como cualquier prueba):
     node scripts/catalogo/tipos.mjs            escribe los tres
     node scripts/catalogo/tipos.mjs --revisar  solo compara (sale con 1 si algo cambió)
   CONGELADO desde CA-3 (22 dic, revisión de CA-3): los 9 mapas que lee ya no están en el código (el tipo sale de la base); el relleno de la 0520 y
   pruebas/catalogo/tipos-referencia.json quedan como los dejó CA-1b (commit 6e2d59a4) y no se regeneran. Para volver a correrlo: un worktree en
   6e2d59a4 (git worktree add <dir> 6e2d59a4) con su base propia. Aquí se niega con ese aviso en vez de romperse a medias. */
const CONGELADO = "scripts/catalogo/tipos.mjs está congelado desde CA-3: los mapas por nombre que lee ya no están en el código (el tipo de negocio sale de la base). "
  + "La 0520 y pruebas/catalogo/tipos-referencia.json quedan como los dejó CA-1b (6e2d59a4); para regenerarlos, córrelo en un worktree en ese commit.";
console.error(`✗ ${CONGELADO}`);
process.exit(2);
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(import.meta.url);
const ts = require(join(RAIZ, "node_modules", "typescript"));
const { cargarApp } = require(join(RAIZ, "pruebas/lib/ts-servidor.cjs"));
const revisar = process.argv.includes("--revisar");
const MIG = join(RAIZ, "packages/db/migrations/0520_tipos_de_negocio.sql");
const REF = join(RAIZ, "pruebas/catalogo/tipos-referencia.json"), SIN = join(RAIZ, "pruebas/catalogo/tipos-sin-emparejar.json");
const SIN_CLAVE = 1000;

/* Los 9 mapas. regla «negocio»: la primera subcategoría del negocio (en su orden) que tenga clave; «mapa»: la primera clave del mapa que el negocio
   tenga. vivas: el código mira solo subcategorias_vivas (todas menos Profesionales, que mira los ids de businesses.subcategory_ids tal cual). */
const MAPAS = [
  { cat: "NEG-PRO", archivo: "apps/web/lib/salud-pro-comun.ts", nombre: "PK", regla: "negocio", por: "id", defecto: "law", fn: "proKind", vivas: false },
  { cat: "NEG-NOCHE", archivo: "apps/web/lib/noche.ts", nombre: "KS", regla: "negocio", por: "nombre", defecto: "bar", vivas: true,
    vuelta: 'for (const n of r.subs) { const m = KS.find((x) => x[0] === n); if (m) return { kind: m[1], forzado: false }; }\n  return { kind: "bar", forzado: false };' },
  { cat: "NEG-INMUEBLE", archivo: "apps/web/lib/inmuebles-comun.ts", nombre: "KS_INM", regla: "negocio", por: "nombre", defecto: "rent", fn: "kindInmDe", vivas: true },
  { cat: "NEG-FE", archivo: "apps/web/lib/fe-comun.ts", nombre: "KS_FE", regla: "negocio", por: "nombre", defecto: "culto", fn: "kindFeDe", vivas: true },
  { cat: "NEG-EDU", archivo: "apps/web/lib/inscripciones-publico.ts", nombre: "KS_EDU", regla: "mapa", por: "nombre", defecto: "curso", vivas: true,
    vuelta: 'if (rubro === "edu") tipo = KS_EDU.find((k) => b.subs.includes(k[0]))?.[1] ?? "curso";' },
  { cat: "NEG-TRANS", archivo: "apps/web/lib/transporte.ts", nombre: "KS", regla: "negocio", por: "nombre", defecto: "taxi", vivas: true,
    vuelta: 'for (const n of r.subs) { const m = KS.find((x) => x[0] === n); if (m) return { kind: m[1], forzado: false }; }\n  return { kind: "taxi", forzado: false };' },
  { cat: "NEG-DEALER", archivo: "apps/web/lib/autos-comun.ts", nombre: "KS_AUTOS", regla: "negocio", por: "nombre", defecto: "lot", fn: "kindAutosDe", vivas: true },
  { cat: "NEG-DEPORTE", archivo: "apps/web/lib/deporte-comun.ts", nombre: "KS_DEP", regla: "mapa", por: "nombre", defecto: "gym", fn: "kindDepDe", vivas: true },
  { cat: "NEG-NINOS", archivo: "apps/web/lib/ninos-comun.ts", nombre: "KS_NINOS", regla: "mapa", por: "nombre", defecto: "clase", fn: "kindNinosDe", vivas: true },
];

// El inicializador de `const <nombre> … = [...]` del archivo, evaluado (son listas de textos y números: nada que ejecutar).
function mapaDe(archivo, nombre) {
  const src = readFileSync(join(RAIZ, archivo), "utf8"), sf = ts.createSourceFile(archivo, src, ts.ScriptTarget.ES2022, true);
  let init = null;
  const ver = (n) => { if (ts.isVariableDeclaration(n) && n.name.getText(sf) === nombre && n.initializer) init = n.initializer; else ts.forEachChild(n, ver); };
  ver(sf);
  if (!init || !ts.isArrayLiteralExpression(init)) throw new Error(`${archivo}: no encuentro la lista ${nombre}`);
  const v = Function(`"use strict"; return (${init.getText(sf)});`)();
  if (!Array.isArray(v) || !v.every((e) => Array.isArray(e))) throw new Error(`${archivo}: ${nombre} no es una lista de pares`);
  return { src, v };
}

for (const m of MAPAS) {
  const { src, v } = mapaDe(m.archivo, m.nombre);
  if (m.vuelta && !src.includes(m.vuelta)) throw new Error(`${m.archivo}: la vuelta del tipo cambió (esperaba «${m.vuelta}»): revisa la regla antes de generar`);
  m.fun = m.fn ? cargarApp(m.archivo)[m.fn] : null;
  if (m.fn && typeof m.fun !== "function") throw new Error(`${m.archivo}: no exporta ${m.fn}`);
  // Las claves: por nombre, [nombre, tipo]; Profesionales, cada id NEG-PRO-NN de los rangos [desde, hasta, tipo] (el primero que lo cubre gana).
  m.claves = [];
  if (m.por === "id") v.forEach(([a, b, t]) => { for (let n = a; n <= b; n++) m.claves.push([`NEG-PRO-${String(n).padStart(2, "0")}`, t]); });
  else v.forEach(([n, t]) => m.claves.push([n, t]));
  m.tipoDe = new Map(), m.rangoDe = new Map();
  m.claves.forEach(([k, t], i) => { if (!m.tipoDe.has(k)) { m.tipoDe.set(k, t); m.rangoDe.set(k, m.regla === "mapa" ? i : 0); } });
  // El defecto escrito aquí es el del código: la función real con una lista vacía da ese (las de vuelta copiada lo llevan en su texto).
  if (m.fun && m.fun([]) !== m.defecto) throw new Error(`${m.archivo}: ${m.fn}([]) da ${m.fun([])}, no ${m.defecto}`);
}

// Lo que da HOY el código para un negocio: la función real o la vuelta copiada (comprobada arriba contra el texto).
function tipoHoy(m, subs) {
  if (m.fun) return m.fun(subs);
  if (m.regla === "mapa") return m.claves.find((k) => subs.includes(k[0]))?.[1] ?? m.defecto;
  for (const n of subs) { const k = m.claves.find((x) => x[0] === n); if (k) return k[1]; }
  return m.defecto;
}

/* ── El relleno (SQL) ── */
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const filas = MAPAS.flatMap((m) => [...m.tipoDe.keys()].map((k) => `(${lit(m.cat)}, ${lit(k)}, ${lit(m.tipoDe.get(k))}, ${m.rangoDe.get(k)})`));
const relleno = [
  "-- tipos:relleno:inicio (generado por scripts/catalogo/tipos.mjs desde los mapas del código; no se edita a mano)",
  "create temp table tipos_defecto (cat text primary key, por text not null, tipo text not null) on commit drop;",
  `insert into tipos_defecto values\n  ${MAPAS.map((m) => `(${lit(m.cat)}, ${lit(m.por)}, ${lit(m.defecto)})`).join(",\n  ")};`,
  "create temp table tipos_mapa (cat text not null, clave text not null, tipo text not null, rango int not null, primary key (cat, clave)) on commit drop;",
  `insert into tipos_mapa values\n  ${filas.join(",\n  ")};`,
  "-- tipos:relleno:fin",
].join("\n");

/* ── La referencia (contra la base) ── */
const ENT = require(join(RAIZ, "pruebas/lib/entorno.cjs"));
const { Client } = require(join(RAIZ, "apps/web/node_modules/pg"));
const C = new Client({ connectionString: ENT.DBURL });
await C.connect();
const cats = MAPAS.map((m) => m.cat);
const S = (await C.query(
  `select s.id, s.category_id as cat, s.name->>'es' as nombre, s.status, (s.status = 'on' and c.status = 'on') as viva
     from subcategories s join categories c on c.id = s.category_id where s.category_id = any($1) order by s.category_id, s.id`, [cats])).rows;
const N = (await C.query(
  `select category_id as cat, subcategory_ids as subs, count(*)::int as n from businesses where category_id = any($1)
    group by 1, 2 order by 1, 2::text`, [cats])).rows;
const todas = new Map((await C.query(`select s.id, s.name->>'es' as nombre, (s.status = 'on' and c.status = 'on') as viva
     from subcategories s join categories c on c.id = s.category_id`)).rows.map((r) => [r.id, r]));
await C.end();
const porCat = Object.fromEntries(MAPAS.map((m) => [m.cat, m]));
for (const c of cats) if (!S.some((s) => s.cat === c)) throw new Error(`la base no tiene subcategorías de ${c}: ¿corriste la semilla?`);

const subcategorias = S.map((s) => {
  const m = porCat[s.cat], k = m.por === "id" ? s.id : s.nombre, emp = m.tipoDe.has(k);
  return { id: s.id, cat: s.cat, nombre: s.nombre, status: s.status, tipo: emp ? m.tipoDe.get(k) : m.defecto, rango: emp ? m.rangoDe.get(k) : SIN_CLAVE, empareja: emp };
});
const negocios = N.map((r) => {
  const m = porCat[r.cat], ids = r.subs ?? [];
  // Lo que el código le pasa hoy a su función: los ids tal cual (Profesionales) o los nombres de las vivas en el orden del negocio.
  const entrada = m.vivas ? ids.map((id) => todas.get(id)).filter((x) => x?.viva).map((x) => x.nombre) : ids;
  return { cat: r.cat, subs: ids, negocios: r.n, tipo: tipoHoy(m, entrada) };
});
const referencia = {
  nota: "El tipo de negocio que daba el código el 21 dic (los 9 mapas por nombre; Profesionales por id), antes de la 0520. Generado por scripts/catalogo/tipos.mjs; se congela.",
  categorias: Object.fromEntries(MAPAS.map((m) => [m.cat, { fuente: `${m.archivo} ${m.nombre}`, regla: m.regla, por: m.por, defecto: m.defecto, solo_vivas: m.vivas }])),
  subcategorias, negocios,
};
const sinEmparejar = subcategorias.filter((s) => !s.empareja).map(({ id, cat, nombre, status, tipo }) => ({ id, cat, nombre, status, tipo }));

/* ── Escribir o comparar ── */
const json = (o) => JSON.stringify(o, null, 1) + "\n";
const mig = readFileSync(MIG, "utf8");
const re = /-- tipos:relleno:inicio[\s\S]*?-- tipos:relleno:fin/;
if (!re.test(mig)) throw new Error(`${MIG}: no tiene el bloque tipos:relleno`);
const migNueva = mig.replace(re, () => relleno);
const cambios = [[MIG, mig, migNueva], [REF, null, json(referencia)], [SIN, null, json(sinEmparejar)]].map(([f, antes, despues]) => {
  let a = antes; try { a ??= readFileSync(f, "utf8"); } catch { a = null; }
  return { f, cambia: a !== despues, despues };
});
if (revisar) {
  const malos = cambios.filter((x) => x.cambia);
  for (const x of malos) console.error(`✗ ${x.f.slice(RAIZ.length + 1)} no es lo que dan hoy los mapas`);
  process.exit(malos.length ? 1 : 0);
}
mkdirSync(dirname(REF), { recursive: true });
for (const x of cambios) if (x.cambia) writeFileSync(x.f, x.despues);
console.log(`subcategorías: ${subcategorias.length} · combinaciones de negocio: ${negocios.length} · sin emparejar: ${sinEmparejar.length} · claves: ${filas.length}`);
