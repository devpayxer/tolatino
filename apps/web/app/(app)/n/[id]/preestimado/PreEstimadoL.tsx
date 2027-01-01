"use client";
/* 30 dic (MG) · El pre-estimado con fotos en el diseño nuevo (cliente.limpio): tu carro o tu casa, qué pasa, las fotos y para cuándo. Como Thumbtack (fotos y preguntas cortas antes de un precio) y
   Housecall Pro (gratis, sin compromiso). Solo pinta: lo que falta y lo que se envía salen de usePreEstimado. */
import { volverA } from "@/lib/volver-atras";
import { useState } from "react";
import { AvisoLf } from "@tolatino/ui/limpio-formas";
import { Flujo, NotaL, QueEs, Tramo } from "../limpio/Flujo";
import { FotosL } from "../limpio/FotosL";
import { LugarL } from "../limpio/LugarL";
import { AreaL, corto, DatoL, FotosTr, GratisL, PilsL, UnaL } from "../limpio/Pide";
import { PreguntasL } from "../limpio/PreguntasL";
import { HojaCasaL, HojaVehiculoL } from "../limpio/ServOficios";
import { zonaCarro } from "../visita/acciones";
import { LIGHTS, usePreEstimado, type PropsPreEstimado } from "./PreEstimado";

