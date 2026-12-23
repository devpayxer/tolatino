// 23 dic (dinero) · Guardián loParadoNoSeCobra: un plan de meses fijos pausado «un mes» volvía con el cobro en el mes que venía y el barrido cobraba los meses parados uno por uno.
// La clase: algo que se cobra por período vuelve (pausa, negocio, tarjeta, barrido parado) y su próxima fecha de cobro se queda en el pasado.
//   (1) la primera fecha que no pasó (primerCobro); (2) la pausa que terminó la pone, y avisa; (3) antes de cobrar, lo atrasado se quita (sinAtrasos) sin tocar lo que va en camino;
//   (4) el cierre de un cobro nunca deja la siguiente en el pasado; (5) todo «status = 'active'» de un plan dice qué pasa con su cobro; (6) meses fijos no se pausan; (7) Pro, el período que corre.
// Al revés: pruebas/alreves/alrevesLoParado.cjs. De punta a punta: pruebas/e2e/plan-pausa-sin-atrasos.cjs.
const G = "loParadoNoSeCobra";
export const NOMBRE = G;
const PL = "apps/web/lib/planes.ts", SU = "apps/web/lib/suscripcion.ts", UI = "apps/web/app/(app)/plan/[num]/PlanEstado.tsx";
const u = (t) => t.replace(/\s+/g, " ");

export function loParadoNoSeCobra({ existsSync, falla, sinComent, archivos }) {
  for (const f of [PL, SU, UI]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
  const pl = sinComent(PL), no = (m) => falla(G, PL, 0, m);
  const fn = (t, n) => { const i = t.search(new RegExp(`^(?:export )?async function ${n}\\(`, "m")); if (i < 0) return ""; const j = t.slice(i).indexOf("\n}\n"); return u(j < 0 ? t.slice(i) : t.slice(i, i + j + 2)); };
  if (!u(pl).includes("export const primerCobro = (desde: string, dia: number, hoy: string): string => { let f = desde; while (f < hoy) f = mesSiguiente(f, dia); return f; };")) no("primerCobro: la primera fecha de cobro que no quede en el pasado");
  const vp = fn(pl, "volverDePausa"), sa = fn(pl, "sinAtrasos"), un = fn(pl, "unPlan"), pc = fn(pl, "planCliente");
  if (!vp.includes("const cobro = w.cobro && !w.camino ? primerCobro(w.cobro, w.day, hoy) : w.cobro;") || !vp.includes("set status = 'active', paused_until = null, next_charge_on = $2::date")) no("la pausa que terminó mueve el próximo cobro (volverDePausa)");
  if (!vp.includes('tpl: "plan_vuelve"') || !vp.includes('tpl: "biz_plan_cambio"')) no("al volver de la pausa se avisa a la persona y al negocio");
  if (!sa.includes("(q.status = 'pending' or q.fail_step = 'owed')) as suelto") || !sa.includes("if (!s?.suelto) return;")) no("sinAtrasos no toca un plan con un cobro en camino");
  if (!sa.includes("if (v.dada || (fin > hoy && !v.quitada)) return;") || !sa.includes("const cobro = primerCobro(fin, s.day, hoy);")) no("sinAtrasos: solo se cobra el mes que corre o el que tuvo su visita");
  const a = un.indexOf("await volverDePausa(x, hoy);"), b = un.indexOf("await sinAtrasos(x.id, hoy);"), c = un.indexOf("await cobrarPeriodo(x.id, hoy);");
  if (a < 0 || b < a || c < b) no("unPlan: la pausa, después lo atrasado y al final el cobro");
  for (const [n, r] of [["terminarCobroPlan", "primerCobro(mesSiguiente(d.next, d.day), d.day, await hoyDe(c, p.city))"], ["periodoYaPagado", "primerCobro(mesSiguiente(d.next, d.day), d.day, hoy)"]]) if (!fn(pl, n).includes(r)) no(`${n}: el cierre deja la siguiente fecha en el pasado`);
  // Quien pone un plan activo dice en la misma sentencia su próximo cobro. La tarjeta que se arregló (case … else status) pasa por sinAtrasos en el barrido que corre justo después.
  for (const f of archivos.filter((x) => /^(apps\/web|services)\/.*\.tsx?$/.test(x) && existsSync(x))) for (const m of u(sinComent(f)).matchAll(/update plan_subscriptions(?: s)? set [^`]*?status = 'active'(?=,)[^`]*`/g))
    if (!/next_charge_on = (greatest\(|\$2::date)/.test(m[0].split(" where ")[0])) falla(G, f, 0, "un plan vuelve a activo sin decir cuándo es su próximo cobro");
  if (!pc.includes('if (r.ok && (que === "tarjeta" || que === "reanudar")) await barrerPlanes({ numero });')) no("después de arreglar la tarjeta corre el barrido del plan");
  if (!pc.includes('if (que === "pausar" && s.meses?.length) return no(PLAN_FIJO_SIN_PAUSA.es, PLAN_FIJO_SIN_PAUSA.en);')) no("«Pausar un mes» no se acepta en un plan de meses fijos");
  if (!pc.includes("const vuelve = charge && charge < next ? charge : next;") || !pc.includes('[s.id, next, charge, que === "pausar", vuelve]')) no("la pausa termina antes del cobro del mes al que vuelve");
  if (!u(sinComent(UI)).includes('...(p.meses?.length ? [] : [["clock", E2("Pausar un mes", "Pause one month")')) falla(G, UI, 0, "la pantalla no ofrece «Pausar un mes» con meses fijos");
  const su = sinComent(SU), pq = fn(su, "periodoQueCorre"), pr = fn(su, "procesar");
  if (!pq.includes("if (!(fin > desde) || fin > Date.now()) break; desde = fin;")) falla(G, SU, 0, "Pro: el período que se cobra es el que corre hoy (periodoQueCorre)");
  if ((pr.match(/cobrarPeriodo\(s, /g) ?? []).length !== 3 || (pr.match(/cobrarPeriodo\(s, await periodoQueCorre\(k, s, /g) ?? []).length !== 3) falla(G, SU, 0, "procesar: los tres cobros de Pro salen del período que corre");
}
