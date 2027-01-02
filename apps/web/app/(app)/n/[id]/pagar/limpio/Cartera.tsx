"use client";
/* 1 ene (docs/diseno/plan/comida-conectar-1.md; casos cartera-*) · Apple Pay, Google Pay y Cash App al pagar. Aquí solo se consigue el método de pago (pm) y se enseña la hoja; si vale, cuánto se cobra
   y con cuál queda anotado lo decide el servidor (lib/pagos/carteras.ts). Con Stripe de verdad, el botón de Apple Pay y el de Google Pay son los suyos (Express Checkout Element de Stripe.js, que trae
   la marca que cada una exige) y Cash App se aprueba en su app; en el sandbox, la hoja contesta por el teléfono. Comparado (BU): DoorDash y Uber Eats (la cartera en la misma lista que las tarjetas). */
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { useEffect, useRef, useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Cartera } from "@/lib/pagos/carteras";
import { conCentavos, plata as money } from "../../../../limpio/dinero";
import { bancoSimulado, verificarPago } from "../../../../pago/acciones";
import { cargarStripe, type ModoTarjeta } from "../../../../pago/MetodoPago";
import type { VerificarT } from "../../../../pago/Verificacion";

type Pm = { paymentMethod?: { id: string }; error?: { message: string } };
type Elementos = { submit: () => Promise<{ error?: { message: string } }>; create: (t: "expressCheckout", o: unknown) => Boton };
type Boton = { mount: (e: HTMLElement) => void; destroy: () => void; on: (e: "confirm" | "cancel" | "loaderror" | "ready", f: () => void) => void };
type StripeCartera = {
  elements: (o: unknown) => Elementos;
  createPaymentMethod: (o: { elements: Elementos } | { type: "cashapp" }) => Promise<Pm>;
  paymentRequest: (o: unknown) => { canMakePayment: () => Promise<{ applePay?: boolean; googlePay?: boolean } | null> };
  handleNextAction: (o: { clientSecret: string }) => Promise<{ error?: { message: string } }>;
};
const carga = async (pk: string, es: boolean) => (await cargarStripe(pk, es ? "es" : "en")) as unknown as StripeCartera;
const SIM: Record<Cartera, string> = { apple: "pm_sim_apple_visa_4242", google: "pm_sim_google_visa_4242", cashapp: "pm_sim_cashapp_0000" };

/* De las que el servidor ofrece, las que este teléfono tiene. Con Stripe lo dice el navegador; en el sandbox, qué teléfono es. */
export async function lasDelTelefono(ofrece: Cartera[], modo: ModoTarjeta, pk: string | null, es: boolean): Promise<Cartera[]> {
  if (!ofrece.some((k) => k !== "cashapp")) return ofrece;
  if (modo === "simulador") { const mia = /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? "apple" : "google"; return ofrece.filter((k) => k === "cashapp" || k === mia); }
  const x = pk ? await carga(pk, es).then((s) => s.paymentRequest({ country: "US", currency: "usd", total: { label: "To'Latino", amount: 100 } }).canMakePayment()).catch(() => null) : null;
  return ofrece.filter((k) => k === "cashapp" || (k === "apple" ? x?.applePay : x?.googlePay) === true);
}
/* Cash App no abre nada todavía: se pide su método y el servidor contesta que falta aprobarlo. */
export async function pmDeCashApp(modo: ModoTarjeta, pk: string | null, es: boolean): Promise<string | null> {
  if (modo === "simulador") return SIM.cashapp;
  return pk ? await carga(pk, es).then((s) => s.createPaymentMethod({ type: "cashapp" })).then((r) => r.paymentMethod?.id ?? null).catch(() => null) : null;
}

