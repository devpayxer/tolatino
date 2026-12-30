"use client";
/* 30 dic (MF) · Las filas del Buscar nuevo (plato, evento, vacante, vecino) y el aviso de peligro. Solo pintan lo que el servidor ya decidió. */
import { bajito, enFrase, Ic, mayu } from "@tolatino/ui/limpio-cliente";
import { fotoFondo } from "@tolatino/ui";
import type { ReactNode } from "react";
import { marcaAnfitrion } from "@/lib/comunidad-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { dinero } from "@/lib/evt-comun";
import type { TarjetaEvt } from "@/lib/evt-publico";
import type { PeligroBuscar } from "../buscar/Peligro";
import type { FilaPlato } from "../buscar/platos";
import type { FilaVecino } from "../buscar/vecinos";

/* Un rótulo en mayúsculas como frase («PLATOS Y SERVICIOS» → «Platos y servicios»). */
export const llano = (s: string) => mayu(s.toLocaleLowerCase()).replace(/ · /g, ", ");
/* La línea de un plato sugerido llega en mayúsculas: el nombre del negocio recupera las suyas. */
export const metaSug = (kind: string, m: string) => (kind === "item" ? m.toLocaleLowerCase().split(" · ").map((x, i) => (i ? x : x.replace(/(^|\s)(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase()))).join(", ") : enFrase(m));
export const Partes = ({ p }: { p: [string, string, string] }) => <>{p[0]}<mark>{p[1]}</mark>{p[2]}</>;
export const Foton = ({ src, n = 56, redonda, children }: { src: string | null; n?: number; redonda?: boolean; children?: ReactNode }) =>
  <span className="lc-bq-foto" data-red={redonda ? "" : undefined} style={src ? { backgroundImage: fotoFondo(src, n) } : undefined}>{src ? null : children}</span>;

export function PlatoFila({ x, onIr }: { x: FilaPlato; onIr: (h: string) => void }) {
  return (
    <button type="button" className="lc-bq-fp" data-plato={x.id} onClick={() => onIr(x.href)}>
      <Foton src={x.img}><Ic n="bolsa" /></Foton>
      <span><span className="lc-bq-tit"><Partes p={x.parts} /></span><small>{x.bname}</small><small className={x.abierto ? "lc-abi" : undefined}>{enFrase(x.meta)}</small></span>
      <b>{x.precio}</b>
    </button>);
}

export function EventoFila({ x, es, onIr }: { x: TarjetaEvt; es: boolean; onIr: (h: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const tag = x.g === "hoy" ? (x.fmt === "noche" ? E2("Esta noche", "Tonight") : E2("Hoy", "Today")) : null;
  const precio = x.free ? E2("Gratis", "Free") : x.desde != null ? `${E2("Desde", "From")} ${dinero(x.desde)}` : E2("Con boletos", "Ticketed");
  return (
    <button type="button" className="lc-bq-fp" data-evento={x.id} onClick={() => onIr(x.href)}>
      <Foton src={x.img}><Ic n="cal" /></Foton>
      <span><span className="lc-bq-tit"><b>{x.title}</b></span><small>{[tag, enFrase(x.cuando), x.venue].filter(Boolean).join(", ")}</small><small>{precio}</small></span>
      <Ic n="sig" s={20} />
    </button>);
}

export type Vacante = { id: string; biz: string; negocio: string; puesto: string; logo: string | null; pago: string | null };
export function VacanteFila({ x, onIr }: { x: Vacante; onIr: (h: string) => void }) {
  return (
    <button type="button" className="lc-bq-fp" data-vacante={x.id} onClick={() => onIr(`/n/${x.biz}/empleo/${x.id}`)}>
      <Foton src={x.logo}><b>{x.negocio.slice(0, 1)}</b></Foton>
      <span><span className="lc-bq-tit"><b>{x.puesto}</b></span><small>{x.negocio}</small>{x.pago ? <small>{x.pago}</small> : null}</span>
      <Ic n="sig" s={20} />
    </button>);
}

export function VecinoFila({ x, es, lineas, onIr }: { x: FilaVecino; es: boolean; lineas: number; onIr: (h: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <button type="button" className="lc-bq-fp" onClick={() => onIr(`/comunidad/p/${x.id}`)}>
      <Foton src={x.foto} n={44} redonda><b>{x.ini}</b></Foton>
      <span>
        <span className="lc-bq-quien"><b>{x.who}</b>{x.anfitrion ? <em data-anfitrion="1">{marcaAnfitrion(x.anfitrion, es)}</em> : x.oficial ? <em>{E2("Cuenta oficial", "Official")}</em> : null}<small>{bajito(x.when).replace(/^./, (c) => c.toUpperCase())}</small></span>
        <span className="lc-bq-dicho" style={{ WebkitLineClamp: lineas }}><Partes p={x.parts} /></span>
        <small>{x.votes} {x.votes === 1 ? E2("voto", "vote") : E2("votos", "votes")}, {x.cms} {x.cms === 1 ? E2("comentario", "comment") : E2("comentarios", "comments")}</small>
      </span>
    </button>);
}

/* Lo peligroso del hogar va primero: la línea del 911, llamar y la urgencia. */
export function PeligroLimpio({ p, es, onIr }: { p: PeligroBuscar; es: boolean; onIr: (h: string) => void }) {
  return (
    <div role="note" data-screen-label="APP-BUSCAR · peligro" className="lc-bq-peli">
      <p><Ic n="ale" s={20} /><b>{p.linea}</b></p>
      <div>
        <button type="button" className="lc-b1" onClick={() => { location.href = "tel:911"; }}>{es ? "Llamar al 911" : "Call 911"}</button>
        {p.href ? <button type="button" className="lc-b2" onClick={() => onIr(p.href!)}>{es ? "Emergencia en casa" : "Home emergency"}</button> : null}
      </div>
    </div>);
}
