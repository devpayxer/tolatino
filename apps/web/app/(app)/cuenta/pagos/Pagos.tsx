"use client";
/* USR-PAGOS · Tus tarjetas (9k, L360): cada tarjeta guardada con «Quitar» (pide confirmar; queda «quitada», nada se borra, y con Stripe se desliga de
   tu cliente). POR-2 · La que paga algo que sigue en pie no se
   quita: la hoja dice qué paga y ofrece usar otra en su lugar (lo decide el servidor). Compuesto con el Marco de Mi cuenta. */
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { conRed } from "@/lib/con-red";
import type { Dep } from "@/lib/tarjeta-depende";
import { dependeDeTarjeta, quitarTarjeta, soltarTarjeta, usarOtraTarjeta } from "../../pago/acciones";
import { MetodoPago, marcaL } from "../../pago/MetodoPago";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../Marco";
import type { Movimiento } from "@/lib/movimientos";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useAhora } from "@/lib/ahora";
import { diaL, usd2 } from "../fechas";

const PagoCambio = dynamic(() => import("../limpio/PagoCambio").then((m) => m.PagoCambio), { loading: () => null });
type T = { pm: string; marca: string; ultimos4: string; vence: string; def: boolean };
import { usd } from "@/lib/dinero-comun";
import { useLimpio, useRotulo } from "../limpio/Interruptor";
import dynamic from "next/dynamic";
const IC: Record<Dep["tipo"], string> = { pro: "store", plan: "calendar", renta: "wrench", patrocinio: "star", patrocinio_evento: "ticket", semana: "clock", mandao: "bag", retencion: "lock", mesa: "calendar", comida: "restaurant", cobro: "card" };
const dia = (iso: string, es: boolean, tz: string) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: tz, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso)).replace(".", "");
export function Pagos({ es, yo, tarjetas, pk = null, mov = { items: [], mas: null }, pagina = false }: { es: boolean; yo: Yo; tarjetas: T[]; pk?: string | null; mov?: { items: Movimiento[]; mas: string | null }; pagina?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio(), ahora = useAhora();
  const router = useRouter(), ui = useCuentaUi();
  const [cambia, setCambia] = useState<T | null>(null), [ocupado, setOcupado] = useState(false);
  const nom = (t: T) => `${marcaL(t.marca)} ${limpio ? "" : "·· "}${t.ultimos4}`, di = (m: { es: string; en: string }) => (es ? m.es : m.en);
  // Una acción a la vez; sin red o a medias, conRed lo dice y nada cambia en la pantalla.
  const hacer = async <R,>(f: () => Promise<R>, repetible = false) => { if (ocupado) return null; setOcupado(true); try { return await conRed(f, { repetible }); } finally { setOcupado(false); } };
  const quitada = () => { ui.setHoja(null); ui.toast(E2("Tarjeta quitada.", "Card removed.")); refrescar(router); };
  const confirmar = (t: T) => ui.setHoja({
    title: E2(`¿Quitar ${nom(t)}?`, `Remove ${nom(t)}?`),
    sub: limpio ? E2("Deja de salir al pagar. Las devoluciones de antes siguen llegando a esa tarjeta.", "It stops showing when you pay. Earlier refunds still go to that card.") : E2("Deja de salir al pagar. Lo que ya pagaste con ella no cambia; las devoluciones siguen llegando a esa tarjeta.", "It stops showing when you pay. What you already paid with it does not change; refunds still go to that card."),
    yes: E2("Quitar tarjeta", "Remove card"),
    onYes: async () => {
      const r = await hacer(() => quitarTarjeta(t.pm));
      if (!r) return;
      if (r.ok) quitada(); else if ("depende" in r && r.depende?.length) conDependencias(t, r.depende); else ui.toast(di(r.msg));
    },
  });
  /* POR-2 · Lo que paga esta tarjeta, una fila por cosa con su enlace, y «Usar otra tarjeta»: la otra se elige o se agrega ahí mismo. */
  const conDependencias = (t: T, D: Dep[], dice?: { es: string; en: string }) => {
    const cambian = D.some((d) => d.modo === "cambia");
    ui.setHoja({
      title: cambian ? E2(`${nom(t)} todavía paga esto`, `${nom(t)} still pays for this`) : E2(`${nom(t)} todavía no se puede quitar`, `${nom(t)} cannot be removed yet`),
      sub: dice ? di(dice) : cambian && limpio ? E2("Pásalo a otra tarjeta y esta se quita. Hoy no se cobra nada.", "Move it to another card and this one is removed. Nothing is charged today.") : cambian ? E2("Elige otra tarjeta en su lugar y esta se quita. Hoy no se cobra nada.", "Choose another card instead and this one is removed. Nothing is charged today.")
        : E2("Hay algo en curso con ella. Se podrá quitar cuando termine.", "Something is still in progress with it. You can remove it once it finishes."),
      cuerpo: [{ type: "rows", rows: D.map((d) => ({ key: `${d.tipo}-${d.id}`, ic: IC[d.tipo], t: di(d.nombre), x: di(d.detalle), tag: d.modo === "espera" ? [E2("EN CURSO", "IN PROGRESS"), "pro"] : null, chev: !!d.href, on: d.href ? () => router.push(d.href!) : undefined,
        acts: d.soltar ? [[di(d.soltar), "secondary", () => void soltar(t, d)]] : undefined })) }],
      yes: cambian ? (limpio ? E2("Pasar a otra", "Move to another") : E2("Usar otra tarjeta", "Use another card")) : E2("Entendido", "Got it"), onYes: () => { if (cambian) setCambia(t); }, sinNo: !cambian,
    });
  };
  const soltar = async (t: T, d: Dep) => {
    const r = await hacer(() => soltarTarjeta(t.pm, d.tipo, d.id));
    if (!r) return;
    ui.toast(r.ok ? di(("msg" in r && r.msg) || { es: "Listo.", en: "Done." }) : di(r.msg));
    if (r.ok) await quitar(t);
  };
  const quitar = async (t: T) => {
    const r = await hacer(() => dependeDeTarjeta(t.pm), true);
    if (!r) return;
    if (!r.ok) ui.toast(di(r.msg)); else if (r.depende.length) conDependencias(t, r.depende); else confirmar(t);
  };
  const usar = async (t: T, otra: string) => {
    setCambia(null);
    const r = await hacer(() => usarOtraTarjeta(t.pm, otra));
    if (!r) return;
    if (r.ok) { ui.setHoja(null); ui.toast(E2("Listo: todo va con la otra tarjeta y esta se quitó.", "Done: everything uses the other card and this one was removed.")); refrescar(router); }
    else if ("depende" in r && r.depende?.length) { conDependencias(t, r.depende, r.msg); refrescar(router); } else ui.toast(di(r.msg));
  };
  const deSim = (pm: string) => pm.startsWith("pm_sim_");
  const B: Bloque[] = [
    { type: "sec", t: E2("Tus tarjetas", "Your cards"), s: E2("SE AGREGAN AL PAGAR", "ADDED WHEN YOU PAY"), fs: "14px", mt: "0" },
    tarjetas.length
      ? { type: "rows", rows: tarjetas.map((t) => ({ ic: "card", t: `${marcaL(t.marca)} ·· ${t.ultimos4}`, s: `${E2("VENCE ", "EXPIRES ")}${t.vence}${t.def ? E2(" · PREDETERMINADA", " · DEFAULT") : ""}`, acts: [[E2("Quitar", "Remove"), "secondary", () => void quitar(t)]] })) }
      : { type: "empty", ic: "card", t: E2("Sin tarjetas guardadas", "No saved cards"), s: E2("Al pagar con tarjeta puedes guardarla para la próxima. To'Latino nunca ve el número completo.", "When you pay by card you can save it for next time. To'Latino never sees the full number.") },
    { type: "note", tone: "info", ic: "lock", s: E2("Tu tarjeta la guarda Stripe. Aquí solo ves la marca, los últimos 4 y el vencimiento.", "Stripe keeps your card. Here you only see the brand, the last 4 and the expiry.") },
    // 9m · Movimientos (L773, L936): lo cobrado, lo retenido (un depósito que todavía no se cobra), lo liberado y lo devuelto, con su orden.
    { type: "sec", t: E2("Movimientos", "Activity"), s: E2("LO QUE SE COBRÓ, SE RETUVO O SE DEVOLVIÓ", "WHAT WAS CHARGED, HELD OR REFUNDED"), fs: "14px", mt: "8px" },
    mov.items.length ? { type: "rows", rows: mov.items.map((m) => {
      const L: Record<Movimiento["tipo"], [string, string, string]> = { cobro: ["Cobrado", "Charged", "dollar"], retenido: ["Retenido · aún no se cobra", "Held · not charged yet", "lock"], liberado: ["Se soltó · no se cobró", "Released · not charged", "check"], devolucion: m.estado === "done" ? ["Devuelto", "Refunded", "check"] : m.estado === "failed" ? ["Devolución sin hacer · no llegó a tu tarjeta", "Refund not made · it did not reach your card", "warning"] : ["Devolución en camino", "Refund on the way", "check"], fallo: ["No pasó el cobro", "Charge failed", "warning"] };
      const [a, b, ic] = L[m.tipo];
      // Una devolución que Stripe no hizo (failed) no es dinero que llega: sin «+» ni verde. No se reintenta sola.
      const sinHacer = m.tipo === "devolucion" && m.estado === "failed";
      return { key: m.id, ic, ifg: sinHacer || m.tipo === "fallo" ? "var(--tl-danger)" : m.tipo === "devolucion" || m.tipo === "liberado" ? "var(--tl-open-text)" : undefined,
        ...(limpio ? { ic: undefined, vs: es ? a : b } : {}), t: limpio ? m.negocio || (es ? a : b) : `${es ? a : b}${m.negocio ? ` · ${m.negocio}` : ""}`, s: `${u(dia(m.at, es, yo.tz))}${m.numero ? ` · ${m.numero}` : ""}${m.tarjeta ? ` · ${u(m.tarjeta)}` : ""}`,
        // Lo retenido todavía no salió de su cuenta: sin «−», que es de lo cobrado.
        v: `${sinHacer || m.tipo === "retenido" || m.tipo === "liberado" || m.tipo === "fallo" ? "" : m.tipo === "devolucion" ? "+" : "−"}${usd(m.centavos)}`, chev: !!m.href, on: m.href ? () => router.push(m.href!) : undefined };
    }) } : { type: "empty", ic: "dollar", t: E2("Sin movimientos", "No activity"), s: E2("Cuando pagues un pedido, una cita, una mesa o un boleto, sale aquí con su recibo.", "When you pay for an order, an appointment, a table or a ticket, it shows here with its receipt.") },
    ...(mov.mas ? [{ type: "more" as const, l: E2("Ver más antiguos", "See older"), on: () => router.push(`/cuenta/pagos?c=${encodeURIComponent(mov.mas!)}`) }] : []),
    ...(pagina ? [{ type: "more" as const, l: E2("Volver al principio", "Back to the top"), on: () => router.push("/cuenta/pagos") }] : []),
  ];
  const BL: Bloque[] = !limpio ? B : [
    /* 31 dic (MJ) · El dibujo: cada tarjeta con «Opciones»; los movimientos con el día a la izquierda y el monto con cómo quedó a la derecha. */
    { type: "sec", t: E2("Tus tarjetas", "Your cards") },
    tarjetas.length ? { type: "rows", rows: tarjetas.map((t) => { const op = () => ui.setHoja({ title: E2("Opciones", "Options"), yes: "", onYes: () => undefined, opciones: [["close", E2("Quitar tarjeta", "Remove card"), () => void quitar(t)]] });
      return { key: t.pm, ic: "card", forma: "cir" as const, t: nom(t), lin: [`${E2("Vence", "Expires")} ${t.vence}${t.def ? E2(". La primera al pagar", ". First when you pay") : ""}`], der: [E2("Opciones", "Options"), op] as [string, () => void], on: op }; }) }
      : { type: "note", s: E2("Sin tarjetas guardadas. Se agregan al pagar.", "No saved cards. You add them when you pay.") },
    { type: "sec", t: E2("Movimientos", "Activity") },
    mov.items.length ? { type: "rows", rows: mov.items.map((m) => {
      const e = m.tipo === "cobro" ? E2("Cobrado", "Charged") : m.tipo === "retenido" ? E2("Retenido, sin cobrar", "Held, not charged") : m.tipo === "liberado" ? E2("Se soltó, sin cobrar", "Released, not charged") : m.tipo === "fallo" ? E2("No pasó", "Did not go through") : m.estado === "done" ? E2("Devuelto", "Refunded") : m.estado === "failed" ? E2("Devolución sin hacer", "Refund not made") : E2("Devolución en camino", "Refund on the way");
      return { key: m.id, t: m.negocio || e, lin: [diaL(m.at, yo.tz, es, ahora), [m.numero ? `${/^#/.test(m.numero) ? "" : "#"}${m.numero}` : "", m.tarjeta ? m.tarjeta.replace(/\s*[·•]+\s*/g, " ").replace(/^./, (x) => x.toUpperCase()) : ""].filter(Boolean).join(", ")], v: usd2(m.centavos), vs: e, verde: m.tipo === "devolucion" && m.estado === "done", on: m.href ? () => router.push(m.href!) : undefined };
    }) } : { type: "note", s: E2("Todavía no hay movimientos.", "No activity yet.") },
    ...B.filter((b) => b.type === "more"),
    { type: "note", s: E2("Tus tarjetas las guarda Stripe. To'Latino nunca ve el número completo.", "Stripe keeps your cards. To'Latino never sees the full number.") },
  ];
  const Cambio = limpio ? PagoCambio : MetodoPago;
  return (<>
    <Marco es={es} code="USR-PAGOS" back="/cuenta/ajustes" t={E2("Pagos", "Payments")} s={E2("TARJETAS Y MOVIMIENTOS", "CARDS AND ACTIVITY")} blocks={BL} yo={yo} ui={ui} />
    {cambia && (
      <Cambio es={es} tarjetas={tarjetas.filter((x) => x.pm !== cambia.pm && deSim(x.pm) === deSim(cambia.pm))} sel={null} declinada={null} modo={deSim(cambia.pm) ? "simulador" : "stripe"} pk={pk} guardarSiempre
        nota={E2(`Lo que paga ${nom(cambia)} pasa a esta tarjeta. Hoy no se cobra nada.`, `What ${nom(cambia)} pays for moves to this card. Nothing is charged today.`)} onClose={() => setCambia(null)} onUsar={(x) => void usar(cambia, x.pm)} />
    )}
  </>);
}
