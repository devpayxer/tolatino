"use client";
/* 30 dic (MG) · Pedir al por mayor, con el diseño nuevo: las cajas, el día y la hora, y revisar con los datos del negocio y el pago. Como Faire y WebstaurantStore (cajas con su precio por unidad,
   el mínimo a la vista y el escalón que sigue). Todo (cuentas, plazos y lo que se envía) sale de usePedidoMayoreo. */
import { volverA } from "@/lib/volver-atras";
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, CampoLf, CantidadLf, DiasLf, FilaLf, HorasLf, Ico, OpcionLf, UnaDeLf } from "@tolatino/ui/limpio-formas";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { usd } from "@/lib/dinero-comun";
import { diaTexto } from "@/lib/encargos-comun";
import { porUnidad } from "@/lib/mayoreo-comun";
import { cajasTexto, porUnaTexto, vieneTexto } from "@/lib/mayoreo-texto";
import { opcionesTexto } from "@/lib/merc-texto";
import { diaSemana } from "@/lib/plazo-txt";
import { refrescar } from "@/lib/nativo/senal";
import { MetodoPago, tarjetaL } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { verAviso } from "@/lib/ver-aviso";
import { Flujo, NotaL, TotalL } from "../limpio/Flujo";
import { siguienteTexto } from "../Mayoreo";
import { useHojaNegocio, usePedidoMayoreo, type PropsHojaNegocio, type PropsPedidoMayoreo } from "./PedidoMayoreo";

