// 22 dic (Productos P-3; plan docs/diseno/plan/productos-p3.md) · Guardián mayoreoPrecioDeLaBase: el pedido al por mayor (dinero, permisos y datos: CE, nace con su «al revés»). Reglas:
//   - Precio, escalón, oferta, impuesto, mínimo, cargos y comisión salen de la base; lo que vio la persona (cada precio y el total) solo se compara, ANTES de retener.
//   - El escalón y las existencias suman todas las líneas del producto; el tope de la tarjeta se mide sobre lo que se retiene.
//   - Candados: el cobro antes que la operación. Lo que falta después de aceptar vuelve una vez (llave por línea), en la misma transacción.
//   - La comisión la dice un solo sitio (mayoreo_comision_bp en la base): «mayor» solo con el mayorista confirmado por el equipo; si no, la de Mercados. La confirmación es solo
//     de inserción, con quién y por qué, nunca en el negocio propio, y deja de valer si el negocio deja de ser mayorista.
//   - Con menos cajas hace falta el «sí» del cliente, con el total que vio; la base no deja subir cantidad ni total. Las cajas que no hay no vuelven al inventario.
//   - Nunca con repartidor, oferta ni DoorDash; nunca alcohol ni tabaco; una caja no se vende como artículo suelto. Lo dice la base.
//   - Los datos del comprador: esa persona y ese mayorista; el equipo no. Lo que se paga en el local no sale como cobrado.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesMayoreo.cjs. De punta a punta: pruebas/e2e/prd3-mayoreo.cjs.
const G = "mayoreoPrecioDeLaBase";
export const NOMBRE = G;
export function mayoreoPrecioDeLaBase({ readFileSync, existsSync, falla, sinComent, ultimaFn }) {
  const L = "apps/web/lib/", M = L + "mayoreo.ts", K = L + "mayoreo-comun.ts", E = L + "encargos.ts", CI = L + "encargos-ciclo.ts", R = L + "reparto-comun.ts", ME = L + "mercado.ts", CO = L + "cobros.ts", AP = "apps/web/app/panel/acciones-mayoreo.ts", PL = "apps/web/app/admin/acciones-planes.ts", MA = L + "mayoristas-admin.ts", S = "packages/db/migrations/0557_mayoreo.sql", PG = "apps/web/app/panel/[id]/[[...r]]/page.tsx", MD = "packages/db/mapa-de-datos.json";
  for (const f of [M, K, E, CI, R, ME, CO, AP, PL, MA, S, MD]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del mayoreo");
  const m = sinComent(M), k = sinComent(K), s = readFileSync(S, "utf8").replace(/^\s*--.*$/gm, ""), no = (f, t) => falla(G, f, 0, t);
  const fn = (t, n) => { const i = t.search(new RegExp(`(?:async )?function ${n}\\(`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  const pide = (f, t, x, msg) => { if (!(typeof x === "string" ? t.includes(x) : x.test(t))) no(f, msg); };
  const antes = (t, a, b) => { const i = t.indexOf(a), j = t.indexOf(b); return i >= 0 && j >= 0 && i < j; };
  // El precio.
  const cr = fn(m, "crearPedidoMayoreo"), pc = fn(k, "precioCaja");
  pide(M, m, "i.price_cents as lista, oferta_precio(i.id, $3::uuid) as oferta, tasa_articulo_o_nula(i.id,", "la caja, la oferta y el impuesto se leen de la base");
  pide(M, cr, "const pr = precioCaja(it.lista, it.escalones, son, it.oferta), unit = pr.cents + E.extra;", "el precio de la línea sale de la base, con todas las cajas del producto");
  pide(M, cr, "cajas.set(it.id, (cajas.get(it.id) ?? 0) + q);", "el escalón y las existencias suman todas las líneas del producto");
  pide(M, cr, "if (it.stk !== \"none\" && it.left < son) alto(", "no se vende más de lo que queda");
  pide(M, cr, "!Number.isInteger(q) || q < 1 || q > CAJAS_MAX", "cajas enteras de 1 a 99");
  pide(M, cr, "if (son < it.min)", "el mínimo de cajas del producto");
  pide(K, pc, "if (cajas >= e.n && e.c < cents)", "más cajas nunca suben el precio");
  pide(K, pc, "oferta != null && oferta < cents", "con oferta rige el menor; no se suman");
  if (/\bvisto\b/.test(cr.replace("if (l.visto !== unit) cambio.push({ item: it.id, cents: unit });", "")) || /p\.total(?! !== est)/.test(cr)) no(M, "el precio y el total que manda la pantalla solo se comparan");
  for (const [a, t] of [["if (l.visto !== unit) cambio.push(", "el precio que vio en cada línea"], ["if (cambio.length) alto(", "el precio que cambió"], ["if (p.total !== est) alto(", "el total que vio"], ["if (falta) alto(", "el mínimo del pedido"], ["if (conTarjeta && est > r.tope) alto(", "el tope con tarjeta"],
    ["if (r.soloNegocios && !comp?.giro) alto(", "«Solo negocios»"], ["!reglaVistaVale(p.regla, RC.regla)", "la regla de cargos"]]) if (!antes(cr, a, "ret = await retenerPedido(")) no(M, `${t} se mira antes de retener`);
  pide(M, cr, "total: est, subtotal: sub,", "se retiene exactamente el total calculado");
  pide(M, cr, "bp: r.bp }, c)", "la comisión es la de mayoreo");
  pide(CO, sinComent(CO), "const com = x.bp != null ? Math.max(0, Math.floor((Math.round(x.subtotal) * x.bp + 5000) / 10000))", "la comisión congelada manda sobre la de la ciudad");
  // Porción C · Sin tasa no se vende al por mayor, y la línea guarda la tasa exacta, que tampoco cambia.
  if (!antes(cr, "if (it.tax === null) throw new Alto({ ok: false, msg: sinTasa(it.name)", "sumar(L.map(")) no(M, "una caja sin tasa se rechaza antes de la cuenta");
  pide(M, fn(m, "catalogoMayoreo"), "puede: x.puede && x.tax !== null &&", "una caja sin tasa no se puede pedir");
  const lin = ultimaFn("operation_lines_mayoreo");
  for (const x of ["new.qty > old.qty", "new.tax_pct_exact", "old.tax_pct_exact", "hint = 'mayoreo_aparte'"]) if (!lin.includes(x)) no(S, `la base: las líneas de mayoreo solo bajan, con el precio y la tasa que se guardaron (${x})`);
  // A-1 · Lo del mercado de siempre (cancelar ya aceptado, «no se pudo entregar», reparar) no toca un pedido de mayoreo: su dinero lo mueve el motor de los encargos, con su llave.
  if ((sinComent(ME).match(/o\.kind = 'market_order' and not o\.mayoreo and (?:o\.status = 'cancelled'|\$\{CERRADO_SQL\}|o\.status in \('declined', 'expired', 'cancelled'\))/g) ?? []).length !== 3) no(ME, "lo cancelado y cobrado que repara el mercado no incluye los de mayoreo");
  pide(L + "pedido-cancelar.ts", sinComent(L + "pedido-cancelar.ts"), "o.kind in ('order', 'market_order') and not o.mayoreo and", "cancelar un pedido aceptado no toca los de mayoreo");
  pide(L + "encargo-no-entregado.ts", sinComent(L + "encargo-no-entregado.ts"), "o.kind in ('order', 'market_order', 'hold') and not o.mayoreo and", "«no se pudo entregar» no toca los de mayoreo");
  // Lo que ya no va se suelta solo, y el equipo puede cancelar lo aceptado: por el mismo motor.
  const en = sinComent(E), bs = fn(en, "barrerMayoreoSinSoltar"), cn = fn(en, "cancelarEncargoNegocio"), MQ = L + "mayoreo-equipo.ts", mq = existsSync(MQ) ? sinComent(MQ) : "", me = fn(mq, "cancelarMayoreoEquipo"), bar = sinComent(L + "barrido.ts");
  for (const [x, t] of [["p.status = 'held' and p.kind = 'full' and o.mayoreo and o.status in ('cancelled', 'declined', 'expired')", "lo retenido de lo cancelado, rechazado o vencido"], ["order by exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'liberar:' || p.id)", "primero lo nuevo"], [" limit 50`", "con tope"], ["await devolverEncargo(x.op, null)", "con el motor de siempre"]]) pide(E, bs, x, `barrerMayoreoSinSoltar: ${t}`);
  pide(L + "barrido.ts", bar, '(await import("./encargos")).barrerMayoreoSinSoltar()', "el barrido suelta lo retenido de un pedido al por mayor que ya no va");
  for (const [x, t] of [['if (!s.puede("tx", "aprobar")) return no(', "con el permiso de dinero"], ["and o.mayoreo and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))", "de sus ciudades"], ["if (await esSuPersona(db(), s.id, o.uid)) return no(", "nunca un pedido suyo"], ["if (await esSuNegocio(db(), s.id, o.bid)) return no(", "ni de su negocio"],
    ["const mo = leerMotivoCxEq(x.motivo, x.texto);\n  if (!mo.ok) return", "con motivo"], ["await cancelarEncargoNegocio({ negocio: o.bid,", "con el motor de los encargos"], ['alGuardar: (c) => auditar(c, { actor: s.id, action: "pedido.cancelar_equipo"', "con su auditoría en la misma transacción"]]) pide(MQ, me, x, `el equipo cancela uno al por mayor: ${t}`);
  if ((mq.match(/cancelarEncargoNegocio\(/g) ?? []).length !== 1 || !antes(me, "leerMotivoCxEq(", "await cancelarEncargoNegocio(")) no(MQ, "el equipo cancela uno al por mayor: todo se mira antes de cancelar");
  if (!antes(cn, "d.status in ('needs_response', 'under_review', 'lost', 'accepted')", "update operations set status = 'cancelled'") || !antes(cn, "await cajasVuelven(c, id);", "await deber(c, { opId: id, idem: `ccx-${id}`,")) no(E, "cancelarEncargoNegocio: el equipo no cancela con una disputa; vuelve todo con la llave ccx- y vuelven las cajas");
  pide(L + "pedido-cancelar.ts", fn(sinComent(L + "pedido-cancelar.ts"), "cancelarAceptadoEquipo"), "return MQ.cancelarMayoreoEquipo(s, {", "Transacciones › Cancelar pedido lleva uno al por mayor a su motor");
  // Lo escrito se lee con el lector de la app, y un precio que cambia diez veces o más se confirma.
  const AK = "apps/web/app/panel/acciones-mayoreo.ts", gp = fn(sinComent(AK), "mayoreoGuardarProducto");
  for (const [x, t] of [["leerDecimal(p.trae, TRAE_CAJA)", "cuántas trae"], ["leerEntero(x?.n, DESDE_CAJAS)", "desde cuántas"], ["leerDinero(x?.c, PRECIO_CAJA)", "el precio por caja"], ["p.confirmado);", "la confirmación"], ["if (pide) return pide;", "sin confirmar no se guarda"]]) pide(AK, gp, x, `vender por caja, lo escrito: ${t}`);
  // Sus datos: los quita cuando quiere, y van en su archivo.
  pide(M, fn(m, "quitarComprador"), "await qAcceso({ usuario: userId }, `delete from compradores where user_id = $1::uuid`, [userId]);", "«Quitar mis datos» borra lo guardado, solo lo suyo");
  const XP = L + "datos/exportar.ts", xp = fn(sinComent(XP), "datosDeCuenta");
  for (const x of ["from operation_comprador k join operations o on o.id = k.operation_id where o.user_id = $1::uuid", "from puesto_apartado_lineas l join puesto_apartados a on a.id = l.apartado_id where a.user_id = $1::uuid"]) pide(XP, xp, x, "«Descargar mis datos» trae los datos de su negocio en sus pedidos y lo que apartó");
  // Los candados y lo que baja.
  const to = fn(m, "tomar");
  if (!antes(to, "from payments where operation_id = $1::bigint and kind = 'full' order by payments.id for update", "from operations where id = $1::bigint for update")) no(M, "tomar: el cobro antes que la operación");
  for (const n of ["pasoMayoreo", "proponerMenos", "decidirMenos", "faltoMayoreo", "vencerMayoreo"]) pide(M, fn(m, n), "await tomar(c,", `${n} toma los candados con tomar()`);
  const de = fn(m, "decidirMenos"), fa = fn(m, "faltoMayoreo");
  pide(M, de, "await tomar(c, numero, { userId })", "menos cajas: contesta quien lo pidió");
  pide(M, de, "if (visto !== t.total) return", "menos cajas: con el total que vio");
  pide(M, de, "await bajarLoRetenido(c, o.id, t.total,", "menos cajas: baja lo que se cobra y la comisión");
  pide(CO, fn(sinComent(CO), "bajarLoRetenido"), "set amount_cents = $2, fee_cents = least($3::int, $2::int)", "menos cajas: baja lo que se cobra y la comisión");
  if (!antes(fn(en, "cancelarEncargo"), "for update of o`", 'if (motivo === "menos" && !(o.status === "pending" && o.detalle === "menos")') || !fn(en, "cancelarEncargo").includes("status_detail as detalle") || /select status_detail/.test(de)) no(E, "menos cajas: el «no» mira si la pregunta sigue abierta con la fila tomada");
  pide(M, fa, "if (z.aparte !== aparte) return no(", "lo que faltó: si ya se devolvió dinero aparte, quien lo marca lo vio");
  pide(M, fa, "monto = Math.min(monto, z.queda);", "lo que faltó: nunca vuelve más de lo que sigue cobrado");
  pide(M, m, "r.status in ('pending', 'done') and r.idem_key not like 'mfal-%'", "lo devuelto aparte cuenta también lo que va en camino");
  pide(M, fa, "const llave = `mfal-${lineaId}`;", "lo que faltó: una llave por línea");
  pide(M, fa, "if (l.falta) return", "lo que faltó: una sola vez");
  if (!antes(fa, "await anotarDevolucionPago(c,", "set q_falta = $2")) no(M, "lo que faltó y su devolución, en la misma transacción");
  pide(E, sinComent(E), "sum(coalesce(m.q_propuesta, m.q_pedida) - m.q_falta)", "vuelve al inventario solo lo que de verdad había");
  pide(CI, sinComent(CI), "await cajasVuelven(c, opId);", "con la tarjeta rechazada, el inventario vuelve");
  // Lo que no se mezcla.
  pide(R, sinComent(R), "and not ${a}.mayoreo and", "un pedido de mayoreo nunca es del reparto");
  if ((sinComent(ME).match(/exists \(select 1 from item_mayoreo im where im\.item_id = i(?:tems)?\.id and im\.enabled\)/g) ?? []).length !== 3 || !/if \(it\.caja\) \{ await c\.query\("rollback"\); return no\(/.test(sinComent(ME)) || !sinComent(ME).includes("x.tax !== null && !caja && ")) no(ME, "una caja no se vende como artículo suelto (pedido, pantalla y sustituto)");
  pide(ME, fn(sinComent(ME), "opDe"), "and not mayoreo", "los pasos del mercado no tocan un pedido de mayoreo");
  // La base.
  for (const [x, t] of [["constraint item_mayoreo_escalones check (mayoreo_escalones_orden(escalones))", "los escalones, cerrados"], ["z.n0 >= z.n or z.c0 <= z.c", "más cajas, menos precio"], ["jsonb_array_length(p) > 4 then false", "hasta 4"], ["hint = 'mayoreo_aparte'", "una caja solo va en un pedido de mayoreo"],
    ["if rest then raise exception", "nada restringido en un pedido de mayoreo"], ["if new.driver_id is not null then raise exception", "sin repartidor"], ["before insert on delivery_offers for each row execute function mayoreo_sin_reparto()", "sin ofertas"], ["before insert on drive_deliveries for each row execute function mayoreo_sin_reparto()", "sin DoorDash"],
    ["or new.qty > old.qty", "la cantidad solo baja"], ["hint = 'mayoreo_sube'", "el total solo baja"], ["not mayoreo_puede_salir(new.id)", "no sale ni se entrega sin cobrar"], ["(new.mayoreo, new.mayoreo_bp, new.mode, new.pay_mode, new.delivery_cents, new.service_fee_cents, new.small_order_fee_cents, new.subtotal_cents, new.tax_cents, new.total_cents)\n     is distinct from", "la marca, la comisión y las cuentas del pedido no cambian"],
    ["new.total_cents > cfg_int('mayoreo_tope_cents')", "el tope con tarjeta"]]) pide(S, s, x, `la base: ${t}`);
  // Mayorista confirmado: una sola cuenta de la comisión, y quién la cambia.
  for (const [x, t] of [["if new.mayoreo_bp is distinct from mayoreo_comision_bp(new.business_id) then raise exception", "el pedido nace con la comisión que rige para ese negocio"],
    ["select mayoreo_comision_de(p_negocio, coalesce(mayorista_estado(p_negocio) = 'confirmado', false)) $$", "la comisión «mayor» es solo del mayorista confirmado"],
    ["select case when p_confirmado then least(d.mayor, d.merc) else d.merc end from (", "con la confirmación paga la menor de las dos comisiones"],
    ["(select f.rate_bp from fee_rules f where f.kind = 'merc' and f.effective_from <= now() order by f.effective_from desc, f.id desc limit 1)) as merc", "sin confirmar, la de Mercados que rige hoy"],
    ["coalesce((select m.comision_bp from margen_vigente(b.city_id) m),", "sin confirmar, primero la de Márgenes de su ciudad"],
    ["check (kind not in ('merc', 'mayor') or fixed_cents = 0)", "ninguna de las dos lleva un monto fijo que el pedido no congela"],
    ["where es_mayorista(p_negocio) $$", "sin la categoría Mayorista no hay confirmación"], ["check (staff_id is not null or not confirmado)", "confirmar lleva nombre"],
    ["es_su_negocio(new.staff_id, array[new.business_id]) or not exists", "nadie confirma su propio negocio, y solo alguien activo del equipo"],
    ["before update or delete on mayorista_confirmaciones for each row execute function reparto_solo_insercion()", "la historia de la confirmación no se edita ni se borra"],
    ["after update of category_id, subcategory_ids on businesses for each row\n  when ((old.category_id, old.subcategory_ids) is distinct from (new.category_id, new.subcategory_ids)) execute function businesses_deja_mayorista()", "al dejar la categoría, la confirmación deja de valer"]]) pide(S, s, x, `la base: ${t}`);
  pide(M, fn(m, "reglasMayoreo"), "mayoreo_comision_bp(b.id) as bp", "la comisión se pregunta a la base, con su negocio");
  for (const f of [M, MA, "apps/web/app/panel/Mayoreo.tsx", "apps/web/app/admin/N360Dinero.tsx", "apps/web/app/admin/MayoristasPorConfirmar.tsx"]) if (/fee_rules|commission_bp|comision_bp from/.test(sinComent(f))) no(f, "la comisión del mayoreo no se calcula fuera de la base");
  const pl = sinComent(PL), mc = fn(pl, "mayoristaConfirmar");
  for (const [x, t] of [['if (!s || !s.puede("plan", "aprobar")) return', "con el permiso de las comisiones"], ["if (m.length < 3) return", "con motivo"], ["const city = await negocioMio(s, id);", "de sus ciudades"], ["if (await esSuNegocio(db(), s.id, id)) return", "nunca el suyo"],
    ["pg_advisory_xact_lock(hashtext('pedido:' || $1))", "con el candado de los pedidos de ese negocio"], ["await auditar(c, {", "con su auditoría en la misma transacción"]]) if (!mc.includes(x)) no(PL, `confirmar o quitar a un mayorista: ${t}`);
  // Los datos.
  pide(M, m, "from operation_comprador where operation_id = $1::bigint and not $2::boolean", "el equipo no lee los datos del comprador");
  pide(MD, readFileSync(MD, "utf8"), /"compradores": \{ "reglas": \[ \{ "col": "user_id", "accion": "borrar"/, "con la cuenta se borra el perfil del comprador");
  pide(MD, readFileSync(MD, "utf8"), /"operation_comprador": \{ "reglas": \[ \{ "col": "operation_id", "accion": "vaciar"/, "y se vacía su copia en los pedidos");
  const vi = fn(m, "vistaMayoreo"), pg = sinComent(PG);
  pide(M, vi, "cliente: equipo ? null : o.cliente, dir: !equipo && to?.street ?", "el equipo no recibe el nombre ni la dirección de quien compra");
  pide(M, fn(m, "mayoreoPanel"), "case when $2::boolean then '' else coalesce((select k.nombre from operation_comprador", "la lista del panel no le da al equipo el nombre de quien compra");
  pide(PG, pg, "W.mayoreoPanel(d.id, !!acc.soloVer)", "el panel dice cuándo mira el equipo (lista)");
  pide(PG, pg, "W.vistaMayoreo(ruta.det.slice(5), { negocio: d.id, equipo: !!acc.soloVer })", "el panel dice cuándo mira el equipo (pedido)");
  // Lo que se debe ahora: una sola cuenta, la de la base, en todas las listas.
  const cta = ultimaFn("mayoreo_cuenta");
  pide(S, cta, "sum(l.unit_price_cents * (l.qty - m.q_falta)), 0)::int as sub", "la base: lo que faltó no se debe");
  pide(S, cta, "sum(round(l.unit_price_cents * (l.qty - m.q_falta) * tasa_de_linea(l) / 100)), 0)::int as tax", "la base: ni su impuesto, con la tasa exacta de la línea (0691)");
  pide(S, cta, "case when z.sub > 0 then z.sub + z.tax + z.envio + z.cargos else 0 end", "la base: si faltó todo no se debe nada");
  for (const [f, n] of [[CI, 1], [L + "admin-tx.ts", 2], [L + "mi-cuenta.ts", 1], [L + "encargos-admin.ts", 1], [L + "admin-negocio-oper.ts", 1], [L + "soporte.ts", 1], [L + "soporte-equipo.ts", 1], [L + "admin-buscar.ts", 1], [L + "compa/contexto-vecino.ts", 1], [L + "datos/exportar.ts", 2], [L + "disputas.ts", 1]])
    if (!existsSync(f) || sinComent(f).split("case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end").length - 1 < n) no(f, "el total de un pedido al por mayor es lo que se debe ahora (mayoreo_debe)");
  pide(M, fn(m, "mayoreoPanel"), "mayoreo_debe(o.id) as total", "el panel dice lo que se debe ahora");
  // Faltó todo y ya se entregó: vuelve lo que sigue cobrado, con la misma llave; antes de entregar, se cancela.
  pide(M, fa, 'if (todo && o.status !== "done") return no(', "si falta todo antes de entregar, se cancela");
  pide(M, fa, "if (todo) monto = (await c.query<{ n: number }>(`select cobro_queda(p.id) as n from payments p where p.id = $1::bigint", "si faltó todo vuelve lo que sigue cobrado, nunca más");
  for (const n of ["proponerMenos", "decidirMenos", "faltoMayoreo", "cancelarMayoreo", "cancelarMayoreoNegocio"]) pide(M, fn(m, n), "await conTexto(() => ", `${n}: un rechazo de la base se contesta con palabras`);
  // 24 dic · El tope de pedidos en espera es el común (topePersona, 0720): dentro de la transacción, después del candado del negocio y antes de los productos y de la tarjeta.
  pide(M, cr, 'const tope = await topePersona(c, userId, b, "market_order", { conDeposito: conTarjeta });', "el tope de pedidos en espera es el de cada persona (topePersona)");
  pide(M, cr, 'if (tope) { await c.query("rollback"); return { ok: false, msg: tope }; }', "si el tope dice que no, el pedido no se guarda y se explica");
  if (!(cr.indexOf("hashtext('pedido:' || $1)") < cr.indexOf("await topePersona(") && cr.indexOf("await topePersona(") < cr.indexOf("await leerCajas(") && cr.indexOf("await leerCajas(") < cr.indexOf("await retenerPedido("))) falla(G, M, 0, "el tope por persona va después del candado del negocio y antes de bloquear los productos y retener la tarjeta");
  // MER-0b · El mercado pasa por el mismo tope común: el de tres en espera de cada clase quedó dentro de él.
  pide(ME, sinComent(ME), 'const tope = await topePersona(c, userId, { id: b.id, name: b.name }, "market_order", { conDeposito: conTarjeta });', "el pedido del mercado pasa por el tope por persona");
  pide(ME, fn(sinComent(ME), "repararMercado"), "and not o.mayoreo and", "el arreglo del mercado no toca un pedido de mayoreo");
  pide(L + "comision-aviso.ts", sinComent(L + "comision-aviso.ts"), "least($7::int, mayoreo_comision_de(b.id, false)) end as despues", "el aviso de la comisión dice la que ese mayorista va a pagar");
  // El local y el panel.
  pide(M, fn(m, "vistaMayoreo"), "estado: o.pago !== \"app\" ? \"en_local\"", "lo que se paga en el local no sale como cobrado");
  const ap = sinComent(AP);
  for (const n of ["mayoreoFalto", "mayoreoCancelar"]) pide(AP, fn(ap, n), 'if (!conDinero(a, "pay")) return SIN_DINERO;', `${n} devuelve dinero: dueño o pagos`);
  pide(AP, ap, "(await mismoOrigen()) && typeof id === \"string\" ? accesoPanel(id, parte) : null", "el panel: mismo sitio y miembro con esa parte");
  // DF · El cargo de servicio baja con lo que de verdad se recibe y nunca sube: una sola cuenta, la de la base, para el mercado de siempre y el de mayoreo.
  const mer = sinComent(ME), co = sinComent(CO), tx = sinComent(L + "admin-tx.ts");
  for (const [x, t] of [["select least(p_vio_servicio, k.servicio), least(p_vio_pequeno, k.pequeno)", "el cargo nunca pasa del que la persona vio al pedir"], ["from margin_rules r where r.id = p_regla\n          union all select", "la regla es la que ese pedido congeló, leída por su número"],
    ["from margen_vigente(null) f where p_regla is null) v", "sin regla de la ciudad, la de fábrica"], ["cross join lateral margen_cargos(v.bp, v.mn, v.mx, v.bajo, v.peq, p_recibido, true) k $$", "la cuenta es la de siempre (margen_cargos), con su mínimo y su tope"],
    ["coalesce(sum(l.unit_price_cents * l.qty), 0)::int as sub from operation_lines l where l.operation_id = o.id and l.status = 'ok') z\n         cross join lateral cargos_de_lo_recibido(o.margin_rule_id, o.service_fee_cents, o.small_order_fee_cents, z.sub) k", "mayoreo: sobre las cajas que quedaron; lo que faltó después de cobrar no los mueve"]]) pide(S, s, x, `DF, la base: ${t}`);
  const tots = fn(mer, "totales"), li = fn(mer, "liquidarMercado");
  pide(ME, tots, 'cross join lateral cargos_de_lo_recibido(z.regla::bigint, z."vioSvc", z."vioPeq", z.sub) k', "DF · el mercado cobra los cargos sobre lo que recibe, con la regla del pedido");
  pide(ME, tots, "cerrado = r.cob > 0 && !r.pend, igual = !cerrado || r.anotado === r.svc + r.peq", "DF · en lo ya cobrado los cargos son los que se cobraron");
  pide(ME, tots, "envio = r.sub > 0 || cerrado ? r.envio : 0", "DF · si falta todo no se cobra nada, tampoco el envío");
  const ps = fn(mer, "pasoMercado");
  if (!/if \(!q\.quedan\) \{\s*const cierra = await cerrarSinNada\(c, o\.id, numero, "member", actorId\);\s*despues = async \(\) => \{\s*const D = await cierra\(\), n = dineroNegocio\(D\);\s*soltada = vistaSoltada\(D\[0\]\); dice = \{/.test(ps) || !/const extra = await marcarSoltadas\(c, opId\);[\s\S]*?await c\.query\(`update operations set status = 'declined'[\s\S]*?await seDebe\(c, \{ opId, idem,[\s\S]*?await soltarMarcadas\(extra\);\s*const L = await saldar\(idem\)[\s\S]*?await dicho\(idem\)/.test(fn(mer, "cerrarSinNada")) || ps.indexOf("if (!q.quedan)") > ps.indexOf("status_detail = 'pesado'") || !ps.includes('paso === "mandar" || paso === "mas" || paso === "listo") && (o.detail')) falla(G, ME, 0, "un pedido del mercado sin nada que entregar no sale: se cierra y se suelta la tarjeta");
  pide(ME, li, "const cargos = Math.max(0, t.servicio + t.pequeno - ya.svc);", "DF · con dos retenciones los cargos del pedido van una sola vez");
  pide(M, sinComent(M), "cargos_de_lo_recibido(o.margin_rule_id, o.service_fee_cents, o.small_order_fee_cents, $2::int) k where o.id = $1::bigint`, [o.id, s.sub])", "DF · «Tengo menos» calcula los cargos sobre lo que queda");
  pide(M, fn(sinComent(M), "decidirMenos"), "await bajarLoRetenido(c, o.id, t.total, comisionMayor(t.sub, o.bp) + t.cargos, t.cargos);", "DF · con menos cajas bajan juntos el cobro, la comisión y la parte del cargo");
  pide(CO, fn(co, "bajarLoRetenido"), "amount_cents = $2, fee_cents = least($3::int, $2::int), service_cents = least($4::int, $3::int, $2::int)", "DF · la parte del cargo nunca pasa del application_fee ni del cobro");
  pide(L + "admin-tx.ts", tx, "case when o.mayoreo then (select x.cargos from mayoreo_cuenta(o.id) x) else coalesce((select sum(p4.service_cents)::int from payments p4 where o.kind = 'market_order'", "DF · Transacciones dice el cargo que de verdad se cobró");
}