export function PreEstimadoL(p: PropsPreEstimado) {
  const v = usePreEstimado(p), { op, s, es, E2, nm, auto, P, pide } = v, pant = auto ? "APP-NEG-AUTO-PREEST" : "APP-NEG-HOGAR-PREEST", T = E2("Precio con fotos", "Price from photos"), [toco, setToco] = useState(false);
  const que = <><QueEs foto={s.foto} t={op.negocio.nombre} neg={nm(s.name)} ic={auto ? "carro" : "casa"} /></>;
  const izq = <>{que}
    {v.vehM !== "no" ? <Tramo t={auto ? E2("Tu carro", "Your car") : E2("Tu casa", "Your home")}><DatoL es={es} auto={auto} veh={v.vehU ?? null} casa={v.v.casa} cp={v.cp} al={() => v.v.setSheet(auto ? "veh" : "casa")} vacio={auto ? (v.vehM === "opt" ? E2("Agrega tu vehículo, si quieres", "Add your vehicle, if you want") : E2("Agrega tu vehículo", "Add your vehicle")) : E2("Agrega tu casa", "Add your home")} /></Tramo> : null}
    {v.dom ? <LugarL es={es} dirs={v.dirs} valor={v.lugar} onValor={v.setLugar} onEntrar={v.yo ? undefined : v.entrar} zona={{ negocio: op.negocio.nombre, comprobar: (x) => zonaCarro(op.negocio.id, x), onZona: v.setZona }} /> : null}
    {v.tams.length ? <PilsL t={E2("¿De qué tamaño es?", "What size is it?")} L={v.tams.map(({ k, n, t, p: x }) => ({ k, t: x ? `${t}, ${x}` : t, on: v.zSel === n, al: () => v.setZSel(n) }))} /> : null}
    {!auto ? <PilsL t={E2("¿Dónde es?", "Where is it?")} L={v.areas.map(([k, t]) => ({ k, t, on: v.area === k, al: () => v.setArea(v.area === k ? null : k) }))} /> : v.luzM ? <PilsL t={E2("¿Qué luces tiene encendidas?", "Which warning lights are on?")} op es={es} L={LIGHTS(es).map(([k, t]) => ({ k, t, on: v.luces.includes(k), al: () => v.setLuces(v.luces.includes(k) ? v.luces.filter((z) => z !== k) : [...v.luces, k]) }))} /> : null}
    <AreaL es={es} tope={400} l={auto && !v.luzM ? E2("¿Qué necesitas?", "What do you need?") : E2("¿Qué pasa?", "What is going on?")} value={v.nota} onCambio={v.setNota} ph={auto ? (v.luzM ? E2("Suena al frenar, más en la mañana", "It squeals when braking, worse in the morning") : E2("Cambiar pastillas y discos de adelante", "Replace front pads and rotors")) : E2("Gotea debajo del fregadero", "It leaks under the sink")} />
    {auto ? <NotaL l={E2("Código del escáner", "Scanner code")} es={es} tope={20} value={v.code} onCambio={(x) => v.setCode(x.toUpperCase().replace(/[^A-Z0-9 ,]/g, "").slice(0, 20))} ph="P0420" /> : v.equipo ? <div className="lf-dosi"><NotaL l={E2("Marca del equipo", "Equipment brand")} es={es} tope={40} value={v.marca} onCambio={v.setMarca} ph="Rheem" /><NotaL l={E2("Años que tiene", "How old it is")} es={es} tope={20} value={v.edad} onCambio={v.setEdad} ph="9" /></div> : null}
    {v.fotosM !== "no" ? <FotosTr es={es} req={v.fotosM !== "opt"} pie={auto ? E2("Que no se vea la placa.", "Make sure the plate is not visible.") : E2("Una de lejos y una de cerca ayudan más.", "One from afar and one up close help most.")}>
      {v.yo ? <FotosL es={es} fotos={v.fotos} max={6} subiendo={v.subiendo} subir={v.subir} quitar={(id) => v.setFotos((L) => L.filter((z) => z.id !== id))} /> : <button type="button" className="lc-b2" onClick={v.entrar}>{E2("Entra para agregar fotos", "Sign in to add photos")}</button>}</FotosTr> : null}
    {!auto && pide?.aviso ? <AvisoLf data-pieza="aviso-servicio" t={nm(pide.aviso)} /> : null}
    {P && (P.ask.seguro || P.preguntas.length || P.aviso) ? <><PreguntasL es={es} pide={{ ...P, aviso: undefined }} resp={v.rps} setResp={v.setRps} seguro={v.seguro} setSeguro={v.setSeguro} />{P.aviso ? <AvisoLf data-pieza="aviso-servicio" t={nm(P.aviso)} /> : null}</> : null}
    <Tramo t={E2("¿Para cuándo?", "When do you need it?")}><UnaL l={E2("¿Para cuándo?", "When do you need it?")} L={v.WHEN.map(([k, t, d]) => ({ k, t, d: k === "nada" ? d : undefined, on: toco && v.cuando === k, al: () => { setToco(true); v.setCuando(k); } }))} /></Tramo></>;
  const como = <GratisL es={es} pasos={[E2(`Contesta en unas ${v.resp}, en horario de trabajo`, `They reply in about ${v.resp}, during work hours`), E2("Te da un precio, de cuánto a cuánto", "You get a price range"), E2("Si te gusta, reservas. Vale 7 días", "If you like it, you book. Good for 7 days")]}
    leg={E2("Es un rango, no el precio final: con fotos no se ve todo. Nada se hace ni se cobra sin tu OK.", "It is a range, not the final price: photos do not show everything. Nothing is done or charged without your OK.")} />;
  return <Flujo media es={es} pantalla={pant} etiqueta={pant} barraEtiqueta="Pre-estimado · barra" titulo={T} volver={() => volverA(v.router, `/n/${op.negocio.id}?tab=svc`)} error={v.error} izq={izq} lado={como}
    barra={{ cta: v.ocupado ? E2("Enviando…", "Sending…") : E2("Pedir el precio", "Ask for the price"), al: () => void v.enviar(), off: v.miss.length > 0 || !toco || v.ocupado, falta: v.miss.length ? corto(v.miss[0]) : toco ? null : E2("Escoge para cuándo", "Choose when") }}
    capas={<><HojaVehiculoL v={v.v} vin={v.pideVin} /><HojaCasaL v={v.v} /></>} />;
}