const com = (x: string) => x.replace(/ · /g, ", ");
export function MayoreoL(pr: PropsPedidoMayoreo) {
  const v = usePedidoMayoreo(pr), { cat, es, yo, pago, E2, nm, router, biz, C, dl, comp, dias, dia, horas, horaOk, franja, local, conTarjeta, tarjeta, tarjetas, miss } = v;
  if (!v.lines) return <div data-lc="" className="lf-raiz" />;
  const volver = () => volverA(router, `/n/${biz}?tab=svc`), hay = C.n > 0, dirs = () => router.push("/cuenta/direcciones");
  if (!hay) return <Flujo es={es} pantalla="APP-NEG-MAY-PEDIDO" etiqueta="APP-NEG-MAY-PEDIDO" titulo={E2("Tu compra", "Your order")} volver={volver} barra={null} error={v.error} izq={<div className="lcf-tr lcf-nada" data-may-cajas=""><Ico n="bolsa" s={44} /><h2>{E2("Tu compra está vacía", "Your order is empty")}</h2><button type="button" className="lc-gde" onClick={volver}>{E2("Ver productos", "See products")}</button></div>} capas={<>{v.V.hoja}{v.llave.hoja}</>} />;
  const como = <div className="lcf-tr">{cat.recoger && cat.entrega.on ? <UnaDeLf ancho l={E2("Cómo lo recibes", "How you get it")} ops={[{ k: "delivery", t: "Delivery", d: v.envio ? usd(v.envio) : dl ? E2("Gratis", "Free") : undefined, on: dl, onClick: () => { v.setModo("delivery"); v.setError(null); } }, { k: "pickup", t: E2("Recoger", "Pickup"), d: E2("Gratis", "Free"), on: !dl, onClick: () => { v.setModo("pickup"); v.setError(null); } }]} /> : null}
    {dl ? <>{!cat.entrega.dir ? <p role="alert" className="lf-err">{cat.entrega.motivo ? nm(cat.entrega.motivo) : E2("Agrega tu dirección.", "Add your address.")}</p> : null}<FilaLf i={cat.entrega.dir ? "pin" : "mas"} t={cat.entrega.dir ? cat.entrega.dir.street : E2("Mis direcciones", "My addresses")} onClick={dirs} /><p className="lf-leg">{E2("La lleva el negocio en su camión.", "The business delivers it with its own truck.")}</p></>
      : <FilaLf i="pin" t={cat.negocio.dir.replace(/,? Hazleton,? PA.*$/i, "") || cat.negocio.nombre} onClick={() => abrirComoLlegar({ dir: cat.negocio.dir || cat.negocio.nombre })} der={<span className="lc-b2">{E2("Cómo llegar", "Directions")}</span>} />}{!dl && cat.entrega.on === false ? <p className="lf-leg">{E2("Este mayorista no hace entregas en línea.", "This wholesaler does not deliver online.")}</p> : null}</div>;
  const cuando = <section className="lcf-tr" data-para-cuando=""><h2>{dl ? E2("¿A qué hora te la llevan?", "What time should it arrive?") : E2("¿A qué hora pasas?", "What time do you come?")}</h2>{dias.length ? <DiasLf bajo l={E2("Día", "Day")} dias={dias.map((d) => ({ id: d.fecha, dow: diaSemana(new Date(`${d.fecha}T12:00:00Z`).getUTCDay(), es).slice(0, 3), num: String(Number(d.fecha.slice(8))) }))} sel={dia?.fecha ?? null} onSel={(x) => { v.setFecha(x); v.setHora(""); v.setError(null); }} /> : <p className="lc-gris">{E2("No hay horas en los próximos días.", "There are no times in the coming days.")}</p>}
      {dia ? <><p className="lc-gris" data-dia-elegido="">{nm(diaTexto(dia.fecha))}</p><HorasLf dos={dl} l={E2("Hora", "Time")} horas={horas.map((h) => ({ id: h, t: franja(h) }))} sel={horaOk || null} onSel={(h) => { v.setHora(h); v.setError(null); }} /></> : null}</section>;
  const cajas = <section className="lcf-tr" data-may-cajas=""><h2>{E2("Lo que llevas", "What you are getting")}</h2><ul className="lcf-arts">{C.L.map((x, i) => <li key={`${x.l.item}-${i}`} data-linea={x.p.id}><span className="lcf-at"><b>{nm(x.p.nombre)}</b><small>{com(vieneTexto(x.p, es))}</small>{x.E.ok && x.E.ops.length ? <small>{com(opcionesTexto(x.E.ops, es, false))}</small> : null}{x.l.nota ? <small>«{x.l.nota}»</small> : null}
      <small><span data-cajas="">{cajasTexto(x.p.empaque, x.l.q, es)}</span>{E2(" a ", " at ")}{usd(x.unit)}, {com(porUnaTexto(porUnidad(x.unit, x.p.trae), x.p, es))}</small><small>{usd(x.unit * x.l.q)}</small>{siguienteTexto(x.p, x.cajas, es) ? <small className="lcf-vi">{siguienteTexto(x.p, x.cajas, es)}</small> : null}</span>
      <CantidadLf q={x.l.q} menosL={E2(`Una menos de ${x.p.nombre.es}`, `One less ${nm(x.p.nombre)}`)} masL={E2(`Una más de ${x.p.nombre.es}`, `One more ${nm(x.p.nombre)}`)} onMenos={() => v.cambiar(i, -1)} onMas={() => v.cambiar(i, 1)} /></li>)}</ul>
    <button type="button" className="lc-lnk lcf-mas" onClick={volver}><Ico n="mas" s={18} />{E2("Agregar algo más", "Add something else")}</button></section>;
  const negocio = yo ? <div className="lcf-tr" data-may-negocio=""><FilaLf i={comp ? "tienda" : "mas"} t={comp ? com(`${comp.nombre}${comp.giro ? `, ${comp.giro}` : ""}`) : E2("Datos de tu negocio", "Your business details")} d={comp ? `${comp.calle}, ${comp.ciudad}, ${comp.estado} ${comp.zip}` : cat.soloNegocios ? E2("Este mayorista vende solo a negocios: pide tus datos antes de enviar.", "This wholesaler sells to businesses only: fill in your details first.") : E2("Opcional: salen en tu factura.", "Optional: they show on your invoice.")} onClick={() => v.setHojaN(true)} />
      <NotaL l={E2("Tu número de orden", "Your order number")} es={es} value={v.orden} onCambio={v.setOrden} tope={30} /></div> : null;
  const nota = yo ? <NotaL l={E2("Nota para el negocio", "Note for the business")} es={es} value={v.nota} onCambio={v.setNota} tope={140} ph={dl ? E2("Tocar el timbre de atrás", "Ring the back doorbell") : E2("Paso con mi carrito", "I will come with my cart")} /> : null;
  const op = (on: boolean, k: Parameters<typeof v.setPayK>[0], t: string, d?: string) => <OpcionLf tipo="radio" nombre="pago" on={on} onCambio={() => { v.setPayK(k); v.setError(null); }} t={t} d={d} />;
  const formas = <section className="lcf-tr" data-may-pago=""><h2 id="may-pago">{E2("Cómo pagas", "How you pay")}</h2>{dl ? null : <div role="radiogroup" aria-labelledby="may-pago">{pago && cat.formas.tarjeta ? op(conTarjeta, "card", E2("Con tarjeta", "By card"), E2("Se cobra cuando aceptan", "Charged when they accept")) : null}
      {cat.formas.efectivo ? op(local === "efectivo", "efectivo", E2("En la caja, al recoger", "At the register, at pickup"), E2("Efectivo", "Cash")) : null}{cat.formas.tarjetaLocal ? op(local === "tarjeta", "tarjeta", E2("En la caja, al recoger", "At the register, at pickup"), E2("Tarjeta", "Card")) : null}</div>}
    {conTarjeta && pago ? <div data-screen-label="Mayoreo · tarjeta"><FilaLf i={tarjeta ? "tarj" : "mas"} t={tarjeta ? com(tarjetaL(tarjeta)) : E2("Agrega una tarjeta", "Add a card")} d={E2("Hoy solo se retiene", "Only held today")} onClick={() => v.setHojaT(true)} der={<span className="lc-b2">{tarjeta ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>} /></div> : null}</section>;
  const revisar = <div data-may-revisar=""><TotalL t="Total" filas={v.filas.map(([k, x], i): [string, string] => [i ? k.replace("Cargo de servicio (de To’Latino)", "Servicio, de To’Latino") : E2("Productos", "Items"), x])} total={["Total", <span key="t" data-may-total="">{usd(v.total)}</span>]} tras={conTarjeta ? [E2("Se retiene hoy", "Held today"), usd(v.total)] : null}>
    <p className="lf-leg">{conTarjeta ? E2("Se cobra cuando el mayorista acepte. Si no acepta, se suelta y no se cobra nada.", "You are charged when the wholesaler accepts. If they do not, it is released and nothing is charged.") : E2("Pagas en la caja, al recoger.", "You pay at the register, at pickup.")}{v.minimo ? E2(` El mínimo es de ${usd(v.minimo)}.`, ` The minimum is ${usd(v.minimo)}.`) : ""}</p><p className="lf-leg">{v.condiciones.slice(2).map(([k, x]) => `${k}${/^(en|within)$/.test(k.split(" ").pop()!) ? " " : ": "}${x.charAt(0).toLowerCase()}${x.slice(1)}.`).join(" ")}</p></TotalL></div>;
  const avisos = <>{v.cambios.length ? <div role="status"><AvisoLf data-may-cambios="" tono="av" t={E2("Esto cambió", "This changed")}><ul>{v.cambios.map((c) => <li key={c}>{c}</li>)}</ul></AvisoLf></div> : null}
    {cat.sinRecoger ? <AvisoLf tono="av" t={E2(`En los últimos ${cat.sinRecoger.dias} días dejaste sin recoger ${cat.sinRecoger.veces} pedidos al por mayor. El mayorista lo verá antes de decidir si acepta este.`, `In the last ${cat.sinRecoger.dias} days you left ${cat.sinRecoger.veces} wholesale orders uncollected. The wholesaler will see that before deciding whether to accept this one.`)} /> : null}</>;
  const envL = v.ocupado ? E2("Enviando", "Sending") : yo ? E2("Enviar mi compra", "Send my order") : E2("Entra para enviar", "Sign in to send"), f = v.falta ? E2(`Faltan ${usd(v.falta)}`, `${usd(v.falta)} to go`) : !dia || !horaOk ? E2("Escoge la hora", "Choose the time") : miss[0]?.replace(/\.$/, "") ?? null;
  return <Flujo es={es} pantalla="APP-NEG-MAY-PEDIDO" etiqueta="APP-NEG-MAY-PEDIDO" barraEtiqueta="Pedido al por mayor · barra" titulo={E2("Tu compra", "Your order")} sub={cat.negocio.nombre} volver={volver} error={v.error}
    izq={<>{como}{cuando}{cajas}{negocio}{nota}{formas}</>} lado={<>{revisar}{avisos}</>} barra={{ v: usd(v.total), cta: envL, al: () => void v.enviar(), off: v.ocupado || miss.length > 0, falta: f }}
    capas={<>{v.V.hoja}{v.llave.hoja}{v.hojaN ? <NegocioL es={es} v={comp} onClose={() => v.setHojaN(false)} onGuardado={(c) => { v.setComp(c); v.setHojaN(false); v.setError(null); refrescar(router); }} onQuitado={() => { v.setComp(null); v.setHojaN(false); refrescar(router); }} /> : null}
      {v.hojaT && pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={v.declinada} modo={pago.modo} pk={pago.pk} nota={v.notaT} onClose={() => v.setHojaT(false)} onUsar={(t, nueva) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) v.setTarjetas((L) => [nueva, ...L]); v.setTarjeta(t); v.setHojaT(false); v.setDeclinada(null); }} /> : null}</>} />;
}

