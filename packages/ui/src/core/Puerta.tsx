"use client";
/* Piezas de la Puerta (app del portero) · TIPADAS del sistema de diseño (aprobadas por el fundador; fuente: docs/diseno/plan/puerta-flujo-completo.md §6).
   Compuestas solo con primitivos del sistema (tokens --tl-*, Sora / Manrope / JetBrains Mono, Icon, Button, QrCode). Nada llama al servidor:
   cada pieza es función de lo que recibe; TODO texto llega por props (ES/EN lo pone quien la usa), sin emoji.
   - Veredicto: el resultado del escaneo a pantalla completa (3 tonos: verde entra, ámbar revisar, rojo no entra), legible a un metro: color + palabra + ícono.
     role=status aria-live=assertive; el grupo («entran N de M») lleva − y + de 68 px; las acciones al pulgar miden 56 a 64 px.
   - Visor: la cámara con su retícula, la pastilla de aviso y el estado «sin permiso» (con dos botones de 56 a 58 px). El fondo real es el video; aquí, un boleto de ejemplo.
   - Cifras: la franja de tres cifras vivas sobre oscuro; la primera con su barra de aforo.
   - Pulgar: los botones grandes al pie (linterna · entradas · buscar), 62 px de alto; aria-pressed en el marcado.
   - Ultimo: el último escaneo en una línea (el anterior sí quedó).
   - Progreso / Descarga: la barra (role=progressbar) y la tarjeta de descarga de la lista de la puerta.
   - Entregas: lo entregado a una mesa, con su cuenta − N / M + (botones de 44 px, como «step»).
   Registradas en el catálogo /sistema (grupo «puerta») con su ejemplo en apps/web/app/sistema/ejemplos.tsx. */
import { Button, Icon, QrCode } from "../ds/index";
import type { CSSProperties, ReactNode } from "react";

const MONO = "'JetBrains Mono',ui-monospace,monospace";
export type Tono = "ok" | "warn" | "bad";
/* Los tres colores de la puerta (los de Escanear.tsx): fondo y tinta. Signal y Pro llevan tinta; Danger, blanco. */
const TONO: Record<Tono, [string, string, string]> = {
  ok: ["var(--tl-signal)", "var(--tl-ink)", "var(--tl-ink-tint)"],
  warn: ["var(--tl-pro)", "var(--tl-ink)", "var(--tl-ink-tint)"],
  bad: ["var(--tl-danger)", "var(--tl-white)", "var(--tl-white-tint)"],
};
/* Area tocable de 48 px con lo visible en 44: borde transparente de 2 px (el fondo no lo pinta) y margen negativo que devuelve el espacio. */
const AREA: CSSProperties = { width: 48, height: 48, padding: 0, margin: -2, border: "2px solid transparent", backgroundClip: "padding-box", boxSizing: "border-box" };
const GRANDE: CSSProperties = { height: 64, borderRadius: 18, font: "800 var(--size-title-md) Manrope,sans-serif" };

export type AccionV = { l: string; icon?: string; v?: "lleno" | "linea"; onClick?: () => void };
export type VeredictoP = {
  tono: Tono; icon: string; palabra: string; pie: string; nombre?: string; linea?: string; motivo?: string; ayuda?: string;
  datos?: { k: string; v: string }[]; sinSenal?: string; auto?: string;
  /* El grupo: «entran N de M» con − y +. */
  grupo?: { n: number; t: string; s: string; menos: string; mas: string; onMenos?: () => void; onMas?: () => void };
  acciones: AccionV[];
};

