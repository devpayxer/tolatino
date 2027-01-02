"use client";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { fechaEn } from "@/lib/zona";
import type { useCuentaUi } from "../../(app)/cuenta/Marco";
import { useSalir } from "../../(app)/cuenta/useSalir";
import type { Gente } from "@/lib/negocio-cambios";
import { traspasoAceptar, traspasoRechazar } from "../../(app)/cuenta/ajustes/negocio/acciones";

/* De la gente del negocio: antes de aceptar, solo cuántos son; los nombres (`gente`), al aceptar. */
export type Recibe = { estado: "offered" | "accepted"; negocio: string; de: string; vence: string; cobro: boolean; pro: boolean; cuantos: { panel: number; puerta: number }; gente: Gente[] };

/* CTA-2 · Recibir un negocio: qué recibe (el negocio, de quién, cuántos entran hoy, los cobros y Pro) y aceptar o no. Compuesta como la invitación al equipo
   (/e/{código}) con PanelBloques. Aceptar no cambia el dueño: lo aprueba el equipo de To'Latino. */
/* 30 dic (MF) · Lo que recibe la vista de la app nueva (limpio/Vista.tsx): el estado y los manejadores de aquí, ya hechos. Solo pinta. */
export type PropsRecibir = { es: boolean; codigo: string; tz: string; tel: string; v: Recibe | null; error: { es: string; en: string } | null };
export type CtxRecibir = { es: boolean; v: Recibe | null; porque: string; hecho: "" | "si" | "no"; busy: "" | "si" | "no"; err: string; tel: string; vence: string; responder: (si: boolean) => void; otroTel: () => void;
  queda: { titulo: string; sub: string; si: string; alSi: () => void } | null; cerrarQueda: () => void; cuenta: () => void };
