"use client";
/* Lo que vendes › Tu herramienta de Mercados («Balanza y pedidos») y de Tiendas («Tallas y apartados»).
   Diseño: Panel v2 · dash2-cat.js (TOOLS NEG-MERC / NEG-TIENDA, blocksD); plan fase4-mercados-tiendas.md §6. Cada toque se
   guarda en el servidor (acciones-retail.ts) y la página y Buscar lo dicen al momento. Cupo por franja, «si algo no hay» y los
   números del layaway son huecos del diseño (#3, #6) compuestos con las mismas piezas (REVISION). */
import { FORMA_NOTA_PANEL } from "@/lib/formas-lugar-comun";
import { pasoSrv } from "@tolatino/ui";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { resumenRetail, type HerrMerc, type HerrTienda } from "@/lib/retail-comun";
import { mercAgotado, mercGuardar, mercPrecioLb, tallaExistencia, tiendaGuardar, type MercIn, type TiendaIn } from "./acciones-retail";
import type { Ctx, Sec } from "./Panel";
import { mayoreoHerramienta } from "./Mayoreo";

import { usd } from "@/lib/dinero-comun";
const lock = (t: string, s: string): Fila => ({ icon: "lock", ibg: "rgba(11,14,18,.06)", ifg: "var(--tl-ink)", t, s, compact: true });

/* La fila de Lo que vendes. */
export function filaHerramientaRetail(c: Ctx): Fila | null {
  const h = c.ret, { E2 } = c;
  if (!h) return null;
  return { icon: h.rubro === "merc" ? "scale" : "bag", t: h.rubro === "merc" ? E2("Balanza y pedidos", "Scale and orders") : E2("Tallas y apartados", "Sizes and holds"),
    s: resumenRetail(h, c.es), tag: E2("TU HERRAMIENTA", "YOUR TOOL"), tone: "action", chev: true, onClick: () => c.go("mod", "herramienta") };
}

export function herramientaRetailBloques(c: Ctx): Sec {
  const h = c.ret!, { E2 } = c;
  const head: Bloque = { type: "head", eye: E2("LO QUE VENDES · TU HERRAMIENTA", "WHAT YOU SELL · YOUR TOOL"), onBack: () => c.go("mod"),
    t: h.rubro === "merc" ? E2("Balanza y pedidos", "Scale and orders") : E2("Tallas y apartados", "Sizes and holds"),
    s: h.rubro === "merc" ? E2("Lo que va por peso se cobra por su peso real, con foto de la balanza. Aquí pones el precio por libra y lo que se acabó hoy.", "What goes by weight is charged at its real weight, with a photo of the scale. Set the price per pound and what ran out today.")
      : E2("Cuántas quedan de cada talla y cuánto tiempo guardas un apartado. Una talla en 0 no se puede apartar.", "How many are left in each size and how long you hold an item. A size at 0 cannot be held.") };
  // P-3 · Un mayorista ve primero lo suyo: vender por caja.
  if (h.rubro === "merc") { const may = mayoreoHerramienta(c), [, ...resto] = merc(c, h, head);
    const hm: Bloque = may.length && head.type === "head" ? { ...head, t: c.E2("Mayoreo y pedidos", "Wholesale and orders"), s: c.E2("Qué vendes por caja, tu pedido mínimo, cómo te pagan y cómo entregas.", "What you sell by the case, your minimum, how you get paid and how you hand off.") } : head;
    return { blocks: [hm, ...may, ...resto], ed: null }; }
  return { blocks: tienda(c, h, head), ed: null };
}

