#!/usr/bin/env node
/* 9d · El mapa de datos (fase9-apertura.md §3.7): de packages/db/mapa-de-datos.json salen las filas de data_map (la semilla repetible
   packages/db/seeds/mapa_datos.sql). Lo que escribe la purga al vaciar o seudonimizar sale de aquí, VALIDADO: solo nombres de columna y valores de
   una lista cerrada (null, true, false, now(), un texto entre comillas, coalesce/least de la misma columna y los dos «case» conocidos). Nada de lo que
   llega a la base se arma con texto de una persona.
   Uso: node scripts/datos/mapa.mjs           escribe la semilla
        node scripts/datos/mapa.mjs --revisar  solo revisa (sale con 1 si hay problemas)
   El guardián mapaDeDatos importa filas(), semilla() y problemas() de aquí: lo que revisa es exactamente lo que se aplica. */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const MAPA = "packages/db/mapa-de-datos.json";
export const SEMILLA = "packages/db/seeds/mapa_datos.sql";
export const ACCIONES = ["borrar", "vaciar", "seudonimizar", "guardar"];
export const FNS = ["usuario", "compa", "negocios", "fotos", "traducciones"];
const ID = /^[a-z_][a-z0-9_]*$/;
const TEXTO = "'(?:[^';\\\\]|'')*'";
/* Los únicos valores que el mapa puede escribir. */
const VALORES = [
  /^null$/, /^true$/, /^false$/, /^now\(\)$/,
  new RegExp(`^${TEXTO}(::jsonb)?$`),
  new RegExp(`^coalesce\\(([a-z_]+), (now\\(\\)|${TEXTO})\\)$`),
  /^least\(([a-z_]+), now\(\)\)$/,
  /^case when status in \('[a-z_]+'(, '[a-z_]+')*\) then '[a-z_]+' else status end$/,
  /^case when status = '[a-z_]+' then '[a-z_]+' else status end$/,
  /^case when private then 'privado\/borrada' else 'borrada' end$/,
  // 23 dic · Seguridad · S-36 · Vacía una clave y deja solo las que dicen de qué tipo es la fila (op_private: niño, iglesia, casa, destinatario).
  /^case when ([a-z_]+) in \('[a-z_]+'(, '[a-z_]+')*\) then \1 else null end$/,
];
/* 19 dic · «quita:ruta,ruta»: al borrar la cuenta se quitan esas claves de una columna jsonb (texto libre de la persona o dónde vive, dentro de
   operations.details y service_requests.form), y el resto del objeto (montos, pasos, servicio) se queda. Solo rutas de nombres simples, hasta 3 niveles
   y 25 rutas, sin repetir; nunca una raíz que la app lee sin «?.» (se quita la clave hija, no el objeto). Se traduce a «col #- '{a,b}'» y su pendiente a
   «(col #> '{a,b}') is not null»: un valor fijo que no viene de una persona. */
const SEG = "[A-Za-z][A-Za-z0-9_]{0,30}";
export const QUITA = new RegExp(`^quita:${SEG}(\\.${SEG}){0,2}(,${SEG}(\\.${SEG}){0,2}){0,24}$`);
export const RAICES_QUE_SE_LEEN = ["casa", "to", "pickup", "donde", "emer", "svc", "opts", "adds", "sel", "terms"];
export const rutasQuita = (v) => (typeof v === "string" && v.startsWith("quita:") ? v.slice(6).split(",") : []);
const quitaSql = (c, v) => `"${c}" = "${c}"${rutasQuita(v).map((r) => ` #- '{${r.split(".").join(",")}}'`).join("")}`;
const quitaPend = (c, v) => rutasQuita(v).map((r) => `("${c}" #> '{${r.split(".").join(",")}}') is not null`).join(" or ");
/* 19 dic · Una condición sobre columnas de la misma fila: «columna in ('a', 'b')», o dos unidas por « and ». */
const COND = "[a-z_]+ in \\('[a-z_]+'(, '[a-z_]+')*\\)";
const DONDE = new RegExp(`^${COND}( and ${COND})?$`);
/* 19 dic · «por»: la regla de una tabla que no tiene columna de persona y cuelga de un padre que sí la tiene (la nota privada de una cita, la línea
   de un pedido, un evento, la versión anterior de una publicación, un mensaje al repartidor). Forma cerrada: de 1 a 3 ramas { tabla, id, persona, si? }
   y el generador escribe el predicado fijo «("si" and) "col" = any (array(select x."id" from "tabla" x where x."persona" = $1::uuid))», con las ramas
   unidas por « or » (por_sql). Solo «vaciar» con su set y su pendiente, sin exportar ni mover al fusionar. En data_map la fila va con rol «equipo»
   (ROL_POR): la versión anterior de la app solo aplica las filas de rol persona y telefono, y la deja pasar; la app la lee por por_sql
   (apps/web/lib/datos/mapa.ts) y la purga la aplica con su paso por el padre. */
