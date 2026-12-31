"use client";
/* 30 dic (LV, MG) · Lo que ve quien pidió precio de un pastel, con el dibujo aprobado. Solo pinta lo que le da PedidoPrecio.tsx: el precio, la cuenta, los plazos y qué se puede hacer no viven aquí.
   Como DoorDash y Etsy: el estado arriba, lo que sigue en un botón y lo que se pidió a un lado. */
import { Foto, fotoFondo } from "@tolatino/ui";
import { Hoja, SinFoto } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, FilaLf, Kv, PasosLf } from "@tolatino/ui/limpio-formas";
import { useState, type ReactNode } from "react";
import { diceSinCobro } from "@/lib/como-se-pago";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CuentaMedida, MedidaVista } from "@/lib/medida";
import { MOTIVOS } from "@/lib/medida-comun";
import { plata } from "../../../../limpio/dinero";
import { urlFotoPrivada } from "../../../../n/[id]/encargo";
import { AvisoCorto } from "../../../../venta/[enlace]/limpio/Vista";
import "../../../../venta/[enlace]/limpio/venta.css";
import "../../../limpio/pastel.css";
import { diaLargo, franjaTexto, horaPared } from "@/lib/encargos-comun";
import { alergiaTexto } from "../../../piezas";

/* «sábado 9, 2:00 PM» de una hora de pared «AAAA-MM-DD HH:MM»; con entrega, su franja. */
const dh = (x: string, es: boolean, entrega = false) => `${es ? diaLargo(x.slice(0, 10)).es.split(" de ")[0] : diaLargo(x.slice(0, 10)).en}, ${entrega ? franjaTexto(x.slice(11)) : horaPared(x.slice(11))}`;

export type PedidoLimpioDatos = {
  v: MedidaVista; es: boolean; cuenta: CuentaMedida | null; otras: boolean; ocupado: boolean; cara: string | null; aviso: string | null; dib?: ReactNode;
  yaNo: () => void; otraVez: () => void; editar: () => void; pagar: () => void; escribir: () => void; verOtras: () => void; verNegocio: () => void; volver: () => void;
};

