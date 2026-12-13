"use client";
/* Alcohol (9al-4, §7.3) · EL CLIENTE (web y app To'Latino), compuesto con DATOS DE EJEMPLO (solo /diseno-alcohol; nada llama al servidor).
   Piezas del sistema: MenuItemRow, CartLine, QtyStepper, OrderBar, DeliveryPrefs, StepHeader, OptionCard, PaymentSummary, OrderTracker, ReceiptCard, HelpReasonList,
   InfoCard y Tag. Decisiones del fundador (13 dic): F2 sin identificación se devuelve el alcohol cerrado y se cobra lo demás; F3 la fecha de nacimiento se pide al pagar y NO se
   guarda (solo el resultado «21 o más»). El campo de la fecha es el `field` del panel (texto con teclado numérico): el sistema no tiene un campo de fecha propio (plan §7.5 #1) y ese bloque no deja poner autocompletar: el cliente pediría «bday», pero aquí no se puede (pieza que falta, a decidir). */
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useState, type ComponentType, type ReactNode } from "react";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Ctx, Pantalla } from "./tipos";

type N = "Button" | "Icon" | "Tag" | "InfoCard" | "StepHeader" | "OptionCard" | "PaymentSummary" | "MenuItemRow" | "CartLine" | "DeliveryPrefs" | "OrderBar" | "OrderTracker" | "ReceiptCard" | "HelpReasonList";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, Icon, Tag, InfoCard, StepHeader, OptionCard, PaymentSummary, MenuItemRow, CartLine, DeliveryPrefs, OrderBar, OrderTracker, ReceiptCard, HelpReasonList } = UI as unknown as Record<N, ComponentType<any>>;
const nada = () => undefined;
const caja = "rounded-[18px] border border-ink/[.07] bg-white";
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";

/* Una pantalla del cliente: móvil = una columna con su barra de abajo; escritorio = lo de la izquierda y el resumen a la derecha (como Pagar.tsx de eventos). */
function Pag({ desk, es, titulo, atras, izq, der, barra, step }: { desk: boolean; es: boolean; titulo: string; atras: string; izq: ReactNode; der?: ReactNode; barra?: ReactNode; step?: [number, number] }) {
  if (!desk) return (
    <div className="min-h-dvh bg-paper pb-[140px]">
      {step ? <div className="sticky top-0 z-20 grid"><StepHeader title={titulo} step={step[0]} total={step[1]} backLabel={atras} onBack={nada} /></div> : null}
      <div className="flex flex-col gap-3 px-4 pt-4">{step ? null : <h1 className="m-0 font-display text-[22px] font-extrabold leading-[1.1] tracking-[-0.03em]">{titulo}</h1>}{izq}{der}</div>
      {barra ? <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/[.08] bg-paper/[.96] px-4 pb-5 pt-3 backdrop-blur-[14px]">{barra}</div> : null}
    </div>);
  return (
    <div className="min-h-dvh bg-paper">
      <div className="mx-auto max-w-[1180px] px-[30px] pb-[60px] pt-[22px]">
        <button type="button" className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="close" size={14} />{atras}</button>
        <h1 className="m-0 mt-3.5 font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.045em]">{titulo}</h1>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_400px] items-start gap-x-12">
          <div className="flex min-w-0 flex-col gap-3">{izq}</div>
          <aside className="flex flex-col gap-3">{der}{barra ? <div className="rounded-[22px] border border-ink/10 bg-white px-5 py-[18px]">{barra}</div> : null}</aside>
        </div>
      </div>
    </div>);
}

const Bq = ({ B }: { B: Bloque[] }) => <PanelBloques bloques={B} h1={22} />;
const Aviso = ({ tono = "danger", icon = "warning", t, s }: { tono?: "danger" | "info"; icon?: string; t: string; s?: string }) => (
  <div role={tono === "danger" ? "alert" : "status"} className={`rounded-2xl border px-[15px] py-3.5 ${tono === "danger" ? "border-danger/25 bg-danger/[.08]" : "border-ink/[.08] bg-white"}`}>
    <div className="flex items-start gap-[11px]">
      <span className="grid flex-none pt-px"><Icon name={icon} size={17} color={tono === "danger" ? "var(--tl-danger)" : "var(--tl-ink)"} /></span>
      <div className="min-w-0">
        <div className={`text-[13.5px] font-bold leading-[1.4] ${tono === "danger" ? "text-danger" : "text-ink"}`}>{t}</div>
        {s ? <div className="mt-[3px] text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/[.72]">{s}</div> : null}
      </div>
    </div>
  </div>);

