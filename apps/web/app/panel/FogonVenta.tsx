"use client";
/* F-3 · Una venta con pedidos dentro (dibujos panel-fogon-cancelar, -avisar, -mano y -codigo): cancelarla, avisar a quienes pidieron, armar un pedido a mano y la hoja donde se entrega con código.
   Lo que se puede hacer lo decide el servidor (acciones-fogon.ts). Comparado (BU): Hotplate (avisar a los clientes de una venta y enlace de pago) y Square (enlace de cobro que vence). */
import { useEffect, useRef, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as UI from "@tolatino/ui";
import { fotoFondo, PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { leerEntero, usd } from "@/lib/dinero-comun";
import { horaPared } from "@/lib/encargos-comun";
import type { LineaIn } from "@/lib/fogon";
import type { CambiarF, ManoF, SinMarcarF } from "@/lib/fogon-panel-lee";
import { compartir as compartirNativo } from "@/lib/nativo/compartir";
import { fogonAbierta, fogonAvisar, fogonCancelar, fogonCantidades, fogonEntregado, fogonMano, fogonQuitarEnlace } from "./acciones-fogon";
import { pedidoCancelar, pedidoNoRecogido } from "./acciones-pedidos";
import { diaChip, dos, enZona, grupo, momento, puedeCancelar, type FogData, type Lista } from "./Fogon";
import type { Ctx } from "./Panel";

const { Icon, TimeSlots } = UI as unknown as Record<"Icon" | "TimeSlots", ComponentType<any>>; // eslint-disable-line @typescript-eslint/no-explicit-any
const bi = (c: Ctx, b: { es: string; en: string }) => (c.es ? b.es : b.en || b.es);
const alaLista = (c: Ctx) => c.nav(`/panel/${c.d.id}/fogon`);
const noEsta = (c: Ctx, t: string): Bloque[] => [{ type: "head", onBack: () => alaLista(c), eye: "FOGÓN", t }, { type: "empty", icon: "calendar", t: c.E2("Esa venta ya no permite esto", "That sale no longer allows this"), s: c.E2("Vuelve a la lista para ver cómo está.", "Go back to the list to see how it stands.") }];

const OTRO_MAX = 120, MOTIVOS: [string, string, string][] = [["agotado", "Se acabó un producto", "An item ran out"], ["cierre", "Cierre imprevisto", "Unexpected closure"], ["saturado", "La cocina no da abasto", "The kitchen is overwhelmed"], ["otro", "Otro motivo", "Other reason"]];
/* ── Su día ya pasó y quedó sin marcar ── Se lo entregué, no lo recogió o devolver. Hasta entonces su dinero espera. La misma pieza en «Quién recoge», al cancelar la venta y en el detalle del pedido.
   Comparado (BU): Uber Eats y DoorDash (lo que nadie recogió se cierra sin devolver y el cliente puede reclamar) y Square (marcar cumplido un pedido atrasado). */
export function despuesBloques(c: Ctx, p: { numero: string; quien: string; total: number }, alTerminar?: () => void): Bloque[] {
  const { E2 } = c, k = `fgD:${p.numero}`, v = c.ui[k] as { q: "entregado" | "no_recogido" | "devolver"; m?: string; t?: string } | null | undefined, m = usd(p.total), quien = p.quien || E2("El cliente", "The customer");
  const por: Bloque = { type: "note", tone: "warn", icon: "clock", t: E2("Su día ya pasó y nadie lo marcó. Di qué pasó: hasta entonces su dinero no sale.", "Its day has passed and nobody marked it. Say what happened: until then its money is not paid out.") };
  if (!puedeCancelar(c)) return [por, { type: "note", tone: "info", icon: "lock", t: E2("Cerrarlo decide qué pasa con el dinero: lo hace el dueño o quien tiene «Cobros».", "Closing it decides what happens to the money: the owner or someone with “Payments” does it.") }];
  const elige = (q: "entregado" | "no_recogido" | "devolver") => c.setUi({ [k]: { q } }), fin = () => { c.setUi({ [k]: null }); alTerminar?.(); };
  const volver = { l: E2("Volver", "Go back"), v: "secondary", off: c.pending, onClick: () => c.setUi({ [k]: null }) };
  if (!v) return [por, { type: "acts", items: [{ l: E2("Se lo entregué", "I handed it over"), v: "primary", icon: "check", off: c.pending, onClick: () => elige("entregado") }, { l: E2("No lo recogió", "They didn’t pick it up"), v: "secondary", icon: "close", off: c.pending, onClick: () => elige("no_recogido") },
    ...(p.total > 0 ? [{ l: E2(`Devolver ${m}`, `Refund ${m}`), v: "secondary", icon: "dollar", off: c.pending, onClick: () => elige("devolver") }] : [])] }];
  const siete = E2("Le avisamos y tiene 7 días para pedir ayuda si no fue así.", "We tell them, and they have 7 days to ask for help if that is not what happened.");
  if (v.q === "entregado") return [{ type: "note", tone: "info", icon: "info", t: `${E2(`Queda como entregado a ${quien} y su dinero sale con tu siguiente pago.`, `It is marked as handed over to ${quien}, and its money goes out with your next payout.`)} ${siete}` },
    { type: "acts", items: [{ l: E2("Sí, se lo entregué", "Yes, I handed it over"), v: "primary", icon: "check", off: c.pending, onClick: () => void c.run(() => fogonEntregado(c.d.id, p.numero), E2("Listo: quedó como entregado.", "Done: marked as handed over."), fin) }, volver] }];
  if (v.q === "no_recogido") return [{ type: "note", tone: "warn", icon: "info", t: `${E2("Se cierra sin devolver nada, porque la comida ya se hizo.", "It closes with no refund, because the food was already made.")} ${siete}` },
    { type: "acts", items: [{ l: E2("Sí, no lo recogió", "Yes, they didn’t pick it up"), v: "primary", icon: "check", off: c.pending, onClick: () => void c.run(() => pedidoNoRecogido(c.d.id, p.numero), E2("Listo: quedó como no recogido.", "Done: marked as not picked up."), fin) }, volver] }];
  const texto = v.t ?? "", poner = (x: { m?: string; t?: string }) => c.setUi((u) => ({ [k]: { ...(u[k] as object), ...x } }));
  return [{ type: "chips", k: E2("¿POR QUÉ? · LO VE TU CLIENTE", "WHY? · YOUR CUSTOMER SEES IT"), items: MOTIVOS.map(([x, es, en]) => ({ l: E2(es, en), v: v.m === x ? "selected" : "filter", onClick: () => poner({ m: x }) })) },
    ...(v.m === "otro" ? [{ type: "field", k: E2("ESCRIBE EL MOTIVO", "WRITE THE REASON"), val: texto, max: OTRO_MAX, count: `${texto.length}/${OTRO_MAX}`, onChange: (t: string) => poner({ t }) } as Bloque] : []),
    { type: "note", tone: "warn", icon: "warning", t: E2(`Se le devuelven ${m} completos y cuenta en tu tasa de cancelaciones. No se puede deshacer.`, `${m} is refunded in full, and it counts in your cancellation rate. This can’t be undone.`) },
    { type: "acts", items: [{ l: E2(`Devolver ${m}`, `Refund ${m}`), v: "danger", icon: "dollar", off: c.pending || !v.m || (v.m === "otro" && texto.trim().length < 3), onClick: () => void c.run(() => pedidoCancelar(c.d.id, p.numero, v.m!, texto.trim()), E2("Listo: cancelado y devuelto.", "Done: cancelled and refunded."), fin) }, volver] }];
}

/* ── Cancelar la venta ── Dice cuánto vuelve y de qué días. Lo de días ya pasados sin marcar no se devuelve solo: primero se dice qué pasó con cada uno. */
export function cancelarBloques(c: Ctx, f: FogData): Bloque[] {
  const { E2 } = c, D = f.cancelar;
  if (!D) return noEsta(c, E2("Cancelar la venta", "Cancel the sale"));
  if (!puedeCancelar(c)) return [{ type: "head", onBack: () => alaLista(c), eye: E2("CANCELAR LA VENTA", "CANCEL THE SALE"), t: bi(c, D.venta.titulo) }, { type: "note", tone: "info", icon: "lock", t: E2("Cancelar una venta devuelve dinero: lo hace el dueño o quien tiene «Cobros».", "Cancelling a sale refunds money: the owner or someone with “Payments” does it.") }];
  const k = `fgC:${D.venta.id}`, v = (c.ui[k] as { m?: string; t?: string } | undefined) ?? {}, texto = v.t ?? "", otro = v.m === "otro", largo = texto.trim().length;
  const poner = (p: { m?: string; t?: string }) => c.setUi((u) => ({ [k]: { ...(u[k] as object | undefined), ...p } }));
  const cancelar = () => void c.run(() => fogonCancelar(c.d.id, D.venta.id, { motivo: v.m!, ...(otro ? { texto: texto.trim() } : texto.trim() ? { mensaje: texto.trim() } : {}) }),
    (r: { pedidos?: number; faltan?: number }) => { const n = (r.pedidos ?? 0) - (r.faltan ?? 0); return [E2(`Cancelada: se devolvió a ${n} ${n === 1 ? "pedido" : "pedidos"}`, `Cancelled: ${n} ${n === 1 ? "order" : "orders"} refunded`), r.faltan ? E2(`${r.faltan} siguen devolviéndose`, `${r.faltan} still being refunded`) : ""].filter(Boolean).join(" · "); },
    () => { c.setUi({ [k]: undefined }); alaLista(c); });
  const cabeza: Bloque = { type: "head", onBack: () => alaLista(c), eye: E2("CANCELAR LA VENTA", "CANCEL THE SALE"), t: bi(c, D.venta.titulo) };
  if (D.porMarcar.length) {
    const n = D.porMarcar.length, ab = D.porMarcar.find((x) => x.numero === c.ui.fgE && !x.entrega), que = (x: SinMarcarF) => x.lineas.map((l) => `${l.q} ${bi(c, l.n)}`).join(", ");
    return [cabeza, { type: "note", tone: "warn", icon: "warning", t: E2(`${n === 1 ? "1 pedido de un día que ya pasó sigue" : `${n} pedidos de días que ya pasaron siguen`} sin marcar. No se ${n === 1 ? "devuelve solo" : "devuelven solos"}: di primero qué pasó con ${n === 1 ? "él" : "cada uno"}.`, `${n === 1 ? "1 order from a past day is" : `${n} orders from past days are`} still open. ${n === 1 ? "It is" : "They are"} not refunded automatically: first say what happened to ${n === 1 ? "it" : "each one"}.`) },
      { type: "rows", k: E2("SIN MARCAR", "STILL OPEN"), cols: c.desk ? "repeat(2,minmax(0,1fr))" : undefined, items: D.porMarcar.map((x): Fila => ({ key: x.numero, icon: "bag", t: `${x.quien} · #${x.numero}`, s: que(x), m: `${diaChip(c, x.fecha)} · ${horaPared(x.hora)}${x.entrega ? E2(" · a domicilio", " · delivery") : ""}`.toUpperCase(), r: usd(x.total), onClick: () => (x.entrega ? c.nav(`/panel/${c.d.id}/hoy?det=ped:${x.numero}`) : c.setUi({ fgE: x.numero })) })) },
      ...(D.pedidos ? [{ type: "note", tone: "info", icon: "info", t: E2(`Después eliges el motivo y se devuelven ${usd(D.devuelve)} de ${D.pedidos === 1 ? "1 pedido que sigue" : `${D.pedidos} pedidos que siguen`} en pie: ${D.dias.map((d) => diaChip(c, d.fecha)).join(", ")}.`, `Then you choose the reason, and ${usd(D.devuelve)} is refunded for ${D.pedidos === 1 ? "1 order" : `${D.pedidos} orders`} still standing: ${D.dias.map((d) => diaChip(c, d.fecha)).join(", ")}.`) } as Bloque] : []),
      ...(ab ? [{ type: "pieza", el: <HojaFogon key={ab.numero} c={c} titulo={E2("Qué pasó", "What happened")} onCerrar={() => c.setUi({ fgE: null, [`fgD:${ab.numero}`]: null })} bloques={[{ type: "head", eye: `${E2("QUÉ PASÓ", "WHAT HAPPENED")} · #${ab.numero}`, t: ab.quien, s: `${que(ab)} · ${diaChip(c, ab.fecha)}` }, ...despuesBloques(c, ab, () => c.setUi({ fgE: null }))]} /> } as Bloque] : [])];
  }
  return dos(c,
    [cabeza,
      { type: "kv", cols: 2, items: [{ k: E2("PEDIDOS DENTRO", "ORDERS IN"), v: String(D.pedidos) }, { k: E2("SE DEVUELVE COMPLETO", "REFUNDED IN FULL"), v: usd(D.devuelve) }] },
      ...(D.dias.length ? [{ type: "rows", k: E2("DE QUÉ DÍAS", "FROM WHICH DAYS"), items: D.dias.map((d): Fila => ({ key: d.fecha, icon: "calendar", t: diaChip(c, d.fecha), s: E2(`${d.pedidos} ${d.pedidos === 1 ? "pedido" : "pedidos"}`, `${d.pedidos} ${d.pedidos === 1 ? "order" : "orders"}`), r: usd(d.devuelve), compact: true, chev: false })) } as Bloque] : []),
      ...(D.tarde ? [{ type: "note", tone: "warn", icon: "clock", t: E2(`${D.tarde === 1 ? "1 pedido de hoy ya pasó" : `${D.tarde} pedidos de hoy ya pasaron`} de su hora sin marcar. Si ya se entregó, márcalo en «Quién recoge» antes de cancelar: si no, también se devuelve.`, `${D.tarde === 1 ? "1 order from today is" : `${D.tarde} orders from today are`} past the pickup time and still open. If it was handed over, mark it in “Pickups” before cancelling: otherwise it is refunded too.`) } as Bloque] : [])],
    [{ type: "chips", k: E2("¿POR QUÉ? · LO VEN TUS CLIENTES", "WHY? · YOUR CUSTOMERS SEE IT"), items: MOTIVOS.map(([m, es, en]) => ({ l: E2(es, en), v: v.m === m ? "selected" : "filter", onClick: () => poner({ m }) })) },
      { type: "field", k: otro ? E2("MENSAJE PARA TUS CLIENTES", "MESSAGE TO YOUR CUSTOMERS") : E2("MENSAJE PARA TUS CLIENTES (OPCIONAL)", "MESSAGE TO YOUR CUSTOMERS (OPTIONAL)"), area: true, rows: 3, val: texto, count: `${texto.length}/${OTRO_MAX}`, max: OTRO_MAX, onChange: (t) => poner({ t }) }],
    [{ type: "note", tone: "warn", icon: "warning", t: E2("No se puede deshacer. Tú no cobras ni pagas nada por estos pedidos.", "This can’t be undone. You don’t collect or pay anything for these orders.") },
      { type: "acts", items: [{ l: E2("Cancelar la venta y devolver", "Cancel the sale and refund"), v: "danger", icon: "close", off: c.pending || !v.m || (otro && largo < 3), onClick: cancelar }, { l: E2("Volver", "Back"), v: "secondary", onClick: () => alaLista(c) }] }]);
}

/* ── Cambiar una venta prendida ── Cuánto hay (nunca menos de lo pedido o apartado), qué se agotó y cerrar los pedidos antes de tiempo.
   Comparado (BU): Shopify (lo comprometido aparte de lo disponible) y Square y Toast (marcar agotado de un toque, sin tocar la cantidad). */
export function cambiarBloques(c: Ctx, f: FogData): Bloque[] {
  const { E2 } = c, D = f.cambiar;
  if (!D) return noEsta(c, E2("Cambiar la venta", "Edit the sale"));
  const id = D.venta.id, k = `fgB:${id}`, q = (c.ui[k] as Record<string, number> | undefined) ?? {}, ed = c.ui.fgBE as string | null | undefined;
  type Con = { id: string; hay: number; vendido: number; apartado: number };
  const llave = (t: "p" | "g", x: Con) => `${t}${x.id}`, min = (x: Con) => x.vendido + x.apartado, hay = (t: "p" | "g", x: Con) => q[llave(t, x)] ?? x.hay;
  const poner = (t: "p" | "g", x: Con, n: number) => c.setUi((u) => ({ [k]: { ...(u[k] as object | undefined), [llave(t, x)]: Math.max(0, Math.min(100000, n)) } }));
  const dentro = (x: Con) => [E2(`${x.vendido} ${x.vendido === 1 ? "vendida" : "vendidas"}`, `${x.vendido} sold`), x.apartado ? E2(`${x.apartado} en carritos`, `${x.apartado} in carts`) : ""].filter(Boolean).join(" · ");
  const campo = (t: "p" | "g", x: Con, n: string): Bloque => ({ type: "field", k: `${E2("CUÁNTAS HAY EN TOTAL", "HOW MANY IN TOTAL")} · ${n.toUpperCase()}`, val: String(hay(t, x)), im: "numeric", max: 6, help: min(x) ? E2(`De ${min(x)} no baja: ya están pedidas o en un carrito.`, `It can’t go below ${min(x)}: they are ordered or in a cart.`) : undefined,
    onChange: (v) => { const r = leerEntero(v, { cero: true }); if (r.ok) poner(t, x, r.v); else if (!v.trim()) poner(t, x, 0); } });
  const cant = (t: "p" | "g", x: Con) => ({ qv: hay(t, x), onQm: () => poner(t, x, Math.max(min(x), hay(t, x) - 1)), onQp: () => poner(t, x, hay(t, x) + 1), onClick: () => c.setUi({ fgBE: ed === llave(t, x) ? null : llave(t, x) }) });
  const agotar = (p: CambiarF["productos"][number]) => void c.run(() => fogonCantidades(c.d.id, id, { productos: [{ id: p.id, off: !p.off }] }), p.off ? E2("Se vende otra vez.", "On sale again.") : E2("Agotado: nadie más lo puede pedir.", "Sold out: nobody else can order it."));
  const fila = (p: CambiarF["productos"][number]): Fila => ({ key: p.id, ...(p.foto ? { img: fotoFondo(p.foto, 360), imgW: "64px" } : { icon: "restaurant" }), t: bi(c, p.n), dim: p.off || !p.menu, chev: false,
    s: [dentro(p), p.esperan ? E2(`${p.esperan} en espera`, `${p.esperan} waiting`) : ""].filter(Boolean).join(" · "), m: !p.menu ? E2("YA NO ESTÁ EN TU MENÚ", "NO LONGER ON YOUR MENU") : p.grupo ? E2(`COMPARTE «${bi(c, p.grupo).toUpperCase()}»`, `SHARES “${bi(c, p.grupo).toUpperCase()}”`) : undefined,
    ...(p.off && p.menu ? { tag: E2("AGOTADO", "SOLD OUT"), tone: "neutral" } : {}), ...(p.off || !p.menu ? {} : cant("p", p)),
    ...(p.menu ? { acts: [{ l: p.off ? E2("Volver a vender", "Sell again") : E2("Marcar agotado", "Mark sold out"), v: "secondary", icon: p.off ? "check" : "close", off: c.pending, onClick: () => agotar(p) }] } : {}) });
  const conCampo = <X extends Con>(t: "p" | "g", L: X[], f2: (x: X) => Fila, n: (x: X) => string): Lista => { const i = L.findIndex((x) => ed === llave(t, x)); if (!L.length) return []; if (i < 0) return [{ type: "rows", items: L.map(f2) }];
    return [{ type: "rows", items: L.slice(0, i + 1).map(f2) }, campo(t, L[i]!, n(L[i]!)), i + 1 < L.length ? { type: "rows", items: L.slice(i + 1).map(f2) } : null]; };
  const cambio = <X extends Con>(t: "p" | "g", L: X[]) => L.filter((x) => q[llave(t, x)] !== undefined && q[llave(t, x)] !== x.hay).map((x) => ({ id: x.id, hay: q[llave(t, x)]! }));
  const P = cambio("p", D.productos.filter((p) => p.menu && !p.off)), G = cambio("g", D.grupos), esperan = D.productos.reduce((n, p) => n + p.esperan, 0);
  const guardar = () => void c.run(() => fogonCantidades(c.d.id, id, { productos: P, grupos: G }), E2("Cantidades guardadas.", "Quantities saved."), () => c.setUi({ [k]: undefined, fgBE: null }));
  const cierre = momento(c, enZona(D.venta.cierra, D.venta.tz)), abrir = (si: boolean) => void c.run(() => fogonAbierta(c.d.id, id, si), si ? E2("Abierta otra vez.", "Open again.") : E2("Pedidos cerrados.", "Orders closed."), () => c.setUi({ fgBC: null }));
  const vende = D.productos.filter((p) => p.suelto), suma = (g: (x: Con) => number) => vende.reduce((n, p) => n + g(p), 0);
  const izq: Lista = [
    ...(D.grupos.length ? [grupo(E2("CANTIDAD COMPARTIDA", "SHARED QUANTITY")), ...conCampo("g", D.grupos, (g): Fila => ({ key: g.id, icon: "restaurant", t: bi(c, g.n), s: dentro(g), chev: false, ...cant("g", g) }), (g) => bi(c, g.n))] : []),
    grupo(E2("PRODUCTOS · CUÁNTAS HAY EN TOTAL", "ITEMS · HOW MANY IN TOTAL")), ...conCampo("p", D.productos, fila, (p) => bi(c, p.n)),
    esperan ? { type: "note", tone: "info", icon: "clock", t: E2("Si subes la cantidad, se le ofrece primero a quien está en la lista de espera.", "If you raise the quantity, it is offered first to those on the waiting list.") } : null,
    { type: "acts", items: [{ l: E2("Guardar cantidades", "Save quantities"), v: "primary", icon: "check", off: c.pending || !(P.length + G.length), onClick: guardar }] }];
  const der: Lista = [
    { type: "kv", cols: 2, items: [{ k: E2("PEDIDOS", "ORDERS"), v: String(D.pedidos) }, { k: E2("VENDIDAS", "SOLD"), v: String(suma((x) => x.vendido)) }] },
    grupo(E2("CUÁNDO SE PUEDE PEDIR", "WHEN ORDERS ARE TAKEN")),
    ...(D.estado === "programada" ? [{ type: "note", tone: "info", icon: "clock", t: E2(`Todavía no abre. Los pedidos cierran el ${cierre}.`, `Not open yet. Orders close ${cierre}.`) } as Bloque]
      : D.reabre ? [{ type: "note", tone: "info", icon: "clock", t: E2(`Cerraste los pedidos antes de tiempo. Puedes volver a abrirlos hasta el ${cierre}.`, `You closed orders early. You can open them again until ${cierre}.`) } as Bloque, { type: "acts", items: [{ l: E2("Volver a abrir los pedidos", "Open orders again"), v: "secondary", icon: "check", off: c.pending, onClick: () => abrir(true) }] } as Bloque]
      : D.estado === "cerrada" ? [{ type: "note", tone: "info", icon: "clock", t: E2("Los pedidos ya cerraron.", "Orders are closed.") } as Bloque]
      : c.ui.fgBC === id ? [{ type: "note", tone: "warn", icon: "warning", t: E2("Nadie más podrá pedir. Los pedidos que ya tienes siguen igual, y quien está pagando ahora mismo puede terminar.", "Nobody else will be able to order. The orders you already have stay the same, and anyone paying right now can finish.") } as Bloque,
        { type: "acts", items: [{ l: E2("Sí, cerrar los pedidos", "Yes, close orders"), v: "primary", icon: "check", off: c.pending, onClick: () => abrir(false) }, { l: E2("Todavía no", "Not yet"), v: "secondary", off: c.pending, onClick: () => c.setUi({ fgBC: null }) }] } as Bloque]
      : [{ type: "note", tone: "info", icon: "clock", t: E2(`Se puede pedir hasta el ${cierre}.`, `Orders are open until ${cierre}.`) } as Bloque, { type: "acts", items: [{ l: E2("Cerrar los pedidos ya", "Close orders now"), v: "secondary", icon: "close", off: c.pending, onClick: () => c.setUi({ fgBC: id }) }] } as Bloque])];
  return dos(c, [{ type: "head", onBack: () => alaLista(c), eye: E2("CAMBIAR LA VENTA", "EDIT THE SALE"), t: bi(c, D.venta.titulo) }], izq, der);
}

/* ── Avisar a quienes pidieron ── Los números son personas distintas de cada grupo. */
const AVISO_MAX = 160;
export function avisarBloques(c: Ctx, f: FogData): Bloque[] {
  const { E2 } = c, D = f.avisar;
  if (!D) return noEsta(c, E2("Avisar a quienes pidieron", "Message everyone who ordered"));
  const k = `fgA:${D.venta.id}`, v = (c.ui[k] as { dia?: string | null; hora?: string | null; dom?: boolean; t?: string } | undefined) ?? {}, texto = v.t ?? "";
  const poner = (p: object) => c.setUi((u) => ({ [k]: { ...(u[k] as object | undefined), ...p } }));
  const personas = (L: typeof D.quienes) => new Set(L.map((q) => q.p)).size;
  const dias = [...new Map(D.quienes.map((q) => [q.dia, q.fecha])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const dia = dias.some(([id]) => id === v.dia) ? v.dia! : null, fecha = dias.find(([id]) => id === dia)?.[1];
  const delDia = D.quienes.filter((q) => !dia || q.dia === dia), horas = dia ? [...new Map(delDia.map((q) => [q.horaId, q.hora])).entries()] : [];
  const hora = !v.dom && horas.some(([id]) => id === v.hora) ? v.hora! : null, dom = !!v.dom && delDia.some((q) => q.dom);
  const n = personas(delDia.filter((q) => (!hora || q.horaId === hora) && (!dom || q.dom)));
  const chip = (l: string, on: boolean, onClick: () => void) => ({ l, v: on ? "selected" : "filter", onClick });
  const enviar = () => void c.run(() => fogonAvisar(c.d.id, { venta: D.venta.id, dia, hora, domicilio: dom, texto }),
    (r: { personas?: number }) => E2(`Aviso enviado a ${r.personas} ${r.personas === 1 ? "persona" : "personas"}.`, `Message sent to ${r.personas} ${r.personas === 1 ? "person" : "people"}.`), () => { c.setUi({ [k]: undefined }); alaLista(c); });
  const semana = fecha ? new Intl.DateTimeFormat(c.es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(`${fecha}T12:00:00Z`)) : "";
  return dos(c,
    [{ type: "head", onBack: () => alaLista(c), eye: bi(c, D.venta.titulo).toUpperCase(), t: E2("Avisar a quienes pidieron", "Message everyone who ordered") }],
    [dias.length > 1 ? { type: "chips", k: E2("DE QUÉ DÍA", "WHICH DAY"), items: [chip(`${dias.length === 2 ? E2("Los dos días", "Both days") : E2("Todos los días", "Every day")} · ${personas(D.quienes)}`, !dia, () => poner({ dia: null, hora: null })),
      ...dias.map(([id, f2]) => chip(`${diaChip(c, f2)} · ${personas(D.quienes.filter((q) => q.dia === id))}`, dia === id, () => poner({ dia: id, hora: null })))] } : null,
      { type: "chips", k: E2("A QUIÉNES", "TO WHOM"), items: [chip(`${dia ? E2(`Todo el ${semana}`, `All ${semana}`) : E2("Todos", "Everyone")} · ${personas(delDia)}`, !hora && !dom, () => poner({ hora: null, dom: false })),
        ...horas.map(([id, h]) => chip(`${horaPared(h)} · ${personas(delDia.filter((q) => q.horaId === id))}`, hora === id, () => poner({ hora: id, dom: false }))),
        ...(delDia.some((q) => q.dom) ? [chip(`${E2("A domicilio", "Delivery")} · ${personas(delDia.filter((q) => q.dom))}`, dom, () => poner({ dom: true, hora: null }))] : [])] },
      { type: "field", k: E2("TU AVISO", "YOUR MESSAGE"), area: true, rows: 4, val: texto, count: `${texto.length}/${AVISO_MAX}`, max: AVISO_MAX, onChange: (t) => poner({ t }) }],
    [grupo(E2("ASÍ LO VEN", "HOW THEY SEE IT")),
      { type: "rows", items: [{ key: "n", icon: "bell", t: D.negocio, s: texto || undefined, chev: false }] },
      D.quedan ? null : { type: "note", tone: "warn", icon: "warning", t: E2("Ya mandaste todos los avisos de esta venta", "You already sent every message for this sale") },
      { type: "acts", items: [{ l: E2(`Enviar a ${n} ${n === 1 ? "persona" : "personas"}`, `Send to ${n} ${n === 1 ? "person" : "people"}`), v: "primary", icon: "check", off: c.pending || !D.quedan || !n || texto.trim().length < 5, onClick: enviar }] }]);
}

/* ── Pedido a mano ── */
type Mano = { q?: Record<string, number>; ch?: Record<string, Record<string, number[]>>; s?: Record<string, Record<string, number>>; dia?: string; hora?: string; para?: string; horas?: number;
  creado?: { token: string; vence: string; total: number | null; para: string; cuando: { d: string; h: string }; modo: string } };
type P = ManoF["productos"][number];
export function manoBloques(c: Ctx, f: FogData): Bloque[] {
  const { E2 } = c, D = f.mano;
  if (!D) return noEsta(c, E2("Pedido a mano", "Manual order"));
  const k = `fgM:${D.venta.id}`, v = (c.ui[k] as Mano | undefined) ?? {};
  const poner = (p: (x: Mano) => Partial<Mano>) => c.setUi((u) => { const x = (u[k] as Mano | undefined) ?? {}; return { [k]: { ...x, ...p(x) } }; });
  const q = (id: string) => v.q?.[id] ?? 0, dias = [...new Set(D.horas.map((h) => h.fecha))], dia = dias.includes(v.dia ?? "") ? v.dia! : dias[0];
  const delDia = D.horas.filter((h) => h.fecha === dia), hora = delDia.find((h) => h.id === v.hora && !h.llena), dura = v.horas ?? 2;
  const vende = D.productos.filter((p) => p.suelto);
  const fila = (p: P): Fila => ({ key: p.id, ...(p.foto ? { img: fotoFondo(p.foto, 360), imgW: "64px" } : { icon: "restaurant" }), t: bi(c, p.nombre), chev: false,
    ...(p.quedan > 0 ? { s: E2(`${usd(p.precio)} · quedan ${p.quedan}`, `${usd(p.precio)} · ${p.quedan} left`), qv: q(p.id), onQm: () => poner((x) => ({ q: { ...x.q, [p.id]: Math.max(0, (x.q?.[p.id] ?? 0) - 1) } })),
      onQp: () => poner((x) => ({ q: { ...x.q, [p.id]: Math.min(p.quedan, 99, (x.q?.[p.id] ?? 0) + 1) } })) } : { s: E2("Agotado", "Sold out") }) });
  /* Debajo de un producto con cantidad: sus opciones y, si es una caja, sus sabores. */
  const opciones = (p: P): Lista => {
    const out: Lista = p.opciones.map((g): Bloque => ({ type: "chips", k: `${bi(c, g.name).toUpperCase()}${g.req ? "" : E2(" (OPCIONAL)", " (OPTIONAL)")}`, items: g.o.map((o, i) => { const sel = v.ch?.[p.id]?.[g.id] ?? [], on = sel.includes(i);
      return { l: `${c.es ? o.es : o.en || o.es}${o.cents ? ` +${usd(o.cents)}` : ""}`, v: on ? "selected" : "filter", onClick: () => poner((x) => { const s = x.ch?.[p.id]?.[g.id] ?? [], nuevo = s.includes(i) ? s.filter((z) => z !== i) : g.max === 1 ? [i] : s.length < g.max ? [...s, i] : s; return { ch: { ...x.ch, [p.id]: { ...x.ch?.[p.id], [g.id]: nuevo } } }; }) }; }) }));
    if (p.piezas) {
      const van = Object.values(v.s?.[p.id] ?? {}).reduce((a, n) => a + n, 0), suyos = p.sabores.map((id) => D.productos.find((x) => x.id === id)).filter((x): x is P => !!x);
      const mas = (id: string, d: number) => poner((x) => { const s = x.s?.[p.id] ?? {}, total = Object.values(s).reduce((a, n) => a + n, 0); return { s: { ...x.s, [p.id]: { ...s, [id]: Math.max(0, (s[id] ?? 0) + (d > 0 && total >= p.piezas! ? 0 : d)) } } }; });
      out.push({ type: "rows", k: E2(`ELIGE ${p.piezas} PIEZAS · VAN ${van}`, `CHOOSE ${p.piezas} PIECES · ${van} SO FAR`), items: suyos.map((s): Fila => ({ key: s.id, t: bi(c, s.nombre), compact: true, chev: false, qv: v.s?.[p.id]?.[s.id] ?? 0, onQm: () => mas(s.id, -1), onQp: () => mas(s.id, 1) })) });
    }
    return out;
  };
  const items: Lista = [];
  let tramo: Fila[] = [];
  const cierra = () => { if (tramo.length) items.push({ type: "rows", items: tramo }); tramo = []; };
  for (const p of vende) { tramo.push(fila(p)); if (q(p.id) && (p.opciones.length || p.piezas)) { cierra(); items.push(...opciones(p)); } }
  cierra();
  const lineas: LineaIn[] = vende.filter((p) => q(p.id) > 0).map((p) => ({ p: p.id, q: q(p.id), ...(p.opciones.length ? { ch: v.ch?.[p.id] ?? {} } : {}), ...(p.piezas ? { s: Object.entries(v.s?.[p.id] ?? {}).filter(([, n]) => n > 0).map(([id, n]) => ({ p: id, q: n })) } : {}) }));
  const crear = () => {
    if (!lineas.length) { c.toast(E2("Elige qué lleva.", "Choose what’s in it.")); return; }
    if (!hora) { c.toast(E2("Elige la hora.", "Pick the time.")); return; }
    const para = (v.para ?? "").trim();
    let listo: { enlace?: string; vence?: string; total?: number | null } = {};
    void c.run(async () => { const r = await fogonMano(c.d.id, { venta: D.venta.id, hora: hora.id, modo: D.modo, lineas, horas: dura, para: para || undefined }); if (r.ok) listo = r; return r; }, undefined,
      () => poner(() => ({ q: {}, ch: {}, s: {}, hora: undefined, para: "", creado: { token: listo.enlace!, vence: listo.vence!, total: listo.total ?? null, para, cuando: { d: hora.fecha, h: hora.hora }, modo: D.modo } })));
  };
  const recoge = D.modo === "pickup";
  const izq: Lista = [grupo(E2("QUÉ LLEVA", "ITEMS")), ...items,
    dias.length ? { type: "chips", k: recoge ? E2("RECOGE", "PICKUP") : E2("ENTREGA", "DELIVERY"), items: dias.map((d) => ({ l: diaChip(c, d), v: d === dia ? "selected" : "filter", onClick: () => poner(() => ({ dia: d, hora: undefined })) })) } : null,
    grupo(E2("HORA", "TIME")),
    delDia.length ? { type: "pieza", el: <TimeSlots slots={delDia.map((h) => (h.llena ? { t: `${horaPared(h.hora).replace(/ (AM|PM)$/, "")} · ${E2("Lleno", "Full")}`, taken: true } : { t: horaPared(h.hora), taken: false }))} selected={hora ? horaPared(hora.hora) : ""}
      onSelect={(t: string) => { const h = delDia.find((x) => !x.llena && horaPared(x.hora) === t); if (h) poner(() => ({ hora: h.id })); }} /> } : { type: "note", tone: "info", icon: "clock", t: E2("No queda ninguna hora por pedir.", "No time left to order.") },
    { type: "field", k: E2("NOMBRE PARA RECONOCERLO", "NAME TO RECOGNIZE IT"), val: v.para ?? "", max: 60, onChange: (t) => poner(() => ({ para: t })) },
    { type: "chips", k: E2("EL ENLACE DURA", "THE LINK LASTS"), items: [2, 12, 24].map((h) => ({ l: E2(`${h} horas`, `${h} hours`), v: dura === h ? "selected" : "filter", onClick: () => poner(() => ({ horas: h })) })) },
    { type: "acts", items: [{ l: E2("Crear enlace", "Create link"), v: "primary", icon: "plus", off: c.pending, onClick: crear }] }];
  const der: Lista = [], x = v.creado;
  if (x) {
    const url = `${location.origin}/venta/p/${x.token}`, vence = enZona(x.vence, D.venta.tz), hoy = vence.d === c.d.hoy.fecha;
    const copiar = () => void navigator.clipboard.writeText(url).then(() => c.toast(E2("Enlace copiado.", "Link copied.")), () => c.toast(E2("Este navegador no dejó copiar el enlace.", "This browser did not allow copying the link.")));
    der.push({ type: "group", k: x.para ? E2(`ENLACE LISTO · PARA ${x.para.toUpperCase()}`, `LINK READY · FOR ${x.para.toUpperCase()}`) : E2("ENLACE LISTO", "LINK READY"), first: true },
      { type: "rows", items: [{ key: "l", icon: "globe", t: `${location.host}/venta/p/${x.token.slice(0, 6)}…`, s: hoy ? E2(`Con este enlace paga. Vence hoy a las ${horaPared(vence.h)}.`, `They pay with this link. Expires today at ${horaPared(vence.h)}.`) : E2(`Con este enlace paga. Vence el ${momento(c, vence)}.`, `They pay with this link. Expires ${momento(c, vence)}.`), chev: false }] },
      { type: "kv", cols: 2, items: [{ k: x.modo === "pickup" ? E2("RECOGE", "PICKUP") : E2("ENTREGA", "DELIVERY"), v: `${diaChip(c, x.cuando.d)}, ${horaPared(x.cuando.h)}` }, { k: E2("PAGA", "PAYS"), v: x.total == null ? E2("Según la dirección", "Depends on the address") : usd(x.total) }] },
      { type: "acts", items: [{ l: E2("Copiar enlace", "Copy link"), v: "primary", icon: "check", onClick: copiar }, { l: E2("Compartir", "Share"), v: "secondary", icon: "share", onClick: () => void compartirNativo({ titulo: bi(c, D.venta.titulo), url }).then((r) => { if (r === "copiado") c.toast(E2("Enlace copiado.", "Link copied.")); }) }] });
  }
  if (D.enlaces.length) der.push(grupo(E2("ENLACES POR PAGAR", "UNPAID LINKS")), { type: "rows", items: D.enlaces.map((e): Fila => { const z = enZona(e.vence, D.venta.tz);
    return { key: e.apartado, icon: "clock", t: e.para || E2("Sin nombre", "No name"), s: E2(`Lleva ${e.unidades} · vence ${z.d === c.d.hoy.fecha ? `hoy, ${horaPared(z.h)}` : momento(c, z, true)}`, `${e.unidades} in it · expires ${z.d === c.d.hoy.fecha ? `today, ${horaPared(z.h)}` : momento(c, z, true)}`), chev: false,
      acts: [{ l: E2("Quitar", "Remove"), v: "secondary", icon: "trash", off: c.pending, onClick: () => void c.run(() => fogonQuitarEnlace(c.d.id, e.apartado), E2("Enlace quitado.", "Link removed.")) }] }; }) });
  return dos(c, [{ type: "head", onBack: () => alaLista(c), eye: bi(c, D.venta.titulo).toUpperCase(), t: E2("Pedido a mano", "Manual order") }], izq, der);
}

/* La hoja del panel: sube de abajo en el teléfono y es un diálogo en computadora. Cierra con Escape y con la X; el foco entra y, al cerrar, vuelve. */
export function HojaFogon({ c, titulo, onCerrar, bloques }: { c: Ctx; titulo: string; onCerrar: () => void; bloques: Bloque[] }): ReactNode {
  const caja = useRef<HTMLDivElement>(null), cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    caja.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { cerrar.current(); return; }
      if (e.key !== "Tab" || !caja.current) return;
      const L = [...caja.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, [tabindex='0']")], i = L.indexOf(document.activeElement as HTMLElement);
      if (L.length && (e.shiftKey ? i <= 0 : i === L.length - 1)) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0]!.focus(); }
    };
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("keydown", tecla); antes?.focus?.(); };
  }, []);
  if (typeof document === "undefined") return null;
  const { E2, desk } = c;
  return createPortal(
    <div onClick={onCerrar} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(11,14,18,.45)", display: "flex", alignItems: desk ? "flex-start" : "flex-end", justifyContent: "center", paddingTop: desk ? 70 : 0, boxSizing: "border-box" }}>
      <div ref={caja} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: desk ? 560 : "100%", maxHeight: "88%", overflowY: "auto", background: "var(--tl-white)", borderRadius: desk ? 22 : "26px 26px 0 0", padding: "16px 20px 24px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 14, outline: "none" }}>
        <div style={{ display: "flex", justifyContent: "flex-end" }}><button type="button" aria-label={E2("Cerrar", "Close")} onClick={onCerrar} style={{ width: 44, height: 44, border: 0, borderRadius: 12, background: "rgba(11,14,18,.05)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="close" size={15} strokeWidth={2} /></button></div>
        <PanelBloques bloques={bloques} h1={20} />
      </div>
    </div>, document.body);
}