export function PedidoLimpio(p: PedidoLimpioDatos) {
  const { v, es, cuenta } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), n = v.negocio.nombre;
  const nombre = es ? v.nombre.es : v.nombre.en || v.nombre.es;
  const bi = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), [ver, setVer] = useState<string | null>(null);
  const gde = (t: string, on: () => void) => <button type="button" className="lc-gde" disabled={p.ocupado} onClick={on}>{t}</button>;
  const b2 = (t: string, on: () => void) => <button type="button" className="lc-b2" disabled={p.ocupado} onClick={on}>{t}</button>;
  const [pregunta, setPregunta] = useState(false), sinCobro = diceSinCobro(E2);
  const no = <button type="button" className="lc-lnk" onClick={() => setPregunta(true)}>{E2("No, gracias", "No, thanks")}</button>;
  const otras = (principal = false) => (p.otras ? (principal ? gde : b2)(E2("Ver otras reposterías", "See other bakeries"), p.verOtras) : null);

  let pantalla = "PASTEL-ESPERA", h1 = "", texto = "", paso: number | null = null, medio: ReactNode = null;
  if (v.estado === "pidiendo") {
    h1 = E2(`${n} ya tiene tu idea`, `${n} has your idea`); paso = 0;
    texto = E2(`Te avisamos cuando ponga el precio. Si no responde antes del ${dh(v.responde, true)}, se cierra solo y no pagas nada.`, `We’ll let you know when the price is in. If there’s no reply by ${dh(v.responde, false)}, it closes on its own and you pay nothing.`);
    medio = <div className="es-esp"><span className="es-av">{p.cara ? <Foto src={p.cara} alt="" ancho={96} /> : <SinFoto s={24} />}</span><span><b>{n}</b><small>{E2("Ya lo recibió", "They got it")}</small></span><i className="es-gira" aria-hidden="true" /></div>;
  } else if (v.estado === "precio" && v.precio) {
    const pr = v.precio, c = cuenta; pantalla = "PASTEL-PRECIO"; paso = 1;
    h1 = v.lleno ? E2("Ese día se llenó", "That day filled up") : E2(`Te pusieron precio: ${plata(pr.cents)}`, `Your price is in: ${plata(pr.cents)}`);
    texto = v.lleno ? E2(`Escoge otra fecha y tu precio sigue en ${plata(pr.cents)}. Vale hasta el ${dh(pr.vence, true)}.`, `Pick another date and your price stays at ${plata(pr.cents)}. Good until ${dh(pr.vence, false)}.`) : E2(`Vale hasta el ${dh(pr.vence, true)}.`, `Good until ${dh(pr.vence, false)}.`);
    medio = v.lleno ? <div className="es-deci">{gde(E2("Escoger otra fecha", "Pick another date"), p.editar)}{no}</div> : <div className="es-deci">
      <div className="lf-caja"><Kv k={E2("Tu pastel", "Your cake")} v={plata(pr.cents)} />{c ? <><Kv k={E2("Servicio e impuesto", "Service and tax")} v={plata(c.tax + c.cargos.servicio + c.cargos.pequeno)} />{v.modo === "delivery" ? <Kv k="Delivery" v={c.envio ? plata(c.envio) : E2("Gratis", "Free")} /> : null}{c.propina ? <Kv k={E2("Propina", "Tip")} v={plata(c.propina)} /> : null}<Kv total k="Total" v={plata(c.total)} /></> : null}{v.incluye ? <p className="lf-leg es-cita">«{v.incluye}»</p> : null}</div>
      {gde(E2("Aprobar y pagar", "Approve and pay"), p.pagar)}{b2(E2("Pedir un cambio", "Ask for a change"), p.editar)}{no}</div>;
  } else if (v.estado === "vencida" || v.estado === "sin_respuesta") {
    pantalla = "PASTEL-VENCIDO"; const u = v.ultimo;
    if (v.estado === "vencida") { h1 = E2("Este precio ya no vale", "This price is no longer good"); texto = `${u ? E2(`Eran ${plata(u.cents)}, hasta el ${dh(u.vence, true)}. `, `It was ${plata(u.cents)}, good until ${dh(u.vence, false)}. `) : ""}${sinCobro}`; }
    else { h1 = E2("No respondió a tiempo", "They didn’t reply in time"); texto = `${E2("Se cerró solo.", "It closed on its own.")} ${sinCobro}${v.idea ? E2(" Tu idea sigue guardada.", " Your idea is still saved.") : ""}`; }
    medio = <div className="es-deci">{gde(E2("Pedir precio otra vez", "Ask for a price again"), p.otraVez)}{otras()}</div>;
  } else if (v.estado === "no_puede") {
    const m = MOTIVOS.find((x) => x.k === v.motivo) ?? MOTIVOS[0]!;
    pantalla = "PASTEL-NO"; h1 = E2("No pueden hacerlo", "They can’t make it"); texto = `${v.mensaje ? `«${v.mensaje}»` : `${(es ? m.t(n).es : m.t(n).en || m.t(n).es).replace(/\.$/, "")}.`} ${sinCobro}`;
    medio = <div className="es-deci">{gde(E2("Cambiar algo y pedir otra vez", "Change something and ask again"), p.editar)}{otras()}</div>;
  } else {
    const cerrada = v.estado === "cerrada"; pantalla = "PASTEL-CERRADO";
    h1 = cerrada ? E2("To’Latino cerró este pedido", "To’Latino closed this request") : E2("Ya no lo pediste", "You removed this request"); texto = `${cerrada && v.cerrada ? `${v.cerrada.replace(/\.$/, "")}. ` : ""}${sinCobro}`;
    medio = <div className="es-deci">{cerrada ? otras(true) ?? gde(E2("Ver el negocio", "See the business"), p.verNegocio) : <>{gde(E2("Pedir precio otra vez", "Ask for a price again"), p.otraVez)}{otras()}</>}</div>;
  }
  const alergia = alergiaTexto(v, es);
  return (
    <div data-lc="" data-pantalla={pantalla} className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t={E2("Tu pastel", "Your cake")} atrasL={E2("Volver", "Back")} onAtras={p.volver} />
      <div className="lf-dosc">
        <div className="lf-izq">
          <div className="es-cotc"><span className="es-dib">{p.dib}</span><div><small>{E2(`${nombre}, ${v.porciones} porciones`, `${nombre}, ${v.porciones} servings`)}</small><h2>{h1}</h2><p>{texto}</p></div></div>
          {paso == null ? null : <PasosLf l={E2("Cómo va", "Progress")} pasos={[E2("Pediste", "You asked"), E2("Te ponen precio", "They price it"), E2("Pagas", "You pay")]} ya={paso} avance={0.5} />}
          {alergia && v.estado === "precio" ? <AvisoLf tono="av" data-pastel-alergia="" t={E2(`Marcaste una alergia: ${alergia.toLowerCase()}`, `You marked an allergy: ${alergia.toLowerCase()}`)} d={E2("Ninguna cocina puede garantizar cero contacto con un alérgeno. Si tu alergia es grave, llama antes de pedir.", "No kitchen can guarantee zero contact with an allergen. If your allergy is severe, call before ordering.")} /> : null}
          {medio}
          <div className="lf-acc"><FilaLf i="msj" t={E2("Escribir al negocio", "Message the business")} onClick={p.escribir} />{v.estado === "retirada" ? null : <FilaLf i="ayu" t={E2("Ayuda", "Help")} href="/ayuda" />}{v.estado === "pidiendo" ? <FilaLf i="x" t={E2("Ya no lo quiero", "I no longer want it")} d={E2("Es gratis", "It’s free")} off={p.ocupado} onClick={p.yaNo} /> : null}</div>
        </div>
        <aside className="lf-lado">
          <h2>{E2("Lo que pediste", "What you asked for")}</h2>
          {v.fotoIds.length ? <div className="es-fots1">{v.fotoIds.map((f) => <button key={f} type="button" aria-label={E2("Ver la foto", "View the photo")} style={{ backgroundImage: fotoFondo(urlFotoPrivada(f), 240) }} onClick={() => setVer(f)} />)}</div> : null}
          <div className="es-lkv">{([[E2("Porciones", "Servings"), String(v.porciones)], v.sabor ? [E2("Sabor", "Flavor"), bi(v.sabor)] : null, v.relleno ? [E2("Relleno", "Filling"), bi(v.relleno)] : null, alergia ? [E2("Alergia", "Allergy"), alergia] : null, [E2("Para", "For"), dh(v.para, es, v.modo === "delivery").replace(/^./, (x) => x.toUpperCase())], [E2("Cómo", "How"), v.modo === "delivery" ? "Delivery" : E2("Recoger", "Pickup")]] as ([string, string] | null)[]).filter((x): x is [string, string] => !!x).map(([a, b]) => <Kv key={a} k={a} v={b} />)}</div>
          {v.idea ? <p className="lf-leg">{v.idea}</p> : null}
        </aside>
      </div>
    </div>
      {ver ? <Hoja t={E2("Tu foto", "Your photo")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setVer(null)}><div className="es-pgr"><Foto src={urlFotoPrivada(ver)} alt="" ancho={800} /></div></Hoja> : null}
      {pregunta ? <Hoja t={E2("¿Decirles que no?", "Tell them no?")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setPregunta(false)}><p>{E2("No se cobra nada.", "Nothing is charged.")}</p><div className="es-deci"><button type="button" className="lc-gde" disabled={p.ocupado} onClick={() => { setPregunta(false); p.yaNo(); }}>{E2("Sí, decir que no", "Yes, say no")}</button><button type="button" className="lc-b2" onClick={() => setPregunta(false)}>{E2("Volver", "Go back")}</button></div></Hoja> : null}
      <AvisoCorto msg={p.aviso} /></div>);
}
