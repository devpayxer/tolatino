// 24 dic (S-88, decisión KA) · Guardián visitaDePlanSeRepone: la visita de un plan ya está pagada; si no se da, se repone o se dice qué pasa.
//   (1) una sola función (planes › reponerVisita), con el plan tomado, y dos llamadas = una reposición;  (2) «No había nadie»: la primera del mes se repone, la siguiente cuenta como hecha;
//   (3) la llaman quien marca «No había nadie», quien dice «No llegó» y el negocio al cancelar, dentro de su transacción;  (4) si no se puede, alerta al equipo de dinero;
//   (5) la persona se entera con la fecha, y la que repone le deja cambiar la hora;  (6) la cita del plan nunca dice «No se cobró nada» y ofrece «Sí estaba»; la ayuda se abre sin depósito;
//   (7) se dice antes de contratar y en el plan;  (8) cancelar, saltar o pausar no quita la que repone a una visita ya cobrada, y sí la de un mes sin cobrar;  (12) la que quitó una pausa vuelve si el mes se cobra;  (9) la que repone cuenta en el
//   mes de la original;  (10) quien quita visitas de un plan toma primero el candado de las citas;  (11) «No llegó», la respuesta del negocio y el equipo desde Colas avisan con la fecha.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesPlanRepone.cjs. Lo que pasa de verdad: pruebas/e2e/plan-visita-repuesta.cjs.
const G = "visitaDePlanSeRepone";
export const NOMBRE = G;
const L = "apps/web/lib/", P = `${L}planes.ts`, F = `${L}citas-flujo.ts`, N = `${L}citas-negocio.ts`, S = `${L}citas-salidas.ts`, C = `${L}cambio-cita.ts`, A = `${L}ayuda-cita.ts`, W = "apps/web/app/(app)/", E = `${W}cita/[num]/Estado.tsx`, PE = `${W}plan/[num]/PlanEstado.tsx`, PC = `${W}n/[id]/plan/Plan.tsx`, AC = "apps/web/app/admin/acciones-colas.ts";

