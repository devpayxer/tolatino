"use client";
/* El pedido del mercado en el panel (4p · hueco #2 del plan: el diseño no trae «pesar», compuesto con los bloques del panel).
   Hoy: los que esperan que aceptes (10 min) y los de hoy. El detalle: aceptar / no puedo; por cada línea por libra el PESO REAL
   y la FOTO DE LA BALANZA (obligatoria); «No hay» → quitarlo o proponer otro producto (el cliente acepta en 10 min); «Mandar al
   cliente» (el total real nunca pasa lo retenido sin su OK: 9n-4 «Pedir OK por $X más»); listo / en camino; lo recogió / entregado (se cobra lo
   real si no lo aprobó). 9n-4: el sustituto también puede ser por libra (se pesa con su foto).
   9n · Envío con el repartidor: con repartidores en la app, «Está listo · para el repartidor» y el despacho de Comida (ofrecer con cuenta regresiva,
   asignar, el código de recogida, el mapa en vivo y la prueba). Desde que el repartidor lo tiene, aquí se ve SU estado: «Va en camino» y
   «Entregado» son suyos (y ahí se cobra lo real). Sin repartidor, el mercado lo lleva como antes. */
import { opcionesTexto } from "@/lib/merc-texto";
import { ayudaCita } from "./Citas";
import { driveDetalle } from "./Pedidos";
import { alcoholPedido } from "./AlcoholPanel";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { FilaMerc, MercadoVista } from "@/lib/mercado";
import type { AjustesPed } from "@/lib/pedidos";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import { mercCancelarNegocio, mercEnTienda, mercNoEntregado, mercNoHay, mercPaso, mercPesar } from "./acciones-mercado";
import { avisoTarde, noEntregaBloques, puedeCerrar } from "./NoEntrega";
import { MOTIVOS_CX_NEG, MOTIVO_CX_NEG_L, motivoAlNegocio, OTRO_MAX, OTRO_MIN, type MotivoCxNeg } from "@/lib/pedido-cancelar-comun";
import { repAsignar, repOfertaCancelar, repOfrecer, repRecogido } from "./acciones-repartidores";
import { paseBloques } from "./PasePanel";
import { rutaBloque, type RutaUi } from "./RutaPanel";
import type { Ctx, Editor } from "./Panel";
import { segunCobros, tieneCobros } from "./cobros-permiso";
import { abrirRechazo, minutosBloques, rechazoAbierto, rechazoBloques } from "./Cocina";
import { hoyMayoreo, mayoreoDetalle, type MayPanel } from "./Mayoreo";

type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
type Bi = { es: string; en: string };
export type MercPanel = { vivos?: Array<import("@/lib/cerrar-hoy").VivoHoy>; /* C-4a */ may?: MayPanel; pst?: number /* P-3 · apartados de puesto por contestar */; hoy?: FilaMerc[]; det?: MercadoVista | null; prods?: { id: string; name: Bi; cents: number; k: string }[]; aj?: AjustesPed;
  drv?: import("@/lib/drive-panel").DriveAjustes | null; drive?: import("@/lib/drive-panel").DriveVista | null; driveNo?: { es: string; en: string } | null;
  sinEnvio?: "tarjeta" | "punto" | null; // MER-0b · por qué su envío, encendido, no sale en su página
  cupo?: { usados: number; cap: number } | null /* Gratis: los aceptados del mes */ };
import { leerDecimal, malEscrito, tecleo, usd as money, cajaCantidad } from "@/lib/dinero-comun";
import { rotuloPago } from "@/lib/como-se-pago";
import { notaAlSoltar, textoPanelCancelar, type DevCuenta } from "@/lib/devolucion-cancelar";
import { cabezaDe } from "./con-nombre";

export function hoyMercado(c: Ctx): Bloque[] {
  const { E2 } = c, L = c.mped?.hoy ?? [];
  if (!L.length) return hoyMayoreo(c);
  const pend = L.filter((x) => x.st === "pending").length;
  const hora = (v: string) => new Intl.DateTimeFormat("en-US", { timeZone: c.d.hoy.tz, hour: "numeric", minute: "2-digit" }).format(new Date(v));
  const tag = (x: FilaMerc) => x.st === "pending" ? (x.vence ? E2(`ACEPTA ANTES DE ${hora(x.vence)}`, `ACCEPT BEFORE ${hora(x.vence)}`) : E2("POR ACEPTAR", "TO ACCEPT")) : x.st === "done" ? (x.detalle === "devuelto" ? E2("DEVUELTO A LA TIENDA", "RETURNED TO STORE") : E2("ENTREGADO", "DONE"))
    : x.corrige ? E2("FALTA MANDARLO", "SEND IT AGAIN") : x.detalle === "preparando" ? (x.peso ? E2("POR PESAR", "TO WEIGH") : E2("POR PREPARAR", "TO PREPARE")) : x.detalle === "pesado" ? E2("ESPERA AL CLIENTE", "AWAITING CLIENT")
    : x.detalle === "listo" ? (x.modo === "delivery" ? (x.rep ? E2("REPARTIDOR ASIGNADO", "DRIVER ASSIGNED") : E2("LISTO · POR SALIR", "READY · TO GO OUT")) : E2("LISTO", "READY"))
    : x.rep ? E2("EN CAMINO · REPARTIDOR", "ON THE WAY · DRIVER") : E2("EN CAMINO", "ON THE WAY");
  return [...hoyMayoreo(c), { type: "rows", k: `${E2("PEDIDOS DEL MERCADO", "MARKET ORDERS")}${pend ? ` · ${pend} ${E2("POR ACEPTAR", "TO ACCEPT")}` : ""}`, items: L.map((x): Fila => ({
    key: x.numero, icon: x.modo === "delivery" ? "truck" : "bag", t: `${x.who} · ${x.n} ${x.n === 1 ? E2("artículo", "item") : E2("artículos", "items")} · ${E2("estimado ", "estimate ")}${money(x.est)}`,
    s: `${x.numero} · ${x.modo === "delivery" ? E2("envío", "delivery") : E2("recoger", "pickup")} · ${x.cuando}${x.rep ? ` · ${x.rep}` : ""}`, tag: tag(x), tone: x.st === "pending" ? "action" : x.detalle === "preparando" ? "ink" : "signal", chev: true, onClick: () => c.det(`merc:${x.numero}`) })) }];
}

