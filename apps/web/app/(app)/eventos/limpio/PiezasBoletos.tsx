"use client";
/* 30 dic (MF) · Lo que comparten las pantallas nuevas de boletos: la cabecera del evento, las cuentas del recibo y el boleto con su código. */
import "@tolatino/ui/limpio-eventos.css";
import "@tolatino/ui/limpio-boletos.css";
import * as UI from "@tolatino/ui";
import { Foto } from "@tolatino/ui";
import { SinFoto } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "./frase";
import { Pildora } from "@tolatino/ui/limpio-mas";
import type { ComponentType, ReactNode } from "react";
import type { BoletoVista } from "@/lib/boletos";
import { diaCorto, hora } from "@/lib/evt-comun";
import { estadoBoleto } from "../orden/[num]/Orden";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const QrCode = (UI as unknown as Record<"QrCode", ComponentType<any>>).QrCode;
export const cuandoL = (ev: { dia: string; h0: number; rango?: string | null }, es: boolean) => (ev.rango ? enFrase(ev.rango) : `${enFrase(diaCorto(ev.dia, es))}, ${hora(ev.h0)}`);
export const Kv = ({ k, v, t, c }: { k: ReactNode; v: ReactNode; t?: boolean; c?: string }) => <div className={`lc-kv${t ? " lc-t" : ""}`}><span>{k}</span><b className={c}>{v}</b></div>;
/* «VISA ·· 4242» → «Visa 4242»; «Mesa · Pista» → «Mesa, Pista». */
export const tarjetaN = (s: string) => enFrase(s.replace(/\s*[·•]+\s*/g, " "));
export const sinPunto = (s: string) => s.replace(/\s*·\s*/g, ", ");
export const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/* El afiche: la foto o, sin foto, el fondo claro con el icono (la solución común de toda tarjeta sin foto). */
export const Afiche = ({ src, n = 30, ancho = 240 }: { src: string | null; n?: number; ancho?: number }) => (src ? <Foto src={src} alt="" ancho={ancho} /> : <span className="lc-afb" aria-hidden="true"><SinFoto n="cal" s={n} /></span>);
export function CabezaEvento({ img, title, cuando, lugar, children }: { img: string | null; title: string; cuando: string; lugar: string; children?: ReactNode }) {
  return <div className="lc-evm0"><Afiche src={img} /><div><b>{title}</b><small>{cuando}</small><small>{lugar}</small></div>{children}</div>;
}
export const tipoL = (b: BoletoVista, es: boolean) => (b.mesa ? `${sinPunto(b.tipo)}, ${b.admits} ${es ? "entradas" : "entries"}` : b.vale ? `${b.tipo}. ${b.vale.replace(/ · /g, ". ")}` : b.tipo);
const vivo = (b: BoletoVista) => (b.estado === "valid" || !!b.sigue) && !b.envio;

/* Un boleto: el afiche arriba y, abajo, su código (se toca para verlo grande) o lo que pasó con él. */
export function BoletoN({ b, es, title, img, cuando, i, tot, onGrande, children }: { b: BoletoVista; es: boolean; title: string; img: string | null; cuando: string; i?: number; tot?: number; onGrande: () => void; children?: ReactNode }) {
  const est = enFrase(estadoBoleto(b, es)[0]), si = vivo(b);
  return (
    <article className="lc-bolt" data-boleto={b.code} data-estado={b.envio ? "enviado" : b.estado}>
      <div className="lc-bolf"><Afiche src={img} n={54} ancho={640} /><div className={img ? undefined : "lc-osc"}><h2>{title}</h2><p>{cuando}</p></div></div>
      {b.matriz && !b.envio ? <button type="button" className="lc-bolq" onClick={onGrande} aria-label={es ? `Ver grande el código ${b.code}` : `See code ${b.code} big`}><QrCode matrix={b.matriz} size={208} label={es ? `Código QR del boleto ${b.code}` : `QR code for ticket ${b.code}`} faded={!si} /></button> : null}
      <p className="lc-bolc">{si && b.estado === "valid" ? null : <Pildora c={si ? "ok" : b.estado === "void" ? "ro" : undefined}>{est}</Pildora>}<b>{b.nombre || (es ? "A tu nombre" : "In your name")}</b><small>{tipoL(b, es)}, {es ? "código" : "code"} {b.code}{tot && tot > 1 && i !== undefined ? (es ? `, ${i + 1} de ${tot}` : `, ${i + 1} of ${tot}`) : ""}</small></p>
      {children ? <div className="lc-rcb">{children}</div> : null}
    </article>);
}
/* El código en toda la pantalla, para la puerta. */
export function CodigoGrande({ b, title, es, onCerrar }: { b: BoletoVista; title: string; es: boolean; onCerrar: () => void }) {
  if (!b.matriz) return null;
  return <div role="dialog" aria-modal="true" aria-label={es ? "Código QR grande" : "Big QR code"}><button type="button" autoFocus className="lc-qrg" onClick={onCerrar} onKeyDown={(e) => { if (e.key === "Escape") onCerrar(); }}>
    <QrCode matrix={b.matriz} size={300} label={es ? `Código QR del boleto ${b.code}` : `QR code for ticket ${b.code}`} faded={!vivo(b)} /><b>{title}</b><span>{b.nombre ? `${b.nombre}, ` : ""}{b.code}</span><span>{es ? "Sube el brillo. Toca para cerrar." : "Turn up the brightness. Tap to close."}</span></button></div>;
}
