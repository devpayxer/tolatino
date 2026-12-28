"use client";
/* Apartados en el panel (4f-3; el diseño no trae esta pantalla del panel: hueco #5 del plan, compuesta con sus bloques).
   Hoy: los que esperan que confirmes (arriba), los que tienes guardados y los recogidos de hoy. El detalle: lo que apartó,
   cuándo pasa y «Lo tengo · guárdalo», «Falta uno» (eliges cuál), «Falta esa talla» (ofreces la de al lado al mismo precio),
   «No lo tengo» y, guardado, «Lo recogió» (P-1: pagado en línea pide el código o la identificación). Las horas que guardas salen de Tu herramienta (Tiendas: 24/48/72).
   P-2 · Un encargo con fecha (x.encargo) tiene su propio detalle: confirmar (se cobra todo ahora), preparar desde su día, listo, entregar con código o
   identificación sin volver a cobrar, y cancelar devolviendo (dueño, «todo el panel» o «Cobros»). Se mira antes que «en la caja»; la fecha manda. */
import { ayudaCita } from "./Citas";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { ApartadoFila } from "@/lib/apartados";
import { apartadoAccionPanel, apartadoNoEntregado } from "./acciones-apartados";
import { oAvisa, segunCobros, tieneCobros } from "./cobros-permiso";
import { avisoTarde, noEntregaBloques } from "./NoEntrega";
import { soltarBloques } from "./SoltarApartado";
import { NO_ENTREGA_L } from "@/lib/encargo-no-entregado-comun";
import type { Ctx, Editor } from "./Panel";
import type { ApartadoPanelVista } from "@/lib/apartados";
import { avisoSinPersonal, fotosPersonal, textosPersonal } from "./Encargos";
import { diaTexto } from "@/lib/encargos-comun";
import { comoSePago, rotuloPago, type Cobro } from "@/lib/como-se-pago";
import { MOTIVOS_CX_NEG, MOTIVO_CX_NEG_L, OTRO_MAX, type MotivoCxNeg } from "@/lib/pedido-cancelar-comun";
import { textoPanelCancelar, contar, sinDevoluciones } from "@/lib/devolucion-cancelar";

type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
import { usd as money } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cabezaDe } from "./con-nombre";
const MES = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const DIA = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("dom", "Sun"), E2("lun", "Mon"), E2("mar", "Tue"), E2("mié", "Wed"), E2("jue", "Thu"), E2("vie", "Fri"), E2("sáb", "Sat")]; };
const hL = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`; };

function cuando(es: boolean, f: string, m: number) { const d = new Date(`${f}T12:00:00Z`); return `${es ? `${DIA(es)[d.getUTCDay()]} ${d.getUTCDate()} ${MES(es)[d.getUTCMonth()]}` : `${DIA(es)[d.getUTCDay()]} ${MES(es)[d.getUTCMonth()]} ${d.getUTCDate()}`} · ${hL(m)}`; }

/* A-2 · Lo pagado en línea se dice según el cobro, nunca según lo que se eligió al apartar (details.como): retenido, cobrado, devuelto, soltado o sin cobro. */
const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const SIN_SEGUIR = ["declined", "expired", "cancelled"];
/* Sin cobrar: con un «no» del banco (también por confirmar), que no se cobró; ya enviado o entregado y sin respuesta, que no está confirmado. Lo demás, undefined. */
const sinCobrar = (c: Ctx, x: { st: string; ship: boolean; etapa?: string | null; cobro: Cobro }) => (x.cobro.cob > 0 || SIN_SEGUIR.includes(x.st) ? undefined
  : (x.cobro.nunca ?? 0) > 0 ? rotuloPago("confirmed", "failed", c.E2) : (x.cobro.pend ?? 0) > 0 && (x.st === "done" || x.etapa === "on_the_way") ? rotuloPago("confirmed", "held", c.E2) : undefined);
function dineroApartado(c: Ctx, x: { st: string; ship: boolean; etapa?: string | null; cobro: Cobro }): string {
  const { E2 } = c, k = x.cobro, muerto = SIN_SEGUIR.includes(x.st);
  if (!tieneCobros(c)) return E2("se paga en la app", "paid in the app"); // S-148 · cómo se paga, no cómo va el cobro
  if (muerto && !k.cob) return E2("no se cobró", "not charged"); // lo que no siguió y no se cobró, como lo dice la página del apartado
  if (!muerto && k.cob > 0 && !k.dev && !k.camino) return E2("pagado en línea", "paid online");
  const sin = sinCobrar(c, x); if (sin) return sin;
  if (!muerto && x.st !== "done" && !k.cob && k.ret > 0) return E2("pago retenido", "payment held");
  return (comoSePago({ c: k, pm: "app", en: muerto ? "cerrado" : x.st === "done" ? "hecho" : "vivo", delivery: x.ship }, E2) ?? "").toLowerCase();
}

/* Lo que volvió (o va de vuelta) se dice junto a «cobrado en línea»: nunca el cobro solo. */
const vuelta = (c: Ctx, x: { st: string; ship: boolean; cobro: Cobro }) => (x.cobro.dev > 0 || x.cobro.camino > 0 ? ` · ${dineroApartado(c, x)}` : "");

export function hoyApartados(c: Ctx): Bloque[] {
  const { E2, es } = c, L = c.citas?.apartados ?? [];
  if (!L.length) return [];
  const pend = L.filter((x) => x.st === "pending").length;
  return [{ type: "rows", k: `${E2("APARTADOS", "HOLDS")}${pend ? ` · ${pend} ${E2("POR CONFIRMAR", "TO CONFIRM")}` : ""}`, items: L.map((x: ApartadoFila): Fila => ({
    key: x.numero, icon: "bag", t: `${x.cliente} · ${x.n} ${x.n === 1 ? E2("artículo", "item") : E2("artículos", "items")} · ${money(x.tot)}`, s: `#${x.numero} · ${x.pagado ? `${dineroApartado(c, x)} · ` : x.caja ? `${E2("cóbralo en caja", "collect at the register")} · ` : ""}${x.encargo ? `${E2("encargo para el ", "order for ")}${es ? diaTexto(x.encargo).es : diaTexto(x.encargo).en} · ${hL(x.hora)}` : x.ship ? E2("envío a su casa", "ship to home") : !x.dia ? E2("plan de pagos", "layaway") : `${E2("pasa el ", "comes ")}${cuando(es, x.dia, x.hora)}`}`,
    tag: x.encargo ? (x.st === "done" ? E2("ENTREGADO", "HANDED OVER") : E2("ENCARGO", "SPECIAL ORDER")) : x.plan && x.st === "confirmed" ? (x.plan === "late" ? E2("PLAN · ATRASADO", "PLAN · LATE") : x.plan === "paid" ? segunCobros(c, E2("PAGADO · POR RECOGER", "PAID · TO PICK UP"), E2("POR RECOGER", "TO PICK UP")) : E2("EN PLAN", "ON LAYAWAY")) : x.st === "pending" ? E2("CONFIRMA QUE LO TIENES", "CONFIRM STOCK") : x.st === "change_proposed" ? E2("ESPERA AL CLIENTE", "AWAITING CLIENT") : x.ship ? (x.st === "confirmed" ? (x.etapa === "on_the_way" ? E2("EN CAMINO", "SHIPPED") : E2("POR ENVIAR", "TO SHIP")) : E2("ENTREGADO", "DELIVERED")) : x.st === "confirmed" ? (x.caja ? E2("COBRAR EN CAJA", "COLLECT AT REGISTER") : x.pagado && sinCobrar(c, x) ? sinCobrar(c, x)!.toUpperCase() : x.pagado && x.cobro.ret > 0 ? E2("PAGO RETENIDO", "PAYMENT HELD") : x.pagado && x.cobro.cob > 0 ? dineroApartado(c, x).toUpperCase() : E2("GUARDADO", "HELD")) : E2("RECOGIDO", "PICKED UP"),
    tone: x.st === "pending" ? "action" : x.st === "confirmed" ? "signal" : "neutral", chev: true, onClick: () => c.det(`apt:${x.numero}`) })) }];
}

