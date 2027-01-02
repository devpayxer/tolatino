"use client";
/* 1 ene · El pedido de comida, en camino y al recoger, como en el dibujo aprobado (tanda 1b): el mapa grande y una hoja que sube y baja, como DoorDash y Uber Eats.
   Solo pinta: el estado, las horas, el dinero y lo que se puede hacer los deciden Pedido.tsx y el servidor (tipos.ts). Lo que el motor no da (trazo, minutos, punto del local) no sale. */
import { Foto, fotoFondo } from "@tolatino/ui";
import { EtiquetaLc, PasosIconoLc, PinLc, VivoLc, type PasoLv } from "@tolatino/ui/limpio-camino";
import { Hoja, useAvisoCorto } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, CodigoLf, FilaLf, Ico, PasosLf } from "@tolatino/ui/limpio-formas";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useAhora, useRutaVivo, type VistaRuta } from "@/app/_ruta/MapaVivo";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { millas, punto, teselas, type LL } from "@/lib/mapa-geo";
import { haceCuanto } from "@/lib/mapa-ruta";
import { haySenal, refrescar, useSenal } from "@/lib/nativo/senal";
import { verAviso } from "@/lib/ver-aviso";
import { fechaEn } from "@/lib/zona";
import { resumenAlcohol } from "../../../pago/EstadoAlcohol";
import { Contacto, Quien, SoloLlamar } from "./Contacto";
import { CuentaPedido, TrasPropina } from "./Cuenta";
import { TardeLimpia } from "./Tarde";
import type { DatosPedido } from "./tipos";
import { Califica, MiAlergia, MiAyuda } from "./Vista";
import "@tolatino/ui/limpio-camino.css";

/* Solo se baja cuando hay propina que dejar o que enseñar. */
const PropinaDespues = dynamic(() => import("./Propina").then((m) => m.PropinaDespues), { loading: () => null });
const BotonPropina = dynamic(() => import("./Propina").then((m) => m.BotonPropina), { loading: () => null });

