"use client";
/* 30 dic (LV, MG) · Lo que ve quien pidió precio de un pastel, con el dibujo aprobado. Solo pinta lo que le da PedidoPrecio.tsx: el precio, la cuenta, los plazos y qué se puede hacer no viven aquí.
   Como DoorDash y Etsy: el estado arriba, lo que sigue en un botón y lo que se pidió a un lado. */
import { fotoFondo } from "@tolatino/ui";
import { SinFoto } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, FilaLf, Kv, PasosLf } from "@tolatino/ui/limpio-formas";
import type { ReactNode } from "react";
import { diceSinCobro } from "@/lib/como-se-pago";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CuentaMedida, MedidaVista } from "@/lib/medida";
import { MOTIVOS } from "@/lib/medida-comun";
import { conCentavos, plata } from "../../../../limpio/dinero";
import { urlFotoPrivada } from "../../../../n/[id]/encargo";
import { AvisoCorto } from "../../../../venta/[enlace]/limpio/Vista";
import "../../../../venta/[enlace]/limpio/venta.css";
import "../../../limpio/pastel.css";
import { cargosDe } from "../../../cargos";
import { alergiaTexto, detalles, largo } from "../../../piezas";

export type PedidoLimpioDatos = {
  v: MedidaVista; es: boolean; cuenta: CuentaMedida | null; otras: boolean; ocupado: boolean; seguro: boolean; aviso: string | null; dib?: ReactNode;
  setSeguro: (x: boolean) => void; yaNo: () => void; pedirIgual: () => void; editar: () => void; pagar: () => void; escribir: () => void; verOtras: () => void; verNegocio: () => void; volver: () => void;
};