/* El negocio y con qué licencia vende (ficha y catálogo). */
function Vendedor({ es }: { es: boolean }) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return (
    <InfoCard label={L.E2("VENDIDO POR", "SOLD BY")}>
      <div className="flex items-start gap-[11px]">
        <span className="grid flex-none pt-0.5"><Icon name="verified" size={18} color="var(--tl-open-text)" /></span>
        <div className="min-w-0">
          <div className="font-display text-[15px] font-extrabold tracking-[-0.02em]">{L.E2("Mercado La Quisqueya · Hazleton", "La Quisqueya Market · Hazleton")}</div>
          <div className="mt-[3px] text-[12.5px] font-medium leading-[1.55] text-ink/[.72]">{L.E2("Vendido por Mercado La Quisqueya con licencia del PLCB. To’Latino es la plataforma: no vende ni distribuye alcohol.", "Sold by La Quisqueya Market under a PLCB license. To’Latino is the platform: it does not sell or distribute alcohol.")}</div>
        </div>
      </div>
    </InfoCard>);
}

/* ── Ficha del negocio y catálogo ── */
function Catalogo({ es, desk, fuera }: Ctx & { fuera?: boolean }) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) }, lang = es ? "ES" : "EN";
  const item = (name: string, desc: string, price: string, tags: { label: string; tone: string }[], qty = 0, off = false) => <MenuItemRow key={name} lang={lang} card name={name} desc={desc} price={price} tags={tags} qty={qty} off={off} onPlus={nada} onMinus={nada} />;
  const T21 = { label: "21+", tone: "ink" };
  const horas = { label: L.E2("SE VENDE DE 9 AM A 11 PM", "SOLD 9 AM TO 11 PM"), tone: "neutral" };
  const izq = (
    <>
      <div className={`${caja} flex flex-col gap-1 p-4`}>
        <div className={K}>{L.E2("MERCADOS · HAZLETON", "MARKETS · HAZLETON")}</div>
        <div className="font-display text-[22px] font-extrabold tracking-[-0.03em]">{L.E2("Mercado La Quisqueya", "La Quisqueya Market")}</div>
        <div className="text-[12.5px] font-medium text-ink/[.72]">{L.E2("Abierto hasta las 11:00 PM · Pickup y delivery", "Open until 11:00 PM · Pickup and delivery")}</div>
      </div>
      <Vendedor es={es} />
      {fuera ? <Aviso tono="info" icon="clock" t={L.E2("El alcohol se vende de 9 AM a 11 PM", "Alcohol is sold 9 AM to 11 PM")} s={L.E2("Ahora son las 11:40 PM. Puedes pedir lo demás; la cerveza y el vino vuelven a estar disponibles mañana a las 9 AM.", "It is 11:40 PM. You can order everything else; beer and wine are available again tomorrow at 9 AM.")} /> : null}
      <div className={K}>{L.E2("BEBIDAS", "DRINKS")}</div>
      <div className={desk ? "grid grid-cols-2 gap-3" : "flex flex-col gap-3"}>
        {item("Cerveza Presidente · 6 pack", L.E2("6 botellas de 12 oz. Solo se entrega en mano a mayores de 21.", "6 bottles of 12 oz. Handed over in person to those 21 and older only."), `${usd(1200)}`, fuera ? [T21, horas] : [T21], fuera ? 0 : 1, !!fuera)}
        {item(L.E2("Vino tinto Malbec · 750 ml", "Malbec red wine · 750 ml"), L.E2("Una botella. Solo se entrega en mano a mayores de 21.", "One bottle. Handed over in person to those 21 and older only."), `${usd(1400)}`, fuera ? [T21, horas] : [T21], 0, !!fuera)}
        {item(L.E2("Malta Morena · 6 pack", "Malta Morena · 6 pack"), L.E2("Sin alcohol.", "Non-alcoholic."), `${usd(700)}`, [])}
      </div>
    </>);
  return <Pag desk={desk} es={es} titulo={L.E2("Mercado La Quisqueya", "La Quisqueya Market")} atras={L.E2("Volver", "Back")} izq={izq}
    barra={fuera ? undefined : <OrderBar label={L.E2("Ver carrito", "View cart")} sub={L.E2("1 artículo", "1 item")} total={`${usd(1200)}`} onClick={nada} />} />;
}

