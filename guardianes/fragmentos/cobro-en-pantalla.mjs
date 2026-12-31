// 25 dic (dinero) · Guardián cobroEnPantalla (dinero: CE, nace con su «al revés»). Lo que se vio: páginas de algo entregado o enviado que decían «Pagaste» o «Se cobraron» con el banco
// callado, y «no se te cobró nada» con una parte ya cobrada. Afirma:
//   (1) «Pagaste», «Se cobraron» y «no se te cobró» (y su inglés) salen de lib/como-se-pago.ts. Las pantallas de la lista los escriben porque ahí lo dice otra cosa; la lista tiene su número
//       exacto y solo baja.
//   (2) dicePago mira el cobro: «Pagaste» con lo cobrado, y con el banco callado o una parte, eso.
//   (3) el rótulo de lo aceptado y sin cobrar no es «retenido», en la página ni en el panel: rotuloPago con el pago dicho por el servidor (pagoDicho).
//   (4) «Elige otra tarjeta» recibe lo ya cobrado, y un envío con tarjeta no dice «Pagas en la caja».
// Al revés: pruebas/alreves/alrevesCobroEnPantalla.cjs. Lo que se ve: pruebas/e2e/cobro-en-pantalla.cjs.
export const NOMBRE = "cobroEnPantalla";
const A = "apps/web/app/", C = "apps/web/lib/como-se-pago.ts";
// Pantalla → cuántas veces lo escribe y por qué ahí es verdad.
const PROPIAS = {
  [`${A}(app)/apartado/[num]/ApartadoEstado.tsx`]: [2, "lo pagado en la caja y el plan pagado entero"],
  [`${A}(app)/cita/[num]/Estado.tsx`]: [3, "el depósito en «failed» (pagoDicho) y lo pagado en la consulta"],
  [`${A}(app)/cuenta/citas/Citas.tsx`]: [1, "una cita sin depósito que nadie contestó"],
  [`${A}(app)/eventos/Despues.tsx`]: [1, "un boleto que ya se tiene"],
  [`${A}(app)/fiesta/[num]/FiestaEstado.tsx`]: [1, "solo con cobradoVisto y lo que queda"],
  [`${A}(app)/mandao/Mandao.tsx`]: [2, "según haya o no cobro hecho (s.pagado)"],
  [`${A}(app)/pedido/[num]/Pedido.tsx`]: [2, "según el estado del cobro, en la misma línea"],
  [`${A}(app)/pedido/[num]/ayuda/Ayuda.tsx`]: [1, "lo pagado al recibir o en el local"],
  [`${A}(app)/puesto/apartado/[num]/Apartado.tsx`]: [4, "un puesto no cobra en la app"],
  [`${A}(app)/renta/[num]/RentaEstado.tsx`]: [3, "los días tarde, según su propio cobro (lateSt)"],
  [`${A}panel/Encargos.tsx`]: [1, "solo con cobro «cobrado»"],
  [`${A}envio/[token]/EnvioLink.tsx`]: [2, "el enlace de quien recibe: esa persona no paga"],
  [`${A}panel/Patrocinio.tsx`]: [1, "un anuncio pagado al comprarlo"],
  [`${A}panel/PatrocinioEvento.tsx`]: [1, "un anuncio pagado al comprarlo"],
  [`${A}panel/Pedidos.tsx`]: [1, "«no se cobraron», solo con el cobro en «failed»"],
  [`${A}panel/Rentas.tsx`]: [1, "los días tarde ya cobrados (lateC)"],
  [`${A}(app)/pastel/p/[id]/PedidoPrecio.tsx`]: [4, "un pedido de precio sin pagar: todavía no hay ningún cobro"],
  [`${A}panel/envios-bloques.ts`]: [3, "un envío que nadie tomó"],
};
const DICE = /(?<!\p{L})(?:Pagaste|(?:Ya )?[Ss]e cobraron|[Nn]o se te cobró)(?!\p{L})/gu;
export function cobroEnPantalla({ existsSync, falla, sinComent, archivos }) {
  const G = NOMBRE, t = (f) => sinComent(f).replace(/\s+/g, " "), si = (f, m, ...xs) => { if (!existsSync(f)) return falla(G, f, 0, "falta el archivo"); const s = t(f); if (xs.some((x) => !s.includes(x))) falla(G, f, 0, m); };
  // (1)
  for (const f of archivos.filter((x) => /^apps\/web\/app\/(?!admin\/|diseno|api\/).*\.tsx?$/.test(x) && existsSync(x))) {
    const n = (sinComent(f).match(DICE) ?? []).length, p = PROPIAS[f]?.[0] ?? 0;
    if (n > p) falla(G, f, 0, `escribe a mano si se cobró o no (${n}, puede ${p}): sale de como-se-pago.ts (dicePago, diceVuelta, diceOtraTarjeta)`);
    if (n < p) falla(G, f, 0, `lo escribe ${n} veces y la lista del guardián dice ${p}: baja el número`);
  }
  // (2)
  si(C, "«Pagaste» sale del cobro: con el banco callado, una parte o nada cobrado se dice eso", 'cobrado > 0 ? (falta > 0 ? "parte" : "cobrado") : muerta ? "no_cobrado" : falta > 0 ? "sin_saber" : "nada"',
    'if (q.e === "no_cobrado") return', 'if (q.e === "sin_saber") return', 'if (q.e === "parte") return', `'pend', coalesce(sum(coalesce(p.held_cents, p.amount_cents)) filter (where p.status = 'held'), 0)::int`, "yaCobrado > 0 ?");
  si(`${A}(app)/viaje/[num]/ViajeEstado.tsx`, "el viaje terminado y la caja entregada dicen el pago con dicePago", "dicePago(quedoPago(x.pago), E2)", 'E2("LLEGASTE", "YOU ARRIVED"), cuando, (!x.tot && x.k !== "cotiza" ? E2("Fue gratis: no pagaste nada.", "It was free: you paid nothing.") : cobroL || conNegocio)');
  si(`${A}(app)/apartado/[num]/ApartadoEstado.tsx`, "el envío de tienda dice el pago con dicePago, y nunca «Pagas en la caja»", "quedoCobro(x.cobro)", '`Arrives in ${x.dias} days`), cobroL("cobraron")]', "enLinea = x.pagado || x.ship;");
  si(`${A}(app)/mercado/[num]/MercadoEstado.tsx`, "el mercado dice el pago con dicePago, y lo retenido de más no es algo por cobrar", "quedoCobro({ cob: t.cobrado, pend: t.retenido, nunca: t.noSale ? 1 : 0 }, t.real)", 'quedo.e !== "cobrado" ? dicePago(quedo, E2)');
  // (3)
  si(C, "aceptado y sin cobrar no es «retenido»", 'if (dicho === "held") return ["confirmed", "done"].includes(op) ? E2("cobro sin confirmar", "charge not confirmed")', 'dicho === "failed" ? E2("no se cobró", "not charged")');
  for (const [f, x] of [["ViajesPanel", "rotuloPago(x.st, x.dicho, E2)"], ["FiestasReservas", "rotuloPago(x.st, x.dicho, E2)"], ["NocheReservas", "rotuloPago(x.st, x.dicho, E2)"], ["EventoPrivado", "rotuloPago(x.st, x.dicho, E2)"], ["Inscripciones", "rotuloPago(x.estado, x.dicho, E2, true)"]]) {
    const p = `${A}panel/${f}.tsx`; si(p, "el panel dice el cobro con rotuloPago", x);
    if (existsSync(p) && /=== "held" \? E2\("retenid[oa]", "held"\)/.test(t(p))) falla(G, p, 0, "el panel dice el cobro con rotuloPago, no con su propia lista"); }
  for (const [f, x] of [["(app)/viaje/[num]/ViajeEstado", "rotuloPago(x.status, st, E2)"], ["(app)/fiesta/[num]/FiestaEstado", "rotuloPago(x.status, x.pago.st, E2)"], ["(app)/noche/[num]/NocheEstado", "rotuloPago(x.status, x.pago.st, E2)"], ["(app)/insc/[num]/InscEstado", "rotuloPago(x.estado, x.pago, E2, true)"]]) si(`${A}${f}.tsx`, "la página dice el cobro con rotuloPago", x);
  for (const [f, x] of [["viajes", "dicho: pagoDicho(o.status, o.pay, o.codigo ?? null)"], ["fiestas-reservas", "pago: { st: pagoDicho(o.status, o.pst, o.codigo)"], ["noche-reservas", "pago: { st: pagoDicho(o.status, o.pst, o.codigo)"], ["inscripciones", "pago: pagoDicho(o.status, o.pay, o.codigo)"], ["evento-privado", "pago: { st: pagoDicho(o.status, o.pst, o.codigo)"]]) si(`apps/web/lib/${f}.ts`, "el servidor manda el pago dicho (pagoDicho)", x);
  // (4)
  si(`${A}(app)/pago/OtraTarjeta.tsx`, "«Elige otra tarjeta» dice lo que ya se cobró", "dice={diceOtraTarjeta(monto, cobrado, E2)}");
  si(`${A}(app)/pago/OtraTarjeta.tsx`, "«Elige otra tarjeta» dice lo que ya se cobró", 'text-ink/70">{diceOtraTarjeta(monto, cobrado, E2)}</p>');
  si(`${A}(app)/mercado/[num]/page.tsx`, "«Elige otra tarjeta» dice lo que ya se cobró", "cobrado={v.t.cobrado}"); si(`${A}(app)/apartado/[num]/page.tsx`, "«Elige otra tarjeta» dice lo que ya se cobró", "cobrado={x.cobro.cob}");
  // (5) La tarjeta cayó antes de cobrar: no se promete cobrar al enviar ni al aprobar, y solo a quien puede cancelar o soltar se le manda a hacerlo.
  si(`${A}(app)/mercado/[num]/MercadoEstado.tsx`, "con la tarjeta caída no se promete el cobro", 'sinCobro ? diceEligeOtra(E2) : E2("Revísalo. Se cobra cuando digas que está bien."', "pesado && !v.local && !sinCobro && !t.cobrado");
  si(`${A}(app)/apartado/[num]/ApartadoEstado.tsx`, "con la tarjeta caída no se promete el cobro", '"no_cobrado" ? ["card",', '|| quedo.e === "no_cobrado" ? sinCobrarL : E2("TOTAL · SE COBRA AL ENVIARLO"');
  if ((t(`${A}(app)/apartado/[num]/ApartadoEstado.tsx`).match(/diceEligeOtra\(E2, otraTarjeta\)/g) ?? []).length !== 4) falla(G, `${A}(app)/apartado/[num]/ApartadoEstado.tsx`, 0, "«elige otra arriba» solo si la página enseña dónde elegirla");
  si(`${A}(app)/apartado/[num]/page.tsx`, "«elige otra arriba» solo si la página enseña dónde elegirla", "<ApartadoEstado otraTarjeta={falta > 0}");
  si(`${A}panel/MercadoPanel.tsx`, "con la tarjeta caída el peso de más no se compara con lo retenido", ": x.sinCobro ? x.noMas ? E2(`Sin su OK para pagar más");
  si(`${A}panel/Apartados.tsx`, "el envío que ya salió o sin tarjeta no dice «se cobra al enviarlo»", "sinCobrar(c, x) ? `${money(x.retenido ?? x.tot)}", 'if (x.etapa !== "on_the_way" && x.sinCobro) {', 'oAvisa(c, "suelta el apartado")', 'oAvisa(c, "cancela el plan")');
  si(`${A}panel/MercadoPanel.tsx`, "solo a quien puede cancelar se le manda a cancelar", 'puedeCerrar(c) ? E2("Si no la pone, cancela el pedido."', "if (!enTienda && puedeCerrar(c) && x.tiendaNo");
  si("apps/web/lib/mercado.ts", "con la tarjeta caída no se recuerda que apruebe", "p.status = 'held' and p.failure_code in ${CAPTURA_TERMINAL_SQL})");
}
