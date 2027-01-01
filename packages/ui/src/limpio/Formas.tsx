"use client";
/* «Limpio» para el cliente (30 dic, DECISIONES LV y MG) · Las piezas de pagar, pedidos, citas y cuenta del dibujo aprobado: la barra con volver, la fila que abre algo, la cuenta de dinero,
   las opciones, los campos, los días y las horas, los pasos y la pastilla de estado. Van sobre las de Cliente.tsx. Solo pintan: ningún monto, plazo ni permiso sale de aquí. */
import "./cliente.css";
import "./formas.css";
import { useId, type InputHTMLAttributes, type MouseEventHandler, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Ic, type TrazoLc } from "./Cliente";
import { Foto } from "../core/Foto";

const MAS = {
  efec: "M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", cup: "M4 12V4h8l8.5 8.5-7.5 7.5zM8.5 8.5v.01", lap: "M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z", reci: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9.5 8h5M9.5 12h5",
  msj: "M4 5h16v12H9l-5 4z", ayu: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.2 1-1.2 1.8M12 17v.01", carro: "M4 17v-5l2.5-6h11L20 12v5zM4 12h16M7.5 17v2M16.5 17v2M7.5 14.5h1M15.5 14.5h1",
  estr: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9L3.5 9.7l5.9-.8z", bol: "M4 7h16v3.5a1.8 1.8 0 0 0 0 3.5V17H4v-3a1.8 1.8 0 0 0 0-3.5zM14 7v10",
} as const;
export type TrazoLf = TrazoLc | keyof typeof MAS;
export function Ico({ n, s = 22 }: { n: TrazoLf; s?: number }) {
  if (!(n in MAS)) return <Ic n={n as TrazoLc} s={s} />;
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={MAS[n as keyof typeof MAS]} /></svg>;
}
type Datos = { [k: `data-${string}`]: string | undefined };

