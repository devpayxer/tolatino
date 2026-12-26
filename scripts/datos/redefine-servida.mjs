#!/usr/bin/env node
/* 24 dic (fallo real: caso_partes, definida en la 1123 ya servida y otra vez en la 1046, que llegó después) · Una migración con número MENOR que otra ya servida que define el mismo objeto.
   En el sandbox corre después y borra lo nuevo; en una base desde cero corre antes y se pierde lo suyo: las dos bases quedan distintas. Se arregla con una migración posterior a las dos que lleve
   las dos partes. Aquí se compara, por objeto (función, vista, trigger, política, restricción), quién lo define al final en cada orden:
     · desde cero: por número;   · servida + lo nuevo: primero las servidas, por número, y después las que faltan, por número.
   Las funciones van por nombre (sin sus argumentos: dos firmas del mismo nombre cuentan como una). Lo que se arma en un bucle con format(%I) no se ve.
   Lo usa el guardián redefineServida. A mano, con las migraciones de otras ramas sumadas a las de esta:
     node scripts/datos/redefine-servida.mjs [--con <rama o commit>]…   [--todo: lista también los que ya resuelve una posterior]
                                             [--repetidas: los objetos que definen dos o más sin servir; la última tiene que llevar lo de todas, y eso se mira a mano] */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const DIR = "packages/db/migrations", ES = /^\d{4}_[^/]*\.sql$/;
const N = String.raw`"?(?:public"?\.)?"?(\w+)"?`;
const CLASES = [
  ["función", new RegExp(String.raw`create\s+(?:or\s+replace\s+)?function\s+${N}\s*\(`, "gi")],
  ["función", new RegExp(String.raw`pg_get_functiondef\s*\(\s*(?:to_regproc(?:edure)?\s*\(\s*)?'(?:public\.)?(\w+)`, "gi")], // cambia el texto de la que hay
  ["vista", new RegExp(String.raw`create\s+(?:or\s+replace\s+)?(?:materialized\s+)?view\s+(?:if\s+not\s+exists\s+)?${N}`, "gi")],
  ["trigger", new RegExp(String.raw`create\s+(?:or\s+replace\s+)?(?:constraint\s+)?trigger\s+"?(\w+)"?[^;]*?\son\s+${N}`, "gi")],
  ["política", new RegExp(String.raw`create\s+policy\s+"?(\w+)"?\s+on\s+${N}`, "gi")],
];
const ALTER = new RegExp(String.raw`alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${N}([^;]*)`, "gi");

/** Los objetos que define un archivo: «clase nombre», una vez cada uno. */
export function objetos(sql) {
  const t = sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " "), O = new Set();
  for (const [clase, re] of CLASES) for (const m of t.matchAll(re)) O.add(`${clase} ${m[1]}${m[2] ? ` en ${m[2]}` : ""}`.toLowerCase());
  for (const m of t.matchAll(ALTER)) for (const c of m[2].matchAll(/add\s+constraint\s+"?(\w+)"?/gi)) O.add(`restricción ${c[1]} en ${m[1]}`.toLowerCase());
  return O;
}

/** migraciones: [{ f, sql, servida }]. Devuelve [{ objeto, cero, servida, ambas }]: quién lo deja como queda en cada orden, solo si no es la misma. */
export function chocan(migraciones, { todo = false } = {}) {
  const por = new Map(), orden = (a, b) => (a.f < b.f ? -1 : 1);
  for (const m of [...migraciones].sort(orden)) for (const o of objetos(m.sql)) por.set(o, [...(por.get(o) ?? []), m]);
  const R = [];
  for (const [objeto, L] of por) {
    const cero = L.at(-1), sobre = [...L.filter((x) => x.servida), ...L.filter((x) => !x.servida)].at(-1);
    if (cero.f !== sobre.f) R.push({ objeto, cero: cero.f, servida: sobre.f, resuelto: false });
    else if (todo) { const u = L.filter((x) => !x.servida && x.f !== cero.f && L.some((y) => y.servida && y.f > x.f)); if (u.length) R.push({ objeto, cero: cero.f, servida: u.at(-1).f, resuelto: true }); }
  }
  return R;
}

/* 26 dic (fallo real: perfil_fuerza y evt_liq_calc, escritas desde una versión de semanas antes) · Una función nueva que parte de un cuerpo viejo: a la vez trae de vuelta un renglón que la
   última definición ya había quitado y pierde uno que la última había añadido. Se comparan los renglones de cada cuerpo ($$ … $$), sin comentarios ni espacios de más y de 25 letras o más.
   Quien de verdad quiere volver a lo de antes lo escribe en su migración: «-- vuelve a la de antes: <función> · <por qué>». Las ya servidas no se miran: no se editan. */
