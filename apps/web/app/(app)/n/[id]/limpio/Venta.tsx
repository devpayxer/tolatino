"use client";
/* 30 dic (MG) · Lo que comparten las pestañas que venden (mercado, mayoreo, tienda, puestos): el buscador, la tarjeta con foto y «+», la cantidad, el aviso y el precio de antes. */
import "./venta.css";
import { Foto } from "@tolatino/ui";
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";

export const sinAcentos = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/* La cifra de antes la calcula el servidor; el lector de pantalla oye «Antes». */
export const Antes = ({ t, es }: { t: string; es: boolean }) => <s><span className="lc-oculto">{es ? "Antes " : "Was "}</span><span data-precio-antes="">{t}</span></s>;
export const Aviso = ({ ic = "ale", ok, children, ...p }: { ic?: TrazoLc; ok?: boolean; children: ReactNode; [k: `data-${string}`]: string | undefined }) => <div className="lct-av" data-ok={ok ? "" : undefined} {...p}><Ic n={ic} s={20} /><span>{children}</span></div>;
export const Buscador = ({ q, al, nombre, es }: { q: string; al: (x: string) => void; nombre: string; es: boolean }) => <label className="lct-bus"><Ic n="lupa" s={20} /><input type="search" value={q} onChange={(e) => al(e.target.value)} placeholder={`${dosIdiomas(es, "Buscar en", "Search")} ${nombre}`} aria-label={`${dosIdiomas(es, "Buscar en", "Search")} ${nombre}`} />{q ? <button type="button" className="lc-red" aria-label={dosIdiomas(es, "Borrar", "Clear")} onClick={() => al("")}><Ic n="x" s={18} /></button> : null}</label>;
export function Cuanto({ q, l, menos, mas, min = 1, max = 99, es, nombre }: { q: number; l?: string; menos: () => void; mas: () => void; min?: number; max?: number; es: boolean; nombre?: string }) {
  const de = nombre ? `: ${nombre}` : "";
  return <span className="lct-cant"><button type="button" disabled={q <= min} aria-label={dosIdiomas(es, "Uno menos", "One less") + de} onClick={menos}><Ic n="menos" s={20} /></button><b aria-live="polite">{l ?? q}</b><button type="button" disabled={q >= max} aria-label={dosIdiomas(es, "Uno más", "One more") + de} onClick={mas}><Ic n="mas" s={20} /></button></span>;
}
/* Una tarjeta de producto. `mas`: el «+» encima de la foto; con algo en el pedido, menos y más. */
export function Vitrina({ id, foto, nombre, precio, unidad, antes, abajo, marca, avisa, no, en, es, abrir, mas, menos, estante }: { id: string; foto: string | null; nombre: string; precio: string; unidad?: string; antes?: string | null; abajo?: string; marca?: string; avisa?: boolean; no?: boolean; en?: string; es: boolean; abrir?: () => void; mas?: () => void; menos?: () => void; /* en los pasillos el precio va antes del nombre */ estante?: boolean }) {
  const pr = <span className="lct-pr">{precio}{unidad ? <small>{unidad}</small> : null}{antes ? <Antes t={antes} es={es} /> : null}</span>;
  const x = <><span className="lct-f">{foto ? <Foto src={foto} alt="" ancho={240} /> : <Ic n="bolsa" s={38} />}{marca ? <em data-av={avisa ? "" : undefined}>{marca}</em> : null}</span>{estante ? pr : null}<b>{nombre}</b>{estante ? null : pr}{abajo ? <small>{abajo}</small> : null}</>;
  return <div className="lct-vit" data-producto={id} data-no={no ? "" : undefined}>{abrir ? <button type="button" onClick={abrir}>{x}</button> : <div>{x}</div>}
    {mas && !no ? <span className="lct-mas">{en && menos ? <div><button type="button" aria-label={`${dosIdiomas(es, "Uno menos", "One less")}: ${nombre}`} onClick={menos}><Ic n="menos" s={18} /></button><b>{en}</b><button type="button" aria-label={`${dosIdiomas(es, "Uno más", "One more")}: ${nombre}`} onClick={mas}><Ic n="mas" s={18} /></button></div>
      : <button type="button" aria-label={`${dosIdiomas(es, "Agregar", "Add")}: ${nombre}`} onClick={mas}><i><Ic n="mas" s={20} /></i></button>}</span> : null}</div>;
}
export const Corazon = ({ si, al, es }: { si: boolean; al: () => void; es: boolean }) => <button type="button" className="lc-red" aria-pressed={si} aria-label={dosIdiomas(es, "Guardar producto", "Save product")} onClick={al}><Ic n="cor" lleno={si} /></button>;
