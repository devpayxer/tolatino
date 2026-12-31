"use client";
/* 30 dic (MG) · Lo que comparten pedir una urgencia y seguirla: el 911, a quién llamar y el precio que cambió. Las mismas reglas de LlamaDirecto.tsx y PrecioCambio.tsx: aquí solo se pinta. */
import "./urgencia.css";
import { useEffect, useRef } from "react";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { FilaLf } from "@tolatino/ui/limpio-formas";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ParaLlamar } from "@/lib/solicitudes";
import { telBonito } from "@/lib/tel-bonito";
import type { PrecioCambio } from "@/lib/urgencia-ronda";
import { deLlamar, type FilaTel } from "./llamar";
import { rangoSalida } from "../PrecioCambio";

export const Aviso911 = ({ t, es }: { t: string; es: boolean }) => (
  <div role="note" data-screen-label="Emergencia · 911" className="ur-911"><p><Ic n="rayo" s={20} /><b>{t}</b></p><a href="tel:911">{dosIdiomas(es, "Llamar al 911", "Call 911")}</a></div>);

export type { FilaTel };
/* Con teléfono se llama; sin él, se abre su página. El número va escrito: desde la computadora se marca a mano. */
export const FilasTel = ({ L, es }: { L: FilaTel[]; es: boolean }) => <div className="lf-gru">{L.map((x) => (
  <FilaLf key={x.id} data-llamar={x.id} href={x.telefono ? `tel:${x.telefono}` : `/n/${x.id}`} foto={x.foto} i="tel" t={x.nombre} d={<>{x.dato}{x.telefono ? <><br />{telBonito(x.telefono)}</> : null}</>} der={<span className="lc-b2">{x.telefono ? dosIdiomas(es, "Llamar", "Call") : dosIdiomas(es, "Ver", "See")}</span>} />))}</div>;
export function ListaLlamar({ L, es }: { L: ParaLlamar[]; es: boolean }) {
  if (!L.length) return null;
  return <section data-screen-label="Emergencia · llama directo"><h2>{dosIdiomas(es, "Llama directo", "Call directly")}</h2>
    <p className="lc-gris">{dosIdiomas(es, "Atienden 24/7 y llegan hasta ahí. No les mandamos nada: llama tú y pregunta el precio y cuánto tardan.", "On call 24/7 and they reach you there. We send them nothing: call and ask for the price and how long they take.")}</p><FilasTel L={deLlamar(L, es)} es={es} /></section>;
}

export function CambioLimpio({ p, es, ocupado, onSi, onNo }: { p: PrecioCambio; es: boolean; ocupado: boolean; onSi: () => void; onNo: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), caja = useRef<HTMLDivElement>(null);
  useEffect(() => { void caja.current?.scrollIntoView({ block: "nearest" }); }, [p]);
  return <div ref={caja} data-pieza="precio-cambio" role="alert" className="ur-cambio"><b>{p.antes != null ? E2("El precio cambió", "The price changed") : E2("Confirma el precio", "Confirm the price")}</b>
    <h3>{p.lo === p.hi ? E2("La salida ahora es", "The call-out is now") : E2("La salida ahora va de", "The call-out now ranges")} <span>{rangoSalida(p)}</span></h3>
    <p>{p.antes != null ? `${E2(`Lo más que habías visto era ${usd(p.antes)}.`, `The most you had seen was ${usd(p.antes)}.`)} ` : ""}{p.n === 1 ? E2("Puede ir 1 negocio Pro 24/7.", "1 Pro 24/7 business can come.") : E2(`Pueden ir ${p.n} negocios Pro 24/7.`, `${p.n} Pro 24/7 businesses can come.`)} {E2("Todavía no se ha mandado nada.", "Nothing has been sent yet.")}</p>
    <div><button type="button" className="lc-gde ur-rojo" disabled={ocupado} onClick={onSi}>{ocupado ? E2("Enviando…", "Sending…") : E2("Mandarla con este precio", "Send it at this price")}</button><button type="button" className="lc-b2 ur-b2" disabled={ocupado} onClick={onNo}>{E2("Ahora no", "Not now")}</button></div></div>;
}
