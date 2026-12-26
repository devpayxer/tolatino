"use client";
/* P-3 (plan docs/diseno/plan/productos-p3.md) · Al por mayor en el panel: la lista por día en Hoy, el detalle con sus pasos, «Tengo menos», «Faltó algo» y cancelar;
   en Tu herramienta, los ajustes y «Vender por caja». Con los bloques del panel. Lo que devuelve dinero lo ve solo el dueño o quien lleva los pagos, y la vista del
   equipo no tiene acciones; el servidor lo vuelve a exigir (acciones-mayoreo.ts). */
import { conRed } from "@/lib/con-red";
import { pasoSrv } from "@tolatino/ui";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { tardeBloques } from "./PedidoTarde";
import type { CierreTarde, SinRecoger, TardePanel } from "@/lib/pedido-tarde-comun";
import type { FilaMayoreo, MayoreoVista, ProductoPanel, ReglasMayoreo } from "@/lib/mayoreo";
import { DESDE_CAJAS, PRECIO_CAJA, TRAE_CAJA, EMPAQUES, ESCALONES_MAX, empaqueTexto, MOTIVOS_CANCELAR } from "@/lib/mayoreo-comun";
import { cajasTexto, escalonesTexto, porUnaTexto, vieneTexto } from "@/lib/mayoreo-texto";
import { diaTexto, franjaTexto, horaPared } from "@/lib/encargos-comun";
import { opcionesTexto } from "@/lib/merc-texto";
import { fechaEn } from "@/lib/zona";
import { cajaCantidad, cajaDinero, confirmaPrecio, textoDeCentavos, usd as money, type EstadoConfirma } from "@/lib/dinero-comun";
import { mayoreoCancelar, mayoreoFalto, mayoreoGuardarAjustes, mayoreoGuardarProducto, mayoreoMenos, mayoreoPaso } from "./acciones-mayoreo";
import { segunCobros, tieneCobros } from "./cobros-permiso";
import type { Ctx, Sec } from "./Panel";

export type MayPanel = { tz: string; hoy?: FilaMayoreo[]; det?: MayoreoVista | null; tarde?: { otraHora: TardePanel | null; sinRecoger: SinRecoger | null; cierreTarde: CierreTarde | null } | null /* S-89 · pasó su hora, o nadie lo recoge */; aj?: ReglasMayoreo | null; prods?: ProductoPanel[] };

const estadoL = (c: Ctx, e: string, modo: string) => { const { E2 } = c; return ({ espera: E2("POR CONTESTAR", "TO ANSWER"), menos: E2("ESPERA AL CLIENTE", "AWAITING CLIENT"), aceptado: E2("ACEPTADO", "ACCEPTED"), armando: E2("ARMANDO", "PACKING"), listo: E2("ARMADO", "PACKED"), camino: E2("EN CAMINO", "ON THE WAY"),
  entregado: modo === "delivery" ? E2("ENTREGADO", "DELIVERED") : E2("RECOGIDO", "PICKED UP"), cancelado: E2("CANCELADO", "CANCELLED"), rechazado: E2("NO PUDISTE", "DECLINED"), vencido: E2("VENCIÓ", "EXPIRED") } as Record<string, string>)[e] ?? e; };
