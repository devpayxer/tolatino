"use client";
/* P-3 (plan docs/diseno/plan/productos-p3.md) · Tu pedido al por mayor: en qué va, «El negocio tiene menos» y tu respuesta, cancelar y la factura. Lo que se puede
   y lo que se cobra lo dice el servidor (lib/mayoreo.ts › vistaMayoreo); aquí se muestra. Compuesto con las piezas del seguimiento del mercado. */
import { volverA } from "@/lib/volver-atras";
import { sigla } from "@/lib/zona";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import type { MayoreoVista } from "@/lib/mayoreo";
import { cajasTexto, porUnaTexto, vieneTexto } from "@/lib/mayoreo-texto";
import { diaTexto, franjaTexto, horaPared, momentoTexto } from "@/lib/encargos-comun";
import { opcionesTexto } from "@/lib/merc-texto";
import { usd as money } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import type { CierreTarde, TardeCliente } from "@/lib/pedido-tarde-comun";
import { DecideTarde, textoCierreTarde, textoTarde } from "../../pedido/[num]/Tarde";
import { mayoreoCancelar, mayoreoDecidir } from "../acciones-mayoreo";
import { verAviso } from "@/lib/ver-aviso";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, OrderTracker } = UI as unknown as Record<"Icon" | "Button" | "OrderTracker", ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-[15px]";