/* La barra de una página de detalle: volver y su título. En el teléfono reemplaza la cabecera de la app (formas.css la esconde cuando esta barra está). */
export function BarraLf({ t, atrasL, onAtras, children, fija = true }: { t: string; atrasL: string; onAtras: () => void; children?: ReactNode; fija?: boolean }) {
  return <div className="lf-ata" data-fija={fija ? "" : undefined}><button type="button" className="lc-red" aria-label={atrasL} onClick={onAtras}><Ico n="atras" /></button><h1>{t}</h1>{children}</div>;
}
/* Una fila: icono redondo (o foto), texto, y a la derecha una flecha o lo que se le dé. Sin onClick ni href, solo informa. */
export function FilaLf({ i, foto, t, d, der, onClick, href, fuera, tono, simple, rojo, etiqueta, off, ...p }: { i?: TrazoLf; foto?: string | null; t: ReactNode; d?: ReactNode; der?: ReactNode; onClick?: MouseEventHandler; href?: string; fuera?: boolean; tono?: "neo"; simple?: boolean; rojo?: boolean; etiqueta?: string; off?: boolean } & Datos) {
  const dentro = <>{foto ? <span className="lf-cir" data-foto=""><Foto src={foto} alt="" ancho={46} /></span> : i && !simple ? <span className="lf-cir"><Ico n={i} /></span> : null}
    <span className="lf-ft"><b>{t}</b>{d ? <small>{d}</small> : null}</span>{der !== undefined ? der : onClick || href ? <Ico n="sig" s={20} /> : null}</>;
  const c = { className: "lf-fila", "data-tono": tono, "data-rojo": rojo ? "" : undefined, "aria-label": etiqueta, ...p };
  return href ? <a {...c} href={href} onClick={onClick} {...(fuera ? { target: "_blank", rel: "noopener" } : {})}>{dentro}</a> : onClick ? <button type="button" {...c} disabled={off} onClick={onClick}>{dentro}</button> : <div {...c}>{dentro}</div>;
}
/* Lo que parece botón dentro de una fila que ya es botón («Cambiar»). */
export const DiceLf = ({ children }: { children: ReactNode }) => <span className="lc-b2">{children}</span>;
/* Una línea de la cuenta. */
export function Kv({ k, v, total, verde, ...p }: { k: ReactNode; v: ReactNode; total?: boolean; verde?: boolean } & Datos) {
  return <div className="lf-kv" data-total={total ? "" : undefined} {...p}><span>{k}</span><b className={verde ? "lc-abi" : undefined}>{v}</b></div>;
}
export function OpcionLf({ tipo, nombre, on, onCambio, t, d, icono, foto, off, caja, children, ...p }: { tipo: "radio" | "checkbox"; nombre?: string; on: boolean; onCambio: () => void; t: ReactNode; d?: ReactNode; icono?: TrazoLf; foto?: string | null; off?: boolean; caja?: boolean; children?: ReactNode } & Datos) {
  return <label className="lf-opc" data-caja={caja ? "" : undefined} data-off={off ? "" : undefined} {...p}><input type={tipo} name={nombre} checked={on} disabled={off} onChange={onCambio} />{icono ? <Ico n={icono} /> : null}{foto ? <Foto src={foto} alt="" ancho={52} /> : null}<span><b>{t}</b>{d ? <small>{d}</small> : null}</span>{children}</label>;
}
export function PildoraLf({ on, onClick, off, children, ...p }: { on: boolean; onClick: () => void; off?: boolean; children: ReactNode } & Datos) {
  return <button type="button" className="lf-pil" aria-pressed={on} disabled={off} onClick={onClick} {...p}>{children}</button>;
}
type CampoBase = { l: string; error?: string | null; ayuda?: ReactNode; oculta?: boolean };
export function CampoLf({ l, error, ayuda, oculta, area, antes, ...p }: CampoBase & { antes?: string } & (({ area?: false } & InputHTMLAttributes<HTMLInputElement>) | ({ area: true } & TextareaHTMLAttributes<HTMLTextAreaElement>))) {
  const id = useId(), des = [error ? `${id}-e` : "", ayuda ? `${id}-a` : ""].filter(Boolean).join(" ") || undefined, c = { id, "aria-invalid": error ? true : undefined, "aria-describedby": des } as const;
  return <div className="lf-campo"><label htmlFor={id} className={oculta ? "lc-oculto" : undefined}>{l}</label>
    {area ? <textarea rows={3} {...(p as TextareaHTMLAttributes<HTMLTextAreaElement>)} {...c} /> : antes ? <span className="lf-antes"><span aria-hidden="true">{antes}</span><input {...(p as InputHTMLAttributes<HTMLInputElement>)} {...c} /></span> : <input {...(p as InputHTMLAttributes<HTMLInputElement>)} {...c} />}
    {ayuda ? <small id={`${id}-a`}>{ayuda}</small> : null}{error ? <p id={`${id}-e`} role="alert" className="lf-err">{error}</p> : null}</div>;
}
/* Una caja de dinero: lo que arma cajaDinero (lib/dinero-comun.ts) con su mismo lector; debajo, lo leído o qué corregir. */
export function CampoDineroLf({ k, val, onChange, ph = "0", leido, ayuda, max }: { k: string; val: string; onChange: (v: string) => void; ph?: string; leido: { ok: boolean; t: string } | null; ayuda?: ReactNode; max?: number }) {
  return <CampoLf oculta antes="$" l={k} inputMode="decimal" autoComplete="off" value={val} maxLength={max} placeholder={ph} onChange={(e) => onChange(e.target.value)} error={leido && !leido.ok ? leido.t : undefined} ayuda={ayuda} />;
}
export function CantidadLf({ q, menosL, masL, onMenos, onMas, offMas, offMenos }: { q: ReactNode; menosL: string; masL: string; onMenos: () => void; onMas: () => void; offMas?: boolean; offMenos?: boolean }) {
  return <div className="lf-cant"><button type="button" aria-label={menosL} disabled={offMenos} onClick={onMenos}><Ico n="menos" s={18} /></button><b>{q}</b><button type="button" aria-label={masL} disabled={offMas} onClick={onMas}><Ico n="mas" s={18} /></button></div>;
}
export function SwitchLf({ t, d, on, onCambio, off, ...p }: { t: ReactNode; d?: ReactNode; on: boolean; onCambio: () => void; off?: boolean } & Datos) {
  return <button type="button" role="switch" aria-checked={on} disabled={off} className="lf-fsw" onClick={onCambio} {...p}><span>{t}{d ? <small>{d}</small> : null}</span><i /></button>;
}
/* Pocas opciones en una línea: propina, recoger o delivery (con su detalle debajo). */
export function UnaDeLf({ l, ops, ancho, ...p }: { l: string; ancho?: boolean; ops: { k: string; t: ReactNode; d?: ReactNode; on: boolean; onClick: () => void; off?: boolean; datos?: Datos }[] } & Datos) {
  return <div role="group" aria-label={l} className={ancho ? "lf-dosb" : "lf-props"} {...p}>{ops.map((o) => <button key={o.k} type="button" aria-pressed={o.on} disabled={o.off} onClick={o.onClick} {...o.datos}>{o.t}{o.d ? <small>{o.d}</small> : null}</button>)}</div>;
}
export type DiaLf = { id: string; dow: string; num: string; off?: boolean; nota?: string; l?: string };
/* Las dos tiras del modelo: la de siempre pone el motivo («Lleno») en lugar del día y tacha el número (Fogones, pasteles); con `bajo`, la de la página del negocio: el día se queda
   arriba y el motivo va debajo, sin tachar. El motivo solo sale en los días que no se pueden escoger. */
