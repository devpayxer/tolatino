"use client";
/* 30 dic (LV, MG) · Ayuda con el pedido, con el dibujo aprobado: qué pasó (una lista) y, en la misma página, qué platos, qué quieres y un poco más. Los motivos, lo que se puede pedir y el envío son de Ayuda.tsx. */
import { AvisoLf, BarraLf, CampoLf, CantidadLf, FilaLf, OpcionLf, VacioLf } from "@tolatino/ui/limpio-formas";
import { useId, useState } from "react";
import type { ItemAyuda, Motivo, Quiere } from "@/lib/ayuda";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { PedidoVista } from "@/lib/pedir";
import { verAviso } from "@/lib/ver-aviso";
import { conCentavos, sinPuntos } from "../../../limpio/dinero";
import { Foto } from "../../../n/[id]/encargo";
import "./ayuda.css";

export type DatosAyuda = { p: PedidoVista; es: boolean; puede: boolean; delivery: boolean; step: string; keys: Motivo[]; R: Record<Motivo, [string, string, string]>; k: Motivo | null; elegir: (k: Motivo) => void; lineas: ItemAyuda[]; sel: Record<string, number>; setSel: (s: Record<string, number>) => void; porPlato: boolean;
  opciones: [Quiere, string, string][]; quiere: Quiere; setQuiere: (q: Quiere) => void; txt: string; setTxt: (t: string) => void; conSuFoto: boolean; foto: string; setFoto: (x: string) => void; setSubiendo: (x: boolean) => void; error: string; listo: boolean; enviando: boolean; plazo: string; enviar: () => void; volver: () => void; ve: (href: string) => void };
export function AyudaNueva(a: DatosAyuda) {
  const { p, es, k, sel } = a, E2 = (x: string, y: string) => dosIdiomas(es, x, y), id = useId(), n = p.negocio.nombre, [toco, setToco] = useState(false), sin = a.opciones.length > 0 && !toco; // hasta que la persona diga qué quiere, no se envía
  const boton = k && a.puede ? <button type="button" className="lc-gde" disabled={!a.listo || sin} onClick={a.enviar}>{a.enviando ? E2("Enviando…", "Sending…") : E2("Enviar", "Send")}</button> : null;
  if (!a.puede && p.status === "done") return <div data-lc="" data-pantalla="APP-NEG-PEDIDO-AYUDA" className="lf-raiz"><div className="lf-pag lf-estrecha"><BarraLf t={E2("Ayuda con el pedido", "Order help")} atrasL={E2("Volver", "Back")} onAtras={a.volver} />
    <VacioLf t={E2("Ya pasaron más de 7 días", "More than 7 days have passed")} d={E2("Para este pedido, escríbele al negocio o a nuestro equipo.", "For this order, message the business or our team.")}><button type="button" className="lc-gde" onClick={() => a.ve(`/cuenta/mensajes/${p.negocio.id}?op=${encodeURIComponent(p.numero)}`)}>{E2("Escribir al negocio", "Message the business")}</button><button type="button" className="lc-b2" onClick={() => a.ve("/soporte")}>{E2("Ayuda de To'Latino", "To'Latino help")}</button></VacioLf></div></div>;
  return (
    <div data-lc="" data-pantalla="APP-NEG-PEDIDO-AYUDA" className="lf-raiz"><div className="lf-pag lf-estrecha"><BarraLf t={E2("Ayuda con el pedido", "Order help")} atrasL={E2("Volver", "Back")} onAtras={a.volver} />
      <h2 className="lf-gran">{k ? a.R[k][1] : a.puede ? E2("¿Qué pasó?", "What happened?") : E2("Todavía no", "Not yet")}</h2>
      {!k ? <p className="lc-gris">{E2(`${n}, pedido #${p.numero}`, `${n}, order #${p.numero}`)}</p> : null}
      {a.error ? <AvisoLf tono="ro" alerta caja={verAviso} t={a.error} /> : null}
      {!a.puede ? <><AvisoLf t={E2("La ayuda se pide cuando ya recibiste el pedido, hasta 7 días después.", "Help can be asked once you got the order, up to 7 days after.")} d={E2(`Si necesitas algo ahora, habla con ${n}.`, `If you need something now, talk to ${n}.`)} />
          <button type="button" className="lc-gde lf-aire" onClick={() => a.ve(`/cuenta/mensajes/${p.negocio.id}?op=${encodeURIComponent(p.numero)}`)}>{E2("Escribir al negocio", "Message the business")}</button>
          {p.negocio.telefono ? <FilaLf i="tel" t={E2("Llamar al negocio", "Call the business")} onClick={() => { location.href = `tel:${p.negocio.telefono}`; }} /> : null}</>
        : !k ? <><div className="ay-lista">{a.keys.map((x) => <FilaLf key={x} simple t={a.R[x][1]} onClick={() => { setToco(false); a.elegir(x); }} />)}</div></>
        : <>
          {a.porPlato ? <section><h3>{E2("¿Qué plato?", "Which dish?")}</h3>{a.lineas.map((l, i) => { const q = sel[l.n] ?? 0, de = p.lineas.length === a.lineas.length ? p.lineas[i] : p.lineas.find((x) => x.name === l.n), pone = (v: number) => a.setSel({ ...sel, [l.n]: v }); return (
            <OpcionLf key={i} tipo="checkbox" on={q > 0} onCambio={() => pone(q ? 0 : l.q)} foto={de?.img ?? null} t={`${l.q} ${de?.name ?? l.n}`} d={de ? conCentavos(de.price) : undefined}>
              {l.q > 1 && q > 0 ? <CantidadLf q={q} menosL={E2("Menos", "Less")} masL={E2("Más", "More")} onMenos={() => pone(Math.max(0, q - 1))} onMas={() => pone(Math.min(l.q, q + 1))} offMas={q >= l.q} /> : null}</OpcionLf>); })}</section> : null}
          {a.opciones.length ? <section role="radiogroup" aria-labelledby={id}><h3 id={id}>{E2("¿Qué quieres?", "What do you want?")}</h3>{a.opciones.map(([v, l, s]) => <OpcionLf key={v} tipo="radio" nombre={id} on={toco && a.quiere === v} onCambio={() => { setToco(true); a.setQuiere(v); }} t={l} d={sinPuntos(s)} />)}</section> : null}
          <CampoLf area l={E2("Cuéntanos un poco", "Tell us a little")} value={a.txt} maxLength={300} onChange={(e) => a.setTxt(e.target.value.slice(0, 300))} placeholder={E2("Faltó el mofongo", "The mofongo was missing")} />
          {a.conSuFoto ? <div data-foto-ayuda><Foto limpio id={a.foto} nombre={E2("Foto de cómo llegó", "Photo of how it arrived")} boton={E2("Agregar una foto", "Add a photo")} err={false} onId={a.setFoto} es={es} sesion volver={`/pedido/${p.numero}/ayuda`} onSubiendo={a.setSubiendo} />
            <p className="lf-leg">{E2(`Solo la ven tú, ${n} y, si revisa tu caso, el equipo de To’Latino.`, `Only you, ${n} and, if they review your case, the To’Latino team can see it.`)}</p></div> : null}</>}
        {boton ? <p className="lf-leg" data-plazo-ayuda="">{a.plazo}</p> : null}
        {boton ? <div className="lf-solo-c">{boton}</div> : null}
      </div>
      {boton ? <div className="lf-barra">{boton}</div> : null}
    </div>);
}
