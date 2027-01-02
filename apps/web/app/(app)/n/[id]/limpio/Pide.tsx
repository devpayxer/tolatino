"use client";
/* 30 dic (MG) · Lo que comparten la visita, la consulta, el pre-estimado y el trámite: el día y la hora, lo tuyo (carro o casa) y las pastillas para elegir. Como Housecall Pro (la franja de
   llegada) y Thumbtack (preguntas cortas que se tocan). Solo pinta. */
import { useTit } from "@/lib/sigla-hora";
import "./flujo.css";
import "./pedir-b.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, DiasLf, FilaLf, HorasLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import type { ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { casaMeta, SZ, vehName, type Of } from "../Oficios";
import { enFrase } from "./Comun";
import type { ResumenPagoProps, SalidasProps } from "../../../pago/ResumenPago";
import { cen, fr, TotalL, Tramo } from "./Flujo";

/* Los nombres de pantalla de siempre: en el teléfono «… · móvil»; la computadora la pone el marco. */
export const useEtiqueta = (n: string) => (useAncho() >= 1024 ? n : `${n} · móvil`);

type Dia = { id: string; dow?: string; num: string | number; off?: boolean; nota?: string };
/* Por qué un día no se puede tocar. Solo se dice «No abre» cuando nadie atiende ese día; hoy, o con una persona escogida, puede ser solo que no quedan horas. */
export const motivoDia = (es: boolean, d: { i: number; lleno?: boolean } | undefined, seguro = true) => (d?.lleno ? dosIdiomas(es, "Lleno", "Full") : d && d.i > 0 && seguro ? dosIdiomas(es, "No abre", "Closed") : dosIdiomas(es, "Sin horas", "No times"));
export function HoraL({ es, dias, sel, onDia, tope, espera, ocupada, slots, hora, onHora, titulo, junto, dos, vacio, nota, sig, children }: { es: boolean; dias: Dia[]; sel: string | null /* null: todavía no se ha tocado un día, y las horas salen al tocarlo */; onDia: (i: number) => void; tope?: string | null; espera: boolean; ocupada: boolean; slots: { t: string; taken: boolean; m: number }[]; hora: string | null; onHora: (m: number) => void; titulo: string; junto?: string /* un solo título para el día y la hora */; dos?: boolean; vacio: string; nota?: string | null; sig?: { t: string; al: () => void } | null; children?: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), tit = useTit(), conHora = tit(titulo); // OA · la sigla, una vez en el título
  const lasH = <>{espera ? <div className="lcf-espera" data-alto="" /> : slots.some((x) => !x.taken) ? <div aria-busy={ocupada}><HorasLf l={titulo} dos={dos} horas={slots.map((x) => ({ id: x.t, t: x.t, off: x.taken }))} sel={hora} onSel={(t) => { const x = slots.find((z) => z.t === t && !z.taken); if (x) onHora(x.m); }} /></div>
      : <div aria-busy={ocupada}><AvisoLf t={vacio} d={nota}>{sig ? <button type="button" className="lc-b2" onClick={sig.al}>{sig.t}</button> : null}</AvisoLf></div>}{children}</>;
  const losD = <>{dias.length ? <DiasLf bajo l={E2("Qué día", "Which day")} dias={dias.map((d) => ({ ...d, dow: enFrase(d.dow ?? ""), num: String(d.num), nota: d.off ? d.nota ?? motivoDia(es, undefined) : undefined }))} sel={sel} onSel={(id) => onDia(Number(id.slice(1)))} /> : <div className="lcf-espera" />}{tope ? <p className="lf-leg">{tope}</p> : null}</>;
  return junto ? <Tramo t={tit(junto)}>{losD}{sel === null ? null : <div className="lf-aire">{lasH}</div>}</Tramo> : <><Tramo t={E2("¿Qué día?", "What day?")}>{losD}</Tramo>{sel === null ? null : <Tramo t={conHora}>{lasH}</Tramo>}</>;
}
export const sigL = (es: boolean, h: string) => dosIdiomas(es, `Ver el siguiente día libre, desde las ${h}`, `See the next open day, from ${h}`);