export function DiasLf({ l, dias, sel, onSel, bajo }: { l: string; dias: DiaLf[]; sel: string | null; onSel: (id: string) => void; bajo?: boolean }) {
  return <div role="group" aria-label={l} className="lf-dias" data-bajo={bajo ? "" : undefined}>{dias.map((d) => <button key={d.id} type="button" data-dia={d.id} aria-label={d.l} aria-pressed={sel === d.id} disabled={d.off} onClick={() => onSel(d.id)}><small>{!bajo && d.off && d.nota ? d.nota : d.dow}</small><b>{d.num}</b>{bajo && d.off && d.nota ? <small>{d.nota}</small> : null}</button>)}</div>;
}
export function HorasLf({ l, horas, sel, onSel, dos }: { l: string; horas: { id: string; t: string; off?: boolean; nota?: string }[]; sel: string | null; onSel: (id: string) => void; dos?: boolean /* franjas: dos por línea */ }) {
  return <div role="group" aria-label={l} className="lf-hrs" data-dos={dos ? "" : undefined}>{horas.map((h) => <button key={h.id} type="button" data-hora={h.id} aria-pressed={sel === h.id} disabled={h.off} onClick={() => onSel(h.id)}><span>{h.t}</span>{h.nota ? <small>{h.nota}</small> : null}</button>)}</div>;
}
/* Los pasos de algo en curso: los hechos y el de ahora (con su avance, de 0 a 1), en morado. */
export function PasosLf({ l, pasos, horas, ya, avance = 0.5 }: { l: string; pasos: string[]; horas?: string[] /* la hora de cada uno, debajo */; ya: number; avance?: number }) {
  return <ol className="lf-pas" aria-label={l}>{pasos.map((p, i) => <li key={p} data-si={i <= ya ? "" : undefined} aria-current={i === ya ? "step" : undefined}><u aria-hidden="true"><i style={{ width: i < ya ? "100%" : i === ya ? `${Math.max(8, Math.min(1, avance) * 100)}%` : 0 }} /></u>{p}{horas?.[i] ? <small>{horas[i]}</small> : null}</li>)}</ol>;
}
export type TonoLf = "ok" | "av" | "vi" | "ro" | "";
export const EstadoLf = ({ tono = "", children }: { tono?: TonoLf; children: ReactNode }) => <span className="lf-est" data-tono={tono || undefined}>{children}</span>;
export function CodigoLf({ l, v, ...p }: { l: ReactNode; v: string } & Datos) { return <div className="lf-cod" {...p}><span>{l}</span><b>{v}</b></div>; }
/* Un aviso dentro de la página. */
export function AvisoLf({ tono = "", t, d, children, alerta, caja, ...p }: { tono?: TonoLf; t: ReactNode; d?: ReactNode; children?: ReactNode; alerta?: boolean; caja?: (e: HTMLDivElement | null) => void } & Datos) {
  return <div ref={caja} role={alerta ? "alert" : undefined} className="lf-aviso" data-tono={tono || undefined} {...p}><b>{t}</b>{d ? <p>{d}</p> : null}{children ? <div className="lf-acts">{children}</div> : null}</div>;
}
export function VacioLf({ dib, t, d, children }: { dib?: ReactNode; t: string; d?: string; children?: ReactNode }) { return <div className="lf-nada">{dib}<h2>{t}</h2>{d ? <p>{d}</p> : null}{children}</div>; }