export function visitaDePlanSeRepone({ existsSync, falla, sinComent }) {
  for (const f of [P, F, N, S, C, A, E, PE, PC, AC]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la visita de un plan");
  const t = Object.fromEntries([P, F, N, S, C, A, E, PE, PC].map((f) => [f, sinComent(f)]));
  const i = t[P].indexOf("export async function reponerVisita("), re = i < 0 ? "" : t[P].slice(i, t[P].indexOf("\n}\n", i));
  // (1)
  if (!re.includes("for update of s`") || !re.includes("for update of o`") || re.indexOf("if (v.repuesta) return") < 0 || re.indexOf("if (v.repuesta) return") > re.indexOf("await crearVisita(")) falla(G, P, 0, "reponerVisita puede dejar dos reposiciones de la misma visita");
  // (2)
  if (!/v\.por === "nadie" \|\| !!\(await c\.query\(/.test(re) || !re.includes("o.details->>'repuestaPor' = 'nadie'") || !re.includes("date_trunc('month', ${DIA_PLAN(\"o\", \"$3\")}::timestamp) = date_trunc('month', $4::date::timestamp)") || !re.includes("[plan, opId, s.tz, v.de ?? v.ymd]") || !re.includes(`'{"cuenta": true}'`)) falla(G, P, 0, "«No había nadie» no cuenta una reposición por mes del plan");
  // (3)
  if (!t[F].includes('P.reponerVisita(c, o.id, "nadie")') || !t[F].includes('const rep = (nadie || lic) && typeof o.det?.plan === "string" ? await (await import("./planes")).reponerVisita(c, o.id, lic ? "licencia" : "nollego")') || !t[N].includes('reponerVisita(c, o.id, "negocio")') || !t[S].includes('if (o.plan) rep = await (await import("./planes")).reponerVisita(c, x.id, "silencio")') || !t[S].includes('avisarReposicion(x.number, rep, "otro")')) falla(G, F, 0, "un cierre de la visita de un plan no la repone");
  // (13) KG · la visita de un plan ya pagada no se cancela: el servidor dice que no y la pantalla ofrece escribir o pedir ayuda.
  const bt = sinComent(`${L}plan-botones.ts`), ab = bt.slice(bt.indexOf("export async function antesDeCancelar("), bt.indexOf("\n}\n", bt.indexOf("export async function antesDeCancelar(")));
  if (!/if \(!nadie && !lic && typeof o\.det\?\.plan === "string"\) \{ const delPlan = await \(await import\("\.\/plan-botones"\)\)\.antesDeCancelar\(c, o\.id, numero\); if \(delPlan\) return delPlan; \}/.test(t[F]) || !ab.includes("if (!p.filas) return (await visitaYaPagada(c, cita)) ? no(") || !ab.includes('return v.estado === "paid" ? no(')) falla(G, F, 0, "«Cancelar» quita una visita del plan que ya se pagó");
  if (t[E].split('hoja === "cx" && pagada ?').length !== 3) /* la pantalla nueva y la de siempre */ falla(G, E, 0, "la cita no dice que la visita del plan ya se pagó");
  // (4)
  if (!/perdida = !!s && await \(await import\("\.\/dinero-alertas"\)\)\.anotarNuevaEnTx\(c, "plan_visit_lost"/.test(re)) falla(G, P, 0, "una visita pagada que no se pudo reponer no le llega al equipo de dinero");
  // (5)
  if (!/if \(\(det\?\.plan \|\| det\?\.k === "plan"\) && !det\?\.repone && !det\?\.mes\) return "plan";/.test(t[C])) falla(G, C, 0, "la persona no puede escoger la hora de la visita que repone");
  if (!t[P].includes('"plan_nadie_repone" : r.cuenta ? "plan_nadie_cuenta" : "plan_nadie_sin"') || !t[P].includes('nueva ? "plan_cx_repone" : "plan_cx_sin"') || !t[N].includes('avisarReposicion(numero, rep, "negocio", dinero)') || !t[F].includes('avisarReposicion(numero, rep, "nadie")')) falla(G, P, 0, "el aviso no dice qué pasa con la visita del plan");
  // (6)
  if (!t[E].includes('if (dePlan && c.st === "done" && c.noshow) H.done =') || !t[E].includes("/ayuda?estaba=1") || !t[E].includes("done && dePlan ?")) falla(G, E, 0, "la cita de un plan dice «No se cobró nada» o no deja decir «Sí estaba»");
  if ((t[A].match(/\(conDep \|\| o\.plan\)|\(o\.dep \|\| o\.plan\)/g) ?? []).length !== 2) falla(G, A, 0, "la ayuda de una visita de un plan pide un depósito que no existe");
  // (7)
  const D = "esa visita se repone una vez al mes sin costo. La siguiente cuenta como hecha.";
  for (const f of [PE, PC]) if (!t[f].includes(D)) falla(G, f, 0, "no se dice antes qué pasa si no hay nadie en casa");
  // (8) repuestasPagadas mira el cobro del mes de la original (declarando quién pide), y la usan los cuatro sitios que quitan visitas.
  const p = t[P], trozo = (n) => { const k = p.indexOf(`async function ${n}(`); return k < 0 ? "" : p.slice(k, p.indexOf("\n}\n", k)); }, rp = trozo("mesPagado");
  const pc = trozo("planCliente");
  if (!pc.includes("...await repuestasPagadas(c, numero), ...await pagadasPorVenir(c, numero)]") || (pc.match(/cancel_reason = 'plan'/g) ?? []).length !== 1) falla(G, P, 0, "saltar, pausar o cancelar el plan quita una visita ya pagada");
  if (!pc.includes("salta = suya ? visitaOtroMes(s.next, s.dow, s.nth, s.meses) : s.next;") || !pc.includes("const next = siguienteVisita(salta,") || !pc.includes("while (enPie.has(next.slice(0, 7)))")) falla(G, P, 0, "con la próxima ya pagada, saltar, pausar o reanudar pone otra visita en ese mes en vez de valer desde el siguiente");
  if (!/if \(!sd\) for[\s\S]{0,420}plan_pagadas_sin_visita\(s\.id\)[\s\S]{0,260}"plan_visit_lost"/.test(pc)) falla(G, P, 0, "un plan que se cancela con un cobro sin visita no le llega al equipo de dinero");
  if (!t[P].includes('p.st === "paused" && !p.pausaMes ? null : p.next')) falla(G, P, 0, "un plan en pausa enseña la visita que se acaba de quitar");
  if (!rp.includes("await ponerAcceso(c,") || !rp.includes("p.status in ('captured', 'partially_refunded')") || !rp.includes("dia >= m.desde && dia < mesSiguiente(m.desde, m.day)") || !trozo("repuestasPagadas").includes("(pagado ??= await mesPagado(c, plan))(v.de)") || (p.match(/await repuestasPagadas\(c, /g) ?? []).length !== 6 || (p.match(/number <> all\(\$[23]::text\[\]\)/g) ?? []).length !== 4 || !p.includes("await quitarProxima(!!sd);")) falla(G, P, 0, "quitar las visitas de un plan pierde una ya pagada, o deja una que nadie pagó");
  // (9)
  if (!/const DIA_PLAN = [^;]*reponeDe'\)::date/.test(p) || (p.match(/\$\{DIA_PLAN\(/g) ?? []).length !== 8 || !p.includes("(a.scheduled_at at time zone s.tz)::date, a.details->>\'repone\', k.n + 1 from k join operations a on a.number = k.de") || !re.includes("de: v.de ?? v.ymd")) falla(G, P, 0, "la visita que repone cuenta en el mes en que cae y no en el de la original");
  // (10)
  for (const fn of ["falloPlan", "esperaCuenta", "planFrenado"]) { const k = p.indexOf(`async function ${fn}(`), cu = p.slice(k, p.indexOf("\n}\n", k)); if (k < 0 || !/await candadoCitas\(c, \w+(?:\.id)?\)/.test(cu)) falla(G, P, 0, `${fn} toma el plan antes que las citas: puede trabarse con quien cancela una visita`); }
  for (const [f, fn, x] of [[A, "responderAyudaCita", sinComent(A)], [AC, "reponerSop", sinComent(AC)]]) { const k = x.indexOf(`async function ${fn}(`), cu = x.slice(k, x.indexOf("\n}\n", k)), ca = cu.indexOf("pg_advisory_xact_lock(hashtext('cita:'"), re2 = cu.indexOf("reponerVisita("); if (k < 0 || ca < 0 || re2 < 0 || ca > re2) falla(G, f, 0, `${fn} repone una visita sin el candado de las citas`); }
  // (12) La repuesta que una pausa quitó: la original deja de prometerla, la que se repuso no cuenta como dada, y si el mes se cobra después, vuelve.
  if ((p.match(/soltarRepuestas\(c, /g) ?? []).length !== 6 || (trozo("unPlan").match(/await volverRepuestas\(x\);/g) ?? []).length !== 2 || !trozo("terminarCobroPlan").includes("if (aplicado) await volverRepuestas({ id: a.ref, numero: p.num })") || !trozo("periodoYaPagado").includes("await volverRepuestas({ id: a.ref, numero })") || !trozo("volverRepuestas").includes("if (await pagadaSegun(c, v.num, () => pagado(v.de)))") || !trozo("volverRepuestas").includes("await candadoCitas(c, x.id);")) falla(G, P, 0, "se cobra un mes cuya visita de repuesto se quitó, y la visita no vuelve");
  if ((p.match(/soltarRepuestas\(c, numero, false\)/g) ?? []).length !== 2 || !p.includes('soltarRepuestas(c, x.numero, s.razon !== "servicio")') || !rp.includes("'offsession_unapplied'")) falla(G, P, 0, "vuelve una visita que la persona quitó, o por un cobro que no se aplicó");
  if (!trozo("visitasDe").includes("not (details ? 'repuestaPor')") || !trozo("visitaDelCobro").includes("and not v.repuesta and case when s.filas then v.mes = p.desde else v.dia >= p.desde") || !p.includes("v.details ? 'repuestaPor' as repuesta")) falla(G, P, 0, "una visita que se repuso cuenta como dada");
  if (!/deOtroMes\.length\) for[\s\S]{0,900}"plan_visit_lost"/.test(trozo("planCliente"))) falla(G, P, 0, "con el negocio ido, una visita pagada de otro mes se pierde sin que nadie lo sepa");
  // S-46 · El equipo frena el negocio: se quitan todas, y la que reponía a una pagada de otro mes le llega al equipo de dinero.
  if (!/const deOtroMes = await repuestasPagadas\(c, s\.numero\);[\s\S]*set status = 'cancelled', status_detail = null[\s\S]*await soltarRepuestas\(c, s\.numero, false\);[\s\S]{0,900}"plan_visit_lost"/.test(trozo("cancelarPlanSeguridad"))) falla(G, P, 0, "el equipo frena un negocio y una visita pagada de otro mes se pierde sin que nadie lo sepa");
  // 25 dic · Lo que se le dice de su dinero a quien pagó sale de una sola cuenta, lo cancele la persona o el equipo; «No se cobró nada», solo sin ningún cobro.
  const dp = trozo("dineroDelPlan"), ts = trozo("terminarPlanSeguridad");
  if (!/p\.status in \('captured', 'partially_refunded', 'refunded'\)/.test(dp) || !/else if \(!x\.quedan\) T\.push\([^\n]*dineroAlCancelar\(x\.cobros \? \{ e: "hecha", monto: 0 \} : \{ e: "nada", monto: 0 \}\)\);/.test(dp)) falla(G, P, 0, "a quien ya pagó visitas del plan se le dice que no se cobró nada");
  if (!/const dinero = await dineroDelPlan\(x\.numero, ultimo\);/.test(ts) || /e: "nada"/.test(ts) || !/dinero = await dineroDelPlan\(numero, ultimo\)/.test(pc)) falla(G, P, 0, "al cancelarse un plan, lo que se dice del dinero no sale de la misma cuenta por las dos vías");
  if (!/revisando y te avisamos/.test(dp) || !/Math\.min\(abierto, resto\)/.test(dp)) falla(G, P, 0, "no se dice lo pagado que el equipo está revisando, o se dice más de lo que se pagó");
  if (!/plan_pagadas_sin_visita\(s\.id\) x where s\.id = \$1::bigint and \(\$2::boolean or exists \(select 1 from plan_months m where m\.plan_id = s\.id\)\)`, \[subId, !v\]\)\)\.rows\)[\s\S]{0,260}"plan_visit_lost"/.test(trozo("cancelarPlanSeguridad"))) falla(G, P, 0, "el equipo frena un negocio y un cobro sin visita no le llega al equipo de dinero");
  // Meses fijos: varios cobros pagan una visita. No se cuentan visitas; lo que vuelve, lo que se revisa y lo que llegó tarde se dicen juntos.
  if (!/if \(p\.fijo\) \{ quedan\+\+; continue; \}[\s\S]*await visitaDelCobro\(c, p\.pid\)/.test(dp) || !ts.includes("if (T.length && x.cobros && ultimo) T.push(ultimo.texto);")) falla(G, P, 0, "en un plan de meses fijos se cuentan visitas por cobros, o se calla el cobro que llegó tarde");
  // (11)
  const ac = sinComent(AC);
  const co = sinComent("apps/web/app/admin/Colas.tsx"), bo = co.indexOf("h.visitaPlan ? [{"), pe = co.indexOf('k.ayuda.k === "order") {');
  if (bo < 0 || pe < 0 || bo > pe) falla(G, "apps/web/app/admin/Colas.tsx", 0, "el equipo no ve el botón de poner otra visita en la ficha de una cita");
  if (!/avisarReposicion\(r\.num, r\.visita, "otro"\)[^\n]*\n[^\n]*\n\s*await avisarDecisionAlNegocio\(/.test(ac)) falla(G, AC, 0, "el equipo pone una visita y el negocio no se entera");
  if (!t[F].includes('avisarReposicion(numero, rep, "otro")') || !t[A].includes('avisarReposicion(numero, repuso, "otro")') || !ac.includes('reponerVisita(c, q.op, "negocio")') || !ac.includes('avisarReposicion(r.num, r.visita, "otro")')) falla(G, F, 0, "una visita repuesta no le llega a la persona con su fecha");
}
