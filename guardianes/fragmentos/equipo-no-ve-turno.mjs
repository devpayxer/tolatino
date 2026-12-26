// Iglesias, Ig-6 · Guardián equipoNoVeTurno: el equipo de To'Latino no ve de quién es un turno: ni en la base, ni por la lista del lugar, ni en «Ver como», ni en el archivo que arma, ni en los avisos enviados.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesEquipoNoVeTurno.cjs. Lo que pasa de verdad en la base: pruebas/e2e/fe-turnos.cjs.
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
const G = "equipoNoVeTurno";
export const NOMBRE = G;
const M = "packages/db/migrations/", limpio = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
/* La ÚLTIMA definición de una función de la base, en cualquier migración (una posterior no la puede aflojar sin que se vea). */
function ultima(readFileSync, fn) {
  let r = "";
  for (const f of readdirSync(M).filter((x) => x.endsWith(".sql")).sort()) {
    const s = readFileSync(M + f, "utf8"); if (!s.includes(`function ${fn}(`)) continue;
    for (const m of s.matchAll(new RegExp(`create (?:or replace )?function ${fn}\\(([\\s\\S]*?)\\$\\$([\\s\\S]*?)\\$\\$`, "gi"))) r = limpio(m[0]);
  }
  return r;
}
/* El código de verdad, no una copia: se transpila con el typescript del repo y se ejecuta. */
const correr = (ts, dame, args = {}) => { const T = createRequire(process.cwd() + "/package.json")("typescript"); return new Function(...Object.keys(args), `${T.transpileModule(ts, { compilerOptions: { target: "ES2022", module: "ESNext" } }).outputText.replace(/^export /gm, "")}\nreturn ${dame};`)(...Object.values(args)); };