/* ── Carrito ── */
function Carrito({ es, desk, limite }: Ctx & { limite?: boolean }) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const q = limite ? 2 : 1;
  const izq = (
    <>
      <div className={`${caja} overflow-hidden px-3.5`}>
        <div className="grid"><CartLine first name="Cerveza Presidente · 6 pack" summary={L.E2("21+ · 6 botellas de 12 oz", "21+ · 6 bottles of 12 oz")} price={usd(1200 * q)} qty={q} editLabel={L.E2("Editar", "Edit")} onEdit={nada} onDec={nada} onInc={nada} /></div>
        <div className="grid"><CartLine name={L.E2("Pollo guisado", "Braised chicken")} summary={L.E2("Con arroz y habichuelas", "With rice and beans")} price={`${usd(1400)}`} qty={1} editLabel={L.E2("Editar", "Edit")} onEdit={nada} onDec={nada} onInc={nada} /></div>
      </div>
      <div className={`${caja} flex flex-col gap-1.5 p-4`}>
        <div className={K}>{L.E2("ALCOHOL EN TU PEDIDO", "ALCOHOL IN YOUR ORDER")}</div>
        <div className="flex items-center justify-between gap-3"><span className="text-[13.5px] font-bold">{L.E2("Cerveza", "Beer")}</span><span className="font-mono text-[11px] font-bold tracking-[0.06em] text-ink/70">{q} {L.E2("DE 2 SIX-PACKS", "OF 2 SIX-PACKS")}</span></div>
        {limite ? <div className="text-[12.5px] font-semibold leading-[1.5] text-danger">{L.E2("Máximo 2 six-packs por pedido. Quita uno para añadir otra bebida.", "Up to 2 six-packs per order. Remove one to add another drink.")}</div> : <div className="text-[12.5px] font-medium leading-[1.5] text-ink/[.72]">{L.E2("Máximo 2 six-packs por pedido.", "Up to 2 six-packs per order.")}</div>}
      </div>
      <DeliveryPrefs title={L.E2("CÓMO TE LO ENTREGAMOS", "HOW WE HAND IT OVER")} wide={desk}
        options={[{ icon: "users", label: L.E2("En la mano", "In your hand"), sub: L.E2("A una persona de 21 años o más, con su identificación.", "To a person aged 21 or older, with ID."), selected: true, onClick: nada }]}
        arrivalLabel={L.E2("AL LLEGAR", "ON ARRIVAL")} arrival={[{ label: L.E2("Toca el timbre", "Ring the bell"), selected: true, onClick: nada }, { label: L.E2("Llámame", "Call me"), selected: false, onClick: nada }]} note="" noteLabel={L.E2("INSTRUCCIONES PARA EL REPARTIDOR", "NOTES FOR THE DRIVER")} notePlaceholder={L.E2("Por ejemplo: toca el timbre del apartamento 2.", "For example: ring the bell for apartment 2.")} onNote={nada}
        hint={L.E2("Un pedido con alcohol no se deja en la puerta.", "An alcohol order is never left at the door.")} hintIcon="shield" />
    </>);
  return <Pag desk={desk} es={es} titulo={L.E2("Tu carrito", "Your cart")} atras={L.E2("Seguir comprando", "Keep shopping")} izq={izq} barra={<OrderBar label={L.E2("Ir a pagar", "Go to pay")} sub={limite ? L.E2("3 artículos", "3 items") : L.E2("2 artículos", "2 items")} total={limite ? `${usd(3800)}` : `${usd(2600)}`} onClick={nada} />} />;
}

