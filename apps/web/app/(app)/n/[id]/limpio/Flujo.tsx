"use client";
/* 30 dic (MG) · El marco de lo que se reserva o se pide desde la página de un negocio (cita, visita, mesa, viaje, fiesta, inscripción, consulta…): en el teléfono, un paso a la vez con su barra
   abajo; en la computadora, todo en una página con el pago a la derecha. Como Fresha y Booksy (paso a paso) y DoorDash (el botón con el monto siempre a la mano).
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
import { enFrase } from "./Comun";

const hay = (v: unknown) => v !== undefined && v !== null && v !== "" && v !== false && v !== "—";
export const fr = (x: ReactNode): ReactNode => (typeof x === "string" ? (x === x.toUpperCase() ? enFrase(x) : x.replace(/ · /g, ", ")) : x); // solo lo que viene EN MAYÚSCULAS: «PUC» o «USDOT» en medio de una frase se quedan

export type BarraFlujo = { k?: string; v?: string; cta: string; al: () => void; off?: boolean; nota?: string; falta?: string | null };
/* El pie: el monto, el botón, y debajo lo que falta o cómo se cobra. `enLado`: en la columna de la computadora. */
export function PieFlujo({ b, enLado }: { b: BarraFlujo; enLado?: boolean }) {
  return <div className="lcf-pie" data-lado={enLado ? "" : undefined}>{b.falta ? <p data-te-falta="" className="lcf-falta" role="status">{b.falta}</p> : null}
    <div>{hay(b.v) ? <span><b>{b.v}</b>{b.k ? <small>{enFrase(b.k)}</small> : null}</span> : null}<button type="button" className="lc-gde" disabled={b.off} onClick={b.al}>{b.cta}</button></div>{b.nota ? <p className="lcf-nota">{b.nota}</p> : null}</div>;
}
export type PasoFlujo = { t: string; c: ReactNode };
/* pasos: lo del teléfono, uno a la vez · izq y lado: la computadora. barra: la del paso; barraLado: la del final (en la computadora siempre se envía). */
export function Flujo({ es, pantalla, etiqueta, titulo, sub, pasos, paso = 0, irA, volver, izq, lado, barra, barraLado, capas, error, barraEtiqueta }: { es: boolean; pantalla: string; etiqueta: string; titulo: string; sub?: string; pasos: PasoFlujo[]; paso?: number; irA?: (n: number) => void; volver: () => void; izq: ReactNode; lado?: ReactNode; barra: BarraFlujo | null; barraLado?: BarraFlujo | null; capas?: ReactNode; error?: ReactNode; barraEtiqueta?: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), desk = useAncho() >= 1024, P = pasos[paso] ?? pasos[0]!, bl = barraLado === undefined ? barra : barraLado, mal = error ? <AvisoLf tono="ro" alerta data-pieza="error-envio" caja={verAviso} t={error} /> : null;
  return <div data-lc="" className="lf-raiz" data-pantalla={pantalla} data-flujo="limpio">{desk ? <div className="lf-pag" data-screen-label={`${etiqueta} · desktop`}>
      <BarraLf t={titulo} atrasL={E2("Volver", "Back")} onAtras={volver} />{sub ? <p className="lcf-sub">{sub}</p> : null}
      <div className="lf-dosc"><div className="lf-izq lcf-izq">{izq}</div>{lado || bl || mal ? <aside className="lf-lado lcf-lado" data-solo={lado ? undefined : ""}>{lado}{mal}{bl ? <PieFlujo b={bl} enLado /> : null}</aside> : null}</div></div>
    : <><div className="lf-pag lcf-tel" data-screen-label={etiqueta} data-conpie={barra ? "" : undefined}><BarraLf t={pasos.length > 1 ? P.t : titulo} atrasL={E2("Volver", "Back")} onAtras={() => { if (paso > 0 && irA) { irA(paso - 1); window.scrollTo({ top: 0 }); } else volver(); }} />
        {pasos.length > 1 ? <div className="lcf-pasos" role="img" aria-label={E2(`Paso ${paso + 1} de ${pasos.length}`, `Step ${paso + 1} of ${pasos.length}`)}>{pasos.map((x, i) => <i key={x.t} data-si={i <= paso ? "" : undefined} />)}</div> : null}
        {sub && pasos.length === 1 ? <p className="lcf-sub">{sub}</p> : null}<div className="lcf-izq" key={paso}>{P.c}{mal}</div></div>{barra ? <div className="lf-barra" data-screen-label={barraEtiqueta ?? `${etiqueta} · barra`}><PieFlujo b={barra} /></div> : null}</>}{capas}</div>;
}
/* Un bloque con su título. */
export const Tramo = ({ t, d, children, ...p }: { t?: ReactNode; d?: ReactNode; children: ReactNode; [k: `data-${string}`]: string | undefined }) => <section className="lcf-tr" {...p}>{t ? <h2>{fr(t)}</h2> : null}{d ? <p className="lc-gris">{d}</p> : null}{children}</section>;
/* Lo que se reserva: foto, nombre, tiempo y precio, con su «Cambiar». */
export const QueEs = ({ foto, t, d, l, cambiar, cambiarL, ic = "cal" }: { foto?: string | null; t: string; d?: ReactNode; l?: string; cambiar?: () => void; cambiarL?: string; ic?: TrazoLf }) => <FilaLf foto={foto} i={ic} t={t} d={<>{d ? <span className="lcf-l">{d}</span> : null}{l ? <span className="lcf-l">{enFrase(l)}</span> : null}</>} der={cambiar ? <button type="button" className="lc-b2" onClick={cambiar}>{cambiarL}</button> : null} />;
/* Una nota con su icono (políticas, reglas, avisos suaves). */
export const NotasL = ({ l, titulo, ...p }: { l: [TrazoLf, ReactNode][]; titulo?: ReactNode; [k: `data-${string}`]: string | undefined }) => <section className="lcf-tr" {...p}>{titulo ? <h2>{fr(titulo)}</h2> : null}<ul className="lcf-nts">{l.map(([i, x], n) => <li key={n}><Ico n={i} s={20} /><span>{x}</span></li>)}</ul></section>;
/* El resumen de lo elegido, línea por línea. */
export const ResumenL = ({ filas, ...p }: { filas: (readonly [string, ReactNode] | string[])[]; [k: `data-${string}`]: string | undefined }) => <dl className="lcf-res" {...p}>{filas.map(([k, v]) => <div key={String(k)}><dt>{enFrase(String(k))}</dt><dd>{typeof v === "string" ? v.replace(/ · /g, ", ") : v}</dd></div>)}</dl>;
/* Con quién: la foto o las iniciales, el nombre y su próxima hora. */
export function GenteL({ l, gente, sel, onSel, cualquiera }: { l: string; gente: { id: string; name: string; image?: string; initials?: string; next?: string; soon?: boolean }[]; sel: string; onSel: (id: string) => void; cualquiera?: string }) {
  return <div className="lcn-qui" role="group" aria-label={l}>{[...(cualquiera ? [{ id: "any", name: cualquiera } as (typeof gente)[number]] : []), ...gente].map((x) => <button key={x.id} type="button" data-persona={x.id} aria-pressed={sel === x.id} onClick={() => onSel(x.id)}><span className="lcn-cir">{x.image ? <Foto src={x.image} alt="" ancho={64} /> : x.initials ?? <Ic n="gente" s={26} />}</span><b>{x.name}</b>{x.next ? <small className={x.soon ? "lc-abi" : undefined}>{enFrase(x.next)}</small> : null}</button>)}</div>;
}
const V = (v: ReactNode) => (typeof v === "string" ? v.replace(/ · /g, ", ") : v);
/* Las mismas props de ResumenPago: el precio, cuándo se cobra cada parte y con qué tarjeta. */
export function PagoL({ screenLabel, priceLabel, lines = [], totalLabel, total, notes = [], howLabel, rows = [], hold, card, cardError }: ResumenPagoProps) {
  return <div data-screen-label={screenLabel} className="lcf-pago">{lines.length || hay(total) ? <section>{priceLabel ? <h2>{fr(priceLabel)}</h2> : null}{lines.map((x, i) => <div key={i} className="lf-kv"><span>{x.label}{hay(x.sub) ? <small>{V(x.sub)}</small> : null}</span><b>{x.value}</b></div>)}<div className="lf-kv" data-total=""><span>{fr(totalLabel)}</span><b>{total}</b></div>{notes.map((n, i) => <p key={i} className="lcf-aviso">{V(n.text)}</p>)}</section> : null}
    {rows.length ? <section>{howLabel ? <h2>{fr(howLabel)}</h2> : null}<ol className="lcf-mom">{rows.map((r, i) => <li key={i} data-hoy={i === 0 && hay(r.value) ? "" : undefined}><span><b>{V(r.label)}</b>{hay(r.sub) ? <small>{V(r.sub)}</small> : null}</span>{hay(r.value) ? <strong>{r.value}</strong> : null}</li>)}</ol>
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
