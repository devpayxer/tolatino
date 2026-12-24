// 24 dic (KG + JP, pieza 1; dinero) · Guardián planUnMesUnPago: el registro por mes de los planes del Hogar (plan_months, 1270) no cobra dos veces ni cobra una duda.
//   (1) las llaves de la tabla siguen: un mes por plan, un pago en un mes, 'paid' y 'refunded' con un pago de ESE plan, nada se borra;  (2) 'review' no pasa a 'open' solo (la base) y nadie en la
//   app lo escribe; el día de cobro sale solo de las filas 'open';  (3) la visita repuesta cuenta en el mes de la original, con UNA función para la base y la app;  (4) pasarPago mira las
//   devoluciones, las disputas y los cobros del mes en camino o hechos, en los dos formatos, con el plan y los cobros tomados;  (5) una sola cuenta: convertir inserta lo que dice
//   plan_meses_calcular, el informe en seco lee la misma y no escribe, y las dos piden ver los pagos;  (6) pieza 2 (1271): «¿está pagada?» la contesta plan_mes_pagado y nadie más lee
//   la fila por su cuenta; en la app decide pagadaSegun y, sin fila, la señal de siempre; la visita de un mes abierto nace con el negocio oculto solo si el plan está activo y nadie se fue.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesPlanMeses.cjs. Lo que pasa de verdad: pruebas/e2e/plan-meses-base.cjs y plan-meses-pagada.cjs.
const G = "planUnMesUnPago";
export const NOMBRE = G;
const MD = "packages/db/migrations", M0 = `${MD}/1270_plan_meses.sql`, M1 = `${MD}/1271_plan_meses_partes.sql`, P = "apps/web/lib/planes.ts", PV = "apps/web/lib/partes-vivas.ts", T = "apps/web/lib/plan-meses.ts", S = "scripts/datos/plan-meses-en-seco.mjs";