/* ── Pago › «Confirma tu edad» ── */
const pay = (L: { E2: (a: string, b: string) => string }) => ({
  screenLabel: "Pago · resumen", priceLabel: L.E2("TU PEDIDO", "YOUR ORDER"),
  lines: [{ label: "Cerveza Presidente · 6 pack", sub: "21+", value: `${usd(1200)}` }, { label: L.E2("Pollo guisado", "Braised chicken"), value: `${usd(1400)}` }, { label: L.E2("Entrega", "Delivery"), value: `${usd(499)}` }, { label: L.E2("Cargo de servicio", "Service fee"), value: `${usd(208)}` }, { label: L.E2("Propina", "Tip"), value: `${usd(300)}` }],
  totalLabel: "TOTAL", total: `${usd(3607)}`, notes: [{ text: L.E2("ESTE PEDIDO SE COBRA A NOMBRE DE MERCADO LA QUISQUEYA", "THIS ORDER IS CHARGED IN LA QUISQUEYA MARKET’S NAME") }],
  howLabel: L.E2("CÓMO SE PAGA", "HOW YOU PAY"), bar: null,
  rows: [{ label: L.E2("Hoy, al pagar", "Today, when you pay"), sub: L.E2("Se cobra ahora en tu tarjeta.", "Charged now to your card."), value: `${usd(3607)}`, dot: "var(--tl-ink)", color: "var(--tl-ink)" }],
  card: { screenLabel: "Pago · método de pago", kind: "brand", brand: "VISA", label: "Visa ··4242", sub: L.E2("SE COBRA AHORA", "CHARGED NOW"), change: L.E2("Cambiar", "Change"), onClick: nada },
});
/* La fecha se escribe como MM/DD/YYYY: se pone sola la «/» (la maqueta lo hace con estado; el bloque field no trae máscara). */
const fmtFecha = (v: string) => { const d = v.replace(/\D/g, "").slice(0, 8); return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };
type EstadoEdad = "vacio" | "escribiendo" | "incompleta" | "invalida" | "listo" | "menor";
const INICIAL: Record<EstadoEdad, string> = { vacio: "", escribiendo: "08/2", incompleta: "08/22/19", invalida: "02/31/1990", listo: "08/22/1990", menor: "" };
function Edad({ es, desk, estado }: Ctx & { estado: EstadoEdad }) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const [txt, setTxt] = useState(INICIAL[estado]);
  const completa = /^\d{2}\/\d{2}\/\d{4}$/.test(txt);
  const real = completa && (() => { const [m, d, y] = txt.split("/").map(Number) as [number, number, number]; return m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate() && y >= 1900; })();
  const malo = completa && !real, corto = !completa && txt.length > 0 && estado !== "escribiendo";
  const sinIdB = (
    <div className={`${caja} flex flex-col gap-2 p-4`}>
      <div className={K}>{L.E2("SI NO HAY IDENTIFICACIÓN", "IF THERE IS NO ID")}</div>
      <div className="text-[12.5px] font-medium leading-[1.55] text-ink/[.78]">{L.E2("La bebida cerrada vuelve a la tienda y te devolvemos su precio. Se cobran la comida, la entrega, el cargo de servicio y la propina.", "The sealed drink goes back to the store and we refund its price. Food, delivery, the service fee and the tip are charged.")}</div>
    </div>);
  if (estado === "menor") {
    return <Pag desk={desk} es={es} titulo={L.E2("Pago", "Payment")} atras={L.E2("Volver al carrito", "Back to cart")} step={[2, 2]}
      izq={<><Aviso t={L.E2("No podemos procesar el alcohol en este pedido", "We can’t process alcohol in this order")} s={L.E2("Quitamos la cerveza de tu carrito. Puedes pedir lo demás.", "We removed the beer from your cart. You can order the rest.")} />
        <div className={`${caja} overflow-hidden px-3.5`}><div className="grid"><CartLine first name={L.E2("Pollo guisado", "Braised chicken")} summary={L.E2("Con arroz y habichuelas", "With rice and beans")} price={`${usd(1400)}`} qty={1} editLabel={L.E2("Editar", "Edit")} onEdit={nada} onDec={nada} onInc={nada} /></div></div></>}
      barra={<Button block onClick={nada}>{L.E2("Seguir con el resto", "Continue with the rest")}</Button>} />;
  }
  const listo = estado === "listo" && real;
  const izq = (
    <>
      <div className={`${caja} flex flex-col gap-3.5 p-4`}>
        <div className={K}>{L.E2("CONFIRMA TU EDAD", "CONFIRM YOUR AGE")}</div>
        <div className="font-display text-[18px] font-extrabold leading-[1.2] tracking-[-0.02em]">{L.E2("Tu pedido lleva alcohol", "Your order has alcohol")}</div>
        <div className="text-[13px] font-medium leading-[1.55] text-ink/[.78]">{L.E2("Para pedirlo debes tener 21 años o más. Escribe tu fecha de nacimiento: solo la usamos para comprobarlo y no la guardamos. Guardamos únicamente que tienes 21 o más.", "To order it you must be 21 or older. Enter your date of birth: we only use it to check and we do not keep it. We only keep that you are 21 or older.")}</div>
        <Bq B={[{ type: "field", k: L.E2("FECHA DE NACIMIENTO", "DATE OF BIRTH"), val: txt, onChange: (v: string) => setTxt(fmtFecha(v)), ph: L.E2("MM/DD/AAAA", "MM/DD/YYYY"), max: 10, help: L.E2("Mes, día y año. Por ejemplo 08/22/1990.", "Month, day and year. For example 08/22/1990.") }]} />
        {malo ? <Aviso t={L.E2("Esa fecha no existe", "That date does not exist")} s={L.E2("Revisa el mes, el día y el año.", "Check the month, day and year.")} /> : corto ? <Aviso tono="info" icon="info" t={L.E2("Falta parte de la fecha", "Part of the date is missing")} s={L.E2("Escribe el mes, el día y los cuatro números del año.", "Enter the month, the day and the four digits of the year.")} /> : null}
        <OptionCard icon="shield" title={L.E2("Soy quien recibe el pedido", "I am the person receiving the order")} sub={L.E2("Quien reciba debe ser la persona del pedido, tener 21 o más y mostrar su identificación. Si no, el pedido vuelve.", "The person receiving must be the person on the order, be 21 or older and show ID. If not, the order goes back.")} on={listo} onClick={nada} />
        <div className="flex flex-col gap-2 rounded-[14px] bg-paper px-3.5 py-3">
          <div className={K}>{L.E2("TEN A LA MANO", "HAVE READY")}</div>
          {[L.E2("Identificación vigente", "A valid ID"), L.E2("21 años o más", "21 or older"), L.E2("Tu nombre, como en el pedido", "Your name, as on the order")].map((t) => (
            <div key={t} className="flex items-center gap-2 text-[13px] font-semibold"><Icon name="check" size={15} color="var(--tl-open-text)" />{t}</div>))}
        </div>
      </div>
      {sinIdB}
    </>);
  return <Pag desk={desk} es={es} titulo={L.E2("Pago", "Payment")} atras={L.E2("Volver al carrito", "Back to cart")} step={[2, 2]} izq={izq} der={<PaymentSummary {...pay(L)} />}
    barra={<><div className="mb-2.5 text-center text-[11.5px] font-medium leading-[1.45] text-ink/[.68]">{L.E2("Confirmo que la fecha es la mía y que tengo 21 años o más.", "I confirm the date is mine and that I am 21 or older.")}</div><Button block disabled={!listo} onClick={nada}>{L.E2(`Pagar ${usd(3607)}`, `Pay ${usd(3607)}`)}</Button></>} />;
}