export function equipoNoVeTurno({ readFileSync, existsSync, falla }) {
  const M1 = M + "1025_turnos_de_ayuda.sql", L = "apps/web/lib/turnos.ts";
  if (!existsSync(M1) || !existsSync(L)) return falla(G, M1, 0, "faltan los turnos de la ayuda (1025 o lib/turnos.ts)");
  const lee = (f) => readFileSync(f, "utf8"), pide = (t, f, x, que) => { if (!(typeof x === "string" ? t.includes(x) : x.test(t))) falla(G, f, 0, que); };
  const t1 = limpio(lee(M1)), F = M + "1026_turnos_de_ayuda_funciones.sql", J = "packages/db/rls.json", rls = JSON.parse(lee(J)).activas;
  const US = "(coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false))";
  for (const t of ["aid_turns", "aid_turn_again"]) {
    if (rls[t]?.politica !== "turno") falla(G, J, 0, `${t}: su política es «turno» (su dueño y el sistema; el equipo, nunca)`);
    pide(t1, M1, `create policy acceso on ${t} to tolatino_app using ${US} with check ${US};`, `${t}: la leen su dueño y el sistema, nadie más`);
    pide(t1, M1, `alter table ${t} force row level security`, `${t}: con RLS forzada`);
  }
  pide(ultima(readFileSync, "aid_exigir_miembro"), F, "if exists (select 1 from staff_members s where s.user_id = p_miembro and s.status = 'active') then raise exception", "quien es del equipo no abre la lista ni con su propia cuenta");
  // Conducta: las consultas que recibe el equipo, armadas con el código de verdad.
  const X = "apps/web/lib/datos/exportar.ts", x = lee(X), a = x.indexOf("const OCULTO_AL_EQUIPO"), fin = ".map(sinAvisosDeTurno);", z = x.indexOf(fin, a);
  if (a < 0 || z < 0) falla(G, X, 0, "paraElEquipo ya no quita los turnos ni sus avisos");
  else {
    const f = correr(`type Consulta = any;\n${x.slice(a, z + fin.length)}`, "paraElEquipo", { TABLA_FILA: "health_queue", TABLA_ESPERA: "health_waits", OPERACION_DELICADA: (t) => `delicada(${t})`, CASO_DELICADO: (o, b) => `caso_delicado(${o}, ${b})`, NEGOCIO_DELICADO: (b) => `negocio_delicado(${b})`, SOPORTE_DELICADO: (k) => `soporte_delicado(${k})`, SIN_DE_QUE: (k) => `sin_de_que(${k})`, DESTINO: (t, c) => `destino_delicado(${t}.${c})` });
    const q = (tabla) => ({ nombre: tabla, tabla, args: [1], fuera: new Set(), sql: `select * from "${tabla}" where "user_id" = $1::uuid order by "${tabla}"."id"` });
    const r = f([q("aid_turns"), { ...q("aid_turn_again"), siHay: true, nombre: "cuenta-fusionada-1/ayuda" }, q("notifications"), q("user_addresses"), q("health_queue"), q("health_waits")]);
    if (r.some((y) => /health_(queue|waits)/.test(y.sql))) falla(G, X, 0, "el archivo del equipo trae la fila o la lista de espera de un consultorio");
    if (r.some((y) => /aid_turn/.test(y.sql + y.nombre) || y.nombre.includes("ayuda"))) falla(G, X, 0, "el archivo del equipo trae los turnos (ni la parte vacía: ya diría que la persona pidió ayuda)");
    if (!r.find((y) => y.tabla === "notifications")?.sql.includes(`where tpl not in ('turno_hora', 'turno_cambio') and "user_id"`)) falla(G, X, 0, "el archivo del equipo trae los avisos de turno");
    if (r.length !== 2 || r.find((y) => y.tabla === "user_addresses")?.sql !== q("user_addresses").sql) falla(G, X, 0, "paraElEquipo cambió lo que no es de turnos");
    const raro = f([{ ...q("notifications"), sql: `select * from notifications n join users u on true order by n.id` }])[0].sql;
    if (!raro.includes("and false")) falla(G, X, 0, "si la consulta de avisos cambia de forma, no sale ninguno");
  }
  pide(x, X, "paraElEquipo(await datosDeCuenta(", "el archivo que arma el equipo pasa por paraElEquipo");
  const V = "apps/web/app/admin/acciones-usuarios.ts"; pide(lee(V), V, "paraElEquipo(", "«Ver como» pasa por paraElEquipo");
  const N = "apps/web/lib/admin-notif.ts", n = lee(N);
  for (const m of n.matchAll(/from notifications n join users[^`]*`/g)) if (!m[0].includes("n.tpl not in ('turno_hora', 'turno_cambio')")) falla(G, N, 0, "Notificaciones › Envíos no lista los avisos de turno con su persona");
  // Ninguna cifra de avisos del Super Admin cuenta los de turno, ni por plantilla ni en un total (la resta diría cuántos fueron).
  const ADM = readdirSync("apps/web/lib").filter((y) => /^(admin|reporte|analitica)[\w-]*\.ts$/.test(y)).map((y) => `apps/web/lib/${y}`).concat("apps/web/lib/push/admin.ts");
  let vistos = 0;
  for (const f of ADM) for (const m of lee(f).matchAll(/from (notifications|push_cifras_dia|push_deliveries)\b(.*?)(?=\bfrom\b|`)/gs)) { vistos++; if (!m[2].includes("tpl not in ('turno_hora', 'turno_cambio')") && !/\btpl = '(?!turno_)/.test(m[2])) falla(G, f, 0, `una cifra de ${m[1]} cuenta los avisos de turno`); }
  if (vistos < 8) falla(G, "apps/web/lib/push/admin.ts", 0, `solo encuentro ${vistos} consultas de avisos en el Super Admin: el guardián dejó de verlas`);
  const FU = "apps/web/lib/datos/fusionar.ts"; pide(lee(FU), FU, "select aid_turnos_fusionar($1, $2)", "fusionar mueve los turnos por su función, sin anotarlos en account_merges");
  const l = lee(L), ct = l.slice(l.indexOf("export async function conteoTurnos"), l.indexOf("/* ── El barrido"));
  if (!/from aid_turn_counts/.test(ct) || /aid_turns|user_id/.test(ct)) falla(G, L, 0, "el Super Admin solo lee el conteo por día");
  for (const fn of ["misTurnos", "panelTurnos", "listaDeHoy"]) if (!new RegExp(`export async function ${fn}[^\\n]*\\n  if \\(soloLectura\\(\\)\\) return`).test(l)) falla(G, L, 0, `${fn}: en la vista del equipo sale vacío`);
}
