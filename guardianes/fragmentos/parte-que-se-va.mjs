// 22 dic (decisión DE, «lo vivo») · Guardián parteQueSeVa: qué pasa con lo que está en curso cuando una de las partes se va (dinero, permisos y datos: CE, nace
// con su «al revés»). Reglas:
//   - Nacer y aceptar por primera vez exige a las dos partes, en la base: el disparador, con old.confirmed_at; lo ya aceptado no pasa por ahí. Tres excepciones.
//   - Las funciones de la regla corren como su dueño, con search_path fijo y sin permiso para public. El interruptor nace apagado.
//   - Un cobro más sobre lo que ya está en curso (cuota, línea más, Pro, renovación) pregunta puedeCobrarNuevo, que solo mira si el negocio SE FUE
//     (negocio_se_fue) y la persona: una página oculta, en borrador o cerrada por un tiempo sigue cobrando. El atraso y el daño de una renta no preguntan.
//   - Lo que empieza y no nace en operations (comprar un patrocinio) pregunta puedeEmpezarNuevo (negocio_recibe). Fuera de eso, el código no usa negocio_recibe.
//   - Una devolución que sale sola no toca un cobro en disputa. Cancelar un plan de pagos de una tienda que se fue no cuesta.
//   - La purga conserva por fila lo vivo; cada tipo con su tope y uno total desde que se pide el borrado, con aviso al equipo.
//   - La puerta de una fecha con entradas dadas abre. Al negocio no se le dice que su cliente borra la cuenta; al cliente, nada de fraude ni suspensión.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesParteQueSeVa.cjs.
const G = "parteQueSeVa";
export const NOMBRE = G;