/* «si quieres», en gris al lado del título. */
export const SiQ = ({ es }: { es: boolean }) => <em className="lcpb-si"> {dosIdiomas(es, "si quieres", "optional")}</em>;
/* Las fotos con su título; `pie`, qué foto ayuda. */
export const FotosTr = ({ es, t, req, pie, children }: { es: boolean; t?: string; req?: boolean; pie?: ReactNode; children: ReactNode }) => <Tramo t={<>{t ?? dosIdiomas(es, "Fotos", "Photos")}{req ? null : <SiQ es={es} />}</>}><div className="lcpb-fts">{children}</div>{pie ? <p className="lf-leg">{pie}</p> : null}</Tramo>;
/* Una sola de varias, en pastillas. */
export const UnaL = ({ l, L }: { l: string; L: { k: string; t: string; d?: string; on: boolean; al: () => void }[] }) => <div role="radiogroup" aria-label={l} className="lf-pils">{L.map((x) => <button key={x.k} type="button" role="radio" aria-checked={x.on} className={`lf-pil lcf-pil${x.d ? " lcpb-pc" : ""}`} onClick={x.al}><span>{x.t}{x.d ? <small>{x.d}</small> : null}</span></button>)}</div>;
/* Contar algo con espacio: el rótulo, «si quieres» y la caja. */
export const AreaL = ({ l, es, op, value, onCambio, tope, ph }: { l: string; es: boolean; op?: boolean; value: string; onCambio: (x: string) => void; tope: number; ph?: string }) => <label className="lcf-nta"><b>{l}{op ? <SiQ es={es} /> : null}</b><textarea className="lcpb-area" rows={3} value={value} maxLength={tope} aria-label={l} placeholder={ph} onChange={(e) => onCambio(e.target.value.slice(0, tope))} />{cerca(value.length, tope) ? <small role="status">{cerca(value.length, tope)}</small> : null}</label>;
/* El tope de lo escrito se dice solo cuando se acerca. */
export const cerca = (n: number, tope: number) => (n > tope * 0.8 ? `${n}/${tope}` : undefined);
/* Lo primero que falta, corto, para el botón. */
const CORTO: [RegExp, string][] = [[/^Elige dónde es$/, "Di dónde es"], [/^Agrega al menos una foto$/, "Falta una foto"], [/^Cuéntanos (qué (le )?pasa|qué necesitas).*/, "Cuenta $1"], [/^Dinos qué pieza buscas$/, "Di qué pieza"], [/^Dinos /, "Di "], [/^Escribe la medida de tus llantas$/, "Escribe la medida"],
  [/^Elige nuevas, usadas.*/, "Nuevas o usadas"], [/^Elige al menos un negocio$/, "Escoge a quién pedirle"], [/^Elige la franja$/, "Escoge la hora"], [/^Agrega tu seguro o elige.*/, "Escoge tu seguro"], [/^Elige para quién es$/, "Escoge para quién"], [/^Elige la tarjeta para el depósito$/, "Escoge la tarjeta"], [/^Elige /, "Escoge "],
  [/^Tell us (what is wrong|what is going on|what you need).*/, "Tell us $1"], [/^Add your insurance or.*/, "Choose your insurance"], [/^Pick at least one business$/, "Choose who to ask"], [/^Choose new, used or either$/, "New or used"], [/^Choose the window$/, "Choose the time"]];
export const corto = (x: string | null | undefined): string | null => (x ? CORTO.reduce((t, [r, c]) => (t === x ? t.replace(r, c) : t), x) : null);

const baja = (x: ReactNode) => (typeof x === "string" ? x.charAt(0).toLowerCase() + x.slice(1) : x), punto = (x: string) => (/[.!?]$/.test(x) ? x : `${x}.`), frase = (x: ReactNode) => (typeof x === "string" ? punto(x.replace(/ · /g, ", ").replace(/^\$0\. /, "")) : "");
/* El resumen con su cuenta: lo escogido, el precio, cuándo se paga cada parte y con qué tarjeta. Las mismas props de ResumenPago y SalidasDeposito, ya resueltas: aquí solo cambia cómo se ven. */
export function CobroL({ es, pay, sal, filas = [], leg }: { es: boolean; pay: ResumenPagoProps; sal?: SalidasProps | null; filas?: [string, ReactNode][]; leg?: string }) {
  const rows = pay.rows ?? [], c = pay.card, lineas = pay.lines ?? [];
  const cobro = rows.map((r, i) => (!r.sub ? "" : sal && r.value !== "—" ? frase(r.sub) : i === 0 ? frase(r.sub).replace(/^No se cobra nada/, "Hoy no se cobra nada").replace(/^Nothing is charged\.$/, "Nothing is charged today.") : `${fr(r.label)}: ${frase(baja(r.sub))}`)).filter(Boolean).join(" ");
  return <TotalL data-cobro="" data-screen-label={pay.screenLabel} t={dosIdiomas(es, "Resumen", "Summary")} filas={[...filas.map(([k, v]) => [enFrase(k), typeof v === "string" ? v.replace(/ · /g, ", ") : v] as [string, ReactNode]), ...lineas.map((x) => [String(fr(x.label)), x.value] as [string, ReactNode])]} total={[String(fr(pay.totalLabel)), pay.total]}>
    {sal ? rows.filter((r) => r.value && r.value !== "—").map((r, i) => <div key={i} className="lf-kv"><span>{fr(r.label)}</span><b>{cen(r.value)}</b></div>) : null}
    {c ? <div data-screen-label={c.screenLabel}><FilaLf i={c.kind === "none" ? "mas" : "tarj"} t={fr(c.label)} d={fr(c.sub)} onClick={c.onClick} der={c.onClick && c.change ? <span className="lc-b2">{c.change}</span> : undefined} /></div> : null}
    <p className="lf-leg">{[...lineas.map((x) => (typeof x.sub === "string" ? frase(x.sub) : "")), cobro].filter(Boolean).join(" ")}</p>
    {sal ? <p className="lf-leg" data-screen-label={sal.screenLabel}>{(sal.rows ?? []).map((r) => `${fr(r.label)}: ${frase(baja(r.value))}`).join(" ")} {sal.foot ? frase(sal.foot) : ""}</p> : null}
    {leg ? <p className="lf-leg">{leg}</p> : null}</TotalL>;
}
/* «Es gratis»: qué pasa después de pedir. */
export const GratisL = ({ es, pasos, leg }: { es: boolean; pasos: string[]; leg?: ReactNode }) => <section className="lcf-tr"><h2>{dosIdiomas(es, "Es gratis", "It is free")}</h2><p className="lc-gris">{dosIdiomas(es, "Pedir no te compromete y hoy no se cobra nada.", "Asking commits you to nothing and nothing is charged today.")}</p><ol className="lcf-como">{pasos.map((t) => <li key={t}><span>{t}</span></li>)}</ol>{leg ? <p className="lf-leg">{leg}</p> : null}</section>;

