"use client";
/* 30 dic (MG) · El marco de lo que se reserva o se pide desde la página de un negocio (cita, visita, mesa, viaje, fiesta, inscripción, consulta…): todo en una página, con el botón y su monto abajo;
   en la computadora, el total a la derecha. Como Instacart y Airbnb (una página, y el botón dice lo que falta).
   Solo pinta: los montos, los plazos, lo que falta y lo que se envía llegan ya resueltos de la pantalla de siempre, con las mismas props de ResumenPago y SalidasDeposito. */
import { Foto } from "@tolatino/ui";
import "./ficha.css";
import "./flujo.css";
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, FilaLf, Ico, type TrazoLf } from "@tolatino/ui/limpio-formas";
import { useEffect, useState, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { PlazoCita } from "@/lib/plazo-negocio";
import { plazoFrase, sueleContestar } from "@/lib/plazo-txt";
import { useAncho } from "@/app/_ancho/Ancho";
import { verAviso } from "@/lib/ver-aviso";
import type { ResumenPagoProps, SalidasProps } from "../../../pago/ResumenPago";
import { plazoDeCita } from "../acciones-cita";
import { alMes, enFrase } from "./Comun";

const hay = (v: unknown) => v !== undefined && v !== null && v !== "" && v !== false && v !== "—";
export const fr = (x: ReactNode): ReactNode => (typeof x === "string" ? (x === x.toUpperCase() ? enFrase(x) : x.replace(/ · /g, ", ")) : x); // solo lo que viene EN MAYÚSCULAS: «PUC» o «USDOT» en medio de una frase se quedan

/* En lo que se pide, el dinero va siempre con centavos: «$100.00». Un rango («$15–17») se queda como está. Y «al mes», nunca «/mes». */
export const cen = <T,>(x: T): T | string => (typeof x === "string" ? alMes(x).replace(/\$(\d{1,3}(?:,\d{3})+|\d+)(?![\d]|[.,]\d|[–-]\d)/g, "$$$1.00") : x);

export type BarraFlujo = { k?: string; v?: string; cta: string; al: () => void; off?: boolean; nota?: string; falta?: string | null };
/* El botón de siempre: a la izquierda lo que hace (o lo que falta), a la derecha el monto. */
export function PieFlujo({ b, es, enLado }: { b: BarraFlujo; es: boolean; enLado?: boolean }) {
  const falta = b.falta?.replace(/^Elegir las opciones de .*/, "Escoge las opciones").replace(/^Choose the options for .*/, "Choose the options").replace(/^Confirmar /, "Confirma ").replace(/^Aceptar /, "Acepta ").replace(/^(Elige|Escoge) (el )?día y (la )?hora$/, "Escoge la hora").replace(/^(Pick the|Choose) day and time$/, "Choose the time").replace(/^Elige /, "Escoge ") ?? "";
  const cero = !!b.v && /^\$0(\.0+)?$/.test(b.v), v = cero ? (falta ? "" : cen(dosIdiomas(es, "Hoy $0", "Today $0"))) : b.v && /^(Unos |About )?\$/.test(b.v) ? cen(b.v) : "";
  return <div className="lcf-pie" data-lado={enLado ? "" : undefined}><button type="button" className="lc-gde" data-monto={v ? "" : undefined} disabled={b.off} onClick={b.al}><span data-te-falta={falta ? "" : undefined}>{falta || b.cta}</span>{v ? <span>{v}</span> : null}</button></div>;
}
/* Todo en una página. izq: lo que se escoge; lado: el total (en la computadora, a la derecha; en el teléfono, al final). ladoEsc: el lado solo sale en la computadora. */
export function Flujo({ es, pantalla, etiqueta, titulo, sub, volver, izq, lado, ladoEsc, barra, capas, error, barraEtiqueta, media }: { media?: boolean /* página angosta (1100) en la computadora, como «Precio con fotos» del modelo */; es: boolean; pantalla: string; etiqueta: string; titulo: string; sub?: string; volver: () => void; izq: ReactNode; lado?: ReactNode; ladoEsc?: boolean; barra: BarraFlujo | null; capas?: ReactNode; error?: ReactNode; barraEtiqueta?: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), desk = useAncho() >= 1024, mal = error ? <AvisoLf tono="ro" alerta data-pieza="error-envio" caja={verAviso} t={error} /> : null, cab = <BarraLf t={titulo} atrasL={E2("Volver", "Back")} onAtras={volver} />, nota = barra?.nota ? <p className="lf-leg">{barra.nota}</p> : null;
  return <div data-lc="" className="lf-raiz" data-pantalla={pantalla} data-flujo="limpio">{desk ? <div className={media ? "lf-pag lf-media" : "lf-pag"} data-screen-label={`${etiqueta} · desktop`}>{cab}
      <div className="lf-dosc"><div className="lf-izq lcf-izq">{sub ? <p className="lcf-pn">{sub}</p> : null}{izq}</div>{lado || barra || mal ? <aside className="lf-lado lcf-lado" data-solo={lado ? undefined : ""}>{lado}{nota}{mal}{barra ? <PieFlujo b={barra} es={es} enLado /> : null}</aside> : null}</div></div>
    : <><div className="lf-pag lcf-tel" data-screen-label={etiqueta} data-conpie={barra ? "" : undefined}>{cab}<div className="lcf-izq">{sub ? <p className="lcf-pn">{sub}</p> : null}{izq}{ladoEsc ? null : lado}{nota}{mal}</div></div>{barra ? <div className="lf-barra" data-screen-label={barraEtiqueta ?? `${etiqueta} · barra`}><PieFlujo b={barra} es={es} /></div> : null}</>}{capas}</div>;
}
/* Un bloque con su título. */
export const Tramo = ({ t, d, children, ...p }: { t?: ReactNode; d?: ReactNode; children: ReactNode; [k: `data-${string}`]: string | undefined }) => <section className="lcf-tr" {...p}>{t ? <h2>{fr(t)}</h2> : null}{d ? <p className="lc-gris">{d}</p> : null}{children}</section>;
/* Lo que se reserva: foto, nombre, el negocio y el precio. */
export const QueEs = ({ foto, t, neg, d, l, ic = "cal" }: { foto?: string | null; t: string; neg?: string; d?: ReactNode; l?: string; ic?: TrazoLf }) => <div className="lcf-que"><span aria-hidden="true">{foto ? <Foto src={foto} alt="" ancho={64} /> : <Ico n={ic} s={26} />}</span><div><b>{t}</b>{neg ? <small>{neg}</small> : null}{d ? <small>{d}</small> : null}{l ? <small>{enFrase(l)}</small> : null}</div></div>;
/* El total, renglón por renglón, con su línea fuerte y lo que hay que saber del cobro en gris. */
export const TotalL = ({ t, d, filas, total, tras, leg, children, ...p }: { t: ReactNode; d?: ReactNode; filas: ([string, ReactNode] | null | false | undefined)[]; total?: [string, ReactNode]; tras?: [string, ReactNode] | null | false; leg?: ReactNode; children?: ReactNode; [k: `data-${string}`]: string | undefined }) => <section className="lcf-tr lcf-tot" {...p}><h2>{t}</h2>{d ? <p className="lc-gris">{d}</p> : null}{filas.filter((x) => !!x).map(([k, v]) => <div key={k} className="lf-kv"><span>{k}</span><b>{cen(v)}</b></div>)}{total ? <div className="lf-kv" data-total=""><span>{total[0]}</span><b>{cen(total[1])}</b></div> : null}{tras ? <div className="lf-kv"><span>{tras[0]}</span><b>{cen(tras[1])}</b></div> : null}{children}{leg ? <p className="lf-leg">{leg}</p> : null}</section>;
/* «Nota si quieres»: una línea para escribir. El tope se dice solo cuando se acerca. */
export const NotaL = ({ l, es, value, onCambio, tope, ph, ayuda, ...p }: { l: string; es: boolean; value: string; onCambio: (x: string) => void; tope: number; ph?: string; ayuda?: ReactNode; [k: `data-${string}`]: string | undefined }) => <label className="lcf-nta" {...p}><b>{l} <em>{dosIdiomas(es, "si quieres", "optional")}</em></b>{ayuda ? <small>{ayuda}</small> : null}<input value={value} maxLength={tope} aria-label={l} placeholder={ph} onChange={(e) => onCambio(e.target.value.slice(0, tope))} />{value.length > tope * 0.8 ? <small role="status">{value.length}/{tope}</small> : null}</label>;
/* Una nota con su icono (políticas, reglas, avisos suaves). */
export const NotasL = ({ l, titulo, ...p }: { l: [TrazoLf, ReactNode][]; titulo?: ReactNode; [k: `data-${string}`]: string | undefined }) => <section className="lcf-tr" {...p}>{titulo ? <h2>{fr(titulo)}</h2> : null}<ul className="lcf-nts">{l.map(([i, x], n) => <li key={n}><Ico n={i} s={20} /><span>{x}</span></li>)}</ul></section>;
/* El resumen de lo elegido, línea por línea. */
export const ResumenL = ({ filas, ...p }: { filas: (readonly [string, ReactNode] | string[])[]; [k: `data-${string}`]: string | undefined }) => <dl className="lcf-res" {...p}>{filas.map(([k, v]) => <div key={String(k)}><dt>{enFrase(String(k))}</dt><dd>{typeof v === "string" ? cen(v.replace(/ · /g, ", ")) : v}</dd></div>)}</dl>;
/* Con quién: la foto o las iniciales, el nombre y su próxima hora. */
export function GenteL({ l, gente, sel, onSel, cualquiera }: { l: string; gente: { id: string; name: string; image?: string; initials?: string; next?: string; soon?: boolean }[]; sel: string; onSel: (id: string) => void; cualquiera?: string }) {
  return <div className="lcn-qui" role="group" aria-label={l}>{[...(cualquiera ? [{ id: "any", name: cualquiera } as (typeof gente)[number]] : []), ...gente].map((x) => <button key={x.id} type="button" data-persona={x.id} aria-pressed={sel === x.id} onClick={() => onSel(x.id)}><span className="lcn-cir">{x.image ? <Foto src={x.image} alt="" ancho={64} /> : x.initials ?? <Ic n="gente" s={26} />}</span><b>{x.name}</b>{x.next ? <small className={x.soon ? "lc-abi" : undefined}>{enFrase(x.next)}</small> : null}</button>)}</div>;
}
const V = (v: ReactNode) => (typeof v === "string" ? v.replace(/ · /g, ", ") : v);
/* Las mismas props de ResumenPago: el precio, cuándo se cobra cada parte y con qué tarjeta. */
export function PagoL({ screenLabel, priceLabel, lines = [], totalLabel, total, notes = [], howLabel, rows = [], hold, card, cardError }: ResumenPagoProps) {
  return <div data-screen-label={screenLabel} className="lcf-pago">{lines.length || hay(total) ? <section>{priceLabel ? <h2>{fr(priceLabel)}</h2> : null}{lines.map((x, i) => <div key={i} className="lf-kv"><span>{x.label}{hay(x.sub) ? <small>{V(x.sub)}</small> : null}</span><b>{cen(x.value)}</b></div>)}<div className="lf-kv" data-total=""><span>{fr(totalLabel)}</span><b>{cen(total)}</b></div>{notes.map((n, i) => <p key={i} className="lcf-aviso">{V(n.text)}</p>)}</section> : null}
    {rows.length ? <section>{howLabel ? <h2>{fr(howLabel)}</h2> : null}<ol className="lcf-mom">{rows.map((r, i) => <li key={i} data-hoy={i === 0 && hay(r.value) ? "" : undefined}><span><b>{V(r.label)}</b>{hay(r.sub) ? <small>{V(r.sub)}</small> : null}</span>{hay(r.value) ? <strong>{cen(r.value)}</strong> : null}</li>)}</ol>
      {hold ? <div data-screen-label={hold.screenLabel} className="lf-aviso" data-tono="vi"><b>{fr(hold.kicker)}</b>{hay(hold.ok) ? <p>{V(hold.ok)}</p> : null}{hay(hold.kept) ? <p><b>{V(hold.kept)}</b></p> : null}{hay(hold.foot) ? <p>{V(hold.foot)}</p> : null}</div> : null}</section> : null}
    {card ? <div data-screen-label={card.screenLabel}><FilaLf i={card.kind === "none" ? "mas" : "tarj"} t={V(card.label)} d={hay(card.sub) ? V(card.sub) : undefined} onClick={card.onClick} der={card.onClick && hay(card.change) ? <span className="lc-b2">{card.change}</span> : undefined} />{hay(cardError) ? <p role="alert" className="lf-err">{cardError}</p> : null}</div> : null}</div>;
}
const SENAL: Record<string, [TrazoLc, string]> = { "var(--tl-open-text)": ["ok", "ok"], "var(--tl-action)": ["hora", ""], "var(--tl-danger)": ["x", "ro"] };
/* Las mismas props de SalidasDeposito: cada caso y qué pasa con el dinero. */
export const SalidasL = ({ screenLabel, title, rows = [], foot }: SalidasProps) => <section className="lcf-tr" data-screen-label={screenLabel}><h2>{fr(title)}</h2><ul className="lcf-sal">{rows.map((r, i) => { const [ic, tono] = SENAL[r.color ?? ""] ?? ["ayu", ""]; return <li key={i} data-tono={tono || undefined}><Ic n={ic} s={20} /><span><small>{V(r.label)}</small><b>{V(r.value)}</b></span></li>; })}</ul>{hay(foot) ? <p className="lf-leg">{V(foot)}</p> : null}</section>;
/* Hasta cuándo contesta el negocio (la cuenta es de la base: plazoDeCita). Las mismas reglas de PlazoAntes: vuelve a preguntar al cambiar la hora y cada minuto. */
export function PlazoL({ negocio, i, m, cambiar, vigente, quien, resp, es }: { negocio: string; i: number; m: number | null; cambiar?: string | null; vigente?: boolean; quien: string; resp?: number | null; es: boolean }) {
  const [p, setP] = useState<PlazoCita | null>(null), [latido, setLatido] = useState(0);
  useEffect(() => { const t = setInterval(() => setLatido((x) => x + 1), 60000); return () => clearInterval(t); }, []);
  useEffect(() => { if (m == null) { setP(null); return; } let vivo = true; void plazoDeCita(negocio, i, m, cambiar).then((x) => { if (vivo) setP(x); }).catch(() => undefined); return () => { vivo = false; }; }, [negocio, i, m, cambiar, latido]);
  if (!p || m == null) return null;
  return <div data-plazo={p.poco ? "poco" : p.abierto ? "abierto" : "fuera"} className="lf-aviso" data-tono={p.poco ? "av" : "vi"}><p>{plazoFrase(p, quien, es, vigente)}{p.abierto && !p.poco && resp ? ` ${sueleContestar(resp, es)}` : ""}</p></div>;
}
