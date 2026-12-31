"use client";
/* 30 dic (LV, MF) · «¿Dónde buscas?» de la app nueva (interruptor cliente.limpio). Solo pinta: lo que se elige, se mide y se guarda lo hace useSelectorCiudad (CiudadSelector.tsx),
   el mismo de la ventana de siempre. En el teléfono y la tableta es una hoja; en la computadora, la ventana centrada. */
import "@tolatino/ui/limpio-ciudad.css";
import { Hoja, Ic, Tesela } from "@tolatino/ui/limpio-cliente";
import { useState } from "react";
import { useSelectorCiudad, type PropsSelector } from "../CiudadSelector";

const comas = (s: string) => s.replace(/\s*·\s*/g, ", ");
/* Las direcciones guardadas llegan en mayúsculas: se leen como nombre propio. */
const nombre = (s: string) => comas(s.replace(/\p{L}+/gu, (w) => (w.length < 2 ? w : w.charAt(0) + w.slice(1).toLowerCase())));
const Punto = ({ si }: { si: boolean }) => <span className="lc-punto" data-si={si ? "" : undefined} aria-hidden="true" />;

export function CiudadNueva(props: PropsSelector) {
  const { modo, onClose } = props;
  const [ancho] = useState(() => (typeof window === "undefined" ? 353 : Math.min(window.innerWidth - 40, window.innerWidth >= 1024 ? 480 : 560)));
  const s = useSelectorCiudad({ ...props, ancho });
  if (!s.cargado) return <div data-lc="" className="lc-velo" role="presentation" onClick={onClose} />;
  const { irA, hoja, es, E2, d, dr, set, city, on, nombreZ, L, head, q, setQ, qRows, gps, gpsV, pedirGps, misDirs, base, cities, foot, view, setView,
    askV, setAskV, askPh, setAskPh, askDone, setAskDone, ask, askSug, askDis, enviar, quitar, widen, mios, error, my, irMiCiudad, entrarDirs } = s;
  const preguntar = view === "ask", volver = () => { setView("main"); setAskDone(null); };
  const zonas = [...city.zonas].sort((a, b) => Number(b.centro) - Number(a.centro)), zona = zonas.find((z) => on && dr.z === z.id) ?? (on && dr.z === "centro" ? zonas.find((z) => z.centro) : undefined);
  const abiertas = cities.filter((c) => c.abierta), proximas = cities.filter((c) => !c.abierta);
  const lado = base.tiles.length ? 256 * (base.scale ?? 1) : 0;
  const ciudad = (c: (typeof cities)[number]) => (
    <button key={c.id} type="button" className="lc-fila" aria-pressed={c.sel} onClick={c.onClick}><span><b>{c.t}</b><small>{c.sf}</small></span><Punto si={c.sel} /></button>);
  const pie = (
    <div className="lc-cipie">
      {error && (!preguntar || askDone) ? <p role="alert" className="lc-mal">{error}</p> : null}
      <button type="button" className="lc-gde" disabled={foot.dis} onClick={foot.onClick}>{preguntar ? comas(foot.l) : comas(foot.l).replace(/^Listo, /, "Ver ").replace(/^Done, /, "See ").replace(/ (a|within) \d+ mi$/, "")}</button>
      {foot.reset ? <button type="button" className="lc-lnk lc-reset" onClick={foot.onReset}>{comas(L.reset)}</button> : null}
    </div>);

  return (
    <>
      <Hoja t={head.t} cerrarL={E2("Cerrar", "Close")} onCerrar={onClose} atras={preguntar ? volver : undefined} atrasL={L.back} pie={pie} data-screen-label={modo === "pop" ? "APP-CIUDAD · desktop" : "APP-CIUDAD · móvil"} data-ciudad="">
        {!preguntar ? (<>
          <p className="lc-oculto">{head.s}</p>
          <div className="lc-cib"><Ic n="lupa" s={20} /><input data-foco="caja" value={q} onChange={(e) => setQ(e.target.value)} placeholder={E2("Dirección, barrio, ciudad o ZIP", "Address, neighborhood, city or ZIP")} autoComplete="off" aria-label={L.qPh} />
            {q ? <button type="button" className="lc-red" aria-label={E2("Borrar", "Clear")} onClick={() => setQ("")}><Ic n="x" s={18} /></button> : null}</div>
          {q ? <div data-resultados="">{qRows.map((r, i) => (
            <button key={i} type="button" className="lc-fila" onClick={r.onClick}><span className="lc-cir"><Ic n={r.icon === "plus" ? "mas" : r.icon === "building" ? "tienda" : "pin"} /></span><span><b>{r.t}</b><small>{r.mf}</small></span><Ic n="sig" s={20} /></button>))}</div> : (<>
            <h3>{L.desde}</h3>
            <button type="button" className="lc-fila" data-gps={gps} aria-pressed={gpsV.on} onClick={pedirGps}>
              <span className="lc-ico" data-busca={gps === "loc" ? "" : undefined}><Ic n="giro" /></span><span><b>{gps === "loc" ? gpsV.t : E2("Tu ubicación", "Your location")}</b><small aria-live="polite">{gps === "idle" || gps === "loc" ? E2("La toma tu teléfono", "Your phone finds it") : comas(gpsV.s)}</small></span><Punto si={gpsV.on} /></button>
            {on ? misDirs.map((x) => { const si = dr.z === x.k; return (
              <button key={x.k} type="button" className="lc-fila" aria-pressed={si} onClick={() => set({ z: x.k, g: null })}>
                <span className="lc-ico"><Ic n={x.label === "trabajo" ? "mal" : x.label === "casa" ? "casa" : "pin"} /></span><span><b>{s.ctrName(x.k)}</b><small>{nombre(x.s)}</small></span><Punto si={si} /></button>); }) : null}
            {!d.sesion && on ? <button type="button" className="lc-fila lc-entra" onClick={entrarDirs}><span className="lc-ico"><Ic n="casa" /></span><span><b>{L.loginAddr}</b></span><Ic n="sig" s={20} /></button> : null}
            {on ? (<>
              <h3>{L.barrios}</h3>
              <div className="lc-opps">{zonas.map((z) => <button key={z.id} type="button" className="lc-opp" aria-pressed={zona?.id === z.id} onClick={() => set({ z: z.centro ? "centro" : z.id, g: null })}>{comas(nombreZ(z)).replace(/^Centro de .+/, "Centro")}</button>)}</div>
              {zona ? <p className="lc-gris lc-calle">{comas(es ? zona.calleEs : zona.calleEn)}</p> : null}
              <h3>{L.distancia}</h3>
              <div className="lc-props">{base.radii.map((r) => <button key={r.label} type="button" aria-pressed={r.on} onClick={r.onClick}>{r.label}</button>)}</div>
              <p className="lc-gris lc-baj" aria-live="polite" data-conteo="">{base.count ? `${comas(base.count)}. ` : ""}{base.towns?.replace(/^Incluye /, "Entran ")}{base.note ? ` ${base.note}` : ""}</p>
              <div className="lc-mapar" role="img" aria-label={E2(`Mapa de ${base.radius} alrededor de ${s.ctrName(dr.z)}`, `Map of ${base.radius} around ${s.ctrName(dr.z)}`)}>
                {base.tiles.map((t) => (
                  <Tesela key={t.src} src={t.src} lado={lado} style={{ left: `calc(50% + ${t.left}px)`, top: `calc(50% + ${t.top}px)` }} />))}
                <i className="lc-aro" style={{ width: base.circle, height: base.circle }} />
                {base.dots.map((p, i) => <i key={i} className="lc-dot" style={{ left: `calc(50% + ${p.x}px)`, top: `calc(50% + ${p.y}px)`, background: p.color }} />)}
                <i className="lc-yo" />
              </div>
              <p className="lc-gris lc-baj">{L.casaNote}</p>
            </>) : <p className="lc-gris lc-baj">{L.sinNegocios}</p>}
            {abiertas.length ? <><h3>{L.yaEn}</h3>{abiertas.map(ciudad)}</> : null}
            {proximas.length ? <><h3>{L.prox}</h3>{proximas.map((c) => <button key={c.id} type="button" className="lc-fila" data-proxima={c.id} onClick={() => irA(c.id)}><span><b>{c.t}</b><small>{c.sf}</small></span><span className="lc-b2">{E2("Pedir", "Request")}</span></button>)}</> : null}
            <button type="button" className="lc-fila lc-pide" onClick={() => { setView("ask"); setAskDone(null); }}><span className="lc-cir"><Ic n="camp" /></span><span><b>{L.askRow}</b><small>{L.todoPais}</small></span><Ic n="sig" s={20} /></button>
            <p className="lc-gris lc-mia">{my.s}{my.a ? <button type="button" className="lc-lnk" onClick={irMiCiudad}>{my.a}</button> : null}</p>
          </>)}
        </>) : (<>
          {!askDone ? (
            <form className="lc-pedir" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
              <p className="lc-gris">{head.s}</p>
              <label><b>{L.dondeEstas}</b><input className="lc-ccampo" value={askV} onChange={(e) => setAskV(e.target.value)} placeholder={L.askPh} autoComplete="off" aria-label={L.dondeEstas} maxLength={60} /></label>
              {ask.hasSug ? <div className="lc-opps">{askSug.map((x) => <button key={x} type="button" className="lc-opp" onClick={() => setAskV(x)}>{x}</button>)}</div> : null}
              {ask.near ? <div className="lc-cerca"><p>{ask.nearT}</p><button type="button" className="lc-b2" onClick={widen}>{E2(`Ampliar a ${ask.widen} mi`, `Widen to ${ask.widen} mi`)}</button></div> : null}
              {!d.sesion ? <label><b>{L.askPhone2}</b><span className="lc-tel"><span>+1</span><input data-foco="caja" value={askPh} onChange={(e) => setAskPh(e.target.value)} placeholder="(570) 555-0142" inputMode="tel" autoComplete="tel" aria-label={L.askPhone2} maxLength={20} /></span></label>
                : <p>{ask.userT}</p>}
              {error ? <p role="alert" className="lc-mal">{error}</p> : null}
              <p className="lc-gris">{L.askWhy}</p>
              <button type="submit" hidden disabled={askDis} />
            </form>
          ) : <div className="lc-listo" role="status"><span className="lc-ok"><Ic n="ok" s={30} /></span><h2>{ask.doneT}</h2><p className="lc-gris">{ask.doneS}</p></div>}
          {mios.length ? <><h3>{L.yaPediste}</h3>{mios.map((x) => (
            <div key={x.id} className="lc-fila" data-pedido={x.id}><span className="lc-cir"><Ic n="camp" /></span><span><b>{x.t}</b></span><button type="button" className="lc-b2" onClick={() => quitar(x.id)}>{L.remove}</button></div>))}</> : null}
        </>)}
      </Hoja>
      {hoja}
    </>
  );
}
