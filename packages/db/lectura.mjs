// Seguridad · S-01 · Lo que lee Analítica por la base de análisis (dbAnalisis(), apps/web/lib/db-analisis.ts; en producción, la réplica con el rol
// tolatino_lectura). Saca del código, sin correrlo, cada consulta que pasa por dbAnalisis() (directa, o por un ayudante que le pasa la base a una función,
// como conCobros) con las tablas y vistas que nombra, también las de los trozos de SQL que arma (constantes del archivo o de lo que importa) y las
// funciones de la base que llama. Lo usan el guardián lecturaSoloAnalitica (la lista packages/db/lectura.json contra esto) y su al revés
// (pruebas/alreves/alrevesLectura.cjs, que además corre cada consulta como tolatino_lectura contra la base).
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";

const ESCRITOS = /^(?:public\.)?([a-z_][a-z0-9_]*)$/;

// t[i] es un acento grave: el índice del que lo cierra (con ${…} anidados).
function finPlantilla(t, i) {
  for (let k = i + 1; k < t.length; k++) {
    if (t[k] === "\\") { k++; continue; }
    if (t[k] === "`") return k;
    if (t[k] === "$" && t[k + 1] === "{") { k = cierre(t, k + 1); if (k < 0) return -1; }
  }
  return -1;
}
// t[i] abre un ( [ {: el índice del que lo cierra (salta textos y plantillas).
function cierre(t, i) {
  let d = 0;
  for (let k = i; k < t.length; k++) {
    const c = t[k];
    if (c === "`") { k = finPlantilla(t, k); if (k < 0) return -1; continue; }
    if (c === "'" || c === '"') { for (k++; k < t.length && t[k] !== c; k++) if (t[k] === "\\") k++; continue; }
    if (c === "/" && t[k + 1] === "/") { k = t.indexOf("\n", k); if (k < 0) return -1; continue; }
    if (c === "/" && t[k + 1] === "*") { k = t.indexOf("*/", k) + 1; if (k <= 0) return -1; continue; }
    if (c === "{" || c === "(" || c === "[") d++;
    else if (c === "}" || c === ")" || c === "]") { d--; if (d === 0) return k; }
  }
  return -1;
}
// El texto de la declaración de primer nivel `name` (const o function) de un archivo, hasta su «;» (o su cuerpo) a profundidad 0.
function declaracion(t, name) {
  const m = new RegExp(`^(?:export\\s+)?(?:const|let|function)\\s+${name}\\b`, "m").exec(t);
  if (!m) return null;
  for (let k = m.index; k < t.length; k++) {
    const c = t[k];
    if (c === "`") { k = finPlantilla(t, k); if (k < 0) return null; continue; }
    if (c === "'" || c === '"') { for (k++; k < t.length && t[k] !== c; k++) if (t[k] === "\\") k++; continue; }
    if (c === "{" || c === "(" || c === "[") { const z = cierre(t, k); if (z < 0) return null; if (c === "{" && /^function/.test(t.slice(m.index).replace(/^export\s+/, ""))) return t.slice(m.index, z + 1); k = z; continue; }
    if (c === ";" || (c === "\n" && /^\S/.test(t.slice(k + 1)) && !/[=,(\[{]\s*$/.test(t.slice(m.index, k)))) return t.slice(m.index, k);
  }
  return t.slice(m.index);
}
// Los textos y plantillas de un trozo de código (cada plantilla entera, con lo que lleva dentro).
function textos(t) {
  const out = [];
  for (let k = 0; k < t.length; k++) {
    const c = t[k];
    if (c === "/" && t[k + 1] === "/") { k = t.indexOf("\n", k); if (k < 0) break; continue; }
    if (c === "`") { const z = finPlantilla(t, k); if (z < 0) break; out.push(t.slice(k + 1, z)); k = z; continue; }
    if (c === "'" || c === '"') { let z = k + 1; for (; z < t.length && t[z] !== c; z++) if (t[z] === "\\") z++; out.push(t.slice(k + 1, z)); k = z; }
  }
  return out;
}
const linea = (t, i) => t.slice(0, i).split("\n").length;
const sinComentarios = (s) => s.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");

// Tablas (o vistas) que nombra un SQL tras from/join, sin las de with … as (…), sin columnas (a.b) ni «is distinct from x»; y las funciones que llama.
export function nombresDeSql(sql) {
  const s = sinComentarios(sql).toLowerCase();
  const ctes = new Set([...s.matchAll(/(?:\bwith\s+(?:recursive\s+)?|,\s*)([a-z_][a-z0-9_]*)\s*(?:\([^)]*\)\s*)?as\s*(?:not\s+)?(?:materialized\s*)?\(/g)].map((m) => m[1]));
  const tablas = new Set(), llamadas = new Set();
  const pon = (txt) => { // el primer elemento de un from o un join: tabla, función o subconsulta
    const m = /^\s*(?:lateral\s+|only\s+)?([a-z_][a-z0-9_.]*)\s*(\()?/.exec(txt);
    if (!m || /^(select|lateral|only|values|with)$/.test(m[1])) return;
    const n = (ESCRITOS.exec(m[1]) ?? [])[1];
    if (!n) return;
    if (m[2]) llamadas.add(n); else if (!ctes.has(n)) tablas.add(n);
  };
  for (const m of s.matchAll(/(\bdistinct\s+)?\b(from|join)\b/g)) {
    if (m[1]) continue;
    const ini = m.index + m[0].length;
    if (m[2] === "join") { pon(s.slice(ini)); continue; }
    // from a x, b y, lateral f(…) z: cada elemento separado por comas a profundidad 0, hasta la siguiente cláusula o el paréntesis que cierra.
    let d = 0, k = ini, desde = ini;
    for (; k < s.length; k++) {
      const c = s[k];
      if (c === "'") { k = s.indexOf("'", k + 1); if (k < 0) break; continue; }
      if (c === "(") d++;
      else if (c === ")") { if (--d < 0) break; }
      else if (d === 0 && c === ",") { pon(s.slice(desde, k)); desde = k + 1; }
      else if (d === 0 && /[a-z]/.test(c) && !/[a-z0-9_.]/.test(s[k - 1] ?? " ") && /^(where|group|order|limit|having|window|union|except|intersect|on|using|returning|join|left|right|inner|full|cross|natural|for|offset|fetch|then|else|end|and|or|when)\b/.test(s.slice(k, k + 10))) break;
    }
    pon(s.slice(desde, k < 0 ? s.length : k));
  }
  for (const m of s.matchAll(/\b([a-z_][a-z0-9_]*)\s*\(/g)) llamadas.add(m[1]);
  return { tablas, llamadas };
}

// Cada consulta por dbAnalisis() en apps/web (archivo, línea, SQL ya armado con sus trozos y los nombres de los trozos importados).
export function consultasDeAnalisis(R = ".") {
  const lee = (f) => readFileSync(join(R, f), "utf8");
  const archivos = [];
  const anda = (d) => {
    for (const x of readdirSync(join(R, d))) {
      if (x === "node_modules" || x === ".next" || x.startsWith(".")) continue;
      const p = `${d}/${x}`, st = statSync(join(R, p));
      if (st.isDirectory()) anda(p);
      else if (/\.(ts|tsx|mts|js|mjs|cjs)$/.test(x) && /\bdbAnalisis\b/.test(lee(p))) archivos.push(p);
    }
  };
  anda("apps/web");
  const raros = [], consultas = [];
  // Un trozo ${…} que no es texto del mismo archivo: si viene de un import, las tablas y funciones que nombran su declaración y las de primer nivel que usa.
  const deImport = (f, t, id) => {
    const im = [...t.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']\.\/([^"']+)["']/g)].find((m) => m[1].split(",").map((x) => x.trim().split(/\s+as\s+/).pop()).includes(id));
    const dyn = new RegExp(`\\{[^}]*\\b${id}\\b[^}]*\\}\\s*=\\s*await import\\(["']\\./([^"']+)["']\\)`).exec(t);
    const mod = im?.[2] ?? dyn?.[1];
    if (!mod) return null;
    const ruta = ["", ".ts", ".tsx", ".mjs", ".js"].map((e) => `${dirname(f)}/${mod}${e}`).find((p) => existsSync(join(R, p)) && statSync(join(R, p)).isFile());
    if (!ruta) return null;
    const tm = lee(ruta), d = declaracion(tm, id);
    if (!d) return null;
    let texto = d;
    for (const m of d.matchAll(/\b([A-Za-z_]\w*)\b/g)) { if (m[1] === id) continue; const d2 = declaracion(tm, m[1]); if (d2 && !texto.includes(d2)) texto += "\n" + d2; }
    // Solo el SQL: el contenido de los textos y plantillas de la declaración que llevan un select (no los títulos ni las reglas en palabras).
    return textos(texto).filter((x) => /\bselect\b/i.test(x)).join("\n");
  };
  const arma = (f, t, sql, extra, prof = 0) => {
    let out = "", k = 0;
    while (k < sql.length) {
      if (sql[k] === "\\") { out += sql.slice(k, k + 2); k += 2; continue; }
      if (!(sql[k] === "$" && sql[k + 1] === "{")) { out += sql[k++]; continue; }
      const z = cierre(sql, k + 1);
      if (z < 0) { out += sql.slice(k); break; }
      const e = sql.slice(k + 2, z), id = (/^\s*([A-Za-z_]\w*)/.exec(e) ?? [])[1];
      let sub = null;
      if (id && prof < 4) {
        const d = new RegExp(`(?:const|let)\\s+${id}\\s*=\\s*(?:\\([^)]*\\)\\s*=>\\s*)?\`([\\s\\S]*?)\`\\s*[;,\\n]`).exec(t);
        if (d) sub = arma(f, t, d[1], extra, prof + 1);
        else {
          const alias = new RegExp(`(?:const|let)\\s+${id}\\s*=\\s*([A-Za-z_]\\w*)\\(`).exec(t)?.[1]; // const sla = slaCase(cfgSql)
          const txt = deImport(f, t, alias ?? id);
          if (txt != null) { extra.push({ trozo: `${id}${alias ? ` (${alias})` : ""}`, sql: txt }); sub = " null "; }
        }
      }
      out += sub ?? " null ";
      k = z + 1;
    }
    return out;
  };
  for (const f of archivos) {
    if (f === "apps/web/lib/db-analisis.ts") continue;
    const t = lee(f);
    // Ayudantes que le pasan la base de análisis a una función: function X(…) { … fn(dbAnalisis()) … }.
    const ayud = [];
    for (const m of t.matchAll(/function\s+(\w+)\s*(?:<[^>]*>)?\s*\(/g)) {
      const d = declaracion(t.slice(m.index), m[1]) ?? "";
      if (/\b\w+\(dbAnalisis\(\)\)/.test(d)) ayud.push([m[1], m.index + d.indexOf("dbAnalisis()")]);
    }
    const directas = [...t.matchAll(/\bdbAnalisis\(\)\s*\.query\b/g)];
    const conocidos = new Set([...directas.map((m) => m.index), ...ayud.map(([, i]) => i)]);
    for (const m of t.matchAll(/\bdbAnalisis\(\)/g)) if (!conocidos.has(m.index)) raros.push(`${f}:${linea(t, m.index)} — dbAnalisis() usado sin «.query(…)» escrito ahí (el guardián no puede leer qué consulta)`);
    const inicios = directas.map((m) => m.index + m[0].length);
    for (const [a] of ayud) {
      const re = new RegExp(`\\b${a}\\(([^,()]+),\\s*(?:async\\s*)?\\(?\\s*(\\w+)\\s*\\)?\\s*=>\\s*\\2\\.query\\b`, "g");
      const bien = [...t.matchAll(re)];
      for (const m of bien) inicios.push(m.index + m[0].length);
      const todas = [...t.matchAll(new RegExp(`\\b${a}\\(`, "g"))].filter((m) => !/function\s+$/.test(t.slice(Math.max(0, m.index - 12), m.index)));
      if (todas.length !== bien.length) raros.push(`${f} — ${a}(…) se usa ${todas.length} veces y solo ${bien.length} con «(q) => q.query(\`…\`)» (el guardián no puede leer las demás)`);
    }
    for (let i of inicios) {
      if (t[i] === "<") { const z = (() => { let d = 0; for (let k = i; k < t.length; k++) { if (t[k] === "<" || t[k] === "{") d++; else if (t[k] === ">" || t[k] === "}") { d--; if (d === 0) return k; } } return -1; })(); i = z + 1; }
      const sp = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*/;
      i += sp.exec(t.slice(i))[0].length;
      if (t[i] !== "(") { raros.push(`${f}:${linea(t, i)} — .query sin su paréntesis`); continue; }
      i++; i += sp.exec(t.slice(i))[0].length;
      if (t[i] !== "`" && t[i] !== '"' && t[i] !== "'") { raros.push(`${f}:${linea(t, i)} — la consulta no está escrita ahí (el guardián no puede leer qué tablas nombra)`); continue; }
      const j = t[i] === "`" ? finPlantilla(t, i) : t.indexOf(t[i], i + 1);
      const extra = [];
      const sql = t[i] === "`" ? arma(f, t, t.slice(i + 1, j), extra) : t.slice(i + 1, j);
      consultas.push({ f, linea: linea(t, i), sql, trozos: extra });
    }
  }
  return { archivos, consultas, raros };
}

// Las funciones de la base (su última definición en las migraciones): si corren como quien llama (invoker), las tablas que leen; si son security definer, nada.
export function funcionesDeLaBase(R = ".") {
  const MD = "packages/db/migrations", fun = new Map();
  for (const x of readdirSync(join(R, MD)).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) {
    const t = readFileSync(join(R, MD, x), "utf8");
    for (const m of t.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z_][a-z0-9_]*)\s*\(([\s\S]*?)\$(\w*)\$([\s\S]*?)\$\3\$([^;]*);/gi)) {
      const n = m[1].toLowerCase(), cabeza = m[2] + m[5];
      fun.set(n, { archivo: `${MD}/${x}`, definer: /security\s+definer/i.test(cabeza), cuerpo: m[4] });
    }
    for (const m of t.matchAll(/alter\s+function\s+(?:public\.)?([a-z_][a-z0-9_]*)\s*\([^)]*\)\s*([^;]*);/gi)) {
      const f = fun.get(m[1].toLowerCase());
      if (f && /security\s+definer/i.test(m[2])) f.definer = true;
      if (f && /security\s+invoker/i.test(m[2])) f.definer = false;
    }
  }
  return fun;
}
