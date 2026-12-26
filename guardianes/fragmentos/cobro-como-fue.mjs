// 25 dic (dinero) · Guardián cobroComoFue: lo que se retiene se guarda con su guardia, lo que se dice de un cobro es lo que pasó, y con un «no» claro del banco no se entrega.
//   (1) toda retención de lib/ (pasarela.retener) deja lo retenido en la guardia (lib/guardia-retencion.ts, tomar); las que tienen su propia forma van en una lista cerrada, con su motivo;
//   (2) quien cobra al confirmar lo hace por cobrarYDecir (mira la base después de intentarlo) y deja la marca porDecir con la confirmación; lo que quedó por decir lo dice el barrido;
//   (3) antes de «listo», «va en camino», «entregado» (mercado) y «lo envié» (apartado) se pregunta por la retención; si el banco no contesta, no es un «no»;
//   (4) el vigilante no cobra, no suelta y no cambia la operación: anota, una alerta y un aviso a cada parte;
//   (5) otra tarjeta: con el candado, el monto que la persona vio, solo si la de antes ya no se deja cobrar y soltándola de verdad antes de retener.
//   (6) a quien no lleva Cobros no le llega un monto ni lo que dijo el banco: el valor trae `sin` y avisarNegocio lo pone; las plantillas del negocio no llevan montos por su cuenta.
// Al revés: pruebas/alreves/alrevesCobroComoFue.cjs. Lo que pasa de verdad: pruebas/e2e/guardar-con-retencion.cjs, cobro-dicho.cjs y no-se-entrega-sin-cobro.cjs.
const G = "cobroComoFue", L = "apps/web/lib/";
export const NOMBRE = G;
const u = (t) => t.replace(/\s+/g, " ");
const SUYAS = {
  [`${L}citas.ts`]: "la cita suelta con su llave y su candado (depositoComoFue)", [`${L}visitas.ts`]: "igual que la cita (depositoComoFue)",
  [`${L}cobros.ts`]: "la función que retiene para Comida, el mercado y la tienda: la guardia la pone quien la llama", [`${L}patrocinio.ts`]: "se busca por su intención guardada (cobro-fuera)",
  [`${L}renovar-retencion.ts`]: "cambia una retención viva por otra, con su intención guardada", [`${L}rentas.ts`]: "la intención se guarda antes de mandar", [`${L}repartidor-dinero.ts`]: "la fila del tramo se guarda antes de mandar",
};
const CONFIRMAN = ["viajes", "envios", "evento-privado", "inscripciones", "fiestas-reservas", "noche-reservas"];
export function cobroComoFue({ readFileSync, existsSync, falla, sinComent, archivos }) {
  const D = `${L}cobro-dicho.ts`, O = `${L}otra-tarjeta.ts`, M = `${L}mercado.ts`, A = `${L}apartados.ts`, B = `${L}barrido.ts`;
  for (const f of [D, O]) if (!existsSync(f)) return falla(G, f, 0, "falta la pieza que dice un cobro como fue");
  // (1)
  for (const f of archivos.filter((x) => /^apps\/web\/lib\/[^/]+\.ts$/.test(x) && !SUYAS[x] && existsSync(x))) {
    const t = u(sinComent(f)); let i = -1;
    while ((i = t.search(/pasarela\.retener(Plataforma)?\(/) < 0 ? -1 : t.indexOf("pasarela.retener", i + 1)) >= 0) if (!t.slice(i, i + 3200).includes(".tomar(")) falla(G, f, 0, "lo retenido se deja en la guardia (tomar) antes de guardar nada");
  }
  // (2)
  const d = u(sinComent(D)), o = u(sinComent(O)), m = u(sinComent(M)), a = u(sinComent(A)), b = u(sinComent(B));
  for (const n of CONFIRMAN) { const f = `${L}${n}.ts`, t = u(sinComent(f)), cy = t.split("cobrarYDecir(").length - 1, pd = t.split("await porDecir(c, ").length - 1;
    if (!cy || (t.match(/(?<!=> |cap = await )cobrarOperacion\(/g) ?? []).length || cy !== pd) falla(G, f, 0, "lo que se cobra al confirmar va por cobrarYDecir, y la confirmación deja la marca porDecir"); }
  if (!d.includes('!p ? "sin" : depositoCobrado(p) ? "cobrado" : p === "held" ? "despues" : "nunca"') || !d.includes("const d = await cobroDe(opId); await avisa(d);")) falla(G, D, 0, "lo que se dice sale de la base, después de intentar el cobro");
  if (!d.includes('if (e === "despues") return;') || !d.includes('if (e === "nunca") { if (await avisarSinRetencion(o)) await quitar(o.id); return; }') || !d.includes("unaVez = `cobro_si:${o.pid}`") || !d.includes("const unaVez = `ret_no:${o.pi ?? o.pid}:")) falla(G, D, 0, "lo que quedó por decir se dice una vez, cuando ya se sabe");
  for (const [k, f] of [["retencionesVivas", "vigilarRetenciones"], ["cobrosPorDecir", "barrerCobrosPorDecir"]]) if (!b.includes(`["${k}", async () => (await import("./cobro-dicho")).${f}()]`)) falla(G, B, 0, "el barrido vigila las retenciones y dice lo que quedó por decir");
  if (!m.includes("if (falla && !nadie) await quedaPorDecir(opId)") || !m.includes("o.status = 'confirmed' and o.details ? 'approved_at' and not (o.details ? 'settled_at') and not ${YA_NO_SE_COBRA}")) falla(G, M, 0, "el cobro del mercado que no salió se dice y se reintenta");
  // (3)
  const paso = m.indexOf('if (paso === "listo" || paso === "camino" || paso === "entregado") {'), sale = m.indexOf('if (v && mu?.muerta) { const m = NO_SALGA(v.como === "recoge" && mu.parte', paso), tx = m.indexOf("const r = await tx(async (c)", paso);
  if (paso < 0 || sale < paso || tx < sale) falla(G, M, 0, "con un «no» claro del banco el pedido no pasa a listo ni se entrega");
  const env = a.indexOf('if (a?.que === "enviado") {'), mu = a.indexOf("mu = await D.retencionMuerta(x.op); if (mu.muerta) return", env), va = a.indexOf("set stage = 'on_the_way'", env);
  if (env < 0 || mu < env || va < mu || !a.includes('if (d.e === "nunca" && (await noSalio(x.op, negocio)))')) falla(G, A, 0, "con un «no» claro del banco el apartado no se envía");
  if (!d.includes('(x && (x.estado === "canceled" || x.estado === "requires_payment_method") ? x.estado : null))(await pasarela.intento(p.pi).catch(() => null)); if (!codigo) continue;')) falla(G, D, 0, "si el banco solo no contesta, no es un «no»");
  // (4)
  const E = `${L}stripe-eventos.ts`, ev = u(sinComent(E)), k0 = ev.lastIndexOf('case "payment_intent.canceled":'), k1 = ev.indexOf("set hold_checked_at = null", k0), k2 = ev.indexOf("if (vivo.rowCount) return null;", k1), k3 = ev.indexOf("set status = 'released'", k0);
  if (k0 < 0 || k1 < k0 || k2 < k1 || k3 < k2 || !ev.slice(k1, k2).includes("o.status in ('pending', 'change_proposed', 'confirmed')")) falla(G, E, 0, "el aviso de Stripe de una retención cancelada no la da por soltada si lo que se pidió sigue en pie");
  // S-150 · Lo ya hecho y sin cobrar: se le deja a su barrido (que intenta, recibe el «no» y alerta); lo que ningún barrido cobra, primero la alerta y después se suelta; la renta, a su cierre.
  const hp = /const HECHO_POR_COBRAR_SQL = `([^`]*)`/.exec(ev)?.[1] ?? "", al0 = ev.indexOf("alertarNoSeCobra(H.op", k0);
  if (!ev.slice(k1, k2).includes("or ${HECHO_POR_COBRAR_SQL})") || !hp.startsWith("(o.status = 'done' and not ${YA_NO_SE_COBRA} and (") || !["o.kind not in ('order', 'market_order', 'hold', 'tickets')", "p.kind in ('estimate', 'extra') and o.kind = 'appointment' and p.capture_target_cents is not null", "o.kind = 'market_order' and not o.mayoreo", "o.kind = 'hold' and o.pay_mode = 'app' and o.stage = 'delivered'"].every((x) => hp.includes(x)) || hp.includes("picked_up"))
    falla(G, E, 0, "lo ya hecho y sin cobrar se le quita a su barrido: nadie sabría que ese dinero no entró");
  if (al0 < 0 || k3 < al0 || !/if \(H && !\(await db\(\)\.query\(`select 1 from money_alerts [^`]*`, \[`cobrar:\$\{H\.id\}`\]\)\)\.rowCount\) throw/.test(ev.slice(al0, k3))) falla(G, E, 0, "lo ya hecho que ningún barrido cobra se suelta sin su alerta anotada");
  const re = ev.indexOf("query(RENTA_POR_COBRAR_SQL", k2); if (re < 0 || k3 < re || !/const RENTA_POR_COBRAR_SQL = `[^`]*r\.status = 'back' and r\.settle_cents > 0/.test(ev)) falla(G, E, 0, "la renta con su cierre fijado pierde su depósito sin que el equipo reciba el caso");
  if (!/or \(z\.status = 'released' and z\.kind = 'full' and a\.subject_id like 'cobrar:%' and exists \(select 1 from operations y where y\.id = z\.operation_id and y\.kind = 'hold' and y\.status = 'done' and y\.stage = 'picked_up' and y\.pay_mode = 'app'/.test(u(sinComent(`${L}dinero-alertas.ts`)))) falla(G, `${L}dinero-alertas.ts`, 0, "la alerta de lo recogido sin cobrar se cierra sola en la vuelta siguiente");
  if (!/or \(z\.status = 'released' and z\.kind in \('full', 'deposit', 'extra'\) and z\.failure_code in \$\{CAPTURA_TERMINAL_SQL\}.{0,200}?y\.status = 'done' and y\.pay_mode = 'app'/.test(u(sinComent(`${L}dinero-alertas.ts`)))) falla(G, `${L}dinero-alertas.ts`, 0, "la alerta de lo ya hecho sin cobrar se cierra sola al soltarse la retención");
  // Quien anota el «no» del banco lo anota en ESA retención: la persona pudo poner otra tarjeta mientras tanto.
  for (const f of [D, `${L}cobros.ts`, M, `${L}layaway.ts`, `${L}estimados.ts`, A]) if (!/update payments set failure_code = \$2, updated_at = now\(\) where id = \$1(::bigint)? and status = 'held' and stripe_payment_intent = \$3`/.test(u(sinComent(f)))) falla(G, f, 0, "el «no» del banco se anota solo en su propia retención");
  if (!u(sinComent(`${L}layaway.ts`)).includes("kind = 'balance' and seq = $2 and status in ('held', 'captured')`, [x.op, s.seq])).rowCount) return no(")) falla(G, `${L}layaway.ts`, 0, "una cuota ya cobrada en la app no se cobra otra vez en la tienda");
  const v0 = d.indexOf("async function anotarMuerta("), v1 = d.indexOf("export async function avisarSinCobro("), vig = d.slice(v0, v1);
  if (v0 < 0 || v1 < v0 || /pasarela\.(cobrar|liberar|retener|devolver)\(|cobrarOperacion\(|soltar\w*\(|update operations|set status/.test(vig)) falla(G, D, 0, "el vigilante no mueve dinero ni cambia la operación");
  if (!vig.includes('alertarOReabrir("hold_stuck", `cobrar:${p.id}`') || !vig.includes("await enUnRato(x.id)")) falla(G, D, 0, "el vigilante deja una alerta por cobro y vuelve a preguntar si el banco no contesta");
  // (5)
  const can = o.indexOf("select pg_advisory_xact_lock(hashtext('otra-tarjeta:' || $1))"), vis = o.indexOf("const v = montoVisto({ total: visto }, { total }); if (!v.vale)", can), sol = o.indexOf('for (const p of Q) { if ((await vieja(p, x.o)).e !== "liberada") { await c.query("rollback"); return EN_REVISION; }', vis), ret = o.indexOf("await pasarela.retener(", sol);
  if (can < 0 || vis < can || sol < vis || ret < sol || !o.includes("const Q = muertas(x.P), M = Q.filter((p) => !p.sobra), p0 = M[0]; if (!x.o.otra || !p0)")) falla(G, O, 0, "otra tarjeta: el candado, el monto visto y la de antes suelta, en ese orden y antes de retener");
  if (!o.includes("where id = $1::bigint and status = 'held' and stripe_payment_intent = $10`") || !o.includes("status = 'held' order by payments.id for update`")) falla(G, O, 0, "otra tarjeta: el cobro es el mismo renglón y nadie más lo cambió");
  const pn = o.indexOf("const pn = await puedeCobrarNuevo({ negocio: x.o.biz }, c); if (!pn.ok)", vis); if (pn < 0 || pn > sol) falla(G, O, 0, "otra tarjeta: no se retiene para un negocio que ya no puede cobrar");
  if (!o.includes("if (!x.o.otra || !M.length || M.length !== x.P.length) return no(")) falla(G, O, 0, "cobrar en la tienda solo si ninguna retención sigue viva");
  const te = o.indexOf("export async function cobrarEnTienda("), yc = o.indexOf("and ${YA_COBRADO_SQL} limit 1`, [x.o.id])).rowCount) return no(", te), pl = o.indexOf("set pay_mode = 'local'", te);
  if (te < 0 || yc < te || pl < yc || !d.includes("payments.status in ('captured', 'partially_refunded', 'refunded')")) falla(G, O, 0, "si una parte ya se cobró en la app, no se cobra en la tienda");
  const cc = o.indexOf("and ${CON_CARGOS_SQL}`, [x.o.id])).rowCount) return no(", te), sv = o.indexOf("await vieja(p, x.o)", te);
  if (te < 0 || cc < te || sv < cc) falla(G, O, 0, "un pedido con cargos de la app no pasa a la tienda, y se dice antes de soltar la retención");
  // (7) Lo que el banco ya soltó no es dinero retenido: ni en la cuenta de la cita, ni al cerrar, ni en el tope del depósito, ni se renueva solo.
  const ES = `${L}estimados.ts`, es = sinComent(ES), MU = "lo que el banco ya soltó no cuenta como retenido, no se renueva y no se cobra al cerrar";
  for (const x of ["coalesce(capture_target_cents, 0) = 0 and not (${NO_MUERTA}) then 'released'", "status = 'held' and ${NO_MUERTA}", "const t = p.viva ? Math.min(resto, p.held) : 0", "o.status = 'confirmed' and (coalesce(p.failure_code, '') not in ${CAPTURA_TERMINAL_SQL} or exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status = 'pending' and h.sent_at is not null))"])
    if (!es.includes(x)) falla(G, ES, 0, MU);
  if (!es.includes(".avisarSinCobro(opId, { pid: p.id, pi: p.pi, monto: p.t })")) falla(G, ES, 0, "si el banco dice que no al cobrar, se les dice a los dos");
  if (!sinComent(`${L}renovar-retencion.ts`).includes('and not ($2::boolean and coalesce(failure_code, \'\') in ${CAPTURA_TERMINAL_SQL}) and status = \'held\' for update`, [x.pago, x.kind === "estimado"])')) falla(G, `${L}renovar-retencion.ts`, 0, MU);
  // Las dos lecturas de deposito-tope (la cuenta y las que se toman antes de aprobar): cada una, no basta con una.
  const RT = sinComent(`${L}deposito-tope.ts`).split("p.kind in ('estimate', 'extra') and p.status = 'held'").slice(1);
  if (RT.length < 2 || !RT.every((x) => x.startsWith(" and coalesce(p.failure_code, '') not in ${CAPTURA_TERMINAL_SQL}"))) falla(G, `${L}deposito-tope.ts`, 0, MU);
  if (!sinComent(`${L}cita-cuenta-db.ts`).includes("p.kind <> 'deposit' and p.status = 'held' and coalesce(p.failure_code, '') <> all($3::text[])")) falla(G, `${L}cita-cuenta-db.ts`, 0, MU);
  { const im = sinComent(`${L}inscripciones.ts`); if (!im.includes("mat: o.mat ? conSin(") || !im.includes('"biz_insc_cx", { dinero: conSin(')) falla(G, `${L}inscripciones.ts`, 0, "a quien no lleva Cobros no le llega el monto"); }
  // (6)
  const V = `${L}avisos.ts`, av = u(sinComent(V)), SQL = "packages/db/migrations/1378_cobro_dicho.sql", PERM = "a quien no lleva Cobros no le llega el monto ni lo que dijo el banco";
  if (!av.includes('typeof x === "object" && x.sin ? x.sin : x') || !av.includes("a.duena or exists (select 1 from equipo_hoy e where e.member_id = a.member_id and e.partes && array['all', 'pay']) as cobros") || !av.includes("await avisar(u.id, laDe(u.id, u.cobros), u.cobros ? v : sinCobros(v), {") || !av.includes("await avisar(tambien, tpl, sinCobros(v), mas)")) falla(G, V, 0, PERM);
  // Cada `sin` escrito: sin montos, sin banco y sin tarjeta.
  let sines = 0;
  for (const f of [D, O, `${L}envios.ts`, `${L}noche-reservas.ts`, `${L}pedido-sin-cobro.ts`]) for (const x of u(sinComent(f)).matchAll(/\b(?:sin:|(?:NO_ENTREGUES|SIN_CONFIRMAR|AVISA_COBROS): Bi =) \{ es: (["`])(.*?)\1, en: (["`])(.*?)\3 \}/g)) { sines++; if (/usd\(|money\(|monto|\$\{m\}|\$\d|banco|bank|tarjeta|\bcard\b/i.test(x[2] + x[4])) falla(G, f, 0, PERM); }
  if (sines < 11 || !d.includes("sin: otra ? NO_ENTREGUES : SIN_CONFIRMAR }") || d.split("num: deQue(o), dice: {").length !== 3 || !d.includes("sin: !o.reservado ? {")) falla(G, D, 0, PERM);
  if (/NO_SALGA = \([^)]*monto/.test(d)) falla(G, D, 0, PERM);
  // Y en los que avisan por su cuenta: el local de noche, la inscripción reservada y la otra tarjeta; y al navegador del panel no le viaja cuánto falta.
  const nr = u(sinComent(`${L}noche-reservas.ts`)), cd = nr.slice(nr.indexOf("async function cobroDicho("), nr.indexOf("async function cobroDicho(") + 2600);
  if ((cd.match(/local: \{/g) ?? []).length !== 4 || (cd.match(/\bsin: /g) ?? []).length !== 4) falla(G, `${L}noche-reservas.ts`, 0, PERM);
  if (!u(sinComent(`${L}inscripciones.ts`)).includes('...(r && tpl.endsWith("_din") ? { num: await solicitudDe(o.id) } : {})')) falla(G, `${L}inscripciones.ts`, 0, PERM);
  if (!/"biz_otra_tarjeta", \{ num: await (?:\(await import\("\.\/cobro-dicho"\)\)\.)?deQueEs\(o\.id\), dice:/.test(o)) falla(G, O, 0, PERM);
  if (!m.includes(".faltaTarjeta({ negocio: o.bid }, numero) > 0 : false,") || !a.includes(".faltaTarjeta({ negocio }, numero) > 0 : false }")) falla(G, M, 0, PERM);
  const q = readFileSync(SQL, "utf8").split("\n").filter((l) => /^ {2}\('(biz_|evp_biz_)/.test(l));
  if (q.length < 10 || q.some((l) => /\{(monto|dep|total|mat|resto|sigue)\}|\bbanco\b|\btarjeta\b/.test(l))) falla(G, SQL, 0, PERM);
}
