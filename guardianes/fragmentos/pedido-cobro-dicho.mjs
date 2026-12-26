// 25 dic (dinero) · Guardián pedidoCobroDicho (dinero: CE, nace con su «al revés»). Lo que se dice de un pedido con tarjeta sale de lo que pasó con el cobro. Afirma:
//   (1) la retención de un pedido se suelta con su llave: antes de dejar el candado si no se guardó, y preguntando a la base cómo acabó cuando ya se pidió guardar.
//   (2) el recibo sale solo con el cobro hecho, y cuando se cobra después sale entonces.
//   (3) lo que ya no se deja cobrar se les dice a los dos, una vez, y el barrido repasa lo que no quedó.
//   (4) la pantalla del cliente, la del panel y la del repartidor no dicen «retenido» ni «pagado» de lo que no se cobró.
//   (5) con un «no» claro del banco un pedido no sale: el restaurante, el repartidor y DoorDash preguntan antes, y el cliente puede pagarlo con otra tarjeta, que se cobra al momento.
// Al revés: pruebas/alreves/alrevesPedidoCobroDicho.cjs. De punta a punta: pruebas/e2e/pedido-cobro-dicho.cjs.
export const NOMBRE = "pedidoCobroDicho";
export function pedidoCobroDicho({ existsSync, falla, sinComent }) {
  const G = NOMBRE, L = "apps/web/lib/", P = L + "pedir.ts", CO = L + "cobros.ts", R = L + "correo/recibos.ts", S = L + "pedido-sin-cobro.ts", B = L + "barrido.ts", GU = L + "guardia-retencion.ts", IT = L + "pagos/intento-tarjeta.ts", SE = L + "stripe-eventos.ts", RE = L + "repartidor.ts",
    PC = "apps/web/app/(app)/pedido/[num]/Pedido.tsx", PP = "apps/web/app/panel/Pedidos.tsx", RP = "apps/web/app/repartidor/Repartidor.tsx";
  for (const f of [P, CO, R, S, B, GU, IT, SE, RE, PC, PP, RP]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo que dice si un pedido se cobró");
  const t = (f) => sinComent(f).replace(/\s+/g, " "), si = (f, m, ...xs) => { const s = t(f); if (xs.some((x) => !s.includes(x))) falla(G, f, 0, m); };
  // (1)
  { const d = t(L + "deposito-comun.ts"), set = /CAPTURA_TERMINAL = new Set\(\[([^\]]*)\]\)/.exec(d)?.[1], sql = /CAPTURA_TERMINAL_SQL = `\(([^)]*)\)`/.exec(d)?.[1];
    if (!set || !sql || set.replace(/"/g, "'") !== sql) falla(G, L + "deposito-comun.ts", 0, "los códigos de «ya no se deja cobrar» son los mismos en el código y en la consulta"); }
  si(CO, "retenerPedido devuelve la llave con la que retuvo", "return { ...r, comision: fee, servicio, llave: base };");
  const p = t(P), a = p.indexOf("dinero = guardia(c);"), ret = p.indexOf("ret = await retenerPedido({"), sp = p.indexOf("await dinero.tomar(retenido);"), ins = p.indexOf("insert into operations (", ret), man = p.indexOf("await dinero.guardar();", ins), f0 = p.indexOf("await dinero.fallo();", man);
  if (a < 0 || ret < a || sp < ret || ins < sp || man < ins || f0 < man || p.slice(ret, f0).includes('query("commit")')) falla(G, P, 0, "un pedido con dinero retenido se guarda por la guardia: tomar tras retener, guardar en vez del commit y fallo en el catch");
  si(P, "la petición que no se guarda suelta la retención antes de dejar el candado", "if (!g.ok) { await dinero.deshacer(); return g; }");
  si(GU, "lo que no se pidió guardar se suelta con el candado puesto, antes de deshacer", 'query("rollback to savepoint guardia_retencion")');
  si(GU, "antes del commit se anota qué transacción es", "pg_current_xact_id()", 'pedido = true; await c.query("commit");');
  si(GU, "si se perdió la respuesta del commit, se suelta solo cuando la base dice que no quedó; si no se sabe, queda la alerta", 'if (fin === "no") return suelta(mias);', "await noSeSabe(");
  si(GU, "antes de guardar se toma el candado de la retención y se mira que nadie la esté soltando", "[candadoRetencion(r.pi)]); if ((await c.query(`select 1 from payment_actions where pi = $1::text and status = 'soltada'`, [r.pi])).rowCount) throw");
  si(CO, "con la llave gastada se mira otra vez si el otro envío la guardó", 'if (!x.pago && (await seGuardoMientras(pi))) return "guardada"; return "suelta";', "[candadoRetencion(pi)]);");
  si(IT, "lo retenido sin compra también se averigua, salvo lo que ya respalda una", "i.status = 'retenido' and i.sent_at > now() - interval '2 days'", "not exists (select 1 from payments p where p.stripe_payment_intent = i.payment_intent)", "not exists (select 1 from sponsorship_payments s where s.pi = i.payment_intent)");
  si(IT, "lo que el banco no contestó y nadie volvió a tocar se averigua en el barrido, y un toque a la vez espera", "update card_attempts set status = 'revisar'", "and status in ('enviado', 'sin_respuesta', 'retenido', 'accion')`, [f.id])).rowCount) return espera;");
  si(B, "el barrido averigua los intentos sin respuesta y cierra las alertas de lo que ya se guardó", '["tarjetasSinRespuesta",', '["sueltasGuardadas",');
  // (2)
  si(R, "el recibo de un pedido sale solo si se cobró", "if (!p0 || (p0.pago && !depositoCobrado(p0.pago.estado))) return;");
  si(CO, "un pedido que se cobra después manda su recibo entonces", 'if (tocada) await (await import("./correo/recibos")).reciboPedido(opId)');
  si(SE, "el recibo sale también cuando el cobro lo anota el aviso de la pasarela", 'if (op) await (await import("@/lib/correo/recibos")).reciboPedido(op);');
  // (3)
  si(CO, "lo que ya no se deja cobrar se le dice a quien pidió y al negocio", 'if (CAPTURA_TERMINAL.has(codigo)) await (await import("./pedido-sin-cobro")).decirSinCobro(opId);');
  si(S, "solo se dice que no se cobró cuando la base dice que ya no se puede", 'if (!o || pagoDicho(o.st, o.pago, o.codigo) !== "failed") return true;');
  si(SE, "la retención de un pedido aceptado que canceló la pasarela también se dice", 'if (op) await (await import("@/lib/pedido-sin-cobro")).decirSinCobro(op);');
  // Con el pedido en pie, el aviso de la pasarela no lo da por soltado: lo mira el vigilante (cobro-dicho.ts), que anota el código y DESPUÉS lo dice.
  si(SE, "la de un pedido en pie que canceló la pasarela sigue anotada y la mira el vigilante", "set hold_checked_at = null, updated_at = now() from operations o", "if (vivo.rowCount) return null;");
  si(L + "cobro-dicho.ts", "el vigilante anota el código y después dice el pedido por su camino, no dos veces", "if (!o.cita && !o.comida && !(await avisarSinRetencion(", 'else if (sigue && o?.comida) await (await import("./pedido-sin-cobro")).decirSinCobro(opId);');
  si(S, "a quien no lleva Cobros no le llega el monto ni lo que dijo el banco", 'sin: o.st === "confirmed" && !o.camino ? NO_ENTREGUES : SIN_CONFIRMAR } }');
  si(S, "cada aviso de «no se cobró» va una sola vez", "unaVez: `ord_sin_cobro:${opId}:${o.pi}`", "unaVez: `biz_ord_sin_cobro:${opId}:${o.pi}`");
  const s = t(S), f1 = s.indexOf("if (cliente === false || !negocio) return false;"), an = s.indexOf("insert into notif_once (key) values ($1)");
  if (f1 < 0 || an < f1) falla(G, S, 0, "se da por dicho solo cuando les quedó a los dos");
  si(B, "el barrido repasa los avisos de «no se cobró» que no quedaron", '["pedidosSinCobro", async () => (await import("./pedido-sin-cobro")).barrerSinCobro()],');
  // (5) Con un «no» claro del banco no sale por ninguna de las tres puertas, y se pregunta ANTES de mover nada.
  for (const [f, m, llama, antes] of [[L + "pedidos.ts", "el restaurante", 'if (paso === "entregado" || paso === "encamino") { const m = await (await import("./pedido-sin-cobro")).noSaleSinCobro({ negocio, numero }); if (m) return { ok: false, msg: m }; }', "return txAuditada(alGuardar, async (c) => { const o = (await c.query<{ id: string; status: string; stage: string | null; vivo: boolean;"],
    [RE, "el repartidor", 'if (paso === "recogi") { const m = await (await import("./pedido-sin-cobro")).noSaleSinCobro({ repartidor: userId, numero }); if (m) return { ok: false, msg: m }; }', "update operations set stage = 'on_the_way'"],
    [L + "drive-despacho.ts", "DoorDash", 'noSaleSinCobro({ op: opId }); if (sinCobro) return falla("sin_cobro", false, sinCobro);', "insert into drive_deliveries (operation_id, status, dispatch_reason, created_by)"]]) {
    const s = t(f), i = s.indexOf(llama), j = s.indexOf(antes); if (i < 0 || j < i) falla(G, f, 0, `con un «no» claro del banco un pedido no sale: ${m} pregunta antes`); }
  si(S, "un pedido no sale si el banco dijo que no, y lo que ya va en camino se termina", "coalesce(o.stage, '') <> 'on_the_way'", "if (!o || !(o.suelto || (await retencionMuerta(o.id)).muerta)) return null;");
  si(S, "el mercado que se llevan un repartidor o DoorDash tampoco sale si el banco dijo que no", "kind = 'market_order' and status = 'confirmed' and pay_mode = 'app' and coalesce(stage, '') <> 'on_the_way'", "const o = merc ? { id, suelto: false } :");
  si(L + "otra-tarjeta.ts", "la otra tarjeta de un pedido aceptado se cobra al momento", 'if (o.kind === "order") { const r = await (await import("./cobros")).cobrarOperacion(o.id)');
  // (6) Pasado el plazo decide el negocio: lo mira el servidor con los candados puestos, se suelta la retención antes de mandar a pagar en persona y cancelar por eso no cuenta en su tasa.
  { const o = t(L + "otra-tarjeta.ts"), k = o.indexOf("export async function cobrarEnPersona"), z = o.slice(k), p1 = z.indexOf("pg_advisory_xact_lock(hashtext('otra-tarjeta:' || $1))"), p2 = z.indexOf("if (!(await decideElNegocio(c, x.o.id))) return no("), p3 = z.indexOf('if (v.cobrado) return no('), p4 = z.indexOf("if (!v.vale) return no("), p5 = z.indexOf('if ((await vieja(p, x.o)).e !== "liberada") return no('), p6 = z.indexOf("update operations set pay_mode"), p7 = z.indexOf("await audita(c);");
    if (k < 0 || p1 < 0 || p2 < p1 || p3 < p2 || p4 < p3 || p5 < p4 || p6 < p5 || p7 < p6) falla(G, L + "otra-tarjeta.ts", 0, "cobrar en persona: la misma cerradura que la otra tarjeta, el plazo, nada cobrado ya, la retención suelta y después el cambio, con su auditoría"); }
  si(L + "pedido-cancelar.ts", "cancelar porque la tarjeta no se dejó cobrar se comprueba con los candados puestos", 'if (q.k === "negocio" && mo.m === SIN_PAGO && !(await (await import("./pedido-sin-cobro")).decideElNegocio(c as PoolClient, o.id))) return {');
  si("apps/web/app/panel/acciones-pedidos.ts", "cobrar en persona pide el permiso de Cobros", 'if (a.kind !== "owner" && !a.partes.includes("all") && !a.partes.includes("pay")) return no("Cobrar en persona');
  // (7) En persona no se cobran los cargos de la app, y nadie que cobra en efectivo o enseña el pedido lee el total sin esa cuenta. Lo congelado al pedir no se escribe (cargoServicioDelServidor).
  si(L + "reparto-comun.ts", "en persona el pedido va sin los cargos de la app", "`(case when ${a}.kind = 'order' and ${a}.pay_mode in ('local', 'entrega') then 0 else ${a}.service_fee_cents + ${a}.small_order_fee_cents end)`", "`(${a}.total_cents - ${a}.service_fee_cents - ${a}.small_order_fee_cents + ${cargosAppSql(a)})`");
  si(L + "otra-tarjeta.ts", "lo que se manda a cobrar en persona va sin los cargos de la app", "as vale, o.total_cents - o.service_fee_cents - o.small_order_fee_cents as total,");
  for (const [f, m, ...xs] of [[RE, "el repartidor", '${totalPagaSql("o")} as total_cents,', 'o.pay_mode as pay, ${totalPagaSql("o")} as total,'], [L + "repartidor-ofertas.ts", "la oferta al repartidor", '${totalPagaSql("o")} as total, o.tip_cents as tip, o.pay_mode as pay'], [L + "repartidor-pase.ts", "el pase a otro repartidor", "case when o.pay_mode = 'entrega' then ${totalPagaSql(\"o\")} end as efectivo"], [L + "pedidos.ts", "el panel", '${totalPagaSql("o")} as total_cents,'], [P, "la pantalla del cliente", '${totalPagaSql("o")} as total_cents,'],
    [L + "mi-cuenta.ts", "«Mis pedidos»", 'else o.total_cents end - ${cargosQuitadosSql("o")} as total,'], [L + "soporte.ts", "la Ayuda del cliente", 'else o.total_cents end) - ${cargosQuitadosSql("o")} as total,'], [L + "compa/contexto-vecino.ts", "El Compa", 'else o.total_cents end end) - ${cargosQuitadosSql("o")} as total,'], [L + "cuenta-suspendida.ts", "la cuenta suspendida", 'coalesce(${totalPagaSql("o")}, 0) as total_cents, r.*'],
    [L + "soporte-equipo.ts", "Soporte (el equipo)", 'else o.total_cents end) - ${cargosQuitadosSql("o")} as optot,'], [L + "admin-buscar.ts", "el buscador del equipo", 'as total, ${cargosQuitadosSql("o")} as quitados,', 'total: x.total == null ? null : x.total - x.quitados'], [L + "admin-colas.ts", "la cola de Ayuda del equipo", 'as total, ${cargosQuitadosSql("o")} as quitados,', 'h.total = h.total - h.quitados;'], [L + "admin-negocio-oper.ts", "las operaciones de un negocio, en el Super Admin", 'else o.total_cents end), 0) - ${cargosQuitadosSql("o")} end as total,'],
    [L + "entrega-tarde.ts", "la alerta de lo que no se ha entregado", 'coalesce(${totalPagaSql("o")}, 0) as total, ${SALIO_SQL}', 'coalesce(${totalPagaSql("o")}, 0) as total, extract(epoch'], [L + "sin-recoger.ts", "la alerta de lo que nadie recoge", 'coalesce(${totalPagaSql("o")}, 0) as total,'], [L + "datos/exportar.ts", "el archivo de clientes del negocio", 'else o.total_cents end - ${cargosQuitadosSql("o")} end) filter']])
    si(f, `${m} lee lo que se paga, no el total con cargos que ya no van`, ...xs);
  // (8) Lo que halló la revisión del 25 dic.
  si(CO, "el «no» de una tarjeta que ya se cambió no se anota ni se dice", "if (!anotado.rowCount) return { ok: false, codigo: \"cambio\" };");
  { const s = t(L + "drive-despacho.ts"), i = s.indexOf('const no = await (await import("./pedido-sin-cobro")).noSaleSinCobro({ op: opId }); if (no) return falla("sin_cobro", false, no);');
    if (i < 0 || i > s.indexOf("const P = await pedidoDe(db(), entrega);") || !s.includes("await cotizarYAceptar(x.id, x.op, true)")) falla(G, L + "drive-despacho.ts", 0, "el rescate de DoorDash pregunta por el cobro antes de cotizar"); }
  si(L + "pedido-tarde-comun.ts", "el que cierra el reloj con la tarjeta sin cobrar dice eso, no que el negocio no lo sacó", "tp.kind = 'full' and tp.status in ('held', 'released') and tp.failure_code in ${CAPTURA_TERMINAL_SQL}) then 'sin_pago' when o.stage");
  si(L + "otra-tarjeta.ts", "con el banco callado, la otra tarjeta no se da por cobrada", 'const espera = o.kind === "order" && !cobrado;', "el banco todavía no confirma el cobro");
  si(L + "renovar-retencion.ts", "la renovación que salió con la vieja ya muerta se pregunta, no se manda otra vez", 'if (f.enviada && f.muerta) return (await resolverRenovacion(f.id, { origen: "barrido" }, x)).quedo;');
  si(L + "renovar-retencion.ts", "la renovación que sobró y no se llegó a soltar la suelta el barrido", "n += await soltarSobrantes(); return n + (await reintentarViejas());", "h.status = 'dropped' and h.stripe_pi is not null and not exists (select 1 from notif_once n where n.key = 'renov_suelta:' || h.id::text)");
  // (9) Un encargo sin aceptar con la tarjeta muerta se cancela al aceptarlo: a nadie se le promete arreglar el pago después.
  si(L + "cobro-dicho.ts", "el encargo que ya no se puede cobrar se dice como es", "enc = antes && o.encargo;", 'enc ? "cobro_no" : antes ? "cobro_solto"', ": enc ? { es: `Si lo aceptas".replace("`", '"'));
  // (9) Quien no lleva Cobros: lo del cobro no sale del servidor y la pantalla no lo nombra. Y el aviso de pagar en persona dice lo que falló, no lo que se va a pagar.
  { const PD = L + "pedidos.ts", PG = "apps/web/app/panel/[id]/[[...r]]/page.tsx";
    si(PD, "lo del cobro no sale del servidor para quien no lleva Cobros", 'pago: x.pago && { ...x.pago, id: "", monto: 0, devuelto: 0, comision: 0, banco: 0, disputa: false, marca: null, ultimos4: null, estado: porConfirmar(x) ? x.pago.estado : "nodicho" }', "sinCobro: x.sinCobro && { ...x.sinCobro, enPersona: 0 }", "tl: x.tl.filter((e) => !e.cobro)", 'cierreTarde: x.cierreTarde && { ...x.cierreTarde, dinero: { es: "", en: "" } }', 'cxNeg: x.cxNeg && { m: x.cxNeg.m, t: x.cxNeg.t, dinero: "" }, noEntrega: null', "!T[e.kind] && COBRO_EN_HISTORIAL(e.kind, e.note) ? { cobro: true as const } : {}");
    si(PG, "el panel recorta lo del cobro según el permiso", '!puedeParte(acc.partes, "pay") ? sinLoDeCobros(x) : x');
    si("apps/web/app/panel/acciones-pedidos.ts", "aceptar o rechazar no le cuenta a quien no lleva Cobros qué pasó con la tarjeta", 'conCobros || r.cobro === "efectivo" ? r.cobro : "nodicho"', "if (r.soltada && !conCobros) return { ok: true };");
    si(PP, "sin Cobros, un pedido cancelado no dice qué pasó con el dinero, ni que no se devolvió nada", "if (!x.cxNeg.dinero) { out.push(");
    si(PP, "sin Cobros, el panel no dice el monto ni que la tarjeta falló", 'v: x.pago && !tieneCobros(c) ? `${E2("En la app", "In the app")}', 't: !tieneCobros(c) ? E2("El pago todavía no está confirmado.', 't: !tieneCobros(c) ? (plazo');
    si(L + "otra-tarjeta.ts", "el aviso de pagar en persona dice lo que falló", "falto: p.monto", "monto: usd(r.falto), sigue:"); }
  // (4)
  si(P, "la pantalla del pedido dice el cobro por pagoDicho", "estado: pagoDicho(o.status, pg.st, pg.fallo)!");
  si(CO, "el panel dice el cobro por pagoDicho", "estado: pagoDicho(st, v.estado, codigo)!");
  si(PC, "aceptado y sin cobrar es «cobro pendiente», no «se cobra al aceptar»", 'g?.estado === "held" && ["confirmed", "done"].includes(p.status) ? E2(`COBRO PENDIENTE');
  si(PC, "el cliente ve que no se le cobró", "failed: E2(`NO SE PUDO COBRAR");
  si(PP, "el panel avisa del cobro pendiente y del que ya no se puede, en todo pedido", 'if (enPie && x.pago?.estado === "held") out.push(', 'if (enPie && x.pago?.estado === "failed") out.push(');
  si(RE, "el repartidor sabe si la tarjeta todavía no se cobró", 'sinCobrar: x.pay_mode === "app" && !x.mercado && ["held", "released"].includes(x.pay_status ?? "")');
  if ((t(RP).match(/: x\.sinCobrar \? E2\(/g) ?? []).length !== 2 || (t(RP).match(/x\.pagado \? E2\(/g) ?? []).length !== 2) falla(G, RP, 0, "el repartidor no dice «pagado» de lo que no se cobró");
}
