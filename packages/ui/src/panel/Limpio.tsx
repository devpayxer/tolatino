"use client";
/* «Limpio» (28 dic, DECISIONES LO y LU) · El pintor del panel nuevo del negocio, del dibujo aprobado. Recibe los MISMOS bloques que PanelBloques (panel/Bloques.tsx) y en el mismo
   orden: una sección que el dibujo no tiene toma el estilo sin cambiar de contenido. Los bloques sin versión propia los pinta el de siempre, con los colores de limpio.css.
   Aquí no se decide nada: ni permisos, ni qué sale. Este archivo (con sus iconos y su hoja) se carga aparte, solo con el interruptor panel.limpio encendido. */
import "../limpio.css";
import type React from "react";
import { createPortal } from "react-dom";
import { createElement, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ComponentType, type ReactNode } from "react";
import * as DS from "../ds/index";
import { fotoCss } from "../foto";
import { Interruptor, PanelBloque, flechas, foco, llavesDeBloques, llevaAqui, tecla, useFilasDetenidas, toqueDeRebote, type Accion, type Bloque, type Fila } from "./Bloques";
import { ICONOS_LIMPIO, type IconoLimpioId, type PiezaIcono } from "./iconos-limpio-datos";

export type { IconoLimpioId };
export type AccionLimpia = Accion;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, SelectBox, QtyStepper } = DS as unknown as Record<"Icon" | "SelectBox" | "QtyStepper", ComponentType<any>>;

/* Un rótulo en mayúsculas de los bloques de siempre («CON CONTENIDO · SALEN EN TU PÁGINA») se dice como frase. Un código con números y las siglas se quedan; los nombres propios que
   el panel escribe en sus rótulos vuelven a su forma. Lo que ya trae minúsculas no se toca. */
const NOMBRES: Readonly<Record<string, string>> = { DOORDASH: "DoorDash", PRO: "Pro", FREE: "Free", GOOGLE: "Google", STRIPE: "Stripe", COMPA: "Compa", I: "I", AM: "AM", PM: "PM", ID: "ID", IG: "IG", QR: "QR", PIN: "PIN", VIN: "VIN", FOGÓN: "Fogón", "TO'LATINO": "To'Latino", "TO’LATINO": "To’Latino",
  MONDAY: "Monday", TUESDAY: "Tuesday", WEDNESDAY: "Wednesday", THURSDAY: "Thursday", FRIDAY: "Friday", SATURDAY: "Saturday", SUNDAY: "Sunday" };
