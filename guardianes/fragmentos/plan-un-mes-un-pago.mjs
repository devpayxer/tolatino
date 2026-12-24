// 24 dic (KG + JP, pieza 1; dinero) · Guardián planUnMesUnPago: el registro por mes de los planes del Hogar (plan_months, 1270) no cobra dos veces ni cobra una duda.
//   (1) las llaves de la tabla siguen: un mes por plan, un pago en un mes, 'paid' y 'refunded' con un pago de ESE plan, nada se borra;  (2) 'review' no pasa a 'open' solo (la base) y nadie en la
//   app lo escribe; el día de cobro sale solo de las filas 'open';  (3) la visita repuesta cuenta en el mes de la original, con UNA función para la base y la app;  (4) pasarPago mira las
//   devoluciones, las disputas y los cobros del mes en camino o hechos, en los dos formatos, con el plan y los cobros tomados;  (5) una sola cuenta: convertir inserta lo que dice
//   plan_meses_calcular, el informe en seco lee la misma y no escribe, y las dos piden ver los pagos.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesPlanMeses.cjs. Lo que pasa de verdad: pruebas/e2e/plan-meses-base.cjs.
const G = "planUnMesUnPago";
export const NOMBRE = G;
const MD = "packages/db/migrations", M0 = `${MD}/1270_plan_meses.sql`, T = "apps/web/lib/plan-meses.ts", S = "scripts/datos/plan-meses-en-seco.mjs";

export function planUnMesUnPago({ readFileSync, readdirSync, existsSync, falla, sinComent, archivos }) {
  for (const f of [M0, T, S]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del registro por mes de los planes");
  // Lo que queda después de TODAS las migraciones: la última definición manda.
  const migs = readdirSync(MD).filter((f) => f.endsWith(".sql")).sort().map((f) => [`${MD}/${f}`, readFileSync(`${MD}/${f}`, "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " ").toLowerCase()]).filter(([, t]) => /plan_m(?:onths|eses|es_de)|plan_visita_clase|plan_pago_en_duda/.test(t));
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
  if (!trozo("mesDeVisita").includes("plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone)") || !trozo("estaPagada").includes("await mesDeVisita(c, cita)") || !trozo("estaPagada").includes('f.estado === "paid" : null')) falla(G, T, 0, "«¿pagada?» no mira la fila del mes de la visita");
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
}
