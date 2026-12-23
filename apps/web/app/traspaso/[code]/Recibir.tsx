"use client";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { olvidarSinConexion } from "@/lib/boletos-sin-conexion";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { traspasoAceptar, traspasoRechazar } from "../../(app)/cuenta/ajustes/negocio/acciones";

/* Lo que se ve antes de aceptar: de la gente del negocio, solo cuántos son. */
export type Recibe = { estado: "offered" | "accepted"; negocio: string; de: string; vence: string; cobro: boolean; pro: boolean; cuantos: { panel: number; puerta: number } | null };

/* CTA-2 · Recibir un negocio: qué recibe (el negocio, de quién, cuántos entran hoy, los cobros y Pro) y aceptar o no. Compuesta como la invitación al equipo
   (/e/{código}) con PanelBloques. Aceptar no cambia el dueño: lo aprueba el equipo de To'Latino. */
export function Recibir({ es, codigo, tel, v, error }: { es: boolean; codigo: string; tel: string; v: Recibe | null; error: { es: string; en: string } | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const [err, setErr] = useState(""), [busy, setBusy] = useState<"" | "si" | "no">(""), [hecho, setHecho] = useState<"" | "si" | "no">("");
  const tl = tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3");
  const dia = (iso: string) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "America/New_York", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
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
  };
  const otroTel = async () => { await olvidarSinConexion(); await fetch("/api/cuenta/salir", { method: "POST" }).catch(() => null); router.replace(`/entrar?volver=${encodeURIComponent(`/traspaso/${codigo}`)}`); };
  if (hecho === "no") {
    B.push({ type: "head", eye, t: E2("No lo aceptaste", "You declined it"), s: E2("Se lo decimos a quien te lo quiso pasar. El negocio sigue siendo suyo.", "We let the person who offered it know. The business is still theirs.") }, { type: "acts", items: [cuenta] });
  } else if (!v) {
    B.push({ type: "head", eye, t: E2("Este enlace no sirve", "This link does not work"), s: error ? (es ? error.es : error.en) : "" });
    B.push({ type: "kv", items: [{ k: E2("ENTRASTE CON", "SIGNED IN AS"), v: tl }] });
    B.push({ type: "acts", items: [{ l: E2("Entrar con otro teléfono", "Sign in with another phone"), v: "primary", icon: "phone", onClick: () => void otroTel() }, cuenta] });
  } else if (hecho === "si" || v.estado === "accepted") {
    B.push({ type: "head", eye, t: E2(`Aceptaste recibir ${v.negocio}`, `You accepted ${v.negocio}`), s: E2("El equipo de To'Latino lo revisa y espera 72 horas por seguridad. Te avisamos cuando sea tuyo; hasta entonces no cambia nada.", "The To'Latino team reviews it and waits 72 hours for safety. We let you know when it is yours; until then nothing changes.") }, { type: "acts", items: [cuenta] });
  } else {
    const n = (x: number) => (x === 0 ? E2("Nadie más", "No one else") : x === 1 ? E2("1 persona", "1 person") : E2(`${x} personas`, `${x} people`));
    B.push({ type: "head", eye, t: E2(`${v.de} quiere pasarte ${v.negocio}`, `${v.de} wants to hand you ${v.negocio}`), s: E2(`Responde antes del ${dia(v.vence).replace(/\.$/, "")}.`, `Answer before ${dia(v.vence)}.`) });
    B.push({ type: "rows", k: E2("LO QUE RECIBES", "WHAT YOU RECEIVE"), items: [
      ...(v.cuantos ? [{ icon: "users", t: E2("Entran al panel", "Open the dashboard"), s: n(v.cuantos.panel), chev: false }, { icon: "ticket", t: E2("Escanean en la puerta", "Scan at the door"), s: n(v.cuantos.puerta), chev: false }] : []),
      { icon: "card", t: v.cobro ? E2("Cobros con tarjeta: cuenta conectada", "Card payouts: account connected") : E2("Cobros con tarjeta: sin cuenta", "Card payouts: no account"), s: v.cobro ? E2("Los envíos al banco del negocio esperan a que confirmes esa cuenta o conectes la tuya. Las ventas siguen.", "The business’s bank payouts wait until you confirm that account or connect yours. Sales continue.") : E2("Conectas la tuya para cobrar con tarjeta.", "Connect yours to take cards."), chev: false },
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
