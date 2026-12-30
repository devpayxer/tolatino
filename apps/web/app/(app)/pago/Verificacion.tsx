"use client";
/* 9k · 3-D Secure: «Tu banco pide confirmar» (hoja en el teléfono, ventana de 560 en escritorio, el mismo marco que Método de pago; hueco del diseño
   compuesto con sus piezas, REVISION 9k). Con Stripe de verdad, la verificación del banco se abre aquí mismo con Stripe.js (handleNextAction; en una
   renovación de Pro, confirmCardPayment con la tarjeta guardada): To'Latino nunca ve lo que la persona escribe en su banco. En el sandbox, el «banco»
   simulado contesta con dos botones. Después, el servidor mira la respuesta en Stripe (nunca le cree a la pantalla) y la pantalla vuelve a enviar lo
   mismo con la misma llave: nada se cobra dos veces. Cerrar no cobra nada: lo retenido se suelta solo si no se confirma a tiempo. */
import { conRed } from "@/lib/con-red";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useState, type ComponentType } from "react";
import { bancoSimulado, verificarPago } from "./acciones";
import { cargarStripe, type ModoTarjeta } from "./MetodoPago";
import { dosIdiomas } from "@/lib/dos-idiomas";

/* cliente.limpio (LV): la misma hoja con el dibujo nuevo, cuando la pantalla que cobra ya lo lleva (.lf-raiz); solo se baja entonces. */
const VerificacionL = dynamic(() => import("./limpio/Verificacion").then((m) => m.VerificacionL), { loading: () => null });
type N = "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;
/* Lo que el servidor manda cuando el banco pide verificar (lib/pagos/pasarela.ts · Verificar). */
// renta (27 nov, LAUNCH 9q): el depósito de una renta al recogerla, fuera de sesión: como la renovación, se vuelve a confirmar con la tarjeta guardada.
// cobro (28 nov, LAUNCH 9q): con renta, el COBRO de la renta (no el depósito); se confirma igual.
// que (29 nov, LAUNCH 9q): «un día más» (en la renta, en sesión), los días tarde (por el aviso) o el mes del plan del Hogar (por el aviso); se confirma igual,
// con la tarjeta guardada. «patrocinio» (0247): la renovación sola de un patrocinio (por el aviso a quien lo pagó), igual.
export type VerificarT = { pi: string; secreto: string; monto: number; pm: string | null; vence: string; renovacion: boolean; renta?: boolean; cobro?: boolean; que?: "dia" | "tarde" | "plan" | "patrocinio" };
/* Fuera de sesión (la renovación de Pro, la renta, el mes del plan, la renovación del patrocinio) se vuelve a confirmar con la tarjeta guardada; en sesión, handleNextAction. */
const conTarjeta = (v: VerificarT) => v.renovacion || !!v.renta || v.que === "plan" || v.que === "patrocinio";
import { usd as money } from "@/lib/dinero-comun";
const K = "font-mono text-[10px] font-bold tracking-[0.16em] text-ink/60";

