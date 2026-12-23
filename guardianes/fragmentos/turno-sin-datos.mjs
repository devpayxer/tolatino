// Iglesias, Ig-6 · Guardián turnoSinDatos: un turno guarda un apodo y para cuántos, y nada más; ni sus avisos, ni la auditoría, ni un registro dicen de quién es o en qué lugar.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesTurnoSinDatos.cjs. Lo que pasa de verdad en la base: pruebas/e2e/fe-turnos.cjs.
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
const G = "turnoSinDatos";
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

export function turnoSinDatos({ readFileSync, existsSync, falla }) {
  const M1 = M + "1025_turnos_de_ayuda.sql", L = "apps/web/lib/turnos.ts";
  if (!existsSync(M1) || !existsSync(L)) return falla(G, M1, 0, "faltan los turnos de la ayuda (1025 o lib/turnos.ts)");
  const lee = (f) => readFileSync(f, "utf8"), pide = (t, f, x, que) => { if (!(typeof x === "string" ? t.includes(x) : x.test(t))) falla(G, f, 0, que); };
  const t1 = limpio(lee(M1)), T = /create table if not exists aid_turns \((.*?) constraint /.exec(t1)?.[1] ?? "";
  const cols = [...T.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, "").matchAll(/(?:^|,)\s*([a-z_]+) /g)].map((x) => x[1]).join(" ");
  if (cols !== "id business_id city_id on_date at_min user_id nick people status notice notice_at reminded_at purge_at created_at updated_at") falla(G, M1, 0, `aid_turns solo lleva el apodo y para cuántos: tiene «${cols}»`);
  for (const f of readdirSync(M).filter((x) => x.endsWith(".sql"))) if (/alter table (?:only )?aid_turns\s+(?:[^;]*,\s*)?add\s+(?:column|(?!constraint))/i.test(limpio(lee(M + f)))) falla(G, M + f, 0, "una columna nueva en aid_turns: el turno no guarda nada más de la persona");
  pide(t1, M1, "char_length(nick) between 2 and 20 and nick !~ '[0-9@/:]'", "el apodo: de 2 a 20, sin números ni correos (la base también lo mira)");
  pide(t1, M1, "people between 1 and 12", "para cuántas personas: de 1 a 12");
  // Conducta: el apodo que se acepta y el que no.
  const C = "apps/web/lib/turnos-comun.ts", c = lee(C), fn = /export const apodoOk = [^\n]+\n(?:[^\n]*\n)?export const limpiaApodo = [^\n]+|export const apodoOk = [^\n]+\nexport const limpiaApodo = [^\n]+/.exec(c)?.[0];
  if (!fn) falla(G, C, 0, "no encuentro apodoOk y limpiaApodo");
  else { const { apodoOk, limpiaApodo } = correr(fn, "{ apodoOk, limpiaApodo }");
    for (const x of ["Lupita", "Ñico", "José M.", "Doña Mari", "D'Angelo"]) if (!apodoOk(x)) falla(G, C, 0, `«${x}» es un apodo y no lo acepta`);
    for (const x of ["A", "5705550100", "Ana 5705550100", "ana@correo.com", "x".repeat(21), "", "http://x", " Ana"]) if (apodoOk(x)) falla(G, C, 0, `«${x}» no puede ser un apodo (un teléfono, un correo o de más)`);
    if (/\d|@/.test(limpiaApodo("Ana 570-555 @x"))) falla(G, C, 0, "el campo deja escribir números o un correo"); }
  // Los avisos: neutros, privados, sin SMS, sin decir a qué lugar van.
  const M3 = M + "1027_avisos_de_turno.sql", t3 = limpio(lee(M3)), l = lee(L);
  for (const k of ["turno_hora", "turno_cambio"]) {
    const fila = new RegExp(`\\('${k}', [^\\n]*?\\}'\\)`).exec(t3)?.[0] ?? "";
    if (!/false, 'nunca', true, true, 'cliente', false, null,/.test(fila)) falla(G, M3, 0, `${k}: sin SMS y privado en la pantalla bloqueada`);
    if ((fila.match(/\{\w+\}/g) ?? []).some((v) => v !== "{hora}") || /despensa|iglesia|comida|pantry|church|food/i.test(fila)) falla(G, M3, 0, `${k}: el aviso dice el lugar o de qué es`);
  }
  pide(t3, M3, "check (key not in ('turno_hora', 'turno_cambio') or (push_private and not sms and sms_mode = 'nunca' and not sms_enlace))", "nadie puede volver SMS ni quitar lo privado a los avisos de turno");
  const av = [...l.matchAll(/avisar\(([^;]*?)\)(?: :|;)/g)].map((x) => x[1]);
  if (av.length !== 2 || av.some((x) => !x.includes('href: "/cuenta/turnos", sinSms: true') || /[ {]ref:|deNegocio|actor|unaVez/.test(x))) falla(G, L, 0, "los avisos de turno abren «Mis turnos», sin decir de qué negocio ni de qué turno");
  // Ni los registros ni la auditoría. Conducta: la línea de avisar() que se escribe cuando un aviso falla.
  const AV = "apps/web/lib/avisos.ts", L0 = lee(AV).split("\n"), k0 = L0.findIndex((x) => x.includes("console.error(") && x.includes("${userId}")), linea = k0 > 0 ? `${L0[k0 - 1]}\n${L0[k0]}` : "";
  if (!linea) falla(G, AV, 0, "no encuentro la línea del aviso que no quedó");
  else for (const tpl of ["turno_hora", "turno_cambio", "ord_ok"]) {
    let dicho = ""; correr(`const e: unknown = err;\n${linea}`, "0", { tpl, userId: "LA-PERSONA", err: new Error("Key (user_id)=(DETALLE)"), console: { error: (...a) => { dicho = a.join(" "); } } });
    if (tpl === "ord_ok" ? !dicho.includes("LA-PERSONA") : !dicho.includes(tpl) || /LA-PERSONA|DETALLE/.test(dicho)) falla(G, AV, 0, `${tpl}: si el aviso falla, el registro dice «${dicho}» (el de un turno, sin la persona ni el detalle; los demás, como siempre)`);
  }
  if (!/if \(tpl\.startsWith\("turno_"\)\) console\.error\(`\[avisos\] \$\{tpl\}: el push no se encoló`\);[^\n]*\n\s*else console\.error\(`\[avisos\] \$\{tpl\} \$\{id\}: quedó en la campana, pero el push/.test(lee(AV))) falla(G, AV, 0, "si el push de un turno no se encola, el registro no dice el número del aviso (con él se llega a la persona)");
  if ((l.match(/console\./g) ?? []).length !== 1 || !/console\.error\(`\[turnos\] \$\{que\}: \$\{typeof code === "string" && \/\^\[0-9A-Z\]\{5\}\$\/\.test\(code\) \? code : "error"\}`\)/.test(l)) falla(G, L, 0, "un error de turnos deja solo su código en el registro, nunca su detalle (la llave del índice trae a la persona)");
  for (const m of l.matchAll(/await auditarTurnos\(([^;]*)\);/g)) if (/apodo|turno\b|usuario|min\b/.test(m[1])) falla(G, L, 0, "la auditoría del personal no lleva el turno, la hora ni el apodo");
  if (/audit_entries/.test(l.slice(l.indexOf("export async function apartarTurno"), l.indexOf("export async function misTurnos")))) falla(G, L, 0, "lo que hace la persona no se audita");
  pide(limpio(lee(M + "1026_turnos_de_ayuda_funciones.sql")), M + "1026_turnos_de_ayuda_funciones.sql", "exception when unique_violation then return 'otro'", "un choque del índice se atrapa en la base");
  for (const f of ["apps/web/app/(app)/n/[id]/turno/Turno.tsx", "apps/web/app/panel/[id]/turnos/PanelDeTurnos.tsx"]) { const t = lee(f); pide(t, f, /No pongas (tu|su) nombre completo/, "el campo del apodo pide no poner el nombre completo"); if ((t.match(/type: "field"/g) ?? []).length !== 1) falla(G, f, 0, "el turno solo pregunta el apodo: ningún otro campo para escribir"); }
}