export const ROL_POR = "equipo";
const ramaSql = (col, b) => `(${b.si ? `${b.si} and ` : ""}"${col}" = any (array(select x."${b.id}" from "${b.tabla}" x where x."${b.persona}" = $1::uuid)))`;
export const porSql = (r) => (r.por ? r.por.map((b) => ramaSql(r.col, b)).join(" or ") : null);
const literal = (v) => /^(null|true|false)$/.test(v) || new RegExp(`^${TEXTO}(::jsonb)?$`).test(v);

/* 19 dic · Las columnas de cada tabla según las migraciones (packages/db/migrations, en orden): las de «create table», «alter table … add column»,
   «rename column … to» y «drop column». Para que el padre de una regla «por» nombre columnas que existen (el guardián mapaDeDatos lee las suyas
   con su propio lector; este va aquí para que el error salga al generar). Sin comentarios ni textos entre comillas. → Map tabla → Set columnas. */
const SIN_COL = /^(primary|unique|check|foreign|constraint|exclude|like)$/;
export function columnas(raiz = RAIZ) {
  const dir = join(raiz, "packages/db/migrations"), cols = new Map(), de = (t) => cols.get(t) ?? cols.set(t, new Set()).get(t);
  const partes = (x) => { const r = []; let d = 0, a = ""; for (const ch of x) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { r.push(a.trim()); a = ""; } else a += ch; } if (a.trim()) r.push(a.trim()); return r; };
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    const t = readFileSync(join(dir, f), "utf8").replace(/--[^\n]*/g, "").replace(/'(?:[^']|'')*'/g, "''").toLowerCase();
    for (const m of t.matchAll(/create (?:unlogged )?table (?:if not exists )?(?:public\.)?"?([a-z_][a-z0-9_]*)"?\s*\(/g)) {
      let d = 0, k = m.index + m[0].length - 1; for (; k < t.length; k++) { if (t[k] === "(") d++; else if (t[k] === ")" && !--d) break; }
      for (const x of partes(t.slice(m.index + m[0].length, k))) { const c = /^"?([a-z_][a-z0-9_]*)"?\s+[a-z]/.exec(x); if (c && !SIN_COL.test(c[1])) de(m[1]).add(c[1]); }
    }
    for (const m of t.matchAll(/alter table (?:if exists )?(?:only )?(?:public\.)?"?([a-z_][a-z0-9_]*)"?\s+([^;]*)/g))
      for (const acc of partes(m[2].replace(/\s+/g, " "))) {
        let k;
        if ((k = /^add (?:column )?(?:if not exists )?"?([a-z_][a-z0-9_]*)"? [a-z]/.exec(acc)) && !SIN_COL.test(k[1])) de(m[1]).add(k[1]);
        else if ((k = /^rename (?:column )?"?([a-z_][a-z0-9_]*)"? to "?([a-z_][a-z0-9_]*)"?/.exec(acc)) && !/^(constraint|to)$/.test(k[1])) { de(m[1]).delete(k[1]); de(m[1]).add(k[2]); }
        else if ((k = /^drop (?:column )?(?:if exists )?"?([a-z_][a-z0-9_]*)"?/.exec(acc)) && !/^(constraint|default|not|expression|identity)$/.test(k[1])) de(m[1]).delete(k[1]);
      }
  }
  return cols;
}