export function cuerpos(sql) {
  const t = sql.replace(/--[^\n]*/g, " "), R = [], re = new RegExp(String.raw`create\s+(?:or\s+replace\s+)?function\s+${N}\s*\(`, "gi");
  for (let m; (m = re.exec(t));) {
    const d = /\bas\s+(\$\w*\$)/i.exec(t.slice(m.index)); if (!d) continue;
    const a = m.index + d.index + d[0].length, b = t.indexOf(d[1], a); if (b < 0) continue;
    R.push({ nombre: m[1].toLowerCase(), l: new Set(t.slice(a, b).split("\n").map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => x.length >= 25)) });
    re.lastIndex = b;
  }
  return R;
}
/** [{ f, funcion, ultima, pierde, revive }]: las definiciones sin servir que parten de una versión vieja. */
export function viejas(migraciones) {
  const por = new Map(), R = [];
  for (const m of [...migraciones].sort((a, b) => (a.f < b.f ? -1 : 1))) for (const { nombre, l } of cuerpos(m.sql)) {
    const L = por.get(nombre) ?? [], u = L.at(-1);
    if (!m.servida && L.length > 1 && !new RegExp(String.raw`--\s*vuelve a la de antes:\s*${nombre}[ \t]*·[ \t]*\S.{9,}`, "i").test(m.sql)) for (const v of L.slice(0, -1).reverse()) {
      const revive = [...l].filter((x) => !u.l.has(x) && v.l.has(x)), pierde = [...u.l].filter((x) => !l.has(x) && !v.l.has(x));
      if (revive.length && pierde.length) { R.push({ f: m.f, funcion: nombre, ultima: u.f, de: v.f, revive: revive[0], pierde: pierde[0] }); break; }
    }
    por.set(nombre, [...L, { f: m.f, l }]);
  }
  return R.filter((r) => por.get(r.funcion).at(-1).f === r.f); // si otra posterior la vuelve a definir, manda esa: se mira esa
}

const git = (...a) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 256 * 1024 * 1024 });
const lista = (ref) => new Set(git("ls-tree", "-z", "--name-only", ref, `${DIR}/`).split("\0").map((x) => x.split("/").pop()).filter((x) => ES.test(x)));
/** Lo que ya está servido: las migraciones de origin/pruebas. Nulo si este clon no la tiene. */
export function servidas() { try { return lista("refs/remotes/origin/pruebas"); } catch { return null; } }

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2), S = servidas();
  if (!S) { console.error("sin origin/pruebas en este clon: no se sabe qué está servido"); process.exit(2); }
  const M = new Map(readdirSync(DIR).filter((x) => ES.test(x)).map((f) => [f, { f, sql: readFileSync(`${DIR}/${f}`, "utf8"), servida: S.has(f) }]));
  a.forEach((x, i) => { if (x === "--con") for (const f of lista(a[i + 1])) if (!M.has(f)) M.set(f, { f, sql: git("show", `${a[i + 1]}:${DIR}/${f}`), servida: S.has(f) }); });
  const R = chocan([...M.values()], { todo: a.includes("--todo") });
  for (const r of R) console.log(r.resuelto ? `· ${r.objeto}: ${r.servida} lo pisa, y lo resuelve ${r.cero}` : `✗ ${r.objeto}: desde cero manda ${r.cero}; en la servida, ${r.servida}`);
  if (a.includes("--repetidas")) {
    const por = new Map(); for (const m of [...M.values()].sort((x, y) => (x.f < y.f ? -1 : 1))) for (const o of objetos(m.sql)) por.set(o, [...(por.get(o) ?? []), m]);
    for (const [o, L] of por) if (L.filter((x) => !x.servida).length > 1) console.log(`· ${o}: ${L.map((x) => x.f.slice(0, 4) + (x.servida ? "" : "*")).join(" → ")}`);
  }
  const W = viejas([...M.values()]);
  for (const v of W) console.log(`✗ ${v.funcion}: la ${v.f.slice(0, 4)} no parte de la última (${v.ultima.slice(0, 4)}), se parece a la ${v.de.slice(0, 4)}; pierde: ${v.pierde.slice(0, 160)}`);
  const mal = R.filter((x) => !x.resuelto).length + W.length; console.log(`${M.size} migraciones (${[...M.values()].filter((x) => !x.servida).length} sin servir) · ${mal} choque(s)`); process.exit(mal ? 1 : 0);
}