export function parteQueSeVa({ readFileSync, existsSync, falla, sinComent, ultimaFn }) {
  const L = "apps/web/lib", M = "packages/db/migrations/0555_partes_vivas.sql", M6 = "packages/db/migrations/0556_lo_vivo_con_tope.sql", PV = `${L}/partes-vivas.ts`;
  for (const f of [M, M6, PV]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la regla de lo vivo");
  const sql = (f) => readFileSync(f, "utf8").replace(/^\s*--.*$/gm, ""), m = sql(M), m6 = sql(M6), no = (f, t) => falla(G, f, 0, t);
  const fn = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`(?:async )?function ${n}\\(`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  const antes = (t, a, b) => t.includes(a) && t.includes(b) && t.indexOf(a) < t.indexOf(b);

  // (1) El disparador.
  if (!/create trigger operations_partes before insert on operations for each row execute function operations_partes\(\)/.test(m)) no(M, "toda operación que nace pasa por operations_partes");
  if (!/create trigger operations_partes_acepta before update of status, confirmed_at on operations for each row\s+when \(old\.confirmed_at is null and old\.status <> 'confirmed' and \(new\.status = 'confirmed' or new\.confirmed_at is not null\)\)/.test(m)) no(M, "aceptar por primera vez (old.confirmed_at nulo) pasa por operations_partes; lo ya aceptado, no");
  const t = ultimaFn("operations_partes");
  if (!/if not negocio_recibe\(new\.business_id\) then raise exception 'parte_fuera:negocio'/.test(t) || !/if not de_su_gente and not persona_recibe\(new\.user_id\) then raise exception 'parte_fuera:persona'/.test(t)) no(M, "operations_partes: exige al negocio y a la persona");
  if ((t.match(/return new;/g) ?? []).length !== 4) no(M, "operations_partes: el interruptor, la visita ya pagada, la reposición y el final; ninguna otra salida");
  if (!/de_su_gente boolean := new\.kind = 'shipment' or \(new\.kind = 'tickets' and det->>'comp' = 'true' and new\.total_cents = 0 and new\.pay_mode = 'none'\);/.test(t)) no(M, "operations_partes: solo el envío del negocio y su cortesía sin costo miran al negocio y no a la persona");
  if (!/tg_op = 'INSERT' and new\.total_cents = 0 then/.test(t) || !/p\.business_id = new\.business_id and p\.user_id = new\.user_id\s+and s\.charges_ok > 0 and [^\n]*< s\.next_charge_on\)/.test(t) || !/o\.business_id = new\.business_id and o\.user_id = new\.user_id\s+and o\.confirmed_at is not null\)/.test(t))
    no(M, "las excepciones se comprueban con los datos de la base: sin costo, del mismo negocio y persona, y la visita antes del próximo cobro");
  if (!/\('operaciones\.partes_vivas', false,/.test(m)) no(M, "el interruptor operaciones.partes_vivas nace apagado");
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
  if (!/set status = 'paused', paused_until = null, account_wait_at = null,[^`]*pause_reason = \$2/.test(fp) || !/s\.charges_ok > 0 and s\.next_visit_on < s\.next_charge_on/.test(fp)) no(PV, "frenarPlan: en pausa con su razón y sin fecha (nadie la despierta sola); solo se da la visita ya pagada");

  // (4) El plan de pagos de una tienda.
  const lay = `${L}/layaway.ts`;
  if (!/const cargo = p\.sigue \? Math\.round/.test(fn(lay, "planDe")) || !/select not negocio_se_fue\(o\.business_id\) from operations o [^`]* as sigue/.test(fn(lay, "planDe"))) no(lay, "si la tienda se fue, cancelar no cuesta");
  if (!/and lp\.status in \('active', 'late'\) and not negocio_se_fue\(o\.business_id\) and lpp\.seq >= 1/.test(fn(lay, "barrerPlanes")) || !/and lp\.status in \('active', 'late'\) and negocio_se_fue\(o\.business_id\)/.test(fn(lay, "barrerPlanes"))) no(lay, "si la tienda se fue, nadie se atrasa; si solo está oculta o cerrada por un tiempo, el calendario sigue");
  if (!/d\.status in \('needs_response', 'under_review', 'lost', 'accepted'\)\) as disputa/.test(fn(lay, "reembolsarPlan")) || !antes(fn(lay, "reembolsarPlan"), "if (x.disputa) continue;", "cob.devolverPago(")) no(lay, "una devolución que sale sola no toca un cobro en disputa");

  // (5) Los textos.
  const tx = sinComent(PV), bloque = (n) => { const i = tx.indexOf(`const ${n}`); return i < 0 ? "" : tx.slice(i, tx.indexOf("\n};", i)); };
  const pn = /persona: \{([^}]*)\}/.exec(bloque("PARA_NEGOCIO"))?.[1] ?? "cuenta";
  if (/borr|cuenta|elimin|delet|account/i.test(pn)) no(PV, "al negocio no se le dice que su cliente está borrando la cuenta");
  if (!bloque("PARA_CLIENTE") || /fraud|suspend|congel|frozen/i.test(bloque("PARA_CLIENTE"))) no(PV, "al cliente no se le dice por qué el negocio no recibe");
  for (const [f, n, para] of [["pedidos.ts", "cambiarPaso", "negocio"], ["mercado.ts", "pasoMercado", "negocio"], ["mercado.ts", "pedirMercado", "cliente"], ["boletos.ts", "comprar", "cliente"]]) {
    const c = fn(`${L}/${f}`, n) || sinComent(`${L}/${f}`);
    if (!c.includes(`textoParteFuera(e, "${para}")`)) no(`${L}/${f}`, `${n}: traduce la respuesta de la base para ${para}`);
  }

  // (6) La purga.
  const oc = ultimaFn("operacion_en_curso"), pu = `${L}/datos/purgar.ts`, pg = fn(pu, "purgarVencidas");
  for (const r of oc.split(/\n\s*(?=when |else )/).filter((x) => /^(when|else) /.test(x))) if (!/now\(\)|then false/.test(r)) no(M6, `operacion_en_curso: cada rama con su tope («${r.slice(0, 60)}»)`);
  if (!/operacion_en_curso\(p_op\) and not coalesce\(\(select vivo_tope_cumplido\(/.test(ultimaFn("operacion_viva"))) no(M6, "operacion_viva: con el tope total de la cuenta");
  if (!/u\.delete_at - interval '30 days' \+ make_interval\(days => cfg_int\('vivo_tope_dias'\)\) <= now\(\)/.test(ultimaFn("vivo_tope_cumplido")) || !/\('vivo_tope_dias', 30, 180, 90,/.test(m6)) no(M6, "el tope total cuenta desde que se pide el borrado y sale de Configuración");
  for (const n of ["encargo_vivo", "tramo_necesita_direccion"]) if (!/not (?:exists \(select 1 from operations o where o\.id = p_op and )?vivo_tope_cumplido\(o\.user_id\)/.test(ultimaFn(n))) no(M6, `${n}: respeta el tope total`);
  if (!/if operacion_viva\(\(to_jsonb\(old\)->>tg_argv\[0\]\)::bigint\) then return null; end if;/.test(ultimaFn("purga_espera_vivo")) || !/when \(current_setting\(''tl\.purga'', true\) = ''si''\)/.test(m6)) no(M6, "con la marca de la purga, la fila de algo vivo no cambia");
  for (const n of ["operations", "operation_lines", "operation_events", "op_private", "delivery_messages", "plan_subscriptions", "tickets"]) if (!m6.includes(`('${n}', '''`)) no(M6, `${n}: espera a que termine lo vivo`);
  if (!/p\.finished_at > now\(\) - interval '1 day'\) and cuenta_con_vivo\(u\.id\)\)/.test(pg)) no(pu, "una cuenta que solo espera lo vivo se repite una vez al día (cuenta_con_vivo)");
  if (!antes(pg, "avisarAlTope(x.id)", "purgarCuenta(x.id)") || !/unaVez: `purga_vivo_tope:\$\{cuenta\}`/.test(fn(pu, "avisarAlTope"))) no(pu, "al llegar al tope el equipo recibe un aviso, una vez por cuenta");
}
