"use client";
/* 30 dic (LV, MG) · La venta del Fogón con el dibujo aprobado (interruptor cliente.limpio). Solo pinta lo que le da Venta.tsx: qué hay, cuánto queda, el carrito, el reloj y lo que hace cada botón
   no viven aquí. Como DoorDash y Goldbelly: la portada con la fecha, lo que queda de cada cosa y el pedido siempre a la mano. */
import { Foto } from "@tolatino/ui";
import { Hoja, Ic, SinFoto } from "@tolatino/ui/limpio-cliente";
import { BarraLf, CampoLf, CantidadLf, EstadoLf, OpcionLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CestaV, ProductoV, VentaV } from "@/lib/fogon-cliente";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { conCentavos, plata } from "../../../limpio/dinero";
import "./venta.css";

type Bi = { es: string; en: string };
const tx = (b: Bi | null | undefined, es: boolean) => (b ? (es ? b.es : b.en || b.es) : "");
/* El reloj que ya cuenta la pantalla, en segundos: solo para dibujar la raya. */
const segundos = (t: string) => t.split(":").reduce((a, x) => a * 60 + Number(x), 0);

export function RelojLimpio({ es, txt, total }: { es: boolean; txt: string; total?: number }) {
  const q = segundos(txt);
  return <div className="es-rel" role="timer" data-ya={q < 120 ? "" : undefined}><Ic n="hora" s={20} /><span>{es ? "Te lo guardamos" : "We’re holding it"} <b>{txt}</b></span>{total ? <u aria-hidden="true"><i style={{ width: `${Math.min(100, (q / total) * 100)}%` }} /></u> : null}</div>;
}
export function AvisoCorto({ msg }: { msg: string | null }) { return msg ? <div data-lc=""><div role="status" className="lc-avi">{msg}</div></div> : null; }
/* El botón de abajo: la acción y, a la derecha, el monto. Leído entero sigue siendo «Agregar · $30.00». */
export const Partido = ({ t, v, extra }: { t: string; v: string; extra?: React.ReactNode }) => <><span>{t}{extra}</span><span className="lc-oculto"> · </span><span>{v}</span></>;

export type ProductoLimpio = { p: ProductoV; q: number; espera: { estado: "waiting" | "offered" } | null; agotado: boolean };
export type VentaLimpiaDatos = {
  v: VentaV; es: boolean; desk: boolean; previo: VentaV["previo"]; abiertaVenta: boolean; abre: string; cierraTxt: string; datos: [string, string][];
  grupos: { id: string; t: string; l: ProductoLimpio[] }[]; cesta: CestaV | null; n: number; reloj: string; avisado: boolean; abierta: boolean; hoja: boolean; aviso: string | null; foto: (id: string) => string | null;
  setAbierta: (x: boolean) => void; avisarme: () => void; mas: (p: ProductoV) => void; espera: (x: ProductoLimpio) => void; pagarOferta: () => void; mueve: (i: number, d: number) => void; pagar: () => void;
};

