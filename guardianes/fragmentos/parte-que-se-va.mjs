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
// Subida 2 (23 dic, DE y EB):
//   - Suspender pausa los pagos al banco del negocio y de sus sillas; la pausa es «hay una causa abierta» (payout_holds): quitar una no suelta la otra. Un tipo de operación
//     nuevo dice cómo se cierra si nadie lo aceptó (CIERRE). Cerrar: el cobro, la operación, releer, anotar la devolución y después la pasarela; el aviso, uno y sin el porqué.
//   - Lo aceptado de un negocio que se fue se cancela sin perder nada, en cada motor con depósito. Quien pidió borrarse deja sus planes en pausa por la cuenta, siempre.
//   - La visita pagada que nadie marcó vuelve sola pasado el plazo de Configuración: una función dice qué pagó cada cobro y hay una sola llave.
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

  if (!fp.includes("(status = 'active' or (status = 'paused' and pause_reason is distinct from 'cuenta' and $2 = 'cuenta'))")) no(PV, "frenarPlan: una pausa por la cuenta no cambia a «negocio» (espera a «Reanudar»)");
  const rs = fn(`${L}/rsvp.ts`, "rsvp");
  if (!antes(rs, "await puedeEmpezarNuevo({ negocio: neg, persona: userId }, c)", "insert into rsvps") || !/if \(!pn\.ok\) return \{ ok: false/.test(rs)) no(`${L}/rsvp.ts`, "rsvp: un «Voy» nuevo pregunta puedeEmpezarNuevo antes de guardarse");

  // (4) El plan de pagos de una tienda.
  const lay = `${L}/layaway.ts`;
  if (!/const cargo = p\.sigue \? Math\.round/.test(fn(lay, "planDe")) || !/select not negocio_se_fue\(o\.business_id\) from operations o [^`]* as sigue/.test(fn(lay, "planDe"))) no(lay, "si la tienda se fue, cancelar no cuesta");
  const lb = fn(lay, "barrerPlanes");
  if (!/idas as materialized \(select business_id from tiendas where negocio_se_fue\(business_id\)\),\s+p as \(select id from cerca where business_id in \(select business_id from idas\)/.test(lb)
    || !/siguen as materialized \(select business_id from tiendas where not negocio_se_fue\(business_id\)\)\s+select [^`]*? from cerca where business_id in \(select business_id from siguen\)/.test(lb)) no(lay, "si la tienda se fue, nadie se atrasa; si solo está oculta o cerrada por un tiempo, el calendario sigue");
  // S-82 · Lo devuelve lib/devolucion-sola.ts, que mira la disputa con el candado del cobro (guardián ningunaSalidaSoloAvisa); el plan no manda nada por su cuenta.
  if (/\b(?:devolverPago|anotarDevolucionPago|devolverAlCancelar|devolverOperacion)\(/.test(sinComent(lay)) || !fn(lay, "cancelarPlan").includes("await saldar(llavePlan(x.numero))")) no(lay, "una devolución que sale sola no toca un cobro en disputa");

  if ((lb.match(/negocio_se_fue\(/g) ?? []).length !== 2 || (lb.match(/tiendas as materialized \(select distinct business_id from cerca\)/g) ?? []).length !== 2) no(lay, "barrerPlanes: primero los pagos cerca y después la pregunta, una vez por tienda");
  if (!/dev = suma\("hecha"\),/.test(fn(lay, "cancelarPlan")) || !/`Te devuelven \$\{money\(dev\)\}/.test(fn(lay, "cancelarPlan")) || !/devuelto: dev,/.test(fn(lay, "cancelarPlan"))) no(lay, "cancelarPlan: el aviso dice lo que de verdad se devolvió, no lo que tocaba");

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
  const POR = { "planes.ts:crearVisita": "visitaSiDeja", "semana-cobro.ts:guardarPedido": "terminar" /* C-10 · ya cobrado y sin pedido: terminar lo devuelve entero */, "mesa-qr-cobro.ts:anotar": "terminar" /* C-11b · igual: ya cobrado, vuelve entero */ }, CON = { "boletos-despues.ts:darCortesia": "atrapa(", "reparto-envios.ts:crearEnvio": "atrapa(" };
  for (const f of archivos.filter((x) => x.startsWith(`${L}/`) && x.endsWith(".ts"))) {
    const t0 = sinComent(f), corto = f.slice(L.length + 1);
    if (!NACE.test(t0) && !ACEPTA.test(t0)) continue;
    for (const m0 of t0.matchAll(/^(?:export )?async function (\w+)\([\s\S]*?\n\}/gm)) {
      if (!NACE.test(m0[0]) && !ACEPTA.test(m0[0])) continue;
      const quien = POR[`${corto}:${m0[1]}`];
      if (quien ? !/parteFuera\(e\)/.test(fn(f, quien)) : !TRADUCE.test(m0[0]) && !(CON[`${corto}:${m0[1]}`] && m0[0].includes(CON[`${corto}:${m0[1]}`]) && TRADUCE.test(t0))) no(f, `${m0[1]}: traduce la respuesta de la base cuando falta una de las partes (partes-vivas)`);
      const fin = m0[0].lastIndexOf("} catch ("), c = fin < 0 ? "" : m0[0].slice(fin);
      // 25 dic · Lo suelta la guardia (gd.fallo) o, donde aún no la hay, soltarSuelta.
      const suelta = c.search(/soltarSuelta\(|\bgd\.fallo\(/);
      if (suelta >= 0 && /textoParteFuera\(/.test(c) && suelta > c.indexOf("textoParteFuera(")) no(f, `${m0[1]}: lo retenido se suelta antes de contestar`);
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
  const vd = fn(pl, "visitaSinDar"), dc = fn(pl, "visitaDelCobro"), cx = fn(pl, "planCliente");
  if (!/s\.charges_ok > 0 and \(s\.next_visit_on < s\.next_charge_on or exists \(select 1 from operations w where w\.kind = 'appointment' and w\.details->>'plan' = o\.number and w\.status = 'confirmed' and \(w\.details \? 'repone' or \(w\.scheduled_at at time zone ci\.timezone\)::date < s\.next_charge_on\)\)\s+or exists \(select 1 from plan_months m where m\.plan_id = s\.id and m\.state in \('paid', 'review'\) and m\.payment_id is not null\)\)\s+and \(\$2::boolean or negocio_se_fue\(s\.business_id\)\)/.test(vd) || !/const r = p \? await visitaDelCobro\(c, p\.pid\) : null;\s*return r && \(r\.que === "sin_dar" \|\| r\.que === "duda" \|\| r\.que === "disputa"\) \? \{[^}]*equipo: r\.equipo, revisar: r\.que !== "sin_dar" \|\| r\.equipo, disputa: r\.que === "disputa" \} : null;/.test(vd))
    no(pl, "visitaSinDar: solo con el negocio ido, y lo que diga visitaDelCobro: una visita pagada que no se dio (o en duda o en disputa, que la revisa el equipo)");
  if (!/bool_or\(v\.status = 'done' or v\.contada\) as hecha, bool_or\(v\.status = 'confirmed' and coalesce\(v\.status_detail, ''\) <> ''\) as en_curso, bool_or\(v\.scheduled_at <= now\(\) or v\.status = 'change_proposed'\) as duda/.test(dc) || !/cobro_en_disputa\(p\.id\) as disputa/.test(dc)
    || !dc.includes('r.monto <= 0 ? "devuelto" : r.hecha ? "hecha" : r.en_curso ? "en_curso" : r.disputa ? "disputa" : r.duda ? "duda" : "sin_dar"') || !/cobro_queda\(p\.id\) as monto/.test(dc) || !/and not v\.repuesta and case when s\.filas then v\.mes = p\.desde else v\.dia >= p\.desde and v\.dia < coalesce\(sig\.dia, s\.cobro/.test(dc) || !/m\.payment_id = p\.id and m\.state = 'review'\) as equipo/.test(dc) || !tp.includes("v.details ? 'repuestaPor' as repuesta"))
    no(pl, "visitaDelCobro: hecha (no la que ya se repuso), en curso, en disputa o devuelta no vuelve sola; la visita es la del período de ESE cobro");
  // KG + JP · Con registro por mes lo devuelve vaciarPlan (guardián planUnMesUnPago), antes de cerrar el plan; sin filas, el camino de siempre, desde visitaSinDar.
  const conF = cx.indexOf("if (s.filas) {", cx.indexOf('if (que === "cancelar") {')), cxS = cx.slice(cx.indexOf("const sd = await visitaSinDar(c, s.id);"));
  if (conF < 0 || !antes(cx.slice(conF), ".vaciarPlan(c, userId, numero)", "update plan_subscriptions set status = 'cancelled'") || !antes(cxS, "const sd = await visitaSinDar(c, s.id);", "update plan_subscriptions set status = 'cancelled'") || !antes(cxS, ".anotarDevolucionPago(c, { paymentId: sd.pid, centavos: sd.monto,", "update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = $1") || !cx.includes("const idem = llaveVisita({ sub: s.id, pid: sd.pid });") || !tp.includes("const llaveVisita = (x: { sub: string; pid: string }) => `plan-cx-${x.sub}-${x.pid}`;") || (tp.match(/plan-cx-/g) ?? []).length !== 1 || !cx.includes("dinero = await devolverVisita("))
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

  // (7) Subida 2 · Lo que nadie aceptó.
  const PCI = `${L}/partes-cierre.ts`, M70 = "packages/db/migrations/0700_pausa_de_pagos_por_causa.sql", M71 = "packages/db/migrations/0701_lo_que_nadie_acepto.sql", PB = `${L}/pagos-banco.ts`, AN = "apps/web/app/admin/acciones-negocios.ts", AC = "apps/web/app/admin/acciones-colas.ts", AD = "apps/web/app/admin/acciones-dinero.ts";
  for (const f of [PCI, M70, M71, PB, AN, AC, AD]) if (!existsSync(f)) return no(f, "falta un archivo de la regla de lo vivo (subida 2)");
  const pc2 = sinComent(PCI), cu = fn(PCI, "cerrarUna"), mapa = /export const CIERRE[^=]*= \{([\s\S]*?)\n\};/.exec(pc2)?.[1] ?? "";
  const kinds = archivos.filter((f) => /^packages\/db\/migrations\/.*\.sql$/.test(f)).sort().map((f) => /add constraint operations_kind_check check \(kind = any \(array\[([^\]]*)\]/.exec(sql(f))?.[1]).filter(Boolean).pop() ?? "";
  const lista = [...kinds.matchAll(/'(\w+)'/g)].map((x) => x[1]);
  if (lista.length < 17) no(PCI, "no se pudo leer la lista de tipos de operations (operations_kind_check)");
  for (const k of lista) if (!new RegExp(`(?:^|[\\s,])${k}: (?:null|\\{)`, "m").test(mapa)) no(PCI, `CIERRE: el tipo «${k}» no dice cómo se cierra lo que nadie aceptó (null si nace aceptado)`);
  for (const [k, re] of [["order", /devolver\(c, o\.id\)/], ["market_order", /devolverInventarioMercado\(c, o\.id\)/], ["hold", /soltarSinAceptar\(c, o\.id\)/], ["trip", /soltarAsientos\(c, o\.id\)/], ["enrollment", /soltarCupoVivo\(c,/], ["visit", /soltarHora\(c,/], ["party", /update party_days set removed_at = now\(\)/], ["night", /soltarCodigo\(c, o\.id\)/]])
    if (!re.test(new RegExp(`\\n  ${k}: \\{[\\s\\S]*?(?=\\n  \\w+: |$)`).exec(mapa)?.[0] ?? "")) no(PCI, `CIERRE.${k}: suelta lo que ocupaba`);
  if (!pc2.includes("const SIN_ACEPTAR = `o.status in ('pending', 'change_proposed') and o.confirmed_at is null`;")) no(PCI, "no aceptado: pendiente o con un cambio propuesto, y confirmed_at vacío; un cambio sobre algo aceptado no entra");
  const orden = ["await M.candado?.(c, o0);", "from payments where operation_id = $1::bigint order by payments.id for update", "select 1 from operations where id = $1::bigint for update", "(negocio_se_fue(o.business_id) or not persona_recibe(o.user_id)) as ok", "if (!o) return null;", "await M.suelta?.(c, o);", "update operations set status = 'cancelled'", "await seDebe(c, { opId: id, idem: llave(id),", "return o;", "await saldar(llave(id))", "await avisarCierre(id);"].map((x) => cu.indexOf(x));
  if (orden.some((x, i) => x < 0 || (i && x <= orden[i - 1]))) no(PCI, "cerrarUna: candado del motor, cobros por id, operación, releer, soltar, cancelar y escribir la deuda en la transacción; la pasarela y el aviso, después");
  if (!/const llave = \(op: string\) => `cierre-op-\$\{op\}`;/.test(pc2) || /anotarDevolucionPago|soltarRetencion/.test(pc2) || !/if \(uno !== false && otro !== false\) await dicho\(llave\(id\)\);/.test(fn(PCI, "avisarCierre"))) no(PCI, "cerrarUna: su dinero va solo por su deuda (lib/devolucion-sola.ts), con una llave por operación, y se cierra al avisar");
  if (!/d\.told_at is null and d\.idem_key = 'cierre-op-' \|\| o\.id::text[\s\S]*await avisarSuDinero\(k, L\)\)\) await dicho\(k\);/.test(fn(PCI, "barrerCierres"))) no(PCI, "barrerCierres: si su aviso no salió y la otra parte volvió, quien pagó recibe el de su dinero");
  if ((fn(PCI, "avisarCierre").match(/\bunaVez\b/g) ?? []).length < 3 || !/const otro = x\.ido \|\| await A\.avisarNegocio/.test(fn(PCI, "avisarCierre")) || !/"sal_cierre" : "cierre_cliente"/.test(fn(PCI, "avisarCierre"))) no(PCI, "avisarCierre: uno por operación y destinatario; neutro en salud; al negocio que se fue no se le escribe");
  const m71 = sql(M71), i71 = m71.indexOf("notif_templates"); if (i71 < 0) no(M71, "no se encontraron los avisos del cierre (notif_templates)");
  if (/fraude|suspend|sanci|borr[aó]|congel|fraud|sanction|delet|frozen/i.test(m71.slice(Math.max(0, i71)))) no(M71, "los avisos del cierre no dicen por qué la otra parte ya no está");
  if (!antes(fn(AN, "cambiarEstado"), "status = $2, status_reason", 'cerrarLoNoAceptado({ negocio: id })') || !/if \(r\.ok && estado !== "hidden"\)/.test(fn(AN, "cambiarEstado")) || !antes(fn(AN, "cambiarEstado"), "status = $2, status_reason", "pausaPorEstado(id)")) no(AN, "suspender (y cerrar) cancela lo que nadie aceptó y pausa los pagos, con el estado ya guardado");
  if (!antes(fn(AN, "restaurar"), "status = 'active'", "pausaPorEstado(id)")) no(AN, "restaurar pregunta si queda otra pausa antes de soltar los pagos");
  if (!/cerrarLoNoAceptado\(\{ persona: u\.id \}\)/.test(fn(`${L}/perfil.ts`, "borrarCuenta")) || !/if \(borrada\) await [^\n]*cerrarLoNoAceptado\(\{ persona: borrada \}\)/.test(sinComent(AC))) no(PCI, "pedir el borrado (la persona o el equipo) cancela lo que nadie le aceptó");
  if (!/\["partesCierre", async \(\) => \(await import\("\.\/partes-cierre"\)\)\.barrerCierres\(\)\]/.test(sinComent(`${L}/barrido.ts`)) || !/\["planesSinDar", async \(\) => \(await import\("\.\/planes"\)\)\.barrerVisitasSinDar\(\)\]/.test(sinComent(`${L}/barrido.ts`))) no(`${L}/barrido.ts`, "el barrido termina lo que quedó a medias (partesCierre, planesSinDar)");

  // (8) Los pagos al banco, por causa.
  const m70 = sql(M70), ap = ultimaFn("payout_holds_aplicar"), bp = ultimaFn("businesses_pausa_pagos") || ap;
  if (!/create unique index if not exists payout_holds_abierta_uq on payout_holds \(business_id, cause\) where released_at is null/.test(m70)) no(M70, "payout_holds: una causa abierta por negocio");
  if (!/pg_advisory_xact_lock\(hashtextextended\('pausa-pagos:' \|\| p_negocio, 0\)\)/.test(ap) || !/released_at is null/.test(ap) || !/update stripe_accounts set payouts_paused = h\.id is not null, paused_reason = left\(h\.reason, 300\), paused_at = h\.held_at, paused_by = h\.held_by,\s+payouts_sync_at = case when payouts_paused is distinct from \(h\.id is not null\) then now\(\) else payouts_sync_at end/.test(ap) || !/\(payouts_paused, paused_reason, paused_at, paused_by\) is distinct from \(h\.id is not null,/.test(ap) || !/update member_payout_accounts a set payouts_paused = z\.p, payouts_sync_at = now\(\)[^;]*?silla or silla_congelada\(m\.id\) as p/.test(ap)) no(M70, "payout_holds_aplicar: en pausa si hay alguna causa abierta, en la cuenta del negocio y en las de sus sillas");
  if (!/create trigger businesses_pausa_pagos after update of status on businesses/.test(m70) || !/'suspension'/.test(bp)) no(M70, "suspender abre la causa «suspension» y salir de suspendido la cierra, en la base");
  if (/driver_stripe_accounts/.test(m70)) no(M70, "la cuenta del repartidor independiente no entra en la pausa de un negocio");
  if (/released_at = [^\n]*cause = 'suspension'/.test(sinComent(AD)) || !/F\.quitarPausa\(c, s, id, "equipo", m, igualA, E2\)/.test(sinComent(AD)) || !/values \(\$1, 'equipo', \$2, \$3::uuid\)/.test(sinComent(AD)) || archivos.some((f) => /^apps\/web\/.*\.tsx?$/.test(f) && /update (?:stripe_accounts|member_payout_accounts) set (?:(?!\bwhere\b)[^`])*payouts_paused = /.test(sinComent(f)))) no(AD, "la pausa del equipo se escribe en payout_holds (causa «equipo»); la app no toca payouts_paused");
  if (!/await aplicarEnSilla\(m\)/.test(fn(PB, "aplicarPausaEnStripe")) || !/pasarela\.cuentaPagos\(x\.acct, x\.paused\)/.test(fn(PB, "aplicarEnSilla"))) no(PB, "la pausa llega a Stripe también en las sillas, con lo que dice la base");

  // (8b) Quién la pone y quién la quita. El estado de un negocio mueve su pausa: quien lo cambia declara antes quién es. La cuenta de una silla, como la del negocio; una causa solo se cierra.
  for (const f of archivos.filter((x) => /^apps\/web\/(?:app|lib)\/.*\.tsx?$/.test(x))) for (const m0 of sinComent(f).matchAll(/update businesses set (?:(?!`)[\s\S])*?\bstatus = ([^,\s]+)/g)) {
    if (/^'(?:merged|hidden|draft)'$/.test(m0[1])) continue; // no abren ni cierran la causa de la suspensión
    const t0 = sinComent(f), ini = Math.max(t0.lastIndexOf("\nexport async function ", m0.index), t0.lastIndexOf("\nasync function ", m0.index));
    if (!/await ponerAcceso\(c, \{ (?:equipo|sistema): /.test(t0.slice(ini, m0.index))) no(f, "cambiar el estado de un negocio mueve la pausa de sus pagos: ponerAcceso (equipo o sistema) antes, en la misma transacción");
  }
  const mq = ultimaFn("member_payout_accounts_quien"), nc = ultimaFn("cuenta_nace_con_pausa"), pd = ultimaFn("stripe_accounts_pausa_directa"), hf = ultimaFn("payout_holds_fija");
  if (!/if coalesce\(acceso_es_dueno\(\) or acceso_ve_todo\(\), false\) then return new; end if;\s+if new\.payouts_paused is distinct from old\.payouts_paused then\s+raise exception/.test(mq) || !/create trigger member_payout_accounts_quien before update on member_payout_accounts for each row/.test(m70)) no(M70, "member_payout_accounts_quien: la pausa de una silla la ponen y la quitan solo el equipo o el sistema");
  if (!/x\.business_id = new\.business_id and x\.released_at is null/.test(nc) || !/if p and not new\.payouts_paused then new\.payouts_paused := true; new\.payouts_sync_at := now\(\);/.test(nc) || !/new\.paused_reason := left\(h\.reason, 300\)/.test(nc)
    || !/create trigger stripe_accounts_nace_con_pausa before insert on stripe_accounts/.test(m70) || !/create trigger member_payout_accounts_nace_con_pausa before insert or update of business_id on member_payout_accounts/.test(m70)) no(M70, "cuenta_nace_con_pausa: la cuenta que nace, o la silla que cambia de negocio, toma la pausa del suyo, con su motivo");
  if (!/and cause = 'equipo' and released_at is null/.test(pd) || !/update payout_holds set released_at = released_at where business_id = new\.business_id and released_at is null/.test(pd) || /cause = 'suspension'/.test(pd) || !/create trigger stripe_accounts_pausa_directa after update of payouts_paused on stripe_accounts/.test(m70)) no(M70, "stripe_accounts_pausa_directa: la pausa escrita en la cuenta es la causa «equipo» y quitarla no suelta otra");
  if (!/if tg_op = 'DELETE' then\s+if acceso_es_dueno\(\) then return old; end if;\s+raise exception/.test(hf) || !/\(new\.business_id, new\.cause, new\.held_at, new\.reason, new\.held_by\) is distinct from/.test(hf) || !/old\.released_at is not null and \(new\.released_at, new\.released_by\) is distinct from/.test(hf) || !/create trigger payout_holds_fija before update or delete on payout_holds/.test(m70)) no(M70, "payout_holds_fija: una causa solo se cierra, una vez; ni se borra ni cambia de motivo o de autor");
  const EV = "pruebas/e2e/vivo-cierre.cjs", ev = existsSync(EV) ? readFileSync(EV, "utf8") : "";
  if (!ev.includes("pool = (u = ENT.sec('DATABASE_URL_APP'))") || !ev.includes("A = pool(), B = pool(),") || !ev.includes("ra.u === 'tolatino_app' && !ra.s")) no(EV, "vivo-cierre corre el servidor con el papel de la app (DATABASE_URL_APP), no con el dueño de la base");

  // (9) Lo aceptado de un negocio que se fue: cancelar no cuesta.
  if (!/o\.ido \? "a_tiempo"/.test(sinComent(`${L}/citas-salidas.ts`)) || !/\(negocio_se_fue\(o\.business_id\) or \$\{POR_ASIGNAR\}\) as ido/.test(sinComent(`${L}/citas-salidas.ts`))) no(`${L}/citas-salidas.ts`, "cancelar una cita de un negocio que se fue es siempre a tiempo");
  if (!/\(!o\.ido && vaAlCliente\(o\.det\)/.test(sinComent(`${L}/citas-salidas.ts`)) || !fn(`${L}/citas-flujo.ts`, "citaCliente").includes('que === "nollego" && !nadie && !o.ido')) no(`${L}/citas-flujo.ts`, "«No llegó» con el negocio ido no se ofrece, y si se toca sale como cancelar");
  /* Transporte lo decide en un solo sitio (alCancelarViaje): con el negocio ido la razón es «sin_servicio», antes que ninguna otra de una reserva confirmada, y vuelve todo. */
  { const vs = sinComent(`${L}/viajes-salidas.ts`), vc = fn(`${L}/viajes.ts`, "viajeCliente");
    if (!vs.includes("negocio_se_fue(o.business_id) as se_fue") || !vs.includes('const razon: RazonCx = !conf ? "solicitud" : o.se_fue ? "sin_servicio" :') || !vs.includes('mitad: razon === "tarde" &&') || !vc.includes('s.razon === "no_llego" || s.razon === "sin_servicio"))) {') || !vc.includes("await devolverEntero(o.id, numero, razon, userId)")) no(`${L}/viajes.ts`, "viajeCliente: con el negocio ido el depósito vuelve entero, sin importar el plazo"); }
  for (const [f, n] of [["fiestas-reservas.ts", "fiestaCliente"], ["noche-reservas.ts", "nocheCliente"], ["inscripciones.ts", "inscCliente"], ["evento-privado.ts", "cancelarEvp"]]) if (!/await negocioSeFue\(c, o\.biz\)/.test(fn(`${L}/${f}`, n))) no(`${L}/${f}`, `${n}: con el negocio ido el depósito vuelve entero, sin importar el plazo`);

  // (10) Los planes de quien pide borrarse, y la visita pagada que nadie marcó.
  if (!antes(fp, "puedeCobrarNuevo({ persona: s.uid, negocio: null }, c)", "puedeCobrarNuevo({ negocio: s.biz, persona: s.uid }, c)") || !fp.includes('if (mia.ok && s.st === "paused" && !s.razon) return null;')) no(PV, "frenarPlan: primero la persona (si pidió borrarse, la pausa es por la cuenta); la pausa que ella pidió no la cambia un negocio que se va");
  if (!/s\.pause_reason is distinct from 'cuenta'/.test(fn(pl, "pararPlanesDe")) || !/pararPlanesDe\(f\.persona \?\? null\)/.test(pc2)) no(pl, "pedir el borrado pone en pausa por la cuenta todos sus planes, también los que ya estaban en pausa");
  const vs = fn(pl, "visitaSinMarcar"), pasos = ["pg_advisory_xact_lock(hashtext('cita:' || business_id))", "select 1 from operations where id = $1::bigint for update", "for update of s", "select 1 from payments where id = $1::bigint for update", 'if ((await cobroDeVisita(c, id))?.pid !== p.pid) return { que: "nada" };', "negocio_se_fue(v.business_id)`, [id])).rows[0]", "await visitaDelCobro(c, p.pid)", "if (!v.vence) return", 'x.que !== "duda"', ".anotarDevolucionPago(c,", "status = 'cancelled'", ".ejecutarDevolucionPago(r.dev,"].map((x) => vs.indexOf(x));
  if (pasos.some((x, i) => x < 0 || (i && x <= pasos[i - 1]))) no(pl, "visitaSinMarcar: el candado de las citas, la visita, el plan y al final el cobro (el orden de todos); releer; el plazo; y solo entonces anotar la devolución, dentro de la transacción");
  if (!/idem: llaveVisita\(x\)/.test(vs) || !/make_interval\(hours => cfg_int\('plan_sinhecha_h'\)\)/.test(vs) || !/if \(v\.empezo \|\| x\.que !== "duda" \|\| x\.vivas\.length !== 1 \|\| x\.vivas\[0\] !== id\) return equipo\(x, v\.numero\);/.test(vs) || !/next_charge_on = case when \$2::boolean then least\(s\.next_charge_on, [^']*else s\.next_charge_on end/.test(vs) || !vs.includes('[x.sub, x.ultimo]') || !/not exists \(select 1 from \$\{COBROS_DEL_PLAN\} z where \(z\.seq, z\.id\) > \(p\.seq, p\.id\)\) as ultimo/.test(dc)) no(pl, "visitaSinMarcar: la misma llave que cancelar, el plazo de Configuración, lo empezado o en disputa al equipo, y el mes devuelto no deja una visita gratis");
  // Seguridad · S-117 · El cobro del mes que se anota con el plan ya cancelado se decide al anotarlo: vuelve solo, una vez y con la llave de siempre, si no pagó ninguna visita; lo demás, al equipo.
  { const ct = fn(pl, "cobroTrasCancelar"), pp = fn(pl, "pagoDelPlan"), tc = fn(pl, "terminarCobroPlan"), mt = fn(pl, "mandarTarde"), na = fn(`${L}/cobro-fuera.ts`, "noAplica");
    if (!ct.includes("s.status = 'cancelled' and p.stripe_payment_intent = $2") || !antes(ct, "await visitaDelCobro(c, p.pid)", ".anotarDevolucionPago(c, ") || !antes(ct, 'if (x.que !== "sin_dar" || x.vivas.length) return null;', ".anotarDevolucionPago(c, ")) no(pl, "cobroTrasCancelar: solo con el plan cancelado y si ese cobro no pagó ninguna visita (ni dada ni abierta) vuelve solo; lo demás lo decide el equipo");
    if (!ct.includes("p.stripe_payment_intent = $2 and not exists (select 1 from plan_months m where m.plan_id = s.id)`")) no(pl, "cobroTrasCancelar: con registro por mes no decide nada; lo hace cierreDelMes, una sola vez");
    if (!antes(ct, "s.visit_months is not null or exists (", ".anotarDevolucionPago(c, ") || !ct.includes("v.status not in ('cancelled', 'declined', 'expired') and to_char(${DIA_PLAN(")) no(pl, "cobroTrasCancelar: con otra visita de ese mes, o en un plan de meses fijos, no vuelve solo");
    if (!ct.includes("idem: llaveVisita({ sub: x.sub, pid: x.pid }), nadieMira: true") || !ct.includes('return d.ok ? { que: "vuelve", dev: d.id } : null;')) no(pl, "cobroTrasCancelar: una sola llave para lo que vuelve de un cobro, y si no se pudo anotar lo decide el equipo");
    if (!antes(pp, "insert into payments (", "const tarde = aplicado ? null : await cobroTrasCancelar(c, a.ref, pi);") || !/return tarde;\s*\}?\s*$/.test(pp)) no(pl, "pagoDelPlan: el cobro sin aplicar se decide en la misma transacción que lo anota");
    if ((tc.match(/tarde = await pagoDelPlan\(/g) ?? []).length !== 2 || (tc.match(/await mandarTarde\(tarde, p\.num\);/g) ?? []).length !== 2 || !tc.includes("() => !!tarde)") || !/else if \(tarde\) await mandarTarde\(tarde, p\.num\);\s*else if \(!m\) await CF\.alertaSinAplicar\(a, /.test(tc)) no(pl, "terminarCobroPlan: lo que vuelve sale a la pasarela después de guardar, y lo que no se decidió alerta al equipo");
    if (!mt.includes(".ejecutarDevolucionPago(x.dev, { nadieMira: true })")) no(pl, "mandarTarde: si la pasarela dice que no, alerta al equipo (nadieMira)");
    if (!na.includes("if (r.ok && !r.ya && !decidido?.()) await alertaSinAplicar(a, detalle);")) no(`${L}/cobro-fuera.ts`, "noAplica: solo calla la alerta de un cobro que quien lo anotó ya decidió"); }
  if (!/v\.details \? 'sinMarcarFin'\) and not negocio_se_fue\(v\.business_id\)/.test(tp) || !/not \(v\.details \? 'sinMarcarFin'\)\s+and \(not \(v\.details \? 'sinMarcar'\)/.test(tp) || !/'sinMarcarFin', \$2::text\)[^`]*and negocio_se_fue\(v\.business_id\)`/.test(vs) || !antes(vs, ".anotarNuevaEnTx(c,", 'await fin("equipo")') || !/await fin\("equipo"\);\s*return \{ que: "equipo" as const/.test(vs) || !/if \(x\.equipo\) \{ await fin\("equipo"\);/.test(vs) || !/unaVez: `plan_sin_marcar:\$\{id\}:\$\{d\.desde\}`/.test(tp)) no(pl, "lo ya decidido sale del barrido, y si el negocio vuelve y se va otra vez el plazo y su aviso empiezan de nuevo");
  if ((sinComent(`${L}/citas-salidas.ts`).match(/not \(coalesce\(o\.details->>'plan', ''\) <> '' and negocio_se_fue\(o\.business_id\)\)/g) ?? []).length !== 2) no(`${L}/citas-salidas.ts`, "la visita de un plan con el negocio ido no se cierra sola como hecha: la lleva visitaSinMarcar");
  // La regla vive en SIN_OTRO_DUENO y la usan los tres que preguntan o cierran: la pregunta, el cierre sin marcar y los avisos de las 48 h.
  if ((sinComent(`${L}/citas-salidas.ts`).match(/and \$\{SIN_OTRO_DUENO\}/g) ?? []).length !== 2 || !/const CALLADA = `[^`]*and \$\{SIN_OTRO_DUENO\}/.test(sinComent(`${L}/cita-silencio.ts`))) no(`${L}/citas-salidas.ts`, "preguntar, avisar y cerrar una visita sin marcar respetan SIN_OTRO_DUENO");
}
