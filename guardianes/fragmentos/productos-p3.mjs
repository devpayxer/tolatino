// 22 dic (Productos P-3; plan docs/diseno/plan/productos-p3.md) · Guardián mayoreoPrecioDeLaBase: el pedido al por mayor (dinero, permisos y datos: CE, nace con su «al revés»). Reglas:
//   - Precio, escalón, oferta, impuesto, mínimo, cargos y comisión salen de la base; lo que vio la persona (cada precio y el total) solo se compara, ANTES de retener.
//   - El escalón y las existencias suman todas las líneas del producto; el tope de la tarjeta se mide sobre lo que se retiene.
//   - Candados: el cobro antes que la operación. Lo que falta después de aceptar vuelve una vez (llave por línea), en la misma transacción.
//   - Con menos cajas hace falta el «sí» del cliente, con el total que vio; la base no deja subir cantidad ni total. Las cajas que no hay no vuelven al inventario.
//   - Nunca con repartidor, oferta ni DoorDash; nunca alcohol ni tabaco; una caja no se vende como artículo suelto. Lo dice la base.
//   - Los datos del comprador: esa persona y ese mayorista; el equipo no. Lo que se paga en el local no sale como cobrado.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesMayoreo.cjs. De punta a punta: pruebas/e2e/prd3-mayoreo.cjs.
const G = "mayoreoPrecioDeLaBase";
export const NOMBRE = G;
export function mayoreoPrecioDeLaBase({ readFileSync, existsSync, falla, sinComent }) {
  const L = "apps/web/lib/", M = L + "mayoreo.ts", K = L + "mayoreo-comun.ts", E = L + "encargos.ts", CI = L + "encargos-ciclo.ts", R = L + "reparto-comun.ts", ME = L + "mercado.ts", CO = L + "cobros.ts", AP = "apps/web/app/panel/acciones-mayoreo.ts", S = "packages/db/migrations/0557_mayoreo.sql", MD = "packages/db/mapa-de-datos.json";
  for (const f of [M, K, E, CI, R, ME, CO, AP, S, MD]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del mayoreo");
  const m = sinComent(M), k = sinComent(K), s = readFileSync(S, "utf8").replace(/^\s*--.*$/gm, ""), no = (f, t) => falla(G, f, 0, t);
  const fn = (t, n) => { const i = t.search(new RegExp(`(?:async )?function ${n}\\(`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  const pide = (f, t, x, msg) => { if (!(typeof x === "string" ? t.includes(x) : x.test(t))) no(f, msg); };
  const antes = (t, a, b) => { const i = t.indexOf(a), j = t.indexOf(b); return i >= 0 && j >= 0 && i < j; };
  // El precio.
  const cr = fn(m, "crearPedidoMayoreo"), pc = fn(k, "precioCaja");
  pide(M, m, "i.price_cents as lista, oferta_precio(i.id, $3::uuid) as oferta, tasa_articulo(i.id,", "la caja, la oferta y el impuesto se leen de la base");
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
  // Los candados y lo que baja.
  const to = fn(m, "tomar");
  if (!antes(to, "from payments where operation_id = $1::bigint and kind = 'full' order by payments.id for update", "from operations where id = $1::bigint for update")) no(M, "tomar: el cobro antes que la operación");
  for (const n of ["pasoMayoreo", "proponerMenos", "decidirMenos", "faltoMayoreo", "vencerMayoreo"]) pide(M, fn(m, n), "await tomar(c,", `${n} toma los candados con tomar()`);
  const de = fn(m, "decidirMenos"), fa = fn(m, "faltoMayoreo");
  pide(M, de, "await tomar(c, numero, { userId })", "menos cajas: contesta quien lo pidió");
  pide(M, de, "if (visto !== t.total) return", "menos cajas: con el total que vio");
  pide(M, de, "set amount_cents = $2, fee_cents = $3", "menos cajas: baja lo que se cobra y la comisión");
  pide(M, fa, "const llave = `mfal-${lineaId}`;", "lo que faltó: una llave por línea");
  pide(M, fa, "if (l.falta) return", "lo que faltó: una sola vez");
  if (!antes(fa, "await anotarDevolucionPago(c,", "set q_falta = $2")) no(M, "lo que faltó y su devolución, en la misma transacción");
  pide(E, sinComent(E), "sum(coalesce(m.q_propuesta, m.q_pedida) - m.q_falta)", "vuelve al inventario solo lo que de verdad había");
  pide(CI, sinComent(CI), "await cajasVuelven(c, opId);", "con la tarjeta rechazada, el inventario vuelve");
  // Lo que no se mezcla.
  pide(R, sinComent(R), "and not ${a}.mayoreo and", "un pedido de mayoreo nunca es del reparto");
  if ((sinComent(ME).match(/exists \(select 1 from item_mayoreo im where im\.item_id = i(?:tems)?\.id and im\.enabled\)/g) ?? []).length !== 3 || !/if \(it\.caja\) \{ await c\.query\("rollback"\); return no\(/.test(sinComent(ME)) || !sinComent(ME).includes("x.puede && !caja && ")) no(ME, "una caja no se vende como artículo suelto (pedido, pantalla y sustituto)");
  pide(ME, fn(sinComent(ME), "opDe"), "and not mayoreo", "los pasos del mercado no tocan un pedido de mayoreo");
  // La base.
  for (const [x, t] of [["constraint item_mayoreo_escalones check (mayoreo_escalones_orden(escalones))", "los escalones, cerrados"], ["z.n0 >= z.n or z.c0 <= z.c", "más cajas, menos precio"], ["jsonb_array_length(p) > 4 then false", "hasta 4"], ["hint = 'mayoreo_aparte'", "una caja solo va en un pedido de mayoreo"],
    ["if rest then raise exception", "nada restringido en un pedido de mayoreo"], ["if new.driver_id is not null then raise exception", "sin repartidor"], ["before insert on delivery_offers for each row execute function mayoreo_sin_reparto()", "sin ofertas"], ["before insert on drive_deliveries for each row execute function mayoreo_sin_reparto()", "sin DoorDash"],
    ["or new.qty > old.qty", "la cantidad solo baja"], ["hint = 'mayoreo_sube'", "el total solo baja"], ["not mayoreo_puede_salir(new.id)", "no sale ni se entrega sin cobrar"], ["(new.mayoreo, new.mayoreo_bp, new.mode, new.pay_mode) is distinct from", "la marca y la comisión no cambian"],
    ["new.total_cents > cfg_int('mayoreo_tope_cents')", "el tope con tarjeta"]]) pide(S, s, x, `la base: ${t}`);
  // Los datos.
  pide(M, m, "from operation_comprador where operation_id = $1::bigint and not $2::boolean", "el equipo no lee los datos del comprador");
  pide(MD, readFileSync(MD, "utf8"), /"compradores": \{ "reglas": \[ \{ "col": "user_id", "accion": "borrar"/, "con la cuenta se borra el perfil del comprador");
  pide(MD, readFileSync(MD, "utf8"), /"operation_comprador": \{ "reglas": \[ \{ "col": "operation_id", "accion": "vaciar"/, "y se vacía su copia en los pedidos");
  // El local y el panel.
  pide(M, fn(m, "vistaMayoreo"), "estado: o.pago !== \"app\" ? \"en_local\"", "lo que se paga en el local no sale como cobrado");
  const ap = sinComent(AP);
  for (const n of ["mayoreoFalto", "mayoreoCancelar"]) pide(AP, fn(ap, n), "if (!conDinero(a)) return SIN_DINERO;", `${n} devuelve dinero: dueño o pagos`);
  pide(AP, ap, "(await mismoOrigen()) && typeof id === \"string\" ? accesoPanel(id, parte) : null", "el panel: mismo sitio y miembro con esa parte");
}
