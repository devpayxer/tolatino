// 24 dic (MER-0b) · Guardián mercadoSinSorpresas: el pedido del mercado dice y cobra lo que la persona aceptó.
//   (1) El silencio nunca cobra más: el «OK por más» vencido vale como «no», suelta lo que sobraba y no captura nada.
//   (2) A quien pidió «no lo cambies» el servidor no le propone un sustituto.
//   (3) DoorDash: se cobra el cargo de la regla que la persona vio, con sus avisos aceptados; el peso y un sustituto pasan por la misma pregunta que el carrito.
//   (4) La tarjeta en la app de un mercado pide la cuenta de cobro activa, y su envío sin tarjeta o sin punto no se ofrece ni se acepta.
//   (6) Al cambiar de repartidor, «va por el pedido» y «llegó» son de quien lo lleva ahora, y cada mensaje lo firma quien lo escribió.
//   (5) La marca EBT va atada a la clase de impuesto.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesMercadoSinSorpresas.cjs. Lo que pasa de verdad: pruebas/e2e/mer0-envio-servidor.cjs.
const G = "mercadoSinSorpresas";
export const NOMBRE = G;
const L = "apps/web/lib/", M = `${L}mercado.ts`, PM = "apps/web/app/(app)/n/[id]/mercado/PedidoMercado.tsx", ME = "apps/web/app/(app)/mercado/[num]/MercadoEstado.tsx", AC = "apps/web/app/panel/acciones-pedidos.ts", MG = "packages/db/migrations";
const fn = (t, n) => { const i = t.search(new RegExp(`(?:export )?async function ${n}\\(`)); if (i < 0) return ""; const j = t.indexOf("\n}", i); return t.slice(i, j < 0 ? undefined : j + 2); };
export function mercadoSinSorpresas({ existsSync, falla, sinComent, ultimaFn }) {
  for (const f of [M, PM, ME, AC]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del pedido del mercado");
  const m = sinComent(M), pide = (f, t, x, msg) => { if (!t.includes(x)) falla(G, f, 0, msg); };
  const v = fn(m, "vencerOkMas");
  if (!/'ok_mas_no', now\(\), 'ok_mas_vencio', now\(\)/.test(v) || !v.includes("${MAS_VENCIDO_SQL}`") || /capturar|liquidar|retener\(|approved_at/.test(v)) falla(G, M, 0, "el «OK por más» vencido vale como «no» y no cobra nada");
  pide(M, fn(m, "vencerMercado"), "+ ${PLAZO_OK} > now()", "el recordatorio no sale con el plazo ya vencido");
  pide(M, v, "await marcarSoltadas(c, o.id)", "al vencer el «OK por más» se suelta lo que sobraba");
  if (!/MAS_VIVO_SQL = `[^`]*not \(o\.details \? 'ok_mas_no'\) and not \(o\.details \? 'approved_at'\) and not \(o\.details \? 'settled_at'\)`/.test(m)) falla(G, M, 0, "solo vence un «OK por más» que nadie contestó");
  pide(M, fn(m, "noHay"), 'if (o.det.sub === "no") return no(', "a quien pidió «no lo cambies» no se le propone un sustituto");
  pide(M, fn(m, "noHay"), "await sustitutoSinDrive(c, o.id, negocio, linea, {", "un sustituto que DoorDash no lleva no se propone en un pedido que pagó su cargo");
  const cr = fn(m, "crearPedidoMercado");
  pide(M, cr, "if (!reglaDriveVistaVale(p.reglaEntrega, RD ? claveDrive(RD) : null)) {", "el cargo de DoorDash se cobra solo si es el de la regla que la persona vio");
  pide(M, cr, "if (RD && p.avisosDrive !== true) {", "sin los avisos de DoorDash aceptados no se envía");
  pide(M, cr, "libras: L.reduce(", "el peso del carrito entra en la pregunta de DoorDash");
  pide(M, cr, "const falta = sinEnvioMerc({ delivery: true, tarjeta: conTarjeta && !!T?.on, punto: b.lat != null });", "al enviar se mira la misma regla del envío (tarjeta y punto en el mapa)");
  if (!/if \(falta\) \{ await c\.query\("rollback"\); return /.test(cr)) falla(G, M, 0, "un mercado sin su punto en el mapa no acepta un envío");
  pide(M, cr, 'if (!conTarjeta && modo === "delivery") return no(', "un envío sin tarjeta se rechaza antes de abrir el pedido");
  pide(M, fn(m, "opcionesMercado"), "const sinEnvio = sinEnvioMerc({ delivery: b.delivery || b.sin_punto, tarjeta: T.on, punto: b.lat != null });", "las opciones al pedir usan la misma regla del envío");
  for (const [f, x, q] of [[`${L}merc-publico.ts`, "h.env = h.env && !sinEnvioMerc({ delivery: h.env, tarjeta: T.on, punto: b.punto });", "la ficha usa la misma regla del envío"], [`${L}merc-publico.ts`, "return r ? sinEnvioMerc(r) : null;", "el panel dice por qué no sale el envío con la misma regla"],
    [`${L}pide-en-app.ts`, "env: env && !sinEnvioMerc({ delivery: env, tarjeta: b.pay_card && !!pasarela.cuentaUsable(b.cuenta), punto: b.punto })", "las listas usan la misma regla del envío"]]) {
    if (!existsSync(f)) falla(G, f, 0, "falta una pieza del pedido del mercado"); else pide(f, sinComent(f), x, q);
  }
  if (!/const PLAZO_OK = "interval '\d+ minutes'";/.test(m) || !m.includes("const MAS_VENCIDO_SQL = `${MAS_VIVO_SQL} and (o.details->>'weighed_at')::timestamptz + ${PLAZO_OK} <= now()`;")) falla(G, M, 0, "el «OK por más» vence solo cuando ya pasó su plazo");
  const dv = fn(m, "devueltoPorDoorDash");
  if (!/if \(!p\) return cerro;[\s\S]*await liquidarMercado\(opId\)/.test(dv)) falla(G, M, 0, "lo devuelto por DoorDash se cobra solo si el pedido quedó cerrado así");
  pide(M, fn(m, "sustitutoSinDrive"), "from change_proposals cp where cp.operation_id = o.id and cp.kind = 'items' and cp.status = 'open' and cp.respond_by > now()", "el sustituto se mide junto con los otros que esperan respuesta");
  const rd = fn(m, "repartoDe");
  if (!rd.includes('${empezoSql("o")} as empezo') || !rd.includes('${llegoSql("o", "d.user_id")} as llego')) falla(G, M, 0, "«va por el pedido» y «llegó» son de quien lo lleva ahora");
  pide(ME, sinComent(ME), '{m.de ? `${m.de}: ` : ""}', "cada mensaje lo firma quien lo escribió");
  const pm = sinComent(PM);
  pide(PM, pm, "reglaEntrega: OD?.clave ?? null, avisosDrive: !!OD && avisosDD,", "la pantalla manda la regla y los avisos que la persona vio");
  pide(PM, pm, "OD && !avisosDD ?", "la pantalla no deja enviar sin aceptar los avisos de DoorDash");
  const op = ultimaFn("drive_prohibido_peso");
  if (!/cfg_int\('drive_peso_max_lb'\)/.test(op)) falla(G, MG, 0, "el peso máximo por DoorDash sale de Configuración");
  pide(AC, fn(sinComent(AC), "pedidosTarjeta"), "select 1 from stripe_accounts where business_id = $1 and charges_enabled", "la tarjeta de un mercado pide la cuenta de cobro activa");
  if (!/new\.tax_class not in \('comida_casa', 'bebida_azucarada'\) then new\.ebt := false/.test(ultimaFn("items_ebt_de_su_clase"))) falla(G, MG, 0, "la marca EBT se quita sola si el producto no es comida ni bebida");
}