/* «Los datos de tu negocio»: se piden una vez y se copian al pedido. To'Latino no los verifica. */
function NegocioL(p: PropsHojaNegocio) {
  const { E2, f, setF, mal, ocupado, quita, campos, guardar, quitar } = useHojaNegocio(p);
  return <Hoja t={E2("Los datos de tu negocio", "Your business details")} cerrarL={E2("Cerrar", "Close")} onCerrar={p.onClose} data-screen-label="Mayoreo · datos de tu negocio" pie={<button type="button" className="lc-gde" disabled={ocupado} onClick={() => void guardar()}>{E2("Guardar", "Save")}</button>}>
    <p className="lc-gris">{E2("Los ve el mayorista de tu pedido y salen en tu factura. El teléfono no sale en la factura: lo ve mientras el pedido está en curso y un día más.", "The wholesaler of your order sees them and they show on your invoice. The phone is not on the invoice: they see it while the order is open and one more day.")}</p>
    {campos.map(([k, l, max]) => <CampoLf key={k} l={l} value={f[k]} maxLength={max} onChange={(e) => setF({ ...f, [k]: e.target.value })} error={mal?.campo === k ? mal.msg : null} />)}
    {mal && !mal.campo ? <p role="alert" ref={verAviso} className="lf-err">{mal.msg}</p> : null}
    {quita ? <p className="lf-leg">{E2("Se borran de tu cuenta. Los pedidos que ya hiciste conservan los suyos para su factura.", "They are deleted from your account. Orders you already placed keep theirs for the invoice.")}</p> : null}
    {p.v ? <button type="button" className="lc-lnk" disabled={ocupado} onClick={() => void quitar()}>{quita ? E2("Sí, quitar", "Yes, remove") : E2("Quitar mis datos", "Remove my details")}</button> : null}</Hoja>;
}