/* verificar: el pago de Cash App que espera su aprobación (lo manda el servidor); sin él, la hoja de Apple Pay o Google Pay. */
export function CarteraHoja({ es, k, n, monto, modo, pk, verificar, conPm, aprobado, no }: { es: boolean; k: Cartera; n: string; monto: number; modo: ModoTarjeta; pk: string | null; verificar: VerificarT | null; conPm: (pm: string) => Promise<void>; aprobado: () => Promise<void>; no: (msg: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), cash = k === "cashapp", [va, setVa] = useState(false), [fallo, setFallo] = useState(false), caja = useRef<HTMLDivElement>(null), vivo = useRef(true), ocupado = useRef(false);
  const NO = cash ? E2("No lo aprobaste en Cash App. No hay pedido y no se cobró nada.", "You didn't approve it in Cash App. There is no order and nothing was charged.") : E2(`Cerraste ${n}. No hay pedido y no se cobró nada.`, `You closed ${n}. There is no order and nothing was charged.`);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const sigue = async (f: () => Promise<void>) => { if (ocupado.current) return; ocupado.current = true; setVa(true); try { await f(); } finally { ocupado.current = false; if (vivo.current) setVa(false); } };
  // Cerrar sin pagar: en el sandbox se contesta que no; con Stripe, lo que no se aprueba se suelta solo.
  const cierra = () => { if (ocupado.current) return; if (cash && verificar && modo === "simulador") void bancoSimulado(verificar.pi, false).catch(() => null); no(NO); };
  const aprueba = () => void sigue(async () => {
    if (!verificar) return;
    if (modo !== "simulador") await carga(pk ?? "", es).then((s) => s.handleNextAction({ clientSecret: verificar.secreto })).catch(() => null);
    const r = await (modo === "simulador" ? bancoSimulado(verificar.pi, true) : verificarPago(verificar.pi)).catch(() => null);
    if (r?.ok && r.listo) await aprobado(); else if (r && !r.ok && r.fin) no(NO);
  });
  const ref = useRef({ conPm, cierra }); ref.current = { conPm, cierra };
  useEffect(() => {
    if (cash || modo !== "stripe") return;
    let b: Boton | null = null, fuera = false;
    void carga(pk ?? "", es).then((s) => {
      if (fuera || !caja.current) return;
      const els = s.elements({ mode: "payment", amount: monto, currency: "usd", captureMethod: "manual", paymentMethodCreation: "manual", paymentMethodTypes: ["card"], locale: es ? "es" : "en" });
      b = els.create("expressCheckout", { buttonHeight: 50, paymentMethods: { applePay: k === "apple" ? "always" : "never", googlePay: k === "google" ? "always" : "never", link: "never", paypal: "never", amazonPay: "never", klarna: "never" } });
      b.on("cancel", () => ref.current.cierra()); b.on("loaderror", () => setFallo(true));
      b.on("confirm", () => void sigue(async () => {
        const revisa = els.submit.bind(els), e = await revisa(), r: Pm /* lo revisa Stripe: no es un formulario de la página */ = e.error ? { error: e.error } : await s.createPaymentMethod({ elements: els });
        if (r.paymentMethod) await ref.current.conPm(r.paymentMethod.id); else setFallo(true);
      }));
      b.mount(caja.current);
    }).catch(() => { if (!fuera) setFallo(true); });
    return () => { fuera = true; try { b?.destroy(); } catch { /* ya no está */ } };
  }, [k, modo, pk, monto, es]); // eslint-disable-line react-hooks/exhaustive-deps
  const oficial = !cash && modo === "stripe";
  return <Hoja data-cartera={k} t={n} cerrarL={E2("Cerrar", "Close")} onCerrar={cierra} pie={<div className="pg-cart" hidden={va}><button type="button" className="lc-b2" onClick={cierra}>{E2("Cerrar sin pagar", "Close without paying")}</button>
    {oficial ? <div ref={caja} className="pg-oficial" data-boton-oficial={k} /> : <button type="button" className="lc-gde" onClick={cash ? aprueba : () => void sigue(() => conPm(SIM[k]))}>{cash ? E2("Ya lo aprobé", "I approved it") : E2("Confirmar", "Confirm")}</button>}</div>}>
    <div className="lf-nada pg-espera" role="status"><span className="lf-cir"><Ic n={va ? "hora" : "tarj"} s={38} /></span><h2>{va ? E2("Un momento", "One moment") : conCentavos(money(monto))}</h2>
      <p>{va ? E2("Estamos enviando tu pedido.", "We are sending your order.") : cash ? E2("Aprueba el pago en Cash App y seguimos; no se cobró nada todavía.", "Approve the payment in Cash App and we'll continue; nothing has been charged yet.") : E2(`Aquí sale la pantalla de ${n} de tu teléfono. Se cobra cuando el negocio acepta.`, `Your phone's ${n} screen appears here. You are charged when the business accepts.`)}</p>
      {fallo ? <p role="alert" className="lf-err">{E2("No se pudo cargar el pago seguro. Revisa tu conexión y vuelve a intentarlo.", "Could not load secure payment. Check your connection and try again.")}</p> : null}</div></Hoja>;
}