export function Recibir({ es, codigo, tz, tel, v, error, Vista }: PropsRecibir & { Vista?: ComponentType<CtxRecibir> }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const [err, setErr] = useState(""), [busy, setBusy] = useState<"" | "si" | "no">(""), [hecho, setHecho] = useState<"" | "si" | "no">("");
  const tl = tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3");
  const dia = (iso: string) => fechaEn(iso, es, tz, { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  const eye = E2("TRASPASO DE UN NEGOCIO", "BUSINESS HANDOVER"), B: Bloque[] = [];
  const cuenta = { l: E2("Ir a mi cuenta", "Go to my account"), v: "secondary", onClick: () => router.push("/cuenta") };
  const responder = async (si: boolean) => {
    if (busy) return;
    setBusy(si ? "si" : "no"); setErr("");
    const r = await (si ? traspasoAceptar(codigo) : traspasoRechazar(codigo)).catch(() => null);
    setBusy("");
    if (!r) { setErr(E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); return; }
    if (!r.ok) { setErr(es ? r.mensaje.es : r.mensaje.en); return; }
    setHecho(si ? "si" : "no");
    if (si) refrescar(router); // los nombres de quienes entran llegan del servidor, ya aceptado
  };
  // Entrar con otro teléfono es salir de esta cuenta: la misma puerta que «Cerrar sesión» (sube lo pendiente y, si queda algo, lo dice aquí y vuelve a preguntar).
  const [queda, setQueda] = useState<ReturnType<typeof useCuentaUi>["hoja"]>(null);
  const otroTel = useSalir(es, { toast: setErr, setHoja: setQueda }, `/traspaso/${codigo}`);
  if (Vista) return <Vista es={es} v={v} porque={error ? (es ? error.es : error.en) : ""} hecho={hecho} busy={busy} err={err} tel={tl} vence={v ? dia(v.vence) : ""} responder={(si) => void responder(si)} otroTel={() => void otroTel()}
    queda={queda ? { titulo: queda.title, sub: queda.sub ?? "", si: queda.yes, alSi: queda.onYes } : null} cerrarQueda={() => setQueda(null)} cuenta={cuenta.onClick} />;
  if (hecho === "no") {
    B.push({ type: "head", eye, t: E2("No lo aceptaste", "You declined it"), s: E2("Se lo decimos a quien te lo quiso pasar. El negocio sigue siendo suyo.", "We let the person who offered it know. The business is still theirs.") }, { type: "acts", items: [cuenta] });
  } else if (!v) {
    B.push({ type: "head", eye, t: E2("Este enlace no sirve", "This link does not work"), s: error ? (es ? error.es : error.en) : "" });
    B.push({ type: "kv", items: [{ k: E2("ENTRASTE CON", "SIGNED IN AS"), v: tl }] });
    B.push({ type: "acts", items: [{ l: E2("Entrar con otro teléfono", "Sign in with another phone"), v: "primary", icon: "phone", onClick: () => void otroTel() }, cuenta] });
    if (err) B.push({ type: "note", tone: "warn", icon: "warning", t: err });
    if (queda) B.push({ type: "note", tone: "warn", icon: "warning", t: `${queda.title}. ${queda.sub}` }, { type: "acts", items: [{ l: queda.yes, v: "secondary", onClick: queda.onYes }] });
  } else if (hecho === "si" || v.estado === "accepted") {
    B.push({ type: "head", eye, t: E2(`Aceptaste recibir ${v.negocio}`, `You accepted ${v.negocio}`), s: E2("El equipo de To'Latino lo revisa y espera 72 horas por seguridad. Te avisamos cuando sea tuyo; hasta entonces no cambia nada.", "The To'Latino team reviews it and waits 72 hours for safety. We let you know when it is yours; until then nothing changes.") });
    // Una persona puede entrar al panel y a la puerta: sale en las dos listas, como las cuenta la oferta.
    for (const [k, icon, L] of [[E2("ENTRAN AL PANEL", "OPEN THE DASHBOARD"), "users", v.gente.filter((g) => g.panel)], [E2("ESCANEAN EN LA PUERTA", "SCAN AT THE DOOR"), "ticket", v.gente.filter((g) => g.puerta)]] as const)
      if (L.length) B.push({ type: "rows", k, items: L.map((g, i) => ({ key: `${icon}:${i}`, icon, t: g.nombre, chev: false })) });
    if (v.gente.length) B.push({ type: "note", tone: "info", icon: "info", t: E2("Cuando el negocio sea tuyo, quien ya entraba al panel se queda sin permisos y los porteros terminan solo el evento que ya les toca. Tú decides quién sigue.", "Once the business is yours, people who could open the dashboard lose their access and door staff only finish the event already under way. You decide who stays.") });
    B.push({ type: "acts", items: [cuenta] });
  } else {
    const n = (x: number) => (x === 0 ? E2("Nadie más", "No one else") : x === 1 ? E2("1 persona", "1 person") : E2(`${x} personas`, `${x} people`));
    B.push({ type: "head", eye, t: E2(`${v.de} quiere pasarte ${v.negocio}`, `${v.de} wants to hand you ${v.negocio}`), s: E2(`Responde antes del ${dia(v.vence).replace(/\.$/, "")}.`, `Answer before ${dia(v.vence)}.`) });
    B.push({ type: "rows", k: E2("LO QUE RECIBES", "WHAT YOU RECEIVE"), items: [
      { icon: "users", t: E2("Entran al panel", "Open the dashboard"), s: n(v.cuantos.panel), chev: false }, { icon: "ticket", t: E2("Escanean en la puerta", "Scan at the door"), s: n(v.cuantos.puerta), chev: false },
      { icon: "card", t: v.cobro ? E2("Cobros con tarjeta: cuenta conectada", "Card payouts: account connected") : E2("Cobros con tarjeta: sin cuenta", "Card payouts: no account"), s: v.cobro ? E2("Los envíos al banco del negocio esperan a que confirmes esa cuenta o conectes la tuya. Las ventas siguen.", "The business’s bank payouts wait until you confirm that account or connect yours. Sales continue.") : E2("Conectas la tuya para cobrar con tarjeta.", "Connect yours to take cards."), chev: false },
      { icon: "bag", t: E2("Pedidos y citas", "Orders and bookings"), s: E2("Ves los pedidos y citas que siguen abiertos. Lo terminado antes se queda con el dueño anterior, salvo un trabajo con garantía vigente. No ves lo que cobró ni lo que llegó a su banco.", "You see the orders and bookings that are still open. What was finished before stays with the previous owner, except a job with a warranty in force. You don’t see what they were paid or what went to their bank."), chev: false },
      { icon: "star", t: v.pro ? E2("Plan Pro", "Pro plan") : E2("Plan Free", "Free plan"), s: v.pro ? E2("Para seguir con Pro pones tu tarjeta: la de antes deja de pagar.", "To keep Pro you add your card: the previous one stops paying.") : undefined, chev: false },
    ] });
    B.push({ type: "note", tone: "ink", icon: "shield", t: E2("Si aceptas, el equipo de To'Latino lo aprueba y entonces pasas a ser el dueño: decides quién entra, los precios y los cobros.", "If you accept, the To'Latino team approves it and then you become the owner: you decide who gets in, the prices and the payouts.") });
    if (err) B.push({ type: "note", tone: "warn", icon: "warning", t: err });
    B.push({ type: "acts", items: [{ l: busy === "si" ? E2("Aceptando…", "Accepting…") : E2("Aceptar el negocio", "Accept the business"), v: "primary", icon: "check", off: !!busy, onClick: () => void responder(true) }, { l: E2("No lo quiero", "I don’t want it"), v: "secondary", icon: "close", off: !!busy, onClick: () => void responder(false) }] });
  }
  return (
    <main className="min-h-dvh bg-paper pb-10" data-screen-label="Traspaso · recibir un negocio">
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-[calc(20px+env(safe-area-inset-top))]">
        <PanelBloques bloques={B} h1={24} />
      </div>
    </main>
  );
}