export function apartadoDetalle(c: Ctx): Sec {
  const { E2, es } = c, x = c.citas?.aptDet;
  if (!x) return { blocks: [{ type: "head", t: E2("Apartado no encontrado", "Hold not found"), onBack: c.closeDet }, { type: "empty", icon: "bag", t: E2("Ese apartado no existe", "That hold does not exist"), s: E2("Puede ser de otro negocio.", "It may belong to another business.") }], ed: null };
  if (x.encargo) return encargoDetalle(c, x);
  const nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), nombre = x.cliente.split(" ")[0];
  const stL = { pending: E2("POR CONFIRMAR", "TO CONFIRM"), change_proposed: E2("FALTA ALGO · ESPERA AL CLIENTE", "ITEM MISSING · AWAITING CLIENT"), confirmed: E2("GUARDADO", "HELD"), declined: E2("NO LO TENÍAS", "NOT IN STOCK"), expired: E2("VENCIÓ", "EXPIRED"), cancelled: E2("CANCELADO", "CANCELLED"), done: E2("RECOGIDO", "PICKED UP") }[x.st];
  // Lo que no siguió (rechazado, vencido, cancelado) no se cobró: no se dice «pagado en línea».
  const muerto = ["declined", "expired", "cancelled"].includes(x.st);
  const vivas = x.lineas.filter((l) => l.st !== "removed");
  const out: (Bloque | null)[] = [
    cabezaDe(c, x.cliente, x.numero, { type: "head", eye: `${E2("APARTADO", "HOLD")} · ${stL}`, t: `#${x.numero}`, s: `${x.cliente} · ${money(x.tot)} ${x.pagado ? dineroApartado(c, x) : x.plan ? E2("· plan de pagos", "· layaway") : x.ship ? E2("con tarjeta", "by card") : E2("en la caja", "at the register")}`, onBack: c.closeDet }),
    { type: "rows", k: E2("LO QUE APARTÓ", "WHAT THEY HELD"), items: vivas.map((l): Fila => ({ key: l.id, ...(l.foto ? { img: `url("${l.foto}")` } : { imgIni: (l.n.es || "?").slice(0, 1) }), imgW: "44px", t: nm(l.n), s: `${l.item === null ? E2("Pieza · ", "Part · ") : ""}${l.talla ? `${E2("Talla", "Size")} ${l.talla} · ` : ""}× ${l.qty} · ${money(l.precio)}`, r: l.st === "out" ? (l.otra ? `${E2("Ofreciste la ", "Offered ")}${l.otra.label}` : E2("No había", "Out")) : money(l.total), tag: l.st === "out" ? E2("FALTA", "MISSING") : null, tone: "danger", chev: false })) },
    { type: "kv", items: x.ship ? [{ k: E2("CLIENTE", "CLIENT"), v: x.cliente }, { k: E2("ENVÍO A", "SHIP TO"), v: x.to ?? (["pending", "change_proposed"].includes(x.st) ? E2("La dirección se ve al confirmar", "The address shows once you confirm") : "—") }, { k: E2("ENVÍO", "SHIPPING"), v: x.envio ? money(x.envio) : E2("Gratis", "Free") }, { k: E2("PAGO", "PAYMENT"), v: !tieneCobros(c) ? E2("En la app", "In the app") : x.cobro.dev > 0 || x.cobro.camino > 0 ? dineroApartado(c, x) : x.cobrado != null ? `${E2("Cobrado ", "Charged ")}${money(x.cobrado)}` : muerto ? E2("No se cobró nada", "Nothing was charged") : sinCobrar(c, x) ? `${money(x.retenido ?? x.tot)} · ${sinCobrar(c, x)}` : `${E2("Retenido ", "Held ")}${money(x.retenido ?? x.tot)} · ${E2("se cobra al enviarlo", "charged when it ships")}` }]
      // TIE-0 · Un plan no tiene día ni hora, ni se paga en la caja al recogerlo: lo que falta va en sus pagos (abajo) y lo terminado ya no se cobra.
      : x.plan ? [{ k: E2("CLIENTE", "CLIENT"), v: x.cliente }, { k: E2("CÓMO", "HOW"), v: muerto ? E2("Plan de pagos · no siguió", "Layaway · did not go ahead") : x.st === "done" || x.plan.st === "paid" ? segunCobros(c, E2("Plan de pagos · pagado completo: no se cobra nada al entregarlo", "Layaway · paid in full: nothing to collect at handover"), E2("Plan de pagos · no se cobra nada al entregarlo", "Layaway · nothing to collect at handover")) : E2("Plan de pagos · lo recoge al terminar de pagar", "Layaway · picks it up once fully paid") }]
      : [{ k: E2("CLIENTE", "CLIENT"), v: x.cliente }, { k: E2("PASA", "COMES"), v: cuando(es, x.dia, x.hora) }, { k: E2("CÓMO", "HOW"), v: x.pagado && !tieneCobros(c) ? muerto ? E2("Iba a recoger en la tienda", "Was to pick up in store") : E2("Recoge en la tienda · se paga en la app", "Picks up in store · paid in the app") : x.pagado ? muerto && !x.cobro.cob ? E2("Iba a recoger en la tienda · No se cobró nada", "Was to pick up in store · Nothing was charged") : `${muerto ? E2("Iba a recoger en la tienda", "Was to pick up in store") : E2("Recoge en la tienda", "Picks up in store")} · ${mayus(dineroApartado(c, x))}`: x.caja && tieneCobros(c) ? E2("Recoge en la tienda · la tarjeta no pasó: paga en la caja", "Picks up in store · card did not go through: pays at the register") : E2("Recoge en la tienda · paga en la caja", "Picks up in store · pays at the register") }] },
    x.imp > 0 ? { type: "kv", items: [{ k: E2("IMPUESTO (INCLUIDO EN EL TOTAL)", "TAX (INCLUDED IN TOTAL)"), v: money(x.imp) }] } : null,
    x.nota ? { type: "note", tone: "ink", icon: "bubble", t: `«${x.nota}»` } : null,
  ];
  if (x.sinCobro) out.push({ type: "note", tone: "warn", icon: "card", t: x.plan ? !tieneCobros(c) ? E2("El pago no está confirmado: el plan todavía no empieza. Avísale a quien lleva los cobros.", "The payment is not confirmed: the plan has not started yet. Tell whoever handles payments.") : E2(`El abono no se pudo cobrar y el plan no empezó. Le pedimos otra tarjeta a ${nombre}; si no la pone, ${oAvisa(c, "cancela el plan")}.`, `The down payment could not be charged and the plan has not started. We asked ${nombre} for another card; if they do not add one, ${oAvisa(c, "cancel the plan")}.`)
    : !tieneCobros(c) ? x.ship ? E2("El pago no está confirmado: no lo envíes todavía. Avísale a quien lleva los cobros.", "The payment is not confirmed: do not ship it yet. Tell whoever handles payments.") : E2("El pago no está confirmado. Si viene, toca «Lo recogió» y te decimos si hay que cobrarle en la caja.", "The payment is not confirmed. If they come, tap “Picked up” and we tell you whether to charge at the register.")
    : x.ship ? E2(`El cobro no está confirmado: no lo envíes. Le pedimos otra tarjeta a ${nombre}; si no la pone, ${oAvisa(c, "suelta el apartado")}.`, `The payment is not confirmed: do not ship it. We asked ${nombre} for another card; if they do not add it, ${oAvisa(c, "release the hold")}.`)
      : E2(`El cobro no está confirmado. Le pedimos otra tarjeta a ${nombre}; si viene antes, al tocar «Lo recogió» pasa a la caja.`, `The payment is not confirmed. We asked ${nombre} for another card; if they come first, tapping “Picked up” moves it to the register.`) });
  out.push(avisoTarde(c, x.tarde)); // A-1 · arriba, como en Comida y Mercados
  // Lo que se paga en la caja no trae impuesto (lo suma la tienda): se le recuerda a quien cobra, con las palabras que ya leyó el cliente.
  const masImp = x.imp > 0 || x.pagado || x.plan ? ["", ""] : [", más el impuesto si el artículo lo lleva", ", plus tax if the item is taxable"];
  const acc = (a: Parameters<typeof apartadoAccionPanel>[2], ok: string | ((r: { dinero?: { es: string; en: string }; dicho?: { es: string; en: string }; ya?: true }) => string), after?: () => void) => c.run(() => apartadoAccionPanel(c.d.id, x.numero, a), ok, after);
  if (x.st === "pending") {
    const hh = x.faltan; // los minutos que quedan los cuenta el servidor: lo que pinta el navegador al cargar es lo mismo que mandó
    out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Confirma que lo tienes ${hh >= 60 ? `en las próximas ${Math.floor(hh / 60)} h` : `en ${hh} min`}; si no, vence y ${nombre} lo sabe. Las unidades ya están reservadas.`, `Confirm you have it ${hh >= 60 ? `within ${Math.floor(hh / 60)} h` : `within ${hh} min`}; otherwise it expires and ${nombre} is told. The units are already reserved.`) });
    const eligiendo = !!c.ui.aptF && !x.plan, conTalla = x.plan ? [] : vivas.filter((l) => l.talla && l.alt.length), tl = conTalla.find((l) => l.id === c.ui.aptT);
    if (x.plan) out.push({ type: "note", tone: "info", icon: "info", t: !tieneCobros(c) ? E2(`Es un plan con un abono de ${money(x.plan.abono)} y ${x.plan.n} pagos cada ${x.plan.cada} días. Guárdalo mientras paga.`, `It is a layaway with a ${money(x.plan.abono)} down payment and ${x.plan.n} payments every ${x.plan.cada} days. Keep it while they pay.`) : E2(`Es un plan: al confirmar se cobra el abono de ${money(x.plan.abono)} y empieza el calendario (${x.plan.n} pagos cada ${x.plan.cada} días). Guárdalo mientras paga.`, `It is a layaway: confirming charges the ${money(x.plan.abono)} down payment and starts the schedule (${x.plan.n} payments every ${x.plan.cada} days). Keep it while they pay.`) });
    if (c.ui.aptT === "?" || tl) {
      // «Falta esa talla»: primero qué artículo (si hay varios) y luego qué talla ofreces; el cliente decide.
      if (!tl) out.push({ type: "rows", k: E2("¿QUÉ TALLA FALTA?", "WHICH SIZE IS OUT?"), items: conTalla.map((l): Fila => ({ key: `t${l.id}`, icon: "warning", t: `${nm(l.n)} · ${l.talla}`, s: `× ${l.qty}`, chev: true, onClick: () => c.setUi({ aptT: l.id }) })) });
      else out.push({ type: "rows", k: `${E2("OFRECER OTRA TALLA · ", "OFFER ANOTHER SIZE · ")}${nm(tl.n).toUpperCase()}`, items: tl.alt.map((v): Fila => ({ key: `v${v.id}`, icon: "bag", t: `${E2("Talla", "Size")} ${v.label}`, s: `${E2("Quedan ", "")}${v.quedan}${E2("", " left")} · ${E2("mismo precio", "same price")}`, chev: true,
        onClick: () => acc({ que: "talla", linea: tl.id, variante: v.id }, E2(`Listo: ${nombre} decide si quiere la ${v.label}.`, `Done: ${nombre} decides whether to take ${v.label}.`), () => c.setUi({ aptT: null })) })) });
      out.push({ type: "acts", items: [{ l: E2("Volver", "Back"), v: "secondary", icon: "close", off: c.pending, onClick: () => c.setUi({ aptT: null }) }] });
    } else if (!eligiendo) out.push({ type: "acts", items: [
      { l: E2("Lo tengo · guárdalo", "I have it · hold it"), v: "primary", icon: "check", off: c.pending, onClick: () => acc({ que: "tengo" }, E2(`Listo: ${nombre} sabe que se lo guardas ${x.horas} horas.`, `Done: ${nombre} knows you hold it ${x.horas} hours.`)) },
      ...(conTalla.length ? [{ l: E2("Falta esa talla · ofrecer otra", "Size is out · offer another"), v: "secondary" as const, icon: "warning", off: c.pending, onClick: () => c.setUi({ aptT: conTalla.length === 1 ? conTalla[0]!.id : "?" }) }] : []),
      ...(vivas.length > 1 && !x.plan ? [{ l: E2("Falta uno", "One is missing"), v: "secondary" as const, icon: "warning", off: c.pending, onClick: () => c.setUi({ aptF: true }) }] : []),
      { l: E2("No lo tengo", "Not in stock"), v: "secondary", icon: "close", off: c.pending, onClick: () => acc({ que: "no" }, (r) => `${E2(`Listo: ${nombre} sabe que no lo tienes.`, `Done: ${nombre} knows you do not have it.`)}${r.dinero ? nm(r.dinero) : ""}`) }] });
    else {
      out.push({ type: "rows", k: E2("¿QUÉ FALTA?", "WHAT IS MISSING?"), items: vivas.map((l): Fila => ({ key: `f${l.id}`, icon: "warning", t: nm(l.n), s: `× ${l.qty}`, chev: true, onClick: () => acc({ que: "falta", linea: l.id }, E2(`Listo: ${nombre} decide si sigue con lo demás.`, `Done: ${nombre} decides whether to keep the rest.`), () => c.setUi({ aptF: false })) })) });
      out.push({ type: "acts", items: [{ l: E2("Volver", "Back"), v: "secondary", icon: "close", off: c.pending, onClick: () => c.setUi({ aptF: false }) }] });
    }
  } else if (x.st === "confirmed" && x.plan && x.plan.st !== "paid") {
    // Layaway vivo: lo pagado, lo que falta, el próximo pago; «Pagó en la tienda» y, con 14 días de atraso, cancelar el plan.
    const p = x.plan, f = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(es ? "es-US" : "en-US", { timeZone: "America/New_York", weekday: "short", day: "numeric", month: "short" }) : "—");
    out.push({ type: "kv", items: [{ k: E2("PLAN", "PLAN"), v: segunCobros(c, `${money(p.pagado)} ${E2("de", "of")} ${money(p.total)}`, money(p.total)) }, ...(tieneCobros(c) ? [{ k: E2("FALTA", "LEFT"), v: money(p.falta) }] : []), { k: E2("PRÓXIMO PAGO", "NEXT PAYMENT"), v: p.siguiente ? `${money(p.siguiente.monto)} · ${f(p.siguiente.vence)}${p.siguiente.st === "late" ? E2(" · ATRASADO", " · LATE") : ""}` : "—" }] });
    if (p.pagos.length) out.push({ type: "rows", k: E2("PAGOS", "PAYMENTS"), items: p.pagos.map((z): Fila => ({ key: `lp${z.seq}`, icon: z.st === "paid" || z.st === "waived" ? "check" : z.st === "late" ? "warning" : "clock", t: z.seq === 0 ? E2("Abono", "Down payment") : `${E2("Pago", "Payment")} ${z.seq}`, s: z.st === "paid" || z.st === "waived" ? `${f(z.pagado)} · ${z.donde === "store" ? E2("en la tienda", "at the store") : E2("en la app", "in the app")}` : f(z.vence), r: money(z.monto), tag: z.st === "late" ? E2("ATRASADO", "LATE") : null, tone: "danger", chev: false })) });
    out.push({ type: "acts", items: [
      ...(p.siguiente && p.st !== "pending" ? [{ l: `${E2("Pagó en la tienda", "Paid at the store")} · ${money(p.siguiente.monto)}`, v: "primary" as const, icon: "check", off: c.pending, onClick: () => acc({ que: "pagoTienda", cuota: p.siguiente!.seq }, (r) => r.ya ? E2("Ese pago ya estaba anotado.", "That payment was already recorded.") : E2("Listo: pago anotado.", "Done: payment recorded.")) }] : []),
      ...((p.puedeCancelarTienda || p.abonoMuerto) && tieneCobros(c) ? [{ l: E2("Cancelar el plan", "Cancel the plan"), v: "secondary" as const, icon: "close", off: c.pending, onClick: () => acc({ que: "cancelarPlan" }, (r) => `${E2("Listo: plan cancelado.", "Done: plan cancelled.")}${r.dinero ? nm(r.dinero) : ""}${p.siCancela.tienda ? E2(` Tú devuelves ${money(p.siCancela.tienda)} de lo pagado en la tienda.`, ` You return ${money(p.siCancela.tienda)} paid at the store.`) : ""}`) }] : [])] });
    if (!p.puedeCancelarTienda && p.st === "late" && tieneCobros(c)) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Lleva ${p.atrasoDias} días de atraso. Con 14 puedes cancelar el plan (te quedas con el ${p.cargo} % de lo abonado).`, `${p.atrasoDias} days late. At 14 you can cancel the plan (you keep ${p.cargo}% of what was paid).`) });
  } else if (x.st === "confirmed" && x.ship) {
    // Envío de la tienda: «Enviado» (con el enlace de seguimiento si tienes) cobra lo que va; después «Entregado».
    if (x.etapa !== "on_the_way" && x.sinCobro) {
      // Sin tarjeta que cobrar no se envía (el servidor lo niega): ni «Enviado» ni lo que se cobraría.
      out.push({ type: "note", tone: "info", icon: "clock", t: E2("Si no se envía a tiempo, el apartado se suelta solo.", "If it is not shipped in time, the hold is released by itself.") });
    } else if (x.etapa !== "on_the_way") {
      const key = `aptT:${x.numero}`, val = (c.ui[key] as string | undefined) ?? "";
      out.push({ type: "note", tone: "info", icon: "info", t: !tieneCobros(c) ? E2(`Envíalo antes de ${new Date(x.hasta).toLocaleString("es-US", { timeZone: "America/New_York", weekday: "short", day: "numeric", month: "short" })} y márcalo «Enviado». Se paga en la app.`, `Ship it before ${new Date(x.hasta).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", day: "numeric", month: "short" })} and mark it “Shipped”. It is paid in the app.`) : E2(`Envíalo antes de ${new Date(x.hasta).toLocaleString("es-US", { timeZone: "America/New_York", weekday: "short", day: "numeric", month: "short" })}. Al marcarlo «Enviado» se cobran ${money(Math.min(x.tot, x.retenido ?? x.tot))} en la tarjeta de ${nombre}. Si no lo envías a tiempo, se libera.`, `Ship it before ${new Date(x.hasta).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", day: "numeric", month: "short" })}. Marking it “Shipped” charges ${money(Math.min(x.tot, x.retenido ?? x.tot))} to ${nombre}’s card. If you do not ship in time, it is released.`) });
      out.push({ type: "field", k: E2("ENLACE DE SEGUIMIENTO (OPCIONAL)", "TRACKING LINK (OPTIONAL)"), val, ph: "https://", max: 300, onChange: (v: string) => c.setUi({ [key]: v }), help: E2("USPS, UPS, FedEx… El cliente lo ve en su pedido.", "USPS, UPS, FedEx… The client sees it in their order.") });
      out.push({ type: "acts", items: [{ l: E2("Enviado", "Shipped"), v: "primary", icon: "check", off: c.pending, onClick: () => acc({ que: "enviado", track: val.trim() || null }, (r) => `${E2(`Listo: enviado. ${nombre} lo sabe.`, `Done: shipped. ${nombre} knows.`)}${r.dicho ? nm(r.dicho) : ""}`) }] });
    } else {
      out.push({ type: "note", tone: "info", icon: "info", t: x.track ? E2(`En camino · ${x.track}`, `On its way · ${x.track}`) : E2("En camino.", "On its way.") });
      out.push({ type: "acts", items: [{ l: E2("Entregado", "Delivered"), v: "primary", icon: "check", off: c.pending, onClick: () => acc({ que: "entregado" }, E2("Listo: entregado.", "Done: delivered.")) }] });
    }
  } else if (x.st === "confirmed" && x.plan) {
    out.push({ type: "note", tone: "info", icon: "check", t: !tieneCobros(c) ? E2("Entrégaselo cuando pase: no le cobres nada.", "Hand it over when they come: do not charge them anything.") : E2(`Terminó de pagar el plan (${money(x.plan.total)}). Entrégaselo cuando pase.`, `The plan is fully paid (${money(x.plan.total)}). Hand it over when they come.`) });
    out.push(...guardaNota(c));
    out.push({ type: "acts", items: [{ l: E2("Lo recogió", "Picked up"), v: "primary", icon: "check", off: c.pending, onClick: () => acc({ que: "recogio" }, E2("Listo: recogido.", "Done: picked up.")) }] });
  } else if (x.st === "confirmed" && x.pagado && x.recoger) {
    // P-1 · Pagado en línea: se entrega con su código (o su identificación, desde la hora que eligió) y en ese momento se cobra. El código nunca llega aquí.
    const R = x.recoger, key = `aptC:${x.numero}`, val = (c.ui[key] as string | undefined) ?? "";
    const fh = (iso: string, l: string) => new Date(iso).toLocaleString(l, { timeZone: "America/New_York", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace(/\.$/, "");
    const entregar = (a: { codigo?: string; identificacion?: boolean }) => c.run(() => apartadoAccionPanel(c.d.id, x.numero, { que: "recogio", ...a }), (r: { cobro?: "cobrado" | "pendiente"; monto?: number }) => !tieneCobros(c) ? E2("Listo: entrégaselo.", "Done: hand it over.") : r.cobro === "pendiente"
      ? E2(`Listo: entrégaselo. El cobro de ${money(r.monto ?? x.tot)} está en camino.`, `Done: hand it over. The ${money(r.monto ?? x.tot)} charge is on its way.`)
      : E2(`Listo: entrégaselo. Cobrado ${money(r.monto ?? x.tot)}.`, `Done: hand it over. ${money(r.monto ?? x.tot)} charged.`), () => c.setUi({ [key]: "" }));
    out.push({ type: "note", tone: "info", icon: "card", t: x.sinCobro ? E2(`Guárdalo hasta ${fh(x.hasta, "es-US")}.`, `Keep it until ${fh(x.hasta, "en-US")}.`) : !tieneCobros(c) ? E2(`Se paga en la app: no le cobres en la caja. Guárdalo hasta ${fh(x.hasta, "es-US")}.`, `It is paid in the app: do not charge at the register. Keep it until ${fh(x.hasta, "en-US")}.`) : E2(`Pago retenido: no le cobres en la caja (${money(x.tot)}). Guárdalo hasta ${fh(x.hasta, "es-US")}; se cobra cuando tocas «Lo recogió».`, `Payment held: do not charge at the register (${money(x.tot)}). Keep it until ${fh(x.hasta, "en-US")}; the charge happens when you tap “Picked up”.`) });
    if (!R.agotado) {
      out.push({ type: "field", k: E2("CÓDIGO DE RECOGIDA (4 CIFRAS)", "PICKUP CODE (4 DIGITS)"), val, ph: "0000", im: "numeric", max: 4, onChange: (v: string) => c.setUi({ [key]: v.replace(/\D/g, "").slice(0, 4) }), help: E2(`Pídeselo: lo ve en su apartado. Intentos que quedan: ${R.quedan}.`, `Ask for it: they see it in their hold. Tries left: ${R.quedan}.`) });
      out.push({ type: "acts", items: [{ l: E2("Lo recogió", "Picked up"), v: "primary", icon: "check", off: c.pending || val.length !== 4, onClick: () => entregar({ codigo: val }) }] });
    } else out.push({ type: "note", tone: "warn", icon: "warning", t: E2("El código ya no sirve. Entrégalo solo con su identificación.", "The code no longer works. Hand it over only with their ID.") });
    if (R.idYa) out.push({ type: "note", tone: "info", icon: "info", t: E2("¿No tiene el código? Mira su identificación con foto y confirma que es quien apartó. Queda anotado y se le avisa.", "No code? Check their photo ID and make sure they are the person who held it. It is recorded and they are told.") },
      // Entrega y cobra: se confirma diciendo a nombre de quién y cuánto.
      ...(c.ui[`aptI:${x.numero}`] ? [{ type: "note", tone: "warn", icon: "shield", t: !tieneCobros(c) ? x.sinCobro ? E2(`¿${x.cliente} está aquí y su identificación dice ese nombre?`, `Is ${x.cliente} here, and does the ID show that name?`) : E2(`Queda entregado a nombre de ${x.cliente}. ¿La persona está aquí y su identificación dice ese nombre?`, `It is marked handed over to ${x.cliente}. Is the person here, and does the ID show that name?`) : x.sinCobro ? E2(`La tarjeta de ${x.cliente} no se deja cobrar: pasa a pagarse en la caja. ¿La persona está aquí y su identificación dice ese nombre?`, `${x.cliente}'s card can no longer be charged: it moves to the register. Is the person here, and does the ID show that name?`) : E2(`Se cobran ${money(x.tot)} en la tarjeta de ${x.cliente} y queda entregado. ¿La persona está aquí y su identificación dice ese nombre?`, `${money(x.tot)} will be charged to ${x.cliente}'s card and it is marked handed over. Is the person here, and does the ID show that name?`) } as Bloque,
        { type: "acts", items: [{ l: x.sinCobro ? E2("Sí, es la persona", "Yes, it is them") : segunCobros(c, E2("Sí, entregar y cobrar", "Yes, hand over and charge"), E2("Sí, entregar", "Yes, hand over")), v: "primary", icon: "check", off: c.pending, onClick: () => entregar({ identificacion: true }) }, { l: E2("Todavía no", "Not yet"), v: "secondary", off: c.pending, onClick: () => c.setUi({ [`aptI:${x.numero}`]: undefined }) }] } as Bloque]
        : [{ type: "acts", items: [{ l: E2("Revisé su identificación", "I checked their ID"), v: "secondary", icon: "check", off: c.pending, onClick: () => c.setUi({ [`aptI:${x.numero}`]: "1" }) }] } as Bloque]));
    else out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Sin el código, con su identificación desde ${fh(R.idDesde, "es-US")}`, `Without the code, with their ID from ${fh(R.idDesde, "en-US")}`) });
  } else if (x.st === "confirmed") {
    if (x.caja) out.push({ type: "note", tone: "warn", icon: "warning", t: !tieneCobros(c) ? E2(`Cóbrale ${money(x.tot)} en la caja antes de entregarlo y después toca «Lo recogió».`, `Charge ${money(x.tot)} at the register before handing it over, then tap “Picked up”.`) : E2(`La tarjeta no pasó. Cóbrale ${money(x.tot)} en la caja antes de entregarlo y después toca «Lo recogió».`, `The card did not go through. Charge ${money(x.tot)} at the register before handing it over, then tap “Picked up”.`) });
    out.push({ type: "note", tone: "info", icon: "info", t: E2(`Guárdalo hasta ${new Date(x.hasta).toLocaleString("es-US", { timeZone: "America/New_York", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace(/\.$/, "")}. Cobras ${money(x.tot)} en la caja${masImp[0]}. Si no pasa, vuelve solo al estante.`, `Keep it until ${new Date(x.hasta).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}. Collect ${money(x.tot)} at the register${masImp[1]}. If they do not come, it returns to the shelf on its own.`).replace(/\.\./g, ".") });
    out.push({ type: "acts", items: [{ l: E2("Lo recogió", "Picked up"), v: "primary", icon: "check", off: c.pending, onClick: () => acc({ que: "recogio" }, E2("Listo: recogido.", "Done: picked up.")) }] });
  } else if (x.st === "change_proposed") { const o = x.lineas.find((l) => l.st === "out" && l.otra); out.push({ type: "note", tone: "info", icon: "clock", t: o ? E2(`${nombre} decide si quiere la talla ${o.otra!.label} (no la apartes todavía), la quita o cancela. Tiene 24 horas.`, `${nombre} decides whether to take size ${o.otra!.label} (do not set it aside yet), remove it or cancel. They have 24 hours.`) : E2(`${nombre} decide si quita lo que falta y sigue con lo demás, o cancela.`, `${nombre} decides whether to remove the missing item and keep the rest, or cancel.`) }); }
  else out.push({ type: "note", tone: "info", icon: "info", t: x.st === "done" ? (!tieneCobros(c) && (x.pagado || x.plan) ? E2("Recogido.", "Picked up.") : x.pagado ? (x.cobrado != null ? E2(`Recogido · ${money(x.cobrado)} cobrado en línea${vuelta(c, x)}.`, `Picked up · ${money(x.cobrado)} charged online${vuelta(c, x)}.`) : E2(`Recogido · el cobro de ${money(x.tot)} está en camino.`, `Picked up · the ${money(x.tot)} charge is on its way.`)) : x.plan ? E2("Recogido · el plan ya estaba pagado completo.", "Picked up · the layaway was already paid in full.") : E2(`Recogido · ${money(x.tot)} en la caja${masImp[0]}.`, `Picked up · ${money(x.tot)} at the register${masImp[1]}.`)) : x.st === "expired" ? E2("Venció: las unidades volvieron al estante.", "Expired: the units went back on the shelf.") : x.st === "declined" ? (x.lineas.every((l) => !l.item) ? E2("Dijiste que no la tenías: se soltó el apartado.", "You said you didn’t have it: the hold was released.") : E2("No lo tenías: esos artículos quedaron en 0 en tu Tienda.", "Not in stock: those items are now at 0 in your Shop.")) : x.noEntregado ? E2(`No se pudo entregar: ${NO_ENTREGA_L[x.noEntregado].es}. Las unidades no vuelven solas al estante.`, `Could not deliver: ${NO_ENTREGA_L[x.noEntregado].en}. The units do not go back on the shelf automatically.`) : E2("Cancelado: las unidades volvieron al estante.", "Cancelled: the units went back on the shelf.") });
  // A-1 · «No se pudo entregar» de un envío en camino. Si la ayuda contestó que se cierra así, sale junto a ella con el motivo ya elegido.
  const cerrar = !!c.ui[`cerrar:${x.numero}`], noEnt = noEntregaBloques(c, { numero: x.numero, v: x.noEntrega, cosa: "envio", desde: cerrar ? "enc_no_llevado" : undefined, accion: (m, visto) => apartadoNoEntregado(c.d.id, x.numero, m, visto) });
  if (!cerrar) out.push(...noEnt);
  out.push(...soltarBloques(c, x)); // TIE-0 · S4
  out.push(...ayudaCita(c, x.numero, nombre ?? x.cliente));
  if (cerrar) out.push(...noEnt);
  return { blocks: out, ed: null };
}

/* TIE-0 · S8 · Ya pagado y sin recoger: hasta cuándo lo guarda, y que nada se vende ni se devuelve por su cuenta (lib/sin-recoger.ts). */
function guardaNota(c: Ctx): Bloque[] {
  const { E2 } = c, g = c.citas?.aptGuarda;
  if (!g) return [];
  return [{ type: "note", tone: g.paso ? "warn" : "info", icon: g.paso ? "warning" : "clock", t: !tieneCobros(c) && !g.paso ? E2(`Guárdalo hasta el ${g.hasta.es}. Le avisamos al cliente.`, `Keep it until ${g.hasta.en}. We remind the customer.`) : g.paso ? E2(`Pasaron los ${g.dias} días y nadie lo recogió. Guárdalo y no lo vendas: el equipo de To'Latino lo decide contigo.`, `${g.dias} days went by and nobody picked it up. Keep it and do not sell it: the To'Latino team decides with you.`)
    : E2(`Ya está pagado: guárdalo hasta el ${g.hasta.es}. Le avisamos al cliente.`, `It is already paid: keep it until ${g.hasta.en}. We remind the customer.`) }];
}
/* P-2 · El encargo en el panel. Lo que se puede hacer lo decide el servidor (e.puedeListo, e.puedeEntregar, x.recoger); aquí solo se dice. */
function encargoDetalle(c: Ctx, x: ApartadoPanelVista): Sec {
  const { E2, es } = c, e = x.encargo!, nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), tt = (b: { es: string; en: string }) => (es ? b.es : b.en), nombre = x.cliente.split(" ")[0]!;
  const cobrado = x.cobrado != null, devuelto = x.pago?.devuelto ?? 0, queda = Math.max(0, (x.cobrado ?? 0) - devuelto), sinPagar = cobrado && queda === 0;
  const stL = x.st === "pending" ? E2("POR CONFIRMAR", "TO CONFIRM") : x.st === "confirmed" ? (x.noEntregar ? E2("PAGO SIN CONFIRMAR", "PAYMENT NOT CONFIRMED") : e.cobro === "pendiente" ? E2("COBRO PENDIENTE", "CHARGE PENDING") : x.etapa === "ready" ? E2("LISTO", "READY") : e.futuro ? E2("CONFIRMADO", "CONFIRMED") : E2("PREPARANDO", "PREPARING"))
    : x.st === "done" ? E2("ENTREGADO", "HANDED OVER") : x.st === "declined" ? E2("NO PUDISTE", "DECLINED") : x.st === "expired" ? E2("VENCIÓ", "EXPIRED") : e.sinCobro ? E2("TARJETA RECHAZADA", "CARD DECLINED") : E2("CANCELADO", "CANCELLED");
  const muerto = ["declined", "expired", "cancelled"].includes(x.st);
  const dineroL = !tieneCobros(c) ? E2("· se paga en la app", "· paid in the app") : cobrado ? (devuelto ? E2(`cobrado · ${money(devuelto)} devuelto`, `charged · ${money(devuelto)} refunded`) : E2("cobrado", "charged")) : muerto ? E2("no se cobró", "not charged") : e.cobro === "pendiente" ? E2("cobro pendiente", "charge pending") : E2("pago retenido", "payment held");
  const vivas = x.lineas.filter((l) => l.st !== "removed");
  const out: (Bloque | null)[] = [
    cabezaDe(c, x.cliente, x.numero, { type: "head", eye: `${E2("ENCARGO", "SPECIAL ORDER")} · ${stL}`, t: `#${x.numero}`, s: `${x.cliente} · ${money(x.tot)} ${dineroL}`, onBack: c.closeDet }),
    { type: "kv", items: [{ k: E2("PARA CUÁNDO", "FOR WHEN"), v: tt(e.para) }, { k: E2("CLIENTE", "CLIENT"), v: x.cliente }, { k: E2("CÓMO", "HOW"), v: E2("Por encargo · recoge en la tienda", "Special order · picks up in store") },
      { k: E2("LA PREPARACIÓN EMPIEZA", "PREPARATION STARTS"), v: tt(e.empieza) }, ...(x.imp > 0 ? [{ k: E2("IMPUESTO (INCLUIDO EN EL TOTAL)", "TAX (INCLUDED IN TOTAL)"), v: money(x.imp) }] : [])] },
  ];
  for (const l of vivas) {
    const pers = e.personal.filter((p) => p.linea === l.id);
    out.push({ type: "rows", items: [{ key: l.id, ...(l.foto ? { img: `url("${l.foto}")` } : { imgIni: (l.n.es || "?").slice(0, 1) }), imgW: "44px", t: nm(l.n), s: [`${l.talla ? `${E2("Talla", "Size")} ${l.talla} · ` : ""}× ${l.qty} · ${money(l.precio)}`, ...textosPersonal(c, pers)].join(" · "), r: money(l.total), chev: false }, ...fotosPersonal(c, pers, nombre)] });
  }
  out.push(avisoSinPersonal(c));
  if (x.nota) out.push({ type: "note", tone: "ink", icon: "bubble", t: `«${x.nota}»` });
  const acc = (a: Parameters<typeof apartadoAccionPanel>[2], ok: string | ((r: { cobro?: "cobrado" | "pendiente"; ya?: true }) => string), after?: () => void) => c.run(() => apartadoAccionPanel(c.d.id, x.numero, a), ok, after);
  // Cancelar algo ya cobrado devuelve dinero: el dueño, «todo el panel» o quien tiene «Cobros».
  const cobra = c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes("pay");
  const kx = `aptX:${x.numero}`, cx = c.ui[kx] as { m: MotivoCxNeg | null; t: string } | undefined;
  const cancelar = () => {
    if (!cobra) { out.push({ type: "note", tone: "info", icon: "lock", t: E2("Cancelarlo devuelve dinero: lo hace el dueño o quien tiene «Cobros».", "Cancelling it refunds money: the owner or someone with “Payouts” does it.") }); return; }
    if (!cx) { out.push({ type: "acts", items: [{ l: sinPagar ? E2("Cancelar", "Cancel") : E2("Cancelar y devolver", "Cancel and refund"), v: "secondary", icon: "close", off: c.pending, onClick: () => c.setUi({ [kx]: { m: null, t: "" } }) }] }); return; }
    out.push({ type: "chips", k: E2("¿POR QUÉ? · LO VE EL CLIENTE", "WHY? · THE CLIENT SEES IT"), items: MOTIVOS_CX_NEG.filter((m) => m === "agotado" || m === "cierre" || m === "otro").map((m) => ({ l: es ? MOTIVO_CX_NEG_L[m].es : MOTIVO_CX_NEG_L[m].en, v: cx.m === m ? "selected" : "filter", onClick: () => c.setUi({ [kx]: { ...cx, m } }) })) });
    if (cx.m === "otro") out.push({ type: "field", k: E2("CUÉNTALE EL MOTIVO", "TELL THEM THE REASON"), val: cx.t, max: OTRO_MAX, count: `${cx.t.length}/${OTRO_MAX}`, onChange: (v: string) => c.setUi({ [kx]: { ...cx, t: v.slice(0, OTRO_MAX) } }) });
    out.push({ type: "note", tone: "warn", icon: "warning", t: sinPagar ? E2(`Ya se le devolvió todo a ${nombre}. El encargo no vuelve.`, `${nombre} was already refunded in full. The order does not come back.`) : cobrado ? E2(`Se devuelven ${money(queda)} a la tarjeta de ${nombre}. El encargo no vuelve.`, `${money(queda)} goes back to ${nombre}’s card. The order does not come back.`) : E2(`Se suelta lo retenido en la tarjeta de ${nombre}; si ya se había cobrado, se devuelve todo.`, `The hold on ${nombre}’s card is released; if it was already charged, everything is refunded.`) });
    out.push({ type: "acts", items: [{ l: sinPagar ? E2("Sí, cancelar", "Yes, cancel") : E2("Sí, cancelar y devolver", "Yes, cancel and refund"), v: "primary", icon: "close", off: c.pending || !cx.m || (cx.m === "otro" && cx.t.trim().length < 3), onClick: () => c.run(() => apartadoAccionPanel(c.d.id, x.numero, { que: "cancelarEncargo", motivo: cx.m!, texto: cx.t }),
      (r: { devolucion?: import("@/lib/devolucion-cancelar").DevCancelar }) => { const t = r.devolucion ? textoPanelCancelar(contar(sinDevoluciones(), r.devolucion)) : { es: "Cancelado.", en: "Cancelled." }; return E2(t.es, t.en); }, () => c.setUi({ [kx]: undefined })) },
      { l: E2("Volver", "Back"), v: "secondary", off: c.pending, onClick: () => c.setUi({ [kx]: undefined }) }] });
  };
  if (x.st === "pending") {
    const hh = x.faltan;
    out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Contesta ${hh >= 60 ? `en las próximas ${Math.floor(hh / 60)} h` : `en ${hh} min`} (antes del ${e.responde?.es ?? ""}). ${segunCobros(c, `Al confirmar se cobra todo ahora: ${money(x.tot)} en la tarjeta de ${nombre}.`, `El total es ${money(x.tot)} y se paga en la app.`)}`, `Answer ${hh >= 60 ? `within ${Math.floor(hh / 60)} h` : `within ${hh} min`} (before ${e.responde?.en ?? ""}). ${segunCobros(c, `Confirming charges everything now: ${money(x.tot)} to ${nombre}’s card.`, `The total is ${money(x.tot)}, paid in the app.`)}`) });
    out.push({ type: "acts", items: [
      { l: segunCobros(c, `${E2("Confirmar · cobrar", "Confirm · charge")} ${money(x.tot)}`, `${E2("Confirmar", "Confirm")} · ${money(x.tot)}`), v: "primary", icon: "check", off: c.pending, onClick: () => acc({ que: "tengo" }, (r) => (!tieneCobros(c) ? E2(`Confirmado. ${nombre} lo sabe.`, `Confirmed. ${nombre} knows.`) : r.cobro === "pendiente" ? E2("Confirmado. El cobro sigue pendiente: no lo entregues hasta que pase.", "Confirmed. The charge is pending: do not hand it over until it goes through.") : E2(`Confirmado y cobrado. ${nombre} lo sabe.`, `Confirmed and charged. ${nombre} knows.`))) },
      { l: E2("No puedo", "I can’t"), v: "secondary", icon: "close", off: c.pending, onClick: () => acc({ que: "no" }, E2(`Listo: ${nombre} lo sabe.`, `Done: ${nombre} knows.`)) }] });
  } else if (x.st === "confirmed") {
    const R = x.recoger, key = `aptC:${x.numero}`, val = (c.ui[key] as string | undefined) ?? "";
    if (x.noEntregar) out.push({ type: "note", tone: "warn", icon: "warning", t: E2("El pago no está confirmado: no lo prepares ni lo entregues. Pregúntale al dueño o a quien tiene «Cobros».", "The payment is not confirmed: do not prepare it or hand it over. Ask the owner or someone with “Payouts”.") });
    else if (e.cobro === "pendiente") out.push({ type: "note", tone: "warn", icon: "warning", t: E2("Cobro pendiente: la tarjeta todavía no contesta. No lo entregues; se sigue intentando solo.", "Charge pending: the card has not answered yet. Do not hand it over; it keeps retrying on its own.") });
    // TIE-0 · Devuelto entero (To'Latino lo hace desde Transacciones): ya no está pagado y el servidor no deja entregarlo. Se dice y solo queda cancelarlo.
    else if (sinPagar) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`Se le devolvió todo el dinero a ${nombre}: este encargo ya no está pagado. No lo prepares ni lo entregues; cancélalo.`, `${nombre} was refunded in full: this special order is no longer paid. Do not prepare it or hand it over; cancel it.`) });
    else if (x.etapa === "ready") out.push({ type: "note", tone: "info", icon: "check", t: !tieneCobros(c) ? E2(`Listo: no le cobres en la caja. Se entrega el ${e.para.es}.`, `Ready: do not charge at the register. Hand over on ${e.para.en}.`) : E2(`Listo y pagado: no le cobres en la caja. Se entrega el ${e.para.es}.`, `Ready and paid: do not charge at the register. Hand over on ${e.para.en}.`) });
    else if (e.futuro) out.push({ type: "note", tone: "info", icon: "calendar", t: !tieneCobros(c) ? E2(`Confirmado. Empieza a prepararlo el ${e.empieza.es}; ahí podrás marcarlo listo.`, `Confirmed. Start preparing on ${e.empieza.en}; then you can mark it ready.`) : E2(`Confirmado y cobrado. Empieza a prepararlo el ${e.empieza.es}; ahí podrás marcarlo listo.`, `Confirmed and charged. Start preparing on ${e.empieza.en}; then you can mark it ready.`) });
    else out.push({ type: "note", tone: "info", icon: "clock", t: !tieneCobros(c) ? E2(`Prepáralo para el ${e.para.es}. No le cobres nada al entregarlo.`, `Prepare it for ${e.para.en}. Do not charge anything at handover.`) : E2(`Prepáralo para el ${e.para.es}. Ya está cobrado.`, `Prepare it for ${e.para.en}. Already charged.`) });
    if (!sinPagar && !x.noEntregar) out.push(...guardaNota(c));
    if (e.puedeListo && !sinPagar) out.push({ type: "acts", items: [{ l: E2("Está listo", "It’s ready"), v: "primary", icon: "bag", off: c.pending, onClick: () => acc({ que: "listo" }, E2(`Listo: ${nombre} lo sabe.`, `Done: ${nombre} knows.`)) }] });
    if (e.puedeEntregar && R && !sinPagar) {
      const entregar = (a: { codigo?: string; identificacion?: boolean }) => acc({ que: "recogio", ...a }, segunCobros(c, E2("Listo: entregado. Ya estaba pagado, no se cobra nada más.", "Done: handed over. It was already paid; nothing more is charged."), E2("Listo: entregado.", "Done: handed over.")), () => c.setUi({ [key]: "" }));
      out.push({ type: "group", k: E2("ENTREGAR", "HAND OVER") });
      if (!R.agotado) {
        out.push({ type: "field", k: E2("CÓDIGO DE RECOGIDA (4 CIFRAS)", "PICKUP CODE (4 DIGITS)"), val, ph: "0000", im: "numeric", max: 4, onChange: (v: string) => c.setUi({ [key]: v.replace(/\D/g, "").slice(0, 4) }), help: E2(`Pídeselo: lo ve en su encargo. Intentos que quedan: ${R.quedan}.`, `Ask for it: they see it in their order. Tries left: ${R.quedan}.`) });
        out.push({ type: "acts", items: [{ l: E2("Entregar", "Hand over"), v: e.puedeListo ? "secondary" : "primary", icon: "check", off: c.pending || val.length !== 4, onClick: () => entregar({ codigo: val }) }] });
      } else out.push({ type: "note", tone: "warn", icon: "warning", t: E2("El código ya no sirve. Entrégalo solo con su identificación.", "The code no longer works. Hand it over only with their ID.") });
      if (!R.idYa) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Sin el código, con su identificación desde el ${e.para.es}`, `Without the code, with their ID from ${e.para.en}`) });
      else if (c.ui[`aptI:${x.numero}`]) out.push({ type: "note", tone: "warn", icon: "shield", t: E2(`Queda entregado a nombre de ${x.cliente}, sin cobrar nada. ¿La persona está aquí y su identificación dice ese nombre?`, `It is marked handed over to ${x.cliente}, with no new charge. Is the person here, and does the ID show that name?`) },
        { type: "acts", items: [{ l: E2("Sí, entregar", "Yes, hand over"), v: "primary", icon: "check", off: c.pending, onClick: () => entregar({ identificacion: true }) }, { l: E2("Todavía no", "Not yet"), v: "secondary", off: c.pending, onClick: () => c.setUi({ [`aptI:${x.numero}`]: undefined }) }] });
      else out.push({ type: "note", tone: "info", icon: "info", t: E2("¿No tiene el código? Mira su identificación con foto y confirma que es quien encargó. Queda anotado y se le avisa.", "No code? Check their photo ID and make sure they are the person who ordered. It is recorded and they are told.") },
        { type: "acts", items: [{ l: E2("Revisé su identificación", "I checked their ID"), v: "secondary", icon: "check", off: c.pending, onClick: () => c.setUi({ [`aptI:${x.numero}`]: "1" }) }] });
    }
    cancelar();
  } else out.push({ type: "note", tone: "info", icon: "info", t: !tieneCobros(c) && ["done", "expired", "declined"].includes(x.st) ? x.st === "done" ? E2("Entregado.", "Handed over.") : x.st === "expired" ? E2("No se contestó a tiempo.", "Not answered in time.") : E2("Dijiste que no puedes.", "You said you cannot.") : x.st === "done" && x.cobrado == null ? `${E2("Entregado", "Handed over")} · ${money(x.tot)} · ${dineroApartado(c, x)}.` : x.st === "done" ? E2(`Entregado · ${money(x.cobrado ?? x.tot)} cobrado en línea${vuelta(c, x)}.`, `Handed over · ${money(x.cobrado ?? x.tot)} charged online${vuelta(c, x)}.`) : x.st === "expired" ? E2("No se contestó a tiempo: se soltó su tarjeta.", "Not answered in time: their card was released.") : x.st === "declined" ? E2("Dijiste que no puedes: no se le cobra.", "You said you cannot: they are not charged.") : e.sinCobro ? E2("La tarjeta no se dejó cobrar al confirmar: no quedó en pie.", "The card could not be charged on confirmation: it did not go through.") : E2("Cancelado.", "Cancelled.") });
  out.push(...ayudaCita(c, x.numero, nombre));
  return { blocks: out, ed: null };
}