/* 1 · El veredicto a pantalla completa. */
export function Veredicto({ tono, icon, palabra, pie, nombre, linea, motivo, ayuda, datos, sinSenal, auto, grupo, acciones }: VeredictoP) {
  const [bg, fg, suave] = TONO[tono], n = palabra.length, tam = n <= 8 ? 60 : n <= 13 ? 46 : n <= 18 ? 38 : 32;
  return (
    <div role="status" aria-live="assertive" data-veredicto={tono} style={{ minHeight: "100dvh", background: bg, color: fg }}>
      <div style={{ minHeight: "100dvh", maxWidth: 560, margin: "0 auto", boxSizing: "border-box", padding: "calc(env(safe-area-inset-top, 0px) + 18px) 20px calc(env(safe-area-inset-bottom, 0px) + 20px)", display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span style={{ font: `700 var(--size-ui-xs) ${MONO}`, letterSpacing: ".12em" }}>{pie}</span>
          {sinSenal ? <span style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 9px", borderRadius: 8, background: fg, color: bg, font: `800 var(--size-mono-sm) ${MONO}`, letterSpacing: ".08em" }}><Icon name="wifi" size={13} color={bg} />{sinSenal}</span> : null}
        </div>
        <span aria-hidden style={{ width: 84, height: 84, borderRadius: 999, background: fg, display: "grid", placeItems: "center", marginTop: 6 }}><Icon name={icon} size={46} color={bg} strokeWidth={2.6} /></span>
        <span style={{ font: `800 ${tam}px/1 Sora,sans-serif`, letterSpacing: "-.04em", overflowWrap: "anywhere" }}>{palabra}</span>
        {nombre ? <span style={{ font: "800 30px/1.12 Sora,sans-serif", letterSpacing: "-.03em", overflowWrap: "anywhere" }}>{nombre}</span> : null}
        {linea ? <span style={{ font: "700 var(--size-title)/1.4 Manrope,sans-serif" }}>{linea}</span> : null}
        {motivo ? <span style={{ padding: "14px 16px", borderRadius: 18, background: suave, font: "800 20px/1.3 Manrope,sans-serif" }}>{motivo}</span> : null}
        {grupo ? (
          <div style={{ padding: "14px 12px", borderRadius: 22, background: suave, display: "flex", alignItems: "center", gap: 10 }}>
            <Button variant="primary" size="lg" icon="minus" aria-label={grupo.menos} onClick={grupo.onMenos} style={{ width: 68, height: 68, padding: 0, borderRadius: 20, flex: "none" }}>{""}</Button>
            <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 2, textAlign: "center" }}>
              <span style={{ font: "800 60px/1 Sora,sans-serif", letterSpacing: "-.04em" }}>{grupo.n}</span>
              <span style={{ font: "800 var(--size-title-sm)/1.25 Manrope,sans-serif" }}>{grupo.t}</span>
              <span style={{ font: "600 var(--size-ui-md)/1.3 Manrope,sans-serif" }}>{grupo.s}</span>
            </span>
            <Button variant="primary" size="lg" icon="plus" aria-label={grupo.mas} onClick={grupo.onMas} style={{ width: 68, height: 68, padding: 0, borderRadius: 20, flex: "none" }}>{""}</Button>
          </div>) : null}
        {datos?.length ? (
          <div style={{ padding: "4px 16px", borderRadius: 18, background: suave, display: "flex", flexDirection: "column" }}>
            {datos.map((d, i) => (
              <div key={d.k} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 14, padding: "11px 0", borderTop: i ? `1px solid ${suave}` : "none" }}>
                <span style={{ font: `700 var(--size-mono) ${MONO}`, letterSpacing: ".12em", flex: "none" }}>{d.k}</span>
                <span style={{ font: "800 var(--size-title)/1.25 Manrope,sans-serif", textAlign: "right", overflowWrap: "anywhere" }}>{d.v}</span>
              </div>))}
          </div>) : null}
        {ayuda ? <span style={{ font: "600 var(--size-title-sm)/1.45 Manrope,sans-serif" }}>{ayuda}</span> : null}
        <span style={{ flex: 1, minHeight: 8 }} />
        {auto ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <span aria-hidden style={{ height: 5, borderRadius: 99, background: suave, overflow: "hidden" }}><span style={{ display: "block", width: "62%", height: "100%", borderRadius: 99, background: fg }} /></span>
            <span style={{ font: `700 var(--size-ui-xs) ${MONO}`, letterSpacing: ".1em" }}>{auto}</span>
          </div>) : null}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {/* Button «block» es flex: 1 (pensado para una fila): cada uno va en su fila para conservar su alto. */}
          {acciones.map((a, i) => <div key={i} style={{ display: "flex" }}>{a.v === "linea"
            ? <Button variant="ghost" size="lg" block icon={a.icon} onClick={a.onClick} style={{ ...GRANDE, height: 56, background: "transparent", color: fg, border: `2px solid ${fg}` }}>{a.l}</Button>
            : <Button variant={tono === "bad" ? "secondary" : "primary"} size="lg" block icon={a.icon} onClick={a.onClick} style={{ ...GRANDE, ...(tono === "bad" ? { border: "none" } : {}) }}>{a.l}</Button>}</div>)}
        </div>
      </div>
    </div>);
}

