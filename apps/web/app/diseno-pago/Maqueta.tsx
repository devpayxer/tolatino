"use client";
/* Maqueta del pago de una reserva (solo sandbox, datos de ejemplo; nada llama al servidor). La cáscara imita el paso «Revisa y envía» de /n/[id]/visita. */
import * as UI from "@tolatino/ui";
import { useState, type ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ResumenPago, SalidasDeposito } from "../(app)/pago/ResumenPago";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, StepHeader } = UI as unknown as Record<"Icon" | "Button" | "StepHeader", ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.18em] text-ink/55";
const nada = () => undefined;

export function Maqueta({ p, e, es }: { p: string; e: string; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const con = e === "con" || e === "rechazada", rech = e === "rechazada";
  const [hoja, setHoja] = useState(p === "hoja");
  const neg = "Brillo Móvil Detailing";
  const pay = {
    screenLabel: "Booking · pago", priceLabel: E2("PRECIO", "PRICE"),
    lines: [{ label: E2("Lavado completo a domicilio", "Full mobile wash"), sub: E2("Tamaño: carro", "Size: car"), value: "$60" }],
    totalLabel: E2("Total del servicio", "Service total"), total: "$60", howLabel: E2("CÓMO SE COBRA", "HOW YOU PAY"),
    rows: [
      { label: E2("Hoy", "Today"), sub: E2("Depósito. Se retiene al enviar y se descuenta del total.", "Deposit. Held when you send and taken off the total."), value: "$20" },
      { label: E2("Antes de tocar el carro", "Before touching the car"), sub: E2("El precio es el publicado.", "The price is the posted one."), value: "—" },
      { label: E2("Al terminar", "When done"), sub: E2("Se cobra lo final, nunca más de lo aprobado.", "The final amount is charged, never more than approved."), value: "$40" },
    ],
    card: con
      ? { screenLabel: "Booking · método de pago", kind: "brand" as const, brand: "VISA", label: "Visa ·· 4242", sub: rech ? E2("Tu banco la rechazó. Cambia de tarjeta.", "Your bank declined it. Change the card.") : E2("El depósito se retiene al enviar", "Deposit held when you send"), change: E2("Cambiar", "Change"), onClick: () => setHoja(true) }
      : { screenLabel: "Booking · método de pago", kind: "none" as const, label: E2("Agregar tarjeta", "Add a card"), sub: E2("Crédito o débito. Hoy solo se retiene el depósito.", "Credit or debit. Today only the deposit is held."), onClick: () => setHoja(true) },
    cardError: rech ? E2("No se pudo retener el depósito con esta tarjeta.", "The deposit could not be held with this card.") : undefined,
  };
  const dev = E2("Te devolvemos $20", "We refund $20"), GR = "var(--tl-open-text)";
  const salidas = { screenLabel: "Booking · tu depósito", title: E2("TU DEPÓSITO DE $20", "YOUR $20 DEPOSIT"),
    rows: [
      { label: E2("Cancelas hasta 12 h antes", "You cancel up to 12 h before"), value: dev, color: GR },
      { label: E2(`${neg} no contesta en 2 h`, `${neg} does not reply in 2 h`), value: dev, color: GR },
      { label: E2(`${neg} no puede a esa hora`, `${neg} cannot make that time`), value: E2("Te propone otra hora", "Proposes another time"), color: "var(--tl-action)" },
      { label: E2("Cancelas después o no estás", "You cancel later or are not there"), value: E2(`Se queda con ${neg}`, `Kept by ${neg}`), color: "var(--tl-danger)" },
    ],
    foot: E2("Los reembolsos vuelven a tu tarjeta en 3 a 5 días hábiles.", "Refunds go back to your card in 3 to 5 business days.") };
  const filas: [string, string][] = [[E2("SERVICIO", "SERVICE"), E2("Lavado completo a domicilio", "Full mobile wash")], [E2("CUÁNDO", "WHEN"), E2("Lun 21 dic · 10:00 AM", "Mon Dec 21 · 10:00 AM")], [E2("VEHÍCULO", "VEHICLE"), "2017 Toyota Corolla"], [E2("DÓNDE", "WHERE"), "143 N Laurel St, Hazleton PA"]];
  const resumen = (
    <div className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
      <div className="border-b border-ink/[.07] px-[15px] py-3.5"><div className={K}>{E2("TU CITA", "YOUR BOOKING")}</div><div className="mt-[5px] font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em]">{neg}</div></div>
      <div className="px-[15px] py-0.5">{filas.map(([k, v], n) => <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-right text-[12.5px] font-bold leading-[1.45]">{v}</span></div>)}</div>
    </div>
  );
  const cta = con && !rech ? E2("Enviar solicitud", "Send request") : rech ? E2("Cambiar tarjeta", "Change card") : E2("Agregar tarjeta", "Add card");
  const barra = (
    <div className="flex items-center gap-3.5">
      <div className="flex-none pl-1"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{E2("HOY SE RETIENE", "HELD TODAY")}</div><div className="mt-1 font-display text-[21px] font-extrabold leading-none tracking-[-0.02em]">$20</div></div>
      <div className="flex min-w-0 flex-1"><Button variant="primary" block onClick={con && !rech ? nada : () => setHoja(true)}>{cta}</Button></div>
    </div>
  );
  return (
    <div className="min-h-[100dvh] bg-paper">
      <div className="pb-[130px] lg:hidden">
        <div className="sticky top-0 z-20 grid"><StepHeader title={E2("Revisa y envía", "Review and send")} step={3} total={3} backLabel={E2("Volver", "Back")} onBack={nada} /></div>
        <div className="flex flex-col gap-3 px-4 pt-4">{resumen}<ResumenPago {...pay} /><SalidasDeposito {...salidas} /></div>
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px]">{barra}</div>
      </div>
      <div className="mx-auto hidden max-w-[1180px] px-[30px] pb-[60px] pt-[22px] lg:block">
        <div className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} strokeWidth={2} />{neg}</div>
        <div className="mt-3.5"><h1 className="m-0 font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.045em]">Booking</h1><div className="mt-[9px] font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{`${neg} · ${E2("Lavado completo a domicilio", "Full mobile wash")}`.toUpperCase()}</div></div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_400px] items-start gap-x-12 gap-y-8">
          <div className="flex min-w-0 flex-col gap-[26px]"><div><div className="mb-3 font-display text-[20px] font-extrabold leading-[1.1] tracking-[-0.03em]">{E2("Antes de enviar", "Before you send")}</div><div className="flex flex-col gap-3"><SalidasDeposito {...salidas} /></div></div></div>
          <aside className="flex flex-col gap-3">{resumen}<ResumenPago {...pay} /><div className="rounded-[22px] border border-ink/10 bg-white px-5 py-[18px] shadow-[var(--shadow-float)]">{barra}</div></aside>
        </div>
      </div>
      {hoja && <HojaTarjeta es={es} estado={p === "hoja" ? e : ""} onClose={() => setHoja(false)} />}
    </div>
  );
}

/* La hoja «Agregar tarjeta» (solo el aspecto; el campo seguro real se conecta en pago/MetodoPago.tsx). */
function HojaTarjeta({ es, estado, onClose }: { es: boolean; estado: string; onClose: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const llena = estado === "llena", err = estado === "error", lista = estado === "lista";
  const [save, setSave] = useState(true);
  const num = llena ? "4242 4242 4242 4242" : err ? "4000 0000 0000 0000" : "", exp = llena ? "08/28" : err ? "13/27" : "", cvc = llena ? "123" : "", zip = llena ? "18201" : "", nom = llena ? "Marisol Peña" : "";
  const celda = "h-[52px] w-full min-w-0 bg-transparent px-3.5 text-[15px] font-semibold outline-none placeholder:font-medium placeholder:text-ink/40";
  const falta = llena ? "" : err ? E2("Revisa la fecha", "Check the date") : E2("Falta el número de la tarjeta", "The card number is missing");
  const marcas = ["VISA", "MC", "AMEX", "DISC"];
  const tarjetas = [{ b: "VISA", l: "Visa ·· 4242", s: E2("Vence 08/28 · Predeterminada", "Expires 08/28 · Default"), on: true }, { b: "MC", l: "Mastercard ·· 5454", s: E2("Vence 11/27", "Expires 11/27"), on: false }];
  const cuerpo = lista ? (
    <>
      <div className="flex flex-col gap-2">
        {tarjetas.map((t) => (
          <button key={t.l} type="button" className={`flex min-h-[64px] w-full items-center gap-3 rounded-[15px] bg-white px-3.5 py-3 text-left ${t.on ? "border-[1.5px] border-ink" : "border border-ink/10"}`}>
            <span className="grid h-[30px] w-[44px] flex-none place-items-center rounded-[7px] bg-ink font-mono text-[9.5px] font-extrabold tracking-[0.04em] text-white">{t.b}</span>
            <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold leading-[1.3]">{t.l}</span><span className="mt-0.5 block text-[12px] font-medium text-ink/60">{t.s}</span></span>
            <span className={`size-[20px] flex-none rounded-full ${t.on ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`} />
          </button>
        ))}
        <button type="button" className="flex min-h-[56px] w-full items-center gap-3 rounded-[15px] border border-dashed border-ink/20 px-3.5 py-3 text-left">
          <span className="grid h-[30px] w-[44px] flex-none place-items-center rounded-[7px] bg-action/10"><Icon name="plus" size={16} color="var(--tl-action)" strokeWidth={2.2} /></span>
          <span className="flex-1 text-[14px] font-bold text-action">{E2("Agregar tarjeta de crédito o débito", "Add a credit or debit card")}</span>
        </button>
      </div>
      <div className="flex"><Button variant="primary" block>{E2("Usar Visa ·· 4242", "Use Visa ·· 4242")}</Button></div>
    </>
  ) : (
    <>
      <div>
        <div className="flex items-center justify-between"><span className={K}>{E2("TARJETA", "CARD")}</span><span className="flex gap-1">{marcas.map((m) => <span key={m} className="rounded-[4px] bg-ink/[.07] px-1.5 py-[3px] font-mono text-[8px] font-extrabold tracking-[0.04em] text-ink/55">{m}</span>)}</span></div>
        <div className={`mt-2 overflow-hidden rounded-[14px] bg-white ${err ? "border-[1.5px] border-danger" : "border border-ink/[.14]"}`}>
          <div className="flex items-center"><span className="grid flex-none pl-3.5"><Icon name="card" size={18} color="rgba(11,14,18,.45)" /></span><input readOnly defaultValue={num} placeholder={E2("Número de la tarjeta", "Card number")} aria-label={E2("Número de la tarjeta", "Card number")} inputMode="numeric" className={`${celda} pl-2.5`} />{(llena || err) && <span className="mr-3.5 flex-none rounded-[5px] bg-ink px-1.5 py-[3px] font-mono text-[8.5px] font-extrabold text-white">VISA</span>}</div>
          <div className="grid grid-cols-[1fr_0.8fr_1.15fr] border-t border-ink/[.1]">
            <input readOnly defaultValue={exp} placeholder={E2("MM/AA", "MM/YY")} aria-label={E2("Vence", "Expires")} className={`${celda} ${err ? "text-danger" : ""}`} />
            <input readOnly defaultValue={cvc} placeholder="CVC" aria-label="CVC" className={`${celda} border-l border-ink/[.1]`} />
            <input readOnly defaultValue={zip} placeholder={E2("Código postal", "ZIP code")} aria-label={E2("Código postal", "ZIP code")} className={`${celda} border-l border-ink/[.1]`} />
          </div>
        </div>
        {err && <div role="alert" className="mt-1.5 text-[12.5px] font-semibold text-danger">{E2("El mes va del 01 al 12.", "The month goes from 01 to 12.")}</div>}
      </div>
      <div>
        <div className={K}>{E2("NOMBRE EN LA TARJETA", "NAME ON CARD")}</div>
        <input readOnly defaultValue={nom} placeholder={E2("Como aparece en la tarjeta", "As it appears on the card")} aria-label={E2("Nombre en la tarjeta", "Name on card")} className={`${celda} mt-2 rounded-[14px] border border-ink/[.14] bg-white`} />
      </div>
      <button type="button" role="switch" aria-checked={save} onClick={() => setSave(!save)} className="flex min-h-11 w-full items-center gap-3 text-left">
        <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold">{E2("Guardar para la próxima", "Save for next time")}</span><span className="mt-0.5 block text-[12.5px] font-medium text-ink/60">{E2("Pagas más rápido la próxima vez.", "Pay faster next time.")}</span></span>
        <span className={`relative h-[26px] w-[46px] flex-none rounded-full transition-colors ${save ? "bg-ink" : "bg-ink/20"}`}><span className={`absolute top-[3px] size-5 rounded-full bg-white transition-transform ${save ? "translate-x-[23px]" : "translate-x-[3px]"}`} /></span>
      </button>
      <div>
        <div className="flex"><Button variant="primary" block disabled={!llena}>{E2("Usar esta tarjeta", "Use this card")}</Button></div>
        {falta && <div className="mt-2 text-center text-[12.5px] font-semibold text-ink/60">{falta}</div>}
      </div>
      <div className="flex items-center justify-center gap-1.5 text-[12px] font-medium text-ink/55"><Icon name="lock" size={13} color="rgba(11,14,18,.5)" />{E2("Cifrado por Stripe. To'Latino no ve tu número.", "Encrypted by Stripe. To'Latino never sees your number.")}</div>
    </>
  );
  return (
    <div className="fixed inset-0 z-[95]">
      <button type="button" aria-label={E2("Cerrar", "Close")} onClick={onClose} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={E2("Método de pago", "Payment method")} className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[26px] bg-paper px-5 pb-7 pt-3 lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-[10vh] lg:max-h-[80vh] lg:w-[520px] lg:-translate-x-1/2 lg:rounded-[24px] lg:p-7 lg:shadow-[0_30px_60px_-20px_rgba(11,14,18,.5)]">
        <div className="mx-auto mb-4 h-1 w-[38px] rounded-full bg-ink/15 lg:hidden" />
        <div className="flex flex-col gap-[18px]">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.035em]">{lista ? E2("Método de pago", "Payment method") : E2("Agregar tarjeta", "Add a card")}</div>
              <div className="mt-1.5 text-pretty text-[13.5px] font-medium leading-[1.45] text-ink/65">{E2("Para tu depósito de $20. Se retiene al enviar y se cobra cuando el negocio confirma.", "For your $20 deposit. Held when you send and charged when the business confirms.")}</div>
            </div>
            <button type="button" aria-label={E2("Cerrar", "Close")} onClick={onClose} className="grid size-11 flex-none place-items-center rounded-full bg-ink/[.06]"><Icon name="close" size={15} /></button>
          </div>
          {cuerpo}
        </div>
      </div>
    </div>
  );
}
