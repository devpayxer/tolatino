// 23 dic (dinero) · Guardián loParadoNoSeCobra: un plan de meses fijos pausado «un mes» volvía con el cobro en el mes que venía y el barrido cobraba los meses parados uno por uno.
// La clase: algo que se cobra por período vuelve (pausa, negocio, tarjeta, barrido parado) y su próxima fecha de cobro se queda en el pasado.
//   (1) la primera fecha que no pasó (primerCobro); (2) la pausa que terminó la pone, y avisa; (3) antes de cobrar, lo atrasado se quita (sinAtrasos) sin tocar lo que va en camino;
//   (4) el cierre de un cobro nunca deja la siguiente en el pasado; (5) todo «status = 'active'» de un plan dice qué pasa con su cobro; (6) meses fijos no se pausan; (7) Pro, el período que corre;
//   (8) los dos patrocinios: lo que ya pasó entero termina sin cobrar, con su motivo; (9) un mes perdonado con servicio dado avisa al equipo de dinero (served_unbilled).
// Al revés: pruebas/alreves/alrevesLoParado.cjs. De punta a punta: pruebas/e2e/plan-pausa-sin-atrasos.cjs.
const G = "loParadoNoSeCobra";
export const NOMBRE = G;
const PL = "apps/web/lib/planes.ts", SU = "apps/web/lib/suscripcion.ts", UI = "apps/web/app/(app)/plan/[num]/PlanEstado.tsx", PA = "apps/web/lib/patrocinio.ts", PE = "apps/web/lib/patrocinio-evento.ts";
const u = (t) => t.replace(/\s+/g, " ");