/* Un QR de ejemplo (no es un boleto: módulos fijos con sus tres esquinas) para que la cámara de la maqueta tenga algo delante. */
const QR_EJ: boolean[][] = Array.from({ length: 25 }, (_, r) => Array.from({ length: 25 }, (_, c) => {
  const esq = (r0: number, c0: number) => { const a = r - r0, b = c - c0; return a >= 0 && a < 7 && b >= 0 && b < 7 ? (a === 0 || a === 6 || b === 0 || b === 6 || (a >= 2 && a <= 4 && b >= 2 && b <= 4)) : null; };
  const e = esq(0, 0) ?? esq(0, 18) ?? esq(18, 0);
  if (e !== null) return e;
  if ((r < 8 && c < 8) || (r < 8 && c > 16) || (r > 16 && c < 8)) return false;
  return ((r * 7 + c * 13 + ((r * c) % 5) * 3 + (r % 3) * (c % 4)) % 9) < 4;
}));

export type VisorP = {
  estado: "listo" | "poca_luz" | "sin_permiso"; ayuda: string; t?: string; s?: string; cta?: string; cta2?: string; onCta?: () => void; onCta2?: () => void;
  /* La pastilla sobre la cámara: poca luz, escaneando salidas, sin conexión. */
  pastilla?: { l: string; tono: "pro" | "danger" | "signal"; icon: string };
  /* La cámara de verdad (el video de la app): ocupa todo el visor y reemplaza al boleto de ejemplo; la retícula, la pastilla y la ayuda van encima. */
  fondo?: ReactNode;
};
/* 2 · La cámara. En la app real el fondo es el video (Escaner.tsx); aquí, un boleto de ejemplo delante. */
export function Visor({ estado, ayuda, t, s, cta, cta2, onCta, onCta2, pastilla, fondo }: VisorP) {
  const col = estado === "poca_luz" ? "var(--tl-pro)" : "var(--tl-signal)";
  const esquina = (pos: CSSProperties, bordes: CSSProperties): ReactNode => <span aria-hidden style={{ position: "absolute", width: 44, height: 44, ...pos, ...bordes }} />;
  const L = `5px solid ${col}`;
  return (
    <div data-visor={estado} style={{ position: "relative", flex: 1, minHeight: 300, borderRadius: 26, overflow: "hidden", background: "radial-gradient(120% 90% at 50% 38%, var(--tl-dark-3), var(--tl-dark-1))", border: "1px solid var(--tl-dark-line)", display: "grid", placeItems: "center" }}>
      {estado === "sin_permiso" ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: 24, textAlign: "center", color: "var(--tl-white)", maxWidth: 340 }}>
          <span style={{ width: 64, height: 64, borderRadius: 999, background: "var(--tl-danger)", display: "grid", placeItems: "center" }}><Icon name="warning" size={32} color="var(--tl-white)" strokeWidth={2.4} /></span>
          <span style={{ font: "800 var(--size-h2)/1.2 Sora,sans-serif", letterSpacing: "-.02em" }}>{t}</span>
          <span style={{ font: "500 14.5px/1.5 Manrope,sans-serif", color: "var(--tl-dark-text-2)" }}>{s}</span>
          {cta ? <div style={{ display: "flex", alignSelf: "stretch" }}><Button variant="secondary" size="lg" block icon="right" onClick={onCta} style={{ ...GRANDE, height: 58, border: "none" }}>{cta}</Button></div> : null}
          {cta2 ? <div style={{ display: "flex", alignSelf: "stretch" }}><Button variant="ghost" size="lg" block icon="search" onClick={onCta2} style={{ ...GRANDE, height: 56, color: "var(--tl-white)", border: "2px solid var(--tl-dark-line)" }}>{cta2}</Button></div> : null}
        </div>
      ) : (
        <>
          {fondo ? <span style={{ position: "absolute", inset: 0, display: "block" }}>{fondo}</span> : null}
          <div style={{ position: "relative", width: "min(70%, 264px)", aspectRatio: "1 / 1", display: "grid", placeItems: "center" }}>
            {fondo ? null : <span style={{ padding: 10, borderRadius: 14, background: "var(--tl-white)", opacity: estado === "poca_luz" ? 0.16 : 0.92, lineHeight: 0, transform: "rotate(-3deg)" }}><QrCode matrix={QR_EJ} size={168} /></span>}
            {esquina({ top: 0, left: 0 }, { borderTop: L, borderLeft: L, borderTopLeftRadius: 18 })}
            {esquina({ top: 0, right: 0 }, { borderTop: L, borderRight: L, borderTopRightRadius: 18 })}
            {esquina({ bottom: 0, left: 0 }, { borderBottom: L, borderLeft: L, borderBottomLeftRadius: 18 })}
            {esquina({ bottom: 0, right: 0 }, { borderBottom: L, borderRight: L, borderBottomRightRadius: 18 })}
          </div>
          {pastilla ? <span style={{ position: "absolute", top: 14, left: 14, right: 14, display: "flex", justifyContent: "center" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 14px", borderRadius: 12, background: `var(--tl-${pastilla.tono})`, color: pastilla.tono === "danger" ? "var(--tl-white)" : "var(--tl-ink)", font: "800 var(--size-body)/1.25 Manrope,sans-serif" }}>
              <Icon name={pastilla.icon} size={17} color={pastilla.tono === "danger" ? "var(--tl-white)" : "var(--tl-ink)"} />{pastilla.l}</span></span> : null}
          <span style={{ position: "absolute", left: 16, right: 16, bottom: 14, textAlign: "center", font: "700 var(--size-ui-xl)/1.35 Manrope,sans-serif", color: fondo ? "var(--tl-white)" : "var(--tl-dark-text-2)", textShadow: fondo ? "0 1px 6px rgba(0,0,0,.75)" : undefined }}>{ayuda}</span>
        </>)}
    </div>);
}

