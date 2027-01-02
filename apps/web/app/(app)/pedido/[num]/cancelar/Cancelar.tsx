"use client";
/* APP-NEG-PEDIDO-CANCELAR · móvil y desktop (plantilla APP-NEG-PEDIDO-AYUDA, paso «cancel»): ¿Cancelar el pedido?,
   ¿por qué? (opcional), lo que no pagas y «Sí, cancelar» / «No, seguir con el pedido». Gratis mientras no lo aceptan;
   si ya lo aceptaron o está listo, lo dice y vuelve al pedido. */
import { volverA } from "@/lib/volver-atras";
import { sigla, type Zonas } from "@/lib/zona";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useEffect, useState, type ComponentType } from "react";
import type { PedidoVista } from "@/lib/pedir";
import { cancelarPedido } from "../acciones";
import { e2De } from "@/lib/encargos-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { conCentavos } from "../../../limpio/dinero";

type N = "Icon" | "Button" | "Chip";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white p-[15px]";

/* 30 dic (LV, MG) · Con cliente.limpio, lo mismo con el dibujo nuevo. */
const CancelarNuevo = dynamic(() => import("./Vista").then((m) => m.CancelarNuevo), { loading: () => null });
export function Cancelar({ z, p, es, limpio = false }: { z: Zonas; p: PedidoVista; es: boolean; limpio?: boolean }) {
  const { E2 } = e2De((a: string, b: string) => dosIdiomas(es, a, b), p.encargo?.clase); // F-1 · un pedido para otro día no se llama encargo
  const router = useRouter();
  const [motivo, setMotivo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, []); // la pregunta se ve al abrir
  // P-2 · Un encargo se cancela gratis hasta su hora límite, también ya aceptado: lo dice el servidor.
  const E = p.encargo, limite = E?.cancela.puede ? E.cancela.limite : null;
  // La pantalla sigue abierta cuando pasa su hora: se vuelve a preguntar al servidor, para no seguir ofreciendo una devolución que ya no es.
  useEffect(() => { const ms = limite ? new Date(limite).getTime() - Date.now() + 1000 : -1; if (ms < 0 || ms > 86_400_000) return; const t = setTimeout(() => refrescar(router), ms); return () => clearTimeout(t); }, [limite, router]);
  const libre = E ? E.cancela.puede && ["pending", "confirmed"].includes(p.status) && !p.sinRespuesta : p.status === "pending" && !p.sinRespuesta;
  const g = p.pago;
  const conE = E?.entrega ? E2(" Incluye el envío y la propina.", " Delivery fee and tip included.") : ""; // P-2b · lo que vuelve
  const devuelve0 = !E ? "" : g?.estado === "held" ? E2(`Se libera lo retenido en tu tarjeta (${g.monto}). No se te cobra nada.`, `The hold on your card (${g.monto}) is released. You are not charged.`)
    : g && ["captured", "partially_refunded"].includes(g.estado) ? E2(`Te devolvemos ${g.monto} completos a tu tarjeta.`, `We refund the full ${g.monto} to your card.`)
    : E2("No has pagado nada: no se te cobra.", "You haven’t paid anything: you are not charged.");
  const devuelve = devuelve0 && g ? devuelve0 + conE : devuelve0;
  const volver = () => volverA(router, `/pedido/${p.numero}`);
  const MOT: [string, string, string][] = [["error", "Pedí algo equivocado", "I ordered the wrong thing"], ["tarda", "Tarda mucho", "It takes too long"], ["ya", "Ya no lo necesito", "I don't need it anymore"], ["otra", "Otro motivo", "Other reason"]];
  const box = libre ? null : E && ["pending", "confirmed"].includes(p.status) && !p.sinRespuesta ? { t: E2("La preparación ya empezó.", "Preparation has started."), s: E2(`Para cancelarlo, habla con ${p.negocio.nombre}.`, `To cancel, talk to ${p.negocio.nombre}.`) } : {
    t: ["cancelled", "declined", "expired"].includes(p.status) || p.sinRespuesta ? E2("Este pedido ya está cancelado.", "This order is already cancelled.")
      : p.status === "done" ? E2("Este pedido ya se entregó.", "This order was already delivered.")
        : p.stage === "on_the_way" ? E2("Tu pedido ya va en camino.", "Your order is on the way.")
        : p.stage === "ready" ? E2("Tu pedido ya está listo.", "Your order is ready.") : E2("El negocio ya lo aceptó.", "The business already accepted it."),
    s: p.status === "done" ? "" : p.stage === "on_the_way" ? E2(`Si necesitas algo, llama a ${p.negocio.nombre}.`, `If you need anything, call ${p.negocio.nombre}.`)
      : p.stage === "ready" ? E2("Pasa a recogerlo con tu número de pedido.", "Pick it up with your order number.")
      : p.status === "confirmed" ? E2(`La cocina ya empezó. Si necesitas cambiar algo, llama a ${p.negocio.nombre}.`, `The kitchen already started. If you need to change something, call ${p.negocio.nombre}.`) : "",
  };
  const si = async () => {
    if (enviando) return;
    setEnviando(true); setError(null);
    const r = await cancelarPedido(p.numero, motivo ?? "").catch(() => ({ ok: false as const, msg: { es: "No se pudo cancelar. Revisa tu conexión.", en: "Could not cancel. Check your connection." } }));
    if (r.ok) { router.push(`/pedido/${p.numero}`); refrescar(router); return; }
    setError(es ? r.msg.es : r.msg.en); setEnviando(false);
    refrescar(router); // si ya no se puede, la pantalla lo dice y quita el botón y el dinero que volvía
  };

  const cobrado = !!g && ["captured", "partially_refunded"].includes(g.estado), titulo = libre ? (E ? E2("¿Cancelar el encargo?", "Cancel this special order?") : E2("¿Cancelar el pedido?", "Cancel this order?")) : E2("Ya no se puede cancelar", "It can no longer be cancelled");
  const sg = limite ? sigla(limite, z.tz, z.yo) : "", enTz = sg ? ` ${sg}` : ""; // OA · la hora es la del negocio
  const gratis = E ? E2(`Para el ${E.para}${enTz}. Gratis hasta el ${E.cancela.hasta}${enTz}.`, `For ${E.para}${enTz}. Free until ${E.cancela.hasta}${enTz}.`) : E2("Gratis: aún no lo aceptan.", "Free: not accepted yet.");
  const totalV = (E && cobrado) || g?.estado === "held" ? p.total : "$0"; // 23 dic · Al lado de «No pagas nada» no va el total del pedido.
  // Con el dibujo nuevo, los mismos motivos y el mismo dinero dichos con sus palabras.
  const tjL = g?.tarjeta?.replaceAll(" ·· ", " ") ?? E2("tarjeta", "card"), MOTL: [string, string, string][] = [["error", "Me equivoqué", "I made a mistake"], ["tarda", "Tarda mucho", "It takes too long"], ["ya", "Ya no lo quiero", "I don't want it anymore"], ["otra", "Otra cosa", "Something else"]];
  if (limpio) return <CancelarNuevo p={p} es={es} libre={libre} t={titulo} d={E ? gratis : ""} box={box} error={error} motivo={motivo} elige={(k) => setMotivo(motivo === k ? null : k)} mots={MOTL.map(([k, a, b]) => ({ k, l: es ? a : b }))} enviando={enviando} si={() => void si()} volver={volver}
    vuelve={{ l: E && cobrado ? E2("Te devolvemos", "We refund") : E2("Se te cobra", "You are charged"), v: E && cobrado ? conCentavos(g.queda ?? p.total) : "$0", d: E && cobrado ? E2(`A tu ${tjL}, en 3 a 5 días hábiles.`, `To your ${tjL}, in 3 to 5 business days.`) + conE : g?.estado === "held" ? E2(`Los ${g.monto} apartados en tu ${tjL} se sueltan ahora.`, `The ${g.monto} held on your ${tjL} is released now.`) : E2("No pagaste nada en la app.", "You paid nothing in the app.") }}
    escribir={() => router.push(`/cuenta/mensajes/${p.negocio.id}?op=${encodeURIComponent(p.numero)}`)} llamar={p.negocio.telefono ? () => { location.href = `tel:${p.negocio.telefono}`; } : null} />;
  return (
    <div data-pantalla="APP-NEG-PEDIDO-CANCELAR" className="min-h-dvh bg-paper pb-[180px] lg:pb-16">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:static lg:mx-auto lg:max-w-[720px] lg:border-none lg:bg-transparent lg:px-0 lg:pt-6">
        <button type="button" aria-label={E2("Volver al pedido", "Back to order")} onClick={volver} className="grid size-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={18} strokeWidth={2} /></button>
        <div className="min-w-0 flex-1">
          <div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{E2("Ayuda con el pedido", "Order help")}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{`${E2("PEDIDO #", "ORDER #")}${p.numero} · ${p.negocio.nombre.toUpperCase()}`}</div>
        </div>
      </div>
      <div className="mx-auto flex max-w-[720px] flex-col gap-3 px-4 pt-4">
        <div className="px-1 pb-0.5 pt-1">
          <div className="text-pretty font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.035em]">{titulo}</div>
          {libre && <div className="mt-1.5 text-pretty text-[13px] font-medium leading-[1.5] text-ink/60">{gratis}</div>}
          {libre && devuelve && <div data-que-devuelve className="mt-2 text-pretty text-[13px] font-bold leading-[1.5]">{devuelve}</div>}
        </div>
        {error && libre && <div role="alert" ref={verAviso} className="flex items-start gap-[11px] rounded-2xl border border-danger/25 bg-danger/[.08] px-[15px] py-3.5"><span className="grid flex-none pt-px"><Icon name="warning" size={17} color="var(--tl-danger)" /></span><span className="text-[13.5px] font-bold leading-[1.4] text-danger">{error}</span></div>}
        {box && (
          <div className="flex items-start gap-[11px] rounded-2xl bg-ink/5 px-[15px] py-3.5">
            <span className="grid flex-none pt-px"><Icon name="ban" size={17} color="var(--tl-ink)" strokeWidth={2} /></span>
            <div className="min-w-0"><div className="text-[13.5px] font-bold leading-[1.4]">{box.t}</div>{box.s && <div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.55]">{box.s}</div>}</div>
          </div>
        )}
        {libre && (
          <>
            <div className={caja}>
              <div className={K}>{E2("¿POR QUÉ? · OPCIONAL", "WHY? · OPTIONAL")}</div>
              <div className="mt-[11px] flex flex-wrap gap-[7px]">{MOT.map(([k, a, b]) => <Chip key={k} variant={motivo === k ? "selected" : "filter"} onClick={() => setMotivo(motivo === k ? null : k)}>{es ? a : b}</Chip>)}</div>
            </div>
            <div className={caja}>
              <div className="flex flex-col gap-[9px] text-[12.5px] font-medium text-ink/60">
                <div className="flex justify-between gap-3"><span className="min-w-0">Subtotal</span><span className="flex-none font-mono text-ink">{p.sub}</span></div>
                {p.envio && <div className="flex justify-between gap-3"><span className="min-w-0">{E2("Envío", "Delivery")}</span><span className="flex-none font-mono text-ink">{p.envio}</span></div>}
                {p.propina && <div className="flex justify-between gap-3"><span className="min-w-0">{E2("Propina", "Tip")}</span><span className="flex-none font-mono text-ink">{p.propina}</span></div>}
                <div className="flex justify-between gap-3"><span className="min-w-0">{p.taxL}</span><span className="flex-none font-mono text-ink">{p.tax}</span></div>
                {/* COM-21 · Todo lo que lleva el total va en la cuenta, para que sume. */}
                {p.cupon && <div className="flex justify-between gap-3" data-cupon-linea><span className="min-w-0">{E2(`Cupón ${p.cupon.code}`, `Coupon ${p.cupon.code}`)}</span><span className="flex-none font-mono text-open-text">−{p.cupon.monto}</span></div>}
                {p.servicio && <div className="flex justify-between gap-3"><span className="min-w-0">{p.servicioL}</span><span className="flex-none font-mono text-ink">{p.servicio}</span></div>}
                {p.pequeno && <div className="flex justify-between gap-3"><span className="min-w-0">{p.pequenoL}</span><span className="flex-none font-mono text-ink">{p.pequeno}</span></div>}
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-line pt-3">
                <span className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E && g && ["captured", "partially_refunded"].includes(g.estado) ? E2("TE DEVOLVEMOS", "WE REFUND") : g?.estado === "held" ? E2("SE LIBERA", "RELEASED") : E2("NO PAGAS NADA", "YOU PAY NOTHING")}</span>
                                <span data-cancelar-total="" className="font-display text-[20px] font-extrabold leading-none tracking-[-0.02em]">{totalV}</span>
              </div>
            </div>
          </>
        )}
        <div data-screen-label="Ayuda · barra" className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 border-t border-line bg-paper/95 px-4 pb-5 pt-3 backdrop-blur-[14px] lg:static lg:border-none lg:bg-transparent lg:px-0 lg:pt-2">
          {libre ? (
            <>
              <div className="flex"><Button variant="primary" block disabled={enviando} onClick={si}>{enviando ? E2("Cancelando…", "Cancelling…") : E ? E2("Sí, cancelar el encargo", "Yes, cancel it") : E2("Sí, cancelar el pedido", "Yes, cancel order")}</Button></div>
              <div className="flex"><Button variant="secondary" block onClick={volver}>{E ? E2("No, seguir con el encargo", "No, keep it") : E2("No, seguir con el pedido", "No, keep my order")}</Button></div>
            </>
          ) : <div className="flex"><Button variant="secondary" block onClick={volver}>{E2("Volver al pedido", "Back to order")}</Button></div>}
        </div>
      </div>
    </div>
  );
}