export function PedidoLimpio(p: PedidoLimpioDatos) {
  const { v, es, cuenta } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), n = v.negocio.nombre;
  const nombre = es ? v.nombre.es : v.nombre.en || v.nombre.es;
  const gde = (t: string, on: () => void) => <button type="button" className="lc-gde" disabled={p.ocupado} onClick={on}>{t}</button>;
  const b2 = (t: string, on: () => void) => <button type="button" className="lc-b2" disabled={p.ocupado} onClick={on}>{t}</button>;
  const quitar = (l: string) => p.seguro
    ? <div className="es-seg"><button type="button" className="lc-lnk" disabled={p.ocupado} onClick={p.yaNo}>{E2("Sí, quitarlo", "Yes, remove it")}</button><button type="button" className="lc-lnk" onClick={() => p.setSeguro(false)}>{E2("Dejarlo", "Keep it")}</button></div>
    : <button type="button" className="lc-lnk" onClick={() => p.setSeguro(true)}>{l}</button>;
  const verOtras = p.otras ? b2(E2("Ver otras reposterías", "See other bakeries"), p.verOtras) : null;
  const incluye = v.incluye ? <p className="es-cita">«{v.incluye}»</p> : null;

  let pantalla = "PASTEL-ESPERA", h1 = "", texto = "", paso: number | null = null, medio: ReactNode = null, acciones: ReactNode = null;
  if (v.estado === "pidiendo") {
    h1 = E2(`${n} ya tiene tu idea`, `${n} has your idea`); paso = 0;
    texto = E2(`Te avisamos cuando ponga el precio. Si no responde antes del ${largo(v.responde, true)}, se cierra solo y no pagas nada.`, `We’ll let you know when the price is in. If there’s no reply by ${largo(v.responde, false)}, it closes on its own and you pay nothing.`);
    medio = <div className="es-esp"><span className="es-av"><SinFoto s={24} /></span><span><b>{n}</b><small>{E2("Ya lo recibió", "They got it")}</small></span><i className="es-gira" aria-hidden="true" /></div>;
  } else if (v.estado === "precio" && v.precio) {
    const pr = v.precio; pantalla = "PASTEL-PRECIO"; paso = 1;
    h1 = v.lleno ? E2("Ese día se llenó", "That day filled up") : E2(`Te pusieron precio: ${plata(pr.cents)}`, `Your price is in: ${plata(pr.cents)}`);
    texto = v.lleno ? E2(`Escoge otra fecha y el precio sigue en ${plata(pr.cents)}. Vale hasta el ${largo(pr.vence, true)}.`, `Pick another date and the price stays at ${plata(pr.cents)}. Good until ${largo(pr.vence, false)}.`) : E2(`Vale hasta el ${largo(pr.vence, true)}.`, `Good until ${largo(pr.vence, false)}.`);
    medio = <div className="es-deci">
      <div className="lf-caja">{v.lleno ? null : cuenta ? <>{cargosDe(cuenta, E2, v.modo === "delivery").map(([a, b]) => <Kv key={a} k={a === "Subtotal" ? E2("Tu pastel", "Your cake") : a} v={conCentavos(b)} />)}<Kv total k="Total" v={plata(cuenta.total)} /></> : <Kv total k={E2("Tu pastel", "Your cake")} v={plata(pr.cents)} />}{v.lleno ? <Kv k={E2("Tu pastel", "Your cake")} v={plata(pr.cents)} /> : null}{incluye}</div>
      {v.lleno ? gde(E2("Escoger otra fecha", "Pick another date"), p.editar) : <>{gde(E2("Aprobar y pagar", "Approve and pay"), p.pagar)}{b2(E2("Pedir un cambio", "Ask for a change"), p.editar)}</>}
      {quitar(E2("No, gracias", "No, thanks"))}</div>;
  } else if (v.estado === "vencida" || v.estado === "sin_respuesta") {
    pantalla = "PASTEL-VENCIDO"; const u = v.ultimo;
    if (v.estado === "vencida") { h1 = E2("Este precio ya no vale", "This price is no longer good"); texto = `${u ? E2(`Eran ${plata(u.cents)}, hasta el ${largo(u.vence, true)}. `, `It was ${plata(u.cents)}, good until ${largo(u.vence, false)}. `) : ""}${diceSinCobro(E2)}${v.idea ? E2(" Tu idea sigue guardada.", " Your idea is still saved.") : ""}`; }
    else { h1 = E2(`${n} no respondió a tiempo`, `${n} didn’t reply in time`); texto = `${diceSinCobro(E2)}${v.idea ? E2(" Tu idea sigue guardada.", " Your idea is still saved.") : ""}`; }
    medio = <div className="es-deci">{gde(E2("Pedir precio otra vez", "Ask for a price again"), p.pedirIgual)}{b2(E2("Cambiar algo primero", "Change something first"), p.editar)}{verOtras}</div>;
  } else if (v.estado === "no_puede") {
    const m = MOTIVOS.find((x) => x.k === v.motivo) ?? MOTIVOS[0]!, cambia = E2("Cambiar algo y pedir otra vez", "Change something and ask again");
    pantalla = "PASTEL-NO"; h1 = es ? m.t(n).es : m.t(n).en || m.t(n).es; texto = diceSinCobro(E2);
    medio = <>{v.mensaje ? <AvisoLf t={n} d={v.mensaje} /> : null}<div className="es-deci">{m.otraFecha ? <>{gde(E2("Escoger otra fecha", "Pick another date"), p.editar)}{verOtras}</> : p.otras ? <>{gde(E2("Ver otras reposterías", "See other bakeries"), p.verOtras)}{b2(cambia, p.editar)}</> : gde(cambia, p.editar)}</div></>;
  } else {
    const cerrada = v.estado === "cerrada"; pantalla = "PASTEL-CERRADO";
    h1 = cerrada ? E2("To’Latino cerró este pedido de precio", "To’Latino closed this price request") : E2("Ya no lo pediste", "You removed this request"); texto = diceSinCobro(E2);
    medio = <>{cerrada && v.cerrada ? <AvisoLf t={E2("Motivo", "Reason")} d={v.cerrada} /> : null}<div className="es-deci">{gde(E2("Ver el negocio", "See the business"), p.verNegocio)}{verOtras}</div></>;
  }
  const alergia = alergiaTexto(v, es);
  if (v.estado === "pidiendo") acciones = p.seguro ? <div className="lf-aire">{quitar("")}</div> : <FilaLf i="x" t={E2("Ya no lo quiero", "I no longer want it")} d={E2("Es gratis", "It’s free")} onClick={() => p.setSeguro(true)} />;
  return (
    <div data-lc="" data-pantalla={pantalla} className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t={E2("Tu pastel", "Your cake")} atrasL={E2("Volver", "Back")} onAtras={p.volver} />
      <div className="lf-dosc">
        <div className="lf-izq">
          <div className="es-cotc"><span className="es-dib">{p.dib}</span><div><small>{E2(`${nombre}, ${v.porciones} porciones`, `${nombre}, ${v.porciones} servings`)}</small><h2>{h1}</h2><p>{texto}</p></div></div>
          {paso == null ? null : <PasosLf l={E2("Cómo va", "Progress")} pasos={[E2("Pediste", "You asked"), E2("Te ponen precio", "They price it"), E2("Pagas", "You pay")]} ya={paso} avance={0.5} />}
          {alergia && v.estado === "precio" ? <AvisoLf tono="av" data-pastel-alergia="" t={E2(`Marcaste una alergia: ${alergia.toLowerCase()}`, `You marked an allergy: ${alergia.toLowerCase()}`)} d={E2("Ninguna cocina puede garantizar cero contacto con un alérgeno. Si tu alergia es grave, llama antes de pedir.", "No kitchen can guarantee zero contact with an allergen. If your allergy is severe, call before ordering.")} /> : null}
          {medio}
          <div className="lf-acc">{v.estado === "cerrada" || v.estado === "retirada" ? null : <FilaLf i="msj" t={E2("Escribir al negocio", "Message the business")} onClick={p.escribir} />}{acciones}</div>
        </div>
        <aside className="lf-lado">
          <h2>{E2("Lo que pediste", "What you asked for")}</h2>
          {v.fotoIds.length ? <div className="es-fotos">{v.fotoIds.map((f) => <span key={f} className="es-mini"><span style={{ backgroundImage: fotoFondo(urlFotoPrivada(f), 240) }} /></span>)}</div> : null}
          {detalles(v, E2, es).map(([a, b]) => <Kv key={a} k={a} v={b} />)}
          {v.idea ? <p className="lf-leg">{v.idea}</p> : null}
        </aside>
      </div>
    </div><AvisoCorto msg={p.aviso} /></div>);
}
