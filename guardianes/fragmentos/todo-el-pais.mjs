// Carril PAÍS (DG, 23 dic; docs/diseno/plan/todo-el-pais.md §4) · Guardián todoElPais: la app es para todo Estados Unidos. La hora de una cosa sale de su ciudad (cities.timezone) y su estado
// de cities.state; ni una zona ni un estado se escriben a mano. Por línea, sin comentarios, en apps/web/(lib|app) y en las migraciones desde la 0780:
//   (1) zona: un nombre de zona entre comillas («America/New_York» o cualquier otro), ZONA_CASA, o hoyEn() sin zona. Vale solo: de RESPALDO de la zona de verdad (coalesce(…timezone…, zona),
//       ?? o ||), en una línea de la CASA o como filtro con MARGEN (listas cerradas, por trozo de línea y con su motivo).
//       fechaCasa (lib/zona.ts), la hora de la casa con nombre, vale solo en el Super Admin (apps/web/app/admin) y en una fila que no sea de un lugar.
//   (2) formato: una fecha escrita con toLocale(Date|Time)String o Intl.DateTimeFormat sin timeZone (sale en la del teléfono, y en el servidor en la del proceso). Se usa fechaEn (lib/zona.ts).
//   (3) estado: «PA», Pensilvania o Pennsylvania en el código.
//   (4) sinzona (OA, 2 ene): un instante escrito con to_char sin «at time zone», o el día de AHORA (o de un instante) sacado en UTC con toISOString().slice(0, 10).
// De la casa, línea por línea (OA, aprobadas por quien organiza): guardianes/todo-el-pais.json › casa, {archivo: [[la línea entera, motivo]]}. Vale SOLO para lo que ningún negocio,
// cliente, repartidor ni organizador ve ni de lo que depende. Una entrada cuya línea ya no existe hace fallar.
// Lo que falta por cambiar está en guardianes/todo-el-pais.json, por archivo: una línea más falla. Quitar una nunca estorba
// a quien la quita; el carril PAÍS baja luego el número. La lista solo baja: TOPES.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesTodoElPais.cjs. Los números de hoy: node guardianes/fragmentos/todo-el-pais.mjs --contar
import { pathToFileURL } from "node:url";
const G = "todoElPais", J = "guardianes/todo-el-pais.json", MIG = "packages/db/migrations";
export const NOMBRE = G;
const TOPES = { zona: 7, formato: 4, estado: 39, sinzona: 1 };
// [archivo, trozo de la línea ("" = el archivo entero), motivo]
const CASA = [
  ["apps/web/lib/zona.ts", "", "define ZONA_CASA y da formato"],
  ["apps/web/lib/fecha-local.ts", "", "hoyEn: el valor por defecto, que (1) vigila en cada llamada"],
  ["apps/web/lib/zona-servidor.ts", "?? ZONA_CASA : ZONA_CASA)", "sin persona, negocio o ciudad: la de la casa"],
  ["apps/web/lib/ciudades/comun.ts", "", "la lista de zonas que se pueden elegir"],
  ["apps/web/app/admin/TextosPaginas.tsx", "timeZone: ZONA_CASA", "el día en que To'Latino publica un texto"],
  ["apps/web/app/admin/acciones-tx.ts", "${hoyEn()}.csv", "el nombre del archivo que baja el equipo"],
  ["apps/web/app/admin/acciones-eventos.ts", "${hoyEn()}.csv", "el nombre del archivo que baja el equipo"],
  ["apps/web/app/admin/acciones-analitica.ts", "${hoyEn()}.csv", "el nombre del archivo que baja el equipo"],
  ["apps/web/lib/moderacion.ts", "if (!r) return { kind: null", "la persona no existe: no hay sanción ni fecha que mostrar"],
  ["apps/web/app/(app)/_legal/PaginaLegal.tsx", "timeZone: ZONA_CASA", "la fecha de una versión legal es de To'Latino"],
  ["apps/web/app/(app)/beta/apk/[ficha]/BajarApk.tsx", "timeZone: ZONA_CASA", "el enlace del equipo, sin cuenta ni ciudad"],
];
// La consulta acota con el día de la casa para usar el índice y DECIDE con la zona de la ciudad: [archivo, trozo, lo que tiene que haber en el archivo]
const MARGEN = [ // el trozo lleva los DOS topes: estrecharlos hace fallar
  ["apps/web/lib/licencias.ts", "l.expires_on between (now() at time zone 'America/New_York')::date - 8 and (now() at time zone 'America/New_York')::date + 31", "fecha_en_ciudad(l.city_id"],
  ["apps/web/lib/licencias.ts", "al.expires_on between (now() at time zone 'America/New_York')::date - 1 and (now() at time zone 'America/New_York')::date + 31", "fecha_en_ciudad(al.city_id"],
  ["apps/web/lib/licencias.ts", "al.expires_on between (now() at time zone 'America/New_York')::date - 61 and (now() at time zone 'America/New_York')::date + 1", "al.expires_on >= fecha_en_ciudad(al.city_id"],
  ["apps/web/lib/mandao-barrido.ts", "r.next_on <= (now() at time zone 'America/New_York')::date + 2 order by", "M.pedirCadaSemana"],
  ["apps/web/lib/papeles-admin.ts", "+ 31", "hoy_en_ciudad("], ["apps/web/lib/repartidor-papeles.ts", "+ 31", "hoy_en_ciudad("],
];
const ZONA = /(['"`])(?:(?:America|US|Pacific|Atlantic|Canada|Etc)\/[A-Za-z0-9_+\-/]+|[ECMP][SD]T|EST5EDT|CST6CDT|MST7MDT|PST8PDT)\1|\bZONA_CASA\b|\bfechaCasa\b|\bZONAS_HORARIAS\[|\bhoyEn\(\s*(?:\)|undefined\b|null\b)|\btz\?:|timeZone: undefined|resolvedOptions\(\)\.timeZone/;
const FORMATO = /\.toLocale(?:Date|Time)String\(|\bIntl\.DateTimeFormat\(|new Date\((?:[^()]|\([^()]*\))*\)\.toLocaleString\(|\.get(?:Hours|Date|Day|Month)\(\)|\.setHours\(|\.toDateString\(\)/;
/* Sale en la zona de la sesión de la base, o en el día de UTC: las dos se callan mientras el servidor esté en la hora del Este. */
const SIN_ZONA_SQL = /\bto_char\(\s*(?:\w+\.)?(?:\w+_at|now\(\)|clock_timestamp\(\))\s*,/i;
const NO_INSTANTE = [ // columnas que terminan en _at y NO son un instante: [archivo, trozo, motivo]
  ["apps/web/lib/puerta-flujo.ts", "to_char(r.door_close_at", "time: la hora local de cerrar la puerta"],
  ["apps/web/lib/compa/admin-compa.ts", "to_char(priced_at", "date: el día en que se miró el precio"],
];
const DIA_UTC = /new Date\((?:Date\.now\(\)|Date\.parse\([A-Za-z_.]+\)\s*[-+]).*\.toISOString\(\)\.slice\(0,\s*10\)/;
const ESTADO = /(['"`])PA\1|, PA\b|Pensilvania|Pennsylvania/;

/* Quita los respaldos: coalesce(… timezone …, 'zona') con sus paréntesis bien casados, y «?? zona» o «|| zona». Conserva los saltos de línea. */
function sinRespaldo(t) {
  let i = 0, s = t;
  while ((i = s.indexOf("coalesce(", i)) >= 0) {
    let n = 0, k = i + 8;
    for (; k < s.length; k++) { if (s[k] === "(") n++; else if (s[k] === ")" && --n === 0) break; }
    const d = s.slice(i, k + 1), m = /,\s*'America\/New_York'\)$/.exec(d);
    if (m && /timezone|\btz\b|zona/i.test(d.slice(0, m.index))) s = s.slice(0, i + m.index) + d.slice(m.index).replace(/[^\n]/g, " ") + s.slice(k + 1);
    i += 9;
  }
  return s.replace(/(\?\?|\|\|)\s*hoyEn\(\)/g, "$1 _").replace(/(\b\w*(?:tz|zona|timezone|\.z)\s*(?:\?\?|\|\|))\s*(?:ZONA_CASA\b|(["'`])America\/New_York\2)/gi, "$1 _");
}
function contar({ archivos, sinComent, readFileSync }, deLaCasa = JSON.parse(readFileSync(J, "utf8")).casa ?? {}) {
  const r = { zona: {}, formato: {}, estado: {}, sinzona: {} }, mal = [];
  const pon = (k, f, i) => (r[k][f] ??= []).push(i + 1);
  for (const f of archivos) {
    const mig = f.startsWith(`${MIG}/`) && f.endsWith(".sql") && Number(f.slice(MIG.length + 1, MIG.length + 5)) >= 780;
    if (!mig && !(/^apps\/web\/(lib|app)\/.+\.tsx?$/.test(f) && !/^apps\/web\/app\/(\([^)]*\)\/)?diseno-/.test(f))) continue;
    const t = mig ? readFileSync(f, "utf8").replace(/--[^\n]*/g, "").replace(/\binsert into [^;]*;/gi, (x) => x.replace(/\bPA\b/g, "__")) : sinComent(f), casa = CASA.filter((c) => c[0] === f), mg = MARGEN.filter((c) => c[0] === f);
    if (!/New_York|ZONA_CASA|fechaCasa|hoyEn\(\)|toLocale|DateTimeFormat|\bPA\b|Pensilvania|Pennsylvania|["'`](America|US|Pacific|Atlantic|Canada|Etc)\/|[A-Z]{3}\d[A-Z]{3}|["'`][ECMP][SD]T["'`]|ZONAS_HORARIAS\[|hoyEn\(|\btz\?:|timeZone|\.get(Hours|Date|Day|Month)\(|setHours|toDateString|to_char\(|toISOString/i.test(t)) continue;
    const lineas = [...(deLaCasa[f] ?? [])], R = lineas.length ? readFileSync(f, "utf8").split("\n") : [];
    const adm = f.startsWith("apps/web/app/admin/"), L = t.split("\n"), S = sinRespaldo(adm ? t.replace(/\bfechaCasa\b/g, "_") : t).split("\n");
    S.forEach((l, i) => {
      if (/^\s*import\b/.test(l) && !/(ZONA_CASA|fechaCasa) as\b/.test(l)) return;
      if (ZONA.test(l) && !casa.some((c) => L[i].includes(c[1]))) {
        const m = mg.find((c) => L[i].includes(c[1])), k = lineas.findIndex(([linea]) => linea === R[i]?.trim());
        if (m) { if (!t.includes(m[2])) mal.push([f, i + 1]); }
        else if (k >= 0) lineas.splice(k, 1);   // de la casa, ESA línea y una sola vez: otra igual, o una nueva en el mismo archivo, cuenta
        else pon("zona", f, i);
      }
      if (!mig && FORMATO.test(l) && !/timeZone/.test(l) && !casa.some((c) => c[1] === "")) pon("formato", f, i);
      if (ESTADO.test(l)) pon("estado", f, i);
      if ((SIN_ZONA_SQL.test(l) && !NO_INSTANTE.some((c) => c[0] === f && L[i].includes(c[1]))) || (!mig && DIA_UTC.test(l))) pon("sinzona", f, i);
    });
  }
  return { r, mal };
}
const DICE = {
  zona: "una zona horaria escrita a mano: usa la de su ciudad (en la base zona_ciudad(), zona_negocio() o zona_persona(); en la app fechaEn(…, tz) y hoyEn(tz), lib/zona.ts)",
  formato: "una fecha sin decir en qué zona sale: usa fechaEn(…, tz) de lib/zona.ts",
  sinzona: "sale en la zona de la base o en el día de UTC: di la zona del lugar («at time zone …» en SQL; hoyEn(tz, fecha) en la app)",
  estado: "nombra un estado: la app es para todo el país; el estado sale de cities.state y una regla legal, de su tabla por estado",
};
export function todoElPais({ falla, sinComent, readFileSync, existsSync, archivos }) {
  if (!existsSync(J)) return falla(G, J, 0, "falta la lista de lo que queda por cambiar");
  const P = JSON.parse(readFileSync(J, "utf8")), { r, mal } = contar({ archivos, sinComent, readFileSync });
  for (const [f, i] of mal) falla(G, f, i, "un filtro con margen que ya no decide con la zona de la ciudad");
  for (const [f, L] of Object.entries(P.casa ?? {})) {
    const hay = existsSync(f) ? readFileSync(f, "utf8").split("\n").map((l) => l.trim()) : [];
    for (const [linea, motivo] of L) {
      const k = hay.indexOf(linea);
      if (k < 0) falla(G, f, 0, `la lista de la casa tiene una línea que ya no existe: quítala (${linea.slice(0, 80)})`); else hay.splice(k, 1);
      if (String(motivo ?? "").length < 10) falla(G, J, 0, `una línea de la casa sin su motivo (${f})`);
    }
  }
  for (const k of ["zona", "formato", "estado", "sinzona"]) {
    const lista = P[k] ?? {}, suma = Object.values(lista).reduce((a, n) => a + n, 0);
    if (suma > TOPES[k]) falla(G, J, 0, `la lista de «${k}» creció (${suma}, tope ${TOPES[k]}): solo baja`);
    for (const f of new Set([...Object.keys(lista), ...Object.keys(r[k])])) {
      const hay = r[k][f] ?? [], n = lista[f] ?? 0;
      if (hay.length > n) falla(G, f, hay[hay.length - 1], `${DICE[k]} (hay ${hay.length}, permitidas ${n}; líneas ${hay.slice(0, 12).join(", ")})`);
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes("--contar")) {
  const { readFileSync } = await import("node:fs"), { execSync } = await import("node:child_process");
  const archivos = execSync("git ls-files -z --cached --others --exclude-standard", { encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean);
  const sinComent = (f) => readFileSync(f, "utf8").replace(/\/\*(?=["'`])/g, "/_").replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
  const { r } = contar({ archivos, sinComent, readFileSync });
  const o = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Object.fromEntries(Object.keys(v).sort().map((f) => [f, v[f].length]))]));
  console.log(JSON.stringify(o, null, 1));
  console.error(Object.entries(o).map(([k, v]) => `${k}: ${Object.values(v).reduce((a, n) => a + n, 0)}`).join(" · "));
}