/* «Ya está cerca»: por la distancia entre la última posición y la dirección. */
const CERCA_MI = 0.3;
const telefono = (t: string) => t.replace(/\D/g, "").replace(/^1?(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3");

function Mapa({ v, tapa, quien, es, vieja }: { v: VistaRuta; tapa: number; quien: string; es: boolean; vieja: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), r = useRef<HTMLDivElement>(null), [z, setZ] = useState<[number, number]>([390, 600]), [m, setM] = useState<[number, number]>([0, 0]), ini = useRef<{ x: number; y: number; m: [number, number]; id: number } | null>(null);
  useLayoutEffect(() => { const e = r.current; if (!e) return; const f = () => setZ([e.clientWidth, e.clientHeight]); f(); const o = new ResizeObserver(f); o.observe(e); return () => o.disconnect(); }, []);
  const pos: LL = [v.pos!.lat, v.pos!.lng], casa: LL | null = v.destino ?? null, libre = Math.max(160, z[1] - tapa);
  // Con la dirección, caben las dos marcas; sin ella, la última posición al centro.
  const centro: LL = casa ? [(pos[0] + casa[0]) / 2, (pos[1] + casa[1]) / 2] : pos;
  let zoom = 16;
  if (casa) while (zoom > 11) { const q = punto(centro, casa, zoom, 1); if (Math.abs(q.left) <= z[0] / 2 - 40 && Math.abs(q.top) <= libre / 2 - 40) break; zoom--; }
  const cx = z[0] / 2 + m[0], cy = libre / 2 + m[1], en = (p: LL) => { const q = punto(centro, p, zoom, 1); return { x: Math.round(cx + q.left), y: Math.round(cy + q.top) }; };
  const baja = (e: PointerEvent<HTMLDivElement>) => { if ((e.target as HTMLElement).closest("button")) return; ini.current = { x: e.clientX, y: e.clientY, m, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); };
  const fin = () => { ini.current = null; }, mueve = (e: PointerEvent) => { const i = ini.current; if (!i || e.pointerId !== i.id) return; if (e.pointerType === "mouse" && e.buttons === 0) fin(); else setM([i.m[0] + e.clientX - i.x, i.m[1] + e.clientY - i.y]); };
  return (
    <div className="lv-mapa" ref={r} data-pantalla="APP-PEDIDO-MAPA" data-vieja={vieja ? "1" : "0"} role="group" aria-label={E2(`Mapa en vivo: el punto morado es ${quien} y el negro, tu dirección.`, `Live map: the purple dot is ${quien} and the black one, your address.`)} onPointerDown={baja} onPointerMove={mueve} onPointerUp={fin} onPointerCancel={fin} onLostPointerCapture={fin}>
      {teselas(centro, zoom, z[0] + 200 + 2 * Math.abs(m[0]), z[1] + tapa + 200 + 2 * Math.abs(m[1]), 1).map((t) => <span key={t.src} aria-hidden="true" className="lv-tes" style={{ left: Math.round(cx + t.left), top: Math.round(cy + t.top), backgroundImage: fotoFondo(t.src) }} />)}
      {casa ? <PinLc {...en(casa)} n="casa" l={E2("Tu casa", "Your home")} /> : null}
      <PinLc {...en(pos)} n="moto" tipo={vieja ? "vieja" : "moto"} l={E2(`${quien} va por aquí`, `${quien} is here now`)} />
      <button type="button" className="lc-red lv-centrar" style={{ bottom: tapa + 14 }} aria-label={E2("Centrar el mapa", "Center the map")} onClick={() => setM([0, 0])}><Ico n="mira" s={21} /></button>
    </div>);
}

/* Sin conexión: desde cuándo es lo que se ve, y probar otra vez. */
function useSinConexion(dato: unknown, tz: string | null) {
  const sin = useSenal() === false, cuando = useRef(new Date());
  useEffect(() => { cuando.current = new Date(); }, [dato]);
  return { sin, cuando: fechaEn(cuando.current, false, tz, { hour: "numeric", minute: "2-digit" }) };
}

export function Camino(d: DatosPedido) {
  const { p, es, fin, cerrado, drive: DD, entrega: ENT, camino: c } = d, E2 = (a: string, b: string) => dosIdiomas(es, a, b), n = p.negocio, dl = p.delivery, router = useRouter();
  const [recibo, setRecibo] = useState(false), [abierto, setAbierto] = useState(false), [ensena, setEnsena] = useState(false), [verFoto, setVerFoto] = useState(false);
  const { avisar, aviso } = useAvisoCorto(), { sin, cuando } = useSinConexion(p, c.tz), ahora = useAhora(), ruta = useRutaVivo(d.mapa || (dl && !cerrado && !fin && p.stage === "on_the_way") ? p.numero : null);
  useEffect(() => { if (ruta.fin) refrescar(router); }, [ruta.fin, router]);
  const v = ruta.v?.pos ? ruta.v : null, vieja = !!v?.pos && ahora - Date.parse(v.pos.at) > v.viejaS * 1000;

  const falloDD = DD?.fase === "fallo", alcSin = d.alcSin, cambio = !!d.cambio, tarde = cerrado ? null : d.tarde;
  const propone = !!tarde?.nueva && !tarde.acepto && !tarde.paso, quedo = !!tarde?.acepto && !tarde.paso, atrasado = !!tarde && !propone && !quedo;
  const llego = dl && p.stage === "on_the_way" && !!p.repartidor?.llego && !DD;
  const paso = fin ? 4 : dl ? (p.stage === "on_the_way" ? (llego ? 3 : 2) : p.status === "confirmed" ? 1 : 0) : p.status !== "confirmed" ? 0 : p.stage === "ready" ? 3 : 1;
  const recibe = c.recibe, P = recibe && !recibe.borrado ? recibe.nombre.split(" ")[0]! : "";
  const q = (DD ? DD.dasher?.replace(/\.$/, "") : p.repartidor?.nombre) ?? E2("Tu repartidor", "Your driver");
  const aL = (h: string) => (!es ? h : /^1:/.test(h) ? `la ${h}` : `las ${h}`), puerta = ENT?.drop?.drop === "puerta";
  const codigo = dl && !cerrado && p.repartidor ? p.rep9n?.codigo ?? null : null;
  const cerca = !!v?.pos && !!v.destino && millas([v.pos.lat, v.pos.lng], v.destino) <= CERCA_MI;
  const arribaCod = !!codigo && !fin && !puerta && !DD && (paso === 3 || (paso === 2 && !vieja && !tarde && cerca));
  const exp = cerrado && (p.sinRespuesta || p.status === "expired");
  // El dinero de un pedido cerrado, en su caja: solo cuando el estado del cobro lo dice entero; si no, la frase de siempre queda arriba.
  const g = p.pago, tj = g?.tarjeta ?? E2("tarjeta", "card");
  const caja = !cerrado || alcSin ? null : !g ? { t: E2("No se cobró nada", "Nothing was charged"), d: "" } : g.estado === "released" ? { t: E2("No se cobró nada", "Nothing was charged"), d: E2(`Soltamos lo apartado en tu ${tj}.`, `We released the hold on your ${tj}.`) }
    : g.estado === "refunded" && g.devuelto ? { t: E2(`Te devolvemos ${g.devuelto}`, `We refund ${g.devuelto}`), d: E2(`Todo, a tu ${tj}. Llega en 3 a 5 días hábiles.`, `All of it, to your ${tj}. It arrives in 3 to 5 business days.`) } : null;

  const titulo = cerrado || falloDD || alcSin || propone ? c.titulo : cambio || tarde || d.viejo ? d.t : fin ? (dl ? E2("Entregado", "Delivered") : E2("Recogido", "Picked up"))
    : paso === 0 ? E2("Esperando que acepten", "Waiting for them to accept") : paso === 1 ? (P ? E2("Están preparando la comida", "The food is being prepared") : E2("Están preparando tu comida", "Your food is being prepared"))
    : paso === 3 ? (dl ? (P ? E2(`${q} llegó donde ${P}`, `${q} is at ${P}’s`) : d.t) : P ? E2("El pedido está listo", "The order is ready") : E2("Tu pedido está listo", "Your order is ready")) : d.t;
  const quieto = cerrado || falloDD || alcSin || cambio || propone || quedo, entregadoA = dl ? p.tiempos.delivered : p.tiempos.picked_up;
  const pil = quieto || fin || paso === 0 ? null : atrasado ? ["av", E2("Va con retraso", "Running late")] : paso === 3 ? (dl ? null : ["ok", E2("Listo", "Ready")]) : d.hora ? ["ok", E2("A tiempo", "On time")] : null;
  const hora: { k: string; v: string } | null = quieto ? null : atrasado ? { k: E2("Era para", "It was for"), v: es ? tarde!.era.es : tarde!.era.en }
    : fin ? (entregadoA ? { k: E2("A", "At"), v: aL(entregadoA) } : null) : paso === 3 ? (!dl && p.tiempos.ready ? { k: E2("Desde", "Since"), v: aL(p.tiempos.ready) } : null) : d.hora; /* esperando también: hoy ya dice para cuándo, y Pedido.tsx la quita si pueden contestar después */
  const desc = cambio || propone || quedo || alcSin || d.viejo ? d.sub : atrasado ? (tarde!.dd ? d.sub : E2(`Ya le avisamos a ${n.nombre}.`, `We already told ${n.nombre}.`))
    : falloDD ? E2("To'Latino lo está revisando: si el problema no fue tuyo, te devolvemos lo que corresponda.", "To’Latino is reviewing it: if the problem was not yours, we refund what applies.")
    : cerrado ? (!caja ? d.sub : exp ? E2(`${n.nombre} no aceptó tu pedido a tiempo.`, `${n.nombre} did not accept your order in time.`) : c.que)
    : fin ? (P ? E2(`Lo recibió ${P}.`, `${P} received it.`) : E2("Buen provecho.", "Enjoy.")) : paso === 0 ? d.sub
    : paso === 2 ? (vieja && v?.pos ? E2(`Última posición ${haceCuanto(v.pos.at, true, ahora)}. Puede que ${q} no tenga señal. Se actualiza sola.`, `Last seen ${haceCuanto(v.pos.at, false, ahora)}. ${q} may have no signal. It updates by itself.`) : !DD && ENT?.ext ? d.sub : "")
    : paso === 3 && dl ? (puerta ? E2("Lo está dejando en la puerta.", "Leaving it at the door.") : !codigo ? "" : P ? E2(`${P} le da el código y recibe la comida.`, `${P} gives the code and gets the food.`) : E2("Dale el código y recibe tu comida.", "Give the code and get your food.")) : "";

  const probar = () => void haySenal().then((hay) => { if (!hay) return; refrescar(router); avisar(E2("Al día otra vez", "Up to date again")); });
  const copiar = (x: string) => void navigator.clipboard?.writeText(x).then(() => avisar(E2("Código copiado", "Code copied")), () => undefined);
  const deOtra = (x: string) => (P ? <p className="lf-leg">{dl ? E2(`Pásaselo a ${P}: se lo piden al entregar. No le escribimos.`, `Pass it to ${P}: they will be asked for it at delivery. We don’t message them.`) : E2(`Pásaselo a ${P} para que lo recoja. No le escribimos.`, `Pass it to ${P} to pick it up. We don’t message them.`)} <button type="button" className="lc-lnk" onClick={() => copiar(x)}>{E2("Copiar", "Copy")}</button></p> : null);
  const cod = codigo ? <><CodigoLf data-codigo-cliente="" l={P ? E2(`Código para ${P}`, `Code for ${P}`) : E2("Tu código para recibir", "Your code to receive")} v={codigo} />{P ? deOtra(codigo) : <p className="lf-leg">{E2("Dáselo cuando tengas tu pedido en la mano.", "Give it once your order is in your hands.")}</p>}</> : null;
  const cab = (
    <div className="lv-k">
      <h2>{titulo}</h2>
      {pil || hora ? <p className="lv-h">{pil ? <span className="lf-est" data-tono={pil[0]}>{pil[1]}</span> : null}{hora ? <b>{hora.k} <span data-eta="">{hora.v}</span></b> : null}</p> : null}
      {desc ? <p className="lc-gris">{desc}</p> : null}
      {d.guarda ? <p data-guarda="" data-fuerte="">{d.guarda}</p> : null}{d.mas ? <p data-mas-min="" data-fuerte="">{d.mas}</p> : null}
      {sin ? <p role="alert" className="lf-err lv-r">{E2("Sin conexión.", "You’re offline.")} {E2(`Esto es de ${aL(cuando)}.`, `This is from ${cuando}.`)}<button type="button" className="lc-lnk" onClick={probar}>{E2("Probar otra vez", "Try again")}</button></p> : null}
      {arribaCod ? cod : null}
    </div>);

  /* Los pasos, con su icono y su hora. */
  const T = p.tiempos, L = dl ? [["reci", E2("Enviado", "Sent")], ["menu", E2("Cocina", "Kitchen")], ["moto", E2("En camino", "On the way")], ["casa", P ? E2("Su casa", "Their home") : E2("Tu casa", "Your home")]] as const
    : [["reci", E2("Enviado", "Sent")], ["menu", E2("Cocina", "Kitchen")], ["tienda", E2("Listo", "Ready")], ["bolsa", E2("Recogido", "Picked up")]] as const;
  const e = fin ? 4 : dl ? paso : paso === 3 ? 2 : paso;
  const horas = dl ? [T.sent ?? p.enviado, T.accepted, T.on_the_way, llego ? E2("Ya llegó", "Here now") : T.delivered] : [T.sent ?? p.enviado, T.accepted, T.ready, T.picked_up];
  const pasos: PasoLv[] = L.map(([i, t], x) => { const ya = x < e || e === 4, aq = x === e && e < 4; return { i, t, h: (ya || aq ? horas[x] : "") ?? "", ya, aq, lleno: x < e || e === 4 ? 100 : aq && x < 2 ? 50 : 0 }; });
  const linea: ReactNode = alcSin && d.pasos ? <div data-alcohol-pasos><PasosLf l={E2("Cómo va", "Progress")} pasos={d.pasos.map((x) => x.t)} horas={d.pasos.map((x) => x.hora ?? "")} ya={d.ya} avance={d.avance} /></div>
    : cerrado || falloDD || cambio || propone ? null : <PasosIconoLc l={E2("Cómo va", "Progress")} pasos={pasos} />;

  const alc = d.alc && !cerrado && !alcSin ? resumenAlcohol(d.alc, es) : null;
  const foto = p.rep9n?.foto ? `/api/entrega/foto/${p.rep9n.foto}` : DD?.fase === "entregado" ? DD.foto : null;
  const llegar = !dl && !cerrado && !fin && n.direccion && n.lat != null && n.lng != null ? () => abrirComoLlegar({ lat: n.lat!, lng: n.lng! }) : null;
  const recoge = dl || cerrado || fin || propone || cambio ? null : (<>
    {paso === 1 || paso === 3 ? <button type="button" className={paso === 3 && !P ? "lc-gde lv-j" : "lc-b2 lp-anc"} onClick={() => setEnsena(true)}>{P ? E2("Ver lo que se enseña", "See what to show") : E2("Enseñar al personal", "Show the staff")}</button> : null}
    <div className="lf-caja lv-q" data-recoges=""><Quien n="tienda" t={n.direccion ? n.nombre : n.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : n.nombre} d={n.direccion ? `${n.direccion}, ${n.zona}` : n.zona} />
      {p.pickupNote ? <p><b>{E2("Para recoger", "At pickup")}</b><br />{p.pickupNote}</p> : null}
      {llegar ? <button type="button" className="lc-b2 lp-anc" onClick={llegar}><Ico n="giro" s={18} />{E2("Cómo llegar", "Directions")}</button> : null}</div>
  </>);

  // Recién entregado, la propina va con quien lo lleva (un botón y su hoja); después, o si no lo llevó un repartidor, en la página.
  const tip = fin ? c.propina : null, tipQuien = tip && !tip.devuelta && tip.recien && tip.repartidor && p.repartidor && !DD ? tip : null, datosTip = { numero: p.numero, es, negocio: n.nombre, otra: !!recibe, alPedir: p.propina, conPedido: p.pago?.estado === "refunded", avisar };
  const quienD = E2(`Repartidor de ${n.nombre}`, `${n.nombre}’s driver`);
  const lleva = !dl || cerrado || falloDD ? null : DD ? (
    <div className="lf-caja lv-q" data-drive-lleva="">
      <Quien t={DD.fase === "entregado" ? E2("Entregado por DoorDash", "Delivered by DoorDash") : DD.dasher ? q : E2("DoorDash está buscando a alguien", "DoorDash is finding someone")} d={[E2("Lo lleva DoorDash", "Delivered by DoorDash"), DD.vehiculo].filter(Boolean).join(". ")} />
      {ENT?.seguimiento && !fin ? <div className="lv-b"><button type="button" className="lc-b2" onClick={() => window.open(ENT.seguimiento!, "_blank", "noopener,noreferrer")}><Ico n="mapa" s={19} />{E2("Ver el mapa", "See the map")}</button><button type="button" className="lc-b2" onClick={() => window.open(ENT.seguimiento!, "_blank", "noopener,noreferrer")}><Ico n="msj" s={19} />{E2("Contactar", "Contact")}</button></div> : null}
      {fin ? null : <p className="lf-leg">{E2("El contacto es por el enlace de DoorDash: no se comparte su teléfono.", "Contact goes through the DoorDash link: their phone number is not shared.")}</p>}
    </div>
  ) : p.repartidor ? (
    <div className="lf-caja lv-q">
      {d.contacto ? (d.contacto.chat != null ? <Contacto caja numero={p.numero} es={es} llamar={d.contacto.llamar} nombre={d.contacto.chat} d={quienD} /> : <SoloLlamar caja numero={p.numero} es={es} nombre={p.repartidor.nombre} d={quienD} />) : <Quien t={p.repartidor.nombre} d={quienD} />}
      {paso < 2 ? <p className="lf-leg">{E2(`${q} te lo lleva cuando esté listo.`, `${q} brings it when it is ready.`)}</p> : null}
      {tipQuien ? <div className="lv-b"><BotonPropina x={tipQuien} {...datosTip} califica={(x) => d.ve(`/n/${n.id}/resena?pedido=${encodeURIComponent(p.numero)}&e=${x}`)} /></div> : null}
    </div>) : null;

  const detalle = (
    <div className="lf-acc lv-d">
      {dl && !fin && !cerrado ? <FilaLf i="pin" t={d.calle ?? "—"} d={[ENT?.drop && (puerta ? E2("En la puerta", "At the door") : E2("En la mano", "Hand it to me")), ENT?.drop?.note].filter(Boolean).join(". ")} /> : null}
      <button type="button" className="lf-fila" data-tu-pedido="" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}><span className="lf-cir"><Ico n="bolsa" /></span><span className="lf-ft"><b>{E2("Tu pedido", "Your order")}</b><small>{p.count === 1 ? E2(`1 plato, ${p.total}`, `1 item, ${p.total}`) : E2(`${p.count} platos, ${p.total}`, `${p.count} items, ${p.total}`)}</small></span><span className="lv-ab"><Ico n="abajo" s={20} /></span></button>
      {abierto ? <div className="lv-de">{p.nota ? <p className="lc-gris">{E2("Tu nota: ", "Your note: ")}«{p.nota}»</p> : null}<CuentaPedido p={p} es={es} /><TrasPropina x={tip} es={es} /><p data-dinero="" className="lf-leg">{d.pagoL}</p></div> : null}
      {(!!p.pago && ["captured", "partially_refunded", "refunded"].includes(p.pago.estado)) || (!p.pago && fin && !p.noEntregado) ? <FilaLf i="reci" t={E2("Ver recibo", "View receipt")} onClick={() => setRecibo(true)} /> : null}
      <FilaLf i="msj" t={E2(`Escribir a ${n.nombre}`, `Message ${n.nombre}`)} onClick={() => d.ve(`/cuenta/mensajes/${n.id}?op=${encodeURIComponent(p.numero)}`)} />
      {d.llamar ? <FilaLf i="tel" t={E2(`Llamar a ${n.nombre}`, `Call ${n.nombre}`)} onClick={d.llamar} /> : null}
      {d.ayuda && !d.ayuda.a && (d.ayuda.puede || p.status === "done" || (p.status === "confirmed" && !d.luego)) ? <FilaLf i="ayu" t={E2("Ayuda", "Help")} onClick={() => d.ve(`/pedido/${p.numero}/ayuda`)} /> : null}
      {d.cancela ? <FilaLf i="x" t={d.cancela.l} d={d.cancela.d} onClick={() => d.ve(`/pedido/${p.numero}/cancelar`)} />
        : !cerrado && !fin && p.status === "confirmed" && !d.tarde?.puede || d.yaNo ? <FilaLf i="x" data-ya-no-cancela={d.yaNo ? "" : undefined} t={E2("Cancelar pedido", "Cancel order")} onClick={() => d.ve(`/pedido/${p.numero}/cancelar`)} /> : null}
    </div>);

  const cuerpo = (<>
    {linea}
    {d.franja}
    {d.tarde ? <TardeLimpia numero={p.numero} t={d.tarde} es={es} pago={p.pago} negocio={n.nombre} /> : null}
    {d.avisos.map((a) => <AvisoLf key={a.boton + a.t} data-aviso-ayuda="" tono="av" t={a.t}><button type="button" className="lc-b2" onClick={() => d.ve(a.href)}>{a.boton}</button></AvisoLf>)}
    {alc ? <AvisoLf data-alcohol-aviso={d.alc!.fase} t={alc.t} d={alc.s} /> : null}
    {d.sinAlergia && d.pendiente ? <AvisoLf data-alergia-no-llego="" tono="ro" alerta t={E2("Este pedido ya había entrado antes y no lleva tu petición de alergia como la escribiste al final.", "This order had already gone through and does not carry your allergy request as you last wrote it.")}
      d={p.status === "pending" ? E2(`Cancélalo sin costo y haz otro con tu petición, o llama a ${n.nombre} antes de que lo preparen.`, `Cancel it at no cost and place a new one with your request, or call ${n.nombre} before they prepare it.`) : E2(`Llama a ${n.nombre} ahora y diles tu alergia antes de comer.`, `Call ${n.nombre} now and tell them about your allergy before you eat.`)} /> : null}
    <MiAlergia d={d} />
    {caja ? <div className="lf-caja lv-m" data-devuelve=""><Ico n="ok" s={20} /><span><b>{caja.t}</b>{caja.d ? <small>{caja.d}</small> : null}</span></div> : null}
    {cerrado && !alcSin ? <button type="button" className="lc-gde lv-j" onClick={() => d.ve("/c/comida")}>{E2("Pedir en otro lugar", "Order somewhere else")}</button> : null}
    {arribaCod ? null : cod}
    {d.codigo ? <><CodigoLf data-codigo-recoger="" l={E2("Tu código para recoger", "Your pickup code")} v={d.codigo} />{deOtra(d.codigo)}</> : null}
    {recoge}
    {fin && dl && foto ? <button type="button" className="lf-caja lv-f" data-foto-entrega="" onClick={() => setVerFoto(true)}><Foto src={foto} alt="" ancho={96} /><b>{puerta ? E2("Lo dejó en tu puerta", "Left at your door") : E2("Ver la foto de la entrega", "See the delivery photo")}</b></button> : null}
    {lleva}
    {p.rep9n?.mensajes.length ? <section><h3>{E2("Tu repartidor te escribió", "Your driver wrote")}</h3>{p.rep9n.mensajes.map((x, i) => <p key={i}>{x.de ? `${x.de}: ` : ""}{x.t}</p>)}</section> : null}
    {foto && !(fin && dl) ? <button type="button" className="lc-b2 lp-anc" onClick={() => window.open(foto, "_blank", "noopener")}><Ico n="img" s={19} />{E2("Ver la foto de la entrega", "See the delivery photo")}</button> : null}
    {!DD && ENT?.seguimiento && !cerrado && !fin ? <button type="button" className="lc-b2 lp-anc" onClick={() => window.open(ENT.seguimiento!, "_blank", "noopener,noreferrer")}><Ico n="mapa" s={19} />{E2(`Seguir en ${ENT.ext ?? "la app"}`, `Track on ${ENT.ext ?? "the app"}`)}</button> : null}
    <MiAyuda d={d} />
    {d.luego ? <p data-si-algo-sale-mal="" className="lf-leg">{dl ? E2("¿No llegó o algo vino mal? Pide ayuda aquí mismo, en tu pedido: el botón sale cuando pase tu hora o cuando lo recibas. Tienes 7 días.", "It didn’t arrive or something was wrong? Ask for help right here, in your order: the button shows once your time passes or when you get it. You have 7 days.")
      : E2("¿No estaba listo o algo salió mal? Pide ayuda aquí mismo, en tu pedido: el botón sale desde tu hora. Tienes 7 días.", "It wasn’t ready or something went wrong? Ask for help right here, in your order: the button shows from your pickup time. You have 7 days.")}</p> : null}
    {p.status === "done" ? <Califica es={es} manda={(x) => d.ve(`/n/${n.id}/resena?pedido=${encodeURIComponent(p.numero)}&e=${x}`)} /> : null}
    {tip && !tipQuien ? <PropinaDespues x={tip} {...datosTip} /> : null}
    {fin || cerrado ? <button type="button" className={cerrado || p.status === "done" ? "lc-b2 lp-anc" : "lc-gde lp-otra"} onClick={d.otraVez}>{E2("Volver a pedir", "Order again")}</button> : null}
    {d.sinCopiar ? <p role="alert" ref={verAviso} className="lf-err">{d.sinCopiar}</p> : null}
    {recibe ? <div className="lf-caja lv-q" data-recibe={recibe.borrado ? "borrado" : ""}><Quien t={recibe.borrado ? E2("Fue para otra persona", "It was for someone else") : E2(`Lo recibe ${recibe.nombre}`, `${recibe.nombre} receives it`)}
      d={recibe.borrado ? E2("Sus datos ya se borraron.", "Their details were already deleted.") : [recibe.telefono && telefono(recibe.telefono), recibe.nota && `«${recibe.nota}»`].filter(Boolean).join(". ")} /></div> : null}
    {detalle}
  </>);

  const conMapa = d.mapa || llego && !!v && !cerrado;
  return (
    <div data-lc="" data-pantalla="APP-NEG-PEDIDO" className="lf-raiz">
      <VivoLc cabeza={<BarraLf fija={false} t={E2(`Pedido #${p.numero}`, `Order #${p.numero}`)} atrasL={d.volverL} onAtras={d.volver} />}
        fondo={(tapa) => (conMapa && v ? <Mapa v={v} tapa={tapa} quien={q} es={es} vieja={vieja} /> : <div className="lv-ilu" style={{ paddingBottom: tapa }}>{d.dib}</div>)}
        etiqueta={E2("Tu pedido", "Your order")} subir={E2("Subir la hoja", "Pull the sheet up")} bajar={E2("Bajar la hoja", "Pull the sheet down")} cab={cab}>{cuerpo}</VivoLc>
      {recibo ? <Hoja t={E2(`Recibo #${p.numero}`, `Receipt #${p.numero}`)} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setRecibo(false)}><div className="lp-rec"><b>{n.nombre}</b>{n.direccion ? <small>{n.direccion}</small> : null}{p.enviadoDia ? <small>{p.enviadoDia.charAt(0).toUpperCase() + p.enviadoDia.slice(1)}</small> : null}{p.tiempos.sent ?? p.enviado ? <small>{E2(`Enviado a ${aL((p.tiempos.sent ?? p.enviado)!)}`, `Sent at ${p.tiempos.sent ?? p.enviado}`)}</small> : null}{fin && entregadoA ? <small>{dl ? E2(`Entregado a ${aL(entregadoA)}`, `Delivered at ${entregadoA}`) : E2(`Recogido a ${aL(entregadoA)}`, `Picked up at ${entregadoA}`)}</small> : null}</div>
        <div><CuentaPedido p={p} es={es} /><TrasPropina x={tip} es={es} /></div><p className="lf-leg">{d.pagoL}</p></Hoja> : null}
      {ensena ? <Hoja t={n.nombre} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setEnsena(false)} pie={<button type="button" className="lc-gde" onClick={() => setEnsena(false)}>{E2("Cerrar", "Close")}</button>}>
        <div className="lv-e" data-ensena=""><h2>{P ? recibe!.nombre : c.persona}</h2><div className="lv-e2"><div><small>{E2("Pedido", "Order")}</small><b>#{p.numero}</b></div>{d.codigo ? <div><small>{E2("Código", "Code")}</small><b>{d.codigo}</b></div> : null}</div>
          {/* Sin precios, teléfono ni alergias: de cada línea, la cantidad, el plato y sus opciones (la nota escrita no va). */}
          <ul>{p.lineas.map((l, i) => { const o = l.sum.split(" · ").filter((x) => x && !x.startsWith("“")).join(", "); return <li key={i}><b>{l.q}</b><span>{l.name}{o ? <small>{o}</small> : null}</span></li>; })}</ul></div></Hoja> : null}
      {verFoto && foto ? <Hoja t={E2("Foto de la entrega", "Delivery photo")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setVerFoto(false)}><Foto className="lv-grande" src={foto} alt="" sizes="(min-width: 1024px) 480px, 100vw" />{entregadoA ? <p className="lc-gris">{entregadoA}</p> : null}</Hoja> : null}
      {aviso}
    </div>);
}
