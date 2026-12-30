"use client";
/* 30 dic (MG) · El pre-estimado con fotos en el diseño nuevo (cliente.limpio): tu carro o tu casa, qué pasa, las fotos y para cuándo. Como Thumbtack (fotos y preguntas cortas antes de un precio) y
   Housecall Pro (gratis, sin compromiso). Solo pinta: lo que falta y lo que se envía salen de usePreEstimado. */
import { AvisoLf, CampoLf, OpcionLf } from "@tolatino/ui/limpio-formas";
import { Flujo, QueEs, Tramo } from "../limpio/Flujo";
import { FotosL } from "../limpio/FotosL";
import { LugarL } from "../limpio/LugarL";
import { DatoL, PilsL, useEtiqueta } from "../limpio/Pide";
import { PreguntasL } from "../limpio/PreguntasL";
import { HojaCasaL, HojaVehiculoL } from "../limpio/ServOficios";
import { zonaCarro } from "../visita/acciones";
import { LIGHTS, usePreEstimado, type PropsPreEstimado } from "./PreEstimado";

export function PreEstimadoL(p: PropsPreEstimado) {
  const v = usePreEstimado(p), { op, s, es, E2, nm, auto, P, pide } = v, pant = auto ? "APP-NEG-AUTO-PREEST" : "APP-NEG-HOGAR-PREEST", T = E2("Pre-estimado con fotos", "Pre-estimate from photos");
  const que = <><QueEs foto={s.foto} t={nm(s.name)} d={op.negocio.nombre} ic={auto ? "carro" : "casa"} /><p className="lcf-hor">{E2("Gratis, no te compromete", "Free, no commitment")}</p></>;
  const izq = <>{que}
    {v.vehM !== "no" ? <Tramo t={auto ? E2("Tu vehículo", "Your vehicle") : E2("Tu casa", "Your home")} d={!v.dato && v.vehM !== "opt" ? E2("Obligatorio", "Required") : undefined}><DatoL es={es} auto={auto} veh={v.vehU ?? null} casa={v.v.casa} cp={v.cp} al={() => v.v.setSheet(auto ? "veh" : "casa")} vacio={auto ? (v.vehM === "opt" ? E2("Agrega tu vehículo, si quieres", "Add your vehicle, if you want") : E2("Agrega tu vehículo", "Add your vehicle")) : E2("Agrega tu casa", "Add your home")} /></Tramo> : null}
    {v.dom ? <LugarL es={es} dirs={v.dirs} valor={v.lugar} onValor={v.setLugar} onEntrar={v.yo ? undefined : v.entrar} zona={{ negocio: op.negocio.nombre, comprobar: (x) => zonaCarro(op.negocio.id, x), onZona: v.setZona }} /> : null}
    {v.tams.length ? <Tramo><PilsL t={E2("Tamaño de tu carro", "Your car size")} L={v.tams.map(({ k, n, t, p: x }) => ({ k, t: x ? `${t}, ${x}` : t, on: v.zSel === n, al: () => v.setZSel(n) }))} /></Tramo> : null}
    <Tramo t={auto ? (v.luzM ? E2("¿Qué le pasa?", "What is wrong?") : E2("¿Qué necesitas?", "What do you need?")) : E2("¿Qué pasa?", "What is going on?")} d={E2("Mientras más detalle, más cerrado el rango.", "The more detail, the tighter the range.")}>
      {auto ? (v.luzM ? <PilsL t={E2("Luces encendidas", "Warning lights on")} L={LIGHTS(es).map(([k, t]) => ({ k, t, on: v.luces.includes(k), al: () => v.setLuces(v.luces.includes(k) ? v.luces.filter((z) => z !== k) : [...v.luces, k]) }))} /> : null) : <PilsL t={E2("¿Dónde es?", "Where is it?")} L={v.areas.map(([k, t]) => ({ k, t, on: v.area === k, al: () => v.setArea(v.area === k ? null : k) }))} />}
      <CampoLf area l={auto ? E2("Qué le pasa", "What is wrong") : E2("Qué pasa", "What is going on")} value={v.nota} onChange={(e) => v.setNota(e.target.value.slice(0, 400))} ayuda={`${v.nota.length}/400`} placeholder={auto ? E2("Ej.: chilla al frenar desde hace una semana, más en la mañana…", "E.g. squeals when braking for a week, worse in the morning…") : E2("Ej.: desde cuándo pasa, dónde se ve y qué tan seguido…", "E.g. since when, where you see it and how often…")} />
      {auto ? <CampoLf l={E2("Código del escáner, si lo tienes", "Scanner code, if you have it")} value={v.code} onChange={(e) => v.setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9 ,]/g, "").slice(0, 20))} placeholder="P0420" /> : v.equipo ? <div className="lf-dosi"><CampoLf l={E2("Marca del equipo", "Equipment brand")} value={v.marca} onChange={(e) => v.setMarca(e.target.value.slice(0, 40))} placeholder={E2("Si la sabes", "If you know it")} /><CampoLf l={E2("Edad del equipo", "Equipment age")} value={v.edad} onChange={(e) => v.setEdad(e.target.value.slice(0, 20))} placeholder={E2("Ej.: 10 años", "E.g. 10 years")} /></div> : null}</Tramo>
    {v.fotosM !== "no" ? <Tramo t={v.fotosM === "opt" ? E2("Fotos, si quieres", "Photos, if you want") : E2("Fotos", "Photos")} d={<>{auto ? E2("La pieza, la luz del tablero o donde suena.", "The part, the dash light or where the noise is.") : E2("Lo que hay que ver y el lugar completo.", "What needs to be seen and the whole area.")} {v.fotos.length}/6</>}>
      {v.yo ? <FotosL es={es} fotos={v.fotos} max={6} subiendo={v.subiendo} subir={v.subir} quitar={(id) => v.setFotos((L) => L.filter((z) => z.id !== id))} /> : <button type="button" className="lc-b2" onClick={v.entrar}>{E2("Entra para agregar fotos", "Sign in to add photos")}</button>}</Tramo> : null}
    {!auto && pide?.aviso ? <AvisoLf data-pieza="aviso-servicio" t={nm(pide.aviso)} /> : null}
    {P && (P.ask.seguro || P.preguntas.length || P.aviso) ? <Tramo t={E2("Sobre tu servicio", "About your service")}><PreguntasL es={es} pide={{ ...P, aviso: undefined }} resp={v.rps} setResp={v.setRps} seguro={v.seguro} setSeguro={v.setSeguro} />{P.aviso ? <AvisoLf data-pieza="aviso-servicio" t={nm(P.aviso)} /> : null}</Tramo> : null}
    <Tramo t={E2("¿Para cuándo?", "When do you need it?")}><div role="radiogroup" aria-label={E2("¿Para cuándo?", "When do you need it?")}>{v.WHEN.map(([k, t, d]) => <OpcionLf key={k} tipo="radio" nombre="cuando" on={v.cuando === k} onCambio={() => v.setCuando(k)} t={t} d={d} />)}</div></Tramo></>;
  const como = <Tramo t={E2("Cómo funciona", "How it works")}><ol className="lcf-como">{v.como.map((t) => <li key={t}><span>{t}</span></li>)}</ol><p className="lf-leg">{E2("Es un rango, no un precio final: con fotos no se ve todo. Pedirlo es gratis y no te compromete.", "It is a range, not a final price: photos do not show everything. It is free and there is no commitment.")}</p></Tramo>;
  return <Flujo es={es} pantalla={pant} etiqueta={pant} barraEtiqueta="Pre-estimado · barra" titulo={T} sub={`${nm(s.name)}, ${op.negocio.nombre}`} volver={() => v.router.push(`/n/${op.negocio.id}?tab=svc`)} error={v.error} pasos={[{ t: T, c: <>{izq}{como}</> }]} izq={izq} lado={como}
    barra={{ cta: v.ocupado ? E2("Enviando…", "Sending…") : E2("Enviar para pre-estimado", "Send for pre-estimate"), al: () => void v.enviar(), off: v.miss.length > 0 || v.ocupado, falta: v.miss.length ? `${E2("Te falta: ", "Still needed: ")}${v.miss.join(", ")}` : null }}
    capas={<><HojaVehiculoL v={v.v} vin={v.pideVin} /><HojaCasaL v={v.v} /></>} />;
}
