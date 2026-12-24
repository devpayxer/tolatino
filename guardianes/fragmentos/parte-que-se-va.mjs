// 22 dic (decisión DE, «lo vivo») · Guardián parteQueSeVa: qué pasa con lo que está en curso cuando una de las partes se va (dinero, permisos y datos: CE, nace
// con su «al revés»). Reglas:
//   - Nacer y aceptar por primera vez exige a las dos partes, en la base: el disparador, con old.confirmed_at; lo ya aceptado no pasa por ahí. Tres excepciones.
//   - Las funciones de la regla corren como su dueño, con search_path fijo y sin permiso para public. El interruptor nace apagado y gobierna solo el disparador.
//   - Un cobro más sobre lo que ya está en curso (cuota, línea más, Pro, renovación) pregunta puedeCobrarNuevo, que solo mira si el negocio SE FUE
//     (negocio_se_fue) y la persona: una página oculta, en borrador o cerrada por un tiempo sigue cobrando. El atraso y el daño de una renta no preguntan.
//   - Lo que empieza y no nace en operations (comprar un patrocinio) pregunta puedeEmpezarNuevo (negocio_recibe). Fuera de eso, el código no usa negocio_recibe.
//   - La cuota que paga la propia persona pregunta solo por el negocio. Una pausa por la cuenta no cambia a «negocio». Un cobro nunca enviado no sale si falta una parte.
//   - Cancelar un plan del Hogar con el negocio ido devuelve la visita pagada que no se dio, una vez, con el cobro tomado antes que las citas.
//   - Los barridos preguntan por el negocio una vez, no por cada plan. Un «Voy» nuevo pregunta puedeEmpezarNuevo.
//   - Una devolución que sale sola no toca un cobro en disputa. Cancelar un plan de pagos de una tienda que se fue no cuesta.
//   - La purga conserva por fila lo vivo; cada tipo con su tope y uno total desde que se pide el borrado, con aviso al equipo.
//   - La puerta de una fecha con entradas dadas abre. Al negocio no se le dice que su cliente borra la cuenta; al cliente, nada de fraude ni suspensión.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesParteQueSeVa.cjs.
const G = "parteQueSeVa";
export const NOMBRE = G;

