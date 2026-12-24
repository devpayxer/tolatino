// 24 dic · Seguridad · S-75 · Guardián salidaSinValores (datos personales): lo que la app deja escrito de un error, en su tabla y en la salida del proceso.
//   (1) corre el código de verdad (lib/errores/tapar.ts, rutas-con-codigo.ts, salida.ts y lib/nativo/reporte.ts) con casos fijos: lo que va detrás de una ruta con
//       código se tapa sea cual sea su forma, en la ruta y en el texto; los valores de una fila, enteros entre sus paréntesis; de un error queda el motivo
//       (mensaje, stack, código, tabla, restricción) y ningún otro campo;
//   (2) instrumentation.ts pone la salida al arrancar, justo después del candado y antes de la primera consulta;
//   (3) nadie en la app escribe en la salida por otro camino (process.stdout / process.stderr), ni guarda otra lista de rutas con código.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesSalidaSinValores.cjs. Prueba: pruebas/e2e/registro-app.cjs.
import { createRequire } from "node:module";
const G = "salidaSinValores", E = "apps/web/lib/errores/", L = `${E}rutas-con-codigo.ts`, T = `${E}tapar.ts`, S = `${E}salida.ts`, N = "apps/web/lib/nativo/reporte.ts", I = "apps/web/instrumentation.ts", C = "apps/web/lib/compa/tapar.ts";
export const NOMBRE = G;