const momento = (es: boolean, iso: string, tz: string | undefined) => fechaEn(iso, es, tz, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace(/\./g, "");
const horaL = (modo: string, h: string) => (modo === "delivery" ? franjaTexto(h) : horaPared(h));

/* «Al por mayor» en Hoy: lo que espera respuesta, lo aceptado y lo entregado, por día. */
export function hoyMayoreo(c: Ctx): Bloque[] {
  const { E2, es } = c, L = c.mped?.may?.hoy ?? [];
  if (!L.length) return [];
  const pend = L.filter((x) => x.estado === "espera").length, dias = [...new Set(L.map((x) => x.fecha))].sort();
  return [{ type: "group", k: `${E2("AL POR MAYOR", "WHOLESALE")}${pend ? ` · ${pend} ${E2("POR CONTESTAR", "TO ANSWER")}` : ""}` },
    ...dias.map((f): Bloque => ({ type: "rows", k: (es ? diaTexto(f).es : diaTexto(f).en).toUpperCase(), items: L.filter((x) => x.fecha === f).map((x): Fila => ({ key: x.numero, icon: x.modo === "delivery" ? "truck" : "bag",
      t: `${x.quien || E2("Cliente", "Customer")} · ${x.cajas} ${x.cajas === 1 ? E2("caja", "case") : E2("cajas", "cases")} · ${money(x.total)}`,
      s: `${x.numero} · ${x.modo === "delivery" ? E2("Entrega", "Delivery") : E2("Recoger", "Pickup")} · ${es ? diaTexto(x.fecha).es : diaTexto(x.fecha).en}, ${horaL(x.modo, x.hora)}${x.local ? E2(" · paga en el local", " · pays at the store") : x.sinCobrar ? segunCobros(c, E2(" · cobro pendiente", " · charge pending"), E2(" · el pago no está confirmado", " · the payment is not confirmed")) : ""}`,
      tag: x.tarde ? E2("VA TARDE", "LATE") : estadoL(c, x.estado, x.modo), tone: x.tarde ? "danger" : x.estado === "espera" ? "action" : x.estado === "armando" ? "ink" : "signal", chev: true, onClick: () => c.det(`merc:${x.numero}`) })) }))];
}

export function mayoreoDetalle(c: Ctx, v: MayoreoVista): Sec {
  const { E2, es, ui } = c, nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const ver = !!c.d.soloVer, dinero = c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes("pay");
  const del = v.modo === "delivery", st = v.estado, local = v.pago.forma === "local", k = v.comprador;
  const cuando = `${nm(diaTexto(v.fecha))}, ${horaL(v.modo, v.hora)}`;
  const paso = (p: Parameters<typeof mayoreoPaso>[2], l: string, ok: string, icon: string, v2: "primary" | "secondary" = "primary") => ({ l, v: v2, icon, off: c.pending, onClick: () => c.run(() => mayoreoPaso(c.d.id, v.numero, p, !!v.sinRecoger /* el aviso de arriba */), ok) });
  const out: (Bloque | null)[] = [
    { type: "head", eye: `${E2("PEDIDO AL POR MAYOR", "WHOLESALE ORDER")} · ${estadoL(c, st, v.modo)}`, t: v.numero, s: `${del ? E2("Entrega", "Delivery") : E2("Recoger", "Pickup")} · ${cuando}`, onBack: c.closeDet },
    { type: "kv", items: [{ k: "TOTAL", v: money(v.total) }, { k: E2("PAGA", "PAYS"), v: local ? E2("En el local", "At the store") : E2("Con tarjeta", "By card") }, { k: E2("COBRO", "CHARGE"), v: !local && !tieneCobros(c) ? E2("En la app", "In the app") : local ? (v.pago.local === "tarjeta" ? E2("Tarjeta, al recoger", "Card, at pickup") : E2("Efectivo, al recoger", "Cash, at pickup")) : v.pago.estado === "cobrado" ? money(v.pago.cobrado - v.pago.devuelto) : v.pago.estado === "retenido" ? E2("Retenido", "Held") : E2("Sin cobro", "Not charged") },
      { k: E2("PARA", "FOR"), v: cuando }] },
    v.sinConfirmar ? { type: "note", tone: "warn", icon: "card", t: E2("El pago no está confirmado: no lo entregues todavía.", "The payment is not confirmed: do not hand it over yet.") } : null,
    st === "espera" && v.responde ? { type: "note", tone: "warn", icon: "clock", t: E2(`Contesta antes del ${momento(es, v.responde, c.mped?.may?.tz)}. ${segunCobros(c, "Si no, vence y no se cobra.", "Si no, vence.")}`, `Answer before ${momento(es, v.responde, c.mped?.may?.tz)}. ${segunCobros(c, "Otherwise it expires and nothing is charged.", "Otherwise it expires.")}`) } : null,
    st === "espera" && v.sinRecoger ? { type: "note", tone: "warn", icon: "warning", t: E2(`Este cliente dejó sin recoger ${v.sinRecoger.veces} pedidos al por mayor en ${v.sinRecoger.dias} días. Si lo aceptas y tampoco lo recoge, se le devuelve todo. Tú decides.`, `This customer left ${v.sinRecoger.veces} wholesale orders uncollected in ${v.sinRecoger.dias} days. If you accept and they don’t collect it either, everything is refunded. It’s your call.`) } : null,
    st === "menos" ? { type: "note", tone: "info", icon: "clock", t: E2(`Le dijiste que tienes menos. Nuevo total ${money(v.totalMenos ?? 0)}: espera su respuesta.`, `You said you have fewer. New total ${money(v.totalMenos ?? 0)}: awaiting their answer.`) } : null,
    ...(c.mped?.may?.tarde ? tardeBloques(c, { numero: v.numero, pago: v.pago.cobrado > 0, ...c.mped.may.tarde }).filter((b) => !ver || (b?.type !== "acts" && b?.type !== "chips")) : []),
    !ver && k ? { type: "rows", k: E2("QUIÉN COMPRA · DATOS DADOS POR EL COMPRADOR", "BUYER · DETAILS GIVEN BY THE BUYER"), items: [{ icon: "store", t: k.nombre || v.cliente || "", s: [k.giro, k.calle ? `${k.calle}, ${k.ciudad}, ${k.estado} ${k.zip}` : "", k.telefono, k.ordenCompra ? `${E2("Orden", "Order")} ${k.ordenCompra}` : ""].filter(Boolean).join(" · "), compact: true, chev: false }] } : null,
    !ver && del && v.dir ? { type: "rows", k: E2("A DÓNDE VA", "DELIVER TO"), items: [{ icon: "pin", t: v.cliente ?? "", s: [v.dir.street, v.dir.apt, v.dir.zip].filter(Boolean).join(" · "), compact: true, chev: false }] } : null,
    v.nota ? { type: "note", tone: "ink", icon: "bubble", t: `«${v.nota}»` } : null,
    { type: "rows", k: E2("SUS CAJAS", "THEIR CASES"), items: v.lineas.map((l): Fila => ({ key: l.id, icon: "bag", t: nm(l.nombre), s: `${cajasTexto(l.empaque, l.cajas, es)} · ${vieneTexto(l, es)} · ${money(l.precio)} ${E2("cada una", "each")}${l.opciones.length ? ` · ${opcionesTexto(l.opciones, es, false)}` : ""}${l.nota ? ` · «${l.nota}»` : ""}${l.faltaron ? ` · ${E2(`faltaron ${l.faltaron}`, `${l.faltaron} missing`)}` : ""}`, r: money(l.total), chev: false })) },
  ];
  const menos = (ui.mayMenos as Record<string, number> | undefined), falto = ui.mayFalto as { id: string; q: number } | undefined, motivo = ui.mayCx as string | undefined;
  if (!ver && st === "espera") {
    if (menos) {
      const q = (id: string, max: number) => menos[id] ?? max;
      out.push({ type: "group", k: E2("TENGO MENOS · CUÁNTAS HAY DE CADA UNA", "I HAVE FEWER · HOW MANY OF EACH") });
      for (const l of v.lineas) out.push({ type: "step", t: nm(l.nombre), s: E2(`Pidieron ${l.pedidas}`, `They ordered ${l.pedidas}`), v: String(q(l.id, l.pedidas)),
        onM: () => c.setUi({ mayMenos: { ...menos, [l.id]: Math.max(0, q(l.id, l.pedidas) - 1) } }), onP: () => c.setUi({ mayMenos: { ...menos, [l.id]: Math.min(l.pedidas, q(l.id, l.pedidas) + 1) } }) });
      out.push({ type: "note", tone: "info", t: E2("El cliente ve el nuevo total y decide. Cada caja conserva el precio que vio. Solo se puede una vez.", "The customer sees the new total and decides. Each case keeps the price they saw. Only once.") },
        ...(v.lineas.every((l) => q(l.id, l.pedidas) === l.pedidas) ? [{ type: "note", tone: "warn", t: E2("Falta: baja la cantidad de lo que no alcanza.", "Still needed: lower the quantity you are short on.") } as Bloque] : []),
        { type: "acts", items: [{ l: E2("Mandar al cliente", "Send to the customer"), v: "primary", icon: "check", off: c.pending || v.lineas.every((l) => q(l.id, l.pedidas) === l.pedidas), onClick: () => c.run(() => mayoreoMenos(c.d.id, v.numero, v.lineas.map((l) => ({ linea: l.id, q: q(l.id, l.pedidas) })), !!v.sinRecoger), E2("Mandado: espera su respuesta.", "Sent: awaiting their answer."), () => c.setUi({ mayMenos: undefined })) },
          { l: E2("Volver", "Back"), v: "secondary", icon: null, off: false, onClick: () => c.setUi({ mayMenos: undefined }) }] });
    } else out.push({ type: "acts", items: [paso("aceptar", v.sinRecoger ? E2("Lo sé, aceptar", "I know, accept") : E2("Aceptar", "Accept"), local || !tieneCobros(c) ? E2("Aceptado.", "Accepted.") : E2("Aceptado. Se cobra la tarjeta.", "Accepted. The card is charged."), "check"),
      { l: E2("Tengo menos", "I have fewer"), v: "secondary", icon: "edit", off: c.pending, onClick: () => c.setUi({ mayMenos: {} }) },
      { ...paso("rechazar", E2("No puedo", "I can’t"), segunCobros(c, E2("Listo: el cliente sabe y no se cobra.", "Done: the customer knows and is not charged."), E2("Listo: el cliente ya lo sabe.", "Done: the customer knows.")), "close", "secondary") }] });
  }
  if (!ver) {
    const sig = st === "aceptado" ? [paso("armar", E2("Armando", "Packing"), E2("Listo: el cliente sabe.", "Done: the customer knows."), "bag"), paso("listo", E2("Ya está armado", "It’s packed"), E2("Listo: el cliente sabe.", "Done: the customer knows."), "check", "secondary")]
      : st === "armando" ? [paso("listo", E2("Ya está armado", "It’s packed"), E2("Listo: el cliente sabe.", "Done: the customer knows."), "check")]
      : st === "listo" && del ? [paso("salio", E2("Salió", "Left"), E2("Listo: el cliente sabe que va en camino.", "Done: the customer knows it is on the way."), "truck")]
      : st === "listo" || st === "camino" ? [paso("entregado", del ? E2("Entregado", "Delivered") : E2("Lo recogió", "Picked up"), E2("Listo.", "Done."), "check")] : [];
    if (sig.length) out.push({ type: "acts", items: sig });
  }
  const aceptado = ["aceptado", "armando", "listo", "camino"].includes(st);
  if (!ver && dinero && (aceptado || (st === "entregado" && !local))) {
    const faltables = v.lineas.filter((l) => !l.faltaron && l.cajas > 0);
    if (falto) {
      const l = faltables.find((x) => x.id === falto.id);
      if (l) out.push({ type: "step", t: `${E2("Faltaron", "Missing")} · ${nm(l.nombre)}`, s: E2(`De ${l.cajas}`, `Out of ${l.cajas}`), v: String(falto.q), onM: () => c.setUi({ mayFalto: { id: l.id, q: Math.max(1, falto.q - 1) } }), onP: () => c.setUi({ mayFalto: { id: l.id, q: Math.min(l.cajas, falto.q + 1) } }) },
        !local && v.pago.aparte ? { type: "note", tone: "warn", icon: "warning", t: E2(`A este pedido ya se le devolvieron ${money(v.pago.aparte)} aparte. Si fue por estas cajas, no las marques.`, `This order already got ${money(v.pago.aparte)} back separately. If it was for these cases, do not mark them.`) } : null,
        { type: "acts", items: [{ l: local ? E2("Anotar lo que faltó", "Record what was missing") : E2("Devolver lo que faltó", "Refund what was missing"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => mayoreoFalto(c.d.id, v.numero, l.id, falto.q, v.pago.aparte), local ? E2("Anotado: paga menos.", "Recorded: they pay less.") : E2("Anotado: se le devuelve.", "Recorded: they get it back."), () => c.setUi({ mayFalto: undefined })) },
          { l: E2("Volver", "Back"), v: "secondary", icon: null, off: false, onClick: () => c.setUi({ mayFalto: undefined }) }] });
    } else if (faltables.length) out.push({ type: "rows", k: E2("FALTÓ ALGO · UNA VEZ POR PRODUCTO", "SOMETHING WAS MISSING · ONCE PER ITEM"), items: faltables.map((l): Fila => ({ key: `f${l.id}`, icon: "warning", t: nm(l.nombre), s: E2("Anotar cuántas cajas faltaron", "Record how many cases were missing"), compact: true, chev: true, onClick: () => c.setUi({ mayFalto: { id: l.id, q: 1 } }) })) });
  }
  if (!ver && dinero && aceptado) {
    if (motivo !== undefined) out.push({ type: "chips", k: E2("POR QUÉ LO CANCELAS", "WHY ARE YOU CANCELLING"), items: Object.entries(MOTIVOS_CANCELAR).map(([m, t]) => ({ l: nm(t).charAt(0).toUpperCase() + nm(t).slice(1), v: motivo === m ? "selected" : "filter", onClick: () => c.setUi({ mayCx: m }) })) },
      { type: "note", tone: "warn", icon: "warning", t: local ? E2("Se cancela el pedido y se le avisa al cliente.", "The order is cancelled and the customer is told.") : E2("Se cancela y se le devuelve todo lo cobrado.", "It is cancelled and they get back everything charged.") },
      ...(motivo ? [] : [{ type: "note", tone: "warn", t: E2("Falta: por qué lo cancelas.", "Still needed: why you are cancelling.") } as Bloque]),
      { type: "acts", items: [{ l: E2("Sí, cancelar", "Yes, cancel"), v: "primary", icon: "close", off: c.pending || !motivo, onClick: () => c.run(() => mayoreoCancelar(c.d.id, v.numero, motivo), E2("Cancelado: se le avisó.", "Cancelled: they were told."), () => c.setUi({ mayCx: undefined })) },
        { l: E2("Volver", "Back"), v: "secondary", icon: null, off: false, onClick: () => c.setUi({ mayCx: undefined }) }] });
    else out.push({ type: "acts", items: [{ l: E2("Cancelar pedido", "Cancel order"), v: "secondary", icon: "close", off: c.pending, onClick: () => c.setUi({ mayCx: "" }) }] });
  }
  if (!ver && (aceptado || st === "entregado" || (st === "cancelado" && v.pago.cobrado > 0))) out.push({ type: "rows", items: [{ icon: "folder", t: E2("Factura", "Invoice"), s: E2("En pantalla y PDF", "On screen and PDF"), compact: true, chev: true, onClick: () => c.nav(`/mercado/${v.numero}/factura?negocio=${c.d.id}`) }] });
  out.push({ type: "rows", k: E2("LÍNEA DE TIEMPO", "TIMELINE"), items: v.eventos.filter((e) => e.t.es).map((e, i): Fila => ({ key: `e${i}`, icon: "clock", t: nm(e.t), s: momento(es, e.at, c.mped?.may?.tz), compact: true, chev: false })) });
  return { blocks: out, ed: null };
}

const pc = (bp: number) => `${bp / 100} %`;
/* ── Tu herramienta: los ajustes y «Vender por caja» ── */
type Edit = { id: string; empaque: string; trae: string; es: string; en: string; sueltas: boolean; min: number; esc: { n: string; c: string }[] };
const abrirCaja = (p: ProductoPanel): Edit => { const m = p.mayoreo; return { id: p.id, empaque: m?.empaque ?? "caja", trae: m ? String(m.trae) : "", es: m?.unidad.es ?? "", en: m?.unidad.en ?? "", sueltas: m?.sueltas ?? false, min: m?.min ?? 1,
  esc: Array.from({ length: ESCALONES_MAX }, (_, i) => ({ n: m?.escalones[i] ? String(m.escalones[i]!.n) : "", c: m?.escalones[i] ? textoDeCentavos(m.escalones[i]!.c) : "" })) }; };

export function mayoreoHerramienta(c: Ctx): (Bloque | null)[] {
  const M = c.mped?.may, aj = M?.aj;
  if (!aj) return [];
  const { E2, es, ui } = c, nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), ver = !!c.d.soloVer;
  const guardar = (p: Partial<{ on: boolean; minimo: number; soloNegocios: boolean; app: boolean; efectivo: boolean; tarjetaLocal: boolean; leido: boolean }>) => c.run(() => mayoreoGuardarAjustes(c.d.id, { on: aj.on, minimo: aj.minimo, soloNegocios: aj.soloNegocios, app: aj.app, efectivo: aj.efectivo, tarjetaLocal: aj.tarjetaLocal, ...p }), E2("Guardado.", "Saved."));
  const fila = (icon: string, t: string, s: string | undefined, on: boolean, onTg: () => void): Fila => ({ icon, t, s, tgOn: on, onTg: () => (ver ? undefined : onTg()), compact: true });
  const out: (Bloque | null)[] = [
    { type: "group", k: E2("AL POR MAYOR", "WHOLESALE") },
    !aj.disponible ? { type: "note", tone: "info", t: E2("El mayoreo todavía no está disponible en tu ciudad.", "Wholesale is not available in your city yet.") } : null,
    { type: "rows", items: [fila("store", E2("Vendo al por mayor", "I sell wholesale"), E2("Tu página ofrece «Ordenar» con tus cajas.", "Your page offers “Order” with your cases."), aj.on || !!ui.mayLee, () => (aj.on ? guardar({ on: false }) : c.setUi({ mayLee: ui.mayLee ? undefined : true }))),
      fila("users", E2("Solo a negocios", "Businesses only"), E2("Piden los datos de su negocio antes de enviar.", "They fill in their business details before sending."), aj.soloNegocios, () => guardar({ soloNegocios: !aj.soloNegocios }))] },
    // Lo que nadie recoge: se lee antes de encender (el servidor lo exige) y se queda a la vista.
    aj.disponible && (aj.on || ui.mayLee) ? { type: "note", tone: aj.on ? "info" : "warn", icon: "bag", t: E2("Si nadie recoge un pedido, se le devuelve todo al cliente y las cajas vuelven a tu inventario. Si un cliente lo hace varias veces, te lo decimos antes de que aceptes otro pedido suyo.", "If nobody picks up an order, the customer gets everything back and the cases return to your stock. If a customer does it several times, we tell you before you accept another order from them.") } : null,
    aj.disponible && !aj.on && ui.mayLee && !ver ? { type: "acts", items: [{ l: E2("Entendido, encender", "Got it, turn on"), v: "primary", icon: "check", off: c.pending, onClick: () => { void guardar({ on: true, leido: true }); c.setUi({ mayLee: undefined }); } }, { l: E2("Ahora no", "Not now"), v: "secondary", icon: null, off: c.pending, onClick: () => c.setUi({ mayLee: undefined }) }] } : null,
    // La confirmación del equipo y la comisión que rige hoy para este negocio: las dos salen del servidor.
    aj.confirmacion ? { type: "note", tone: aj.confirmacion === "confirmado" ? "info" : "warn", icon: aj.confirmacion === "confirmado" ? "check" : "clock", t: aj.confirmacion === "confirmado"
      ? E2(`Mayorista confirmado. La comisión de tus pedidos al por mayor pagados en To’Latino es del ${pc(aj.bp)}.`, `Confirmed wholesaler. The fee on your wholesale orders paid on To’Latino is ${pc(aj.bp)}.`)
      : aj.confirmacion === "quitada" ? E2(`To’Latino quitó tu confirmación de mayorista. Puedes seguir vendiendo por caja; la comisión de esos pedidos es del ${pc(aj.bp)}, la misma de tus pedidos de siempre.`, `To’Latino removed your wholesaler confirmation. You can keep selling by the case; the fee on those orders is ${pc(aj.bp)}, the same as your regular orders.`)
        : E2(`Pendiente de confirmar por To’Latino. Ya puedes vender por caja; mientras tanto la comisión es del ${pc(aj.bp)}, la misma de tus pedidos de siempre. Con la confirmación, ${pc(aj.bpConfirmado)}.`, `Awaiting confirmation by To’Latino. You can already sell by the case; until then the fee is ${pc(aj.bp)}, the same as your regular orders. Once confirmed, ${pc(aj.bpConfirmado)}.`) } : null,
    pasoSrv({ t: E2("Pedido mínimo", "Order minimum"), s: E2("En dinero, sin impuesto ni envío. Recoger y entrega.", "In dollars, before tax and delivery. Pickup and delivery."), n: aj.minimo, fmt: (n) => (n ? money(n) : E2("Sin mínimo", "No minimum")), sig: (n, d) => (d < 0 ? Math.max(0, n - 2500) : Math.min(1000000, n + 2500)), save: (n) => guardar({ minimo: n }) }),
    { type: "rows", k: E2("FORMAS DE PAGO", "PAYMENT METHODS"), items: [fila("card", E2("Tarjeta en To’Latino", "Card on To’Latino"), E2("Necesaria para entregar.", "Required to deliver."), aj.app, () => guardar({ app: !aj.app })),
      fila("dollar", E2("Efectivo al recoger", "Cash at pickup"), undefined, aj.efectivo, () => guardar({ efectivo: !aj.efectivo })), fila("card", E2("Tarjeta en tu caja al recoger", "Card at your register at pickup"), undefined, aj.tarjetaLocal, () => guardar({ tarjetaLocal: !aj.tarjetaLocal }))] },
  ];
  const e = ui.mayProd as Edit | undefined, P = M.prods ?? [], p = e ? P.find((x) => x.id === e.id) : undefined;
  if (e && p) {
    const set = (x: Partial<Edit>) => c.setUi({ mayProd: { ...e, ...x } });
    const conf = confirmaPrecio(E2, { estado: ui.mayConf as EstadoConfirma, poner: (x) => c.setUi({ mayConf: x }), huella: `${p.id} ${JSON.stringify(e.esc)}` });
    out.push({ type: "group", k: `${E2("VENDER POR CAJA", "SELL BY THE CASE")} · ${nm(p.nombre).toUpperCase()} · ${money(p.cents)}` },
      { type: "note", tone: "info", t: E2("El precio del producto es el precio de UNA caja.", "The item price is the price of ONE case.") },
      { type: "chips", k: E2("CÓMO VIENE", "HOW IT COMES"), items: EMPAQUES.map((x) => ({ l: nm(empaqueTexto(x, 1)), v: e.empaque === x ? "selected" : "filter", onClick: () => set({ empaque: x }) })) },
      cajaCantidad(E2, { k: E2("CUÁNTAS TRAE", "HOW MANY IT HOLDS"), val: e.trae, ph: "24", onChange: (v) => set({ trae: v }), ...TRAE_CAJA }),
      { type: "field", k: E2("DE QUÉ (ESPAÑOL)", "OF WHAT (SPANISH)"), val: e.es, ph: "latas", onChange: (v) => set({ es: v.slice(0, 24) }) },
      { type: "field", k: E2("DE QUÉ (INGLÉS)", "OF WHAT (ENGLISH)"), val: e.en, ph: "cans", onChange: (v) => set({ en: v.slice(0, 24) }) },
      { type: "rows", items: [fila("bag", E2("Las unidades se venden sueltas", "Units are sold loose"), undefined, e.sueltas, () => set({ sueltas: !e.sueltas }))] },
      { type: "step", t: E2("Mínimo de cajas", "Minimum cases"), s: E2("Lo menos que se puede pedir.", "The least that can be ordered."), v: String(e.min), onM: () => set({ min: Math.max(1, e.min - 1) }), onP: () => set({ min: Math.min(99, e.min + 1) }) });
    out.push({ type: "note", tone: "ink", t: E2("Precio por cantidad (opcional, hasta 4): desde cuántas cajas y cuánto cada una.", "Quantity prices (optional, up to 4): from how many cases and how much each.") });
    e.esc.forEach((x, i) => {
      if (i && !e.esc[i - 1]!.n && !x.n) return;
      const pon = (y: Partial<{ n: string; c: string }>) => set({ esc: e.esc.map((z, j) => (j === i ? { ...z, ...y } : z)) });
      out.push(cajaCantidad(E2, { k: `${E2("PRECIO", "PRICE")} ${i + 1} · ${E2("DESDE CUÁNTAS CAJAS", "FROM HOW MANY CASES")}`, val: x.n, decimales: 0, ph: "5", onChange: (v) => pon({ n: v }), ...DESDE_CAJAS }),
        cajaDinero(E2, { k: `${E2("PRECIO", "PRICE")} ${i + 1} · ${E2("CADA CAJA, EN DÓLARES", "EACH CASE, IN DOLLARS")}`, val: x.c, cero: false, ph: textoDeCentavos(p.cents), onChange: (v) => pon({ c: v }), ...PRECIO_CAJA }));
    });
    const enviar = (on: boolean) => c.run(() => conf.con((confirmado) => conRed(() => mayoreoGuardarProducto(c.d.id, p.id, { on, empaque: e.empaque, trae: e.trae, unidad: { es: e.es, en: e.en }, sueltas: e.sueltas, min: e.min, escalones: e.esc.filter((x) => x.n.trim() || x.c.trim()), confirmado }))),
      on ? E2("Guardado · tu página ya lo dice.", "Saved · your page says so now.") : E2("Ya no se vende por caja.", "No longer sold by the case."), () => c.setUi({ mayProd: undefined }));
    out.push(...conf.bloques((f) => c.run(f, E2("Guardado · tu página ya lo dice.", "Saved · your page says so now."), () => c.setUi({ mayProd: undefined }))));
    out.push({ type: "acts", items: [{ l: E2("Guardar", "Save"), v: "primary", icon: "check", off: ver || c.pending, onClick: () => enviar(true) },
      ...(p.mayoreo?.on ? [{ l: E2("Dejar de vender por caja", "Stop selling by the case"), v: "secondary" as const, icon: "close", off: ver || c.pending, onClick: () => enviar(false) }] : []),
      { l: E2("Volver", "Back"), v: "secondary", icon: null, off: false, onClick: () => c.setUi({ mayProd: undefined }) }] });
  } else {
    out.push(P.length ? { type: "rows", k: E2("VENDER POR CAJA", "SELL BY THE CASE"), items: P.map((x): Fila => { const m = x.mayoreo?.on ? x.mayoreo : null; return { key: x.id, icon: "bag", t: nm(x.nombre),
      s: x.no ? nm(x.no) : m ? `${vieneTexto(m, es)} · ${money(x.cents)} · ${porUnaTexto(Math.round(x.cents / m.trae), m, es)}${m.escalones.length ? ` · ${escalonesTexto(m.escalones, m.empaque, es)}` : ""}` : `${money(x.cents)} · ${E2("se vende suelto", "sold as is")}`,
      tag: m ? E2("POR CAJA", "BY THE CASE") : null, tone: "signal", compact: true, chev: !x.no && !ver, onClick: x.no || ver ? undefined : () => c.setUi({ mayProd: abrirCaja(x) }) }; }) }
      : { type: "note", tone: "info", t: E2("Cuando agregues productos en Productos, salen aquí para venderlos por caja.", "When you add items under Products, they show here to sell by the case.") });
  }
  return out;
}
