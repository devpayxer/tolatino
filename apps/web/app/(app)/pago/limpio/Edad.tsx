"use client";
/* 30 dic (LV, MG) · El paso de la edad al pagar un pedido con alcohol, con el dibujo aprobado (interruptor cliente.limpio). Mismas reglas que EdadAlcohol.tsx: la fecha vive solo mientras se
   escribe, se manda una vez y el servidor decide. */
import { CampoLf, OpcionLf } from "@tolatino/ui/limpio-formas";
import { estadoFecha, fechaTecleada } from "@/lib/alcohol-pantallas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";

export function EdadLimpia({ es, t, vigente, fecha, setFecha, confirma, setConfirma, entrega, err, quitar }: { es: boolean; t: string; vigente: boolean | null; fecha: string; setFecha: (v: string) => void; confirma: boolean; setConfirma: (v: boolean) => void; entrega: "delivery" | "pickup"; err: string | null; quitar?: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), pide = vigente !== true, e = estadoFecha(fecha);
  return (
    <section data-alcohol-edad data-screen-label="Pago · confirma tu edad" className="lf-caja lf-aire"><h3>{t}</h3>
      <p>{E2("Ten a la mano tu identificación vigente con foto. Quien reciba tiene que ser la persona del pedido y tener 21 años o más.", "Have your valid photo ID ready. Whoever receives it must be the person who ordered and be 21 or older.")}</p>
      {pide ? <CampoLf l={E2("Fecha de nacimiento", "Date of birth")} inputMode="numeric" value={fecha} maxLength={10} autoComplete="off" onChange={(x) => setFecha(fechaTecleada(x.target.value))} placeholder={E2("MM/DD/AAAA", "MM/DD/YYYY")}
        error={e === "invalida" ? E2("Esa fecha no existe. Revisa el mes, el día y el año.", "That date does not exist. Check the month, day and year.") : null} ayuda={E2("Solo la usamos para comprobar tu edad y no la guardamos. Guardamos únicamente que tienes 21 o más.", "We only use it to check your age and we do not keep it. We only keep that you are 21 or older.")} />
        : <p role="status" data-alcohol-edad-ok className="lf-leg">{E2("Ya confirmaste que tienes 21 años o más. No hace falta escribir tu fecha otra vez.", "You already confirmed you are 21 or older. There is no need to enter your date again.")}</p>}
      <OpcionLf tipo="checkbox" data-alcohol-confirma="" on={confirma} onCambio={() => setConfirma(!confirma)} t={E2("Yo recibo el pedido y tengo 21 años o más", "I receive the order and I am 21 or older")}
        d={pide ? E2("Confirmo que la fecha es la mía y que mostraré mi identificación.", "I confirm the date is mine and I will show my ID.") : E2("Mostraré mi identificación.", "I will show my ID.")} />
      {err ? <p role="alert" ref={verAviso} data-alcohol-aviso="edad" className="lf-err">{err}</p> : null}
      <p className="lf-leg">{entrega === "delivery" ? E2("Si no hay identificación, el alcohol cerrado vuelve a la tienda y te devolvemos su precio. Se cobran la comida, la entrega, el cargo de servicio y la propina.", "If there is no ID, the sealed alcohol goes back to the store and we refund its price. Food, delivery, the service fee and the tip are charged.")
        : E2("Si no hay identificación, el alcohol se queda en la tienda y no se te cobra. Lo demás de tu pedido se entrega.", "If there is no ID, the alcohol stays at the store and is not charged. The rest of your order is handed over.")}</p>
      {quitar ? <button type="button" className="lc-lnk" onClick={quitar}>{E2("Quitar el alcohol y seguir", "Remove the alcohol and continue")}</button> : null}
    </section>);
}