/* Pastillas con su pregunta. */
export const PilsL = ({ t, ayuda, op, es = true, L }: { t: string; ayuda?: ReactNode; op?: boolean /* no es obligatoria: «si quieres» */; es?: boolean; L: { k: string; t: ReactNode; on: boolean; al: () => void }[] }) => <section className="lcf-tr" role="group" aria-label={t}><h2>{t}{op ? <SiQ es={es} /> : null}</h2>{ayuda ? <p className="lc-gris lcf-ay">{ayuda}</p> : null}<div className="lf-pils">{L.map((x) => <PildoraLf key={x.k} on={x.on} onClick={x.al}>{x.t}</PildoraLf>)}</div></section>;

/* Una línea que dice si se puede: verde, ojo o rojo. */
export const DiceL = ({ tono, children }: { tono: "ok" | "av" | "ro"; children: ReactNode }) => <span className="lcf-dice" data-tono={tono}><Ic n={tono === "ok" ? "ok" : "ale"} s={18} />{children}</span>;

type Veh = NonNullable<Of["veh"]>;
/* Lo del carro sin pasarlo a mayúsculas: la placa y el VIN se leen como se escribieron. */
const datosVeh = (x: Veh, es: boolean) => [SZ(es)[x.size], x.mileage ? `${x.mileage.toLocaleString("en-US")} mi` : "", x.tire ? `${dosIdiomas(es, "gomas", "tires")} ${x.tire}` : "", x.placa ? `${dosIdiomas(es, "placa", "plate")} ${x.placa}` : "", x.vin ? `VIN …${x.vin.slice(-6)}` : ""].filter(Boolean).join(", ");
/* Tu carro o tu casa, con lo que dice el negocio de ella. `fijo`: es la de la cotización y no se cambia. */
export function DatoL({ es, auto, veh, casa, cp, fijo, vacio, al }: { es: boolean; auto: boolean; veh: Veh | null; casa: Of["casa"]; cp: { ok: boolean; warn?: boolean; t: string } | null; fijo?: boolean; vacio: string; al: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), x = auto ? veh : casa, meta = auto ? (veh ? datosVeh(veh, es) : "") : casa ? enFrase(casaMeta(casa, es)) : "";
  return <FilaLf i={auto ? "carro" : "casa"} t={auto ? (veh ? vehName(veh, es) : vacio) : casa ? casa.dir : vacio} d={meta || cp ? <>{meta ? <span className="lcf-l">{meta}</span> : null}{cp ? <DiceL tono={!cp.ok ? "ro" : cp.warn ? "av" : "ok"}>{cp.t}</DiceL> : null}</> : undefined}
    onClick={fijo ? undefined : al} der={fijo ? null : <span className="lc-b2">{x ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>} />;
}
/* Cuando no se puede desde aquí: llamar o escribir. */
export const HablarL = ({ es, tel, mensaje }: { es: boolean; tel: string | null; mensaje: () => void }) => <>{tel ? <button type="button" className="lc-b2" onClick={() => { location.href = `tel:${tel}`; }}><Ic n="tel" s={18} />{dosIdiomas(es, "Llamar", "Call")}</button> : null}<button type="button" className="lc-b2" onClick={mensaje}><Ic n="msj" s={18} />{dosIdiomas(es, "Mensaje", "Message")}</button></>;