export function parteQueSeVa({ readFileSync, existsSync, falla, sinComent, ultimaFn, archivos }) {
  const L = "apps/web/lib", M = "packages/db/migrations/0555_partes_vivas.sql", M6 = "packages/db/migrations/0556_lo_vivo_con_tope.sql", PV = `${L}/partes-vivas.ts`;
  for (const f of [M, M6, PV]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la regla de lo vivo");
  const sql = (f) => readFileSync(f, "utf8").replace(/^\s*--.*$/gm, ""), m = sql(M), m6 = sql(M6), no = (f, t) => falla(G, f, 0, t);
  const fn = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`(?:async )?function ${n}(?:<\\w+>)?\\(`)); if (i < 0) { no(f, `${n}: esa función no existe (el guardián nombra la de verdad)`); return ""; } return t.slice(i, t.indexOf("\n}", i)); };
  const antes = (t, a, b) => t.includes(a) && t.includes(b) && t.indexOf(a) < t.indexOf(b);

  // (1) El disparador.
  if (!/create trigger operations_partes before insert on operations for each row execute function operations_partes\(\)/.test(m)) no(M, "toda operación que nace pasa por operations_partes");
  if (!/create trigger operations_partes_acepta before update of status, confirmed_at on operations for each row\s+when \(old\.confirmed_at is null and old\.status <> 'confirmed' and \(new\.status = 'confirmed' or new\.confirmed_at is not null\)\)/.test(m)) no(M, "aceptar por primera vez (old.confirmed_at nulo) pasa por operations_partes; lo ya aceptado, no");
  const t = ultimaFn("operations_partes");
  if (!/if not negocio_recibe\(new\.business_id\) then raise exception 'parte_fuera:negocio'/.test(t) || !/if not de_su_gente and not persona_recibe\(new\.user_id\) then raise exception 'parte_fuera:persona'/.test(t)) no(M, "operations_partes: exige al negocio y a la persona");
  if ((t.match(/return new;/g) ?? []).length !== 4) no(M, "operations_partes: el interruptor, la visita ya pagada, la reposición y el final; ninguna otra salida");
  if (!/de_su_gente boolean := new\.kind = 'shipment' or \(new\.kind = 'tickets' and det->>'comp' = 'true' and new\.total_cents = 0 and new\.pay_mode = 'none'\);/.test(t)) no(M, "operations_partes: solo el envío del negocio y su cortesía sin costo miran al negocio y no a la persona");
  if (!/tg_op = 'INSERT' and new\.total_cents = 0 then/.test(t) || !/p\.business_id = new\.business_id and p\.user_id = new\.user_id\s+and \(coalesce\(plan_mes_pagado\(s\.id, x\.mes\), s\.charges_ok > 0 and \(new\.scheduled_at at time zone c\.timezone\)::date < s\.next_charge_on\)\s+or \(s\.status = 'active' and not negocio_se_fue\(new\.business_id\) and persona_recibe\(new\.user_id\)\s+and exists \(select 1 from plan_months m where m\.plan_id = s\.id and m\.month = x\.mes and m\.state = 'open'\)\)\)\) then return new;/.test(t) || !/o\.business_id = new\.business_id and o\.user_id = new\.user_id\s+and o\.confirmed_at is not null\)/.test(t))
    no(M, "las excepciones se comprueban con los datos de la base: sin costo, del mismo negocio y persona, y la visita ya pagada (la fila de su mes o antes del próximo cobro), o la de un mes abierto si nadie se fue");
  if (!/\('operaciones\.partes_vivas', false,/.test(m)) no(M, "el interruptor operaciones.partes_vivas nace apagado");
  if (!/\('operaciones\.partes_vivas', false, false, '[^']*dejar de cobrar a favor de quien se fue [^']*rige siempre/.test(m) || archivos.some((x) => x.startsWith(`${L}/`) && x.endsWith(".ts") && /operaciones\.partes_vivas/.test(sinComent(x)))) no(M, "el interruptor gobierna solo el disparador: su nota lo dice y la app no lo lee");
  const nr = ultimaFn("negocio_recibe"), sf = ultimaFn("negocio_se_fue"), pr = ultimaFn("persona_recibe");
  if (!/p_negocio is null or exists/.test(nr) || !/b\.status = 'active'\) and not negocio_se_fue\(p_negocio\)/.test(nr) || !/b\.status in \('suspended', 'closed', 'merged'\)/.test(sf) || !/m\.kind = 'owner' and m\.status = 'active' and m\.user_id is not null and persona_recibe\(m\.user_id\)/.test(sf)) no(M, "negocio_recibe: publicado, con un dueño que sigue (o sin reclamar); sin negocio, sí");
  if (!/u\.delete_at is not null or u\.status in \('deleted_pending', 'deleted'\)/.test(pr)) no(M, "persona_recibe: una cuenta en borrado no empieza nada, también si lo pidió el equipo");
  for (const [f, tx, L0] of [[M, m, ["persona_recibe", "negocio_se_fue", "negocio_recibe", "puerta_sigue", "operations_partes"]], [M6, m6, ["vivo_tope_cumplido", "operacion_en_curso", "operacion_viva", "cuenta_con_vivo", "vivo_al_tope"]]]) {
    const rv = /revoke execute on function ([^;]+) from public;/.exec(tx)?.[1] ?? "";
    for (const n of L0) {
      if (!new RegExp(`function ${n}\\([^)]*\\) returns \\w+ language \\w+ (?:stable )?security definer set search_path = public, pg_temp`).test(tx)) no(f, `${n}: corre como su dueño y con search_path fijo`);
      if (!rv.includes(`${n}(`)) no(f, `${n}: sin permiso para public`);
    }
  }

  // (2) La puerta.
  if (!/puerta_sigue\(d\.id\)/.test(ultimaFn("puerta_puede")) || /b\.status = 'active'/.test(ultimaFn("puerta_puede"))) no(M, "puerta_puede: una fecha con entradas dadas abre aunque el negocio no esté publicado (puerta_sigue)");
  if (!/b\.status not in \('draft', 'merged'\)\s+and \(exists \(select 1 from tickets/.test(ultimaFn("puerta_sigue"))) no(M, "puerta_sigue: sin publicar, solo si la fecha tiene entradas dadas");
  if (!/where puerta_sigue\(d\.id\) and/.test(fn(`${L}/puerta.ts`, "misPuertas"))) no(`${L}/puerta.ts`, "«Tus puertas» enseña las mismas fechas que la base deja abrir");

  // (3) Los cobros nuevos.
  const pide = (f, n, a, que) => { if (!antes(fn(`${L}/${f}`, n), "await puedeCobrarNuevo(", a)) no(`${L}/${f}`, `${n}: ${que}`); };
  pide("layaway.ts", "pagarCuota", "cob.retenerPedido(", "una cuota más pregunta puedeCobrarNuevo antes de retener");
  if (!fn(`${L}/layaway.ts`, "pagarCuota").includes("await puedeCobrarNuevo({ negocio: x.biz }, c)")) no(`${L}/layaway.ts`, "pagarCuota: pregunta solo por el negocio; la persona termina de pagar lo que ya le aceptaron");
  pide("mercado.ts", "retenerMas", "pasarela.retener(", "retener más pregunta puedeCobrarNuevo antes de la tarjeta");
  pide("suscripcion.ts", "cobrarPeriodo", "return terminarCobro(", "un período de Pro pregunta puedeCobrarNuevo antes de anotar el cobro");
  for (const [f, n] of [["patrocinio.ts", "comprarPatrocinio"], ["patrocinio-evento.ts", "comprarPatrocinioEvento"]])
    if (!antes(fn(`${L}/${f}`, n), "const pn = await puedeEmpezarNuevo({ negocio, persona: quien });", "await cobrar(cobro)") || !/if \(!pn\.ok\) return \{ ok: false/.test(fn(`${L}/${f}`, n))) no(`${L}/${f}`, `${n}: comprar un patrocinio pregunta puedeEmpezarNuevo antes de cobrar`);
  pide("reparto-envios.ts", "crearEnvio", "insert into operations", "un envío del negocio pregunta puedeCobrarNuevo antes de nacer");
  pide("estimados.ts", "pedirExtra", "await insertarLineas(", "pedir algo más pregunta puedeCobrarNuevo");
  if (!/if \(sel\.length\) \{ const pn = await puedeCobrarNuevo\(\{ negocio: biz, persona: userId \}, c\); if \(!pn\.ok\) return/.test(fn(`${L}/estimados.ts`, "decidirEstimado")) || !/if \(si\) \{ const pn = await puedeCobrarNuevo\(\{ negocio: biz, persona: userId \}, c\); if \(!pn\.ok\) return/.test(fn(`${L}/estimados.ts`, "decidirExtra")))
    no(`${L}/estimados.ts`, "aprobar un arreglo o algo más pregunta puedeCobrarNuevo; no aprobar siempre se puede");
  if (!/b\.status = 'active' and not negocio_se_fue\(b\.id\) and persona_recibe\(s\.payer_user_id\) as b_on/.test(fn(`${L}/patrocinio.ts`, "vencerUno"))) no(`${L}/patrocinio.ts`, "vencerUno: no renueva si falta el negocio o quien paga");
  const ve = fn(`${L}/patrocinio-evento.ts`, "vencerUnoEvt");
  if (!/not negocio_se_fue\(s\.business_id\) and persona_recibe\(s\.payer_user_id\) as b_on/.test(ve) || !antes(ve, "const e = s.b_on ? await eventoPat(c, s.event_id, s.business_id) : null;", "await cobrar(") || !antes(ve, 's.duration === "until_event" || !e)', "await cobrar(") || !/: !e \|\| !vivoEvt\(e\) \? "no_sigue"/.test(ve)) no(`${L}/patrocinio-evento.ts`, "vencerUnoEvt: no renueva si se fue el negocio o quien paga");
  if (!/if \(fuera === "negocio"\) return aFree\(/.test(fn(`${L}/suscripcion.ts`, "fallo")) || (fn(`${L}/suscripcion.ts`, "procesar").match(/await fallo\(s, "verificar" in r, r\.fuera\)/g) ?? []).length !== 3) no(`${L}/suscripcion.ts`, "si el negocio se fue, el Pro termina sin cobrar");
  for (const f of ["cobro-fuera.ts", "rentas.ts", "renovar-retencion.ts"]) if (/puedeCobrarNuevo/.test(sinComent(`${L}/${f}`))) no(`${L}/${f}`, "el atraso y el daño de una renta y renovar una retención terminan lo aceptado: no preguntan puedeCobrarNuevo");
  const sg = /const segun = [\s\S]*?\n\};/.exec(sinComent(PV))?.[0] ?? "", pc = fn(PV, "puedeCobrarNuevo"), pe = fn(PV, "puedeEmpezarNuevo"), fp = fn(PV, "frenarPlan");
  if (!/if \(r\?\.n !== true\) return \{ ok: false, parte: "negocio" \}/.test(sg) || !/return r\.p === true \? \{ ok: true \} : \{ ok: false, parte: "persona" \}/.test(sg) || !/return segun\(/.test(pc) || !/return segun\(/.test(pe)) no(PV, "puedeCobrarNuevo y puedeEmpezarNuevo: sin un sí claro de la base, no se cobra");
  if (!/select not negocio_se_fue\(\$1::text\) as n, \$2::uuid is null or persona_recibe\(\$2::uuid\) as p/.test(pc) || /negocio_recibe/.test(pc)) no(PV, "puedeCobrarNuevo: lo que ya está en curso solo se frena si el negocio se fue (negocio_se_fue) o se fue la persona");
  if (!/select negocio_recibe\(\$1::text\) as n, \$2::uuid is null or persona_recibe\(\$2::uuid\) as p/.test(pe)) no(PV, "puedeEmpezarNuevo: lo que empieza exige un negocio que recibe (negocio_recibe)");
  for (const f of ["layaway.ts", "suscripcion.ts", "patrocinio.ts", "patrocinio-evento.ts", "mercado.ts", "estimados.ts", "reparto-envios.ts", "boletos-despues.ts"]) if (/negocio_recibe\(/.test(sinComent(`${L}/${f}`))) no(`${L}/${f}`, "lo que ya está en curso mira negocio_se_fue, no negocio_recibe (una página oculta o cerrada por un tiempo sigue cobrando)");
  if (!/set status = 'paused', paused_until = null, account_wait_at = null,[^`]*pause_reason = \$2/.test(fp) || !/coalesce\(plan_mes_pagado\(s\.id, [^\n]*\), s\.charges_ok > 0 and s\.next_visit_on < s\.next_charge_on\)\s+and s\.next_visit_on >= /.test(fp)) no(PV, "frenarPlan: en pausa con su razón y sin fecha (nadie la despierta sola); solo se da la visita ya pagada");

  if (!fp.includes("(status = 'active' or (status = 'paused' and pause_reason = 'negocio' and $2 = 'cuenta'))")) no(PV, "frenarPlan: una pausa por la cuenta no cambia a «negocio» (espera a «Reanudar»)");
  const rs = fn(`${L}/rsvp.ts`, "rsvp");
  if (!antes(rs, "await puedeEmpezarNuevo({ negocio: neg, persona: userId }, c)", "insert into rsvps") || !/if \(!pn\.ok\) return \{ ok: false/.test(rs)) no(`${L}/rsvp.ts`, "rsvp: un «Voy» nuevo pregunta puedeEmpezarNuevo antes de guardarse");

  // (4) El plan de pagos de una tienda.
  const lay = `${L}/layaway.ts`;
  if (!/const cargo = p\.sigue \? Math\.round/.test(fn(lay, "planDe")) || !/select not negocio_se_fue\(o\.business_id\) from operations o [^`]* as sigue/.test(fn(lay, "planDe"))) no(lay, "si la tienda se fue, cancelar no cuesta");
  const lb = fn(lay, "barrerPlanes");
  if (!/idas as materialized \(select business_id from tiendas where negocio_se_fue\(business_id\)\),\s+p as \(select id from cerca where business_id in \(select business_id from idas\)/.test(lb)
    || !/siguen as materialized \(select business_id from tiendas where not negocio_se_fue\(business_id\)\)\s+select [^`]*? from cerca where business_id in \(select business_id from siguen\)/.test(lb)) no(lay, "si la tienda se fue, nadie se atrasa; si solo está oculta o cerrada por un tiempo, el calendario sigue");
  if (!/d\.status in \('needs_response', 'under_review', 'lost', 'accepted'\)\) as disputa/.test(fn(lay, "reembolsarPlan")) || !antes(fn(lay, "reembolsarPlan"), "if (x.disputa) continue;", "cob.devolverPago(")) no(lay, "una devolución que sale sola no toca un cobro en disputa");

  if ((lb.match(/negocio_se_fue\(/g) ?? []).length !== 2 || (lb.match(/tiendas as materialized \(select distinct business_id from cerca\)/g) ?? []).length !== 2) no(lay, "barrerPlanes: primero los pagos cerca y después la pregunta, una vez por tienda");
  if (/Te devuelven \$\{money\(dev\.objetivo\)\}|devuelto: dev\.objetivo/.test(fn(lay, "cancelarPlan"))) no(lay, "cancelarPlan: el aviso dice lo que de verdad se devolvió, no lo que tocaba");

  // (5) Los textos.
  const tx = sinComent(PV), bloque = (n) => { const i = tx.indexOf(`const ${n}`); return i < 0 ? "" : tx.slice(i, tx.indexOf("\n};", i)); };
  const pn = /persona: \{([^}]*)\}/.exec(bloque("PARA_NEGOCIO"))?.[1] ?? "cuenta";
  if (/borr|cuenta|elimin|delet|account/i.test(pn)) no(PV, "al negocio no se le dice que su cliente está borrando la cuenta");
  if (!bloque("PARA_CLIENTE") || /fraud|suspend|congel|frozen/i.test(bloque("PARA_CLIENTE"))) no(PV, "al cliente no se le dice por qué el negocio no recibe");
  for (const [f, n, para] of [["pedidos.ts", "cambiarPaso", "negocio"], ["mercado.ts", "pasoMercado", "negocio"], ["mercado.ts", "crearPedidoMercado", "cliente"], ["boletos.ts", "pagarBoletos", "cliente"]]) {
    const c = fn(`${L}/${f}`, n);
    if (!c.includes(`textoParteFuera(e, "${para}")`)) no(`${L}/${f}`, `${n}: traduce la respuesta de la base para ${para}`);
  }

  if (!/textoParteFuera\(e, para\)/.test(fn(`${L}/reparto-envios.ts`, "atrapa")) || !fn(`${L}/reparto-envios.ts`, "crearEnvio").includes('}), quien.negocio ? "negocio" : "cliente");')) no(`${L}/reparto-envios.ts`, "crearEnvio: al negocio se le contesta con el texto del negocio");

  // (5b) Todo motor traduce el «no» de la base: cada función que hace nacer una operación o la acepta. Lo retenido se suelta antes de contestar.
  const TRADUCE = /textoParteFuera\(|sinParte\(/, NACE = /insert into operations \(/, ACEPTA = /update operations\b[^`]*\bconfirmed_at = (?:now\(\)|coalesce\(confirmed_at|case when \$2(?:::text)? = '(?:confirmed|accepted)')/;
  // Estas las traduce quien las llama: la función que lo hace, por su nombre.
  const POR = { "planes.ts:crearVisita": "visitaSiDeja" }, CON = { "boletos-despues.ts:darCortesia": "atrapa(", "reparto-envios.ts:crearEnvio": "atrapa(" };
  for (const f of archivos.filter((x) => x.startsWith(`${L}/`) && x.endsWith(".ts"))) {
    const t0 = sinComent(f), corto = f.slice(L.length + 1);
    if (!NACE.test(t0) && !ACEPTA.test(t0)) continue;
    for (const m0 of t0.matchAll(/^(?:export )?async function (\w+)\([\s\S]*?\n\}/gm)) {
      if (!NACE.test(m0[0]) && !ACEPTA.test(m0[0])) continue;
      const quien = POR[`${corto}:${m0[1]}`];
      if (quien ? !/parteFuera\(e\)/.test(fn(f, quien)) : !TRADUCE.test(m0[0]) && !(CON[`${corto}:${m0[1]}`] && m0[0].includes(CON[`${corto}:${m0[1]}`]) && TRADUCE.test(t0))) no(f, `${m0[1]}: traduce la respuesta de la base cuando falta una de las partes (partes-vivas)`);
      const fin = m0[0].lastIndexOf("} catch ("), c = fin < 0 ? "" : m0[0].slice(fin);
      if (/soltarSuelta\(/.test(c) && /textoParteFuera\(/.test(c) && c.indexOf("soltarSuelta(") > c.indexOf("textoParteFuera(")) no(f, `${m0[1]}: lo retenido se suelta antes de contestar`);
    }
  }
  // Lo ya aceptado se termina aunque la página no esté publicada; loAceptado cambia solo el estado del negocio.
  if (!sinComent(PV).includes("`(b.status = 'active' or (${aceptado}::boolean and b.status not in ('draft', 'merged')))`")) no(PV, "ESTADO_NEGOCIO: loAceptado quita solo el «publicado»; sin él, publicado");
  for (const f of ["citas.ts", "reservas.ts"]) if (!/\$\{ESTADO_NEGOCIO\("\$\d"\)\}[\s\S]*!!o\.loAceptado\]/.test(fn(`${L}/${f}`, "contexto"))) no(`${L}/${f}`, "contexto: el estado del negocio sale de ESTADO_NEGOCIO");

  // (5c) El plan del Hogar, la renta que nadie recogió y el precio de una solicitud.
  const pl = `${L}/planes.ts`, un = fn(pl, "unPlan");
  if (!antes(un, "const freno = await frenarPlan(x.id);", "await cobrarPeriodo(") || !/if \(freno && !\("sigue" in freno\)\) \{[\s\S]*?return;\n  \}/.test(un)) no(pl, "unPlan: antes de cobrar mira si una de las partes se fue (frenarPlan) y ahí termina");
  pide("planes.ts", "cobrarPeriodo", "CF.anotarCobro(", "un mes más del plan pregunta puedeCobrarNuevo antes de anotar el cobro");
  pide("planes.ts", "planCliente", "greatest(coalesce(next_charge_on", "«Reanudar» pregunta puedeCobrarNuevo");
  const tp = sinComent(pl);
  const tq = /const TOCA_PLAN = `[\s\S]*?`;/.exec(tp)?.[0] ?? "";
  if (!/parados as materialized \(select distinct business_id from plan_subscriptions where status = 'paused' and pause_reason = 'negocio'\),\s+vuelven as materialized \(select business_id from parados where not negocio_se_fue\(business_id\)\)/.test(tq) || (tq.match(/negocio_se_fue\(/g) ?? []).length !== 1
    || !/from vuelven n join plan_subscriptions w on w\.business_id = n\.business_id where w\.status = 'paused' and w\.paused_until is null and w\.pause_reason = 'negocio'/.test(tq) || !/s\.pause_reason = 'negocio' and s\.business_id in \(select business_id from vuelven\)/.test(tq)
    || !/create index if not exists plan_subs_parado_negocio_idx on plan_subscriptions \(business_id\) where status = 'paused' and pause_reason = 'negocio';/.test(m6)) no(pl, "TOCA_PLAN: el plan parado por el negocio toca cuando el negocio vuelve, y solo entonces");
  if (!/const espera = p\.st === "active" && p\.next === d\.next && \(a\.enviada \|\| \(await puedeCobrarNuevo\(\{ negocio: a\.negocio, persona: a\.payer \}\)\)\.ok\);/.test(fn(pl, "terminarCobroPlan"))) no(pl, "terminarCobroPlan: un cobro que nunca se mandó no sale si falta una de las partes");
  const vd = fn(pl, "visitaSinDar"), cx = fn(pl, "planCliente");
  if (!/s\.charges_ok > 0 and \(s\.next_visit_on < s\.next_charge_on or exists \(select 1 from operations w where w\.kind = 'appointment' and w\.details->>'plan' = o\.number and w\.status = 'confirmed' and \(w\.details \? 'repone' or \(w\.scheduled_at at time zone ci\.timezone\)::date < s\.next_charge_on\)\)\s+or exists \(select 1 from plan_months m where m\.plan_id = s\.id and m\.state in \('paid', 'review'\) and m\.payment_id is not null\)\)\s+and negocio_se_fue\(s\.business_id\)/.test(vd) || !/bool_or\(v\.status = 'done' or \(v\.status = 'confirmed' and coalesce\(v\.status_detail, ''\) <> ''\)\) as hecha/.test(vd) || !/!r\.hecha \?/.test(vd) || !/d\.status in \('needs_response', 'under_review', 'lost', 'accepted'\)/.test(vd))
    no(pl, "visitaSinDar: solo con el negocio ido, una visita pagada que no se dio, y sin tocar un cobro en disputa");
  // KG + JP · Con registro por mes lo devuelve vaciarPlan (guardián planUnMesUnPago), antes de cerrar el plan; sin filas, el camino de siempre, desde visitaSinDar.
  const conF = cx.indexOf("if (s.filas) {", cx.indexOf('if (que === "cancelar") {')), cxS = cx.slice(cx.indexOf("const sd = await visitaSinDar(c, s.id);"));
  if (conF < 0 || !antes(cx.slice(conF), ".vaciarPlan(c, userId, numero)", "update plan_subscriptions set status = 'cancelled'") || !antes(cxS, "const sd = await visitaSinDar(c, s.id);", "update plan_subscriptions set status = 'cancelled'") || !antes(cxS, ".anotarDevolucionPago(c, { paymentId: sd.pid, centavos: sd.monto,", "update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = $1") || !cx.includes("const idem = `plan-cx-${s.id}-${sd.pid}`;") || !cx.includes("dinero = await devolverVisita("))
    no(pl, "cancelar un plan con el negocio ido: la visita pagada que no se dio se devuelve, anotada en la misma transacción y antes de tocar las citas");
  if (!antes(fn(pl, "planCliente"), "if (s.parado) {", "then 'active' else status end")) no(pl, "cambiar la tarjeta no reanuda un plan parado porque una de las partes se fue");
  if (!fn(pl, "planFrenado").includes("(s.pause_reason = 'servicio' or not ${PAGADA})") || !/const PAGADA = "coalesce\(plan_mes_pagado\([^\n]*\), s\.charges_ok > 0 and \(v\.scheduled_at at time zone ci\.timezone\)::date < s\.next_charge_on\)";/.test(tp)) no(pl, "planFrenado: quita solo las visitas que nadie pagó");
  if (!antes(fn(`${L}/rentas.ts`, "rentaNegocio"), "if (await noRecogida(x)) return", ".anotarCobro(") || !/select negocio_se_fue\(\$1::text\) as v/.test(fn(`${L}/rentas.ts`, "noRecogida"))) no(`${L}/rentas.ts`, "una renta que nadie recogió de un negocio que se fue se cancela antes de cobrar");
  for (const [n, a] of [["responderSolicitud", "update request_targets"], ["responderPieza", "update request_targets"], ["aceptarEm", "set accepted_business_id"]]) if (!antes(fn(`${L}/solicitudes.ts`, n), "await puedeEmpezarNuevo({ negocio", a)) no(`${L}/solicitudes.ts`, `${n}: mandar un precio o tomar una urgencia pregunta puedeEmpezarNuevo`);

  // (6) La purga.
  const oc = ultimaFn("operacion_en_curso"), pu = `${L}/datos/purgar.ts`, pg = fn(pu, "purgarVencidas");
  for (const r of oc.split(/\n\s*(?=when |else )/).filter((x) => /^(when|else) /.test(x))) if (!/now\(\)|then false/.test(r)) no(M6, `operacion_en_curso: cada rama con su tope («${r.slice(0, 60)}»)`);
  if (!/operacion_en_curso\(p_op\) and not coalesce\(\(select vivo_tope_cumplido\(/.test(ultimaFn("operacion_viva"))) no(M6, "operacion_viva: con el tope total de la cuenta");
  if (!/select u\.purged_at is not null or u\.delete_at/.test(ultimaFn("vivo_tope_cumplido"))) no(M6, "una cuenta ya borrada del todo no espera a nada (el repaso limpia lo que siga abierto)");
  if (!/u\.delete_at - interval '30 days' \+ make_interval\(days => cfg_int\('vivo_tope_dias'\)\) <= now\(\)/.test(ultimaFn("vivo_tope_cumplido")) || !/\('vivo_tope_dias', 30, 180, 90,/.test(m6)) no(M6, "el tope total cuenta desde que se pide el borrado y sale de Configuración");
  for (const n of ["encargo_vivo", "tramo_necesita_direccion"]) if (!/not (?:exists \(select 1 from operations o where o\.id = p_op and )?vivo_tope_cumplido\(o\.user_id\)/.test(ultimaFn(n))) no(M6, `${n}: respeta el tope total`);
  if (!/if operacion_viva\(\(to_jsonb\(old\)->>tg_argv\[0\]\)::bigint\) then return null; end if;/.test(ultimaFn("purga_espera_vivo")) || !/when \(current_setting\(''tl\.purga'', true\) = ''si''\)/.test(m6)) no(M6, "con la marca de la purga, la fila de algo vivo no cambia");
  for (const n of ["operations", "operation_lines", "operation_events", "op_private", "delivery_messages", "plan_subscriptions", "tickets"]) if (!m6.includes(`('${n}', '''`)) no(M6, `${n}: espera a que termine lo vivo`);
  if (!/p\.finished_at > now\(\) - interval '1 day'\) and cuenta_con_vivo\(u\.id\)\)/.test(pg)) no(pu, "una cuenta que solo espera lo vivo se repite una vez al día (cuenta_con_vivo)");
  if (!antes(pg, "avisarAlTope(x.id)", "purgarCuenta(x.id)") || !/unaVez: `purga_vivo_tope:\$\{cuenta\}`/.test(fn(pu, "avisarAlTope"))) no(pu, "al llegar al tope el equipo recibe un aviso, una vez por cuenta");
}