// onListo(siguiente) · 28 nov (LAUNCH 9q): la otra verificación de la misma renta que quedó esperando (el depósito confirmado y el banco pide también el cobro).
export function Verificacion({ es, v, modo, pk, onListo, onCerrar, limpio = false }: { limpio?: boolean; es: boolean; v: VerificarT; modo: ModoTarjeta; pk: string | null; onListo: (siguiente?: string) => void; onCerrar: (terminada?: boolean) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState("");
  // HGR-27 · Cómo quedó, cuando ya no hay nada que confirmar (el banco dijo que no, o venció): la hoja lo dice y solo ofrece volver.
  const [fin, setFin] = useState(""), cerrar = () => onCerrar(!!fin);
  const despues = async (r: { ok: true; listo: boolean; siguiente?: string } | { ok: false; msg: { es: string; en: string }; fin?: true }) => {
    if (!r.ok && r.fin) { setFin(es ? r.msg.es : r.msg.en); return; }
    if (!r.ok) { setError(es ? r.msg.es : r.msg.en); return; }
    if (!r.listo) { setError(E2("Tu banco todavía no lo confirma. Termina en la ventana de tu banco o prueba otra vez.", "Your bank has not confirmed it yet. Finish in your bank's window or try again.")); return; }
    onListo(r.siguiente);
  };
  const confirmar = async () => {
    if (ocupado) return;
    setOcupado(true); setError("");
    try {
      if (modo === "simulador") { await despues(await bancoSimulado(v.pi, true)); return; }
      if (!pk) { setError(E2("El pago seguro no está disponible ahora.", "Secure payment is not available right now.")); return; }
      const s = await cargarStripe(pk, es ? "es" : "en");
      const r = conTarjeta(v) && v.pm ? await s.confirmCardPayment(v.secreto, { payment_method: v.pm }) : await s.handleNextAction({ clientSecret: v.secreto });
      if (r.error) {
        // En sesión, un «no» del banco cierra el intento: lo dice el servidor, que lo mira en Stripe. Fuera de sesión se puede volver a confirmar.
        const s2 = conTarjeta(v) ? null : await verificarPago(v.pi).catch(() => null);
        if (s2 && (s2.ok ? s2.listo : s2.fin)) await despues(s2); else setError(r.error.message);
        return;
      }
      await despues(await verificarPago(v.pi));
    } catch {
      setError(E2("No se pudo abrir tu banco. Revisa tu conexión y prueba de nuevo.", "Could not open your bank. Check your connection and try again."));
    } finally { setOcupado(false); }
  };
  const noFuiYo = async () => {
    if (ocupado) return;
    setOcupado(true); setError("");
    try { await despues(await conRed(() => bancoSimulado(v.pi, false))); } finally { setOcupado(false); }
  };
  const texto = v.que === "dia"
          ? E2(`Para quedarte la renta un día más se cobran ${money(v.monto)}, y tu banco pide que confirmes que eres tú. Se abre aquí mismo; To'Latino no ve lo que escribes en tu banco.`, `To keep the rental one more day, ${money(v.monto)} is charged, and your bank asks you to confirm it is you. It opens right here; To'Latino does not see what you type at your bank.`)
          : v.que === "tarde"
          ? E2(`Para cobrar ${money(v.monto)} y cerrar tu renta, tu banco pide que confirmes que eres tú. Se abre aquí mismo; To'Latino no ve lo que escribes en tu banco.`, `To charge ${money(v.monto)} and close your rental, your bank asks you to confirm it is you. It opens right here; To'Latino does not see what you type at your bank.`)
          : v.que === "plan"
          ? E2(`Para cobrar ${money(v.monto)} de tu plan, tu banco pide que confirmes que eres tú. Se abre aquí mismo; To'Latino no ve lo que escribes en tu banco.`, `To charge ${money(v.monto)} for your plan, your bank asks you to confirm it is you. It opens right here; To'Latino does not see what you type at your bank.`)
          : v.que === "patrocinio"
          ? E2(`Para renovar tu patrocinio se cobran ${money(v.monto)}, y tu banco pide que confirmes que eres tú. Se abre aquí mismo; To'Latino no ve lo que escribes en tu banco.`, `To renew your sponsorship, ${money(v.monto)} is charged, and your bank asks you to confirm it is you. It opens right here; To'Latino does not see what you type at your bank.`)
          : v.renta && v.cobro
          ? E2(`Para cobrar la renta de ${money(v.monto)}, tu banco pide que confirmes que eres tú. Se abre aquí mismo; To'Latino no ve lo que escribes en tu banco.`, `To charge the ${money(v.monto)} rent, your bank asks you to confirm it is you. It opens right here; To'Latino does not see what you type at your bank.`)
          : v.renta
          ? E2(`Para retener el depósito de ${money(v.monto)} de tu renta, tu banco pide que confirmes que eres tú. Se abre aquí mismo; To'Latino no ve lo que escribes en tu banco.`, `To hold the ${money(v.monto)} deposit for your rental, your bank asks you to confirm it is you. It opens right here; To'Latino does not see what you type at your bank.`)
          : v.renovacion
          ? E2(`Para cobrar ${money(v.monto)} de Pro, tu banco pide que confirmes que eres tú. Se abre aquí mismo; To'Latino no ve lo que escribes en tu banco.`, `To charge ${money(v.monto)} for Pro, your bank asks you to confirm it is you. It opens right here; To'Latino does not see what you type at your bank.`)
          : E2(`Para retener ${money(v.monto)} en tu tarjeta, tu banco pide que confirmes que eres tú. Se abre aquí mismo; To'Latino no ve lo que escribes en tu banco.`, `To hold ${money(v.monto)} on your card, your bank asks you to confirm it is you. It opens right here; To'Latino does not see what you type at your bank.`);
  const pie = v.que === "dia" ? E2("Si cierras sin confirmar, no se cobra nada y la fecha de devolver no cambia.", "If you close without confirming, nothing is charged and the return date does not change.")
        : v.que === "patrocinio" ? E2("Si no lo confirmas a tiempo, no se cobra nada y el patrocinio no se renueva.", "If you do not confirm it in time, nothing is charged and the sponsorship does not renew.")
        : v.que ? E2("Si no lo confirmas a tiempo, no se cobra nada.", "If you do not confirm it in time, nothing is charged.")
        : E2("Si cierras sin confirmar, no se cobra nada: lo retenido se suelta solo.", "If you close without confirming, nothing is charged: the hold is released on its own.");
  if (limpio) return <VerificacionL es={es} fin={fin} monto={money(v.monto)} texto={texto} pie={pie} prueba={modo === "simulador"} error={error} ocupado={ocupado} confirmar={() => void confirmar()} noFuiYo={() => void noFuiYo()} cerrar={cerrar} />;
  const cuerpo = (
    <div className="flex flex-col gap-3.5" data-pantalla="PAGO-3DS">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-display text-[19px] font-extrabold leading-[1.2] tracking-[-0.03em]">{fin ? E2("La verificación terminó", "The verification is over") : E2("Tu banco pide confirmar", "Your bank asks you to confirm")}</div>
          <div className="mt-1 font-mono text-[10px] font-bold tracking-[0.12em] text-ink/60">{`3-D SECURE · ${money(v.monto)}`}</div>
        </div>
        <button type="button" aria-label={E2("Cerrar", "Close")} onClick={cerrar} className="grid size-11 flex-none place-items-center rounded-[11px] bg-ink/5"><Icon name="close" size={15} /></button>
      </div>
      {fin ? <>
        <div role="alert" data-pieza="verificacion-terminada" className="text-pretty text-[13.5px] font-medium leading-[1.55] text-ink/70">{fin}</div>
        <div className="flex"><Button variant="primary" block onClick={cerrar}>{E2("Volver", "Go back")}</Button></div>
      </> : <>
      <div className="text-pretty text-[13.5px] font-medium leading-[1.55] text-ink/70">
        {texto}
      </div>
      {modo === "simulador" && (
        <div className="rounded-[15px] border border-ink/10 bg-white px-3.5 py-3">
          <div className={K}>{E2("BANCO DE PRUEBA · SANDBOX", "TEST BANK · SANDBOX")}</div>
          <div className="mt-1 text-[12.5px] font-semibold leading-[1.5] text-ink/70">{E2("Así se ve la pregunta de un banco de verdad. Elige qué contesta tu banco.", "This is how a real bank's question looks. Choose what your bank answers.")}</div>
        </div>
      )}
      {error && <div role="alert" className="text-[12px] font-semibold text-danger">{error}</div>}
      <div className="flex"><Button variant="primary" block disabled={ocupado} onClick={confirmar}>{ocupado ? E2("Esperando a tu banco…", "Waiting for your bank…") : E2("Confirmar con mi banco", "Confirm with my bank")}</Button></div>
      {modo === "simulador" && <div className="flex"><Button variant="secondary" block disabled={ocupado} onClick={noFuiYo}>{E2("No fui yo", "It was not me")}</Button></div>}
      <div className="text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{pie}</div>
      </>}
      <div className="text-center font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{E2("PAGO SEGURO CON STRIPE · 3D SECURE", "SECURED BY STRIPE · 3D SECURE")}</div>
    </div>
  );
  return (
    <>
      <div data-screen-label="Verificación del banco" className="fixed inset-0 z-[96] lg:hidden">
        <button type="button" aria-label={E2("Cerrar", "Close")} onClick={cerrar} className="absolute inset-0 bg-ink/50" />
        <div role="dialog" aria-modal="true" aria-label={E2("Verificación del banco", "Bank verification")} className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[26px] bg-paper px-5 pb-7 pt-3"><div className="mx-auto mb-4 h-1 w-[38px] rounded-full bg-ink/15" />{cuerpo}</div>
      </div>
      <div data-screen-label="Verificación del banco · desktop" className="fixed inset-0 z-[96] hidden lg:block">
        <button type="button" aria-label={E2("Cerrar", "Close")} onClick={cerrar} className="absolute inset-0 bg-ink/45" />
        <div role="dialog" aria-modal="true" aria-label={E2("Verificación del banco", "Bank verification")} className="absolute left-1/2 top-[10vh] max-h-[80vh] w-[560px] -translate-x-1/2 overflow-y-auto rounded-[22px] bg-paper p-6 shadow-[0_30px_60px_-20px_rgba(11,14,18,.5)]">{cuerpo}</div>
      </div>
    </>
  );
}

/* Para cada pantalla que cobra: si el servidor contestó `verificar`, abre la hoja y, al confirmar, vuelve a enviar lo mismo (la misma llave). */
export function useVerificacion(es: boolean, modo: ModoTarjeta | null | undefined, pk: string | null | undefined) {
  const [v, setV] = useState<{ x: VerificarT; luego: () => void; limpio: boolean } | null>(null);
  return {
    /* true si había que verificar (la pantalla no muestra el error de siempre). */
    pide: (r: unknown, luego: () => void) => {
      const x = r && typeof r === "object" && "verificar" in r ? (r as { verificar?: VerificarT }).verificar : undefined;
      if (!x || !modo) return false;
      setV({ x, luego, limpio: !!document.querySelector(".lf-raiz") }); return true;
    },
    hoja: v && modo ? <Verificacion limpio={v.limpio} es={es} v={v.x} modo={modo} pk={pk ?? null} onCerrar={() => setV(null)} onListo={() => { const f = v.luego; setV(null); f(); }} /> : null,
  };
}
