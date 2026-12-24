"use client";
/* To'Latino Puerta · el marco: arriba oscuro y de alto contraste (la puerta es de noche) con las cifras en vivo; abajo la hoja clara con
   los bloques del sistema (listas legibles). Compuesto con tokens y PanelBloques (hueco #1 del plan, anotado en REVISION). */
import { Icon, PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function Cabeza({ eye, t, s, kpis, onBack, children }: { eye: string; t: string; s?: string; kpis?: Extract<Bloque, { type: "kpis" }>["items"]; onBack?: () => void; children?: ReactNode }) {
  return (
    <div style={{ padding: "calc(env(safe-area-inset-top, 0px) + 18px) 16px 16px", display: "flex", flexDirection: "column", gap: 12, maxWidth: 560, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        {onBack ? <span role="button" aria-label="Atrás" tabIndex={0} onClick={onBack} onKeyDown={(e) => { if (e.key === "Enter") onBack(); }} style={{ width: 40, height: 40, borderRadius: 13, border: "1px solid var(--tl-dark-line)", display: "grid", placeItems: "center", cursor: "pointer", flex: "none" }}><Icon name="chevronLeft" size={18} color="var(--tl-white)" /></span> : null}
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
          <span style={{ font: "700 9.5px 'JetBrains Mono',monospace", letterSpacing: ".12em", color: "rgba(255,255,255,.62)" }}>{eye}</span>
          <h1 style={{ margin: 0, font: "800 22px/1.15 Sora,sans-serif", letterSpacing: "-.03em", color: "var(--tl-white)", overflowWrap: "anywhere" }}>{t}</h1>
          {s ? <span style={{ font: "500 13.5px/1.45 Manrope,sans-serif", color: "rgba(255,255,255,.72)" }}>{s}</span> : null}
        </div>
      </div>
      {kpis?.length ? <PanelBloques bloques={[{ type: "kpis", cols: `repeat(${kpis.length},minmax(0,1fr))`, items: kpis }]} /> : null}
      {children}
    </div>);
}
export function Hoja({ children, pb = 40 }: { children: ReactNode; pb?: number }) {
  return (
    <div style={{ flex: 1, background: "var(--tl-paper)", color: "var(--tl-ink)", borderRadius: "24px 24px 0 0" }}>
      <div style={{ maxWidth: 560, margin: "0 auto", padding: `18px 16px ${pb}px`, display: "flex", flexDirection: "column", gap: 12, boxSizing: "border-box" }}>{children}</div>
    </div>);
}
/* Una cifra de la cabecera oscura (kpis del sistema con el fondo oscuro). */
export const kpiOscuro = (k: string, v: string, s?: string, alerta?: "warn" | "bad") => ({ k, v, s,
  bg: alerta === "bad" ? "var(--tl-danger)" : alerta === "warn" ? "var(--tl-pro)" : "var(--tl-dark-2)", fg: alerta === "warn" ? "var(--tl-ink)" : "var(--tl-white)", bd: "1px solid var(--tl-dark-line)" });

/* 35 · Sin acceso a esta puerta (el negocio quitó el teléfono, la puerta se cerró o venció): la lista de este teléfono ya se borró; lo que había
   subido sigue contando. La misma pantalla en la puerta con señal (PuertaCerrada) y en la app abierta en frío sin señal (SinSenal). */
/* `entrar`: S-129 · no es la puerta, es su cuenta la que no puede entrar ahora; el motivo sale en «Entrar», donde también se apela. */
export function SinAcceso({ es, volver, ayuda, entrar }: { es: boolean; volver: () => void; ayuda: () => void; entrar?: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (entrar) return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Cabeza eye="TO’LATINO PUERTA" t={E2("Tu cuenta no puede entrar ahora", "Your account can’t sign in right now")}
        s={E2("Por eso no puedes abrir la puerta ni escanear. Avísale al negocio para que ponga a otra persona.", "That is why you can’t open the door or scan. Tell the business so they can put someone else.")} />
      <Hoja><PanelBloques bloques={[
        { type: "note", tone: "warn", icon: "lock", t: E2("Se quitó la lista de este teléfono. Lo que escaneaste sin señal y no subió queda guardado y cifrado: sube si vuelves a entrar a tiempo.", "The list was removed from this phone. What you scanned offline and did not upload stays saved and encrypted: it uploads if you sign in again in time.") },
        { type: "acts", items: [{ l: E2("Entrar para ver por qué", "Sign in to see why"), v: "primary", icon: "key", onClick: entrar }] },
        { type: "rows", k: E2("AYUDA", "HELP"), items: [{ key: "a", icon: "help", t: E2("Cómo funciona la puerta", "How the door works"), s: E2("Escanear, sin señal y qué hacer en cada caso.", "Scanning, offline and what to do in each case."), chev: true, onClick: ayuda }] },
      ]} /></Hoja>
    </div>);
  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Cabeza eye="TO’LATINO PUERTA" t={E2("Ya no tienes acceso a esta puerta", "You no longer have access to this door")}
        s={E2("La puerta se cerró, ya pasó la hora del evento o el negocio te quitó de sus porteros. Si es un error, habla con el negocio.", "The door was closed, the event time is over, or the business removed you from its door staff. If this is a mistake, talk to the business.")} />
      <Hoja><PanelBloques bloques={[
        { type: "note", tone: "danger", icon: "lock", t: E2("Se borró la lista de este teléfono. Los escaneos que ya habían subido siguen contando.", "The list was wiped from this phone. Scans that had already uploaded still count.") },
        { type: "acts", items: [{ l: E2("Volver a tus puertas", "Back to your doors"), v: "primary", icon: "key", onClick: volver }] },
        { type: "rows", k: E2("AYUDA", "HELP"), items: [{ key: "a", icon: "help", t: E2("Cómo funciona la puerta", "How the door works"), s: E2("Escanear, sin señal y qué hacer en cada caso.", "Scanning, offline and what to do in each case."), chev: true, onClick: ayuda }] },
      ]} /></Hoja>
    </div>);
}
