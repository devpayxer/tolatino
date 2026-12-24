// 24 dic (S-88, decisión KA) · Guardián visitaDePlanSeRepone: la visita de un plan ya está pagada; si no se da, se repone o se dice qué pasa.
//   (1) una sola función (planes › reponerVisita), con el plan tomado, y dos llamadas = una reposición;  (2) «No había nadie»: la primera del mes se repone, la siguiente cuenta como hecha;
//   (3) la llaman quien marca «No había nadie», quien dice «No llegó» y el negocio al cancelar, dentro de su transacción;  (4) si no se puede, alerta al equipo de dinero;
//   (5) la persona se entera con la fecha, y la que repone le deja cambiar la hora;  (6) la cita del plan nunca dice «No se cobró nada» y ofrece «Sí estaba»; la ayuda se abre sin depósito;
//   (7) se dice antes de contratar y en el plan.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesPlanRepone.cjs. Lo que pasa de verdad: pruebas/e2e/plan-visita-repuesta.cjs.
const G = "visitaDePlanSeRepone";
export const NOMBRE = G;
const L = "apps/web/lib/", P = `${L}planes.ts`, F = `${L}citas-flujo.ts`, N = `${L}citas-negocio.ts`, C = `${L}cambio-cita.ts`, A = `${L}ayuda-cita.ts`, W = "apps/web/app/(app)/", E = `${W}cita/[num]/Estado.tsx`, PE = `${W}plan/[num]/PlanEstado.tsx`, PC = `${W}n/[id]/plan/Plan.tsx`;

export function visitaDePlanSeRepone({ existsSync, falla, sinComent }) {
  for (const f of [P, F, N, C, A, E, PE, PC]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la visita de un plan");
  const t = Object.fromEntries([P, F, N, C, A, E, PE, PC].map((f) => [f, sinComent(f)]));
  const i = t[P].indexOf("export async function reponerVisita("), re = i < 0 ? "" : t[P].slice(i, t[P].indexOf("\n}\n", i));
  // (1)
  if (!re.includes("for update of s`") || !re.includes("for update of o`") || re.indexOf("if (v.repuesta) return") < 0 || re.indexOf("if (v.repuesta) return") > re.indexOf("await crearVisita(")) falla(G, P, 0, "reponerVisita puede dejar dos reposiciones de la misma visita");
  // (2)
  if (!/v\.por === "nadie" \|\| !!\(await c\.query\(/.test(re) || !re.includes("o.details->>'repuestaPor' = 'nadie'") || !re.includes("date_trunc('month', o.scheduled_at at time zone $3) = date_trunc('month', $4::date::timestamp)") || !re.includes(`'{"cuenta": true}'`)) falla(G, P, 0, "«No había nadie» no cuenta una reposición por mes del plan");
  // (3)
  if (!t[F].includes('P.reponerVisita(c, o.id, "nadie")') || !t[F].includes('reponerVisita(c, o.id, "nollego")') || !t[N].includes('reponerVisita(c, o.id, "negocio")')) falla(G, F, 0, "un cierre de la visita de un plan no la repone");
  // (4)
  if (!/perdida = !!s && await \(await import\("\.\/dinero-alertas"\)\)\.anotarNuevaEnTx\(c, "plan_visit_lost"/.test(re)) falla(G, P, 0, "una visita pagada que no se pudo reponer no le llega al equipo de dinero");
  // (5)
  if (!/if \(\(det\?\.plan \|\| det\?\.k === "plan"\) && !det\?\.repone\) return "plan";/.test(t[C])) falla(G, C, 0, "la persona no puede escoger la hora de la visita que repone");
  if (!t[P].includes('"plan_nadie_repone" : r.cuenta ? "plan_nadie_cuenta" : "plan_nadie_sin"') || !t[P].includes('nueva ? "plan_cx_repone" : "plan_cx_sin"') || !t[N].includes('avisarReposicion(numero, rep, "negocio", dinero)') || !t[F].includes('avisarReposicion(numero, rep, "nadie")')) falla(G, P, 0, "el aviso no dice qué pasa con la visita del plan");
  // (6)
  if (!t[E].includes('if (dePlan && c.st === "done" && c.noshow) H.done =') || !t[E].includes("/ayuda?estaba=1") || !t[E].includes("done && dePlan ?")) falla(G, E, 0, "la cita de un plan dice «No se cobró nada» o no deja decir «Sí estaba»");
  if ((t[A].match(/\(conDep \|\| o\.plan\)|\(o\.dep \|\| o\.plan\)/g) ?? []).length !== 2) falla(G, A, 0, "la ayuda de una visita de un plan pide un depósito que no existe");
  // (7)
  const D = "esa visita se repone una vez al mes sin costo. La siguiente cuenta como hecha.";
  for (const f of [PE, PC]) if (!t[f].includes(D)) falla(G, f, 0, "no se dice antes qué pasa si no hay nadie en casa");
}