export const leer = (raiz = RAIZ) => JSON.parse(readFileSync(join(raiz, MAPA), "utf8"));

/* Las filas de data_map, en el orden del archivo (la purga va en ese orden). */
export function filas(m = leer()) {
  const out = [];
  let orden = 0;
  for (const [tabla, t] of Object.entries(m.tablas)) {
    for (const r of t.reglas ?? []) {
      orden += 10;
      const set = r.set ?? null;
      const pend = set ? Object.entries(set).map(([c, v]) => {
        if (QUITA.test(v)) return quitaPend(c, v);
        if (literal(v)) return v === "null" ? `"${c}" is not null` : `"${c}" is distinct from ${v}`;
        const co = /^coalesce\(([a-z_]+), /.exec(v); if (co && co[1] === c) return `"${c}" is null`;
        const qu = /^case when ([a-z_]+) in (\(.+\)) then \1 else null end$/.exec(v); if (qu && qu[1] === c) return `("${c}" is not null and "${c}" not in ${qu[2]})`;
        const le = /^least\(([a-z_]+), now\(\)\)$/.exec(v); if (le && le[1] === c) return `"${c}" > now()`;
        return null;
      }).filter(Boolean) : [];
      out.push({
        tabla, columna: r.col, rol: r.por ? ROL_POR : r.telefono ? "telefono" : "persona", accion: r.accion, por_sql: porSql(r),
        set_sql: set ? Object.entries(set).map(([c, v]) => (QUITA.test(v) ? quitaSql(c, v) : `"${c}" = ${v}`)).join(", ") : null,
        pendiente_sql: pend.length ? pend.join(" or ") : null,
        porque: r.porque ? m.porques[r.porque] ?? null : null, porqueK: r.porque ?? null, exporta: r.exporta ?? null, fusion: r.fusion ?? "no",
        fn: t.fn ?? null, derivados: !!r.derivados, orden, set, donde_sql: r.donde ?? null,
      });
    }
    for (const c of t.equipo ?? []) {
      orden += 10;
      out.push({ tabla, columna: c, rol: "equipo", accion: "guardar", por_sql: null, set_sql: null, pendiente_sql: null, donde_sql: null, porque: m.porques.equipo, porqueK: "equipo", exporta: null, fusion: "no", fn: null, derivados: false, orden, set: null });
    }
  }
  return out;
}

/* Lo que está mal en el mapa (sin mirar la base): nombres, acciones, valores, porqués, una columna dos veces. */
export function problemas(m = leer(), cols = columnas()) {
  const P = [], vistos = new Set();
  if (!m.porques?.equipo) P.push("falta el porqué «equipo»");
  for (const [k, v] of Object.entries(m.porques ?? {})) if (!v?.es || !v?.en) P.push(`el porqué «${k}» necesita es y en`);
  for (const [tabla, t] of Object.entries(m.tablas ?? {})) {
    if (!ID.test(tabla)) P.push(`${tabla}: nombre de tabla inválido`);
    if (t.fn && !FNS.includes(t.fn)) P.push(`${tabla}: fn «${t.fn}» no existe (${FNS.join(", ")})`);
    if (!(t.reglas?.length) && !(t.equipo?.length)) P.push(`${tabla}: sin reglas ni columnas del equipo`);
    for (const r of [...(t.reglas ?? []).map((x) => ({ ...x })), ...(t.equipo ?? []).map((c) => ({ col: c, accion: "guardar", porque: "equipo" }))]) {
      const k = `${tabla}.${r.col}`;
      if (vistos.has(k)) P.push(`${k}: está dos veces`);
      vistos.add(k);
      if (!ID.test(r.col ?? "")) P.push(`${k}: nombre de columna inválido`);
      if (!ACCIONES.includes(r.accion)) P.push(`${k}: acción «${r.accion}» (${ACCIONES.join(", ")})`);
      if (r.porque && !m.porques?.[r.porque]) P.push(`${k}: el porqué «${r.porque}» no existe`);
      if (r.accion === "guardar" && !r.porque) P.push(`${k}: guardar necesita su porqué`);
      if (r.accion === "seudonimizar" && !r.porque) P.push(`${k}: seudonimizar necesita su porqué (ley, dinero, auditoría…)`);
      if ((r.accion === "vaciar" || r.accion === "seudonimizar") && (!r.set || !Object.keys(r.set).length) && !(r.accion === "seudonimizar")) P.push(`${k}: vaciar necesita lo que se vacía (set)`);
      if (r.set && (r.accion === "borrar" || r.accion === "guardar")) P.push(`${k}: ${r.accion} no lleva set`);
      for (const [c, v] of Object.entries(r.set ?? {})) {
        if (!ID.test(c)) P.push(`${k}: set con columna inválida «${c}»`);
        if (typeof v !== "string" || !(VALORES.some((re) => re.test(v)) || QUITA.test(v))) P.push(`${k}: set ${c} = «${v}» no es un valor permitido`);
        const R = rutasQuita(v);
        if (new Set(R).size !== R.length) P.push(`${k}: set ${c} repite una ruta de «quita:»`);
        for (const r of R) if (!r.includes(".") && RAICES_QUE_SE_LEEN.includes(r)) P.push(`${k}: set ${c} quita «${r}» entero (la app lo lee sin «?.»: quita su clave hija)`);
        const cq = /^case when ([a-z_]+) in \(.+ else null end$/.exec(v ?? ""); if (cq && cq[1] !== c) P.push(`${k}: ${c} = ${v} (solo de la misma columna)`);
        const co = /^(?:coalesce|least)\(([a-z_]+),/.exec(v ?? ""); if (co && co[1] !== c) P.push(`${k}: ${c} = ${v} (coalesce/least solo de la misma columna)`);
      }
      if (r.donde && !DONDE.test(r.donde)) P.push(`${k}: donde «${r.donde}» (solo «columna in ('a', 'b')», o dos unidas por « and »)`);
      if (r.por !== undefined) {
        const padres = Array.isArray(r.por) ? r.por : [];
        if (!padres.length || padres.length > 3) P.push(`${k}: «por» lleva de 1 a 3 padres`);
        if (r.accion !== "vaciar" || !r.set || !Object.keys(r.set).length) P.push(`${k}: «por» solo vacía (accion vaciar con su set)`);
        if (r.exporta || r.donde || r.derivados || r.telefono || t.fn || (r.fusion && r.fusion !== "no")) P.push(`${k}: «por» no exporta, no lleva donde, derivados, teléfono ni fn, y no se mueve al fusionar`);
        if (t.equipo?.includes(r.col)) P.push(`${k}: la columna de «por» no es del equipo`);
        for (const b of padres) {
          const ks = Object.keys(b ?? {});
          if (ks.some((x) => !["tabla", "id", "persona", "si"].includes(x)) || ![b?.tabla, b?.id, b?.persona].every((x) => ID.test(x ?? ""))) { P.push(`${k}: un padre de «por» es { tabla, id, persona, si? } con nombres simples`); continue; }
          if (b.si !== undefined && !DONDE.test(b.si)) P.push(`${k}: si «${b.si}» (solo «columna in ('a', 'b')», o dos unidas por « and »)`);
          const pr = (m.tablas?.[b.tabla]?.reglas ?? []).find((x) => x.col === b.persona);
          if (!pr || pr.por || pr.telefono || pr.accion === "borrar") P.push(`${k}: el padre ${b.tabla}.${b.persona} tiene que estar en el mapa como columna de la persona (y su fila no se borra)`);
          for (const c of [b.id, b.persona]) if (!cols.get(b.tabla)?.has(c)) P.push(`${k}: el padre ${b.tabla}.${c} no existe en las migraciones`);
        }
      }
      if (r.exporta && !/^[a-z0-9_]{2,40}$/.test(r.exporta)) P.push(`${k}: exporta «${r.exporta}» (minúsculas y _)`);
      if (r.fusion && !["mover", "no"].includes(r.fusion)) P.push(`${k}: fusion «${r.fusion}» (mover | no)`);
      if (r.fusion === "mover" && r.accion === "guardar") P.push(`${k}: lo que se guarda por su porqué no se mueve al fusionar`);
    }
  }
  for (const [t, v] of Object.entries(m.sinPersona ?? {})) {
    if (!ID.test(t)) P.push(`sinPersona: nombre inválido «${t}»`);
    if (!v?.es || !v?.en) P.push(`sinPersona ${t}: necesita es y en (qué pasa con sus datos)`);
    if (m.tablas?.[t]) P.push(`${t}: está en tablas y en sinPersona`);
  }
  for (const f of filas(m)) if (f.set && (f.accion === "vaciar" || f.accion === "seudonimizar") && !f.pendiente_sql) P.push(`${f.tabla}.${f.columna}: lo que escribe no se puede comprobar (usa al menos un valor fijo o coalesce/least de la misma columna)`);
  // 19 dic · Las claves con nombre de dato personal que se QUEDAN en un jsonb (tabla.columna.ruta → por qué, es y en).
  for (const [k, v] of Object.entries(m.jsonQueda ?? {})) {
    const [t, c, ...ruta] = k.split(".");
    if (!m.tablas?.[t] || !ID.test(c ?? "") || !ruta.length || !ruta.every((x) => new RegExp(`^${SEG}$`).test(x))) P.push(`jsonQueda «${k}»: tabla.columna.ruta`);
    if (!v?.es || !v?.en) P.push(`jsonQueda «${k}»: necesita es y en (por qué se queda)`);
    const R = (m.tablas?.[t]?.reglas ?? []).flatMap((r) => rutasQuita(r.set?.[c]));
    if (R.includes(ruta.join("."))) P.push(`jsonQueda «${k}»: también está en «quita:»`);
  }
  const ex = filas(m).filter((f) => f.exporta).map((f) => f.exporta);
  for (const e of new Set(ex)) if (ex.filter((x) => x === e).length > 1) P.push(`exporta «${e}» está en dos tablas`);
  return P;
}

const q = (v) => (v == null ? "null" : `'${String(v).replace(/'/g, "''")}'`);
/* La semilla repetible (packages/db/seeds/mapa_datos.sql). */
export function semilla(m = leer()) {
  const F = filas(m);
  const vals = F.map((f) => `  (${[q(f.tabla), q(f.columna), q(f.rol), q(f.accion), q(f.set_sql), q(f.pendiente_sql), q(f.donde_sql), f.porque ? `${q(JSON.stringify(f.porque))}::jsonb` : "null", q(f.exporta), q(f.fusion), q(f.fn), f.derivados, f.orden, q(f.por_sql)].join(", ")})`);
  return `-- 9d · El mapa de datos (data_map). GENERADO por scripts/datos/mapa.mjs desde packages/db/mapa-de-datos.json: no se edita a mano
-- (el guardián mapaDeDatos compara este archivo con lo que sale del mapa). Configuración real, no datos de ejemplo: corre en todos los entornos.
begin;
insert into data_map (tabla, columna, rol, accion, set_sql, pendiente_sql, donde_sql, porque, exporta, fusion, fn, derivados, orden, por_sql) values
${vals.join(",\n")}
on conflict (tabla, columna) do update set rol = excluded.rol, accion = excluded.accion, set_sql = excluded.set_sql, pendiente_sql = excluded.pendiente_sql, donde_sql = excluded.donde_sql,
  porque = excluded.porque, exporta = excluded.exporta, fusion = excluded.fusion, fn = excluded.fn, derivados = excluded.derivados, orden = excluded.orden,
  por_sql = excluded.por_sql;
-- Lo que salió del mapa sale de la tabla (es configuración: el mapa es la fuente).
delete from data_map d where not exists (select 1 from (values
${F.map((f) => `  (${q(f.tabla)}, ${q(f.columna)})`).join(",\n")}
) v (tabla, columna) where v.tabla = d.tabla and v.columna = d.columna);
commit;
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const P = problemas();
  if (P.length) { console.error(`✗ el mapa tiene ${P.length} problema(s):\n` + P.map((x) => "  " + x).join("\n")); process.exit(1); }
  if (process.argv.includes("--revisar")) { console.log(`✓ mapa sin problemas (${filas().length} filas)`); process.exit(0); }
  writeFileSync(join(RAIZ, SEMILLA), semilla());
  console.log(`✓ ${SEMILLA}: ${filas().length} filas`);
}