function merc(c: Ctx, S: HerrMerc, head: Bloque): (Bloque | null)[] {
  const { E2, es } = c, cols2 = c.desk ? "repeat(2,minmax(0,1fr))" : undefined, nm = (x: { es: string; en: string }) => (es ? x.es : x.en || x.es);
  const ok = E2("Guardado · tu página ya lo dice.", "Saved · your page says so now.");
  const save = (p: MercIn) => c.run(() => mercGuardar(c.d.id, p), ok);
  return [head,
    { type: "rows", k: E2("CÓMO ENTREGAS", "HOW YOU HAND OFF"), items: [
      { icon: "bag", t: E2("Recoger", "Pickup"), tgOn: S.pk, onTg: () => { if (S.pk && !S.env) { c.toast(E2("Deja al menos una forma.", "Keep at least one.")); return; } save({ pk: !S.pk }); } },
      { icon: "truck", t: E2("Envío a casa", "Home delivery"), tgOn: S.env, onTg: () => { if (S.env && !S.pk) { c.toast(E2("Deja al menos una forma.", "Keep at least one.")); return; } save({ env: !S.env }); } }] },
    S.env ? pasoSrv({ t: E2("Costo del envío", "Delivery fee"), s: E2("Lo que paga el cliente por llevárselo a su casa.", "What the customer pays to have it brought home."),
      n: S.fee, fmt: (n) => n ? usd(n) : E2("Gratis", "Free"), sig: (n, d) => d < 0 ? Math.max(0, n - 50) : Math.min(5000, n + 50), save: (n) => save({ fee: n }) }) : null,
    S.env ? pasoSrv({ t: E2("Pedido mínimo para envío", "Delivery minimum"), s: E2("Para recoger no hay mínimo.", "No minimum for pickup."),
      n: S.min, fmt: (n) => n ? usd(n) : E2("Sin mínimo", "No minimum"), sig: (n, d) => d < 0 ? Math.max(0, n - 500) : Math.min(50000, n + 500), save: (n) => save({ min: n }) }) : null,
    // Hueco #3: cuántos pedidos caben por franja (pickup 30 min, envío 1 h).
    pasoSrv({ t: E2("Pedidos por franja", "Orders per time slot"), s: E2("Cuántos pedidos preparas a la vez. Una franja llena no se ofrece.", "How many orders you prepare at once. A full slot is not offered."),
      n: S.cap, fmt: String, sig: (n, d) => d < 0 ? Math.max(1, n - 1) : Math.min(30, n + 1), save: (n) => save({ cap: n }) }),
    { type: "chips", k: E2("SI ALGO NO HAY · LO QUE SALE MARCADO AL PEDIR", "IF SOMETHING IS OUT · THE DEFAULT AT CHECKOUT"), items: ([["call", E2("Llamar al cliente", "Call the customer")], ["similar", E2("Uno parecido, con su OK", "A similar one, with their OK")], ["no", E2("Quitarlo", "Remove it")]] as const)
      .map(([k, l]) => ({ l, v: S.sub === k ? "selected" : "filter", onClick: () => save({ sub: k }) })) },
    { type: "rows", k: E2("CÓMO TE PAGAN EN LA TIENDA", "HOW YOU GET PAID IN STORE"), items: [
      { icon: "card", t: "EBT / SNAP", s: E2("Solo comida que no está caliente. Se paga en tu caja: la app no cobra EBT. No cubre alcohol, tabaco, limpieza ni mascotas.", "Only food that is not hot. Paid at your register: the app does not take EBT. Does not cover alcohol, tobacco, cleaning items or pet food."), tgOn: S.ebt, onTg: () => save({ ebt: !S.ebt }) },
      { icon: "dollar", t: E2("Efectivo", "Cash"), tgOn: S.cash, onTg: () => save({ cash: !S.cash }) }] },
    { type: "rows", items: [{ icon: "scale", t: E2("Balanza de frente al cliente", "Scale facing the customer"), s: E2("Enciéndelo solo si en tu tienda el cliente ve la balanza. Sale «Pesan delante de ti» en tu página y en Buscar.", "Turn it on only if customers can see the scale in your store. Shows “Weighed in front of you” on your page and in Search."), tgOn: S.pesa, onTg: () => save({ pesa: !S.pesa }) }] },
    ...S.prods.filter((p) => p.peso).map((p): Bloque => pasoSrv({ t: nm(p.name), s: E2("Por libra · se cobra lo que pesa", "Per pound · charged by real weight"),
      n: p.price, fmt: (n) => `${usd(n)}/lb`, sig: (n, d) => d < 0 ? Math.max(10, n - 10) : n + 10, save: (n) => c.run(() => mercPrecioLb(c.d.id, p.id, n), ok) })),
    S.prods.length ? { type: "rows", k: E2("SE ACABÓ HOY · TOCA PARA QUITAR DE LA APP", "RAN OUT TODAY · TAP TO HIDE IN THE APP"), cols: cols2, items: S.prods.map((p): Fila => ({ key: p.id, icon: p.peso ? "scale" : "cart", t: nm(p.name), s: `${usd(p.price)}${p.peso ? "/lb" : ""}`,
      tag: p.ago ? E2("AGOTADO HOY", "SOLD OUT TODAY") : null, tone: "danger", tgOn: !p.ago, onTg: () => c.run(() => mercAgotado(c.d.id, p.id, !p.ago), p.ago ? E2("Vuelve a salir en tu página.", "It shows on your page again.") : E2("Agotado hoy · mañana vuelve solo.", "Sold out today · back tomorrow by itself.")), compact: true })) }
      : { type: "note", tone: "info", t: E2("Cuando agregues productos en Productos, salen aquí para marcar lo que se acabó.", "When you add products under Products, they show here to mark what ran out.") },
    { type: "rows", k: E2("REGLAS · NO SE APAGAN", "RULES · ALWAYS ON"), cols: cols2, items: [lock(E2("Se pesa con foto", "Weighed with a photo"), E2("El cliente ve la foto de la balanza antes de pagar.", "The customer sees the scale photo before paying.")),
      lock(E2("Se cobra el peso real", "Real weight is charged"), E2("Se retiene el estimado + 10 % y se libera el resto.", "The estimate + 10% is held and the rest released.")), lock(E2("Sustituir solo con su OK", "Substitute only with their OK"), E2("Sin OK, no se cobra.", "Without OK, it is not charged."))] },
  ];
}

