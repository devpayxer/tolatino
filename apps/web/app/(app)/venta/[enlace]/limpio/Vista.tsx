"use client";
/* 30 dic (LV, MG) · La venta del Fogón con el dibujo aprobado (interruptor cliente.limpio). Solo pinta lo que le da Venta.tsx: qué hay, cuánto queda, el carrito, el reloj y lo que hace cada botón
   no viven aquí. Como DoorDash y Goldbelly: la portada con la fecha, lo que queda de cada cosa y el pedido siempre a la mano. */
import { volverA } from "@/lib/volver-atras";
import { Foto } from "@tolatino/ui";
import { Hoja, Ic, SinFoto } from "@tolatino/ui/limpio-cliente";
import { BarraLf, CampoLf, CantidadLf, EstadoLf, OpcionLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { diaLargo, horaPared } from "@/lib/encargos-comun";
import { compartir } from "@/lib/nativo/compartir";
import type { CestaV, ProductoV, VentaV } from "@/lib/fogon-cliente";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { conCentavos, plata } from "../../../limpio/dinero";
import "./venta.css";

type Bi = { es: string; en: string };
const tx = (b: Bi | null | undefined, es: boolean) => (b ? (es ? b.es : b.en || b.es) : "");
/* El reloj que ya cuenta la pantalla, en segundos: solo para dibujar la raya. */
const segundos = (t: string) => t.split(":").reduce((a, x) => a * 60 + Number(x), 0);

/* «Recoges miércoles 30 o jueves 31, de 10 AM a 2 PM»: los días y las horas de la venta, dichos como en el dibujo. */
const dia = (f: string, es: boolean) => (es ? diaLargo(f).es.split(" de ")[0]! : diaLargo(f).en);
const rango = (h: { desde: string; hasta: string }, es: boolean) => { const [a, b] = [horaPared(h.desde), horaPared(h.hasta)].map((x) => x.replace(":00", "")) as [string, string], d = a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a; return es ? `de ${d} a ${b}` : `${d} to ${b}`; };
export function cuandoEs(v: VentaV, es: boolean): string {
  const H = v.horario, E2 = (a: string, b: string) => dosIdiomas(es, a, b), verbo = v.recoge && v.lleva ? E2("Recoges o te lo llevan", "Pickup or delivery") : v.lleva ? E2("Te lo llevan", "Delivered") : E2("Recoges", "Pick up");
  if (!H.length) return "";
  if (H.length === 1) return `${verbo} ${es ? "el " : ""}${dia(H[0]!.fecha, es)}, ${rango(H[0]!, es)}`;
  if (H.every((h) => h.desde === H[0]!.desde && h.hasta === H[0]!.hasta)) { const D = H.map((h) => dia(h.fecha, es)); return `${verbo} ${D.slice(0, -1).join(", ")} ${E2("o", "or")} ${D.at(-1)}, ${rango(H[0]!, es)}`; }
  return `${verbo} ${H.map((h) => `${dia(h.fecha, es)} ${rango(h, es)}`).join("; ")}`;
}
export function Quien({ v, es, cara }: { v: VentaV; es: boolean; cara: string | null }) {
  const router = useRouter();
  return <button type="button" className="es-quien" onClick={() => router.push(`/n/${v.negocio.id}`)}><span className="es-av">{cara ? <Foto src={cara} alt="" ancho={96} /> : <SinFoto s={26} />}</span><span><b>{v.negocio.nombre}</b><small>{v.negocio.casa ? dosIdiomas(es, "Cocina en casa", "Home kitchen") : v.negocio.zona}</small></span><Ic n="sig" s={20} /></button>;
}

export function RelojLimpio({ es, txt, total }: { es: boolean; txt: string; total?: number }) {
  const q = segundos(txt);
  return <div className="es-rel" role="timer" data-ya={q < 120 ? "" : undefined}><Ic n="hora" s={20} /><span>{es ? "Te lo guardamos" : "We’re holding it"} <b>{txt}</b></span>{total ? <u aria-hidden="true"><i style={{ width: `${Math.min(100, (q / total) * 100)}%` }} /></u> : null}</div>;
}
export function AvisoCorto({ msg }: { msg: string | null }) { return msg ? <div data-lc=""><div role="status" className="lc-avi">{msg}</div></div> : null; }
/* El botón de abajo: la acción y, a la derecha, el monto. Leído entero sigue siendo «Agregar · $30.00». */
export const Partido = ({ t, v, extra, sub }: { t: string; v: string; extra?: React.ReactNode; sub?: boolean }) => <><span>{t}{extra}</span><span className="lc-oculto"> · </span><span data-subtotal={sub ? "" : undefined}>{v}</span></>;

export type ProductoLimpio = { p: ProductoV; q: number; espera: { estado: "waiting" | "offered" } | null; agotado: boolean };
export type VentaLimpiaDatos = {
  v: VentaV; es: boolean; desk: boolean; previo: VentaV["previo"]; abiertaVenta: boolean; abre: string; cierraTxt: string; cara: string | null; venc: boolean; avisa: (t: string) => void; ver: (p: ProductoV) => void;
  grupos: { id: string; t: string; l: ProductoLimpio[] }[]; cesta: CestaV | null; n: number; reloj: string; avisado: boolean; abierta: boolean; hoja: boolean; aviso: string | null; foto: (id: string) => string | null;
  setAbierta: (x: boolean) => void; avisarme: () => void; mas: (p: ProductoV) => void; espera: (x: ProductoLimpio) => void; pagarOferta: () => void; mueve: (i: number, d: number) => void; pagar: () => void;
};

export function VentaLimpia(p: VentaLimpiaDatos) {
  const { v, es, previo, abiertaVenta, cesta, desk } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const [sec, setSec] = useState(p.grupos[0]?.id ?? "");
  const [mira, setMira] = useState<ProductoV | null>(null), cuando = cuandoEs(v, es);
  const comparte = () => void compartir({ titulo: tx(v.titulo, es), url: `${location.origin}/venta/${v.enlace}` }).then((r) => { if (r === "copiado") p.avisa(E2("Enlace copiado", "Link copied")); });
  const carrito = abiertaVenta && !!cesta;
  const botonAviso = previo && !v.privada ? <button type="button" className={p.avisado ? "lc-b2" : "lc-gde"} style={p.avisado ? { width: "100%" } : undefined} aria-pressed={p.avisado} onClick={p.avisarme}>{p.avisado ? E2("Te avisamos cuando abra", "We’ll tell you when it opens") : E2("Avísame cuando abra", "Tell me when it opens")}</button> : null;
  const va = (id: string) => { setSec(id); document.getElementById(`es-s-${id}`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); };
  const lineas = cesta ? (
    <div>{cesta.lineas.map((l, i) => { const sum = [...l.ops.map((o) => tx(o, es)), ...l.sabores.map((s) => `${s.q} ${tx(s.n, es).toLowerCase()}`), l.nota ? `«${l.nota}»` : ""].filter(Boolean).join(", "), f = p.foto(l.p);
      return <div key={JSON.stringify(cesta.entra[i])} className="lf-ren">{f ? <Foto src={f} alt="" ancho={192} /> : <span className="lf-sinf"><Ic n="bolsa" /></span>}<div><b>{tx(l.n, es)}</b>{sum ? <small>{sum}</small> : null}<small>{plata(l.cents)}</small></div>
        <CantidadLf q={l.q} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} onMenos={() => p.mueve(i, -1)} onMas={() => p.mueve(i, 1)} /></div>; })}</div>) : null;
  const botonPagar = cesta ? <button type="button" className="lc-gde lf-reparte" onClick={p.pagar}><Partido t={E2("Escoger hora y pagar", "Pick a time and pay")} v={plata(cesta.sub)} sub /></button> : null;
  return (
    <div data-lc="" data-pantalla="FOGON-VENTA" className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t="Fogón" atrasL={E2("Volver", "Back")} onAtras={() => volverA(router, `/n/${v.negocio.id}`)}><button type="button" className="lc-red" aria-label={E2("Compartir", "Share")} onClick={comparte}><Ic n="comp" /></button></BarraLf>
      <div className="es-fcab">
        <div className="es-port">{v.foto ? <Foto src={v.foto} alt="" ancho={800} /> : <SinFoto n="img" />}</div>
        <div className="es-fdat">
          <div className="es-abre" data-abre={previo ? "" : undefined}>
            {previo ? <EstadoLf tono="av">{p.abre}</EstadoLf> : abiertaVenta ? <EstadoLf tono="ok">{E2(`Pide hasta el ${p.cierraTxt}`, `Order by ${p.cierraTxt}`)}</EstadoLf> : null}
          </div>
          <h2>{tx(v.titulo, es)}</h2>
          {tx(v.nota, es) ? <p>{tx(v.nota, es)}</p> : null}
          <ul className="es-hech">{cuando ? <li><Ic n="cal" s={18} />{cuando}</li> : null}<li><Ic n="pin" s={18} />{v.negocio.casa || !v.negocio.direccion ? E2(`${v.negocio.zona}. La dirección te sale al pagar`, `${v.negocio.zona}. You get the address when you pay`) : v.negocio.direccion}</li><li><Ic n="tarj" s={18} />{E2("Se paga con tarjeta.", "Pay by card.")}{v.topePersona ? E2(` Máximo ${v.topePersona} por persona`, ` Up to ${v.topePersona} per person`) : ""}</li></ul>
          <Quien v={v} es={es} cara={p.cara} />
        </div>
      </div>
      {p.venc ? <div className="es-venc"><Ic n="hora" /><span><b>{E2("Se acabó el tiempo", "Time ran out")}</b><small>{E2("Soltamos lo que tenías. No se cobró nada.", "We released your items. Nothing was charged.")}</small></span><button type="button" className="lc-b2" onClick={() => router.push(`/venta/${v.enlace}/pagar`)}>{E2("Ver", "View")}</button></div> : null}
      <div className="lf-dosc es-dosc"><div className="lf-izq">
        <>
          {v.secciones.length >= 2 ? <div className="es-chips">{p.grupos.filter((g) => g.t).map((g) => <PildoraLf key={g.id} on={g.id === sec} onClick={() => va(g.id)}>{g.t}</PildoraLf>)}</div> : null}
          {p.grupos.map((g) => <section key={g.id} id={`es-s-${g.id}`} data-grupo="" className="es-gru">{g.t ? <h3>{g.t}</h3> : null}<div className="es-fgr">{g.l.map((x) => <Producto key={x.p.id} x={x} d={p} mira={setMira} />)}</div></section>)}
        </>
      </div>
      {abiertaVenta || previo ? <aside className="lf-lado es-lado" data-carrito={desk && carrito ? "" : undefined}>
        {carrito ? <><h2>{E2("Tu pedido", "Your order")}</h2>{desk ? <RelojLimpio es={es} txt={p.reloj} total={v.relojMin * 60} /> : null}{lineas}<div className="lf-solo-c">{botonPagar}</div></>
          : previo ? <><h2>{E2("Todavía no abre", "Not open yet")}</h2><p className="lc-gris">{E2("Te avisamos en cuanto abra, antes que se acabe.", "We’ll tell you as soon as it opens, before it runs out.")}</p><div className="lf-solo-c">{desk ? botonAviso : null}</div></>
          : <><h2>{E2("Tu pedido", "Your order")}</h2><p className="lc-gris">{E2(`Lo que agregues queda guardado para ti ${v.relojMin} minutos.`, `What you add is held for you for ${v.relojMin} minutes.`)}</p></>}
      </aside> : null}
      </div></div>
      {!desk && botonAviso ? <div className="lf-barra">{botonAviso}</div> : null}
      {!desk && carrito && !p.abierta && !p.hoja ? <div className="lf-barra"><button type="button" className="lc-gde lf-reparte" onClick={() => p.setAbierta(true)}><Partido t={E2(`Ver mi pedido (${p.n})`, `View my order (${p.n})`)} v={plata(cesta!.sub)} extra={<em className="es-rch">{p.reloj}</em>} /></button></div> : null}
      {!desk && carrito && p.abierta ? <Hoja t={E2("Tu pedido", "Your order")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => p.setAbierta(false)} data-carrito="" pie={botonPagar}><RelojLimpio es={es} txt={p.reloj} total={v.relojMin * 60} />{lineas}</Hoja> : null}
      {mira ? <Hoja t={tx(mira.nombre, es)} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setMira(null)}><div className="es-pgr">{mira.foto ? <Foto src={mira.foto} alt="" ancho={800} /> : <SinFoto n="img" />}</div>{tx(mira.descr, es) ? <p className="es-pdes">{tx(mira.descr, es)}</p> : null}<div className="lf-kv"><span>{E2("Precio", "Price")}</span><b>{plata(mira.precio)}</b></div></Hoja> : null}
      <AvisoCorto msg={p.aviso} />
    </div>);
}