/* Los tres botones del pulgar bajo la cámara (58 px de alto, como btnGrande de Escanear.tsx): el marcado va en blanco; los demás, en línea sobre oscuro. */
export type PulgarItem = { l: string; icon: string; on?: boolean; tono?: "pro" | "danger"; onClick?: () => void };
export function Pulgar({ items }: { items: PulgarItem[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${items.length},minmax(0,1fr))`, gap: 8 }}>
      {items.map((x) => {
        const bg = x.on ? (x.tono ? `var(--tl-${x.tono})` : "var(--tl-white)") : "var(--tl-dark-2)", fg = x.on ? (x.tono === "danger" ? "var(--tl-white)" : "var(--tl-ink)") : "var(--tl-white)";
        return (
          <button key={x.l} type="button" aria-pressed={!!x.on} onClick={x.onClick} style={{ font: "inherit", margin: 0, minWidth: 0, height: 62, borderRadius: 18, background: bg, color: fg, border: x.on ? "none" : "1px solid var(--tl-dark-line)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, cursor: "pointer", padding: "0 6px", boxSizing: "border-box" }}>
            <Icon name={x.icon} size={20} color={fg} strokeWidth={2.2} />
            <span style={{ font: `800 var(--size-mono) ${MONO}`, letterSpacing: ".06em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{x.l}</span>
          </button>);
      })}
    </div>);
}

/* La franja de la puerta sobre la cámara: tres cifras grandes (ADENTRO · FALTAN · RECHAZADOS), la primera con su barra de aforo. */
export function Cifras({ items }: { items: { k: string; v: string; s?: string; pct?: number; alerta?: "warn" | "bad" }[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `1.25fr repeat(${items.length - 1},minmax(0,1fr))`, gap: 8 }}>
      {items.map((x) => {
        const bg = x.alerta === "bad" ? "var(--tl-danger)" : x.alerta === "warn" ? "var(--tl-pro)" : "var(--tl-dark-2)", fg = x.alerta === "warn" ? "var(--tl-ink)" : "var(--tl-white)";
        return (
          <div key={x.k} style={{ minWidth: 0, padding: "10px 12px", borderRadius: 16, background: bg, color: fg, border: "1px solid var(--tl-dark-line)", display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ font: `700 var(--size-mono-xxs) ${MONO}`, letterSpacing: ".12em", opacity: 0.72 }}>{x.k}</span>
            <span style={{ display: "flex", alignItems: "baseline", gap: 6 }}><span style={{ font: "800 var(--size-h1)/1 Sora,sans-serif", letterSpacing: "-.03em" }}>{x.v}</span>{x.s ? <span style={{ font: "700 11px Manrope,sans-serif", opacity: 0.78, whiteSpace: "nowrap" }}>{x.s}</span> : null}</span>
            {x.pct != null ? <Progreso pct={x.pct} color={x.alerta ? fg : "var(--tl-signal)"} riel={x.alerta ? "var(--tl-ink-tint)" : "var(--tl-dark-line)"} alto={4} /> : null}
          </div>);
      })}
    </div>);
}

/* 3 · La barra (descarga de la lista, aforo). */
export function Progreso({ pct, color = "var(--tl-signal)", riel = "var(--tl-dark-line)", alto = 8 }: { pct: number; color?: string; riel?: string; alto?: number }) {
  return <span role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} style={{ display: "block", height: alto, borderRadius: 99, background: riel, overflow: "hidden" }}><span style={{ display: "block", width: `${Math.min(100, pct)}%`, height: "100%", borderRadius: 99, background: color }} /></span>;
}

/* La descarga de la lista de la puerta (sobre oscuro): cuánto va, qué trae y que sirve sin señal. */
export function Descarga({ k, pct, t, s, filas, listo }: { k: string; pct: number; t: string; s: string; filas: { icon: string; l: string; v: string; ok: boolean }[]; listo: boolean }) {
  return (
    <div style={{ padding: 18, borderRadius: 22, background: "var(--tl-dark-2)", border: "1px solid var(--tl-dark-line)", color: "var(--tl-white)", display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <span style={{ font: `700 var(--size-mono-sm) ${MONO}`, letterSpacing: ".12em", color: "var(--tl-dark-text-2)" }}>{k}</span>
        <span style={{ padding: "4px 8px", borderRadius: 7, background: listo ? "var(--tl-signal)" : "var(--tl-dark-line)", color: listo ? "var(--tl-ink)" : "var(--tl-white)", font: `800 var(--size-mono-md) ${MONO}`, letterSpacing: ".06em" }}>{`${pct} %`}</span>
      </div>
      <span style={{ font: "800 var(--size-h1)/1.15 Sora,sans-serif", letterSpacing: "-.03em" }}>{t}</span>
      <Progreso pct={pct} alto={10} />
      <div style={{ display: "flex", flexDirection: "column" }}>
        {filas.map((f, i) => (
          <div key={f.l} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 0", borderTop: i ? "1px solid var(--tl-dark-line)" : "none" }}>
            <Icon name={f.icon} size={19} color="var(--tl-dark-text-2)" />
            <span style={{ flex: 1, minWidth: 0, font: "700 14.5px Manrope,sans-serif" }}>{f.l}</span>
            <span style={{ font: `700 var(--size-mono-lg) ${MONO}`, color: "var(--tl-dark-text-2)" }}>{f.v}</span>
            <Icon name={f.ok ? "check" : "clock"} size={18} color={f.ok ? "var(--tl-signal)" : "var(--tl-dark-text-3)"} strokeWidth={2.4} />
          </div>))}
      </div>
      <span style={{ font: "500 var(--size-body)/1.5 Manrope,sans-serif", color: "var(--tl-dark-text-2)" }}>{s}</span>
    </div>);
}

/* El último escaneo, en una línea bajo la cámara (deja ver que el anterior sí quedó). */
export function Ultimo({ k, t, s, tono }: { k: string; t: string; s: string; tono: Tono }) {
  const c = tono === "ok" ? "var(--tl-signal)" : tono === "warn" ? "var(--tl-pro)" : "var(--tl-danger)";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 14, background: "var(--tl-dark-2)", border: "1px solid var(--tl-dark-line)" }}>
      <span aria-hidden style={{ width: 10, height: 10, borderRadius: 99, background: c, flex: "none" }} />
      <span style={{ font: `700 var(--size-mono-xs) ${MONO}`, letterSpacing: ".12em", color: "var(--tl-dark-text-3)", flex: "none" }}>{k}</span>
      <span style={{ flex: 1, minWidth: 0, font: "800 var(--size-body) Manrope,sans-serif", color: "var(--tl-white)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t}</span>
      <span style={{ font: `700 var(--size-mono-md) ${MONO}`, color: "var(--tl-dark-text-2)", flex: "none" }}>{s}</span>
    </div>);
}

/* 4 · Lo entregado a una mesa: cada cosa con su cuenta (− N +) y su «de M». Sobre la hoja clara, con las medidas de «step». */
export function Entregas({ k, items, menos, mas, onMenos, onMas }: { k: string; items: { icon: string; t: string; s: string; n: number; de: number }[]; menos: string; mas: string; onMenos?: (i: number) => void; onMas?: (i: number) => void }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={{ font: `700 var(--size-mono-sm) ${MONO}`, letterSpacing: ".14em", color: "var(--tl-text-3)", marginTop: 4 }}>{k}</span>
      {items.map((x, i) => {
        const todo = x.n >= x.de;
        return (
          <div key={x.t} style={{ padding: "12px 14px", borderRadius: 16, background: "var(--tl-white)", border: todo ? "1.5px solid var(--tl-open)" : "1px solid var(--tl-line)", display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ width: 40, height: 40, borderRadius: 13, background: todo ? "var(--tl-signal-tint)" : "var(--tl-fill)", display: "grid", placeItems: "center", flex: "none" }}><Icon name={todo ? "check" : x.icon} size={19} color={todo ? "var(--tl-open-text)" : "var(--tl-ink)"} /></span>
            <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ font: "800 14.5px/1.25 Manrope,sans-serif", color: "var(--tl-ink)" }}>{x.t}</span>
              <span style={{ font: "600 var(--size-ui)/1.35 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{x.s}</span>
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 8, flex: "none" }}>
              <Button variant="secondary" size="md" icon="minus" aria-label={`${menos} · ${x.t}`} onClick={() => onMenos?.(i)} style={{ ...AREA, boxShadow: "inset 0 0 0 1.5px var(--tl-line-strong)" }}>{""}</Button>
              <span style={{ minWidth: 44, textAlign: "center", font: "800 var(--size-title-md) Sora,sans-serif", color: "var(--tl-ink)" }}>{x.n}<span style={{ font: `700 var(--size-mono-md) ${MONO}`, color: "var(--tl-text-3)" }}>{` / ${x.de}`}</span></span>
              <Button variant="primary" size="md" icon="plus" aria-label={`${mas} · ${x.t}`} onClick={() => onMas?.(i)} style={{ ...AREA }}>{""}</Button>
            </span>
          </div>);
      })}
    </div>);
}

/* Para el catálogo del sistema (/sistema): las piezas de la Puerta, por grupo. */
export const CATALOGO_PUERTA: string[] = ["Veredicto", "Visor", "Cifras", "Pulgar", "Ultimo", "Progreso", "Descarga", "Entregas"];