export function VentaLimpia(p: VentaLimpiaDatos) {
  const { v, es, previo, abiertaVenta, cesta, desk } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const [sec, setSec] = useState(p.grupos[0]?.id ?? "");
  const ICONO: Record<string, "cal" | "pin"> = { clock: "cal", pin: "pin" };
  const hechos = p.datos.filter(([i]) => i !== "check");
  const carrito = abiertaVenta && !!cesta;
  const botonAviso = previo && !v.privada ? <button type="button" className={p.avisado ? "lc-b2" : "lc-gde"} style={p.avisado ? { width: "100%" } : undefined} aria-pressed={p.avisado} onClick={p.avisarme}>{p.avisado ? E2("Te avisamos cuando abra", "We’ll tell you when it opens") : E2("Avísame cuando abra", "Tell me when it opens")}</button> : null;
  const va = (id: string) => { setSec(id); document.getElementById(`es-s-${id}`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); };
  const lineas = cesta ? (
    <div>{cesta.lineas.map((l, i) => { const sum = [...l.ops.map((o) => tx(o, es)), ...l.sabores.map((s) => `${s.q} ${tx(s.n, es).toLowerCase()}`), l.nota ? `«${l.nota}»` : ""].filter(Boolean).join(", "), f = p.foto(l.p);
      return <div key={JSON.stringify(cesta.entra[i])} className="lf-ren">{f ? <Foto src={f} alt="" ancho={192} /> : <span className="lf-sinf"><Ic n="bolsa" /></span>}<div><b>{tx(l.n, es)}</b>{sum ? <small>{sum}</small> : null}<small>{plata(l.cents)}</small></div>
        <CantidadLf q={l.q} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} onMenos={() => p.mueve(i, -1)} onMas={() => p.mueve(i, 1)} /></div>; })}
      <div className="lf-kv" data-total=""><span>Subtotal</span><b data-subtotal="">{plata(cesta.sub)}</b></div></div>) : null;
  const botonPagar = cesta ? <button type="button" className="lc-gde lf-reparte" onClick={p.pagar}><Partido t={E2("Elegir hora y pagar", "Pick a time and pay")} v={plata(cesta.sub)} /></button> : null;
  return (
    <div data-lc="" data-pantalla="FOGON-VENTA" className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t="Fogón" atrasL={E2("Volver", "Back")} onAtras={() => router.push(`/n/${v.negocio.id}`)} />
      <div className="es-fcab">
        <div className="es-port">{v.foto ? <Foto src={v.foto} alt="" ancho={800} /> : <SinFoto n="img" />}</div>
        <div className="es-fdat">
          <div className="es-abre" data-abre={previo ? "" : undefined}>
            {previo ? <EstadoLf tono="av">{p.abre}</EstadoLf> : abiertaVenta ? <EstadoLf tono="ok">{E2(`Pide hasta el ${p.cierraTxt}`, `Order by ${p.cierraTxt}`)}</EstadoLf> : null}
            {previo ? <p>{E2(`Pedidos hasta el ${p.cierraTxt}.`, `Orders close ${p.cierraTxt}.`)}</p> : null}
          </div>
          <h1>{tx(v.titulo, es)}</h1>
          {tx(v.nota, es) ? <p>{tx(v.nota, es)}</p> : null}
          <ul className="es-hech">{hechos.map(([ic, t]) => <li key={ic}><Ic n={ICONO[ic] ?? "ok"} s={18} />{t}</li>)}{v.topePersona ? <li><Ic n="tarj" s={18} />{E2(`Máximo ${v.topePersona} por persona`, `Up to ${v.topePersona} per person`)}</li> : null}</ul>
          <button type="button" className="es-quien" onClick={() => router.push(`/n/${v.negocio.id}`)}><span className="es-av"><SinFoto s={26} /></span><span><b>{v.negocio.nombre}</b><small>{v.negocio.casa ? E2("Cocina en casa", "Home kitchen") : v.negocio.zona}</small></span><Ic n="sig" s={20} /></button>
        </div>
      </div>
      <div className="lf-dosc es-dosc"><div className="lf-izq">
        {!abiertaVenta && !previo ? <div data-venta-cerrada className="es-cerrada">{E2("No está tomando pedidos ahora", "Not taking orders right now")}</div> : <>
          {v.secciones.length >= 2 ? <div className="es-chips">{p.grupos.filter((g) => g.t).map((g) => <PildoraLf key={g.id} on={g.id === sec} onClick={() => va(g.id)}>{g.t}</PildoraLf>)}</div> : null}
          {p.grupos.map((g) => <section key={g.id} id={`es-s-${g.id}`} data-grupo="" className="es-gru">{g.t ? <h3>{g.t}</h3> : null}<div className="es-fgr">{g.l.map((x) => <Producto key={x.p.id} x={x} d={p} />)}</div></section>)}
        </>}
      </div>
      {abiertaVenta || previo ? <aside className="lf-lado es-lado" data-carrito={desk && carrito ? "" : undefined}>
        {carrito ? <><h2>{E2("Tu pedido", "Your order")}</h2>{desk ? <RelojLimpio es={es} txt={p.reloj} total={v.relojMin * 60} /> : null}{lineas}<div className="lf-solo-c">{botonPagar}</div></>
          : previo ? <><h2>{E2("Todavía no abre", "Not open yet")}</h2><p className="lc-gris">{E2("Te avisamos en cuanto abra, antes que se acabe.", "We’ll tell you as soon as it opens, before it runs out.")}</p><div className="lf-solo-c">{desk ? botonAviso : null}</div></>
          : <><h2>{E2("Tu pedido", "Your order")}</h2><p className="lc-gris">{E2(`Lo que agregues queda guardado para ti ${v.relojMin} minutos.`, `What you add is held for you for ${v.relojMin} minutes.`)}</p></>}
      </aside> : null}
      </div></div>
      {!desk && botonAviso ? <div className="lf-barra">{botonAviso}</div> : null}
      {!desk && carrito && !p.abierta && !p.hoja ? <div className="lf-barra"><button type="button" className="lc-gde lf-reparte" onClick={() => p.setAbierta(true)}><Partido t={E2(`Ver tu pedido (${p.n})`, `View your order (${p.n})`)} v={plata(cesta!.sub)} extra={<em className="es-rch">{p.reloj}</em>} /></button></div> : null}
      {!desk && carrito && p.abierta ? <Hoja t={E2("Tu pedido", "Your order")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => p.setAbierta(false)} data-carrito="" pie={botonPagar}><RelojLimpio es={es} txt={p.reloj} total={v.relojMin * 60} />{lineas}</Hoja> : null}
      <AvisoCorto msg={p.aviso} />
    </div>);
}

