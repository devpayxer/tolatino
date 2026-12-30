"use client";
/* 30 dic (LV, MF) · La ciudad que todavía no abre, en la app nueva (interruptor cliente.limpio). Solo pinta: las cifras, los textos y lo que hace cada botón salen de
   usePronto (../CiudadPronto.tsx), lo mismo que la pantalla de siempre. */
import "@tolatino/ui/limpio-ciudad.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import type { ReactNode } from "react";
import { usePronto, type PropsPronto } from "../CiudadPronto";

export function ProntoNuevo({ arte, ...props }: PropsPronto & { arte?: ReactNode }) {
  const { soon, toast } = usePronto(props), f = soon.frase, lado = 256 * soon.map.scale;
  return (
    <div data-lc="" data-screen-label="APP-CIUDAD-PRONTO" className="lc-pr">
      <div className="lc-prcab">
        {arte}
        <span className="lc-prtag">{f.tag}</span>
        <h1>{soon.title}</h1>
        <p className="lc-prsobre">{f.sobre}</p>
        <p className="lc-gris">{soon.body}</p>
      </div>
      <div className="lc-prdat">
        <div className="lc-mapar" style={{ height: soon.mapHeight }} role="img" aria-label={f.mapa}>
          {soon.map.tiles.map((t) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={t.src} src={t.src} alt="" width={lado} height={lado} decoding="async" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} style={{ left: `calc(50% + ${t.left}px)`, top: `calc(50% + ${t.top}px)`, width: lado, height: lado }} />))}
          <i className="lc-aro" style={{ width: soon.map.circle, height: soon.map.circle }} />
          <i className="lc-yo" />
        </div>
        <div className="lc-prlisto"><b>{soon.ready.title}</b><span role="progressbar" aria-label={soon.ready.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={parseInt(soon.ready.pct, 10)}><i style={{ width: soon.ready.pct }} /></span></div>
        <dl className="lc-prcif">{soon.stats.map((s, i) => <div key={s.label}><dt>{f.stats[i]}</dt><dd>{s.value}</dd></div>)}</dl>
      </div>
      <div className="lc-pracc">
        <button type="button" className={soon.join.variant === "primary" ? "lc-gde" : "lc-gde lc-gde2"} data-avisame="" onClick={soon.join.onClick}><Ic n="camp" s={20} />{soon.join.label.replace(/\s*·\s*/g, ", ")}</button>
        <button type="button" className="lc-fila" onClick={soon.publish.onClick}><span className="lc-cir"><Ic n="tienda" /></span><span><b>{soon.publish.label}</b></span><Ic n="sig" s={20} /></button>
        <button type="button" className="lc-fila" onClick={soon.recommend.onClick}><span className="lc-cir"><Ic n="gus" /></span><span><b>{soon.recommend.label}</b></span><Ic n="sig" s={20} /></button>
        {soon.meanwhile ? (
          <div className="lc-prmien"><small>{f.mientras}</small><h2>{soon.meanwhile.title}</h2><p>{soon.meanwhile.sub.replace(/\s*·\s*/g, ", ")}</p><button type="button" className="lc-b1" onClick={soon.meanwhile.onClick}>{soon.meanwhile.cta}</button></div>) : null}
        <p className="lc-gris">{soon.foot}</p>
      </div>
      {toast ? <div role="status" className="lc-avi">{toast}</div> : null}
    </div>
  );
}