export function loParadoNoSeCobra({ existsSync, falla, sinComent, archivos }) {
  for (const f of [PL, SU, UI, PA, PE]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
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
  for (const [n, r] of [["terminarCobroPlan", "primerCobro(mesSiguiente(d.next, d.day), d.day, await hoyDe(c, p.city))"], ["periodoYaPagado", "[a.ref, primerCobro(mesSiguiente(d.next, d.day), d.day, hoy), d.next]"]]) if (!fn(pl, n).includes(r)) no(`${n}: el cierre deja la siguiente fecha en el pasado`);
  // Quien pone un plan activo dice en la misma sentencia su próximo cobro. La tarjeta que se arregló (case … else status) pasa por sinAtrasos en el barrido que corre justo después.
  for (const f of archivos.filter((x) => /^(apps\/web|services)\/.*\.tsx?$/.test(x) && existsSync(x))) for (const m of u(sinComent(f)).matchAll(/update plan_subscriptions(?: s)? set [^`]*?status = 'active'(?=,)[^`]*`/g))
    if (!/next_charge_on = (greatest\(|\$2::date|case when \$3 then \$2::date else greatest\()/.test(m[0].split(" where ")[0])) falla(G, f, 0, "un plan vuelve a activo sin decir cuándo es su próximo cobro");
  if (!pc.includes('if (r.ok && (que === "tarjeta" || que === "reanudar")) await barrerPlanes({ numero });')) no("después de arreglar la tarjeta corre el barrido del plan");
  if (!pc.includes('if (que === "pausar" && s.meses?.length) return no(PLAN_FIJO_SIN_PAUSA.es, PLAN_FIJO_SIN_PAUSA.en);')) no("«Pausar un mes» no se acepta en un plan de meses fijos");
  if (!pc.includes("const vuelve = charge && charge < next ? charge : next;") || !pc.includes('[s.id, next, charge, que === "pausar", vuelve]')) no("la pausa termina antes del cobro del mes al que vuelve");
  if (!u(sinComent(UI)).includes('...(p.meses?.length ? [] : [["clock", E2("Pausar un mes", "Pause one month")')) falla(G, UI, 0, "la pantalla no ofrece «Pausar un mes» con meses fijos");
  const su = sinComent(SU), pq = fn(su, "periodoQueCorre"), pr = fn(su, "procesar");
  if (!pq.includes("if (!(fin > desde) || fin > Date.now()) break; await perdonadoPro(k, s, desde); desde = fin;")) falla(G, SU, 0, "Pro: el período que se cobra es el que corre hoy y el que se perdona se avisa (periodoQueCorre)");
  if ((pr.match(/cobrarPeriodo\(s, /g) ?? []).length !== 3 || (pr.match(/cobrarPeriodo\(s, await periodoQueCorre\(k, s, /g) ?? []).length !== 3) falla(G, SU, 0, "procesar: los tres cobros de Pro salen del período que corre");
  // Los patrocinios: justo antes de soltar lo no mandado y de cobrar (el último que pone motivo).
  for (const [f, n, r] of [[PA, "vencerUno", "if (!mandada && Date.parse(f.b) <= Date.now()) motivo = RENOV_PASADA; if (motivo && camino && !mandada) await CF.soltarSinMandar("], [PE, "vencerUnoEvt", "if (f && !mandada && Date.parse(f.b) <= Date.now()) motivo = RENOV_PASADA; if (motivo && camino && !mandada) await CF.soltarSinMandar("]])
    if (!fn(sinComent(f), n).includes(r)) falla(G, f, 0, `${n}: un período de patrocinio que ya pasó entero no se cobra`);
  // El mes perdonado con servicio: se mira en los siete sitios que mueven el cobro de un plan, y lo ya cobrado no cuenta.
  for (const n of ["volverDePausa", "sinAtrasos", "seguirPlanDelNegocio", "terminarCobroPlan", "periodoYaPagado", "planCliente"]) { const t = fn(pl, n); if (!t.includes("perd = await perdonadas(c, ") || !t.includes("await avisarPerdonadas(perd);")) no(`${n}: un mes perdonado con su visita dada avisa al equipo de dinero`); }
  if ((pl.match(/await avisarPerdonadas\(perd\);/g) ?? []).length < 7) no("cada sitio que mueve el cobro de un plan avisa lo perdonado (siete, con la cuenta de cobro que vuelve)");
  const pe = fn(pl, "perdonadas"), pp = fn(su, "perdonadoPro");
  if (!pe.includes(".dada) continue;") || !pe.includes("(status = 'done' or (status = 'pending' and sent_at is not null))") || !pe.includes('AL.anotarNuevaEnTx(c, "served_unbilled", `plan:${subId}:${p}`')) no("perdonadas: solo con su visita dada, sin contar lo cobrado o en camino, una vez por período");
  if (!pp.includes("b.status = 'active' and st.plan = 'pro'") || !pp.includes("z.status in ('pending', 'action', 'done')") || !pp.includes('alertar("served_unbilled", `pro:${s.business_id}:${ini}`')) falla(G, SU, 0, "perdonadoPro: solo con Pro encendido, sin contar lo cobrado o en camino, una vez por período");
  // Cada rama de planCliente que mueve o anula el próximo cobro lo mira ANTES de su update, no una vez en la función.
  const ramas = { cancelar: ["if (que === \"cancelar\") {", "if (que === \"reanudar\") {", "perd = await perdonadas(c, s.id, addD(hoy, 1));", "next_charge_on = null"], reanudar: ["if (que === \"reanudar\") {", "if (s.st !== \"active\" || !s.next)", "perd = await perdonadas(c, s.id, next);", "next_charge_on = case when $3 then $2::date else greatest(coalesce(next_charge_on, $2::date), $2::date) end"], "saltar y pausar": ["if (s.st !== \"active\" || !s.next)", "if (r.ok) await avisarPerdonadas(perd);", "if (charge) perd = await perdonadas(c, s.id, charge);", "next_charge_on = $3::date"] };
  for (const [n, [de, a, mira, mueve]] of Object.entries(ramas)) { const i = pc.indexOf(de), r = i < 0 ? "" : pc.slice(i, pc.indexOf(a, i + de.length)), k = r.indexOf(mira); if (k < 0 || r.indexOf(mueve) < k) no(`planCliente › ${n}: el mes que se deja sin cobrar con su visita dada avisa al equipo de dinero, antes de mover el cobro`); }
  const tc = fn(pl, "terminarCobroPlan");
  if (!/const fin = sale \? mesSiguiente\(d\.next, d\.day\) : "9999-12-31", paso = sale && !a\.enviada && fin <= await hoyDe\(db\(\), p\.city\) && !\(await visitasDe\(.*?\)\)\.dada;/.test(tc) || !tc.includes("if (!sale || paso) { return CF.noAplica(a, ")) no("terminarCobroPlan: una intención que nunca salió, de un mes que ya pasó entero sin visita, se suelta");
  // Los patrocinios vencidos hace más de un día empiezan hoy: las fechas nuevas antes de mirar los puestos, la anotada con las viejas se suelta y la mandada conserva las suyas.
  for (const [f, n, puestos] of [[PA, "vencerUno", "patrocinio_a_la_vez("], [PE, "vencerUnoEvt", "patrocinio_evt_a_la_vez("]]) {
    const t = fn(sinComent(f), n), h = t.indexOf('if (tarde) f = (await fechasPeriodo(c, s.city_id, "hoy", s.duration'), z = t.indexOf(puestos), so = t.indexOf('if (tarde && camino && !(await CF.soltarSinMandar(camino.id, "empieza_hoy"))) return null;');
    if (h < 0 || z < h || !t.includes("!mandada && Date.parse(f.b) > Date.now() && Date.now() - Date.parse(f.a) > RENOV_TARDE_MS;")) falla(G, f, 0, `${n}: vencido hace más de un día, la renovación empieza hoy y los puestos se miran con las fechas nuevas`);
    if (so < 0 || t.indexOf("const p = await cobrar(") < so) falla(G, f, 0, `${n}: la intención que nunca salió con las fechas viejas se suelta antes de cobrar`);
    if (!/if \((?:f && )?mandada\) f = \{ \.\.\.f, \.\.\.fechasMandadas\(camino!\.detalle\) \};/.test(t)) falla(G, f, 0, `${n}: una renovación ya mandada conserva las fechas con que se mandó`);
  }
}
