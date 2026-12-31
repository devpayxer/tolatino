"use client";
/* 30 dic (MG) · Tu plan de mantenimiento con el estilo nuevo: si está activo, la próxima visita, cómo se cobra y lo que puedes hacer. Como Angi (visitas de un plan) y una suscripción de Amazon
   (saltar, pausar o cancelar sin llamar a nadie). Solo pinta: los textos, los montos y las reglas salen de PlanEstado.tsx. */
import type { ReactNode } from "react";
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, FilaLf, Kv, PasosLf, type TrazoLf } from "@tolatino/ui/limpio-formas";
import { mayu } from "@tolatino/ui/limpio-frase";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import "../../../pre/[num]/limpio/pre.css";
import { SeguroHoja } from "../../../pre/[num]/limpio/Vista";
import { CabEstado, comas, DatosL } from "../../../limpio/Estado";

export function PlanLimpio(p: { es: boolean; numero: string; negocio: { id: string; nombre: string; foto: string | null }; servicio: string; volver: () => void; dibujo: ReactNode; franja: ReactNode; flash: string | null; error: string | null; estado: string; color: string; h1: string; d: string; pasos: { label: string; time: string; state: string }[];
  grande: { t: string; al: () => void } | null; visitas: { id: string; t: string; d: string; ver: (() => void) | null }[]; acciones: { i: TrazoLf; t: string; d?: string; al: () => void }[]; cancelar: { abre: string; d: string; abierto: boolean; onAbre: (x: boolean) => void; al: () => void } | null;
  pagado: { d: string; cita: () => void; mes: string; alMes: () => void; cerrar: () => void } | null; incluye: string[]; cobro: string | null; cobroD: string; cobros: { id: number; k: string; v: string; dev: string | null }[]; datos: [string, string][]; fijo: string | null; ocupado: boolean; hojas: ReactNode }) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), ahora = p.pasos.findIndex((x) => x.state === "current"), cx = p.cancelar, pg = p.pagado;
  return (
    <div data-lc="" data-screen-label="APP-NEG-HOGAR-PLAN-ESTADO" className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t={`${E2("Plan", "Plan")} ${p.numero}`} atrasL={E2("Volver al negocio", "Back to the business")} onAtras={p.volver} />
      <div className="lf-dosc"><div className="lf-izq">
        {p.flash ? <AvisoLf tono="ok" t={p.flash} /> : null}{p.error ? <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} /> : null}
        <CabEstado etq="Plan · estado" dibujo={p.dibujo} sup={`${p.servicio}, ${p.negocio.nombre}`} h1={p.h1} d={p.d} estado={p.estado} color={p.color} />
        {p.franja}
        {p.pasos.length ? <PasosLf l={E2("Cómo va", "Progress")} pasos={p.pasos.map((x) => x.label)} horas={p.pasos.map((x) => x.time)} ya={ahora < 0 ? p.pasos.length - 1 : ahora} avance={ahora < 0 ? 1 : 0.5} /> : null}
        {p.grande ? <div className="sl-hace"><button type="button" className="lc-gde" onClick={p.grande.al}>{p.grande.t}</button></div> : null}
        {p.visitas.length ? <section><h2>{E2("Próximas visitas", "Upcoming visits")}</h2><div className="lf-gru">{p.visitas.map((v) => <FilaLf key={v.id} i="cal" t={v.t} d={v.d} {...(v.ver ? { onClick: v.ver } : {})} />)}</div></section> : null}
        {p.fijo ? <p data-pieza="plan-fijo-dia" className="lf-leg">{p.fijo}</p> : null}
        {cx?.abierto ? <SeguroHoja es={es} pieza="cancelar-plan" t={E2("¿Cancelar el plan?", "Cancel the plan?")} d={cx.d} no={E2("No, mantenerlo", "No, keep it")} si={E2("Sí, cancelar", "Yes, cancel")} ocupado={p.ocupado} alNo={() => cx.onAbre(false)} alSi={cx.al} /> : null}
        <div className="lf-gru sl-filas">{p.acciones.map((a) => <FilaLf key={a.t} i={a.i} t={a.t} d={a.d} onClick={a.al} off={p.ocupado} />)}<FilaLf i="msj" t={E2("Mensaje", "Message")} d={p.negocio.nombre} href={`/cuenta/mensajes/${p.negocio.id}`} /><FilaLf i="ayu" t={E2("Ayuda", "Help")} href="/ayuda" />{cx && !cx.abierto ? <FilaLf i="x" t={cx.abre} onClick={() => cx.onAbre(true)} /> : null}</div>
        {p.incluye.length ? <section><h2>{E2("Incluye", "Includes")}</h2><ul className="pd-como sl-ul">{p.incluye.map((t) => <li key={t}>{t}</li>)}</ul></section> : null}
        <p className="lf-leg">{E2("Si algo necesita más tiempo o piezas, te piden tu OK antes.", "If something needs more time or parts, they ask your OK first.")} {E2("Si llegan y no hay nadie, esa visita se repone una vez al mes sin costo. La siguiente cuenta como hecha.", "If they arrive and nobody is home, that visit is made up once a month at no cost. The next one counts as done.")} {E2("Lo que pase de lo incluido se cotiza aparte y solo se hace con tu OK.", "Anything beyond what is included is quoted separately and only done with your OK.")}</p>
      </div>
      <aside className="lf-lado"><h2>{E2("Cómo se cobra", "How you are charged")}</h2>{p.cobro ? <p data-pieza="plan-cobro"><b>{p.cobro}</b></p> : null}{p.cobroD ? <p className="lc-gris">{p.cobroD.replace(" ·· ", " ")}</p> : null}{p.cobros.map((c) => <Kv key={c.id} k={c.dev ? <>{c.k}<small className="lc-gris"> {c.dev}</small></> : c.k} v={c.v} />)}
        <section className="sl-otro"><h2>{E2("Tu plan", "Your plan")}</h2><DatosL L={p.datos.map(([k, v]) => [k, mayu(comas(v))])} /></section></aside></div>
    </div>
    {pg ? <Hoja data-pieza="plan-dos-caminos" t={E2("Ya pagaste este mes", "You already paid for this month")} cerrarL={E2("No, mantenerla", "No, keep it")} onCerrar={pg.cerrar} pie={<div className="sl-hace"><button type="button" className="lc-gde" onClick={pg.cita}>{E2("Cambiar de día", "Change the day")}</button><button type="button" className="lc-b2" disabled={p.ocupado} onClick={pg.alMes}>{pg.mes}</button><button type="button" className="lc-b2" onClick={pg.cerrar}>{E2("No, mantenerla", "No, keep it")}</button></div>}><p>{pg.d}</p></Hoja> : null}
    {p.hojas}</div>
  );
}