function tienda(c: Ctx, S: HerrTienda, head: Bloque): (Bloque | null)[] {
  const { E2, es } = c, cols2 = c.desk ? "repeat(2,minmax(0,1fr))" : undefined, nm = (x: { es: string; en: string }) => (es ? x.es : x.en || x.es);
  const ok = E2("Guardado · tu página ya lo dice.", "Saved · your page says so now.");
  const save = (p: TiendaIn) => c.run(() => tiendaGuardar(c.d.id, p), ok);
  const out: (Bloque | null)[] = [head,
    { type: "chips", k: E2("GUARDAS UN APARTADO", "YOU HOLD AN ITEM FOR"), items: ([24, 48, 72] as const).map((h) => ({ l: `${h} h`, v: S.hold === h ? "selected" : "filter", onClick: () => save({ hold: h }) })) },
    { type: "rows", items: [{ icon: "calendar", t: E2("Layaway · pagos para apartar", "Layaway · pay over time"), s: E2("El cliente abona y se lo lleva al terminar de pagar.", "The customer pays in parts and takes it when paid off."), tgOn: S.lay, onTg: () => save({ lay: !S.lay }) }] },
  ];
  if (c.d.cerradas?.includes("apartado_abonos")) out.push({ type: "note", tone: "warn", icon: "info", t: E2(FORMA_NOTA_PANEL.apartado_abonos.es, FORMA_NOTA_PANEL.apartado_abonos.en) });
  // Hueco #6: los números del layaway (salen por escrito en el acuerdo que acepta el cliente).
  if (S.lay) out.push(
    pasoSrv({ t: E2("Abono para apartar", "Down payment"), s: E2("Lo que paga hoy para guardarlo.", "What they pay today to hold it."), n: S.down, fmt: (n) => `${n} %`, sig: (n, d) => d < 0 ? Math.max(10, n - 5) : Math.min(50, n + 5), save: (n) => save({ down: n }) }),
    pasoSrv({ t: E2("Pagos", "Payments"), s: E2("En cuántos pagos se reparte el resto.", "How many payments the rest is split into."), n: S.pagos, fmt: String, sig: (n, d) => d < 0 ? Math.max(2, n - 1) : Math.min(6, n + 1), save: (n) => save({ pagos: n }) }),
    { type: "chips", k: E2("CADA CUÁNTO", "HOW OFTEN"), items: ([7, 14, 30] as const).map((d) => ({ l: E2(`Cada ${d} días`, `Every ${d} days`), v: S.cada === d ? "selected" : "filter", onClick: () => save({ cada: d }) })) },
    pasoSrv({ t: E2("Cargo si no termina de pagar", "Fee if they do not finish"), s: E2("Se dice por escrito antes de aceptar. Lo demás se devuelve.", "Stated in writing before accepting. The rest is refunded."), n: S.cargo, fmt: (n) => `${n} %`, sig: (n, d) => d < 0 ? Math.max(0, n - 1) : Math.min(10, n + 1), save: (n) => save({ cargo: n }) }));
  out.push(
    pasoSrv({ t: E2("Cambios con el recibo", "Exchanges with receipt"), s: E2("0 = no acepta cambios. Sale en tu página.", "0 = no exchanges. Shows on your page."),
      n: S.dev, fmt: (n) => n ? E2(`${n} días`, `${n} days`) : E2("No", "No"), sig: (n, d) => d < 0 ? Math.max(0, n - 7) : Math.min(90, n + 7), save: (n) => save({ dev: n }) }),
    // S8 · Un encargo cobrado o un plan terminado que nadie recoge.
    { type: "chips", k: E2("LO YA PAGADO LO GUARDAS", "YOU KEEP PAID ITEMS FOR"), items: ([15, 30, 60, 90] as const).map((d) => ({ l: E2(`${d} días`, `${d} days`), v: S.guarda === d ? "selected" : "filter", onClick: () => c.run(() => tiendaGuardar(c.d.id, { guarda: d }), E2("Guardado. A quien ya pagó le valen los días de antes.", "Saved. Those who already paid keep the days they had.")) })) },
    { type: "note", tone: "info", icon: "clock", t: E2("Un encargo cobrado o un plan terminado que nadie recoge. Le avisamos al cliente; si pasan tus días, el equipo de To'Latino lo decide contigo.", "A charged special order or a finished layaway nobody picks up. We remind the customer; after your days, the To'Latino team decides with you.") },
    { type: "rows", k: E2("PAGO", "PAYMENT"), items: [{ icon: "dollar", t: E2("Aceptas efectivo", "You take cash"), s: E2("La tarjeta siempre se acepta.", "Cards are always accepted."), tgOn: S.cash, onTg: () => save({ cash: !S.cash }) }] },
    // P-1 · Pagar en línea lo que se recoge: se retiene al apartar y se cobra al entregar. Si algo falta, se dice qué.
    { type: "rows", k: E2("PAGO EN LÍNEA", "ONLINE PAYMENT"), items: [{ icon: "card", t: E2("Cobrar en línea lo que recogen", "Charge pickup orders online"), s: S.payPickupFalta === "ciudad" ? E2("Todavía no está en tu ciudad.", "Not in your city yet.") : S.payPickupFalta === "tarjeta" ? E2("Primero enciende los pagos con tarjeta en Cobros.", "Turn on card payments in Payments first.") : E2("El cliente puede pagar al apartar. Se cobra cuando lo entregas, con su código.", "Customers can pay when holding. Charged when you hand it over, with their code."), tgOn: S.payPickup, onTg: () => save({ payPickup: !S.payPickup }) }] },
    // Envío por correo (MD DeliverySettings «solo Tienda»): se paga con tarjeta; sin tarjeta, solo se recoge en la tienda.
    { type: "rows", k: E2("ENVÍO POR CORREO", "SHIPPING BY MAIL"), items: [{ icon: "truck", t: E2("Envías por correo", "You ship by mail"), s: E2("El cliente lo paga con tarjeta al apartar. Sin tarjeta, lo recoge en la tienda.", "The customer pays it by card when holding. Without a card, they pick it up in store."), tgOn: S.ship, onTg: () => save({ ship: !S.ship }) }] });
  if (S.ship) out.push(
    pasoSrv({ t: E2("Costo del envío", "Shipping fee"), s: E2("Lo que paga el cliente por el correo.", "What the customer pays for shipping."), n: S.shipFee, fmt: (n) => n ? usd(n) : E2("Gratis", "Free"), sig: (n, d) => d < 0 ? Math.max(0, n - 100) : Math.min(20000, n + 100), save: (n) => save({ shipFee: n }) }),
    pasoSrv({ t: E2("Envío gratis desde", "Free shipping over"), s: E2("0 = nunca es gratis.", "0 = never free."), n: S.shipFree, fmt: (n) => n ? usd(n) : E2("Nunca", "Never"), sig: (n, d) => d < 0 ? Math.max(0, n - 500) : Math.min(500000, n + 500), save: (n) => save({ shipFree: n }) }),
    { type: "chips", k: E2("LLEGA EN", "ARRIVES IN"), items: (["1-2", "3-5", "5-7"] as const).map((d) => ({ l: E2(`${d.replace("-", "–")} días`, `${d.replace("-", "–")} days`), v: S.shipDays === d ? "selected" : "filter", onClick: () => save({ shipDays: d }) })) });
  for (const it of S.inv) {
    out.push({ type: "group", k: nm(it.name).toUpperCase() });
    // GUARDIAN-OK pasoQueSuma: cada toque es UN movimiento de ±1 que el servidor suma de forma atómica (tallaExistencia: stock_left + delta), no un valor: N toques suman N.
    for (const t of it.tallas) out.push({ type: "step", t: `${nm(it.label)} ${t.label}`, s: t.stock ? E2("Se puede apartar", "Can be held") : E2("Agotada · no se aparta", "Sold out · cannot be held"), v: String(t.stock),
      onM: () => (t.stock ? c.run(() => tallaExistencia(c.d.id, t.id, -1), E2("Guardado.", "Saved.")) : undefined), onP: () => c.run(() => tallaExistencia(c.d.id, t.id, 1), E2("Guardado.", "Saved.")) });
  }
  if (!S.inv.length) out.push({ type: "note", tone: "info", t: E2("Cuando un producto tenga tallas en Productos, sale aquí para decir cuántas quedan.", "When a product has sizes under Products, it shows here to say how many are left.") });
  out.push({ type: "rows", k: E2("REGLAS · NO SE APAGAN", "RULES · ALWAYS ON"), cols: cols2, items: [lock(E2("El mismo precio en la app y en la caja", "Same price in the app and at the register"), E2("El impuesto se suma si el artículo lo lleva. Nada más.", "Tax is added if the item is taxable. Nothing else.")),
    S.payPickup && S.payPickupPuede ? lock(E2("Pagado en línea se cobra al entregar", "Paid online is charged at handover"), E2("Pide su código de 4 cifras. En la caja, como siempre.", "Ask for the 4-digit code. At the register, as usual.")) : lock(E2("Hoy no se cobra el apartado", "Holding is free today"), E2("Pagas al recoger, en la caja.", "You pay at pickup, at the register."))] });
  return out;
}