function Producto({ x, d }: { x: ProductoLimpio; d: VentaLimpiaDatos }) {
  const E2 = (a: string, b: string) => dosIdiomas(d.es, a, b);
  const { p, q, agotado, espera } = x, { es, previo } = d, nombre = tx(p.nombre, es);
  const pocos = !previo && !agotado && p.quedan < 5;
  const queda = previo ? (previo.quedan ? E2(`${p.quedan} ${p.quedan === 1 ? "disponible" : "disponibles"}`, `${p.quedan} available`) : "") : agotado ? E2("Agotado", "Sold out")
    : pocos ? E2(`${p.quedan === 1 ? "Solo queda" : "Solo quedan"} ${p.quedan}`, `Only ${p.quedan} left`) : E2(`Quedan ${p.quedan}`, `${p.quedan} left`);
  return (
    <article className="es-fpr" data-producto={p.id} data-sec={p.sec} data-agt={agotado ? "" : undefined}>
      <button type="button" className="es-fpf" disabled={!!previo || agotado} aria-label={E2(`Ver ${nombre}`, `View ${nombre}`)} onClick={() => d.mas(p)}>{p.foto ? <Foto src={p.foto} alt="" ancho={480} /> : <SinFoto n="img" />}{q > 0 ? <i>{q}</i> : null}</button>
      <b>{nombre}</b><em>{plata(p.precio)}</em>
      <small className={pocos ? "lc-cer" : undefined}>{queda}</small>
      {previo ? null : espera?.estado === "offered" ? <button type="button" className="lc-b1" onClick={d.pagarOferta}>{E2("Pagar", "Pay")}</button>
        : agotado ? <button type="button" className="lc-b2" aria-pressed={!!espera} onClick={() => d.espera(x)}>{espera ? E2("Te avisamos", "We’ll tell you") : E2("Avísame", "Notify me")}</button>
        : <button type="button" className="lc-b1" aria-label={E2(`Agregar ${nombre}`, `Add ${nombre}`)} onClick={() => d.mas(p)}><Ic n="mas" s={18} />{E2("Agregar", "Add")}</button>}
    </article>);
}

export type HojaDatos = {
  es: boolean; p: ProductoV; nombre: string; sabores: ProductoV[]; ch: Record<string, number[]>; s: Record<string, number>; q: number; nota: string; van: number; falta: boolean; total: string; espera: boolean;
  onCerrar: () => void; marca: (grupo: string, max: number, i: number) => void; sabor: (id: string, d: number) => void; cantidad: (d: number) => void; setNota: (t: string) => void; listo: () => void;
};
export function HojaLimpia(d: HojaDatos) {
  const { es, p } = d, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const pie = <><CantidadLf q={d.q} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} onMenos={() => d.cantidad(-1)} onMas={() => d.cantidad(1)} />
    <button type="button" className="lc-gde lf-reparte" disabled={d.falta} onClick={d.listo}>{d.espera ? E2("Avísame", "Notify me") : <Partido t={E2("Agregar", "Add")} v={conCentavos(d.total)} />}</button></>;
  return (
    <Hoja t={d.nombre} cerrarL={E2("Cerrar", "Close")} onCerrar={d.onCerrar} pie={pie}>
      <div className="es-pgr">{p.foto ? <Foto src={p.foto} alt="" ancho={800} /> : <SinFoto n="img" />}</div>
      <p className="es-pdes">{[tx(p.descr, es), plata(p.precio)].filter(Boolean).join(" ")}</p>
      {p.opciones.map((g) => { const cur = d.ch[g.id] ?? [], multi = g.max > 1;
        return <div key={g.id} className="es-ops" role="group" aria-label={tx(g.name, es)}>
          <h3>{tx(g.name, es)}<small>{g.req ? (cur.length ? E2("Listo", "Done") : multi ? E2(`Obligatorio, hasta ${g.max}`, `Required, up to ${g.max}`) : E2("Obligatorio, elige 1", "Required, choose 1")) : E2(`Si quieres, hasta ${g.max}`, `Optional, up to ${g.max}`)}</small></h3>
          {g.o.map((o, i) => <OpcionLf key={i} tipo={g.max === 1 ? "radio" : "checkbox"} nombre={g.id} on={cur.includes(i)} off={multi && !cur.includes(i) && cur.length >= g.max} onCambio={() => d.marca(g.id, g.max, i)} t={tx(o, es)}>{o.cents ? <strong>+{plata(o.cents)}</strong> : null}</OpcionLf>)}
        </div>; })}
      {p.piezas ? <div className="es-ops" data-sabores>
        <h3>{E2(`Elige ${p.piezas} piezas`, `Choose ${p.piezas} pieces`)}<small>{d.van}/{p.piezas}</small></h3>
        {d.sabores.map((x) => <div key={x.id} data-sabor={x.id} className="es-sab"><span>{tx(x.nombre, es)}</span><CantidadLf q={d.s[x.id] ?? 0} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} onMenos={() => d.sabor(x.id, -1)} onMas={() => d.sabor(x.id, 1)} /></div>)}
      </div> : null}
      <CampoLf area l={E2("Nota para la cocina", "Note for the kitchen")} value={d.nota} maxLength={200} onChange={(e) => d.setNota(e.target.value)} />
    </Hoja>);
}