/* ── Pago › solo para recoger ── */
function SoloRecoger({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const izq = (
    <>
      <Aviso t={L.E2("Este pedido lleva cerveza: solo para recoger", "This order has beer: pickup only")} s={L.E2("Mercado La Quisqueya no entrega alcohol a domicilio. Cambia a pickup para pagarlo, o quita la cerveza.", "La Quisqueya Market does not deliver alcohol. Switch to pickup to pay, or remove the beer.")} />
      <div className="flex"><Button variant="secondary" size="md" onClick={nada}>{L.E2("Cambiar a pickup", "Switch to pickup")}</Button></div>
      <div className={`${caja} flex flex-col gap-2 p-4`}>
        <div className={K}>{L.E2("AL RECOGER", "AT PICKUP")}</div>
        <div className="text-[12.5px] font-medium leading-[1.55] text-ink/[.78]">{L.E2("Te piden la identificación en el mostrador antes de entregarte la cerveza. Ten la tuya a la mano.", "They ask for your ID at the counter before handing you the beer. Have yours ready.")}</div>
      </div>
    </>);
  return <Pag desk={desk} es={es} titulo={L.E2("Pago", "Payment")} atras={L.E2("Volver al carrito", "Back to cart")} step={[2, 2]} izq={izq} der={<PaymentSummary {...pay(L)} />} barra={<Button block disabled onClick={nada}>{L.E2(`Pagar ${usd(3607)}`, `Pay ${usd(3607)}`)}</Button>} />;
}

/* ── Tu pedido ── */
type FaseCli = "camino" | "vuelta" | "devuelto";
function TuPedido({ es, desk, fase }: Ctx & { fase: FaseCli }) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const pasos = fase === "camino"
    ? [{ label: L.E2("Pedido enviado", "Order sent"), time: "6:42 PM", state: "done" }, { label: L.E2("Preparando", "Preparing"), time: "6:55 PM", state: "done" }, { label: L.E2("En camino", "On the way"), time: "7:05 PM", state: "current" }, { label: L.E2("Entregado en mano", "Handed over"), time: "", state: "next" }]
    : [{ label: L.E2("Pedido enviado", "Order sent"), time: "6:42 PM", state: "done" }, { label: L.E2("En camino", "On the way"), time: "7:05 PM", state: "done" }, { label: L.E2("No se pudo entregar", "Could not be handed over"), time: L.E2("7:21 PM · sin identificación", "7:21 PM · no ID"), state: "done" }, { label: fase === "vuelta" ? L.E2("De vuelta a la tienda", "Back to the store") : L.E2("Devuelto", "Returned"), time: fase === "vuelta" ? L.E2("En camino", "On the way") : "7:48 PM", state: fase === "vuelta" ? "current" : "done" }];
  const izq = (
    <>
      {fase === "camino" ? <Aviso tono="info" icon="shield" t={L.E2("Ten tu identificación a la mano", "Have your ID ready")} s={L.E2("Junior Almonte te pedirá una identificación vigente. Debe recibirlo la persona del pedido, con 21 o más. Sin ella, el pedido vuelve.", "Junior Almonte will ask for a valid ID. It must be received by the person on the order, aged 21 or older. Without it, the order goes back.")} />
        : <Aviso icon="warning" t={fase === "vuelta" ? L.E2("No se entregó: falta de identificación", "Not handed over: no ID") : L.E2("Devuelto a la tienda", "Returned to the store")} s={fase === "vuelta" ? L.E2("Tu pedido vuelve a Mercado La Quisqueya. Te mostramos abajo qué se cobra y qué se devuelve.", "Your order is going back to La Quisqueya Market. Below we show what is charged and what is refunded.") : L.E2(`La cerveza volvió cerrada y te devolvimos ${usd(1200)}. Se cobró lo demás.`, `The beer came back sealed and we refunded ${usd(1200)}. The rest was charged.`)} />}
      <div className={`${caja} p-4`}><OrderTracker steps={pasos} /></div>
      {fase === "camino" ? null : (
        <ReceiptCard business="Mercado La Quisqueya" address="Hazleton, PA" status={fase === "vuelta" ? L.E2("EN PROCESO", "IN PROGRESS") : L.E2("DEVUELTO PARCIAL", "PARTLY REFUNDED")} statusTone={fase === "vuelta" ? "neutral" : "signal"}
          meta={[{ k: L.E2("PEDIDO", "ORDER"), v: "M-2041" }, { k: L.E2("FECHA", "DATE"), v: L.E2("13 dic · 6:42 PM", "Dec 13 · 6:42 PM") }]}
          lines={[{ q: 1, name: "Cerveza Presidente · 6 pack", price: `${usd(1200)}` }, { q: 1, name: L.E2("Pollo guisado", "Braised chicken"), price: `${usd(1400)}` }]}
          rows={[{ l: L.E2("Entrega", "Delivery"), v: `${usd(499)}` }, { l: L.E2("Cargo de servicio", "Service fee"), v: `${usd(208)}` }, { l: L.E2("Propina", "Tip"), v: `${usd(300)}` }]}
          events={fase === "devuelto" ? [{ l: L.E2("Cobrado", "Charged"), sub: "Visa ··4242", v: `${usd(3607)}`, t: "6:42 PM" }, { l: L.E2("Devuelto", "Refunded"), v: `−${usd(1200)}`, fg: "var(--tl-open-text)", t: "7:48 PM" }] : [{ l: L.E2("Cobrado", "Charged"), sub: "Visa ··4242", v: `${usd(3607)}`, t: "6:42 PM" }]}
          total={`${usd(3607)}`} netLabel={fase === "devuelto" ? L.E2("QUEDA COBRADO", "NET CHARGED") : L.E2("TOTAL PAGADO", "TOTAL PAID")} net={fase === "devuelto" ? `${usd(2407)}` : `${usd(3607)}`}
          foot={fase === "devuelto" ? L.E2(`Se cobró ${usd(3607)} y se te devolvieron ${usd(1200)} por la cerveza que volvió cerrada. Vendido por Mercado La Quisqueya · Licencia PLCB #70231.`, `${usd(3607)} was charged and ${usd(1200)} was refunded for the beer that came back sealed. Sold by La Quisqueya Market · PLCB License #70231.`) : L.E2("Si la cerveza vuelve cerrada, te devolvemos su precio. Vendido por Mercado La Quisqueya · Licencia PLCB #70231.", "If the beer comes back sealed, we refund its price. Sold by La Quisqueya Market · PLCB License #70231.")} />)}
    </>);
  const der = fase === "camino" ? undefined : <HelpReasonList items={[{ icon: "chat", label: L.E2("Hablar con soporte", "Talk to support"), sub: L.E2("Si crees que hubo un error", "If you think there was a mistake"), onClick: nada }, { icon: "card", label: L.E2("Un problema con el cobro", "A charge problem"), sub: L.E2("Lo revisa To’Latino", "To’Latino reviews it"), onClick: nada }]} />;
  return <Pag desk={desk} es={es} titulo={L.E2("Tu pedido", "Your order")} atras={L.E2("Mis pedidos", "My orders")} izq={izq} der={der} />;
}

