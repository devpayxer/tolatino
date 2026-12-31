"use client";
/* S-89 · Un pedido que pasó su hora sin estar listo, visto por quien lo pidió. Como DoorDash (dice el retraso y deja cancelar lo que tarda demasiado) y Uber Eats («Cancelar» con
   devolución completa cuando va muy tarde): qué pasa, desde cuándo se puede cancelar y qué vuelve. Todo lo decide el servidor (lib/pedido-tarde.ts); aquí se muestra. */
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useId, useState, type ComponentType } from "react";
import { aLas, MOTIVO_TARDE_L, type CierreTarde, type TardeCliente } from "@/lib/pedido-tarde-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { pedidoTarde } from "./acciones";

type N = "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button } = UI as unknown as Record<N, ComponentType<any>>;
const K = "m-0 font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
type Cabeza = { eyebrow: string; title: string; sub: string; hero: string; ic: string; fg: string };
const AMBAR = { hero: "bg-pro/[.16]", ic: "clock", fg: "var(--tl-pro-ink)" };

/* La cabeza de la página mientras sigue abierto. */
export function textoTarde(t: TardeCliente, negocio: string, es: boolean): Cabeza {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), L = (b: { es: string; en: string }) => (es ? b.es : b.en);
  const propone = t.nueva && !t.acepto && !t.paso;
  if (propone) return { ...AMBAR, eyebrow: E2("TE TOCA DECIDIR", "YOUR TURN"), title: E2("El negocio propone otra hora", "The business suggests another time"), sub: E2(`Era para ${L(t.era)}. Tu pedido ${L(t.nueva!)}.`, `It was for ${L(t.era)}. Your order ${L(t.nueva!)}.`) };
  if (t.acepto && !t.paso) return { ...AMBAR, eyebrow: E2("QUEDARON EN OTRA HORA", "NEW TIME AGREED"), title: E2("Tu pedido tiene otra hora", "Your order has a new time"), sub: E2(`Tu pedido ${L(t.nueva!)}. Te avisamos cuando esté.`, `Your order ${L(t.nueva!)}. We will let you know when it is ready.`) };
  const era = t.hora && t.paso ? t.hora : t.era;
  return { ...AMBAR, eyebrow: E2("VA TARDE", "RUNNING LATE"), title: E2("Tu pedido se está tardando", "Your order is running late"),
    sub: t.dd ? E2(`Está listo desde ${L(era)} y falta que DoorDash lo recoja. El equipo de To’Latino lo está mirando.`, `It has been ready since ${L(era)} and DoorDash still has to pick it up. The To’Latino team is looking at it.`)
      : E2(`Era para ${L(era)}. Ya le avisamos a ${negocio}.`, `It was for ${L(era)}. We already told ${negocio}.`) };
}
/* Ya cerrado: por ir tarde o porque nadie lo recogió. */
export function textoCierreTarde(c: CierreTarde, negocio: string, es: boolean): Cabeza {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), d = es ? c.dinero.es : c.dinero.en, m = es ? MOTIVO_TARDE_L[c.m].es : MOTIVO_TARDE_L[c.m].en, base = { hero: "bg-ink/5", ic: "close", fg: "var(--tl-ink)" };
  if (c.m === "no_recogido") return { ...base, eyebrow: E2("CERRADO", "CLOSED"), title: E2("Nadie lo recogió", "Nobody picked it up"),
    sub: `${c.por === "business" ? E2(`${negocio} cerró tu pedido porque nadie pasó por él.`, `${negocio} closed your order because nobody came for it.`) : E2("Tu pedido estuvo listo y se cerró porque nadie pasó por él.", "Your order was ready and was closed because nobody came for it.")} ${d}` };
  return { ...base, eyebrow: E2("CANCELADO", "CANCELLED"), title: E2("Pedido cancelado", "Order cancelled"), sub: `${c.por === "user" ? E2("Lo cancelaste", "You cancelled it") : E2("Se canceló solo", "It was cancelled automatically")}: ${m.startsWith("DoorDash") ? m : m.charAt(0).toLowerCase() + m.slice(1)}. ${d}` };
}

