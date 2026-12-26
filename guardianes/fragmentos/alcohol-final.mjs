// 9al-9 (BQ; plan docs/diseno/plan/alcohol.md §9.1, las 13 afirmaciones) · Fragmento del guardián alcoholFinal: el CIERRE del guardián del alcohol. La
// auditoría de cobertura de §9.1 contra lo que ya cuidan alcoholSoloConLicencia, alcoholVentaDecidida, alcoholDinero, alcoholLleva, alcoholEdadId,
// alcoholPantallas, alcoholPanelYAdmin, alcoholNoSeVende, driveNoLlevaProhibidos, sinFechaDeNacimiento y sinImagenDeID dejó estos huecos (lo que ya
// estaba cubierto NO se repite aquí). Lo integra el orquestador en guardianes/run.mjs junto a los demás alcohol*:
//   `import { alcoholFinal } from "./fragmentos/alcohol-final.mjs";` y el método
//   `alcoholFinal() { alcoholFinal({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent, codigo, archivos }); },`
// Mientras tanto corre solo: «node guardianes/fragmentos/alcohol-final.mjs» (sale 1 con las líneas «[alcoholFinal] …», el mismo formato de run.mjs).
// Al revés: pruebas/alreves/alrevesAlcoholFinal.cjs (usa run.mjs --solo alcoholFinal si ya está integrado).
//
// Afirma (el número es el de §9.1):
// (1)  F5 (Noche va DESPUÉS de abrir): (a') no se aplica; alcoholNoSeVende se conserva LITERAL (su huella): KINDS_NOCHE sigue en los seis de antes y
//      (b), (c), (d), (e) no cambian. Ni «botella» ni «trago» son una forma de Noche.
// (4)  La llave alcohol.abogado_ok solo se NOMBRA dentro de las dos funciones que la leen y la protegen (alcohol_candado_produccion y
//      platform_config_alcohol_abogado): ninguna otra sentencia de una migración (con esquema, por partes, por una semilla) la escribe; ni la semilla de
//      pruebas ni scripts/, infra/, services/, packages/ ni ninguna app la nombran (alcoholVentaDecidida mira solo apps/web y «insert into platform_config»).
// (5)  y (13) Los disparadores que cuidan el alcohol siguen activos de verdad: existen; después de su última creación nadie los quita (con esquema, con
//      cascade, por otro nombre de tabla); nadie los reemplaza con «create or replace trigger» ni los renombra (alter trigger); ninguna migración apaga
//      los de esas tablas (disable trigger NOMBRE | all | user, enable replica trigger) ni pone session_replication_role desde 0438; la función que
//      ejecutan no se borra (drop function … cascade se los llevaría). Las cinco tablas de solo inserción tienen además su disparador contra truncate, y
//      reparto_solo_insercion (la que ejecutan tres de ellas) solo lanza.
// (6)  La app no escribe a mano operation_lines.alcohol_class ni alcohol_ml (los copia la base del artículo: si la app los vaciara, la línea dejaría de
//      volver a decidir la venta al confirmar).
// (10) HOY Drive NUNCA lleva alcohol (9al-12 espera el OK del fundador, F7): no existe drive_prohibido_bq; drive_prohibido no consulta la licencia, la regla
//      del negocio ni un interruptor; drive_ok y uber_ok solo los cambia el equipo (business_alcohol_rules_antes) y solo existen en business_alcohol_rules y en su disparador (nadie los lee: no abren nada); ninguna
//      lib de apps/web los nombra; alcohol_quien_lleva y alcohol_quien_lleva_op solo responden «repartidor» (nunca Drive, Uber, el independiente ni Mandao);
//      la lista de fábrica de lo que no se manda por Envíos y Mandao (0270) trae el alcohol.
// (11) Sin promociones ni EBT: clasificar un artículo como alcohol le quita el EBT en la misma sentencia; el pedido del mercado no aplica cupones (si
//      llegan, tienen que excluir el alcohol como pedir.ts y este guardián se actualiza a la vez).
// (12) Privacidad: ninguna tabla de alcohol (creada desde 0438) ni ninguna columna añadida desde 0438 guarda fecha de nacimiento, número, foto o escaneo de
//      una identificación; en las tablas de alcohol solo hay las columnas de fecha (date) y de documento (llave de archivo) que se nombran aquí (el
//      vencimiento de la licencia, la renovación, el transportista; el documento de la licencia y la constancia RAMP, nunca una ID). sinFechaDeNacimiento
//      y sinImagenDeID no cambian (su huella).
import { createHash } from "node:crypto";