export function planUnMesUnPago({ readFileSync, readdirSync, existsSync, falla, sinComent, archivos }) {
  for (const f of [M0, M1, P, PV, T, S]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del registro por mes de los planes");
  // Lo que queda después de TODAS las migraciones: la última definición manda.
  const migs = readdirSync(MD).filter((f) => f.endsWith(".sql")).sort().map((f) => [`${MD}/${f}`, readFileSync(`${MD}/${f}`, "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " ").toLowerCase()]).filter(([, t]) => /plan_m(?:onths|eses|es_de)|plan_visita_clase|plan_pago_en_duda|function operations_partes\(|function operacion_en_curso\(/.test(t));
  const todo = migs.map(([, t]) => t).join(" ; "), ultimo = (re) => { let k = -1; for (const m of todo.matchAll(new RegExp(re, "g"))) k = m.index; return k; };
  const fn = (n) => { let c = ""; for (const m of todo.matchAll(new RegExp(`create or replace function ${n}\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$`, "g"))) c = m[0]; return c; };
  // (1)
  const tabla = /create table if not exists plan_months \((.*?)\) ?;/.exec(todo)?.[1] ?? "";
  if (!tabla.includes("constraint plan_months_un_mes unique (plan_id, month)") || !tabla.includes("check (state not in ('paid', 'refunded') or payment_id is not null)") || !tabla.includes("check (extract(day from month) = 1)")
    || !todo.includes("create unique index if not exists plan_months_un_pago_un_mes on plan_months (payment_id) where state in ('paid', 'refunded')")
    || /drop index (?:concurrently )?(?:if exists )?plan_months_un_pago|alter table (?:only )?plan_months drop constraint|alter table plan_months disable trigger/.test(todo)) falla(G, M0, 0, "plan_months perdió una llave: un mes por plan, un pago en un solo mes, y pagado o devuelto siempre con su pago");
  const an = fn("plan_months_antes");
  if (!an.includes("if p.op is distinct from s.op or p.kind is distinct from 'plan' then raise exception") || !an.includes("p.status not in ('captured', 'partially_refunded') then raise exception") || !an.includes("security definer set search_path = public, pg_temp")) falla(G, M0, 0, "un mes queda pagado con el pago de otro plan, o con uno que no está cobrado");
  for (const [n, cuando] of [["plan_months_antes", "before insert or update"], ["plan_months_no_borra", "before delete"]])
    if (ultimo(`create trigger ${n} ${cuando} on plan_months for each row execute function ${n}\\(\\)`) < ultimo(`drop trigger (?:if exists )?${n} on plan_months`) || ultimo(`create trigger ${n} `) < 0) falla(G, M0, 0, `falta el disparador ${n} de plan_months`);
  // (2)
  if (!an.includes("if tg_op = 'update' and new.state = 'open' and old.state <> 'open' and not (old.state = 'review' and new.motivo = 'equipo') then raise exception")) falla(G, M0, 0, "un mes en revisión (o ya cerrado) vuelve a cobrarse solo");
  const t = sinComent(T), trozo = (n) => { const k = t.indexOf(`async function ${n}(`); return k < 0 ? "" : t.slice(k, t.indexOf("\n}\n", k)); };
  for (const f of archivos) if (/^apps\/web\/.*\.tsx?$/.test(f) && readFileSync(f, "utf8").includes("plan_months"))
    for (const m of sinComent(f).matchAll(/update plan_months\b[^`;]*?\bset ([^`;]*?)(?: where |`)/g)) if (/\bstate = (?!'(?:paid|skipped|moved|refunded|review)')/.test(m[1])) falla(G, f, 0, "la app pone un mes en 'open': la duda la decide el equipo");
  if (!trozo("diaDeCobro").includes("m.state = 'open' and coalesce(m.counted_on, d.dia) is not null") || !trozo("diaDeCobro").includes("not in ('fuera', 'perdida')") || !trozo("diaDeCobro").includes("greatest(coalesce(m.counted_on, d.dia), m.charge_from)")) falla(G, T, 0, "el día de cobro sale de una fila que no está abierta, sin su visita o antes de lo anunciado");
  // (3)
  if (!fn("plan_mes_de_visita").includes("coalesce((p_det->>'mes')::date, (p_det->>'reponede')::date, (p_at at time zone p_tz)::date)")) falla(G, M0, 0, "la visita que repone cuenta en el mes en que cae y no en el de la original");
  if (!fn("plan_visita_clase").includes("case when p_det ? 'repuestapor' then 'fuera'")) falla(G, M0, 0, "una visita que se repuso cuenta además de su repuesta");
  if (!trozo("mesDeVisita").includes("plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone)") || !trozo("estaPagada").includes("await mesDeVisita(c, cita)") || !trozo("estaPagada").includes("select plan_mes_pagado($1::bigint, $2::date) as pagado`, [v.plan, v.mes])).rows[0]!.pagado;")) falla(G, T, 0, "«¿pagada?» no mira la fila del mes de la visita");
  // (4)
  const pp = trozo("pasarPago"), cc = trozo("conCobro"), pos = ["await tomarPlan(c, planId)", "hashtext('cobro-fuera:plan:' || $1)", "from payments where id = $1::bigint and status in ('captured', 'partially_refunded') for update", "plan_pago_en_duda($1::bigint)", "set state = 'moved'"].map((x) => pp.indexOf(x));
  if (pos.some((k, i) => k < 0 || (i && k < pos[i - 1])) || !pp.includes("if (duda) return")) falla(G, T, 0, "pasarPago mueve un pago sin mirar sus devoluciones y disputas con todo tomado");
  if (!cc.includes("status in ('pending', 'done')") || !cc.includes("left(purpose, 16) = $2") || !cc.includes("`periodo-${mes.slice(0, 7)}-`") || !pp.includes('f.estado === "open" && !(await conCobro(c, planId, f.mes))') || !pp.includes("if (await conCobro(c, planId, a)) return")) falla(G, T, 0, "pasarPago lleva el pago a un mes que ya tiene un cobro en camino o hecho");
  const du = fn("plan_pago_en_duda");
  if (!du.includes("d.status in ('needs_response', 'under_review', 'lost', 'accepted')") || !du.includes("r.status = 'pending'") || !du.includes("r.status = 'failed'")) falla(G, M0, 0, "un pago en disputa o con una devolución sin cerrar pasa por limpio");
  // (5)
  const ca = fn("plan_meses_calcular"), co = fn("plan_meses_convertir"), s = sinComent(S);
  if (!ca.includes("begin perform acceso_exigir_ve_todo('plan_meses_calcular');") || !ca.includes("plpgsql stable security definer") || !co.includes("begin perform acceso_exigir_ve_todo('plan_meses_convertir');")) falla(G, M0, 0, "la cuenta de los meses corre sin ver los pagos: un mes pagado parecería sin pagar");
  if (!co.includes("select s.id, s.city_id, x.mes, x.visita, x.contada, x.estado, x.pago, x.desde, x.motivo from plan_subscriptions s cross join lateral plan_meses_calcular(s.id, p_hoy) x where s.id = p_plan returning 1 )") || (co.match(/insert into plan_months/g) ?? []).length !== 1) falla(G, M0, 0, "convertir no inserta exactamente lo que dice plan_meses_calcular");
  if (!s.includes("plan_meses_calcular(s.id, $1::date)") || !s.includes("isolation level repeatable read read only") || /insert into|update |delete from|plan_meses_convertir/.test(s)) falla(G, S, 0, "el informe en seco escribe, o hace su propia cuenta");
  // (6)
  if (!fn("plan_mes_pagado").includes("$$ select m.state = 'paid' from plan_months m where m.plan_id = p_plan and m.month = p_mes $$")) falla(G, M1, 0, "plan_mes_pagado: pagado es la fila de ese mes en 'paid'; sin fila, nulo");
  const de = "security definer set search_path = public, pg_temp", op = fn("operations_partes"), oc = fn("operacion_en_curso"), MES = "plan_mes_de_visita(det, new.scheduled_at, c.timezone) as mes";
  if (!op.includes(de) || !op.includes(MES) || !op.includes("coalesce(plan_mes_pagado(s.id, x.mes), s.charges_ok > 0 and (new.scheduled_at at time zone c.timezone)::date < s.next_charge_on)")) falla(G, M1, 0, "operations_partes: la visita ya pagada la dice la fila del mes de la original y, sin fila, el próximo cobro");
  if (!op.includes("or (s.status = 'active' and not negocio_se_fue(new.business_id) and persona_recibe(new.user_id) and exists (select 1 from plan_months m where m.plan_id = s.id and m.month = x.mes and m.state = 'open'))")) falla(G, M1, 0, "operations_partes: la visita sin pagar nace con el negocio oculto solo en un mes abierto de un plan activo, sin nadie que se haya ido");
  if (!oc.includes(de) || !oc.includes("coalesce(plan_mes_pagado(s.id, date_trunc('month', s.next_visit_on::timestamp)::date), s.charges_ok > 0 and s.next_visit_on < s.next_charge_on)") || !oc.includes("v.scheduled_at > now() - interval '1 day' and plan_mes_pagado(s.id, plan_mes_de_visita(v.details, v.scheduled_at, c.timezone))")) falla(G, M1, 0, "operacion_en_curso: una visita pagada que sigue en pie no mantiene vivo su plan");
  const p = sinComent(P), tp = (n) => { const k = p.indexOf(`async function ${n}(`); return k < 0 ? "" : p.slice(k, p.indexOf("\n}\n", k)); };
  if (!tp("pagadaSegun").includes("return (await estaPagada(c, cita)) ?? (await deHoy());") || (p.match(/estaPagada\(/g) ?? []).length !== 1 || (p.match(/state = 'paid'/g) ?? []).length !== 1 || /state = 'paid'/.test(sinComent(PV))) falla(G, P, 0, "«¿está pagada?» se decide en más de un sitio: la fila manda y solo la lee pagadaSegun");
  if (!tp("visitaYaPagada").includes("return pagadaSegun(c, cita, () => pagadaDeHoy(c, cita));") || !tp("pagadasPorVenir").includes("await visitaYaPagada(c, v.num)") || !tp("repuestasPagadas").includes("await pagadaSegun(c, v.num, async () => v.de !== null && ") || !tp("volverRepuestas").includes("await pagadaSegun(c, v.num, () => pagado(v.de))")) falla(G, P, 0, "una pregunta de «¿está pagada?» no pasa por la fila de su mes");
  if (!p.includes('const PAGADA = "coalesce(plan_mes_pagado(s.id, plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone)), s.charges_ok > 0 and (v.scheduled_at at time zone ci.timezone)::date < s.next_charge_on)";') || (tp("planFrenado").match(/not \$\{PAGADA\}|and \$\{PAGADA\}/g) ?? []).length !== 2) falla(G, P, 0, "parar un plan quita una visita pagada, o deja una sin pagar");
  if (!sinComent(PV).includes("coalesce(plan_mes_pagado(s.id, date_trunc('month', s.next_visit_on::timestamp)::date), s.charges_ok > 0 and s.next_visit_on < s.next_charge_on)")) falla(G, PV, 0, "frenarPlan no mira la fila del mes de la próxima visita");
}
