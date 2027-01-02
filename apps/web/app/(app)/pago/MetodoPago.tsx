"use client";
/* Método de pago (prototipo pay-methods.js · TLPay): hoja en el teléfono, ventana de 560 en escritorio (UN solo diálogo: el campo seguro se monta en lo que se ve). TUS TARJETAS (la
   elegida, la predeterminada, «TU BANCO LA RECHAZÓ HACE UN MOMENTO»), «Agregar tarjeta de crédito o débito» y el
   formulario (número, vence, CVC, código postal, nombre, «Guardar para la próxima»).
   Un solo cuerpo y un solo diálogo: el mismo contenedor es hoja abajo en el teléfono y ventana centrada desde lg (los campos
   seguros de Stripe se montan en UNA caja cada uno; dos copias del cuerpo dejaban el campo en la copia oculta).
   Seguridad: con Stripe de verdad, el número, la fecha y el CVC van cada uno en su campo seguro de Stripe (iframe): To'Latino
   nunca los ve; el código postal y el nombre viajan en billing_details. En el sandbox (simulador) el número se queda en el
   navegador y solo sale «pm_sim_<marca>_<últimos 4>».
   Comparado con: la hoja de pago de Stripe que usan DoorDash y Lyft (campos separados con etiqueta, insignia de la marca,
   guardar para la próxima), Uber (agregar tarjeta en hoja, error bajo cada campo) y Booksy/Fresha (frase clara de qué se retiene). */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { guardarTarjeta, tarjetasQuitadas, type TarjetaG } from "./acciones";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import type { CarterasHoja, EfectivoHoja, VistaTarjetas } from "./limpio/Tarjetas";

type N = "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;
export type Tarjeta = { pm: string; marca: string; ultimos4: string; vence: string; def?: boolean; unaVez?: boolean };
export type ModoTarjeta = "stripe" | "simulador";
const BR: Record<string, [string, string]> = { visa: ["VISA", "Visa"], mc: ["MC", "Mastercard"], mastercard: ["MC", "Mastercard"], amex: ["AMEX", "Amex"], disc: ["DISC", "Discover"], discover: ["DISC", "Discover"] };
export const marcaL = (b: string) => BR[b]?.[1] ?? b;
export const marcaB = (b: string) => BR[b]?.[0] ?? b.toUpperCase().slice(0, 4);
export const tarjetaL = (t: Tarjeta) => `${marcaL(t.marca)} ·· ${t.ultimos4}`;
const brandOf = (n: string) => (/^4/.test(n) ? "visa" : /^(5[1-5]|2[2-7])/.test(n) ? "mc" : /^3[47]/.test(n) ? "amex" : /^6(011|5)/.test(n) ? "disc" : null);
const dg = (x: string) => x.replace(/\D/g, "");
const K = "font-mono text-[10px] font-bold tracking-[0.16em] text-ink/60";
// Una celda del bloque de la tarjeta: entrada propia (CELDA) o la caja de un campo seguro de Stripe (CELDA_S), con la misma altura y letra.
const CELDA = "h-[52px] w-full min-w-0 bg-transparent px-3.5 text-[15px] font-semibold outline-none placeholder:font-medium placeholder:text-ink/60";
const CELDA_S = "flex h-[52px] min-w-0 flex-1 items-center px-3.5";

// Stripe.js (solo con Stripe de verdad): se carga una vez desde Stripe, como exige su norma de seguridad (PCI). Una sola instancia.
type StripeEv = { complete: boolean; empty?: boolean; brand?: string; error?: { message: string } };
export type StripeEl = { mount: (el: HTMLElement) => void; destroy: () => void; on: (e: "change" | "ready", f: (x: StripeEv) => void) => void };
export type StripeJs = { elements: (o?: { locale?: string }) => { create: (t: "cardNumber" | "cardExpiry" | "cardCvc", o?: unknown) => StripeEl };
  createPaymentMethod: (o: { type: "card"; card: StripeEl; billing_details: { name: string; address: { postal_code: string } } }) => Promise<{ paymentMethod?: { id: string; card: { brand: string; last4: string; exp_month: number; exp_year: number } }; error?: { message: string } }>;
  // 9k · 3-D Secure: completar la verificación del banco en la hoja (en sesión), o confirmar con la tarjeta guardada (renovación fuera de sesión).
  handleNextAction: (o: { clientSecret: string }) => Promise<{ paymentIntent?: { status: string }; error?: { message: string } }>;
  confirmCardPayment: (secreto: string, o?: { payment_method?: string }) => Promise<{ paymentIntent?: { status: string }; error?: { message: string } }> };
