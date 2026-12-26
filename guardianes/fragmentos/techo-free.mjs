// 24 dic · S-43 · Guardián techoFree (permisos y dinero: CE, nace con su «al revés»). El techo del plan Free cuenta lo que el negocio tomó. Afirma:
//   (a) La base saca del mes lo rechazado y lo que venció o se canceló sin aceptarse, para todas las categorías (un disparador en operations).
//   (b) Toda cuenta del techo lee free_quota_month (la columna que esa regla mantiene) y nadie la vuelve a poner al cambiar una operación.
// Al revés: pruebas/alreves/alrevesTechoFree.cjs. Contra la base: pruebas/e2e/c6-techo-free.cjs.
import { readFileSync, readdirSync } from "node:fs";
export const NOMBRE = "techoFree";
export function techoFree({ falla, sinComent, archivos }) {
  const G = NOMBRE, DIR = "packages/db/migrations/";
  const ult = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort().filter((f) => /operations_techo_free/.test(readFileSync(DIR + f, "utf8"))).at(-1);
  if (!ult) return falla(G, DIR, 0, "falta la regla del techo Free en la base (operations_techo_free)");
  const q = readFileSync(DIR + ult, "utf8").replace(/--.*$/gm, "").replace(/\s+/g, " ");
  if (!/new\.free_quota_month := null;/.test(q)
    || !/create trigger operations_techo_free before update of status on operations for each row when \(new\.free_quota_month is not null and \(new\.status = 'declined' or \(new\.status in \('expired', 'cancelled'\) and new\.confirmed_at is null\)\)\)/.test(q))
    falla(G, DIR + ult, 0, "lo rechazado y lo que venció o se canceló sin aceptarse no cuentan para el techo Free");
  let cuentas = 0;
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.*\.tsx?$/.test(x))) {
    // Dos formas y ninguna más (consulta de Profesionales que no llegó): soltar el mes GUARDÁNDOLO en la misma orden, y devolverle ESE mismo mes si al final sí vino (al reabrirla, o al cerrarla de una vez).
    const s = sinComent(f).replace("details = details || jsonb_strip_nulls(jsonb_build_object('qmes', free_quota_month)), free_quota_month = null where", "where").replace("done_at = now(), free_quota_month = coalesce(free_quota_month, details->>'qmes'),", "").replace("done_at = null, free_quota_month = coalesce(free_quota_month, details->>'qmes'),", "");
    if (/update operations\b[^`]*?\bset\b(?:(?!\bwhere\b)[^`])*\bfree_quota_month\b/.test(s)) falla(G, f, 0, "vuelve a poner el mes del techo Free al cambiar una operación: solo se pone al crearla");
    for (const m of s.matchAll(/usados`/g)) { const t = s.slice(Math.max(0, m.index - 420), m.index); if (/from operations/.test(t) && /free_ops_cap/.test(t)) { cuentas++; if (!/free_quota_month/.test(t)) falla(G, f, 0, "cuenta el techo Free sin free_quota_month"); } }
  }
  if (cuentas < 6) falla(G, "apps/web/lib/pedir.ts", 0, `solo encontré ${cuentas} cuentas del techo Free: el guardián no está mirando donde debe`);
}