function Producto({ x, d, mira }: { x: ProductoLimpio; d: VentaLimpiaDatos; mira: (p: ProductoV) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(d.es, a, b);
  const { p, q, agotado, espera } = x, { es, previo } = d, nombre = tx(p.nombre, es);
  const pocos = !previo && !agotado && p.quedan < 5;
  const queda = previo ? (previo.quedan ? E2(`${p.quedan} ${p.quedan === 1 ? "disponible" : "disponibles"}`, `${p.quedan} available`) : "") : agotado ? E2("Agotado", "Sold out")
    : pocos ? E2(`${p.quedan === 1 ? "Solo queda" : "Solo quedan"} ${p.quedan}`, `Only ${p.quedan} left`) : E2(`Quedan ${p.quedan}`, `${p.quedan} left`);
  return (
    <article className="es-fpr" data-producto={p.id} data-sec={p.sec} data-agt={agotado ? "" : undefined}>
      <button type="button" className="es-fpf" aria-label={E2(`Ver ${nombre}`, `View ${nombre}`)} onClick={() => (previo || agotado ? mira(p) : d.ver(p))}>{p.foto ? <Foto src={p.foto} alt="" ancho={480} /> : <SinFoto n="img" />}{q > 0 ? <i>{q}</i> : null}</button>
      <b>{nombre}</b><em>{plata(p.precio)}</em>
      <small className={pocos ? "lc-cer" : undefined}>{queda}</small>
      {previo ? null : espera?.estado === "offered" ? <button type="button" className="lc-b1" onClick={d.pagarOferta}>{E2("Pagar", "Pay")}</button>
        : agotado ? <button type="button" className="lc-b2" aria-pressed={!!espera} onClick={() => d.espera(x)}>{espera ? E2("Te avisamos", "We’ll tell you") : E2("Avísame", "Notify me")}</button>
        : <button type="button" className="lc-b1" aria-label={E2(`Agregar ${nombre}`, `Add ${nombre}`)} onClick={() => d.mas(p)}><Ic n="mas" s={18} />{E2("Agregar", "Add")}</button>}
    </article>);
}

export type HojaDatos = {
  es: boolean; p: ProductoV; nombre: string; sabores: ProductoV[]; ch: Record<string, number[]>; s: Record<string, number>; q: number; nota: string; van: number; falta: boolean; total: string; espera: boolean;
  onCerrar: () => void; marca: (grupo: string, max: number, i: number) => void; sabor: (id: string, d: number) => void; cantidad: (d: number) => void; setNota: (t: string) => void; listo: () => void; repartir: (l: Record<string, number>) => void;
};
export function HojaLimpia(d: HojaDatos) {
  const { es, p } = d, E2 = (a: string, b: string) => dosIdiomas(es, a, b), [av, setAv] = useState<string | null>(null), faltan = p.piezas ? p.piezas - d.van : 0;
  const mas = () => (d.espera || d.q < p.quedan ? d.cantidad(1) : setAv(E2(`${p.quedan === 1 ? "Solo queda" : "Solo quedan"} ${p.quedan}`, `Only ${p.quedan} left`)));
  useEffect(() => { if (!av) return; const t = setTimeout(() => setAv(null), 4500); return () => clearTimeout(t); }, [av]);
  const igual = () => { const n = d.sabores.length, b = Math.floor(p.piezas! / n), r = p.piezas! % n; d.repartir(Object.fromEntries(d.sabores.map((x, i) => [x.id, b + (i < r ? 1 : 0)]))); };
  const pie = <><CantidadLf q={d.q} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} onMenos={() => d.cantidad(-1)} offMenos={d.q <= 1} onMas={mas} />
    <button type="button" className="lc-gde lf-reparte" disabled={d.falta} onClick={d.listo}><Partido t={faltan > 0 ? E2(`${faltan === 1 ? "Falta" : "Faltan"} ${faltan}`, `${faltan} to go`) : d.espera ? E2("Avísame", "Notify me") : E2("Agregar", "Add")} v={conCentavos(d.total)} /></button></>;
  return (
    <Hoja t={d.nombre} cerrarL={E2("Cerrar", "Close")} onCerrar={d.onCerrar} pie={pie}>
      <div className="es-pgr">{p.foto ? <Foto src={p.foto} alt="" ancho={800} /> : <SinFoto n="img" />}</div>
      {tx(p.descr, es) ? <p className="es-pdes">{tx(p.descr, es)}</p> : null}
      {p.opciones.map((g) => { const cur = d.ch[g.id] ?? [], multi = g.max > 1;
        return <div key={g.id} className="es-ops" role="group" aria-label={tx(g.name, es)}>
          <h3>{tx(g.name, es)}<small>{g.req ? (cur.length ? E2("Listo", "Done") : multi ? E2(`Obligatorio, hasta ${g.max}`, `Required, up to ${g.max}`) : E2("Obligatorio, elige 1", "Required, choose 1")) : E2(`Si quieres, hasta ${g.max}`, `Optional, up to ${g.max}`)}</small></h3>
          {g.o.map((o, i) => <OpcionLf key={i} tipo={g.max === 1 ? "radio" : "checkbox"} nombre={g.id} on={cur.includes(i)} off={multi && !cur.includes(i) && cur.length >= g.max} onCambio={() => d.marca(g.id, g.max, i)} t={tx(o, es)}>{o.cents ? <strong>+{plata(o.cents)}</strong> : null}</OpcionLf>)}
        </div>; })}
      {p.piezas ? <div className="es-ops" data-sabores>
        <h3>{E2(`Escoge ${p.piezas}`, `Choose ${p.piezas}`)}<small>{E2(`${d.van} de ${p.piezas}`, `${d.van} of ${p.piezas}`)}</small></h3>
        {d.sabores.map((x) => <div key={x.id} data-sabor={x.id} className="es-sab"><span>{tx(x.nombre, es)}</span><CantidadLf q={d.s[x.id] ?? 0} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} offMenos={!d.s[x.id]} onMenos={() => d.sabor(x.id, -1)} onMas={() => d.sabor(x.id, 1)} /></div>)}
        {d.sabores.length ? <button type="button" className="lc-lnk" onClick={igual}>{E2("Repartir igual", "Split evenly")}</button> : null}
      </div> : null}
      <CampoLf l={E2("Nota para la cocina", "Note for the kitchen")} placeholder={E2("Bien envueltos, por favor", "Well wrapped, please")} value={d.nota} maxLength={200} onChange={(e) => d.setNota(e.target.value)} />
      <AvisoCorto msg={av} />
    </Hoja>);
}
