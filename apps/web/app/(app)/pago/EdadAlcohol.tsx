"use client";
/* 9al-8 (decisión BQ y F3; plan docs/diseno/plan/alcohol.md §4.2, §7.3; maqueta app/diseno-alcohol/EdadPago.tsx, aprobada con «Ok todas») · El paso de la edad al
   pagar un pedido con alcohol, compuesto con las piezas del sistema (el campo de PanelBloques, Button, Icon), y el aviso de por qué no se puede pedir el alcohol.
   Lo comparten el pago de la comida (n/[id]/pagar) y el del mercado (n/[id]/mercado). F3: la fecha de nacimiento se pide, se manda UNA vez al servidor y ahí se
   olvida (lib/alcohol-edad.ts: a la base va solo «ok» o «menor»); aquí vive solo mientras la persona escribe, nunca en el teléfono (ni localStorage ni la URL).
   Accesibilidad: el campo tiene su etiqueta («Fecha de nacimiento»), teclado numérico y la «/» se pone sola; el aviso de un problema es un role=alert; «Soy quien
   recibe» es un checkbox con aria-checked. El sistema no trae campo de fecha propio ni deja pedir autocompletar «bday» (pieza que falta, plan §7.5 #1). */
import * as UI from "@tolatino/ui";
import { PanelBloques } from "@tolatino/ui";
import type { ComponentType } from "react";
import { bi, estadoFecha, fechaTecleada, salidaDeMotivo, textoAlcohol, type Bi } from "@/lib/alcohol-pantallas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";

type N = "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-ink/[.07] bg-white";

/* Un aviso (rojo o de información) con la forma del resto del pago. */
export function AvisoAlcohol({ tono = "danger", icon = "warning", t, s, children, id }: { tono?: "danger" | "info"; icon?: string; t: string; s?: string; children?: React.ReactNode; id?: string }) {
  return (
    <div role={tono === "danger" ? "alert" : "status"} ref={tono === "danger" ? verAviso : undefined} data-alcohol-aviso={id} className={`rounded-2xl border px-[15px] py-3.5 ${tono === "danger" ? "border-danger/25 bg-danger/[.08]" : "border-ink/[.08] bg-white"}`}>
      <div className="flex items-start gap-[11px]">
        <span className="grid flex-none pt-px"><Icon name={icon} size={17} color={tono === "danger" ? "var(--tl-danger)" : "var(--tl-ink)"} /></span>
        <div className="min-w-0">
          <div className={`text-[13.5px] font-bold leading-[1.4] ${tono === "danger" ? "text-danger" : "text-ink"}`}>{t}</div>
          {s ? <div className="mt-[3px] text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/[.72]">{s}</div> : null}
        </div>
      </div>
      {children}
    </div>);
}

