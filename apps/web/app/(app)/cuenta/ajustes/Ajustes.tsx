"use client";
/* USR-AJUSTES (diseño «To'Latino Mi cuenta» · setV): idioma (la pantalla y la cuenta) y «Letra más grande» (9t: por persona en el servidor,
   users.big_text; el marco de la app la aplica en cada página), mi ciudad, avisos, privacidad y seguridad, tu negocio (o publícalo), cerrar
   sesión y borrar mi cuenta. */
import type { NegocioMenu } from "@/lib/panel";
import { filaNegocio } from "../filaNegocio";
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { idiomaCuenta, letraGrande } from "../acciones-perfil";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../Marco";
import { useSalir } from "../useSalir";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useLimpio, useRotulo } from "../limpio/Interruptor";

export function Ajustes({ es, yo, ciudad, negocio, letra = false, pasar = [] }: { pasar?: { id: string; name: string }[]; es: boolean; yo: Yo; ciudad: string | null; negocio: NegocioMenu | null; letra?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio();
  const router = useRouter(), ui = useCuentaUi(), ir = (h: string) => router.push(h);
  const lang = async (l: "es" | "en") => { const r = await idiomaCuenta(l).catch(() => null); if (r?.ok) refrescar(router); else ui.toast(r ? E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again.") : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); };
  const [grande, setGrande] = useState(letra), [guardando, setGuardando] = useState(false);
  const cambiarLetra = async () => {
    if (guardando) return;
    const on = !grande;
    setGuardando(true); setGrande(on);
    const r = await letraGrande(on).catch(() => null);
    setGuardando(false);
    if (r?.ok) { ui.toast(on ? E2("Letra más grande activada.", "Larger text on.") : E2("Letra normal.", "Normal text.")); refrescar(router); }
    else { setGrande(!on); ui.toast(E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again.")); }
  };
  const salir = useSalir(es, ui);
  const B: Bloque[] = [
    { type: "sec", t: E2("Idioma y pantalla", "Language and display"), fs: "14px", mt: "0" },
    { type: "rows", rows: [{ ic: "globe", t: E2("Idioma", "Language"), s: es ? "ESPAÑOL" : "ENGLISH", acts: [["Español", es ? "primary" : "secondary", () => void lang("es")], ["English", es ? "secondary" : "primary", () => void lang("en")]] },
      { key: "letra", ic: "edit", t: E2("Letra más grande", "Larger text"), s: E2("SOLO EN LA APP, NO EN TU PANEL", "ONLY IN THE APP, NOT IN YOUR PANEL"), tog: grande, onTog: () => void cambiarLetra() }] },
    { type: "sec", t: E2("Tu cuenta", "Your account"), fs: "14px" },
    { type: "rows", rows: [
      { ic: "pin", t: E2("Mi ciudad", "My city"), s: u(`${ciudad ? ciudad : E2("SIN ELEGIR", "NOT CHOSEN")}${E2(" · CAMBIA CADA 30 DÍAS", " · CHANGES EVERY 30 DAYS")}`), chev: true, on: () => ir("/cuenta/ajustes/ciudad") },
      { ic: "bell", t: E2("Avisos", "Notifications"), s: E2("QUÉ TE LLEGA Y CUÁNDO", "WHAT YOU GET AND WHEN"), chev: true, on: () => ir("/cuenta/avisos") },
      { ic: "lock", t: E2("Privacidad y seguridad", "Privacy and security"), s: E2("QUIÉN TE VE · SESIONES", "WHO SEES YOU · SESSIONS"), chev: true, on: () => ir("/cuenta/ajustes/privacidad") },
      // 9k · Tus tarjetas guardadas (USR-PAGOS): quitar una.
      { ic: "card", t: E2("Pagos", "Payments"), s: E2("TUS TARJETAS GUARDADAS", "YOUR SAVED CARDS"), chev: true, on: () => ir("/cuenta/pagos") },
      negocio ? filaNegocio(es, negocio, ir)
        : { ic: "store", ibg: "rgba(0,229,196,.16)", ifg: "var(--tl-open-text)", t: E2("¿Tienes negocio?", "Have a business?"), s: E2("PRO 30 DÍAS GRATIS · SIN TARJETA", "PRO FREE FOR 30 DAYS · NO CARD"), chev: true, on: () => ir("/publica") },
      // CTA-2 · Pasar un negocio suyo a otra persona (y ver o cancelar el que está en curso: aquí llevan sus avisos).
      ...pasar.map((n) => ({ key: `pasar-${n.id}`, ic: "users", t: E2("Pasar mi negocio", "Hand over my business"), s: `${pasar.length > 1 ? `${u(n.name)} · ` : ""}${E2("A OTRA PERSONA", "TO SOMEONE ELSE")}`, chev: true, on: () => ir(`/cuenta/ajustes/negocio/${n.id}/pasar`) })),
    ] },
    { type: "rows", rows: [
      { ic: "close", ibg: "rgba(11,14,18,.05)", ifg: "rgba(11,14,18,.6)", t: E2("Cerrar sesión", "Sign out"), on: () => ui.setHoja({ title: E2("¿Cerrar sesión?", "Sign out?"), sub: E2("Para volver a entrar te pedimos tu teléfono.", "To sign back in we ask for your phone."), yes: E2("Cerrar sesión", "Sign out"), onYes: salir }) },
      { ic: "trash", ibg: "rgba(192,57,43,.08)", ifg: "var(--tl-danger)", t: E2("Borrar mi cuenta", "Delete my account"), s: E2("TIENES 30 DÍAS PARA ARREPENTIRTE", "YOU HAVE 30 DAYS TO CHANGE YOUR MIND"), chev: true, on: () => ir("/cuenta/ajustes/borrar") },
    ] },
  ];
  if (limpio) {
    const fl = (ic: string, t: string, d: string, h: string): Fila => ({ key: `${h}-${t}`, ic, forma: "cir", t, lin: [d], chev: true, on: () => ir(h) });
    return <Marco es={es} code="USR-AJUSTES" back="/cuenta" t={E2("Ajustes", "Settings")} s="" yo={yo} ui={ui} blocks={[
      { type: "sec", t: E2("Pantalla", "Display") }, { type: "rows", rows: [
        { key: "idioma", ic: "chat", forma: "cir", t: E2("Idioma", "Language"), lin: [es ? "Español" : "English"], chev: true, on: () => ui.setHoja({ title: E2("Idioma", "Language"), yes: "", onYes: () => undefined, opciones: [["chat", "Español", () => void lang("es"), es ? E2("El que usas", "In use") : undefined], ["chat", "English", () => void lang("en"), es ? undefined : E2("El que usas", "In use")]] }) },
        { key: "letra", t: E2("Letra más grande", "Larger text"), lin: [E2("Solo en la app, no en tu panel", "Only in the app, not in your panel")], tog: grande, onTog: () => void cambiarLetra() }] },
      { type: "sec", t: E2("Tu cuenta", "Your account") }, { type: "rows", rows: [
        fl("pin", E2("Mi ciudad", "My city"), `${ciudad ? ciudad.replace(/, [A-Z]{2}$/, "") : E2("Sin elegir", "Not chosen")}. ${E2("Se cambia cada 30 días", "Changes every 30 days")}`, "/cuenta/ajustes/ciudad"),
        fl("bell", E2("Avisos", "Notifications"), E2("Qué te llega y cuándo", "What you get and when"), "/cuenta/avisos"),
        fl("lock", E2("Privacidad y seguridad", "Privacy and security"), E2("Quién te ve, llaves y sesiones", "Who sees you, passkeys and sessions"), "/cuenta/ajustes/privacidad"),
        fl("card", E2("Pagos", "Payments"), E2("Tus tarjetas guardadas", "Your saved cards"), "/cuenta/pagos"),
        fl("shield", E2("Avisos de moderación", "Moderation notices"), E2("Lo que ocultamos y tus apelaciones", "What we hid and your appeals"), "/cuenta/moderacion")] },
      { type: "sec", t: E2("Tu negocio", "Your business") }, { type: "rows", rows: [
        fl("store", E2("Publica tu negocio", "List your business"), E2("Pro, 30 días gratis, sin tarjeta", "Pro, free for 30 days, no card"), "/publica"),
        fl("shield", E2("Recuperar mi negocio", "Claim my business"), E2("Si ya sale en To'Latino y no lo manejas tú", "If it is already on To'Latino and you don’t run it"), "/recuperar/buscar?q="),
        ...pasar.map((n) => fl("users", E2("Pasar mi negocio a otra persona", "Hand over my business"), n.name, `/cuenta/ajustes/negocio/${n.id}/pasar`))] },
      { type: "acts", btns: [[E2("Cerrar sesión", "Sign out"), "secondary", "", () => ui.setHoja({ title: E2("¿Cerrar sesión?", "Sign out?"), sub: E2("Para volver a entrar te pedimos tu teléfono.", "To sign back in we ask for your phone."), yes: E2("Cerrar sesión", "Sign out"), onYes: salir })]] },
      { type: "pieza", el: <button type="button" className="cl-enlace" onClick={() => ir("/cuenta/ajustes/borrar")}>{E2("Borrar mi cuenta", "Delete my account")}</button> }]} />;
  }
  return <Marco es={es} code="USR-AJUSTES" back="/cuenta" t={E2("Ajustes", "Settings")} s={E2("IDIOMA · CIUDAD · PRIVACIDAD", "LANGUAGE · CITY · PRIVACY")} blocks={B} yo={yo} ui={ui} />;
}
