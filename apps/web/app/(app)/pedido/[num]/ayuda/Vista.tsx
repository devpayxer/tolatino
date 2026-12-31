"use client";
/* 30 dic (LV, MG) · Ayuda con el pedido, con el dibujo aprobado: qué pasó (una lista) y, en la misma página, qué platos, qué quieres y un poco más. Los motivos, lo que se puede pedir y el envío son de Ayuda.tsx. */
import { AvisoLf, BarraLf, CampoLf, CantidadLf, FilaLf, OpcionLf } from "@tolatino/ui/limpio-formas";
import { useId } from "react";
import type { ItemAyuda, Motivo, Quiere } from "@/lib/ayuda";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { PedidoVista } from "@/lib/pedir";
import { horasTxt } from "@/lib/plazo-txt";
import { verAviso } from "@/lib/ver-aviso";
import { conCentavos, sinPuntos } from "../../../limpio/dinero";
import { Foto } from "../../../n/[id]/encargo";

export type DatosAyuda = { p: PedidoVista; es: boolean; puede: boolean; delivery: boolean; step: string; keys: Motivo[]; R: Record<Motivo, [string, string, string]>; k: Motivo | null; elegir: (k: Motivo) => void; lineas: ItemAyuda[]; sel: Record<string, number>; setSel: (s: Record<string, number>) => void; porPlato: boolean;
  opciones: [Quiere, string, string][]; quiere: Quiere; setQuiere: (q: Quiere) => void; txt: string; setTxt: (t: string) => void; conSuFoto: boolean; foto: string; setFoto: (x: string) => void; setSubiendo: (x: boolean) => void; error: string; plazoH: number; listo: boolean; enviando: boolean; enviar: () => void; volver: () => void };
export function AyudaNueva(a: DatosAyuda) {
  const { p, es, k, sel } = a, E2 = (x: string, y: string) => dosIdiomas(es, x, y), id = useId(), n = p.negocio.nombre;
  const boton = k && a.puede ? <button type="button" className="lc-gde" disabled={!a.listo} onClick={a.enviar}>{a.enviando ? E2("Enviando…", "Sending…") : E2("Enviar solicitud", "Send request")}</button> : null;
  return (
    <div data-lc="" data-pantalla="APP-NEG-PEDIDO-AYUDA" className="lf-raiz"><div className="lf-pag lf-estrecha"><BarraLf t={E2("Ayuda con el pedido", "Order help")} atrasL={E2("Volver", "Back")} onAtras={a.volver} />
      <h2 className="lf-gran">{k ? a.R[k][1] : a.puede ? E2("¿Qué pasó?", "What happened?") : E2("Todavía no", "Not yet")}</h2>
      {!k ? <p className="lc-gris">{E2(`${n}, pedido #${p.numero}`, `${n}, order #${p.numero}`)}</p> : null}
      {a.error ? <AvisoLf tono="ro" alerta caja={verAviso} t={a.error} /> : null}
      {!a.puede ? <AvisoLf t={E2("La ayuda se pide cuando ya recibiste el pedido, hasta 7 días después.", "Help can be asked once you got the order, up to 7 days after.")} d={E2(`Si necesitas algo ahora, llama a ${n}.`, `If you need something now, call ${n}.`)} />
        : !k ? <><div className="lf-gru">{a.keys.map((x) => <FilaLf key={x} simple t={a.R[x][1]} d={sinPuntos(a.R[x][2])} onClick={() => a.elegir(x)} />)}</div>
          <p className="lf-leg">{E2(`Todo es una solicitud a ${n}: responde en ${horasTxt(a.plazoH, true)}; si no, To’Latino revisa.`, `Everything is a request to ${n}: they reply within ${horasTxt(a.plazoH, false)}; if not, To’Latino reviews it.`)}</p></>
        : <>
          {a.porPlato ? <section><h3>{E2("¿Qué platos?", "Which dishes?")}</h3>{a.lineas.map((l, i) => { const q = sel[l.n] ?? 0, de = p.lineas.find((x) => x.name === l.n), pone = (v: number) => a.setSel({ ...sel, [l.n]: v }); return (
            <OpcionLf key={i} tipo="checkbox" on={q > 0} onCambio={() => pone(q ? 0 : l.q)} foto={de?.img ?? null} t={`${l.q} ${l.n}`} d={de ? conCentavos(de.price) : undefined}>
              {l.q > 1 && q > 0 ? <CantidadLf q={q} menosL={E2("Menos", "Less")} masL={E2("Más", "More")} onMenos={() => pone(Math.max(0, q - 1))} onMas={() => pone(Math.min(l.q, q + 1))} offMas={q >= l.q} /> : null}</OpcionLf>); })}</section> : null}
          {a.opciones.length ? <section role="radiogroup" aria-labelledby={id}><h3 id={id}>{E2("¿Qué te gustaría?", "What would you like?")}</h3>{a.opciones.map(([v, l, s]) => <OpcionLf key={v} tipo="radio" nombre={id} on={a.quiere === v} onCambio={() => a.setQuiere(v)} t={l} d={sinPuntos(s)} />)}</section> : null}
          <CampoLf area l={k === "otro" ? E2("¿Qué pasó?", "What happened?") : E2("Cuéntanos un poco más, si quieres", "Tell us a little more, if you want")} value={a.txt} maxLength={300} onChange={(e) => a.setTxt(e.target.value.slice(0, 300))} placeholder={E2("Qué pasó y qué te gustaría que hicieran.", "What happened and what you would like them to do.")} ayuda={`${a.txt.length}/300`} />
          {a.conSuFoto ? <div data-foto-ayuda><Foto limpio id={a.foto} nombre={E2("Foto de cómo llegó", "Photo of how it arrived")} boton={E2("Agregar una foto de cómo llegó", "Add a photo of how it arrived")} err={false} onId={a.setFoto} es={es} sesion volver={`/pedido/${p.numero}/ayuda`} onSubiendo={a.setSubiendo} />
            <p className="lf-leg">{E2(`Solo la ven tú, ${n} y, si revisa tu caso, el equipo de To’Latino.`, `Only you, ${n} and, if they review your case, the To’Latino team can see it.`)}</p></div> : null}
          <p className="lf-leg">{E2(`${n} responde en ${horasTxt(a.plazoH, true)}. Lo ves en tu pedido. Si no responde, To’Latino revisa tu caso.`, `${n} replies within ${horasTxt(a.plazoH, false)}. You see it on your order. If they don't, To’Latino reviews your case.`)}</p></>}
        {boton ? <div className="lf-solo-c">{boton}</div> : null}
      </div>
      {boton ? <div className="lf-barra">{boton}</div> : null}
    </div>);
}
