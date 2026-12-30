"use client";
/* 30 dic (MG) · Lo que comparten la visita, la consulta, el pre-estimado y el trámite: el día y la hora, lo tuyo (carro o casa) y las pastillas para elegir. Como Housecall Pro (la franja de
   llegada) y Thumbtack (preguntas cortas que se tocan). Solo pinta. */
import "./flujo.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, DiasLf, FilaLf, HorasLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import type { ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { casaMeta, SZ, vehName, type Of } from "../Oficios";
import { enFrase } from "./Comun";
import { Tramo } from "./Flujo";

/* Los nombres de pantalla de siempre: en el teléfono «… · móvil»; la computadora la pone el marco. */
export const useEtiqueta = (n: string) => (useAncho() >= 1024 ? n : `${n} · móvil`);

type Dia = { id: string; dow?: string; num: string | number; off?: boolean };
export function HoraL({ es, dias, sel, onDia, tope, espera, ocupada, slots, hora, onHora, titulo, dos, vacio, nota, sig, children }: { es: boolean; dias: Dia[]; sel: string; onDia: (i: number) => void; tope?: string | null; espera: boolean; ocupada: boolean; slots: { t: string; taken: boolean; m: number }[]; hora: string | null; onHora: (m: number) => void; titulo: string; dos?: boolean; vacio: string; nota?: string | null; sig?: { t: string; al: () => void } | null; children?: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return <><Tramo t={E2("Qué día", "Which day")}>{dias.length ? <DiasLf l={E2("Qué día", "Which day")} dias={dias.map((d) => ({ ...d, dow: enFrase(d.dow ?? ""), num: String(d.num) }))} sel={sel} onSel={(id) => onDia(Number(id.slice(1)))} /> : <div className="lcf-espera" />}{tope ? <p className="lf-leg">{tope}</p> : null}
    {espera ? <div className="lcf-espera" data-alto="" /> : slots.some((x) => !x.taken) ? <div aria-busy={ocupada}><h3>{titulo}</h3><HorasLf l={titulo} dos={dos} horas={slots.map((x) => ({ id: x.t, t: x.t, off: x.taken }))} sel={hora} onSel={(t) => { const x = slots.find((z) => z.t === t && !z.taken); if (x) onHora(x.m); }} /></div>
      : <div aria-busy={ocupada}><AvisoLf t={vacio} d={nota}>{sig ? <button type="button" className="lc-b2" onClick={sig.al}>{sig.t}</button> : null}</AvisoLf></div>}{children}</Tramo></>;
}
export const sigL = (es: boolean, h: string) => dosIdiomas(es, `Ver el siguiente día libre, desde las ${h}`, `See the next open day, from ${h}`);

/* Pastillas con su pregunta. */
export const PilsL = ({ t, ayuda, L }: { t: string; ayuda?: ReactNode; L: { k: string; t: ReactNode; on: boolean; al: () => void }[] }) => <div role="group" aria-label={t}><h3>{t}</h3>{ayuda ? <p className="lc-gris lcf-ay">{ayuda}</p> : null}<div className="lf-pils">{L.map((x) => <PildoraLf key={x.k} on={x.on} onClick={x.al}>{x.t}</PildoraLf>)}</div></div>;

/* Una línea que dice si se puede: verde, ojo o rojo. */
export const DiceL = ({ tono, children }: { tono: "ok" | "av" | "ro"; children: ReactNode }) => <span className="lcf-dice" data-tono={tono}><Ic n={tono === "ok" ? "ok" : "ale"} s={18} />{children}</span>;

type Veh = NonNullable<Of["veh"]>;
/* Lo del carro sin pasarlo a mayúsculas: la placa y el VIN se leen como se escribieron. */
const datosVeh = (x: Veh, es: boolean) => [SZ(es)[x.size], x.mileage ? `${x.mileage.toLocaleString("en-US")} mi` : "", x.tire ? `${dosIdiomas(es, "gomas", "tires")} ${x.tire}` : "", x.placa ? `${dosIdiomas(es, "placa", "plate")} ${x.placa}` : "", x.vin ? `VIN …${x.vin.slice(-6)}` : ""].filter(Boolean).join(", ");
/* Tu carro o tu casa, con lo que dice el negocio de ella. `fijo`: es la de la cotización y no se cambia. */
export function DatoL({ es, auto, veh, casa, cp, fijo, vacio, al }: { es: boolean; auto: boolean; veh: Veh | null; casa: Of["casa"]; cp: { ok: boolean; warn?: boolean; t: string } | null; fijo?: boolean; vacio: string; al: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), x = auto ? veh : casa, meta = auto ? (veh ? datosVeh(veh, es) : "") : casa ? enFrase(casaMeta(casa, es)) : "";
  return <FilaLf i={auto ? "carro" : "casa"} tono="neo" t={auto ? (veh ? vehName(veh, es) : vacio) : casa ? casa.dir : vacio} d={meta || cp ? <>{meta ? <span className="lcf-l">{meta}</span> : null}{cp ? <DiceL tono={!cp.ok ? "ro" : cp.warn ? "av" : "ok"}>{cp.t}</DiceL> : null}</> : undefined}
    onClick={fijo ? undefined : al} der={fijo ? null : <span className="lc-b2">{x ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>} />;
}
/* Cuando no se puede desde aquí: llamar o escribir. */
export const HablarL = ({ es, tel, mensaje }: { es: boolean; tel: string | null; mensaje: () => void }) => <>{tel ? <button type="button" className="lc-b2" onClick={() => { location.href = `tel:${tel}`; }}><Ic n="tel" s={18} />{dosIdiomas(es, "Llamar", "Call")}</button> : null}<button type="button" className="lc-b2" onClick={mensaje}><Ic n="msj" s={18} />{dosIdiomas(es, "Mensaje", "Message")}</button></>;