let stripeJs: { pk: string; p: Promise<StripeJs> } | null = null;
/* idioma: el de la app (Stripe(pk, { locale })). Si Stripe no carga en 10 s o falla, se suelta para que «Reintentar» pruebe de nuevo. */
export function cargarStripe(pk: string, idioma: "es" | "en" = "es"): Promise<StripeJs> {
  if (stripeJs?.pk === pk) return stripeJs.p;
  const p = new Promise<StripeJs>((ok, mal) => {
    const w = window as unknown as { Stripe?: (k: string, o?: { locale?: string }) => StripeJs };
    const crear = () => { try { ok(w.Stripe!(pk, { locale: idioma })); } catch { mal(new Error("stripe")); } };
    if (w.Stripe) return crear();
    const s = document.createElement("script"); s.src = "https://js.stripe.com/v3/"; s.async = true;
    const tope = setTimeout(() => mal(new Error("stripe")), 10000);
    s.onload = () => { clearTimeout(tope); if (w.Stripe) crear(); else mal(new Error("stripe")); };
    s.onerror = () => { clearTimeout(tope); s.remove(); mal(new Error("stripe")); };
    document.head.appendChild(s);
  });
  const este = { pk, p };
  stripeJs = este;
  p.catch(() => { if (stripeJs === este) stripeJs = null; });
  return p;
}

type CampoS = { ok: boolean; err: string };
const SE0 = { n: { ok: false, err: "" }, e: { ok: false, err: "" }, c: { ok: false, err: "" }, brand: "" } as { n: CampoS; e: CampoS; c: CampoS; brand: string };