type PDecide = { numero: string; t: TardeCliente; es: boolean; pago: { estado: string; monto: string; queda?: string | null; tarjeta: string | null } | null };
/* Lo que se decide y lo que se dice, para la vista de siempre y la nueva (limpio/Tarde.tsx). */
export function useDecideTarde({ numero, t, es, pago }: PDecide) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), L = (b: { es: string; en: string }) => (es ? b.es : b.en);
  const router = useRouter(), [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null), [segura, setSegura] = useState(false);
  const hacer = async (que: "esperar" | "aceptar" | "cancelar") => {
    if (ocupado) return;
    setOcupado(true); setError(null);
    const r = await pedidoTarde(numero, que, t.visto).catch(() => null);
    if (!r?.ok) setError(r ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión y prueba de nuevo.", "Could not do it. Check your connection and try again."));
    else setSegura(false);
    refrescar(router); setOcupado(false);
  };
  const propone = !!t.nueva && !t.acepto && !t.paso, cobrado = !!pago && (pago.estado === "captured" || pago.estado === "partially_refunded");
  const vuelve = cobrado ? E2(`Te devolvemos todo lo que pagaste a tu ${pago!.tarjeta ?? "tarjeta"}, en 3 a 5 días hábiles.`, `We refund everything you paid to your ${pago!.tarjeta ?? "card"}, in 3 to 5 business days.`)
    : pago ? E2("No se te cobra nada: soltamos lo retenido en tu tarjeta.", "You are not charged: we release the hold on your card.") : E2("No pagaste nada en la app: no hay nada que devolver.", "You paid nothing in the app: there is nothing to refund.");
  return {
    hacer, ocupado, error, segura, setSegura, propone, cobrado, vuelve, estado: propone ? "propone" : t.acepto ? "acepto" : t.puede ? "puede" : "espera",
    frase: propone ? `${E2("Si te sirve, quedan en esa hora. Si no, puedes cancelarlo.", "If it works for you, that becomes the new time. If not, you can cancel.")} ${vuelve}`
      : t.puede ? `${t.espera ? E2("Nos dijiste que sigues esperando. Todavía puedes cancelarlo. ", "You told us you are still waiting. You can still cancel. ") : E2("Puedes seguir esperando o cancelarlo. ", "You can keep waiting or cancel. ")}${vuelve}`
      : t.desde ? `${E2(`Si no está, desde ${L(t.desde)} puedes cancelarlo y te devolvemos todo.`, `If it is not ready, from ${L(t.desde)} you can cancel it and we refund everything.`)}${t.espera ? E2(" Mientras, seguimos pendientes.", " Meanwhile, we are keeping an eye on it.") : ""}` : null,
    sola: t.sola && !t.dd && !propone ? E2(`Si ${t.acepto ? "tampoco está" : "el negocio no contesta"}, se cancela solo ${L(aLas(t.sola))} y te devolvemos todo.`, `If ${t.acepto ? "it is still not ready" : "the business does not answer"}, it is cancelled automatically ${L(aLas(t.sola))} and we refund everything.`) : null,
    espera: !propone && !t.espera && !(t.acepto && !t.paso),
  };
}
export function DecideTarde(x: PDecide) {
  const { t, es } = x, E2 = (a: string, b: string) => dosIdiomas(es, a, b), id = useId();
  const { hacer, ocupado, error, segura, setSegura, propone, cobrado, vuelve, estado, frase, sola, espera } = useDecideTarde(x);
  const p = "m-0 mt-2 text-pretty text-[13px] font-medium leading-[1.5] text-ink/75";
  return (
    <section data-tarde={estado} aria-labelledby={id} className="rounded-[18px] border border-line bg-white px-4 py-3.5">
      <h2 id={id} className={K}>{E2("QUÉ PUEDES HACER", "WHAT YOU CAN DO")}</h2>
      {segura ? <>
        <p className={p}>{E2("¿Cancelar el pedido? ", "Cancel the order? ")}{vuelve}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="danger" size="md" disabled={ocupado} onClick={() => void hacer("cancelar")}>{E2("Sí, cancelar", "Yes, cancel")}</Button>
          <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setSegura(false)}>{E2("No, volver", "No, go back")}</Button>
        </div>
      </> : <>
        {frase && <p className={p}>{frase}</p>}
        {sola && <p className={p}>{sola}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {propone && <Button variant="primary" size="md" disabled={ocupado} onClick={() => void hacer("aceptar")}>{E2("Me sirve", "That works")}</Button>}
          {espera && <Button variant="primary" size="md" disabled={ocupado} onClick={() => void hacer("esperar")}>{E2("Seguir esperando", "Keep waiting")}</Button>}
          {t.puede && <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setSegura(true)}>{cobrado ? E2("Cancelar y que me devuelvan todo", "Cancel and refund everything") : E2("Cancelar pedido", "Cancel order")}</Button>}
        </div>
      </>}
      {error && <div role="alert" className="mt-2 text-[12.5px] font-semibold leading-[1.45] text-danger">{error}</div>}
    </section>
  );
}