/* Como en el modelo, un monto lleva siempre sus centavos: «$24.00». Solo un valor que es un monto entero, nunca lo que escribió una persona. */
export const conCentavos = (t: string) => (/^[−+-]?\$\d+(,\d{3})*$/.test(t) ? `${t}.00` : t);
export function frase(s: string): string {
  if (/\p{Ll}/u.test(s) || (s.match(/\p{Lu}/gu)?.length ?? 0) < 3) return s;
  const t = s.replace(/[\p{L}\p{N}'’.#$-]+/gu, (w) => (Object.hasOwn(NOMBRES, w) ? NOMBRES[w]! : /\p{N}/u.test(w) ? w : w.toLowerCase()));
  return t.replace(/(^|[·:]\s+|[.!?]\s+)([^\p{L}\p{N}]*)(\p{Ll})/gu, (_, a: string, b: string, c: string) => a + b + c.toUpperCase());
}
const fr = (s?: string) => (s === undefined ? undefined : frase(s));

/* Los dibujos, como elementos de React (iconos-limpio-datos.ts). El mismo icono sale varias veces en una página: sus recortes (clipPath) llevan un id propio de cada vez. */
const dibuja = (L: readonly PiezaIcono[], u: string): ReactNode => L.map(([etiqueta, a, dentro], i) => {
  const { style, id, ...r } = a, st = style as Record<string, string> | undefined;
  return createElement(etiqueta, { key: i, ...r, ...(id ? { id: `${u}${id as string}` } : {}), ...(st ? { style: st.clipPath ? { ...st, clipPath: st.clipPath.replace("#", `#${u}`) } : st } : {}) }, dentro ? dibuja(dentro, u) : undefined);
});
export function IconoLimpio({ k, n = 28 }: { k: IconoLimpioId; n?: number }) {
  const u = `lmi${useId().replace(/\W/g, "")}-`;
  return <svg className="lm-il" viewBox="0 0 192 192" width={n} height={n} aria-hidden="true" focusable="false">{dibuja(ICONOS_LIMPIO[k], u)}</svg>;
}
const TRAZOS = {
  mas: "M12 5v14M5 12h14", ayuda: "M9.2 9a2.9 2.9 0 1 1 4 2.7c-.8.4-1.2 1-1.2 1.9M12 17h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", atras: "M15 5l-7 7 7 7", sigue: "M9 5l7 7-7 7", abajo: "M6 9l6 6 6-6",
  listo: "M5 12.5l4.5 4.5L19 7.5", cerrar: "M6 6l12 12M18 6L6 18", menu: "M4 7h16M4 12h16M4 17h16", tel: "M7 4h3l1.5 4.5L9.5 10a11 11 0 0 0 4.5 4.5l1.5-2L20 14v3a3 3 0 0 1-3 3A13 13 0 0 1 4 7a3 3 0 0 1 3-3z",
  pin: "M12 21s7-6.3 7-11.5A7 7 0 0 0 5 9.5C5 14.7 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", cuenta: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20a7 7 0 0 1 14 0",
} as const;
export function Trazo({ d, n = 18 }: { d: keyof typeof TRAZOS; n?: number }) {
  return <svg width={n} height={n} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRAZOS[d]} /></svg>;
}

/* El botón del dibujo: negro (primary), gris (secondary), rojo (danger), solo texto (ghost). */
export function BotonLimpio({ v = "secondary", grande, ancho, ...p }: { v?: string; grande?: boolean; ancho?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...p} className={`lm-b${grande ? " lm-g" : ""}${ancho ? " lm-ancho" : ""}`} data-v={v} />;
}
/* El botón de una fila de una lista que se mueve al contestar: el segundo toque, que caería en la fila de otra persona, no cuenta (toqueDeRebote). */
export function BotonDeFila({ a, fila, v = a.v ?? "secondary" }: { a: Accion; fila: string; v?: string }) {
  const quieto = useFilasDetenidas();
  return <BotonLimpio v={v} disabled={a.off} aria-disabled={quieto} onClick={(e) => { e.stopPropagation(); if (!toqueDeRebote(e, fila)) a.onClick?.(); }}>{a.l}</BotonLimpio>;
}
export function AtrasLimpio({ onClick, l }: { onClick: () => void; l: string }) { return <button type="button" className="lm-x" aria-label={l} onClick={onClick}><Trazo d="atras" n={22} /></button>; }

/* La barra de pasos: los hechos y el de ahora, en morado. */
export function PasosLimpio({ pasos, ya, l }: { pasos: string[]; ya: number; l: string }) {
  return <ol className="lm-ps" aria-label={l}>{pasos.map((p, i) => <li key={p} data-on={i <= ya ? "" : undefined} aria-current={i === ya ? "step" : undefined}><i />{p}</li>)}</ol>;
}
export function AvanceLimpio({ t, pct, ambar, quieto }: { t?: string; pct: number; ambar?: boolean; quieto?: boolean /* una barra de cuenta, no de avance: sin brillo */ }) {
  return <div className="lm-pro" data-am={ambar ? "" : undefined} data-q={quieto ? "" : undefined}>{t ? <b>{t}</b> : null}<i aria-hidden="true"><u style={{ width: `${Math.max(2, Math.min(100, pct))}%` }} /></i></div>;
}
/* La hoja: a la derecha en computadora, desde abajo en el teléfono. Escape la cierra y el foco entra en ella. */
export function HojaLimpia({ l, cerrarL, onCerrar, children }: { l: string; cerrarL: string; onCerrar: () => void; children: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null), fin = useRef(onCerrar); fin.current = onCerrar;
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null; caja.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") fin.current(); };
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("keydown", k); antes?.isConnected && antes.focus?.(); };
  }, []);
  return (
    <div className="lm-velo" onClick={onCerrar}>
      <div ref={caja} role="dialog" aria-modal="true" aria-label={l} tabIndex={-1} className="lm-hoj" onClick={(e) => e.stopPropagation()} style={{ outline: "none" }}>
        <button type="button" className="lm-x" aria-label={cerrarL} onClick={onCerrar}><Trazo d="cerrar" n={22} /></button>
        {children}
      </div>
    </div>);
}
/* La hoja, colgada de la raíz del panel: así no queda encerrada en la columna que la abrió, y al imprimir se puede dejar sola. */
export function HojaAparte(p: { l: string; cerrarL: string; onCerrar: () => void; children: ReactNode }) {
  const [raiz, setRaiz] = useState<Element | null>(null), cerrar = useRef(p.onCerrar); cerrar.current = p.onCerrar;
  useEffect(() => setRaiz(document.querySelector("[data-limpio]")), []);
  /* «Atrás» del teléfono cierra la hoja y se queda en la pantalla: la hoja pone su propia entrada en el historial y la quita al cerrarse de otro modo.
     Ese paso atrás no llega a la app (se corta en la captura): si llegara, repintaría la pantalla de antes de guardar. */
  useEffect(() => {
    let vivo = true;
    const atras = (e: PopStateEvent) => { if (enHoja()) return; e.stopImmediatePropagation(); cerrar.current(); };
    const pon = () => { if (!vivo) return; if (!enHoja()) history.pushState({ ...(history.state as object | null), tlHoja: true }, ""); window.addEventListener("popstate", atras, true); };
    if (quitar) { clearTimeout(quitar); quitar = undefined; }
    if (volviendoDeHoja) void volviendoDeHoja.then(pon); else pon();
    return () => { vivo = false; window.removeEventListener("popstate", atras, true); quitar = setTimeout(() => { quitar = undefined; if (enHoja()) quitaEntrada(); }, 0); };
  }, []);
  return raiz ? createPortal(<HojaLimpia {...p} />, raiz) : null;
}
let quitar: ReturnType<typeof setTimeout> | undefined, volviendoDeHoja: Promise<void> | null = null;
const enHoja = () => !!(history.state as { tlHoja?: boolean } | null)?.tlHoja;
const quitaEntrada = () => {
  volviendoDeHoja = new Promise<void>((listo) => {
    const llega = (e: PopStateEvent) => { e.stopImmediatePropagation(); window.removeEventListener("popstate", llega, true); volviendoDeHoja = null; listo(); };
    window.addEventListener("popstate", llega, true); history.back();
  });
};
/* Una pieza de la cocina o del ticket: el plato, de qué combo sale o lo que lleva, y su nota. */
export type PiezaPapel = { t: string; o?: string; n?: string; v?: string };
export const PiezaLimpia = ({ p }: { p: PiezaPapel }) => <div className="lm-pz"><p>{p.t}{p.o ? <small>{p.o}</small> : null}{p.n ? <small data-nota="">{p.n}</small> : null}</p>{p.v ? <p>{p.v}</p> : null}</div>;
export type GrupoPapel = { k: string; t?: string; ps: PiezaPapel[] };
export const GruposLimpios = ({ gr }: { gr: GrupoPapel[] }) => <>{gr.map((g) => <div key={g.k}>{g.t ? <h2 className="lm-gp">{g.t}</h2> : null}{g.ps.map((p, i) => <PiezaLimpia key={i} p={p} />)}</div>)}</>;
export const CuentaLimpia = ({ filas }: { filas: [string, string, boolean?][] }) => <div className="lm-cu2">{filas.map(([l, v, b], i) => <div key={i} data-b={b ? "" : undefined}><span>{l}</span><span>{v}</span></div>)}</div>;
/* La tarjeta de un pedido en la cocina. */
export function TarjetaCocina({ num, hora, modo, pct, alergia, grupos, nota, hecho, boton }: { num: string; hora: string; modo: string; pct: number; alergia?: string; grupos: GrupoPapel[]; nota?: string | null; hecho?: boolean; boton?: { l: string; v: string; off?: boolean; onClick: () => void } }) {
  return (
    <div className="lm-qui" data-ok={hecho ? "" : undefined} data-o={num}>
      <div className="lm-fl"><b>{num}</b><b>{hora}</b></div><p className="lm-sb">{modo}</p>
      <AvanceLimpio pct={pct} />
      {alergia ? <div className="lm-nt" data-t="danger"><span>{alergia}</span></div> : null}
      <GruposLimpios gr={grupos} />
      {nota ? <div className="lm-nt" data-t="warn"><span>{nota}</span></div> : null}
      {boton ? <BotonLimpio v={boton.v} grande disabled={boton.off} onClick={boton.onClick}>{boton.l}</BotonLimpio> : null}
    </div>);
}
export function ChipsLimpios({ items, corre }: { items: { k: string; l: string; n?: number | ""; on: boolean; onClick: () => void }[]; corre?: boolean }) {
  return <div className="lm-ch" data-corre={corre ? "" : undefined}>{items.map((x) => <button key={x.k} type="button" data-on={x.on ? "" : undefined} aria-pressed={x.on} onClick={x.onClick}>{x.l}{x.n ? <em>{x.n}</em> : null}</button>)}</div>;
}
export function CampoLimpio({ l, ...p }: { l: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <label className="lm-campo"><b>{l}</b><input {...p} /></label>;
}

export function AvisoCortoLimpio({ t, l, onClick }: { t: string; l?: string; onClick?: () => void }) {
  return <div role="status" className="lm-tst"><Trazo d="listo" n={16} /><span>{t}</span>{l ? <BotonLimpio onClick={onClick}>{l}</BotonLimpio> : null}</div>;
}
export function InterruptorLimpio(p: { on: boolean; label: string; busy?: boolean; onTg?: () => unknown }) { return <Interruptor {...p} limpio />; }

const Lk = ({ l, onClick }: { l: string; onClick?: () => void }) => <button type="button" className="lm-lk" onClick={onClick}>{l}</button>;
const Acts = ({ items, fila }: { items: Accion[]; fila?: string }) => (
  <div className="lm-acts">{items.map((a, i) => fila !== undefined ? <BotonDeFila key={i} a={a} fila={fila} /> : <BotonLimpio key={i} v={a.v ?? "secondary"} disabled={a.off} onClick={() => a.onClick?.()}>{a.l}</BotonLimpio>)}</div>);

function FilaLimpia({ x }: { x: Fila }) {
  const tg = x.tgOn !== undefined, dentro = !!x.sel || x.qv !== undefined || tg, solo = x.acts?.length === 1 && !x.r && !x.tag && !tg, chev = x.chev !== undefined ? x.chev : !!x.onClick && !x.acts && !tg;
  const varios = [x.tag, x.r, x.qv !== undefined, tg].filter(Boolean).length > 1, B = x.onClick ? { role: "button", tabIndex: 0, onKeyDown: tecla(x.onClick) } as const : {}, id = `${x.key ?? ""}|${x.t}|${x.s ?? ""}`;
  return (
    <div role="listitem" className="lm-fi" data-dim={x.dim ? "" : undefined} data-ojo={x.bd?.startsWith("1.5px") ? "" : undefined}>
      {/* Como en el de siempre: un botón no lleva otro control dentro; si lo trae, el botón es el texto. */}
      <div className="lm-es" data-parte={varios || solo ? "" : undefined} {...(dentro || solo ? {} : B)} onClick={x.onClick}>
        {x.sel ? <SelectBox on={x.sel.on} onClick={x.sel.onClick} /> : null}
        {x.img || x.imgIni ? <span className="lm-ft" data-ini={x.img ? undefined : ""} style={{ ...(x.img ? { backgroundImage: fotoCss(x.img, parseInt(String(x.imgW ?? 44)) || 44) } : {}), ...(x.imgW ? { width: x.imgW, height: x.imgW } : {}) }}>{x.img ? "" : x.imgIni}</span>
          : x.icon ? <span className="lm-ic"><Icon name={x.icon} size={20} color="var(--v)" /></span> : null}
        <span className="lm-tx" {...(dentro || solo ? B : {})}><b>{x.t}</b>{x.s ? <p>{x.s}</p> : null}{x.m ? <p style={x.mFg ? { color: x.mFg } : undefined}>{frase(x.m)}</p> : null}</span>
        {x.tag || x.r || x.qv !== undefined || tg || chev || x.lock || solo ? <span className="lm-der">
          {x.tag && !(x.lock && /^pro$/i.test(x.tag)) ? <span className="lm-tag" data-t={x.tone}>{frase(x.tag)}</span> : null}{x.r ? <b>{typeof x.r === "string" ? conCentavos(x.r) : x.r}</b> : null}
          {x.qv !== undefined ? <span onClick={(e) => e.stopPropagation()}><QtyStepper value={x.qv} size="sm" onDec={x.onQm} onInc={x.onQp} /></span> : null}
          {x.lock ? <span className="lm-pr">Pro</span> : null}{tg ? <InterruptorLimpio on={!!x.tgOn} label={x.t} busy={x.tgBusy} onTg={x.onTg} /> : null}
          {solo ? <Acts items={x.acts!} fila={id} /> : null}{chev ? <Trazo d="sigue" /> : null}
        </span> : null}
      </div>
      {x.acts?.length && !solo ? <Acts items={x.acts} fila={id} /> : null}
    </div>);
}

const Pestanas = ({ items }: { items: { l: string; n?: string; on: boolean; onClick: () => void }[] }) => (
  <div className="lm-ch" data-corre="" role="tablist" onKeyDown={flechas as React.KeyboardEventHandler}>{items.map((x, i) => <button key={i} type="button" role="tab" aria-selected={x.on} tabIndex={foco(items, i)} onClick={x.onClick}>{x.l}{x.n ? <em>{x.n}</em> : null}</button>)}</div>);

function BloqueLimpio({ b, atras, h1 }: { b: Bloque; atras: string; h1?: number }): ReactNode {
  switch (b.type) {
    case "head": return (
      <div className="lm-cb">{b.onBack ? <AtrasLimpio l={atras} onClick={b.onBack} /> : null}
        <div><h1 className="lm-h1" style={h1 ? { fontSize: h1 } : undefined}>{b.t}</h1>{b.eye ? <p className="lm-in">{frase(b.eye)}</p> : null}{b.s ? <p className="lm-in">{b.s}</p> : null}</div>
        {b.act ? <BotonLimpio v={b.act.v ?? "primary"} disabled={b.act.off} onClick={b.act.onClick}>{b.act.l}</BotonLimpio> : null}</div>);
    case "kpis": return <div className="lm-kp" style={{ gridTemplateColumns: b.cols ?? "repeat(2,minmax(0,1fr))" }}>{b.items.map((x, i) => <div key={i} role={x.onClick ? "button" : undefined} tabIndex={x.onClick ? 0 : undefined} onClick={x.onClick} onKeyDown={tecla(x.onClick)} style={x.onClick ? { cursor: "pointer" } : undefined}><p>{frase(x.k)}</p><b>{x.v}</b>{x.s ? <p>{x.s}</p> : null}</div>)}</div>;
    case "kv": return <div className="lm-kp lm-dt" style={{ gridTemplateColumns: `repeat(${b.cols ?? 2},minmax(0,1fr))` }}>{b.items.map((x, i) => <div key={i}><p>{frase(x.k)}</p><b style={x.fg ? { color: x.fg } : undefined}>{x.v}</b></div>)}</div>;
    case "tabs": case "utabs": return <Pestanas items={b.items} />;
    case "chips": return (
      <div data-ancla={b.ancla} style={{ scrollMarginTop: 96, display: "flex", flexDirection: "column", gap: 8 }}>{b.k ? <span className="lm-cp">{frase(b.k)}{b.help ? <span className="lm-in"> {frase(b.help)}</span> : null}</span> : null}
        <div className="lm-ch">{b.items.map((x, i) => { const on = x.v === "selected" || x.v === "si"; return <button key={i} type="button" data-on={on ? "" : undefined} aria-pressed={x.onClick ? on : undefined} disabled={!x.onClick} onClick={x.onClick}>{x.l}</button>; })}</div></div>);
    case "group": return <h2 className="lm-st" data-ancla={b.ancla}><span>{frase(b.k)}</span><span style={{ display: "flex", gap: 16 }}>{b.link2 ? <Lk l={b.link2} onClick={b.onLink2} /> : null}{b.link ? <Lk l={b.link} onClick={b.onLink} /> : null}</span></h2>;
    case "rows": return <>{b.k ? <h2 className="lm-st"><span>{frase(b.k)}</span>{b.link ? <Lk l={b.link} onClick={b.onLink} /> : null}</h2> : null}<div className="lm-ls" role={b.items.length ? "list" : undefined} style={{ gridTemplateColumns: b.cols ?? "minmax(0,1fr)" }}>{b.items.map((x, i) => <FilaLimpia key={x.key ?? i} x={x} />)}</div></>;
    case "note": return <div className="lm-nt" data-t={b.tone ?? "info"} ref={b.ver ? llevaAqui : undefined}><span>{b.t}</span>{b.cta ? <Lk l={b.cta} onClick={b.onCta} /> : null}</div>;
    case "lock": return <div className="lm-pl"><span className="lm-pr">Pro</span><b>{b.t}</b><p className="lm-in">{b.s}</p>{b.cta ? <BotonLimpio v="primary" onClick={b.onCta}>{b.cta}</BotonLimpio> : null}</div>;
    case "empty": return <div className="lm-vac"><Icon name={b.icon} size={44} color="var(--tl-lim-borde)" /><b>{b.t}</b><p>{b.s}</p>{b.cta ? <BotonLimpio v="primary" onClick={b.onCta}>{b.cta}</BotonLimpio> : null}</div>;
    case "acts": return <Acts items={b.items} />;
    case "search": return <div className="lm-bus"><input type="search" aria-label={b.ph} value={b.val} placeholder={b.ph} onChange={(e) => b.onChange(e.target.value)} />{b.val && b.onClear ? <button type="button" className="lm-x" aria-label="×" onClick={b.onClear}><Trazo d="cerrar" /></button> : null}{b.link ? <Lk l={b.link} onClick={b.onLink} /> : null}</div>;
    case "timeline": return <>{b.k ? <h2 className="lm-st">{frase(b.k)}</h2> : null}<div className="lm-hi">{b.items.map((x, i) => <div key={i} data-ya={x.now ? "" : undefined} data-luego={x.future ? "" : undefined}><b>{x.t}</b>{x.s ? <p>{frase(x.s)}</p> : null}</div>)}</div></>;
    case "field": return <PanelBloque b={{ ...b, k: frase(b.k), count: fr(b.count), help: fr(b.help) }} />;
    case "dinero": case "cantidad": return <PanelBloque b={{ ...b, k: frase(b.k) }} />;
    case "photos": return <PanelBloque b={{ ...b, k: fr(b.k), count: fr(b.count), items: b.items.map((p) => ({ ...p, tag: fr(p.tag) })) }} />;
    case "hours": return <PanelBloque b={{ ...b, openK: frase(b.openK), closeK: frase(b.closeK) }} />;
    case "thread": return <PanelBloque b={{ ...b, items: b.items.map((m) => ({ ...m, m: fr(m.m) })) }} />;
    case "nprev": case "gprev": case "mprev": return <PanelBloque b={{ ...b, k: b.k === undefined ? undefined : frase(b.k) } as Bloque} />;
    default: return <PanelBloque b={b} />;
  }
}
/* Las llaves son las de siempre (llavesDeBloques): si aparece un bloque arriba, el campo en el que se escribe no se vuelve a montar. */
export function PanelBloquesLimpio({ bloques, atras, h1 }: { bloques: (Bloque | null | false | undefined)[]; atras: string; h1?: number }) {
  const bs = bloques.filter((b): b is Bloque => !!b), ks = llavesDeBloques(bs);
  return <>{bs.map((b, i) => <BloqueLimpio key={ks[i]} b={b} atras={atras} h1={h1} />)}</>;
}