export const NOMBRE = "alcoholFinal";
const huella = (t) => createHash("sha256").update(t).digest("hex");

// Las huellas (sha256 del método entero en guardianes/run.mjs, desde «  nombre() {» hasta su «  },»). Cambiar uno de esos guardianes exige cambiar aquí su
// huella, en el mismo commit y con su motivo: así nadie los afloja sin que se vea (CLAUDE.md, «Lo que no se vuelve atrás»; plan §9.3: «Ninguno»).
// 22 dic · alcoholNoSeVende, huella nueva: la lista de Noche se mudó a lib/cobro/noche.ts (contrato de formas de cobro). Los mismos seis valores, y ahora
// falla también si no encuentra la lista o si limpiarNoche no valida contra ella. Lo demás del método no cambió.
export const HUELLAS = {
  alcoholNoSeVende: "23c2b44bb92dd740c4fa939f81bfcd0b2004cb3acb5e6229c5411527e6bffa90",
  sinFechaDeNacimiento: "5e8883b18bd3d0a624618345cbb2adfbbeeea2988c0fe5bdcda9337aa06acc85",
  sinImagenDeID: "ffc60dbc479a3d86d4476ccf9bdef28c629e84e4bbc027082b6f04c623e1385e",
};

// [disparador, tabla, función que ejecuta] · lo que cuida la venta (5), la entrega, el dinero, el candado y la historia de solo inserción (13).
export const DISPARADORES = [
  ["operation_lines_alcohol", "operation_lines", "operation_lines_alcohol"],
  ["operation_lines_alcohol_venta", "operation_lines", "operation_lines_alcohol_venta"],
  ["operations_alcohol_edad", "operations", "operations_alcohol_edad"],
  ["operations_alcohol_atar", "operations", "operations_alcohol_atar"],
  ["operations_alcohol_congelar", "operations", "operations_alcohol_congelar"],
  ["operations_alcohol_no_se_quita", "operations", null],
  ["operations_alcohol_vendedor", "operations", "operations_alcohol_vendedor"],
  ["operations_alcohol_repartidor", "operations", "operations_alcohol_repartidor"],
  ["operations_alcohol_entregado", "operations", "operations_alcohol_entregado"],
  ["operations_alcohol_mostrador", "operations", "operations_alcohol_mostrador"],
  ["payments_alcohol_obo", "payments", "payments_alcohol_obo"],
  ["platform_config_alcohol_abogado", "platform_config", "platform_config_alcohol_abogado"],
  ["alcohol_licenses_antes", "alcohol_licenses", "alcohol_licenses_antes"],
  ["licenses_alcohol_estado", "licenses", "licenses_alcohol_estado"],
  ["alcohol_rules_antes", "alcohol_rules", "alcohol_rules_antes"],
  ["business_alcohol_rules_antes", "business_alcohol_rules", "business_alcohol_rules_antes"],
  ["age_attestations_antes", "age_attestations", "age_attestations_antes"],
  ["alcohol_id_checks_antes", "alcohol_id_checks", "alcohol_id_checks_antes"],
  ["alcohol_rules_inmutable", "alcohol_rules", "reparto_solo_insercion"],
  ["business_alcohol_rules_inmutable", "business_alcohol_rules", "reparto_solo_insercion"],
  ["alcohol_license_events_inmutable", "alcohol_license_events", "reparto_solo_insercion"],
  ["age_attestations_inmutable", "age_attestations", "age_attestations_inmutable"],
  ["alcohol_id_checks_inmutable", "alcohol_id_checks", "alcohol_solo_insercion"],
  ["alcohol_rules_sin_truncate", "alcohol_rules", "reparto_solo_insercion"],
  ["business_alcohol_rules_sin_truncate", "business_alcohol_rules", "reparto_solo_insercion"],
  ["alcohol_license_events_sin_truncate", "alcohol_license_events", "reparto_solo_insercion"],
  ["age_attestations_sin_vaciar", "age_attestations", "alcohol_solo_insercion"],
  ["alcohol_id_checks_sin_vaciar", "alcohol_id_checks", "alcohol_solo_insercion"],
];
// Las únicas columnas de fecha y de documento de una tabla de alcohol (12). Una nueva se piensa y se nombra aquí (nunca una fecha de nacimiento ni una ID).
const FECHAS_OK = new Set(["alcohol_licenses.expires_on", "alcohol_licenses.transportista_expires_on", "alcohol_licenses.renew_expires_on",
  "alcohol_license_events.expires_on", "driver_alcohol_certs.expires_on"]);
