"use client";
/* 9k · Confirmar el pago que el banco pidió verificar (renovación de Pro fuera de sesión): la misma hoja «Tu banco pide confirmar» de la app, abierta
   desde el aviso. Hecho → «Listo» y al plan; vencida o rechazada → lo dice y al plan (el siguiente intento sale solo).
   27 nov (LAUNCH 9q) · También el depósito de una renta al recogerla (rentaNum): hecho → la renta sigue sola; vencida o rechazada → no se cobró nada y en
   tu renta se cambia la tarjeta. El botón lleva a tu renta.
   28 nov (LAUNCH 9q) · Y el COBRO de la renta (v.cobro): hecho → la renta quedó cobrada y te la entregan. Si al confirmar el depósito el banco pide también el
   cobro de la renta, la hoja sigue con esa verificación (la misma página con su enlace: siguiente).
   29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · v.que: «un día más» (si el cliente cerró la hoja y abre la renta), los días tarde (el
   aviso renta_verify_tarde) y el mes del plan del Hogar (el aviso plan_verify; planNum: el botón lleva a tu plan). Cada uno dice lo que pasa si no lo
   confirma: «un día más», la fecha no cambia; los días tarde, se arreglan en el local; el plan, te avisamos lo que sigue.
   29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · v.que «patrocinio»: la renovación sola de un patrocinio (el aviso biz_patrocinio_verify /
   biz_patevt_verify a quien lo pagó; patHref: el botón lleva a su panel). Hecho → se renovó; si no la confirma, no se cobra nada y no se renueva. */
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import type { ModoTarjeta } from "../MetodoPago";
import { Verificacion, type VerificarT } from "../Verificacion";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { pedirLlave } from "../../llave/acciones";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button } = UI as unknown as Record<"Button", ComponentType<any>>;
/* cliente.limpio (LV): la misma página con el dibujo nuevo; solo se baja encendida. */
const ConfirmarL = dynamic(() => import("../limpio/Confirmar").then((m) => m.ConfirmarL), { loading: () => null });
export function VerificarCobro({ dib = null, es, v, estado: alAbrir, negocio, rentaNum, planNum, patHref, modo, pk }: { dib?: ReactNode; es: boolean; v: VerificarT; estado: string; negocio: string | null; rentaNum: string | null; planNum: string | null; patHref: string | null; modo: ModoTarjeta; pk: string | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  // HGR-27 · Terminó en la hoja (el banco dijo que no, o venció): la página lo dice y no vuelve a ofrecer confirmarla.
  const [terminada, setTerminada] = useState(false), estado = terminada ? "fallo" : alAbrir;
  const [abierta, setAbierta] = useState(estado === "pendiente"), [listo, setListo] = useState(estado === "verificada");
  // Seguridad · S-65 · Aquí ya leyó que el día de más quedó hecho: su renta no se lo vuelve a decir, y puede pedir otro.
  const diaVisto = listo && v.que === "dia" ? rentaNum : null;
  useEffect(() => { if (diaVisto) void pedirLlave("renta_dia", diaVisto, { otro: true }).catch(() => undefined); }, [diaVisto]);
  const plan = rentaNum ? `/renta/${rentaNum}` : planNum ? `/plan/${planNum}` : patHref ? patHref : negocio ? `/panel/${negocio}/cobros/plan` : "/cuenta";
  const t = v.que === "patrocinio" ? (listo ? [E2("Listo: tu banco lo confirmó", "Done: your bank confirmed it"), E2("La renovación de tu patrocinio quedó cobrada. En tu panel ves hasta cuándo sales en Patrocinados; te llega el aviso.", "Your sponsorship renewal went through. Your dashboard shows until when you show in Sponsored; you will get the notice.")]
    : estado === "pendiente" ? [E2("Tu banco pide confirmar la renovación de tu patrocinio", "Your bank asks you to confirm your sponsorship renewal"), E2("Confírmalo con tu banco para que tu patrocinio se renueve. Mientras tanto no sales en Patrocinados; si no lo confirmas, no se cobra nada y el patrocinio no se renueva.", "Confirm it with your bank so your sponsorship renews. Until then you do not show in Sponsored; if you do not confirm, nothing is charged and the sponsorship does not renew.")]
    : [E2("Esta confirmación ya no sirve", "This confirmation is no longer valid"), E2("Venció, tu banco la rechazó o apagaste la renovación. No se cobró nada y el patrocinio no se renovó: puedes comprar otro desde tu panel.", "It expired, your bank declined it or you turned off the renewal. Nothing was charged and the sponsorship did not renew: you can buy another from your dashboard.")])
    : rentaNum && v.que === "dia" ? (listo ? [E2("Listo: tu banco lo confirmó", "Done: your bank confirmed it"), E2("Te la quedas un día más: la nueva fecha para devolverla está en tu renta.", "You keep it one more day: the new return date is in your rental.")]
    : estado === "pendiente" ? [E2("Tu banco pide confirmar el día de más", "Your bank asks you to confirm the extra day"), E2("Para quedarte la renta un día más, confírmalo con tu banco. Si no lo confirmas, no se cobra nada y la fecha de devolver no cambia.", "To keep the rental one more day, confirm it with your bank. If you do not, nothing is charged and the return date does not change.")]
    : [E2("Esta confirmación ya no sirve", "This confirmation is no longer valid"), E2("Venció o tu banco la rechazó. No se cobró nada y la fecha de devolver no cambia: si la quieres un día más, vuelve a pedirlo en tu renta.", "It expired or your bank declined it. Nothing was charged and the return date does not change: if you want it one more day, ask again in your rental.")])
    : rentaNum && v.que === "tarde" ? (listo ? [E2("Listo: tu banco lo confirmó", "Done: your bank confirmed it"), E2("El cobro con el que se cierra tu renta quedó hecho. Te llega el aviso.", "The charge that closes your rental went through. You will get the notice.")]
    : estado === "pendiente" ? [E2("Confirma un cobro de tu renta", "Confirm a charge for your rental"), E2("Es el cobro con el que se cierra tu renta, en tu tarjeta; en tu renta ves por qué. Confírmalo con tu banco; si no, no se cobra nada y se arregla en el local.", "It is the charge that closes your rental, on your card; your rental shows why. Confirm it with your bank; otherwise nothing is charged and it is settled in person.")]
    : [E2("Esta confirmación ya no sirve", "This confirmation is no longer valid"), E2("Venció o tu banco la rechazó. No se cobró nada: se arregla en el local.", "It expired or your bank declined it. Nothing was charged: it is settled in person.")])
    : planNum ? (listo ? [E2("Listo: tu banco lo confirmó", "Done: your bank confirmed it"), E2("El cobro de tu plan quedó hecho y tu plan sigue. Te llega el aviso.", "Your plan charge went through and your plan continues. You will get the notice.")]
    : estado === "pendiente" ? [E2("Tu banco pide confirmar el cobro de tu plan", "Your bank asks you to confirm your plan charge"), E2("Confírmalo con tu banco para que el cobro del mes quede hecho. Si no lo confirmas, no se cobra nada y te avisamos lo que sigue con tu plan.", "Confirm it with your bank so this month's charge goes through. If you do not, nothing is charged and we let you know what happens next with your plan.")]
    : [E2("Esta confirmación ya no sirve", "This confirmation is no longer valid"), E2("Venció o tu banco la rechazó. No se cobró nada; en tu plan ves lo que sigue y puedes cambiar la tarjeta.", "It expired or your bank declined it. Nothing was charged; your plan shows what happens next and you can change the card.")])
    : rentaNum && v.cobro ? (listo ? [E2("Listo: tu banco lo confirmó", "Done: your bank confirmed it"), E2("La renta quedó cobrada: ya te la pueden entregar. Te llega el aviso.", "The rent is charged: they can hand it to you now. You will get the notice.")]
    : estado === "pendiente" ? [E2("Tu banco pide confirmar el cobro de la renta", "Your bank asks you to confirm the rent charge"), E2("Para entregarte la renta, el negocio cobra la renta en tu tarjeta. Confírmalo con tu banco para que quede cobrada.", "To hand you the rental, the business charges the rent to your card. Confirm it with your bank so it goes through.")]
    : [E2("Esta confirmación ya no sirve", "This confirmation is no longer valid"), E2("Venció o tu banco la rechazó. No se cobró nada y la renta sigue apartada: cambia la tarjeta en tu renta y avísale al negocio.", "It expired or your bank declined it. Nothing was charged and the rental stays on hold: change the card in your rental and let the business know.")])
    : rentaNum ? (listo ? [E2("Listo: tu banco lo confirmó", "Done: your bank confirmed it"), E2("El depósito quedó retenido y seguimos con tu renta: te avisamos en cuanto quede cobrada y te la puedan entregar.", "The deposit is held and we continue with your rental: we will let you know as soon as it is charged and they can hand it to you.")]
    : estado === "pendiente" ? [E2("Tu banco pide confirmar el depósito", "Your bank asks you to confirm the deposit"), E2("Para entregarte la renta, el negocio retiene el depósito en tu tarjeta. Confírmalo con tu banco para que quede retenido.", "To hand you the rental, the business holds the deposit on your card. Confirm it with your bank so it is held.")]
    : [E2("Esta confirmación ya no sirve", "This confirmation is no longer valid"), E2("Venció o tu banco la rechazó. No se cobró nada y la renta sigue apartada: cambia la tarjeta en tu renta y avísale al negocio.", "It expired or your bank declined it. Nothing was charged and the rental stays on hold: change the card in your rental and let the business know.")])
    : listo ? [E2("Listo: tu banco lo confirmó", "Done: your bank confirmed it"), E2("El cobro quedó hecho y tu plan sigue. Te llega el recibo.", "The charge went through and your plan continues. You will get the receipt.")]
    : estado === "pendiente" ? [E2("Tu banco pide confirmar", "Your bank asks you to confirm"), E2("Confirma con tu banco para que el cobro quede hecho.", "Confirm with your bank so the charge goes through.")]
    : [E2("Esta confirmación ya no sirve", "This confirmation is no longer valid"), E2("Venció o tu banco la rechazó. No se cobró nada; el siguiente intento sale solo y te avisamos.", "It expired or your bank declined it. Nothing was charged; the next attempt runs on its own and we will let you know.")];
  const irT = rentaNum ? E2("Ir a mi renta", "Go to my rental") : patHref ? E2("Ir a mi patrocinio", "Go to my sponsorship") : planNum || negocio ? E2("Ir a mi plan", "Go to my plan") : E2("Ir a mi cuenta", "Go to my account"), porAbrir = !listo && !abierta && estado === "pendiente";
  const hoja = abierta && !listo && <Verificacion limpio={!!dib} es={es} v={v} modo={modo} pk={pk} onCerrar={(t2) => { setAbierta(false); if (t2) setTerminada(true); }} onListo={(sig) => { setAbierta(false); if (sig) { router.push(`/pago/verificar?pi=${encodeURIComponent(sig)}`); return; } setListo(true); refrescar(router); }} />;
  if (dib) return <><ConfirmarL es={es} dibujo={dib} t={t[0]!} d={t[1]!} abrir={porAbrir ? () => setAbierta(true) : null} ir={() => router.push(plan)} irT={irT} />{hoja}</>;
  return (
    <>
    <main data-pantalla="PAGO-VERIFICAR" className="mx-auto flex min-h-dvh max-w-[560px] flex-col gap-4 bg-paper px-5 pb-10 pt-8">
      <div className="font-mono text-[10px] font-bold tracking-[0.16em] text-ink/60">{E2("PAGO SEGURO · 3D SECURE", "SECURE PAYMENT · 3D SECURE")}</div>
      <h1 className="font-display text-[24px] font-extrabold leading-[1.15] tracking-[-0.03em]">{t[0]}</h1>
      <p className="text-pretty text-[14px] font-medium leading-[1.55] text-ink/70">{t[1]}</p>
      <div className="flex flex-col gap-2.5">
        {porAbrir && <Button variant="primary" block onClick={() => setAbierta(true)}>{E2("Confirmar con mi banco", "Confirm with my bank")}</Button>}
        <Button variant="secondary" block onClick={() => router.push(plan)}>{irT}</Button>
      </div>
    </main>
    {hoja}
    </>
  );
}