/* ── Página de la licencia (se suma a la que ya existe) ── */
function PaginaLicencia({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const izq = (
    <>
      <InfoCard label={L.E2("LICENCIA DEL PLCB", "PLCB LICENSE")}>
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2"><Tag tone="signal">{L.E2("VERIFICADA", "VERIFIED")}</Tag><span className="font-display text-[15px] font-extrabold tracking-[-0.02em]">Mercado La Quisqueya</span></div>
          {([[L.E2("NÚMERO", "NUMBER"), "LID 70231"], [L.E2("VENCE", "EXPIRES"), L.E2("30 jun 2027", "Jun 30, 2027")], [L.E2("VENDE ALCOHOL POR LA APP", "SELLS ALCOHOL THROUGH THE APP"), L.E2("Sí · pickup y entrega propia", "Yes · pickup and own delivery")]] as [string, string][]).map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5"><span className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{k}</span><span className="text-[13.5px] font-bold">{v}</span></div>))}
          <div className="text-[12.5px] font-medium leading-[1.55] text-ink/[.72]">{L.E2("Verificamos esta licencia contra el registro del PLCB y volvemos a revisarla cuando vence.", "We check this license against the PLCB registry and review it again when it expires.")}</div>
        </div>
      </InfoCard>
    </>);
  return <Pag desk={desk} es={es} titulo={L.E2("Licencia", "License")} atras={L.E2("Volver", "Back")} izq={izq} />;
}

/* ── Mi cuenta › Privacidad ── */
function Privacidad({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const izq = (
    <>
      <InfoCard label={L.E2("TU EDAD", "YOUR AGE")}>
        <div className="flex flex-col gap-2.5">
          <div className="text-[13px] font-medium leading-[1.55] text-ink/[.78]">{L.E2("Para pedir alcohol nos escribiste tu fecha de nacimiento. No la guardamos. Esto es lo único que guardamos:", "To order alcohol you entered your date of birth. We do not keep it. This is all we keep:")}</div>
          {([[L.E2("RESULTADO", "RESULT"), L.E2("21 años o más", "21 or older")], [L.E2("CUÁNDO LO DECLARASTE", "WHEN YOU DECLARED IT"), L.E2("13 dic 2026 · 6:40 PM", "Dec 13, 2026 · 6:40 PM")], [L.E2("SE VUELVE A PEDIR", "ASKED AGAIN"), L.E2("Después de 180 días", "After 180 days")]] as [string, string][]).map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5"><span className="font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{k}</span><span className="text-[13.5px] font-bold">{v}</span></div>))}
          <div className="text-[12.5px] font-medium leading-[1.55] text-ink/[.72]">{L.E2("Nunca guardamos una imagen ni el número de tu identificación.", "We never keep an image or the number of your ID.")}</div>
        </div>
      </InfoCard>
      <div className="flex"><Button variant="secondary" size="md" onClick={nada}>{L.E2("Borrar mi declaración de edad", "Delete my age declaration")}</Button></div>
    </>);
  return <Pag desk={desk} es={es} titulo={L.E2("Privacidad", "Privacy")} atras={L.E2("Mi cuenta", "My account")} izq={izq} />;
}

const mk = (id: string, grupo: string, es: string, en: string, que: string, v: Pantalla["v"]): Pantalla => ({ id, donde: "cliente", grupo, es, en, que, v });
export const CLIENTE_ALC: Pantalla[] = [
  mk("cli-catalogo", "Catálogo", "Cliente · Ficha y catálogo con «21+»", "Customer · Listing and catalog with “21+”", "Artículos con «21+», quién vende y con qué licencia.", (c) => <Catalogo {...c} />),
  mk("cli-catalogo-fuera", "Catálogo", "Cliente · Catálogo fuera de horas", "Customer · Catalog outside hours", "«Se vende de 9 AM a 11 PM»: los artículos no se pueden añadir.", (c) => <Catalogo {...c} fuera />),
  mk("cli-carrito", "Carrito", "Cliente · Carrito con alcohol", "Customer · Cart with alcohol", "Suma por clase contra el límite; sin «dejar en la puerta».", (c) => <Carrito {...c} />),
  mk("cli-carrito-limite", "Carrito", "Cliente · Carrito en el límite", "Customer · Cart at the limit", "«Máximo 2 six-packs por pedido» con el límite alcanzado.", (c) => <Carrito {...c} limite />),
  mk("cli-edad", "Pago", "Cliente · Pago › Confirma tu edad", "Customer · Payment › Confirm your age", "Fecha de nacimiento, «soy quien recibe», aviso del ID y qué pasa sin ID. Aún sin llenar.", (c) => <Edad {...c} estado="vacio" />),
  mk("cli-edad-listo", "Pago", "Cliente · Pago › Edad confirmada, listo para pagar", "Customer · Payment › Age confirmed, ready to pay", "Con la fecha escrita y «soy quien recibe» marcado: Pagar se enciende.", (c) => <Edad {...c} estado="listo" />),
  mk("cli-edad-incompleta", "Pago", "Cliente · Pago › Fecha incompleta", "Customer · Payment › Incomplete date", "Faltan números: aviso sobre la fecha y Pagar apagado.", (c) => <Edad {...c} estado="incompleta" />),
  mk("cli-edad-invalida", "Pago", "Cliente · Pago › Fecha que no existe", "Customer · Payment › Date that does not exist", "El 31 de febrero: aviso sobre la fecha y Pagar apagado.", (c) => <Edad {...c} estado="invalida" />),
  mk("cli-edad-menor", "Pago", "Cliente · Pago › Menor de 21", "Customer · Payment › Under 21", "El alcohol sale del carrito y el resto se puede pedir. Sin sermón.", (c) => <Edad {...c} estado="menor" />),
  mk("cli-solo-recoger", "Pago", "Cliente · Pago › Solo para recoger", "Customer · Payment › Pickup only", "«Este pedido lleva cerveza: solo para recoger» (patrón de 9dd-4).", (c) => <SoloRecoger {...c} />),
  mk("cli-pedido-camino", "Tu pedido", "Cliente · Tu pedido › en camino", "Customer · Your order › on the way", "Recordatorio «ten tu identificación a la mano».", (c) => <TuPedido {...c} fase="camino" />),
  mk("cli-pedido-vuelta", "Tu pedido", "Cliente · Tu pedido › de vuelta a la tienda", "Customer · Your order › back to the store", "Sin identificación: qué se cobra y qué se devuelve.", (c) => <TuPedido {...c} fase="vuelta" />),
  mk("cli-pedido-devuelto", "Tu pedido", "Cliente · Tu pedido › devuelto", "Customer · Your order › returned", "El recibo con la cerveza devuelta y lo cobrado.", (c) => <TuPedido {...c} fase="devuelto" />),
  mk("cli-licencia", "Cuenta", "Cliente · Página de la licencia", "Customer · License page", "Se suman el vencimiento y «vende alcohol por la app».", (c) => <PaginaLicencia {...c} />),
  mk("cli-privacidad", "Cuenta", "Cliente · Mi cuenta › Privacidad", "Customer · My account › Privacy", "Qué se guarda de la edad (el resultado y cuándo) y borrar.", (c) => <Privacidad {...c} />),
];