const DOCS_OK = new Set(["alcohol_licenses.doc_key", "alcohol_licenses.renew_doc_key", "driver_alcohol_certs.object_key"]);
const ID_PERSONAL = /^(birth\w*|\w*_birth\w*|dob|date_of_birth|fecha_nac\w*|\w*nacimiento\w*|cumple\w*|edad|age|years_old|id_number|id_num\w*|numero_id|num_id|dl_\w+|driver_licen\w*|license_number|id_photo\w*|id_image\w*|id_scan\w*|id_front\w*|id_back\w*|foto_id\w*|imagen_id\w*|selfie\w*|id_doc\w*|document_number|passport\w*|pasaporte\w*|ssn|itin)$/;
const DOC_COL = /^(object_key|\w*doc_key|\w*media\w*|\w*foto\w*|\w*photo\w*|\w*image\w*|\w*imagen\w*|\w*scan\w*|\w*file\w*|\w*archivo\w*)$/;

export function alcoholFinal({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent, codigo = [], archivos = [] }) {
  const G = NOMBRE, DIR = "packages/db/migrations", RUN = "guardianes/run.mjs";
  const sinSql = (t) => t.replace(/--[^\n]*/g, "");
  const migs = readdirSync(DIR).filter((x) => x.endsWith(".sql")).sort();
  const txt = new Map(migs.map((x) => [x, sinSql(readFileSync(`${DIR}/${x}`, "utf8"))]));
  const todo = migs.map((x) => txt.get(x)).join("\n;\n");
  const desde = (n) => migs.filter((x) => x >= n);
  const M442 = `${DIR}/0442_alcohol_venta.sql`;

  // ── (1) y (12) Las huellas: alcoholNoSeVende se conserva literal (F5); sinFechaDeNacimiento y sinImagenDeID no cambian ──
  const run = existsSync(RUN) ? readFileSync(RUN, "utf8") : "";
  if (Object.keys(HUELLAS).some((n) => !run.includes(`\n  ${n}() {\n`))) falla(G, RUN, 0, "(final) falta uno de los guardianes que el alcohol conserva (alcoholNoSeVende, sinFechaDeNacimiento, sinImagenDeID)");
  else {
    const metodo = (n) => { const i = run.indexOf(`\n  ${n}() {\n`), j = run.indexOf("\n  },\n", i + 1); return j < 0 ? "" : run.slice(i + 1, j + 5); };
    for (const [n, h] of Object.entries(HUELLAS)) if (huella(metodo(n)) !== h)
      falla(G, RUN, 0, n === "alcoholNoSeVende"
        ? "(final) alcoholNoSeVende cambió: F5 deja Noche para después de abrir, KINDS_NOCHE sigue en los seis y (b)–(e) se conservan literalmente (si es para endurecer, su huella nueva aquí con su motivo)"
        : `(final) ${n} cambió: el alcohol no lo toca (plan §9.3); si es para endurecer, su huella nueva aquí con su motivo`);
  }
  const S = "apps/web/lib/cobro/noche.ts";
  const kn = existsSync(S) ? (/^ {2}kinds: \[([^\]]*)\]/m.exec(readFileSync(S, "utf8"))?.[1] ?? "") : "";
  if (!kn.trim()) falla(G, S, 0, "(final) no encuentro las formas de cobro de Noche (kinds: [...]): sin esa lista no se sabe si vende botellas");
  if (/["'`](botella|trago|bottle|drink|alcohol)["'`]/.test(kn)) falla(G, S, 0, "(final) KINDS_NOCHE no lleva botella ni trago: Noche con alcohol es F5, después de abrir");

  // ── (4) La llave del abogado ──
  const quitarFns = (t, nombres) => t.replace(new RegExp(`create or replace function (?:${nombres.join("|")})\\([\\s\\S]*?\\$\\$[\\s\\S]*?\\$\\$`, "g"), "");
  for (const x of migs) {
    const t = quitarFns(txt.get(x), ["alcohol_candado_produccion", "platform_config_alcohol_abogado"]);
    if (/abogado_ok|'alcohol\.abogado'|abogado' *\|\|/i.test(t)) falla(G, `${DIR}/${x}`, 0, "(final) una migración nombra alcohol.abogado_ok fuera del candado y su disparador: la pone una migración propia, revisada, con el visto del abogado (plan §4.8)");
  }
  const fuera = [...new Set([...codigo, ...archivos.filter((f) => /\.sql$/.test(f) && !f.startsWith(`${DIR}/`))])]
    .filter((f) => /^(apps|packages|services|infra|scripts|\.github)\//.test(f) && !f.startsWith(`${DIR}/`) && !/\/node_modules\/|\/\.next\//.test(f));
  for (const f of fuera) if (existsSync(f) && readFileSync(f, "utf8").includes("abogado_ok")) falla(G, f, 0, "(final) el código, la semilla o un script nombran alcohol.abogado_ok: solo una migración revisada la pone");

  // ── (5) y (13) Los disparadores siguen activos de verdad ──
  const ultimoIdx = (re) => { let k = -1; for (const m of todo.matchAll(re)) k = m.index; return k; };
  const tablas = new Set(DISPARADORES.map(([, t]) => t));
  for (const [n, tb, fn] of DISPARADORES) {
    const cre = ultimoIdx(new RegExp(`create (?:constraint )?trigger ${n}\\s+(?:before|after)\\s[^;]*?\\son (?:public\\.)?${tb}\\s`, "g"));
    if (cre < 0) { falla(G, DIR, 0, `(final) falta el disparador ${n} en ${tb}`); continue; }
    if (new RegExp(`drop trigger (?:if exists )?${n}\\b`, "i").test(todo.slice(cre))) falla(G, DIR, 0, `(final) una migración posterior quita ${n} (después de su última creación)`);
    if (new RegExp(`create or replace (?:constraint )?trigger ${n}\\b|alter trigger ${n}\\b`, "i").test(todo)) falla(G, DIR, 0, `(final) ${n} se reemplaza o se renombra (create or replace trigger / alter trigger): se crea una vez y nadie lo cambia por debajo`);
    if (fn) {
      const cf = ultimoIdx(new RegExp(`create or replace function ${fn}\\(`, "g"));
      if (cf < 0) falla(G, DIR, 0, `(final) falta la función ${fn} que ejecuta ${n}`);
      else if (new RegExp(`drop function (?:if exists )?(?:public\\.)?${fn}\\b`, "i").test(todo.slice(cf))) falla(G, DIR, 0, `(final) una migración borra la función ${fn} (con cascade se lleva ${n})`);
    }
  }
  const TB = [...tablas].join("|");
  for (const x of migs) {
    const t = txt.get(x);
    const m = new RegExp(`alter table (?:if exists )?(?:only )?(?:public\\.)?(${TB})\\s+(?:disable trigger|enable replica trigger)\\s+(\\w+)`, "i").exec(t);
    if (m) falla(G, `${DIR}/${x}`, 0, `(final) una migración apaga disparadores de ${m[1]} (${m[2]}): lo que cuida el alcohol no se apaga ni «para cargar datos»`);
  }
  for (const x of desde("0438")) if (/session_replication_role/i.test(txt.get(x))) falla(G, `${DIR}/${x}`, 0, "(final) una migración del alcohol pone session_replication_role (apaga todos los disparadores de la sesión)");
  if (sinSql(ultimaFn("reparto_solo_insercion")).replace(/\s+/g, " ").trim() !== "begin raise exception '% es solo de inserción', tg_table_name; end")
    falla(G, DIR, 0, "(final) reparto_solo_insercion solo lanza (la ejecutan alcohol_rules, business_alcohol_rules y alcohol_license_events: si deja pasar, dejan de ser de solo inserción)");

  // ── (6) La clase y los ml de una línea los copia la base ──
  for (const f of codigo) {
    if (!/^apps\/web\/.*\.tsx?$/.test(f) || !existsSync(f)) continue;
    const t = sinComent(f);
    if (!/operation_lines/.test(t)) continue;
    for (const q of t.match(/`[^`]*`/g) ?? []) if (/\bupdate operation_lines\b[^`]*\bset\b[^`]*\balcohol_(?:class|ml)\s*=/i.test(q) || /\binsert into operation_lines\s*\([^)]*\balcohol_(?:class|ml)\b/i.test(q))
      falla(G, f, 0, "(final) la app escribe operation_lines.alcohol_class o alcohol_ml: los copia la base del artículo (operation_lines_alcohol) y con eso la línea vuelve a decidir la venta");
  }

  // ── (10) Hoy Drive nunca lleva alcohol ──
  if (/create or replace function drive_prohibido_bq\(/.test(todo)) falla(G, DIR, 0, "(final) existe drive_prohibido_bq: Drive con alcohol es 9al-12 y espera el OK del fundador (F7); este guardián se actualiza con ese OK");
  const dp = sinSql(ultimaFn("drive_prohibido"));
  if (!dp) falla(G, DIR, 0, "(final) falta drive_prohibido");
  else {
    if (/\b(drive_ok|uber_ok|business_alcohol_rules|alcohol_licencia_vigente|alcohol_puede_vender|repartidor_puede_alcohol|flag_en_ciudad|feature_flags|platform_config|cfg_int)\b/.test(dp))
      falla(G, DIR, 0, "(final) drive_prohibido consulta la licencia, la regla del negocio o un interruptor: hoy un artículo de 21+ nunca va por Drive, sin condiciones");
    if (!/x\.age_min > 0[^;]*;\s*if found then return jsonb_build_object\('motivo', 'articulo', 'clase', 'alcohol'/.test(dp))
      falla(G, DIR, 0, "(final) drive_prohibido ya no rechaza todo artículo de 21+ como alcohol (Drive nunca lo lleva hoy)");
  }
  {
    const sinTabla = quitarFns(todo, ["business_alcohol_rules_antes"]).replace(/create table if not exists business_alcohol_rules \([\s\S]*?\n\);/, "");
    if (/\b(drive_ok|uber_ok)\b/.test(sinTabla)) falla(G, DIR, 0, "(final) la base lee drive_ok o uber_ok fuera de business_alcohol_rules y su disparador: abrir Drive o Uber al alcohol es 9al-12 (F7)");
    for (const f of codigo) if (/^apps\/web\/lib\//.test(f) && existsSync(f) && /\b(drive_ok|uber_ok)\b/.test(sinComent(f))) falla(G, f, 0, "(final) una lib nombra drive_ok o uber_ok: Drive y Uber con alcohol son 9al-12 (F7)");
  }
  {
    const ba = sinSql(ultimaFn("business_alcohol_rules_antes")).replace(/\s+/g, " ");
    if (!ba.includes("if new.actor = 'negocio' then") || !ba.includes("if new.drive_ok is distinct from coalesce(prev.drive_ok, false) or new.uber_ok is distinct from coalesce(prev.uber_ok, false) then raise exception"))
      falla(G, M442, 0, "(final) business_alcohol_rules_antes: drive_ok y uber_ok solo los cambia el equipo (el negocio solo repite lo que había)");
  }
  for (const fn of ["alcohol_quien_lleva", "alcohol_quien_lleva_op"]) {
    const b = sinSql(ultimaFn(fn));
    const salidas = [...b.matchAll(/\bthen '(\w+)'/g)].map((m) => m[1]);
    if (!b || !salidas.length || salidas.some((s) => s !== "repartidor") || /'(drive|doordash|uber|independiente|mandao|envio)'/i.test(b))
      falla(G, DIR, 0, `(final) ${fn} responde algo distinto de «repartidor»: hoy el alcohol lo lleva solo el repartidor fijo del negocio (nunca Drive, Uber, el independiente ni Mandao)`);
  }
  const M270 = `${DIR}/0270_envios_mandao_tramos.sql`;
  if (!existsSync(M270) || !/\{"k":"alcohol",/.test(readFileSync(M270, "utf8"))) falla(G, M270, 0, "(final) la lista de fábrica de lo que no se manda por Envíos y Mandao trae el alcohol");

  // ── (11) Sin EBT ni cupones sobre el alcohol ──
  const PA = "apps/web/app/panel/acciones-alcohol.ts", pa = existsSync(PA) ? sinComent(PA) : "";
  const cls = /`update items set alcohol_class = \$3,[^`]*`/.exec(pa)?.[0] ?? "";
  if (!cls || !/\bebt = false\b/.test(cls)) falla(G, PA, 0, "(final) clasificar un artículo como alcohol le quita el EBT en la misma sentencia (ebt = false)");
  const MER = "apps/web/lib/mercado.ts";
  if (existsSync(MER) && /\bcupon\w*\(/i.test(sinComent(MER))) falla(G, MER, 0, "(final) el pedido del mercado aplica un cupón: que excluya el alcohol como pedir.ts (baseCupon) y actualiza este guardián a la vez");

  // ── (12) Ninguna tabla de alcohol guarda la fecha de nacimiento ni una ID ──
  const tablasAlc = new Set();
  for (const x of desde("0438")) {
    const t = txt.get(x).toLowerCase();
    for (const m of t.matchAll(/create table if not exists (\w+) \(([\s\S]*?)\n\);/g)) {
      const tb = m[1], esAlc = /alcohol|age_attest/.test(tb);
      if (esAlc) tablasAlc.add(tb);
      for (const l of m[2].split("\n")) {
        const c = l.trim(); if (!c || /^(constraint|check|unique|primary|foreign|and|or)\b/.test(c) || c.startsWith(")")) continue;
        const [col, tipo = ""] = c.split(/\s+/);
        if (ID_PERSONAL.test(col)) falla(G, `${DIR}/${x}`, 0, `(final) ${tb}.${col}: la app no guarda la fecha de nacimiento ni datos de una identificación (solo el resultado)`);
        if (!esAlc) continue;
        if (/^date\b/.test(tipo) && !FECHAS_OK.has(`${tb}.${col}`)) falla(G, `${DIR}/${x}`, 0, `(final) ${tb}.${col} es una fecha que este guardián no conoce: en una tabla de alcohol solo los vencimientos que se nombran (nunca la de nacimiento)`);
        if (DOC_COL.test(col) && !/^bool/.test(tipo) && !DOCS_OK.has(`${tb}.${col}`)) falla(G, `${DIR}/${x}`, 0, `(final) ${tb}.${col} guarda un archivo que este guardián no conoce: en una tabla de alcohol solo el documento de la licencia y la constancia RAMP (nunca una ID)`);
      }
    }
    for (const m of t.matchAll(/alter table (?:if exists )?(?:only )?(?:public\.)?(\w+) add column (?:if not exists )?(\w+)\s+([\w()]+)/g)) {
      const [, tb, col, tipo] = m;
      if (ID_PERSONAL.test(col)) falla(G, `${DIR}/${x}`, 0, `(final) ${tb}.${col}: la app no guarda la fecha de nacimiento ni datos de una identificación (solo el resultado)`);
      if (/alcohol|age_attest/.test(tb) && /^date\b/.test(tipo) && !FECHAS_OK.has(`${tb}.${col}`)) falla(G, `${DIR}/${x}`, 0, `(final) ${tb}.${col} es una fecha que este guardián no conoce: en una tabla de alcohol solo los vencimientos que se nombran (nunca la de nacimiento)`);
      if (/alcohol|age_attest/.test(tb) && DOC_COL.test(col) && !/^bool/.test(tipo) && !DOCS_OK.has(`${tb}.${col}`)) falla(G, `${DIR}/${x}`, 0, `(final) ${tb}.${col} guarda un archivo que este guardián no conoce: en una tabla de alcohol solo el documento de la licencia y la constancia RAMP (nunca una ID)`);
    }
  }
  for (const tb of ["alcohol_licenses", "alcohol_license_events", "alcohol_rules", "business_alcohol_rules", "age_attestations", "alcohol_id_checks", "driver_alcohol_certs"])
    if (!tablasAlc.has(tb)) falla(G, M442, 0, `(final) no encuentro la tabla ${tb} en las migraciones del alcohol (¿cambió su forma? actualiza este guardián)`);
}

// Solo: «node guardianes/fragmentos/alcohol-final.mjs» desde la raíz del repo (mismo formato de salida que run.mjs).
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const { execSync } = await import("node:child_process");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  const sinComent = (f) => fs.readFileSync(f, "utf8").replace(/\/\*(?=["'`])/g, "/_").replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
  const ultimaFn = (nombre) => { let b = ""; for (const x of fs.readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).sort()) { const t = fs.readFileSync(`packages/db/migrations/${x}`, "utf8"); const re = new RegExp(`create or replace function ${nombre}\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$`, "g"); for (const m of t.matchAll(re)) b = m[1]; } return b; };
  const archivos = [...new Set(execSync("git ls-files -z --cached --others --exclude-standard", { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }).split("\0"))].filter((f) => f && fs.existsSync(f));
  const codigo = archivos.filter((f) => /^(apps|packages|services|guardianes|infra|scripts|\.github)\//.test(f) && /\.(tsx?|jsx?|mjs|cjs|css|sh|ya?ml|json)$/.test(f));
  alcoholFinal({ readFileSync: fs.readFileSync, readdirSync: fs.readdirSync, existsSync: fs.existsSync, falla, ultimaFn, sinComent, codigo, archivos });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (fragmento del cierre del alcohol) — sin fallos`);
}