export function salidaSinValores({ readFileSync, existsSync, archivos, falla, sinComent }) {
  for (const f of [L, T, S, N, I, C]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza");
  const pide = createRequire(import.meta.url), ts = pide("typescript"), M = {};
  const cargar = (f, otros) => {
    const js = ts.transpileModule(readFileSync(f, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, m = { exports: {} };
    new Function("module", "exports", "require", js)(m, m.exports, (n) => otros[n] ?? (n === "server-only" ? {} : n.startsWith("node:") ? pide(n) : {}));
    return m.exports;
  };
  let en = L;
  try {
    M.l = cargar(L, {}); en = T; M.t = cargar(T, { "../compa/tapar": cargar(C, {}), "./rutas-con-codigo": M.l });
    en = S; M.s = cargar(S, { "./tapar": M.t }); en = N; M.n = cargar(N, { "../errores/rutas-con-codigo": M.l, "./puente": { plugin: () => null } });
  } catch (e) { return falla(G, en, 0, `no se deja cargar: ${String(e?.message ?? e).slice(0, 160)}`); }
  const es = (f, que, dio, espera) => { if (dio !== espera) falla(G, f, 0, `${que}: dio «${String(dio).slice(0, 160)}» y es «${espera}»`); };
  const { familiaRuta, taparError } = M.t;
  // (1) La ruta.
  for (const r of M.l.RUTAS_CON_CODIGO) for (const c of ["QWERTYU", "abc", "a.b", "K7M2"]) {
    es(T, `familiaRuta de /${r}/…`, familiaRuta(`/${r}/${c}/zz`), `/${r.replace(/\/v1(?=\/)/, "/:n")}/:n/:n`);
    es(T, `el texto con /${r}/…`, taparError(`fallo en /${r}/${c} al abrir`, 200), `fallo en /${r}/:token al abrir`);
  }
  for (const r of ["//envio//QWERTY", "/%65nvio/QWERTY", "/envio%2FQWERTY", "/x/../envio/QWERTY", "/envio/QWERTY?x=1", "/envio/./QWERTY"]) es(L, `familiaRuta de ${r}`, familiaRuta(r), "/envio/:n");
  es(L, "todos los tramos de detrás", familiaRuta("/envio/abc/def"), "/envio/:n/:n");
  es(L, "familiaRuta sin poder leerla", familiaRuta("/envio/%E0%A4%A"), "/:n");
  for (const [a, b] of [["/", "/"], ["/envio", "/envio"], ["/eventos", "/eventos"], ["/pedido/P-12", "/pedido/:n"], ["/n/tacos", "/n/tacos"], ["/soporte?x=1", "/soporte"]]) es(T, `familiaRuta de ${a}`, familiaRuta(a), b);
  es(N, "la pantalla del registro técnico", M.n.familia("/envio/QWERTY?x=1"), "/envio/:n"); es(N, "… y una con número", M.n.familia("/pedido/P-12"), "/pedido/:n");
  for (const t of ["    at x (/_next/static/chunks/app/envio/[token]/page-ab.js:1:23)", "    at y (app/(app)/cuenta/boletos/MisBoletos.tsx:12:3)"]) es(T, "los archivos del sitio en un stack", taparError(t, 300), t);
  // (1) Los valores de una fila.
  for (const [a, b] of [
    ['Key (nombre, zona)=(Lina (la de Ana) Paz, 18201) already exists.', 'Key (…)=(…) already exists.'],
    ['Key (nombre)=(Lina\nPaz) is not present in table "users".', 'Key (…)=(…) is not present in table "users".'],
    ["antes Failing row contains (12, Lina Paz, Calle Uno). Dos, null).", "antes Failing row contains (…)"], ["Key (nombre)=(Lina Pa", "Key (…)=(…)"],
    ["Failing row contains (12, Lina Paz).\n    at a (/app/x.js:1:2)", "Failing row contains (…)\n    at a (/app/x.js:1:2)"],
  ]) es(T, "los valores de una fila", taparError(a, 500), b);
  // (1) La salida.
  const e = Object.assign(new Error('duplicate key value violates unique constraint "zz_uno"'), { code: "23505", table: "zz_tabla", constraint: "zz_uno", detail: "Key (nombre)=(Zorzal) already exists.", where: "PL/pgSQL Zorzal", internalQuery: "select 'Zorzal'", parametros: ["Zorzal"] });
  const f = new Error("fuera", { cause: e }), dichos = [], c = Object.fromEntries(["error", "warn", "log", "info", "debug"].map((m) => [m, (...a) => dichos.push(pide("node:util").format(...a))]));
  try {
    M.s.ponerSalida(c); M.s.ponerSalida(c);
    c.error(e); c.warn(" ⨯", e); c.log("x", { e, l: [e] }); c.error(f); c.error(new AggregateError([e], "varios")); c.info(`x: ${e.message} · ${e.detail}`); c.debug("%s y", "/envio/QWERTY");
  } catch (x) { return falla(G, S, 0, `ponerSalida se cayó: ${String(x?.message ?? x).slice(0, 160)}`); }
  if (dichos.length !== 7) falla(G, S, 0, `de 7 anotaciones salieron ${dichos.length}`);
  if (dichos.some((x) => /Zorzal|QWERTY/.test(x))) falla(G, S, 0, "un error escribe en la salida un campo que no es de la lista, o un valor sin tapar");
  if (dichos.slice(0, 5).some((x) => !['violates unique constraint "zz_uno"', "code: 23505", "table: zz_tabla", "constraint: zz_uno"].every((y) => x.includes(y)) || !/\n\s+at /.test(x))) falla(G, S, 0, "de un error queda el motivo: su mensaje, su stack, el código, la tabla y la restricción (también en su causa y en los que junta)");
  if (e.detail !== "Key (nombre)=(Zorzal) already exists.") falla(G, S, 0, "el error no se toca: quien lo atrapa lo lee entero");
  // (2)
  const i = sinComent(I).replace(/\s+/g, " "), pone = i.indexOf('if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") (await import("./lib/errores/salida")).ponerSalida();');
  if (pone < 0 || pone < i.indexOf("exigirEntorno()") || pone > i.indexOf("DB_ACCESO_LLAVE") || pone > i.indexOf('import("./lib/cms")')) falla(G, I, 0, "register() pone la salida (ponerSalida) después del candado y antes de lo demás");
  // (3)
  for (const x of archivos.filter((y) => /^apps\/web\/(?:app|lib)\/.*\.tsx?$|^apps\/web\/[\w-]+\.ts$/.test(y) && existsSync(y))) {
    const t = readFileSync(x, "utf8");
    if (/process\.(?:stdout|stderr)\b/.test(t) && /process\.(?:stdout|stderr)\b/.test(sinComent(x))) falla(G, x, 0, "la app escribe en la salida solo con console (lib/errores/salida.ts lo tapa)");
    if (x !== L && /\bRUTAS_CON_CODIGO\s*=/.test(t)) falla(G, x, 0, `la lista de rutas con código es una: ${L}`);
  }
}