export function MetodoPago({ es, tarjetas: todas, sel, declinada, nota, modo, pk, onUsar, onClose, guardarSiempre, Vista, efectivo, carteras }: {
  es: boolean; tarjetas: Tarjeta[]; sel: string | null; declinada: string | null; nota: string; modo: ModoTarjeta; pk: string | null;
  Vista?: ComponentType<VistaTarjetas>; efectivo?: EfectivoHoja; carteras?: CarterasHoja; // 30 dic (LV) · la misma hoja con el dibujo nuevo (la trae quien la abre, solo con cliente.limpio); ahí el efectivo es una opción más
  onUsar: (t: Tarjeta, nueva?: Tarjeta) => void; onClose: () => void; guardarSiempre?: boolean; // Pro: la tarjeta queda guardada para cobrar cada mes
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  // 23 dic (TAR-1) · Al abrirse, la hoja saca las que la persona ya quitó en otra pestaña (el servidor tampoco las cobra: lib/tarjeta-viva.ts).
  const [quitadas, setQuitadas] = useState<string[]>([]), tarjetas = todas.filter((t) => !quitadas.includes(t.pm));
  const [paso, setPaso] = useState<"list" | "add">(tarjetas.length || efectivo || carteras?.ops.length ? "list" : "add");
  const [elegida, setElegida] = useState(sel ?? tarjetas[0]?.pm ?? null);
  const [f, setF] = useState({ n: "", e: "", c: "", z: "", nm: "", save: true });
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState("");
  const enCurso = useRef(false), vivoM = useRef(true); // doble toque · la hoja ya se cerró
  useEffect(() => { vivoM.current = true; return () => { vivoM.current = false; }; }, []);
  useEffect(() => {
    const pms = todas.filter((t) => !t.unaVez).map((t) => t.pm);
    if (!pms.length) return;
    void tarjetasQuitadas(pms).then((q) => {
      if (!vivoM.current || !q.length) return;
      setQuitadas(q); setElegida((x) => (x && q.includes(x) ? null : x));
      if (todas.every((t) => q.includes(t.pm)) && !efectivo && !carteras?.ops.length) setPaso("add");
    }).catch(() => undefined); // sin red, la lista se queda como estaba: el servidor decide al pagar
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una vez, al abrirse la hoja
  }, []);
  const uf = (o: Partial<typeof f>) => setF((x) => ({ ...x, ...o }));
  useEffect(() => { // Escape cierra (como la X), salvo a media operación.
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !enCurso.current) onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  // Stripe de verdad: tres campos seguros (número, vence, CVC), cada uno en su caja.
  const rN = useRef<HTMLDivElement>(null), rE = useRef<HTMLDivElement>(null), rC = useRef<HTMLDivElement>(null);
  const [st, setSt] = useState<"cargando" | "listo" | "fallo">("cargando"), [intento, setIntento] = useState(0);
  const [se, setSe] = useState(SE0);
  const el = useRef<{ s: StripeJs; num: StripeEl } | null>(null);
  useEffect(() => {
    if (modo !== "stripe" || paso !== "add") return;
    setSe(SE0); el.current = null;
    if (!pk) { setSt("fallo"); return; }
    setSt("cargando");
    let vivo = true, listos = 0;
    const creados: StripeEl[] = [];
    const tope = setTimeout(() => { if (vivo) setSt((x) => (x === "cargando" ? "fallo" : x)); }, 10000);
    cargarStripe(pk, es ? "es" : "en").then((s) => {
      const cajas = [rN.current, rE.current, rC.current];
      if (!vivo || cajas.some((c) => !c)) return;
      // El iframe de Stripe no lee variables CSS: se le pasan los colores del sistema ya resueltos.
      const css = getComputedStyle(document.documentElement), ink = css.getPropertyValue("--tl-ink").trim(), danger = css.getPropertyValue("--tl-danger").trim();
      const style = { base: { fontFamily: "Manrope, sans-serif", fontSize: "15px", fontWeight: "600", color: ink, "::placeholder": { color: "rgba(11,14,18,.6)" } }, invalid: { color: danger } };
      const els = s.elements({ locale: es ? "es" : "en" });
      ([["cardNumber", "n"], ["cardExpiry", "e"], ["cardCvc", "c"]] as const).forEach(([t, k], i) => {
        const e = els.create(t, t === "cardNumber" ? { style, showIcon: false, placeholder: es ? "Número de la tarjeta" : "Card number" } : { style });
        e.on("ready", () => { if (vivo && ++listos === 3) { clearTimeout(tope); setSt("listo"); } });
        e.on("change", (x) => { if (!vivo) return; setSe((v) => ({ ...v, [k]: { ok: x.complete && !x.error, err: x.error?.message ?? "" }, ...(t === "cardNumber" ? { brand: x.brand && x.brand !== "unknown" ? x.brand : "" } : {}) })); });
        e.mount(cajas[i]!); creados.push(e);
      });
      el.current = { s, num: creados[0]! };
    }).catch(() => { if (vivo) { clearTimeout(tope); setSt("fallo"); } });
    return () => { vivo = false; clearTimeout(tope); creados.forEach((e) => { try { e.destroy(); } catch { /* ya no está */ } }); el.current = null; };
  }, [modo, paso, pk, intento, es]);
  const reintentar = () => { if (!pk) refrescar(router); setIntento((x) => x + 1); };

  // El formulario del sandbox (mismas reglas que el prototipo).
  const n = dg(f.n), br = brandOf(n), nMax = br === "amex" ? 15 : 16, nDone = n.length >= nMax;
  const ex = dg(f.e), mm = +ex.slice(0, 2), yy = +ex.slice(2, 4), eDone = ex.length === 4, eBadM = eDone && (mm < 1 || mm > 12);
  const hoy = new Date(), ePast = eDone && !eBadM && (2000 + yy < hoy.getFullYear() || (2000 + yy === hoy.getFullYear() && mm < hoy.getMonth() + 1));
  const cv = dg(f.c), cDone = cv.length === (br === "amex" ? 4 : 3), zDone = dg(f.z).length === 5, nm = f.nm.trim();
  const nErr = nDone && !br ? E2("No reconocemos esta tarjeta. Revisa el número.", "We do not recognize this card. Check the number.") : "";
  const eErr = eBadM ? E2("El mes va del 01 al 12.", "The month goes from 01 to 12.") : ePast ? E2("Esta tarjeta ya venció.", "This card has expired.") : "";
  const stripe = modo === "stripe";
  const [nOk, eOk, cOk] = stripe ? [se.n.ok, se.e.ok, se.c.ok] : [nDone && !nErr, eDone && !eErr, cDone];
  const ok = (stripe ? st === "listo" : true) && nOk && eOk && cOk && zDone && nm.length > 1;
  const falta = !nOk ? E2("el número", "number") : !eOk ? E2("la fecha", "expiry") : !cOk ? "CVC" : !zDone ? E2("el código postal", "ZIP code") : E2("el nombre", "name");
  const fmtN = (d: string) => d.replace(/(\d{4})(?=\d)/g, "$1 "), fmtE = (d: string) => (d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2, 4)}` : d);

  const usarNueva = async () => {
    if (!ok || enCurso.current) return;
    enCurso.current = true; setOcupado(true); setError("");
    const fin = (msg?: string) => { enCurso.current = false; if (vivoM.current) { setOcupado(false); if (msg) setError(msg); } };
    try {
      let t: Tarjeta;
      if (stripe) {
        const x = el.current;
        if (!x) return fin(E2("El pago seguro se está cargando. Prueba otra vez.", "Secure payment is loading. Try again."));
        const r = await x.s.createPaymentMethod({ type: "card", card: x.num, billing_details: { name: nm, address: { postal_code: dg(f.z) } } });
        if (!r.paymentMethod) return fin(r.error?.message ?? E2("Revisa la tarjeta.", "Check the card."));
        const c = r.paymentMethod.card;
        t = { pm: r.paymentMethod.id, marca: c.brand, ultimos4: c.last4, vence: `${String(c.exp_month).padStart(2, "0")}/${String(c.exp_year).slice(-2)}`, unaVez: !f.save };
      } else t = { pm: `pm_sim_${br}_${n.slice(-4)}`, marca: br!, ultimos4: n.slice(-4), vence: fmtE(ex), unaVez: !f.save };
      if (f.save) {
        const g = await guardarTarjeta(t.pm, t.vence).catch(() => null);
        if (g?.ok) { const s: TarjetaG = g.tarjeta; t = { pm: s.pm, marca: s.marca, ultimos4: s.ultimos4, vence: s.vence, def: s.def }; }
        else return fin(g ? (es ? g.msg.es : g.msg.en) : E2("No se pudo guardar. Revisa tu conexión.", "Could not save. Check your connection."));
      }
      fin();
      if (vivoM.current) onUsar(t, t); // si la hoja ya se cerró, no se elige nada a escondidas (la tarjeta guardada sale la próxima vez)
    } catch {
      fin(E2("No se pudo usar la tarjeta. Revisa tu conexión.", "Could not use the card. Check your connection."));
    }
  };
  const elegidaT = tarjetas.find((t) => t.pm === elegida) ?? null;
  const sbStripe = stripe && !!pk?.startsWith("pk_test_");

  // Rediseño del 20 dic: número, vence, CVC y código postal en UN bloque (como la hoja de pago de Stripe que usan DoorDash y Lyft); el error, debajo del bloque.
  const errBloque = stripe ? se.n.err || se.e.err || se.c.err : nErr || eErr;
  const cargando = stripe && st === "cargando";
  const chip = (b: string, grande = false) => <span className={`grid flex-none place-items-center bg-ink font-mono font-extrabold tracking-[0.04em] text-white ${grande ? "h-[30px] w-[44px] rounded-[7px] text-[9.5px]" : "rounded-[5px] px-1.5 py-[3px] text-[8.5px]"}`}>{marcaB(b)}</span>;
  const marcaVista = stripe ? se.brand : br ?? "";
  if (Vista) return <Vista {...{ es, paso, tarjetas, elegida, declinada, nota, efectivo, carteras, f, uf, stripe, rN, rE, rC, estado: st, reintentar, conLlave: !!pk, errBloque, error, ok, falta, ocupado, cerrar: onClose }} irA={setPaso} elegir={setElegida} guardarSiempre={!!guardarSiempre}
    escribeN={(x) => { const d = dg(x); uf({ n: fmtN(d.slice(0, brandOf(d) === "amex" ? 15 : 16)) }); }} escribeE={(x) => uf({ e: fmtE(dg(x).slice(0, 4)) })} soloNum={(x, k) => dg(x).slice(0, k)} usarNueva={() => void usarNueva()} usar={(t) => onUsar(t)} prueba={modo === "simulador" ? "simulador" : sbStripe ? "stripe" : null} />;
  const cuerpo = (
    <div className="flex flex-col gap-[18px]">
      <div className="flex items-start gap-3">
        {paso === "add" && tarjetas.length > 0 && <button type="button" aria-label={E2("Volver", "Back")} disabled={ocupado} onClick={() => setPaso("list")} className="grid size-11 flex-none place-items-center rounded-full bg-ink/[.06] focus-visible:ring-2 focus-visible:ring-action/30"><Icon name="chevronLeft" size={16} /></button>}
        <div className="min-w-0 flex-1">
          <div className="font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.035em]">{paso === "add" ? E2("Agregar tarjeta", "Add a card") : E2("Método de pago", "Payment method")}</div>
          {nota && <div data-nota className="mt-1.5 text-pretty text-[13.5px] font-medium leading-[1.45] text-ink/65">{nota}</div>}
        </div>
        <button type="button" aria-label={E2("Cerrar", "Close")} onClick={onClose} className="grid size-11 flex-none place-items-center rounded-full bg-ink/[.06] focus-visible:ring-2 focus-visible:ring-action/30"><Icon name="close" size={15} /></button>
      </div>
      {paso === "list" ? (
        <>
          <div className="flex flex-col gap-2">
            <div className={K}>{E2("TUS TARJETAS", "YOUR CARDS")}</div>
            {tarjetas.map((t) => { const on = elegida === t.pm, dec = declinada === t.pm; return (
              <button key={t.pm} type="button" onClick={() => setElegida(t.pm)} className={`flex min-h-[64px] w-full items-center gap-3 rounded-[15px] bg-white px-3.5 py-3 text-left focus-visible:ring-2 focus-visible:ring-action/30 ${on ? "border-[1.5px] border-ink" : "border border-ink/10"}`}>
                {chip(t.marca, true)}
                <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold leading-[1.3]">{tarjetaL(t)}</span>
                  <span className={`mt-0.5 block text-[12px] font-medium leading-[1.4] ${dec ? "font-semibold text-danger" : "text-ink/60"}`}>{dec ? E2("Tu banco la rechazó hace un momento", "Your bank declined it a moment ago") : `${E2("Vence ", "Expires ")}${t.vence}${t.def ? E2(" · Predeterminada", " · Default") : ""}${t.unaVez ? E2(" · Solo para este pago", " · This payment only") : ""}`}</span></span>
                <span className={`size-5 flex-none rounded-full ${on ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`} />
              </button>); })}
            <button type="button" onClick={() => setPaso("add")} className="flex min-h-[56px] w-full items-center gap-3 rounded-[15px] border border-dashed border-ink/20 px-3.5 py-3 text-left focus-visible:ring-2 focus-visible:ring-action/30">
              <span className="grid h-[30px] w-[44px] flex-none place-items-center rounded-[7px] bg-action/10"><Icon name="plus" size={16} color="var(--tl-action)" strokeWidth={2.2} /></span>
              <span className="flex-1 text-[14px] font-bold text-action">{E2("Agregar tarjeta de crédito o débito", "Add a credit or debit card")}</span>
            </button>
          </div>
          <div>
            <div className="flex"><Button variant="primary" block disabled={!elegidaT} onClick={() => elegidaT && onUsar(elegidaT)}>{`${E2("Usar ", "Use ")}${elegidaT ? tarjetaL(elegidaT) : ""}`}</Button></div>
            <div className="mt-2.5 text-pretty text-center text-[12px] font-medium leading-[1.5] text-ink/60">{E2(`Si hay un reembolso, vuelve a tu ${elegidaT ? tarjetaL(elegidaT) : "tarjeta"} en 3 a 5 días hábiles.`, `If there is a refund, it goes back to your ${elegidaT ? tarjetaL(elegidaT) : "card"} in 3 to 5 business days.`)}</div>
          </div>
        </>
      ) : (
        <>
          {stripe && st === "fallo" && (
            <div role="alert" data-pago-fallo className="flex flex-col gap-2.5 rounded-[14px] border border-danger/30 bg-danger/[.06] px-3.5 py-3">
              <div className="text-pretty text-[13px] font-semibold leading-[1.5] text-danger">{pk
                ? E2("No se pudo cargar el pago seguro. Revisa tu conexión y vuelve a intentarlo.", "Could not load secure payment. Check your connection and try again.")
                : E2("El pago con tarjeta no está disponible en este momento. Vuelve a intentarlo en unos minutos.", "Card payment is not available right now. Try again in a few minutes.")}</div>
              <div className="flex"><Button variant="secondary" size="sm" onClick={reintentar}>{E2("Reintentar", "Try again")}</Button></div>
            </div>
          )}
          <div>
            <div className="flex items-center justify-between gap-3"><span className={K}>{E2("TARJETA", "CARD")}</span>
              <span aria-hidden className="flex gap-1">{["visa", "mc", "amex", "disc"].map((m) => <span key={m} className="rounded-[4px] bg-ink/[.07] px-1.5 py-[3px] font-mono text-[8px] font-extrabold tracking-[0.04em] text-ink/60">{marcaB(m)}</span>)}</span></div>
            <div data-bloque-tarjeta className={`mt-2 overflow-hidden rounded-[14px] bg-white focus-within:ring-2 focus-within:ring-action/25 ${errBloque ? "border-[1.5px] border-danger" : "border border-ink/[.14]"} ${cargando ? "animate-pulse" : ""}`}>
              <div className="flex items-center">
                <span aria-hidden className="grid flex-none pl-3.5"><Icon name="card" size={18} color="rgba(11,14,18,.6)" /></span>
                {stripe
                  ? <div className={`${CELDA_S} pl-2.5`}><div ref={rN} aria-label={E2("Número de la tarjeta", "Card number")} data-stripe="numero" className="min-w-0 flex-1" /></div>
                  : <input value={f.n} onChange={(e) => { const d = dg(e.target.value); uf({ n: fmtN(d.slice(0, brandOf(d) === "amex" ? 15 : 16)) }); }} inputMode="numeric" autoComplete="cc-number" placeholder={E2("Número de la tarjeta", "Card number")} aria-label={E2("Número de la tarjeta", "Card number")} className={`${CELDA} pl-2.5`} />}
                {marcaVista && <span className="mr-3.5 flex-none">{chip(marcaVista)}</span>}
              </div>
              <div className="grid grid-cols-[1fr_0.8fr_1.15fr] border-t border-ink/[.1]">
                {stripe ? <div className={CELDA_S}><div ref={rE} aria-label={E2("Vence", "Expires")} data-stripe="vence" className="min-w-0 flex-1" /></div>
                  : <input value={f.e} onChange={(e) => uf({ e: fmtE(dg(e.target.value).slice(0, 4)) })} inputMode="numeric" autoComplete="cc-exp" placeholder={E2("MM/AA", "MM/YY")} aria-label={E2("Vence", "Expires")} className={`${CELDA} ${eErr ? "text-danger" : ""}`} />}
                {stripe ? <div className={`${CELDA_S} border-l border-ink/[.1]`}><div ref={rC} aria-label="CVC" data-stripe="cvc" className="min-w-0 flex-1" /></div>
                  : <input value={f.c} onChange={(e) => uf({ c: dg(e.target.value).slice(0, 4) })} inputMode="numeric" autoComplete="cc-csc" placeholder="CVC" aria-label="CVC" className={`${CELDA} border-l border-ink/[.1]`} />}
                <input value={f.z} onChange={(e) => uf({ z: dg(e.target.value).slice(0, 5) })} inputMode="numeric" autoComplete="postal-code" placeholder={E2("Código postal", "ZIP code")} aria-label={E2("Código postal", "ZIP code")} className={`${CELDA} border-l border-ink/[.1]`} />
              </div>
            </div>
            {cargando && <div role="status" className="mt-1.5 text-[12.5px] font-semibold text-ink/60">{E2("Cargando el pago seguro…", "Loading secure payment…")}</div>}
            {errBloque && <div role="alert" className="mt-1.5 text-[12.5px] font-semibold text-danger">{errBloque}</div>}
          </div>
          <div><div className={K}>{E2("NOMBRE EN LA TARJETA", "NAME ON CARD")}</div><input value={f.nm} onChange={(e) => uf({ nm: e.target.value.replace(/[0-9]/g, "").slice(0, 40) })} autoComplete="cc-name" placeholder={E2("Como aparece en la tarjeta", "As it appears on the card")} aria-label={E2("Nombre en la tarjeta", "Name on card")} className={`${CELDA} mt-2 rounded-[14px] border border-ink/[.14] bg-white focus-visible:ring-2 focus-visible:ring-action/25`} /></div>
          {!guardarSiempre && <button type="button" role="switch" aria-checked={f.save} onClick={() => uf({ save: !f.save })} className="flex min-h-11 w-full items-center gap-3 rounded-[11px] text-left focus-visible:ring-2 focus-visible:ring-action/30">
            <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold">{E2("Guardar para la próxima", "Save for next time")}</span><span className="mt-0.5 block text-[12.5px] font-medium text-ink/60">{E2("Pagas más rápido la próxima vez.", "Pay faster next time.")}</span></span>
            <span className={`relative h-[26px] w-[46px] flex-none rounded-full transition-colors ${f.save ? "bg-ink" : "bg-ink/20"}`}><span className={`absolute top-[3px] size-5 rounded-full bg-white transition-transform ${f.save ? "translate-x-[23px]" : "translate-x-[3px]"}`} /></span>
          </button>}
          {modo === "simulador" && <div className="rounded-[13px] bg-action/[.08] px-3.5 py-2.5 text-[12px] font-semibold leading-[1.5] text-action">{E2("Sandbox: usa 4242 4242 4242 4242 (aprobada), 4000 0000 0000 0002 (rechazada), 4000 0000 0000 9995 (sin fondos) o 4000 0027 6000 3184 (el banco pide confirmar). No se cobra nada real.", "Sandbox: use 4242 4242 4242 4242 (approved), 4000 0000 0000 0002 (declined), 4000 0000 0000 9995 (no funds) or 4000 0027 6000 3184 (the bank asks to confirm). Nothing real is charged.")}</div>}
          {sbStripe && <div data-nota-sandbox-stripe className="rounded-[13px] bg-action/[.08] px-3.5 py-2.5 text-[12px] font-semibold leading-[1.5] text-action">{E2("Sandbox de Stripe: usa 4242 4242 4242 4242, una fecha futura y cualquier CVC. No se cobra nada real.", "Stripe sandbox: use 4242 4242 4242 4242, any future date and any CVC. Nothing real is charged.")}</div>}
          {error && <div role="alert" className="text-[12.5px] font-semibold text-danger">{error}</div>}
          <div>
            <div className="flex"><Button variant="primary" block disabled={!ok || ocupado} onClick={usarNueva}>{ocupado ? E2("Guardando…", "Saving…") : E2("Usar esta tarjeta", "Use this card")}</Button></div>
            {!ok && !ocupado && <div className="mt-2 text-center text-[12.5px] font-semibold text-ink/60">{`${E2("Falta: ", "Missing: ")}${falta}`}</div>}
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[12px] font-medium text-ink/60"><Icon name="lock" size={13} color="rgba(11,14,18,.6)" />{E2("Cifrado por Stripe. To'Latino no ve tu número.", "Encrypted by Stripe. To'Latino never sees your number.")}</div>
        </>
      )}
    </div>
  );
  // Un solo diálogo: hoja abajo en el teléfono, ventana de 560 centrada desde lg.
  return (
    <div data-screen-label="Método de pago" className="fixed inset-0 z-[95]">
      <button type="button" aria-label={E2("Cerrar", "Close")} onClick={onClose} className="absolute inset-0 bg-ink/50 lg:bg-ink/45" />
      <div role="dialog" aria-modal="true" aria-label={E2("Método de pago", "Payment method")} className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[26px] bg-paper px-5 pb-7 pt-3 lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-[10vh] lg:max-h-[80dvh] lg:w-[560px] lg:-translate-x-1/2 lg:rounded-[24px] lg:p-7 lg:shadow-[0_30px_60px_-20px_rgba(11,14,18,.5)]">
        <div className="mx-auto mb-4 h-1 w-[38px] rounded-full bg-ink/15 lg:hidden" />{cuerpo}
      </div>
    </div>
  );
}
