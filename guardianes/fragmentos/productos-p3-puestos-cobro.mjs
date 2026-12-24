// 22 dic (Productos P-3, pieza 3; plan docs/diseno/plan/productos-p3.md, A1) · Guardián puestoSinCobro: apartar en un puesto no toca el dinero (CE, nace con su «al revés»): ni pedidos, ni cobros,
// ni comisiones, ni recompensas o reseñas; el precio, el día y el tope los pone la base. Quién puede: productos-p3-puestos.mjs.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesPuestos.cjs. De punta a punta: pruebas/e2e/prd3-puestos.cjs.
export const NOMBRE = "puestoSinCobro";
const L = "apps/web/lib/puestos.ts", K = "apps/web/lib/puestos-comun.ts", A = "apps/web/app/(app)/puesto/acciones.ts", AP = "apps/web/app/panel/acciones-puestos.ts", S = "packages/db/migrations/0558_puestos.sql";
const fn = (t, n) => { const i = t.search(new RegExp(`(?:async )?function ${n}[(<]`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
const antes = (t, a, b) => { const i = t.indexOf(a), j = t.indexOf(b); return i >= 0 && j >= 0 && i < j; };
const faltan = (G, { existsSync, falla }) => { for (const f of [L, K, A, AP, S]) if (!existsSync(f)) { falla(G, f, 0, "falta un archivo de los puestos"); return true; } return false; };

export function puestoSinCobro(h) {
  const G = "puestoSinCobro", { readFileSync, falla, sinComent, codigo } = h;
  if (faltan(G, h)) return;
  const l = sinComent(L), s = readFileSync(S, "utf8").replace(/^\s*--.*$/gm, ""), cr = fn(l, "apartar");
  const pide = (f, t, x, msg) => { if (!(typeof x === "string" ? t.includes(x) : x.test(t))) falla(G, f, 0, msg); };
  const DINERO = /\b(operations|operation_\w+|payments|payment_methods|fee_rules|stripe_\w+|refunds?|reviews|point_\w+|affiliate_\w+|delivery_offers|crearPedidoMercado|retenerPedido|cobrarOperacion)\b|from "(?:@\/lib|\.)\/(?:cobros|cobro\/|pagos\/|puntos|crecimiento\/|(?:pedir|pedidos|mercado|encargos|encargos-ciclo|mayoreo|margenes|resenas)")/;
  for (const [f, t] of [[L, l], [K, sinComent(K)], [A, sinComent(A)], [AP, sinComent(AP)], [S, s]]) { const m = DINERO.exec(t); if (m) falla(G, f, t.slice(0, m.index).split("\n").length, `un apartado no toca el dinero, los pedidos, las recompensas ni las reseñas («${m[0]}»)`); }
  // Y al revés: nada del dinero lee los apartados.
  for (const f of codigo.filter((x) => /^apps\/web\/lib\/(cobro|cobros|pagos|puntos|crecimiento|admin-tx|admin-analitica|reportes|resenas|mercado|pedidos|mi-cuenta)/.test(x) && /\.tsx?$/.test(x))) if (/\bpuesto_apartado/.test(sinComent(f))) falla(G, f, 0, "los apartados de un puesto no cuentan como pedido, venta ni cobro");
  // El precio, el día y el tope salen de la base.
  pide(L, cr, "if (l.visto !== it.cents) cambio.push({ producto: it.id, cents: it.cents });", "el precio que vio solo se compara");
  if (!antes(cr, "if (cambio.length) return alto(", "insert into puesto_apartados")) falla(G, L, 0, "el precio que cambió se mira antes de apartar");
  pide(L, cr, "total += it.cents * l.q;", "el total sale de la base");
  if (/\bvisto\b/.test(cr.replace("if (l.visto !== it.cents) cambio.push(", ""))) falla(G, L, 0, "el precio de la pantalla no se usa");
  if (!antes(cr, "if (d.fecha !== p.fecha)", "insert into puesto_apartados") || !antes(cr, "if (!m.aTiempo) return alto(", "insert into puesto_apartados")) falla(G, L, 0, "solo el próximo día de mercado, antes del corte");
  if (!antes(cr, "pg_advisory_xact_lock_shared(hashtextextended('puestos-dia:'", "const r = await reglas(c, donde.negocio);") || !antes(cr, "for share`, [p.puesto]", "proximoDia(H, de, r,")) falla(G, L, 0, "el calendario se mira con el día y el puesto tomados (contra «Hoy no abrimos» y «No voy»)");
  pide(S, s, "from puesto_productos x where x.id = new.producto_id for update;", "la base: el tope se cuenta con el producto tomado");
  pide(S, s, "if p.tope is not null and new.qty + coalesce(", "la base: nadie pasa del tope");
  pide(S, s, ">= cfg_int('puestos_pendientes_max') then", "la base: el tope de pendientes por persona");
  pide(L, l, "from puesto_apartado_lineas l where l.apartado_id = a.id and not l.falta) as total", "el total de un apartado es lo que sí hay");
  pide(L, l, "pr = leerDinero(x?.precio, PRECIO_PUESTO)", "el precio se lee con el lector de la app, de lo escrito");
  pide(L, l, "antes: antes?.cents, ahora: cents }], x.confirmado);", "un precio que cambia diez veces o más se confirma");
  pide(S, s, "where a.user_id = new.user_id and a.puesto_id = new.puesto_id and a.created_at > now() - interval '24 hours') >= cfg_int('puestos_puesto_dia') then", "la base: el tope del día por persona en un puesto, con lo cancelado");
  pide(S, s, "where a.user_id = new.user_id and a.created_at > now() - interval '24 hours') >= cfg_int('puestos_persona_dia') then", "la base: el tope del día por persona, con lo cancelado");
  pide(S, s, "or p.price_cents <> new.price_cents then", "la base: el precio de la línea es el del producto");
  pide(S, s, "p.hasta is null or p.hasta < a.fecha", "la base: lo que ya caducó no se aparta");
  pide(S, s, "raise exception 'puestos: alcohol y tabaco no van'", "la base: alcohol y tabaco no van en un puesto");
  pide(S, s, "raise exception 'puesto_productos: alcohol y tabaco no van'", "la base: ni en un producto");
}