export function MayoreoEstado({ v, es, tz, yo, tarde = null, cierre = null, guarda = null }: { v: MayoreoVista; es: boolean; tz: string; yo: string; tarde?: TardeCliente | null; cierre?: CierreTarde | null; guarda?: { es: string; en: string } | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState(""), [flash, setFlash] = useState(""), [cx, setCx] = useState(false);
  const hacer = async (f: () => Promise<{ ok: true; mensaje?: { es: string; en: string } } | { ok: false; msg: { es: string; en: string } }>, listo: string) => {
    setOcupado(true); setError(""); setFlash("");
    try {
      const r = await f();
      if (r.ok) setFlash(r.mensaje ? `${listo} ${nm(r.mensaje)}` : listo); else setError(nm(r.msg));
    } catch { setError(E2("No se pudo. Revisa tu conexión y prueba de nuevo.", "Could not do it. Check your connection and try again.")); }
    setCx(false); setOcupado(false); refrescar(router);
  };
  const del = v.modo === "delivery", st = v.estado, g = v.pago;
  const enTz = (t: string) => { const s = sigla(t, tz, yo); return s ? ` ${s}` : ""; }; // OA · la hora es la del mayorista
  const cuando = `${nm(diaTexto(v.fecha))}, ${del ? franjaTexto(v.hora) : horaPared(v.hora)}${enTz(`${v.fecha}T12:00:00Z`)}`;
  const local = g.forma === "local";
  /* Los plazos, con el reloj del negocio (como el día y la hora del pedido). */
  const pared = (iso: string) => nm(momentoTexto(new Intl.DateTimeFormat("sv-SE", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)))) + enTz(iso);
  const responde = v.responde ? pared(v.responde) : "";
  const tt = cierre ? textoCierreTarde(cierre, v.negocio.nombre, es) : tarde ? textoTarde(tarde, v.negocio.nombre, es) : null; // S-89
  const H: [string, string, string, string, string] =
    tt ? [tt.ic, tt.fg, tt.eyebrow, tt.title, tt.sub] : st === "espera" ? ["clock", "var(--tl-action)", E2("PEDIDO ENVIADO", "ORDER SENT"), E2(`Esperando a ${v.negocio.nombre}`, `Waiting for ${v.negocio.nombre}`), local ? E2("Pagas en el local al recoger.", "You pay at the store at pickup.") : E2(`Se retuvieron ${money(v.total)}. Se cobran cuando acepte.`, `${money(v.total)} is held. It is charged when they accept.`)]
    : st === "menos" ? ["warning", "var(--tl-pro-ink)", E2("EL NEGOCIO TIENE MENOS", "THE BUSINESS HAS FEWER"), E2("Falta tu respuesta", "Your answer is needed"), E2("Mira lo que hay y decide. Si no contestas a tiempo, el pedido vence y no se cobra nada.", "See what is available and decide. If you do not answer in time, the order expires and nothing is charged.")]
    : st === "aceptado" ? ["check", "var(--tl-open-text)", E2("ACEPTADO", "ACCEPTED"), E2("El mayorista aceptó tu pedido", "The wholesaler accepted your order"), ""]
    : st === "armando" ? ["bag", "var(--tl-action)", E2("ARMANDO", "PACKING"), E2("Están armando tu pedido", "Your order is being packed"), ""]
    : st === "listo" ? ["bag", "var(--tl-open-text)", E2("LISTO", "READY"), del ? E2("Armado, listo para salir", "Packed, ready to leave") : E2("Listo para recoger", "Ready for pickup"), guarda ? nm(guarda) : ""]
    : st === "camino" ? ["truck", "var(--tl-open-text)", E2("EN CAMINO", "ON THE WAY"), E2("Tu pedido va en camino", "Your order is on the way"), E2("Lo lleva el mayorista.", "The wholesaler is bringing it.")]
    : st === "entregado" ? ["check", "var(--tl-open-text)", del ? E2("ENTREGADO", "DELIVERED") : E2("RECOGIDO", "PICKED UP"), del ? E2("Pedido entregado", "Order delivered") : E2("Ya lo recogiste", "You picked it up"), ""]
    : st === "rechazado" ? ["close", "var(--tl-danger)", E2("NO SE PUDO", "DECLINED"), E2("El mayorista no puede con este pedido", "The wholesaler cannot take this order"), local ? "" : E2("Lo retenido se soltó: no se cobró nada.", "The hold was released: nothing was charged.")]
    : st === "vencido" ? ["clock", "var(--tl-danger)", E2("VENCIÓ", "EXPIRED"), E2("Venció sin respuesta", "It expired without an answer"), local ? "" : E2("Lo retenido se soltó: no se cobró nada.", "The hold was released: nothing was charged.")]
    : ["close", "var(--tl-danger)", E2("CANCELADO", "CANCELLED"), E2("Pedido cancelado", "Order cancelled"), local ? "" : g.cobrado ? E2(`Te devolvimos ${money(g.devuelto + g.porDevolver)}.`, `We refunded ${money(g.devuelto + g.porDevolver)}.`) : E2("No se cobró nada.", "Nothing was charged.")];
  const vivo = ["espera", "menos", "aceptado", "armando", "listo", "camino", "entregado"].includes(st);
  const paso = ["espera", "menos", "aceptado", "armando", "listo", "camino", "entregado"].indexOf(st);
  const P = (label: string, hecho: boolean, actual: boolean) => ({ label, state: actual ? "current" : hecho ? "done" : "next" });
  const pasos = [P(E2("Enviado", "Sent"), true, false), P(E2("Aceptado", "Accepted"), paso >= 2, st === "aceptado"), P(E2("Armando", "Packing"), paso >= 4, st === "armando"),
    P(del ? E2("En camino", "On the way") : E2("Listo", "Ready"), st === "entregado", del ? st === "camino" : st === "listo"), P(del ? E2("Entregado", "Delivered") : E2("Recogido", "Picked up"), st === "entregado", false)];
  const factura = ["aceptado", "armando", "listo", "camino", "entregado"].includes(st) || (st === "cancelado" && g.cobrado > 0);
  const dineroTxt = local ? (g.local === "tarjeta" ? E2("Pagas con tarjeta en el local, al recoger", "You pay by card at the store, at pickup") : E2("Pagas en efectivo en el local, al recoger", "You pay in cash at the store, at pickup"))
    : g.estado === "cobrado" ? E2(`Cobrado ${money(g.cobrado)}${g.devuelto ? ` · devuelto ${money(g.devuelto)}` : ""}`, `Charged ${money(g.cobrado)}${g.devuelto ? ` · refunded ${money(g.devuelto)}` : ""}`)
    : g.estado === "retenido" ? (st === "espera" || st === "menos" ? E2("Retenido en tu tarjeta: todavía no se cobra", "Held on your card: not charged yet") : E2("El cobro de la tarjeta sigue pendiente", "The card charge is still pending")) : E2("No se cobró nada", "Nothing was charged");
  const cancelaHasta = v.cancelable?.puede ? (st === "espera" || st === "menos" ? E2("Puedes cancelarlo mientras no te contesten.", "You can cancel while they have not answered.") : E2(`Puedes cancelar gratis hasta el ${pared(v.cancelable.hasta)}, o hasta que empiece a armarse.`, `Free cancellation until ${pared(v.cancelable.hasta)}, or until packing starts.`)) : "";

  const menos = st === "menos" && v.totalMenos != null && (
    <div data-may-menos className="flex flex-col gap-2.5 rounded-[20px] border-[1.5px] border-ink bg-white p-4">
      <div className={K}>{E2("EL NEGOCIO TIENE MENOS · SIN TU OK NO SE COBRA", "THE BUSINESS HAS FEWER · NOT CHARGED WITHOUT YOUR OK")}</div>
      {v.lineas.filter((l) => l.propuestas != null && l.propuestas !== l.pedidas).map((l) => (
        <div key={l.id} className="text-[13.5px] font-semibold leading-[1.45]">{nm(l.nombre)}: {E2(`pediste ${cajasTexto(l.empaque, l.pedidas, es)}, hay ${l.propuestas}. Cada una sigue a ${money(l.precio)}.`, `you ordered ${cajasTexto(l.empaque, l.pedidas, es)}, there are ${l.propuestas}. Each one stays at ${money(l.precio)}.`)}</div>))}
      <div className="flex justify-between gap-3 text-[13px] font-semibold text-ink/60"><span>{E2("Total de antes", "Total before")}</span><s>{money(v.total)}</s></div>
      <div className="flex justify-between gap-3 text-[15px] font-extrabold"><span>{E2("Nuevo total", "New total")}</span><span data-total-menos>{money(v.totalMenos)}</span></div>
      <div className="grid gap-2"><Button size="md" disabled={ocupado} onClick={() => void hacer(() => mayoreoDecidir(v.numero, true, v.totalMenos!), E2("Listo: aceptaste con menos.", "Done: you accepted with fewer."))}>{E2("Lo quiero así", "I want it like this")}</Button>
        <Button size="md" variant="secondary" disabled={ocupado} onClick={() => void hacer(() => mayoreoDecidir(v.numero, false, v.totalMenos!), E2("Pedido cancelado.", "Order cancelled."))}>{E2("No, gracias", "No, thanks")}</Button></div>
    </div>);
  const lineas = (
    <div className={caja} data-may-lineas>
      <div className={K}>{E2("TUS CAJAS", "YOUR CASES")}</div>
      {v.lineas.map((l) => (
        <div key={l.id} className="border-b border-ink/[.06] py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><div className={`text-[13.5px] font-bold ${l.cajas ? "" : "text-ink/60 line-through"}`}>{nm(l.nombre)}</div>
              <div className="mt-0.5 text-[12px] font-medium leading-[1.45] text-ink/60">{`${cajasTexto(l.empaque, l.cajas, es)} · ${vieneTexto(l, es)} · ${money(l.precio)} · ${porUnaTexto(l.porUnidad, l, es)}`}</div>
              {l.faltaron > 0 && <div className="mt-0.5 text-[12px] font-bold text-danger">{E2(`${l.faltaron === 1 ? "Faltó" : "Faltaron"} ${cajasTexto(l.empaque, l.faltaron, es)}`, `${cajasTexto(l.empaque, l.faltaron, es)} missing`)}</div>}
              {l.opciones.length > 0 && <div className="mt-0.5 text-[12px] font-medium text-ink/70">{opcionesTexto(l.opciones, es, false)}</div>}
              {l.nota && <div className="mt-0.5 break-words text-[12px] font-medium text-ink/70">«{l.nota}»</div>}</div>
            <div className="text-[13.5px] font-bold">{money(l.total)}</div>
          </div>
        </div>))}
    </div>);
  const filas: [string, string][] = [[E2("Cajas", "Cases"), money(v.subtotal)], [E2("Impuesto", "Tax"), money(v.impuesto)], ...(v.envio ? [[E2("Envío", "Delivery"), money(v.envio)] as [string, string]] : []),
    ...(v.servicio ? [[E2("Cargo de servicio (de To’Latino)", "Service fee (To’Latino’s)"), money(v.servicio)] as [string, string]] : []), ...(v.pequeno ? [[E2("Pedido pequeño", "Small order fee"), money(v.pequeno)] as [string, string]] : [])];
  const dinero = (
    <div className={caja} data-may-dinero>
      <div className={K}>{local ? E2("PAGAS EN EL LOCAL", "YOU PAY AT THE STORE") : `${E2("TARJETA", "CARD")}${g.tarjeta ? ` · ${g.tarjeta}` : ""}`}</div>
      <div className="mt-1 flex flex-col">{filas.map(([k, x]) => <div key={k} className="flex justify-between gap-3 border-b border-ink/[.06] py-2.5 text-[13px] font-semibold"><span className="text-ink/70">{k}</span><span>{x}</span></div>)}
        <div className="flex justify-between gap-3 py-2.5 text-[15px] font-extrabold"><span>Total</span><span>{money(v.total)}</span></div></div>
      <div data-may-pago-estado className="text-[12.5px] font-semibold text-ink/70">{dineroTxt}</div>
    </div>);
  const acts = (
    <div className="grid gap-2">
      {factura && <Button block icon="folder" onClick={() => router.push(`/mercado/${v.numero}/factura`)}>{E2("Ver factura", "See invoice")}</Button>}
      {v.cancelable?.puede && st !== "menos" && !tarde?.puede && (cx ? (
        <div data-may-cancelar className="grid gap-2 rounded-[18px] border-[1.5px] border-ink bg-white p-3.5">
          <div className="text-[13px] font-semibold">{local ? E2("¿Cancelar este pedido?", "Cancel this order?") : g.cobrado ? E2(`Te devolvemos ${money(g.cobrado - g.devuelto)}.`, `We refund ${money(g.cobrado - g.devuelto)}.`) : E2("Lo retenido se suelta: no se cobra nada.", "The hold is released: nothing is charged.")}</div>
          <Button block size="md" disabled={ocupado} onClick={() => void hacer(() => mayoreoCancelar(v.numero), E2("Pedido cancelado.", "Order cancelled."))}>{E2("Sí, cancelar el pedido", "Yes, cancel the order")}</Button>
          <Button block size="md" variant="secondary" onClick={() => setCx(false)}>{E2("No, dejarlo", "No, keep it")}</Button>
        </div>) : <Button block variant="secondary" icon="close" onClick={() => setCx(true)}>{E2("Cancelar pedido", "Cancel order")}</Button>)}
      {cancelaHasta && <div className="text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{cancelaHasta}</div>}
      {v.negocio.tel && <Button block variant="secondary" icon="phone" onClick={() => { location.href = `tel:${v.negocio.tel}`; }}>{E2("Llamar al negocio", "Call the business")}</Button>}
      {/* Cerrado porque nadie lo recogió y pagado en la app: 7 días para decir qué pasó (el plazo y los motivos los pone el servidor). */}
      {(st === "entregado" || (cierre?.m === "no_recogido" && !local)) && <Button block variant="secondary" icon="help" onClick={() => router.push(`/mercado/${v.numero}/ayuda`)}>{E2("Ayuda con el pedido", "Order help")}</Button>}
      {!vivo && <Button block variant="secondary" icon="search" onClick={() => volverA(router, `/n/${v.negocio.id}`)}>{E2("Volver al negocio", "Back to the business")}</Button>}
    </div>);
  return (
    <div data-pantalla="APP-NEG-MAY-ESTADO" className="min-h-dvh bg-paper pb-[60px] lg:px-[30px] lg:pt-[22px]">
      <div className="mx-auto lg:max-w-[1080px]">
        <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:static lg:border-0 lg:bg-transparent lg:px-0">
          <button type="button" aria-label={E2("Volver", "Back")} onClick={() => volverA(router, `/n/${v.negocio.id}`)} className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-paper lg:bg-white"><Icon name="chevronLeft" size={16} strokeWidth={2} /></button>
          <div className="min-w-0 flex-1"><div className="truncate font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em] lg:text-[26px]">{`${E2("Pedido ", "Order ")}${v.numero}`}</div><div className="mt-[3px] truncate font-mono text-[9px] font-semibold tracking-[0.06em] text-ink/60">{`${v.negocio.nombre} · ${del ? E2("ENTREGA", "DELIVERY") : E2("RECOGER", "PICKUP")} · ${cuando}`.toUpperCase()}</div></div>
        </div>
        <div className="flex flex-col gap-3 px-4 pt-4 lg:mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-x-10 lg:px-0 lg:pt-0">
          <div className="flex min-w-0 flex-col gap-3">
            {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
            {flash && <div role="status" className="rounded-[14px] bg-signal/[.16] px-3.5 py-3 text-[12.5px] font-bold text-open-text">{flash}</div>}
            <div className="flex items-start gap-3.5 rounded-[20px] border border-ink/[.08] bg-white p-[18px]">
              <span className="grid h-[46px] w-[46px] flex-none place-items-center rounded-[15px] bg-paper"><Icon name={H[0]} size={22} color={H[1]} /></span>
              <div className="min-w-0 flex-1"><div className="font-mono text-[9.5px] font-bold tracking-[0.14em]" style={{ color: H[1] }}>{H[2]}</div>
                <div data-may-estado className="mt-1.5 text-pretty font-display text-[19px] font-extrabold leading-[1.2] tracking-[-0.03em]">{H[3]}</div>
                <div className="mt-2 text-[12.5px] font-bold">{`${del ? E2("Entrega", "Delivery") : E2("Recoger", "Pickup")}: ${cuando}`}</div>
                {H[4] && <div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/[.62]">{H[4]}</div>}
                {responde && <div className="mt-1 text-[12px] font-medium text-ink/60">{st === "menos" ? E2(`Contesta antes del ${responde}.`, `Answer before ${responde}.`) : E2(`El mayorista contesta antes del ${responde}.`, `The wholesaler answers before ${responde}.`)}</div>}</div>
            </div>
            {tarde && <DecideTarde numero={v.numero} t={tarde} es={es} pago={local ? null : { estado: g.estado === "cobrado" ? "captured" : "held", monto: money(g.cobrado || v.total), tarjeta: g.tarjeta }} />}
            {menos}{lineas}<div className="lg:hidden">{dinero}</div><div className="lg:hidden">{acts}</div>
          </div>
          <div className="flex flex-col gap-3 lg:sticky lg:top-6">{vivo && <div className="grid"><OrderTracker steps={pasos} /></div>}<div className="hidden lg:block">{dinero}</div><div className="hidden lg:block">{acts}</div></div>
        </div>
      </div>
    </div>
  );
}
