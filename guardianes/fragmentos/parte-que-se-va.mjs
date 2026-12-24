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
  if (!/tg_op = 'INSERT' and new\.total_cents = 0 then/.test(t) || !/p\.business_id = new\.business_id and p\.user_id = new\.user_id\s+and s\.charges_ok > 0 and [^\n]*< s\.next_charge_on\)/.test(t) || !/o\.business_id = new\.business_id and o\.user_id = new\.user_id\s+and o\.confirmed_at is not null\)/.test(t))
    no(M, "las excepciones se comprueban con los datos de la base: sin costo, del mismo negocio y persona, y la visita antes del próximo cobro");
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
  if (!/set status = 'paused', paused_until = null, account_wait_at = null,[^`]*pause_reason = \$2/.test(fp) || !/s\.charges_ok > 0 and s\.next_visit_on < s\.next_charge_on/.test(fp)) no(PV, "frenarPlan: en pausa con su razón y sin fecha (nadie la despierta sola); solo se da la visita ya pagada");

  if (!fp.includes("(status = 'active' or (status = 'paused' and pause_reason is distinct from 'cuenta' and $2 = 'cuenta'))")) no(PV, "frenarPlan: una pausa por la cuenta no cambia a «negocio» (espera a «Reanudar»)");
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
  const TRADUCE = /textoParteFuera\(|sinParte\(/, NACE = /insert into (?:public\.)?"?operations\b/i, ACEPTA = /update (?:only )?(?:public\.)?operations\b[^`]*\bconfirmed_at = (?:now\(\)|coalesce\(confirmed_at|case when \$2(?:::text)? = '(?:confirmed|accepted)')/;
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
  // Una operación nace solo dentro de una función de lib/ que el guardián sabe leer: ni en una pantalla o una acción, ni suelta en una flecha donde nadie traduciría el «no».
  for (const f of archivos.filter((x) => x.startsWith("apps/web/") && /\.tsx?$/.test(x))) {
    const t0 = sinComent(f), n = (t0.match(/insert into (?:public\.)?"?operations\b/gi) ?? []).length;
    if (!f.startsWith(`${L}/`) && /update (?:only )?(?:public\.)?operations\b(?:(?!\bwhere\b)[^`])*?\b(?:confirmed_at = (?!null)|status = 'confirmed')/i.test(t0)) no(f, "una operación se acepta en lib/, donde se traduce la respuesta de la base cuando falta una de las partes (partes-vivas)");
    if (!n) continue;
    if (!f.startsWith(`${L}/`)) { no(f, "una operación nace en lib/, donde se traduce la respuesta de la base cuando falta una de las partes (partes-vivas)"); continue; }
    const en = [...t0.matchAll(/^(?:export )?async function (\w+)\([\s\S]*?\n\}/gm)].reduce((a, m0) => a + (m0[0].match(/insert into (?:public\.)?"?operations\b/gi) ?? []).length, 0);
    if (en !== n) no(f, "una operación nace fuera de una función async de su archivo: nadie traduce ahí la respuesta de la base (partes-vivas)");
  }
  // Al equipo, el motivo de verdad; a nadie más.
  if (!/await \(await import\("@\/lib\/partes-vivas"\)\)\.textoParteEquipo\(/.test(sinComent("apps/web/app/admin/acciones-colas.ts"))) no("apps/web/app/admin/acciones-colas.ts", "reponerSop: al equipo se le dice qué parte falta y por qué (textoParteEquipo)");
  for (const f of archivos.filter((x) => x.startsWith("apps/web/") && /\.tsx?$/.test(x) && x !== PV && !x.startsWith("apps/web/app/admin/"))) if (/textoParteEquipo/.test(sinComent(f))) no(f, "textoParteEquipo dice el motivo: solo en Super Admin");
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
  if (!/s\.charges_ok > 0 and s\.next_visit_on < s\.next_charge_on and negocio_se_fue\(s\.business_id\)/.test(vd) || !/const r = p \? await visitaDelCobro\(c, p\.pid\) : null;\s*return r && \(r\.que === "sin_dar" \|\| r\.que === "duda"\) \? \{[^}]*revisar: r\.que === "duda" \} : null;/.test(vd))
    no(pl, "visitaSinDar: solo con el negocio ido, y lo que diga visitaDelCobro: una visita pagada que no se dio (o en duda, que la revisa el equipo)");
  if (!/bool_or\(v\.status = 'done'\) as hecha, bool_or\(v\.status = 'confirmed' and coalesce\(v\.status_detail, ''\) <> ''\) as en_curso, bool_or\(v\.scheduled_at <= now\(\) or v\.status = 'change_proposed'\) as duda/.test(dc) || !/d\.payment_id = p\.id and d\.status in \('needs_response', 'under_review', 'lost', 'accepted'\)/.test(dc)
    || !dc.includes('r.monto <= 0 ? "devuelto" : r.hecha ? "hecha" : r.disputa ? "disputa" : r.en_curso ? "en_curso" : r.duda ? "duda" : "sin_dar"') || !/p\.amount_cents - p\.refunded_cents as monto/.test(dc) || !/and not v\.repuesta and v\.dia >= p\.desde and v\.dia < coalesce\(sig\.dia, s\.cobro/.test(dc) || !tp.includes("v.details ? 'repuestaPor' as repuesta"))
    no(pl, "visitaDelCobro: hecha (no la que ya se repuso), en curso, en disputa o devuelta no vuelve sola; la visita es la del período de ESE cobro");
  if (!antes(cx, "const sd = await visitaSinDar(c, s.id);", "update plan_subscriptions set status = 'cancelled'") || !antes(cx, ".anotarDevolucionPago(c, { paymentId: sd.pid, centavos: sd.monto,", "update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = $1") || !cx.includes("const idem = llaveVisita({ sub: s.id, pid: sd.pid });") || !tp.includes("const llaveVisita = (x: { sub: string; pid: string }) => `plan-cx-${x.sub}-${x.pid}`;") || (tp.match(/plan-cx-/g) ?? []).length !== 1 || !cx.includes("dinero = await devolverVisita("))
    no(pl, "cancelar un plan con el negocio ido: la visita pagada que no se dio se devuelve, anotada en la misma transacción y antes de tocar las citas");
  if (!antes(fn(pl, "planCliente"), "if (s.parado) {", "then 'active' else status end")) no(pl, "cambiar la tarjeta no reanuda un plan parado porque una de las partes se fue");
  if (!/s\.charges_ok = 0 or \(v\.scheduled_at at time zone ci\.timezone\)::date >= s\.next_charge_on/.test(fn(pl, "planFrenado"))) no(pl, "planFrenado: quita solo las visitas que nadie pagó");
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
  const orden = ["await M.candado?.(c, o0);", "from payments where operation_id = $1::bigint order by payments.id for update", "select 1 from operations where id = $1::bigint for update", "(negocio_se_fue(o.business_id) or not persona_recibe(o.user_id)) as ok", "if (!o) return null;", "await M.suelta?.(c, o);", "update operations set status = 'cancelled'", "cob.anotarDevolucionPago(c,", "return { o, D };", "cob.ejecutarDevolucionPago(d,", "cob.soltarRetencion(id,", "await avisarCierre(id);"].map((x) => cu.indexOf(x));
  if (orden.some((x, i) => x < 0 || (i && x <= orden[i - 1]))) no(PCI, "cerrarUna: candado del motor, cobros por id, operación, releer, soltar, cancelar y anotar la devolución en la transacción; la pasarela y el aviso, después");
  if (!/idem: llave\(p\.id\)/.test(cu) || !/const llave = \(pid: string\) => `cierre-\$\{pid\}`;/.test(pc2) || !/r\.payment_id = p\.id and r\.status = 'pending'/.test(cu) || !/d\.status in \('needs_response', 'under_review', 'lost', 'accepted'\)/.test(cu) || !/if \(!a\.ok\) throw new Error\(/.test(cu)) no(PCI, "cerrarUna: la devolución lleva la llave de su cobro, descuenta lo que ya va en camino, no toca una disputa y no se cancela si no se pudo anotar");
  if ((fn(PCI, "avisarCierre").match(/\bunaVez\b/g) ?? []).length < 3 || !/if \(!x\.ido\) await A\.avisarNegocio/.test(fn(PCI, "avisarCierre")) || !/"sal_cierre" : "cierre_cliente"/.test(fn(PCI, "avisarCierre"))) no(PCI, "avisarCierre: uno por operación y destinatario; neutro en salud; al negocio que se fue no se le escribe");
  const m71 = sql(M71), i71 = m71.indexOf("notif_templates"); if (i71 < 0) no(M71, "no se encontraron los avisos del cierre (notif_templates)");
  if (/fraude|suspend|sanci|borr[aó]|congel|fraud|sanction|delet|frozen/i.test(m71.slice(Math.max(0, i71)))) no(M71, "los avisos del cierre no dicen por qué la otra parte ya no está");
  if (!antes(fn(AN, "cambiarEstado"), "status = $2, status_reason", 'cerrarLoNoAceptado({ negocio: id })') || !/if \(r\.ok && estado !== "hidden"\)/.test(fn(AN, "cambiarEstado")) || !antes(fn(AN, "cambiarEstado"), "status = $2, status_reason", "pausaPorEstado(id)")) no(AN, "suspender (y cerrar) cancela lo que nadie aceptó y pausa los pagos, con el estado ya guardado");
  if (!antes(fn(AN, "restaurar"), "status = 'active'", "pausaPorEstado(id)")) no(AN, "restaurar pregunta si queda otra pausa antes de soltar los pagos");
  if (!/cerrarLoNoAceptado\(\{ persona: u\.id \}\)/.test(fn(`${L}/perfil.ts`, "borrarCuenta")) || !/if \(borrada\) await [^\n]*cerrarLoNoAceptado\(\{ persona: borrada \}\)/.test(sinComent(AC))) no(PCI, "pedir el borrado (la persona o el equipo) cancela lo que nadie le aceptó");
  if (!/\["partesCierre", async \(\) => \(await import\("\.\/partes-cierre"\)\)\.barrerCierres\(\)\]/.test(sinComent(`${L}/barrido.ts`)) || !/\["planesSinDar", async \(\) => \(await import\("\.\/planes"\)\)\.barrerVisitasSinDar\(\)\]/.test(sinComent(`${L}/barrido.ts`))) no(`${L}/barrido.ts`, "el barrido termina lo que quedó a medias (partesCierre, planesSinDar)");

  // (8) Los pagos al banco, por causa.
  const m70 = sql(M70), ap = ultimaFn("payout_holds_aplicar"), bp = ultimaFn("businesses_pausa_pagos") || ap;
  if (!/create unique index if not exists payout_holds_abierta_uq on payout_holds \(business_id, cause\) where released_at is null/.test(m70)) no(M70, "payout_holds: una causa abierta por negocio");
  if (!/pg_advisory_xact_lock\(hashtextextended\('pausa-pagos:' \|\| p_negocio, 0\)\)/.test(ap) || !/released_at is null/.test(ap) || !/update stripe_accounts set payouts_paused = h\.id is not null, paused_reason = left\(h\.reason, 300\), paused_at = h\.held_at, paused_by = h\.held_by,\s+payouts_sync_at = case when payouts_paused is distinct from \(h\.id is not null\) then now\(\) else payouts_sync_at end/.test(ap) || !/\(payouts_paused, paused_reason, paused_at, paused_by\) is distinct from \(h\.id is not null,/.test(ap) || !/update member_payout_accounts set payouts_paused = h\.id is not null, payouts_sync_at = now\(\)/.test(ap)) no(M70, "payout_holds_aplicar: en pausa si hay alguna causa abierta, en la cuenta del negocio y en las de sus sillas");
  if (!/create trigger businesses_pausa_pagos after update of status on businesses/.test(m70) || !/'suspension'/.test(bp)) no(M70, "suspender abre la causa «suspension» y salir de suspendido la cierra, en la base");
  if (/driver_stripe_accounts/.test(m70)) no(M70, "la cuenta del repartidor independiente no entra en la pausa de un negocio");
  if (/released_at = [^\n]*cause = 'suspension'/.test(sinComent(AD)) || !/cause = 'equipo' and released_at is null`/.test(sinComent(AD)) || archivos.some((f) => /^apps\/web\/.*\.tsx?$/.test(f) && /update (?:stripe_accounts|member_payout_accounts) set (?:(?!\bwhere\b)[^`])*payouts_paused = /.test(sinComent(f)))) no(AD, "la pausa del equipo se escribe en payout_holds (causa «equipo»); la app no toca payouts_paused");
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
  if (!/o\.ido \? "a_tiempo"/.test(sinComent(`${L}/citas-salidas.ts`)) || !/negocio_se_fue\(o\.business_id\) as ido/.test(sinComent(`${L}/citas-salidas.ts`))) no(`${L}/citas-salidas.ts`, "cancelar una cita de un negocio que se fue es siempre a tiempo");
  if (!/\(!o\.ido && aDom\(o\.det\)/.test(sinComent(`${L}/citas-salidas.ts`)) || !fn(`${L}/citas-flujo.ts`, "citaCliente").includes('que === "nollego" && !nadie && !o.ido')) no(`${L}/citas-flujo.ts`, "«No llegó» con el negocio ido no se ofrece, y si se toca sale como cancelar");
  for (const [f, n] of [["fiestas-reservas.ts", "fiestaCliente"], ["noche-reservas.ts", "nocheCliente"], ["viajes.ts", "viajeCliente"], ["inscripciones.ts", "inscCliente"], ["evento-privado.ts", "cancelarEvp"]]) if (!/await negocioSeFue\(c, o\.biz\)/.test(fn(`${L}/${f}`, n))) no(`${L}/${f}`, `${n}: con el negocio ido el depósito vuelve entero, sin importar el plazo`);

  // La hoja de cancelar lee lo mismo que quien cancela, y lo dice antes de confirmar.
  const APP = "apps/web/app/(app)";
  for (const [f, n, p] of [["fiestas-reservas.ts", "fiestaVista", "fiesta/[num]/FiestaEstado.tsx"], ["noche-reservas.ts", "nocheVista", "noche/[num]/NocheEstado.tsx"], ["viajes.ts", "viajeVista", "viaje/[num]/ViajeEstado.tsx"], ["inscripciones.ts", "vista", "insc/[num]/InscEstado.tsx"], ["evento-privado.ts", "evpVista", "privado/[num]/EstadoEvp.tsx"]]) {
    if (!/ido: await negocioSeFue\(db\(\), o\.biz\)/.test(fn(`${L}/${f}`, n))) no(`${L}/${f}`, `${n}: la pantalla sabe si el negocio se fue por negocioSeFue, lo mismo que mira quien cancela`);
    if (!/x\.ido \? nm\(alCancelarIdo\(/.test(sinComent(`${APP}/${p}`))) no(`${APP}/${p}`, "con el negocio ido, la hoja de cancelar dice que todo vuelve (alCancelarIdo), no la política normal");
  }
  if (!/ido: r\.ido, cancelar: alCancelar\(S\)/.test(fn(`${L}/citas.ts`, "citaVista")) || !antes(sinComent(`${APP}/cita/[num]/Estado.tsx`), ": c.ido ?", ": aTiempo ?")) no(`${APP}/cita/[num]/Estado.tsx`, "con el negocio ido, la cita no dice «Faltan más de X h»: dice que cancelar no cuesta");

  // (9b) La hoja dijo «no te cuesta nada» y el negocio ya volvió: no se cancela. Una sola lectura, con la fila tomada: la que se compara es la que después cobra o devuelve.
  if (!/export const VOLVIO = \{ ok: false as const, volvio: true as const,/.test(sinComent(PV))) no(PV, "VOLVIO: el «no» que enseña lo que cuesta ahora");
  for (const [f, n, lee, acc, vio] of [["fiestas-reservas.ts", "fiestaCliente", "leerFiesta(c,", "fiesta", "x.ido"], ["noche-reservas.ts", "nocheCliente", "leerNoche(c,", "noche", 'x.ido && x.k !== "lista"'], ["viajes.ts", "viajeCliente", "leerViaje(c,", "viaje", "x.ido"],
    ["inscripciones.ts", "inscCliente", "leerInsc(c,", "insc", 'x.ido && !(x.estado === "confirmed" && (x.k === "mes" || x.k === "semana"))'], ["evento-privado.ts", "cancelarEvp", "leerEvp(c,", "privado", "x.ido"], ["citas-flujo.ts", "citaCliente", "leerCita(c,", "cita", 'c.ido && c.st !== "pend"']]) {
    const b = fn(`${L}/${f}`, n), cita = acc === "cita", mira = cita ? "if (vioIdo && !o.ido) return VOLVIO;" : "if (vioIdo && !ido) return VOLVIO;";
    if (!b.includes(mira) || !antes(b, lee, mira) || !antes(b, "await tx(", mira) || !antes(b, mira, "status = 'cancelled'") || (!cita && (!antes(b, "const ido = await negocioSeFue(c, o.biz);", mira) || (b.match(/negocioSeFue\(/g) ?? []).length !== 1))) no(`${L}/${f}`, `${n}: si la hoja dijo que no cuesta y el negocio volvió, no cancela (VOLVIO), con la fila tomada y una sola lectura`);
    if (!/vioIdo === true\)/.test(sinComent(`${APP}/${acc}/[num]/acciones.ts`))) no(`${APP}/${acc}/[num]/acciones.ts`, "la acción de cancelar pasa lo que dijo la hoja (vioIdo)");
    const pa = sinComent(`${APP}/${acc}/[num]/${{ fiesta: "FiestaEstado", noche: "NocheEstado", viaje: "ViajeEstado", insc: "InscEstado", privado: "EstadoEvp", cita: "Estado" }[acc]}.tsx`);
    if (!pa.includes(acc === "privado" ? `"cancelar", undefined, ${vio})` : `que === "cancelar" && ${vio})`) || !/"volvio" in r\)/.test(pa) || !/<AvisoVolvio t=/.test(pa)) no(`${APP}/${acc}`, "la hoja manda lo que dijo (vioIdo) y, si el negocio volvió, sigue abierta con lo de ahora");
  }

  // (11) Super Admin: antes de confirmar, los números; y todas las causas de la pausa.
  const AP = "apps/web/app/admin/acciones-previo.ts", prv = existsSync(AP) ? sinComent(AP) : "";
  const pvN = fn(AP, "previoNegocio"), pvB = fn(AP, "previoBorrado"), CIU = /cardinality\(\$2::text\[\]\) = 0 or /;
  if (!/s\.puede\("neg", "retirar"\)/.test(pvN) || !CIU.test(pvN) || !antes(pvN, "\n  if (await esSuNegocio(db(), s.id, b.id)) return NO(E2);\n", "previoDeIrse(")) no(AP, "lo que va a pasar se enseña con el mismo permiso, ciudad y «nunca lo suyo» que la acción");
  if (!pvB.includes('if (!s || !s.puede("colas", "aprobar") || !colasVisibles(s).includes("cambio") ||') || !CIU.test(pvB) || !/c\.requested_by <> \$3::uuid/.test(pvB) || !antes(pvB, "\n  if (k.desconocido) return NO(E2);\n", "previoDeIrse(") || !antes(pvB, "\n  if (await esSuPersona(db(), s.id, u.uid)) return NO(E2);\n", "previoDeIrse(")
    || !antes(pvB, "\n  if (await esSuNegocio(db(), s.id, ...k.negocios, ...u.suyos)) return NO(E2);\n", "previoDeIrse(")) no(AP, "previoBorrado: la cola en su rol, su ciudad, no lo pidió, y ni su persona ni un negocio suyo, como decidirCambio");
  const pvI = fn(PCI, "previoDeIrse"), pvC = sinComent("apps/web/app/admin/Colas.tsx");
  if (!/from refunds r where r\.payment_id = p\.id and r\.status = 'pending'/.test(pvI) || !/from leg_charge_refunds r where r\.charge_id = k\.id and r\.status = 'pending'/.test(pvI) || !/d\.status in \('needs_response', 'under_review', 'lost', 'accepted'\)\) as disputa/.test(pvI) || !/where cae and not disputa and not tramo/.test(pvI)) no(PCI, "previoDeIrse: lo que vuelve descuenta la devolución en camino y no cuenta lo que está en disputa");
  if (!/join delivery_legs l on l\.operation_id = c\.id join leg_charges k on k\.leg_id = l\.id/.test(pvI)) no(PCI, "previoDeIrse: el dinero del Mandao y de los envíos (leg_charges) también cuenta");
  if (!/q\.kind = 'renta' and q\.ref_id = r\.id::text and q\.status = 'pending'/.test(pvI)) no(PCI, "previoDeIrse: la renta con un cobro en camino no se cancela (rentas › noRecogida)");
  if (!pvC.includes("const falta = (!!c.previo && !previo?.ok && !(c.sinPrevio && previo?.fallo)) ||") || !antes(pvC, "const n = await revisar(); if (n) { setPrevio(n); setOtro(true); return; }", "await c.hacer(") || !/if \(!c\.previo \|\| !previo\?\.ok\) return null; const r = await calcular\(\); return r\.ok && JSON\.stringify\(r\.items\) === JSON\.stringify\(previo\.items\) \? null : r;/.test(pvC)) no("apps/web/app/admin/Colas.tsx", "no se confirma sin los números, y al confirmar se vuelven a calcular; solo si el cálculo falla, y solo donde se dice (sinPrevio)");
  if (archivos.some((f) => /^apps\/web\/app\/admin\/.*\.tsx$/.test(f) && [...sinComent(f).matchAll(/sinPrevio: true/g)].length > (f.endsWith("/N360.tsx") ? 1 : 0)) || !/previoNegocio\(n\.id, "suspended"\), sinPrevio: true,/.test(sinComent("apps/web/app/admin/N360.tsx"))) no("apps/web/app/admin/N360.tsx", "confirmar sin los números, solo al suspender");
  if (!/\$\{SIN_ACEPTAR\}/.test(fn(PCI, "previoDeIrse")) || !/\[suyos, persona, KINDS\]/.test(fn(PCI, "previoDeIrse"))) no(PCI, "previoDeIrse cuenta con las mismas reglas que cierran (SIN_ACEPTAR, CIERRE)");
  if (!/previo: \(\) => previoNegocio\(n\.id, "suspended"\)/.test(sinComent("apps/web/app/admin/N360.tsx")) || !/previo: \(\) => previoBorrado\(k\.id\)/.test(sinComent("apps/web/app/admin/Colas.tsx"))) no("apps/web/app/admin/N360.tsx", "suspender y aplicar un borrado enseñan antes lo que va a pasar");
  if (!/pausasDe\(negocio\)/.test(sinComent(`${L}/admin-dinero.ts`)) || !/d\.pausas\.map\(/.test(sinComent("apps/web/app/admin/N360Dinero.tsx"))) no("apps/web/app/admin/N360Dinero.tsx", "el 360 enseña todas las causas de la pausa (pausasDe)");

  // (10) Los planes de quien pide borrarse, y la visita pagada que nadie marcó.
  if (!antes(fp, "puedeCobrarNuevo({ persona: s.uid, negocio: null }, c)", "puedeCobrarNuevo({ negocio: s.biz, persona: s.uid }, c)") || !fp.includes('if (mia.ok && s.st === "paused" && !s.razon) return null;')) no(PV, "frenarPlan: primero la persona (si pidió borrarse, la pausa es por la cuenta); la pausa que ella pidió no la cambia un negocio que se va");
  if (!/s\.pause_reason is distinct from 'cuenta'/.test(fn(pl, "pararPlanesDe")) || !/pararPlanesDe\(f\.persona \?\? null\)/.test(pc2)) no(pl, "pedir el borrado pone en pausa por la cuenta todos sus planes, también los que ya estaban en pausa");
  const vs = fn(pl, "visitaSinMarcar"), pasos = ["pg_advisory_xact_lock(hashtext('cita:' || business_id))", "select 1 from operations where id = $1::bigint for update", "for update of s", "select 1 from payments where id = $1::bigint for update", 'if ((await cobroDeVisita(c, id))?.pid !== p.pid) return { que: "nada" };', "negocio_se_fue(v.business_id)`, [id])).rows[0]", "await visitaDelCobro(c, p.pid)", "if (!v.vence) return", 'x.que !== "duda"', ".anotarDevolucionPago(c,", "status = 'cancelled'", ".ejecutarDevolucionPago(r.dev,"].map((x) => vs.indexOf(x));
  if (pasos.some((x, i) => x < 0 || (i && x <= pasos[i - 1]))) no(pl, "visitaSinMarcar: el candado de las citas, la visita, el plan y al final el cobro (el orden de todos); releer; el plazo; y solo entonces anotar la devolución, dentro de la transacción");
  if (!/idem: llaveVisita\(x\)/.test(vs) || !/make_interval\(hours => cfg_int\('plan_sinhecha_h'\)\)/.test(vs) || !/if \(v\.empezo \|\| x\.que !== "duda" \|\| x\.vivas\.length !== 1 \|\| x\.vivas\[0\] !== id\) return equipo\(x, v\.numero\);/.test(vs) || !/next_charge_on = case when \$2::boolean then least\(s\.next_charge_on, [^']*else s\.next_charge_on end/.test(vs) || !vs.includes('[x.sub, x.ultimo]') || !/not exists \(select 1 from \$\{COBROS_DEL_PLAN\} z where \(z\.seq, z\.id\) > \(p\.seq, p\.id\)\) as ultimo/.test(dc)) no(pl, "visitaSinMarcar: la misma llave que cancelar, el plazo de Configuración, lo empezado o en disputa al equipo, y el mes devuelto no deja una visita gratis");
  if (!/v\.details \? 'sinMarcarFin'\) and not negocio_se_fue\(v\.business_id\)/.test(tp) || !/not \(v\.details \? 'sinMarcarFin'\)\s+and \(not \(v\.details \? 'sinMarcar'\)/.test(tp) || !/'sinMarcarFin', \$2::text\)[^`]*and negocio_se_fue\(v\.business_id\)`/.test(vs) || !antes(vs, ".anotarNuevaEnTx(c,", 'await fin("equipo")') || !/unaVez: `plan_sin_marcar:\$\{id\}:\$\{d\.desde\}`/.test(tp)) no(pl, "lo ya decidido sale del barrido, y si el negocio vuelve y se va otra vez el plazo y su aviso empiezan de nuevo");
  if ((sinComent(`${L}/citas-salidas.ts`).match(/not \(coalesce\(o\.details->>'plan', ''\) <> '' and negocio_se_fue\(o\.business_id\)\)/g) ?? []).length !== 2) no(`${L}/citas-salidas.ts`, "la visita de un plan con el negocio ido no se cierra sola como hecha: la lleva visitaSinMarcar");
}