/* El paso de la edad. `vigente`: la persona ya declaró 21+ y la base lo recuerda (alcohol_edad_recordar_dias): no se pide otra vez la fecha. */
export function EdadAlcohol({ es, vigente, fecha, setFecha, confirma, setConfirma, entrega, errorEdad }: {
  es: boolean; vigente: boolean | null; fecha: string; setFecha: (v: string) => void; confirma: boolean; setConfirma: (v: boolean) => void; entrega: "delivery" | "pickup"; errorEdad?: string | null;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const est = estadoFecha(fecha);
  const pide = vigente !== true;
  return (
    <div data-alcohol-edad data-screen-label="Pago · confirma tu edad" className={`${caja} flex flex-col gap-3.5 p-4`}>
      <div className={K}>{E2("CONFIRMA TU EDAD", "CONFIRM YOUR AGE")}</div>
      <div className="font-display text-[18px] font-extrabold leading-[1.2] tracking-[-0.02em]">{E2("Tu pedido lleva alcohol", "Your order has alcohol")}</div>
      {pide ? (
        <>
          <div className="text-[13px] font-medium leading-[1.55] text-ink/[.78]">{E2("Para pedirlo debes tener 21 años o más. Escribe tu fecha de nacimiento: solo la usamos para comprobarlo y no la guardamos. Guardamos únicamente que tienes 21 o más.", "To order it you must be 21 or older. Enter your date of birth: we only use it to check and we do not keep it. We only keep that you are 21 or older.")}</div>
          <PanelBloques h1={22} bloques={[{ type: "field", k: E2("FECHA DE NACIMIENTO", "DATE OF BIRTH"), val: fecha, onChange: (v: string) => setFecha(fechaTecleada(v)), ph: E2("MM/DD/AAAA", "MM/DD/YYYY"), max: 10, im: "numeric",
            help: E2("Mes, día y año. Por ejemplo 08/22/1990.", "Month, day and year. For example 08/22/1990.") }]} />
          {est === "invalida" ? <AvisoAlcohol id="fecha" t={E2("Esa fecha no existe", "That date does not exist")} s={E2("Revisa el mes, el día y el año.", "Check the month, day and year.")} />
            : est === "parcial" && fecha.length >= 8 ? <AvisoAlcohol id="fecha" tono="info" icon="info" t={E2("Falta parte de la fecha", "Part of the date is missing")} s={E2("Escribe el mes, el día y los cuatro números del año.", "Enter the month, the day and the four digits of the year.")} /> : null}
        </>
      ) : (
        <div role="status" data-alcohol-edad-ok className="flex items-start gap-2.5 rounded-[14px] bg-signal/[.12] px-3.5 py-3">
          <span className="grid flex-none pt-px"><Icon name="check" size={16} color="var(--tl-open-text)" /></span>
          <span className="text-pretty text-[13px] font-semibold leading-[1.5] text-ink">{E2("Ya confirmaste que tienes 21 años o más. No hace falta escribir tu fecha otra vez.", "You already confirmed you are 21 or older. There is no need to enter your date again.")}</span>
        </div>)}
      {errorEdad ? <AvisoAlcohol id="edad" t={errorEdad} /> : null}
      <button type="button" role="checkbox" aria-checked={confirma} onClick={() => setConfirma(!confirma)} data-alcohol-confirma className="flex w-full items-start gap-2.5 border-t border-ink/[.07] pt-3 text-left">
        <span className={`mt-px grid size-5 flex-none place-items-center rounded-md ${confirma ? "bg-ink" : "border-[1.5px] border-ink/20 bg-white"}`}>{confirma && <Icon name="check" size={12} color="var(--tl-white)" strokeWidth={2.8} />}</span>
        <span className="text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/75">
          {pide ? E2("Confirmo que la fecha es la mía y que tengo 21 años o más. Quien reciba el pedido debe ser la persona del pedido, tener 21 o más y mostrar su identificación. Si no, el alcohol vuelve a la tienda.",
            "I confirm this date is mine and that I am 21 or older. Whoever receives the order must be the person who placed it, be 21 or older and show their ID. If not, the alcohol goes back to the store.")
            : E2("Soy quien recibe el pedido, tengo 21 años o más y mostraré mi identificación. Si no, el alcohol vuelve a la tienda.", "I am the person receiving the order, I am 21 or older and I will show my ID. If not, the alcohol goes back to the store.")}
        </span>
      </button>
      <div className="flex flex-col gap-2 rounded-[14px] bg-paper px-3.5 py-3">
        <div className={K}>{E2("TEN A LA MANO", "HAVE READY")}</div>
        {[E2("Identificación vigente con foto", "A valid photo ID"), E2("21 años o más", "21 or older"), E2("Tu nombre, como en el pedido", "Your name, as on the order")].map((t) => (
          <div key={t} className="flex items-center gap-2 text-[13px] font-semibold"><Icon name="check" size={15} color="var(--tl-open-text)" />{t}</div>))}
      </div>
      <div className="flex flex-col gap-1.5 border-t border-ink/[.07] pt-3">
        <div className={K}>{E2("SI NO HAY IDENTIFICACIÓN", "IF THERE IS NO ID")}</div>
        <div className="text-[12.5px] font-medium leading-[1.55] text-ink/[.78]">
          {entrega === "delivery"
            ? E2("El alcohol cerrado vuelve a la tienda y te devolvemos su precio. Se cobran la comida, la entrega, el cargo de servicio y la propina.", "The sealed alcohol goes back to the store and we refund its price. Food, delivery, the service fee and the tip are charged.")
            : E2("El alcohol se queda en la tienda y no se te cobra. Lo demás de tu pedido se entrega.", "The alcohol stays at the store and is not charged. The rest of your order is handed over.")}
        </div>
      </div>
    </div>);
}

/* Por qué no se pudo pedir el alcohol, con lo que se puede hacer (quitarlo, recoger, elegir tarjeta). Todo el texto sale de lib/alcohol-pantallas.ts. */
export function RechazoAlcohol({ es, motivo, dato, msg, items, nombres, onQuitar, onPickup, onTarjeta }: {
  es: boolean; motivo: string; dato?: unknown; msg?: Bi | null; items: string[]; nombres?: string[]; onQuitar?: (() => void) | null; onPickup?: (() => void) | null; onTarjeta?: (() => void) | null;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const t = textoAlcohol(motivo, dato, msg), salida = salidaDeMotivo(motivo, dato);
  return (
    <AvisoAlcohol id={motivo} t={bi(es, t)}>
      {nombres && nombres.length ? <div className="mt-2 text-[12px] font-semibold leading-[1.5] text-ink/70">{nombres.join(" · ")}</div> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {salida === "pickup" && onPickup ? <Button variant="secondary" size="md" onClick={onPickup}>{E2("Cambiar a recoger", "Switch to pickup")}</Button> : null}
        {salida === "tarjeta" && onTarjeta ? <Button variant="secondary" size="md" onClick={onTarjeta}>{E2("Pagar con tarjeta", "Pay by card")}</Button> : null}
        {(salida === "quitar" || salida === "pickup" || (salida === "tarjeta" && !onTarjeta)) && items.length > 0 && onQuitar ? <Button variant="secondary" size="md" onClick={onQuitar}>{E2("Quitar el alcohol y seguir", "Remove the alcohol and continue")}</Button> : null}
      </div>
    </AvisoAlcohol>);
}
