"use client";
/* 30 dic (MF) · Pagar los boletos en la app nueva. El tiempo, el total, la tarjeta, la hoja del banco y el cobro son los de ../pagar/[apartado]/Pagar.tsx: aquí solo se pinta. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { BarraAtras, Renglon } from "@tolatino/ui/limpio-mas";
import { enFrase } from "@tolatino/ui/limpio-cliente";
import { dinero } from "@/lib/evt-comun";
import { verAviso } from "@/lib/ver-aviso";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { TarjetasLimpias } from "../../pago/limpio/Tarjetas";
import type { CtxPagar } from "../pagar/[apartado]/Pagar";
import { CabezaEvento, Kv, sinPunto, tarjetaN } from "./PiezasBoletos";

export function PagarVista({ laHoja, p, es, seg, mmss, fin, error, ocupado, nombres, setNombre, etiquetas, tarjeta, tarjetaTxt, rechazada, hayTarjetas, listo, soloTarjeta, abrirTarjeta, pagar, cambiar, volverElegir }: CtxPagar) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), agrega = hayTarjetas ? E2("Elegir tarjeta", "Choose card") : E2("Agregar tarjeta", "Add card");
  const boton = <button type="button" className="lc-gde lc-bar" disabled={(!listo && !soloTarjeta) || ocupado} onClick={() => (soloTarjeta ? abrirTarjeta() : pagar())}><span>{soloTarjeta ? agrega : ocupado ? E2("Pagando…", "Paying…") : E2("Pagar", "Pay")}</span>{" "}<span>{dinero(p.total)}</span></button>;
  return (
    <div data-lc="" data-eventos-nuevo="" data-screen-label="APP-EVT-PAGO"><div className="lc-pag lc-pagr" data-barra="">
      <BarraAtras t={E2("Pagar", "Pay")} volver={E2("Volver", "Back")} al={cambiar} /><p className="lc-gris lc-paso">{E2("Paso 2 de 2", "Step 2 of 2")}</p>
      <div className="lc-dosc"><div>
        {error && !fin ? <div role="alert" ref={verAviso} className="lc-peli"><p>{error}</p></div> : null}
        {fin ? <div role="alert" ref={verAviso} data-estado="vencido" className="lc-peli"><p><b>{E2("Ya no están guardados.", "No longer held.")}</b> {error ?? (p.espera && p.estado === "expired" ? E2("Tu turno venció y el lugar pasó a la siguiente persona. No se cobró nada.", "Your turn expired and the spot went to the next person. Nothing was charged.") : E2("Soltaste estos boletos. No se cobró nada.", "You let these tickets go. Nothing was charged."))}</p><div><button type="button" className="lc-b1" onClick={volverElegir}>{E2("Volver a elegir", "Pick again")}</button></div></div>
          : <div className={`lc-relo${seg < 60 ? " lc-av" : ""}`} role="timer" data-screen-label="Pago · apartado"><Ic n="hora" s={20} /><p>{seg > 0 ? <><b>{mmss}</b> {p.espera ? E2("Es tu turno. Te guardamos el lugar", "It is your turn. We are holding your spot") : E2("Te guardamos los boletos", "We are holding your tickets")}</> : p.espera ? E2("Se acabó tu turno: el lugar pasa a la siguiente persona de la lista.", "Your turn is over: the spot goes to the next person on the list.") : E2("Se acabó el tiempo: al pagar intentamos guardarlos otra vez.", "Time is up: when you pay we try to hold them again.")}</p></div>}
        <CabezaEvento img={p.evento.img} title={p.evento.title} cuando={enFrase(p.evento.cuando)} lugar={p.evento.venue}>{fin ? null : <button type="button" className="lc-b2" onClick={cambiar}>{E2("Cambiar", "Change")}</button>}</CabezaEvento>
        {etiquetas.length ? <section data-screen-label="Pago · nombres"><h2 className="lc-h2c">{E2("Nombre en cada boleto", "Name on each ticket")} <em className="lc-ln">{E2("si quieres", "optional")}</em></h2>
          {etiquetas.map((l, i) => <label key={i} className="lc-campo"><b>{sinPunto(l)}</b><input value={nombres[i] ?? ""} maxLength={40} onChange={(e) => setNombre(i, e.target.value)} placeholder={E2("A nombre de…", "Name…")} autoComplete="off" /></label>)}</section> : null}
        <section data-screen-label="Pago · método de pago"><h2 className="lc-h2c">{E2("Cómo pagas", "How you pay")}</h2>
          <Renglon ic="tarj" t={tarjetaTxt ? tarjetaN(tarjetaTxt) : agrega} d={rechazada ? <span className="lc-cer">{E2("Tu banco la rechazó. Cambia de tarjeta.", "Your bank declined it. Change card.")}</span> : tarjeta ? E2("Se cobra ahora", "Charged now") : E2("Crédito o débito. Se cobra ahora.", "Credit or debit. Charged now.")}
            der={<span className="lc-b2">{tarjeta ? E2("Cambiar", "Change") : hayTarjetas ? E2("Elegir", "Choose") : E2("Agregar", "Add")}</span>} al={abrirTarjeta} /></section>
        <section data-screen-label="Pago · antes de pagar"><h2 className="lc-h2c">{E2("Antes de pagar", "Before you pay")}</h2><ul className="lc-regl lc-pun">
          <li>{E2("El precio que ves es el que pagas: cargos incluidos. En la puerta no se venden boletos ni se cobra nada más.", "The price you see is what you pay: fees included. No tickets are sold and nothing extra is charged at the door.")}</li>
          <li>{E2("Devolución total si el evento se cancela.", "Full refund if the event is cancelled.")}</li>
          <li>{E2("Tu QR es la entrada; no hace falta imprimir. Si no hay señal, el código funciona igual.", "Your QR is your entry; no need to print. Without signal, the code still works.")}</li>
          {p.evento.edad >= 18 ? <li>{E2(`Es ${p.evento.edad}+: si en la puerta no muestras ID, no entras.`, `It is ${p.evento.edad}+: if you do not show ID at the door, you do not get in.`)}</li> : null}</ul></section>
      </div>
      <aside className="lc-lado lc-sal lc-lsi" data-screen-label="Pago · resumen"><h2>{E2("Tu orden", "Your order")}</h2>
        {p.lineas.map((l, i) => <Kv key={i} k={<>{l.q} {sinPunto(l.n)}{l.k === "m" ? <small>{E2(`Depósito, ${l.seats} entradas incluidas`, `Deposit, ${l.seats} entries included`)}</small> : null}</>} v={dinero(l.unit * l.q)} />)}
        {p.descuento ? <Kv k={E2("Código de descuento", "Discount code")} v={`-${dinero(p.descuento)}`} /> : null}<Kv k={E2("Cargos de servicio", "Service fees")} v={E2("Incluidos", "Included")} /><Kv t k="Total" v={dinero(p.total)} />
        <p className="lc-gris lc-leg">{E2("Se cobra ahora en tu tarjeta. Nada más en la puerta.", "Charged now to your card. Nothing extra at the door.")}</p><div className="lc-solo-c lc-mt">{boton}</div></aside></div>
      <div className="lc-barra lc-solo">{boton}</div>
    </div>{laHoja(TarjetasLimpias)}</div>);
}