/* 9n · El envío y el repartidor (los mismos bloques del despacho de Comida, Pedidos.tsx): quién lo lleva y en qué va, la oferta con su cuenta
   regresiva, a quién asignarlo, el código de recogida, el mapa en vivo y la prueba de la entrega. El panel nunca ve el código del cliente. */
function repartoMerc(c: Ctx, x: MercadoVista): (Bloque | null)[] {
  const { E2, es } = c, k = x.reparto, D = x.detalle, out: (Bloque | null)[] = [];
  if (x.modo !== "delivery" || !k) return out;
  const DR = c.mped?.drive; // MER-0b (D1) · si lo lleva DoorDash, su viaje (los mismos bloques de Comida); si no puede llevarlo, por qué
  if (DR) { out.push(...driveDetalle(c, x.numero, DR)); if (DR.vivo) return out; }
  else if (c.mped?.driveNo) out.push({ type: "note", tone: "warn", icon: "truck", t: `${es ? c.mped.driveNo.es : c.mped.driveNo.en} ${E2("Si no lo lleva tu equipo, entrégalo tú.", "If your team can’t take it, deliver it yourself.")}` });
  const vivo = x.st === "confirmed";
  if (vivo && k.rep) {
    out.push(rutaBloque(c.ui.ruta as RutaUi | undefined, x.numero, es, k.rep.nombre));
    const st = D === "camino" ? (k.llego ? E2("Llegó con el pedido", "Arrived with the order") : E2("Va en camino", "On the way")) : k.empezo ? E2("Va por el pedido", "Heading to pick it up") : E2("Asignado · lo ve en su app", "Assigned · they see it in their app");
    out.push({ type: "rows", k: E2("REPARTIDOR", "DRIVER"), items: [{ icon: "truck", t: k.rep.nombre, s: st, tag: D === "camino" ? E2("EN CAMINO", "ON THE WAY") : null, tone: "signal", chev: false, compact: true,
      acts: [{ l: E2("Quitar", "Remove"), v: "secondary", off: c.pending, onClick: () => { if (window.confirm(E2(`¿Quitarle el pedido a ${k.rep!.nombre}? Lo ofreces a otro o lo terminas tú.`, `Remove the order from ${k.rep!.nombre}? You offer it to someone else or finish it yourself.`))) c.run(() => repAsignar(c.d.id, x.numero, null), E2("Quitado. Ofrécelo a otro o llévalo tú.", "Removed. Offer it to someone else or take it yourself.")); } }] }] });
    if (D === "camino") out.push(...paseBloques(c, x.numero, k.rep)); // repartidor2-6 · ya lo tiene en la mano: cambia cuando la otra persona confirma
    if (k.recogida && !k.recogido && D === "listo") out.push({ type: "rows", k: E2("CÓDIGO DE RECOGIDA", "PICKUP CODE"), items: [{ icon: "lock", t: k.recogida, s: E2("Díselo al repartidor cuando le des el pedido. El cliente no lo ve.", "Tell it to the driver when you hand over the order. The customer does not see it."), chev: false, compact: true,
      acts: [{ l: E2("Ya se lo di", "Already handed over"), v: "secondary", off: c.pending, onClick: () => c.run(() => repRecogido(c.d.id, x.numero), E2("Listo: puede marcar «Recogí».", "Done: they can mark “Picked up”.")) }] }] });
    out.push({ type: "note", tone: "info", icon: "check", t: x.aprobado ? E2(`Lo entrega ${k.rep.nombre} con prueba (foto o el código del cliente). El cliente ya aprobó el cobro.`, `${k.rep.nombre} delivers it with proof (photo or the customer's code). The client already approved the charge.`)
      : !tieneCobros(c) ? E2(`Lo entrega ${k.rep.nombre} con prueba (foto o el código del cliente).`, `${k.rep.nombre} delivers it with proof (photo or the customer's code).`) : E2(`Lo entrega ${k.rep.nombre} con prueba (foto o el código del cliente). Al marcar «Entregado» se cobra lo real (${money(Math.min(x.t.real, x.t.ret))}) y se libera el resto.`, `${k.rep.nombre} delivers it with proof (photo or the customer's code). When they mark “Delivered”, the real total (${money(Math.min(x.t.real, x.t.ret))}) is charged and the rest released.`) });
  } else if (vivo && D === "listo") {
    if (k.oferta) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Ofrecido ${k.oferta.a ? `a ${k.oferta.a}` : "a tus repartidores en línea"} · vence en ${k.oferta.seg} s${k.oferta.rechazos ? ` · ${k.oferta.rechazos} lo rechazaron` : ""}. El primero que acepta va por él.`,
      `Offered ${k.oferta.a ? `to ${k.oferta.a}` : "to your online drivers"} · expires in ${k.oferta.seg} s${k.oferta.rechazos ? ` · ${k.oferta.rechazos} declined` : ""}. The first to accept heads there.`),
      cta: E2("Cancelar oferta", "Cancel offer"), onCta: () => c.run(() => repOfertaCancelar(c.d.id, x.numero), E2("Oferta cancelada.", "Offer cancelled.")) });
    else {
      const R = (c.reps ?? []).filter((r) => r.estado === "active").sort((p, q) => Number(q.enLinea) - Number(p.enLinea));
      if (R.some((r) => r.enLinea)) out.push({ type: "acts", items: [{ l: E2("Ofrecer a los que están en línea", "Offer to online drivers"), v: "primary", icon: "clock", off: c.pending, onClick: () => c.run(() => repOfrecer(c.d.id, x.numero, null), E2("Ofrecido. Te avisamos cuando alguien lo acepte.", "Offered. We will tell you when someone accepts.")) }] });
      if (R.length) out.push({ type: "rows", k: E2("¿QUIÉN LO LLEVA?", "WHO TAKES IT?"), items: R.map((r) => ({ key: r.id, icon: "truck", t: r.nombre, s: `${r.enLinea ? E2("en línea", "online") : E2("fuera de línea", "offline")}${r.hoy.activos ? ` · ${r.hoy.activos} ${E2("en curso", "active")}` : ""}`, tag: r.enLinea ? E2("EN LÍNEA", "ONLINE") : null, tone: "signal", chev: false, compact: true,
        acts: [{ l: E2("Asignar", "Assign"), v: "primary", off: c.pending, onClick: () => c.run(() => repAsignar(c.d.id, x.numero, r.id), E2(`Asignado a ${r.nombre}. Ya le llegó el aviso.`, `Assigned to ${r.nombre}. They got the notice.`)) },
          ...(r.enLinea ? [{ l: E2("Ofrecer", "Offer"), v: "secondary", off: c.pending, onClick: () => c.run(() => repOfrecer(c.d.id, x.numero, r.id), E2(`Ofrecido a ${r.nombre}.`, `Offered to ${r.nombre}.`)) }] : [])] })) });
      else out.push({ type: "note", tone: "info", icon: "truck", t: E2("Sin repartidores activos: invítalos en Entrega, o llévalo tú.", "No active drivers: invite them in Delivery, or take it yourself."), cta: E2("Entrega", "Delivery"), onCta: () => c.go("dlv") });
    }
    out.push({ type: "acts", items: [{ l: E2("Va en camino · lo llevo yo", "On the way · I take it"), v: "secondary", icon: "truck", off: c.pending, onClick: () => c.run(() => mercPaso(c.d.id, x.numero, "camino"), E2("Listo: el cliente sabe que va en camino.", "Done: the client knows it is on the way.")) }] });
  }
  // La prueba de la entrega (foto privada o el código del cliente) y los mensajes del repartidor al cliente.
  if (k.prueba.length) {
    const PR: Record<string, [string, string]> = { foto: ["foto", "photo"], codigo: ["código del cliente", "customer code"], negocio: ["marcado por tu equipo", "marked by your team"] };
    out.push({ type: "rows", k: E2("PRUEBA DE ENTREGA", "PROOF OF DELIVERY"), items: [{ icon: "image", t: k.prueba.map((p) => (PR[p] ?? [p, p])[es ? 0 : 1]).join(" · "), s: E2("Queda como evidencia si el cliente reclama.", "It is kept as evidence if the customer complains."), chev: false, compact: true,
      acts: k.foto ? [{ l: E2("Ver foto", "See photo"), v: "secondary", icon: "image", onClick: () => window.open(`/api/entrega/foto/${k.foto}`, "_blank", "noopener") }] : undefined }] });
  }
  return out;
}

/* A-1 · «Cancelar pedido» de un pedido del mercado YA aceptado que no ha salido, con motivo, como en Comida (DoorDash Merchant, Uber Eats Manager: motivo
   obligatorio y qué pasa con el dinero antes de confirmar). El servidor decide (lib/pedido-cancelar.ts). */
function cancelarMerc(c: Ctx, x: MercadoVista): (Bloque | null)[] {
  const { E2, es } = c, out: (Bloque | null)[] = [];
  if (x.st === "cancelled" && x.cancelado) {
    const m = motivoAlNegocio(x.cancelado.m, x.cancelado.t, tieneCobros(c));
    return [{ type: "note", tone: "ink", icon: "close", t: `${x.cancelado.noEntrega ? E2("No se pudo entregar", "Could not deliver") : E2("Cancelado", "Cancelled")}: ${es ? m.es : m.en}.` }];
  }
  if (x.st !== "confirmed" || !["preparando", "pesado", "listo"].includes(x.detalle ?? "") || x.reparto?.recogido || !puedeCerrar(c)) return out;
  const key = `cxm:${x.numero}`, h = c.ui[key] as { m: MotivoCxNeg | null; t: string } | null | undefined;
  if (!h) return [{ type: "acts", pt: "4px", items: [{ l: E2("Cancelar pedido", "Cancel order"), v: "secondary", icon: "close", off: c.pending, onClick: () => c.setUi({ [key]: { m: null, t: "" } }) }] }];
  const partes = [x.local ? E2("Pagaba en el mercado: no hay dinero que devolver.", "They were paying at the market: there is no money to refund.") : x.t.caida ? E2("Su tarjeta no se dejó cobrar; lo que ya se haya cobrado se le devuelve entero.", "Their card could not be charged; anything already charged is refunded in full.") : E2("Lo retenido en su tarjeta se suelta; lo que ya se haya cobrado se le devuelve entero.", "The hold on their card is released; anything already charged is refunded in full."),
    E2("El cliente recibe el aviso con el motivo.", "The client gets the notice with the reason."),
    x.reparto?.rep ? E2(`${x.reparto.rep.nombre} deja de verlo en su app y recibe el aviso.`, `${x.reparto.rep.nombre} stops seeing it in their app and gets the notice.`) : "",
    E2("No se puede deshacer.", "This cannot be undone.")].filter(Boolean).join(" ");
  const tOk = h.m !== "otro" || (h.t.trim().length >= OTRO_MIN && h.t.trim().length <= OTRO_MAX);
  out.push({ type: "group", k: E2("CANCELAR PEDIDO", "CANCEL ORDER") });
  out.push({ type: "chips", k: E2("¿POR QUÉ? · LO VE EL CLIENTE", "WHY? · THE CLIENT SEES IT"), items: MOTIVOS_CX_NEG.filter((m) => m !== "saturado").map((m) => /* A-1 · en un mercado no hay cocina */ ({ l: es ? MOTIVO_CX_NEG_L[m].es : MOTIVO_CX_NEG_L[m].en, v: h.m === m ? "selected" : "filter", onClick: () => c.setUi({ [key]: { ...h, m } }) })) });
  if (h.m === "otro") out.push({ type: "field", k: E2("CUÉNTALE EL MOTIVO", "TELL THEM THE REASON"), val: h.t, max: OTRO_MAX, count: `${h.t.length}/${OTRO_MAX}`, onChange: (v: string) => c.setUi({ [key]: { ...h, t: v.slice(0, OTRO_MAX) } }) });
  out.push({ type: "note", tone: "danger", icon: "warning", t: partes });
  out.push({ type: "acts", items: [
    { l: E2("Sí, cancelar", "Yes, cancel"), v: "primary", icon: "close", off: c.pending || !h.m || !tOk,
      onClick: () => c.run(() => mercCancelarNegocio(c.d.id, x.numero, h.m ?? "", h.t), (r: { devolucion?: DevCuenta }) => { const t = textoPanelCancelar(r?.devolucion); return `${E2("Pedido cancelado.", "Order cancelled.")} ${E2(t.es, t.en)}`; }, () => c.setUi({ [key]: null })) },
    { l: E2("No, volver", "No, go back"), v: "ghost", off: c.pending, onClick: () => c.setUi({ [key]: null }) }] });
  return out;
}

export function mercadoDetalle(c: Ctx): Sec {
  if (c.mped?.may?.det) return mayoreoDetalle(c, c.mped.may.det);
  const { E2, es, ui } = c, x = c.mped?.det, nm = (b: Bi) => (es ? b.es : b.en || b.es);
  if (!x) return { blocks: [{ type: "head", t: E2("Pedido no encontrado", "Order not found"), onBack: c.closeDet }, { type: "empty", icon: "bag", t: E2("Ese pedido no existe", "That order does not exist"), s: E2("Puede ser de otro negocio.", "It may belong to another business.") }], ed: null };
  const t = x.t, D = x.detalle, sobra = t.mas > 0 || !!x.pideOk, pesando = x.st === "confirmed" && (D === "preparando" || D === "pesado") && !x.aprobado;
  // Mientras falte algo por pesar, lo que hay es el estimado: no se llama «peso real» ni «total real», y no se manda al cliente.
  const conPeso = x.lineas.some((l) => l.peso); // CAT-7 · sin nada por libra no se habla de pesar
  const faltan = x.st === "pending" || x.st === "confirmed" ? x.lineas.filter((l) => l.peso && l.st === "ok" && l.lbReal == null).length : 0;
  const stL = x.st === "pending" ? E2("POR ACEPTAR", "TO ACCEPT") : x.st === "confirmed" ? ({ preparando: x.corrige ? E2("FALTA MANDARLO", "SEND IT AGAIN") : conPeso ? E2("POR PESAR", "TO WEIGH") : E2("POR PREPARAR", "TO PREPARE"), pesado: E2("ESPERA AL CLIENTE", "AWAITING CLIENT"), listo: E2("LISTO", "READY"), camino: E2("EN CAMINO", "ON THE WAY") } as Record<string, string>)[D ?? ""] ?? ""
    : x.st === "done" ? (D === "devuelto" ? E2("DEVUELTO A LA TIENDA", "RETURNED TO STORE") : E2("ENTREGADO", "DONE")) : x.st === "declined" ? E2("NO PUDISTE", "DECLINED") : x.st === "expired" ? E2("VENCIÓ", "EXPIRED") : E2("CANCELADO", "CANCELLED");
  const subL = ({ call: E2("Llámame", "Call me"), similar: E2("Uno parecido, con su OK", "A similar one, with their OK"), no: E2("No sustituir", "Do not substitute") } as Record<string, string>)[x.sub] ?? x.sub;
  // Lo que contestó el servidor manda: «Mandar» o «Listo» sobre un pedido del que no quedó nada lo cierra, y se dice eso.
  const dicho = (t: string) => (r: { mensaje?: Bi } | null) => (r?.mensaje ? (c.es ? r.mensaje.es : r.mensaje.en) : t);
  const out: (Bloque | null)[] = [
    cabezaDe(c, c.mped?.hoy?.find((z) => z.numero === x.numero)?.who ?? "", x.numero, { type: "head", eye: `${E2("PEDIDO DEL MERCADO", "MARKET ORDER")} · ${stL}`, t: x.numero, s: `${x.modo === "delivery" ? E2("Envío", "Delivery") : E2("Recoger", "Pickup")} · ${new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "America/New_York", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(x.cuando)).replace(/\./g, "")}`, onBack: c.closeDet }),
    { type: "kv", items: [{ k: E2("ESTIMADO", "ESTIMATE"), v: money(t.est) }, faltan ? { k: E2("TOTAL", "TOTAL"), v: E2("Por pesar", "To weigh") } : { k: conPeso ? E2("PESO REAL", "REAL TOTAL") : E2("TOTAL", "TOTAL"), v: money(t.real) }, x.sinCobro && tieneCobros(c) ? (t.cobrado ? { k: E2("COBRADO", "CHARGED"), v: money(t.cobrado) } : { k: E2("PAGO", "PAYMENT"), v: rotuloPago("confirmed", "failed", E2)! }) : { k: x.local || !tieneCobros(c) ? E2("PAGA", "PAYS") : E2("RETENIDO", "HELD"), v: x.local ? E2("En el mercado", "At the market") : segunCobros(c, money(t.ret), E2("En la app", "In the app")) }, { k: E2("SI ALGO NO HAY", "IF SOMETHING IS OUT"), v: subL }] },
    x.nota ? { type: "note", tone: "ink", icon: "bubble", t: `«${x.nota}»` } : null,
  ];
  out.push(avisoTarde(c, x.tarde));
  if (x.sinCobro && !tieneCobros(c)) out.push({ type: "note", tone: "warn", icon: "info", t: E2("El pago no está confirmado: no lo entregues ni lo envíes todavía. Avísale a quien lleva los cobros.", "The payment is not confirmed: do not hand it over or send it yet. Tell whoever handles payments.") });
  else if (x.sinCobro) {
    const AVISA = E2("Si no la pone, avísale a quien lleva los cobros.", "If they do not add one, tell whoever handles payments.");
    const enTienda = tieneCobros(c) && x.sinCobroTienda && x.modo !== "delivery" && (D === "pesado" || D === "listo");
    out.push({ type: "note", tone: "warn", icon: "card", t: `${E2(`El cobro no está confirmado: no lo entregues ni lo envíes todavía. Ya le pedimos otra tarjeta al cliente.`, `The payment is not confirmed: do not hand it over or send it yet. We already asked the client for another card.`)} ${enTienda ? E2("También puedes cobrarle en la tienda o cancelar el pedido.", "You can also charge them at the store or cancel the order.") : D === "camino" && puedeCerrar(c) ? E2("Si no la pone, ciérralo con «No se pudo entregar».", "If they do not add one, close it with “Could not deliver”.") : x.st === "pending" ? E2("Si no la pone, toca «No puedo».", "If they do not add one, tap “I can’t”.") : puedeCerrar(c) ? E2("Si no la pone, cancela el pedido.", "If they do not add one, cancel the order.") : AVISA}` });
    if (!enTienda && puedeCerrar(c) && x.tiendaNo && x.modo !== "delivery" && (D === "pesado" || D === "listo")) out.push({ type: "note", tone: "ink", icon: "info", t: x.tiendaNo === "cargos" ? E2("Este no se puede cobrar en la tienda: lleva cargos de la app. Puedes esperar la otra tarjeta o cancelarlo; al cancelar no se le cobra nada.", "This one can't be charged at the store: it includes app fees. You can wait for the other card or cancel it; if you cancel, they are not charged.") : E2("Este no se puede cobrar en la tienda: una parte ya se cobró en la app. Puedes esperar la otra tarjeta o cancelarlo.", "This one can't be charged at the store: part of it was already charged in the app. You can wait for the other card or cancel it.") });
    if (enTienda) out.push({ type: "acts", items: [{ l: E2("Cobrarle en la tienda", "Charge them at the store"), v: "secondary", icon: "dollar", off: c.pending, onClick: () => c.run(() => mercEnTienda(c.d.id, x.numero), (r: { monto?: number }) => E2(`Listo: paga ${money(r?.monto ?? 0)} en la tienda y ya lo sabe.`, `Done: they pay ${money(r?.monto ?? 0)} at the store and they know.`)) }] });
  }
  if (x.corrige) out.push({ type: "note", tone: "warn", icon: "scale", t: E2("Cambiaste algo después de mandarlo: el cliente espera el nuevo total. Mándalo otra vez.", "You changed something after sending it: the client is waiting for the new total. Send it again.") });
  if (x.st === "declined" && x.rechazo) out.push({ type: "note", tone: "ink", icon: "close", t: `${E2("No lo aceptaste", "You declined it")}: ${nm(x.rechazo)}.` });
  // C-4a · «No puedo» pide el motivo; aceptado y no listo, «Más minutos».
  if (x.st === "pending") out.push(...rechazoBloques(c, { numero: x.numero, entrega: x.modo === "delivery", tarjeta: !x.local, rechazar: (m) => c.run(() => mercPaso(c.d.id, x.numero, "rechazar", m), (r) => (r?.soltada ? notaAlSoltar(r.soltada, "negocio", E2) : r?.mensaje ? (c.es ? r.mensaje.es : r.mensaje.en) : E2("Listo: el cliente ya lo sabe.", "Done: the client knows."))) }));
  if (x.st === "pending" && !rechazoAbierto(c, x.numero)) out.push({ type: "acts", items: [
    { l: E2("Aceptar", "Accept"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => mercPaso(c.d.id, x.numero, "aceptar"), conPeso ? E2("Aceptado. Ahora arma y pesa.", "Accepted. Now prepare and weigh.") : E2("Aceptado. Ahora prepáralo.", "Accepted. Now prepare it.")) },
    { l: E2("No puedo", "I can’t"), v: "secondary", icon: "close", off: c.pending, onClick: () => abrirRechazo(c, `merc:${x.numero}`, x.numero) }] });
  // Líneas: pesar con foto, «no hay» (quitar o proponer).
  const L = x.lineas.filter((l) => l.st !== "removed");
  out.push({ type: "group", k: E2("SUS PRODUCTOS", "THEIR PRODUCTS") });
  for (const l of L) {
    const prop = x.props.find((p) => p.line === l.id);
    const s = l.st === "out" ? (prop ? E2(`No hay · propusiste ${nm(prop.name)} · espera al cliente`, `Out · you proposed ${nm(prop.name)} · awaiting client`) : E2("No hay · no se cobra", "Out · not charged"))
      : l.peso ? (l.lbReal != null ? E2(`Pidió ${l.lb} lb · pesó ${l.lbReal} lb`, `Asked ${l.lb} lb · weighed ${l.lbReal} lb`) : E2(`${l.lb} lb · por pesar`, `${l.lb} lb · to weigh`)) : `× ${l.q}`;
    out.push({ type: "rows", items: [{ key: l.id, icon: l.peso ? "scale" : "bag", t: `${nm(l.name)}${l.subOf ? E2(" · cambio aceptado", " · accepted swap") : ""}`, s,
      r: l.st === "out" ? money(0) : money(l.lbReal != null || !l.peso ? l.final : l.est), tag: l.peso && l.lbReal == null && l.st === "ok" ? E2("PESAR", "WEIGH") : null, tone: "action", chev: false }] });
    // P-1 · Lo que pidió para esta línea, destacado para quien corta y pesa. En solo lectura la nota llega null: queda solo lo elegido.
    const pide = [opcionesTexto(l.opc, es, l.peso), l.nota ? `${E2("Nota", "Note")}: «${l.nota}»` : ""].filter(Boolean).join(" · ");
    if (pide) out.push({ type: "note", tone: "warn", icon: "edit", t: pide });
    if (!pesando || l.st !== "ok") continue;
    const k = `mw:${l.id}`, w = (ui[k] as { lb: string; foto: { id: string; url: string } | null } | undefined) ?? { lb: l.lbReal != null ? String(l.lbReal) : "", foto: null };
    if (l.peso) {
      out.push(cajaCantidad(E2, { k: `${E2("PESO REAL · LB", "REAL WEIGHT · LB")} · ${nm(l.name).toUpperCase()}`, val: w.lb, decimales: 3, ph: String(l.lb), onChange: (v) => c.setUi({ [k]: { ...w, lb: v } }) }));
      out.push({ type: "photos", k: `${E2("FOTO DE LA BALANZA · OBLIGATORIA", "SCALE PHOTO · REQUIRED")} · ${nm(l.name).toUpperCase()}`, cols: 3, items: w.foto ? [{ key: w.foto.id, bg: `url("${w.foto.url}")` }] : (l.foto ? [{ key: l.foto, bg: `url("${l.foto}")`, tag: E2("GUARDADA", "SAVED") }] : []),
        addL: `${E2("Foto de", "Photo of")} ${nm(l.name)}`, onAdd: () => c.pickFiles(false, async (fs) => { const r = await subirFoto(fotoDe("request", fs[0]!), "privado"); if (r.ok && r.id && r.url) c.setUi({ [k]: { ...w, foto: { id: r.id, url: r.url } } }); else c.toast(r.mensaje ? r.mensaje[es ? "es" : "en"] : E2("No se pudo subir la foto.", "Couldn’t upload the photo.")); }) });
    }
    const elegir = ui.mNoHay === l.id;
    out.push({ type: "acts", items: [
      ...(l.peso ? [{ l: `${E2("Guardar peso de", "Save weight of")} ${nm(l.name)}`, v: "primary" as const, icon: "scale", off: c.pending || !w.lb || !w.foto, onClick: () => c.run(() => mercPesar(c.d.id, x.numero, l.id, w.lb, w.foto!.id), E2("Peso guardado con su foto.", "Weight saved with its photo."), () => c.setUi({ [k]: undefined })) }] : []),
      { l: `${E2("No hay", "Out of")} ${nm(l.name)}`, v: "secondary", icon: "warning", off: c.pending, onClick: () => c.setUi({ mNoHay: elegir ? null : l.id }) }] });
    if (elegir) {
      const P = (c.mped?.prods ?? []).filter((p) => !L.some((z) => z.name.es === p.name.es));
      out.push({ type: "note", tone: "info", t: x.sub === "no" ? E2("Pidió no sustituir: quítalo.", "They asked not to substitute: remove it.") : x.sub === "call" ? E2("Pidió que lo llames. Si acepta un cambio, propónlo aquí; si no contesta en 10 min, se quita.", "They asked you to call. If they accept a swap, propose it here; if no answer in 10 min, it is removed.") : E2("Propón uno parecido: lo acepta en 10 min o se quita.", "Propose a similar one: they accept within 10 min or it is removed.") },
        { type: "acts", items: [{ l: E2("Quitar · no se cobra", "Remove · not charged"), v: "secondary", icon: "close", off: c.pending, onClick: () => c.run(() => mercNoHay(c.d.id, x.numero, l.id, null), E2("Quitado: no se cobra.", "Removed: not charged."), () => c.setUi({ mNoHay: null })) }] });
      if (x.sub !== "no" && P.length) out.push({ type: "rows", k: E2("PROPONER EN SU LUGAR", "PROPOSE INSTEAD"), items: P.slice(0, 12).map((p): Fila => ({ key: `s${p.id}`, icon: p.k === "peso" ? "scale" : "bag", t: nm(p.name), r: `${money(p.cents)}${p.k === "peso" ? "/lb" : ""}`, compact: true, chev: true,
        onClick: () => c.run(() => mercNoHay(c.d.id, x.numero, l.id, p.id), E2("Propuesto: el cliente tiene 10 minutos.", "Proposed: the client has 10 minutes."), () => c.setUi({ mNoHay: null })) })) });
    }
  }
  if (pesando && faltan) {
    out.push({ type: "note", tone: "ink", icon: "scale", t: E2(`Estimado ${money(t.est)} · ${faltan === 1 ? "falta 1 producto" : `faltan ${faltan} productos`} por pesar.`, `Estimate ${money(t.est)} · ${faltan} ${faltan === 1 ? "item" : "items"} left to weigh.`) });
    out.push({ type: "acts", items: [{ l: E2(`Mandar al cliente · faltan ${faltan} por pesar`, `Send to the client · ${faltan} left to weigh`), v: "primary", icon: "check", off: true, onClick: () => c.run(() => mercPaso(c.d.id, x.numero, "mandar"), dicho(conPeso ? E2("Mandado: el cliente ve el peso y las fotos.", "Sent: the client sees the weight and photos.") : E2("Mandado: el cliente ve el total.", "Sent: the client sees the total."))) }] });
  } else if (pesando) {
    out.push({ type: "note", tone: "ink", icon: "scale", t: x.local ? E2(`Total real ${money(t.real)} · lo paga en el mercado.`, `Real total ${money(t.real)} · paid at the market.`) : !tieneCobros(c) ? !sobra ? E2(`Total real ${money(t.real)}.`, `Real total ${money(t.real)}.`)
      : x.okMas != null ? E2("Pediste su OK por el total nuevo: tiene 10 minutos para contestar. Si no contesta o dice que no, corta menos y manda el peso otra vez.", "You asked their OK for the new total: they have 10 minutes to answer. If they do not answer or say no, cut less and send the weight again.")
      : x.noMas ? E2(`El cliente no aprobó un total mayor: corta menos o quítalo, y manda el peso otra vez (total real ${money(t.real)}).`, `The client did not approve a higher total: cut less or remove it, and send the weight again (real total ${money(t.real)}).`)
      : x.sinCobro ? E2(`El total real (${money(t.real)}) pasa lo que el cliente aprobó: corta menos y manda el peso otra vez.`, `The real total (${money(t.real)}) is over what the client approved: cut less and send the weight again.`)
      : E2(`El total real (${money(t.real)}) pasa lo que el cliente aprobó: corta menos o pide su OK.`, `The real total (${money(t.real)}) is over what the client approved: cut less or ask their OK.`) : t.mas > 0 ? (x.okEspera ? E2(`Pediste su OK por ${money(x.okEspera.mas)} más, pero su tarjeta ya no se deja cobrar: primero tiene que poner otra. Si no la pone, corta menos y manda el peso otra vez.`, `You asked their OK for ${money(x.okEspera.mas)} more, but their card can no longer be charged: they first have to add another one. If they do not, cut less and send the weight again.`) : x.okMas != null ? E2(`Pediste su OK por ${money(x.okMas)} más: tiene 10 minutos para contestar. Si no contesta o dice que no, corta menos y manda el peso otra vez.`, `You asked their OK for ${money(x.okMas)} more: they have 10 minutes to answer. If they do not answer or say no, cut less and send the weight again.`) : x.sinCobro ? x.noMas ? E2(`Sin su OK para pagar más: corta menos y manda el peso otra vez (total real ${money(t.real)}, aceptado ${money(t.ret)}). El cobro espera a que ponga otra tarjeta.`, `Without their OK to pay more: cut less and send the weight again (real total ${money(t.real)}, agreed ${money(t.ret)}). The charge waits for another card.`) : E2(`El total real (${money(t.real)}) pasa en ${money(t.mas)} lo que el cliente aceptó (${money(t.ret)}): corta menos. Para pedir su OK por más, primero tiene que poner otra tarjeta.`, `The real total (${money(t.real)}) is ${money(t.mas)} over what the client agreed to (${money(t.ret)}): cut less. To ask their OK for more, they first have to add another card.`) : x.noMas ? x.noMasSolo ? E2(`No contestó a tiempo: no se cobra más de lo retenido. Corta menos o quítalo, y manda el peso otra vez (total real ${money(t.real)}, retenido ${money(t.ret)}).`, `No answer in time: nothing over the hold is charged. Cut less or remove it, and send the weight again (real total ${money(t.real)}, held ${money(t.ret)}).`) : E2(`No quiso pagar más: corta menos y manda el peso otra vez (total real ${money(t.real)}, retenido ${money(t.ret)}).`, `They did not want to pay more: cut less and send the weight again (real total ${money(t.real)}, held ${money(t.ret)}).`) : E2(`El total real (${money(t.real)}) pasa lo retenido (${money(t.ret)}) por ${money(t.mas)}: corta menos o pide su OK. Sin su OK no se cobra más.`, `The real total (${money(t.real)}) is over the hold (${money(t.ret)}) by ${money(t.mas)}: cut less or ask their OK. Without their OK no more is charged.`)) : x.sinCobro ? E2(`Total real ${money(t.real)}.`, `Real total ${money(t.real)}.`) : E2(`Total real ${money(t.real)} de ${money(t.ret)} retenidos.`, `Real total ${money(t.real)} of ${money(t.ret)} held.`) });
    const pedirMas = !x.local && sobra && !(x.sinCobro && !tieneCobros(c)) && x.okMas == null && !t.caida;
    if (pedirMas) out.push({ type: "acts", items: [{ l: x.pideOk ? E2("Pedir su OK", "Ask their OK") : `${E2("Pedir OK por ", "Ask OK for ")}${money(t.mas)}${E2(" más", " more")}`, v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => mercPaso(c.d.id, x.numero, "mas"), dicho(E2("Mandado: el cliente ve el peso y te dice si está bien pagar más.", "Sent: the client sees the weight and tells you if paying more is OK."))) }] });
    else if (D === "preparando" || (D === "pesado" && x.noMas && !sobra)) out.push({ type: "acts", items: [{ l: E2("Mandar al cliente", "Send to the client"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => mercPaso(c.d.id, x.numero, "mandar"), dicho(conPeso ? E2("Mandado: el cliente ve el peso y las fotos.", "Sent: the client sees the weight and photos.") : E2("Mandado: el cliente ve el total.", "Sent: the client sees the total."))) }] });
  }
  // 9n · Con repartidores en la app, el envío queda «listo para el repartidor»; sin ellos, «Va en camino» como antes.
  const conRep = x.modo === "delivery" && !!x.reparto?.conRepartidores;
  if (x.st === "confirmed" && D === "pesado" && (x.local || (!sobra && !x.noMas))) out.push({ type: "acts", items: [{ l: x.modo === "delivery" ? (conRep ? E2("Está listo · para el repartidor", "Ready · for the driver") : E2("Va en camino", "On the way")) : E2("Está listo", "It’s ready"), v: "primary", icon: x.modo === "delivery" ? "truck" : "bag", off: c.pending,
    onClick: () => c.run(() => mercPaso(c.d.id, x.numero, "listo"), dicho(conRep ? E2("Listo: ya se puede ofrecer a tus repartidores.", "Done: it can now be offered to your drivers.") : E2("Listo: el cliente lo sabe.", "Done: the client knows."))) }] });
  out.push(...minutosBloques(c, x.numero, x.masMin));
  out.push(...repartoMerc(c, x));
  // 9al-7 · Con alcohol: las revisiones de identificación y, para recoger, «Revisar identificación» antes de «Lo recogió» (AlcoholPanel.tsx; la base lo exige).
  const alc = c.alc?.pedido && c.alc.pedido.numero === x.numero ? c.alc.pedido : null;
  if (alc) out.push(...alcoholPedido(c, alc));
  const propio = x.modo !== "delivery" || (D === "camino" && !x.reparto?.rep);
  if (x.st === "confirmed" && (D === "listo" || D === "camino") && propio && !c.mped?.drive?.vivo) out.push({ type: "acts", items: [{ l: x.modo === "delivery" ? E2("Entregado", "Delivered") : E2("Lo recogió", "Picked up"), v: "primary", icon: "check", off: c.pending || (!!alc && alc.modo !== "delivery" && !alc.ok), onClick: () => c.run(() => mercPaso(c.d.id, x.numero, "entregado"), dicho(E2("Listo.", "Done."))) }] });
  if (t.cobrado) out.push({ type: "note", tone: "ok", icon: "check", t: E2(`Cobrado ${money(t.cobrado)}${t.liberado ? ` · liberado ${money(t.liberado)}` : ""}.`, `Charged ${money(t.cobrado)}${t.liberado ? ` · released ${money(t.liberado)}` : ""}.`) });
  // A-1 · «No se pudo entregar». Si la ayuda contestó que se cierra así (lo retenido no se «devuelve»), sale junto a la ayuda con el motivo ya elegido.
  const cerrar = !!ui[`cerrar:${x.numero}`], noEnt = noEntregaBloques(c, { numero: x.numero, v: x.noEntrega, cosa: "pedido", desde: cerrar ? "enc_no_llevado" : undefined, accion: (m, visto) => mercNoEntregado(c.d.id, x.numero, m, visto) });
  if (!cerrar) out.push(...noEnt);
  out.push(...cancelarMerc(c, x));
  out.push(...ayudaCita(c, x.numero, E2("el cliente", "the client")));
  if (cerrar) out.push(...noEnt);
  out.push({ type: "rows", k: E2("LÍNEA DE TIEMPO", "TIMELINE"), items: x.eventos.filter((e) => e.t.es).map((e, i): Fila => ({ key: `e${i}`, icon: "clock", t: nm(e.t), s: new Date(e.at).toLocaleTimeString(es ? "es-US" : "en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }), compact: true, chev: false })) });
  return { blocks: out, ed: null };
}
