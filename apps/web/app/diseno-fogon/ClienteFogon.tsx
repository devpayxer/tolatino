"use client";
/* El cliente de «comida para otro día» (KZ) y del Fogón (ventas con fecha) · pantallas COMPUESTAS con datos de ejemplo (solo /diseno-fogon). Las piezas comunes y la parte 1
   están en ClienteFogon2.tsx. */
import type { ReactNode } from "react";
import { usd } from "@/lib/dinero-comun";
import type { Ctx, Pantalla } from "./tipos";
import { Button, CartLine, Chip, Cuando, Donde, Ficha, Foto, FOTO, H2, Icon, K, Marco, Menu, MenuTile, Modos, OrderBar, PARTE1, Resumen, StepHeader, Tag, Tarjeta, caja, nada } from "./ClienteFogon2";

function FogonPieza({ c }: { c: Ctx }) {
  const { E2, desk } = c;
  return (
    <div className={`overflow-hidden rounded-[18px] border border-ink/[.07] bg-white ${desk ? "grid grid-cols-[280px_minmax(0,1fr)]" : ""}`}>
      <Foto src={FOTO.tamales} w={480} className={desk ? "h-full min-h-[190px]" : "h-[150px]"} />
      <div className="p-4">
        <Tag tone="action">{E2("FOGÓN PRENDIDO", "FOGÓN IS ON")}</Tag>
        <div className="mt-2.5 font-display text-[22px] font-extrabold leading-[1.1] tracking-[-0.035em]">{E2("Tamales de fin de año", "New Year’s tamales")}</div>
        <div className="mt-1.5 text-[13px] font-medium leading-[1.5] text-ink/70">{E2("Pide hasta el viernes, recoge sábado o domingo.", "Order by Friday, pick up Saturday or Sunday.")}</div>
        <div className="mt-3.5 flex items-center justify-between gap-3"><span className="font-mono text-[11px] font-bold tracking-[0.08em] text-ink/70">{E2("QUEDAN 11 DOCENAS", "11 DOZEN LEFT")}</span><Button size="md" onClick={nada}>{E2("Ver y pedir", "See and order")}</Button></div>
      </div>
    </div>);
}
function FogonFicha({ c }: { c: Ctx }) {
  const riel = (
    <div className="flex flex-col gap-3.5 rounded-[22px] border border-ink/10 bg-white p-5 shadow-[var(--shadow-float)]">
      <span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.03em]">{c.E2("Tu pedido", "Your order")}</span>
      <Modos c={c} />
      <div className="py-[22px] text-center text-[13px] font-medium text-ink/60">{c.E2("Agrega un plato del menú.", "Add a dish from the menu.")}</div>
    </div>);
  return <Ficha c={c} abierto aviso={<FogonPieza c={c} />} riel={riel} menu={<Menu c={c} puesto={false} />} />;
}

export type Prod = { id: string; n: string; p: string; foto?: string; quedan?: number; sec: "c" | "s" };
export const productos = (c: Ctx): Prod[] => [
  { id: "pollo", n: c.E2("Tamales de pollo, docena", "Chicken tamales, dozen"), p: usd(2400), foto: FOTO.tPollo, quedan: 7, sec: "c" },
  { id: "cerdo", n: c.E2("Tamales de cerdo, docena", "Pork tamales, dozen"), p: usd(2600), foto: FOTO.tCerdo, quedan: 4, sec: "c" },
  { id: "rajas", n: c.E2("Tamales de rajas, docena", "Poblano tamales, dozen"), p: usd(2400), foto: FOTO.tRajas, sec: "s" },
];
function Producto({ c, x, alto, previo }: { c: Ctx; x: Prod; alto: number; previo?: string }) {
  const agotado = !previo && x.quedan == null;
  return (
    <div className="flex min-w-0 flex-col rounded-[18px] border border-ink/[.07] bg-white p-2">
      <div className="relative grid">
        <div className={`grid min-w-0 ${agotado ? "[&>div>div:first-child]:opacity-50" : ""}`}><MenuTile lang={c.es ? "ES" : "EN"} off={agotado || !!previo} name={x.n} price={x.p} image={x.foto} width="100%" height={alto} onPlus={nada} onMinus={nada} /></div>
        {agotado ? <span className="absolute left-2 top-2"><Tag tone="ink">{c.E2("AGOTADO", "SOLD OUT")}</Tag></span> : null}
      </div>
      <div className="mt-auto grid pt-2.5">
        {agotado ? <Button variant="secondary" size="md" block onClick={nada}>{c.E2("Avísame", "Notify me")}</Button>
          : <span className="pb-1 font-mono text-[11px] font-bold tracking-[0.08em] text-ink/70">{previo ?? c.E2(`QUEDAN ${x.quedan}`, `${x.quedan} LEFT`)}</span>}
      </div>
    </div>);
}

/* La venta: portada, datos, secciones pegadas y productos (2 por fila en teléfono, 4 en computadora). Con `riel`, el carrito va a la derecha. */
/* `previo`: la venta todavía no abre (fogon-programado): aviso y botón propios, y los productos sin botón de agregar. */
export function Venta({ c, riel, previo }: { c: Ctx; riel?: ReactNode; previo?: { aviso: ReactNode; boton: ReactNode; hay: (x: Prod) => string } }) {
  const { E2, desk } = c;
  const datos: [string, string][] = [
    ["clock", E2("Recoges sáb 2 o dom 3, de 10:00 AM a 2:00 PM", "Pick up Sat 2 or Sun 3, 10:00 AM to 2:00 PM")],
    ["check", E2("Pedidos hasta el viernes 1, 6:00 PM", "Orders close Friday the 1st, 6:00 PM")],
    ["pin", E2("Zona de Hazleton; la dirección exacta al confirmarse", "Hazleton area; exact address once confirmed")]];
  if (previo) datos.splice(1, 1);
  const cabeza = (
    <div className="min-w-0">
      <div className={K}>COCINA DOÑA LILA</div>
      <h1 className="m-0 mt-2 text-balance font-display text-[27px] font-extrabold leading-[1.08] tracking-[-0.04em] lg:text-[38px]">{E2("Tamales de fin de año", "New Year’s tamales")}</h1>
      <div className="mt-3.5 flex flex-col gap-2.5">
        {datos.map(([ic, t]) => <div key={ic} className="flex items-start gap-2.5 text-[13px] font-semibold leading-[1.45] text-ink/80 lg:text-[14px]"><span className="grid flex-none pt-0.5"><Icon name={ic} size={15} /></span><span className="text-pretty">{t}</span></div>)}
      </div>
      {previo ? <div className="mt-4">{previo.aviso}</div> : null}
      {previo && desk ? <div className="mt-4 flex">{previo.boton}</div> : null}
    </div>);
  const secs: [Prod["sec"], string][] = [["c", E2("Con carne", "With meat")], ["s", E2("Sin carne", "Meatless")]];
  const chips = (
    <div className="sticky top-0 z-[15] border-b border-ink/[.07] bg-paper py-[11px]">
      <div className="hs flex gap-2 overflow-x-auto px-4 lg:px-0">{secs.map(([k, l], i) => <Chip key={k} variant={i === 0 ? "selected" : "filter"} onClick={nada}>{l}</Chip>)}</div>
    </div>);
  const todos = productos(c);
  const rejilla = (
    <div className="px-4 lg:px-0">
      {!desk ? secs.map(([k, l]) => (
        <div key={k} className="pt-5"><div className={H2}>{l}</div><div className="mt-3 grid grid-cols-2 gap-2.5">{todos.filter((x) => x.sec === k).map((x) => <Producto key={x.id} c={c} x={x} alto={116} previo={previo?.hay(x)} />)}</div></div>))
        : <div className={"grid grid-cols-3 gap-3 pt-5"}>{todos.map((x) => <Producto key={x.id} c={c} x={x} alto={170} previo={previo?.hay(x)} />)}</div>}
    </div>);
  if (!desk) return (
    <div className={`min-h-dvh bg-paper ${previo ? "pb-[120px]" : "pb-10"}`}>
      <Foto src={FOTO.tamales} w={480} className="h-[190px]" />
      <div className="px-4 py-4">{cabeza}</div>
      {chips}{rejilla}
      {previo ? <div className="fixed inset-x-0 bottom-0 z-30 grid border-t border-ink/[.08] bg-white px-4 pb-5 pt-3">{previo.boton}</div> : null}
    </div>);
  return (
    <div className="min-h-dvh bg-paper">
      <div className="mx-auto max-w-[1180px] px-[30px] pb-[60px] pt-[22px]">
        <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-center gap-10"><Foto src={FOTO.tamales} w={800} className="h-[280px] rounded-[22px]" />{cabeza}</div>
        <div className={`mt-6 ${riel ? "grid grid-cols-[minmax(0,1fr)_372px] items-start gap-8" : ""}`}><div className="min-w-0">{chips}{rejilla}</div>{riel ? <aside className="sticky top-[66px]">{riel}</aside> : null}</div>
      </div>
    </div>);
}

/* El reloj del apartado, siempre a la vista. */
const Reloj = ({ c, className = "" }: { c: Ctx; className?: string }) => (
  <div role="timer" className={`flex items-center gap-2.5 bg-ink/5 px-3.5 py-3 ${className}`}>
    <Icon name="clock" size={16} />
    <span className="min-w-0 flex-1 text-[13px] font-bold">{c.E2("Te lo guardamos", "We’re holding it")}</span>
    <span className="font-mono text-[15px] font-extrabold">4:32</span>
  </div>);

const lineas = (c: Ctx): [number, string, string][] => [[2, c.E2("Tamales de pollo, docena", "Chicken tamales, dozen"), usd(4800)], [1, c.E2("Tamales de cerdo, docena", "Pork tamales, dozen"), usd(2600)]];
function Cesta({ c }: { c: Ctx }) {
  const [a, b] = lineas(c);
  return (
    <>
      <Reloj c={c} className="rounded-[14px]" />
      <div className="rounded-[17px] border border-line bg-white px-3.5">
        <div className="grid"><CartLine first name={a![1]} price={a![2]} qty={a![0]} image={FOTO.tPollo} onDec={nada} onInc={nada} /></div>
        <div className="grid"><CartLine name={b![1]} price={b![2]} qty={b![0]} image={FOTO.tCerdo} onDec={nada} onInc={nada} /></div>
      </div>
      <div className="flex items-baseline justify-between px-1 py-1"><span className="text-[13.5px] font-bold">Subtotal</span><span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.02em]">{usd(7400)}</span></div>
      <div className="flex"><Button variant="action" block onClick={nada}>{c.E2("Elegir hora y pagar", "Pick a time and pay")}</Button></div>
    </>);
}
function FogonCarrito({ c }: { c: Ctx }) {
  const titulo = <span className="font-display text-[18px] font-extrabold leading-none tracking-[-0.03em]">{c.E2("Tu pedido", "Your order")}</span>;
  if (c.desk) return <Venta c={c} riel={<div className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white p-5 shadow-[var(--shadow-float)]">{titulo}<Cesta c={c} /></div>} />;
  return (
    <>
      <Venta c={c} />
      <div className="fixed inset-0 z-[60]">
        <div className="absolute inset-0 bg-ink/50" />
        <div role="dialog" aria-modal="true" aria-label={c.E2("Tu pedido", "Your order")} className="absolute inset-x-0 bottom-0 flex max-h-full flex-col gap-3 overflow-y-auto rounded-t-[26px] bg-paper px-4 pb-[22px] pt-3">
          <div className="flex items-center justify-between pl-1">{titulo}<button type="button" aria-label={c.E2("Cerrar", "Close")} className="grid size-11 flex-none place-items-center rounded-xl bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button></div>
          <Cesta c={c} />
        </div>
      </div>
    </>);
}

const cargos = (c: Ctx): [string, string][] => [["Subtotal", usd(7400)], [c.E2("Impuesto 6%", "Tax 6%"), usd(444)], [c.E2("Cargo de servicio", "Service fee"), usd(592)]];
const TOTAL = 8436;
/* Paso 1 y 2: en el teléfono el encabezado de pasos y el reloj quedan pegados arriba. */
function Paso({ c, paso, izq, der, boton }: { c: Ctx; paso: 1 | 2; izq: ReactNode; der: ReactNode; boton: ReactNode }) {
  const titulo = paso === 1 ? c.E2("Hora", "Time") : c.E2("Pago", "Payment");
  if (c.desk) return <Marco c={c} titulo={titulo} sub={c.E2(`PASO ${paso} DE 2 · TAMALES DE FIN DE AÑO`, `STEP ${paso} OF 2 · NEW YEAR’S TAMALES`)} arriba={<Reloj c={c} className="w-[372px] rounded-[14px]" />} izq={izq} der={der} barra={boton} />;
  return (
    <div className="min-h-dvh bg-paper pb-[120px]">
      <div className="sticky top-0 z-20 grid"><StepHeader title={titulo} step={paso} total={2} backLabel={c.E2("Volver", "Back")} onBack={nada} /><Reloj c={c} className="border-b border-ink/[.07] !bg-white" /></div>
      <div className="flex flex-col gap-3 px-4 pt-4">{izq}{der}</div>
      <div className="fixed inset-x-0 bottom-0 z-30 grid border-t border-ink/[.08] bg-white px-4 pb-5 pt-3">{boton}</div>
    </div>);
}
function FogonHora({ c }: { c: Ctx }) {
  const { E2 } = c;
  const izq = (
    <>
      <div className={caja}><Modos c={c} /><div className={`mt-3.5 ${K}`}>{E2("RECOGER", "PICKUP")}</div><div className="mt-[11px]"><Donde t={E2("Zona de Hazleton", "Hazleton area")} s={E2("La dirección exacta al confirmarse.", "Exact address once confirmed.")} /></div></div>
      <div className={caja}><div className={K}>{E2("¿PARA CUÁNDO?", "FOR WHEN?")}</div><Cuando c={c} horas={["10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM", "12:00 PM", "12:30 PM", "1:00 PM", "1:30 PM"]} llenas={["12:00 PM"]} sel="11:30 AM" /></div>
    </>);
  return <Paso c={c} paso={1} izq={izq} der={c.desk ? <Resumen c={c} lineas={lineas(c)} cargos={cargos(c)} total={usd(TOTAL)} /> : null} boton={<Button variant="action" block onClick={nada}>{E2("Continuar al pago", "Continue to payment")}</Button>} />;
}
function FogonPago({ c }: { c: Ctx }) {
  const { E2 } = c;
  const izq = (
    <>
      <div className={caja}><div className={K}>{E2("RECOGES", "PICKUP")}</div><div className="mt-[11px]"><Donde t={E2("Sáb 2 de enero, 11:30 AM", "Sat, Jan 2, 11:30 AM")} s={E2("Zona de Hazleton", "Hazleton area")} boton={E2("Cambiar", "Change")} /></div></div>
      <div className={caja}><div className={K}>{E2("PAGO", "PAYMENT")}</div><div className="mt-[11px]"><Tarjeta c={c} /></div></div>
    </>);
  const der = (
    <>
      <Resumen c={c} lineas={lineas(c)} cargos={cargos(c)} total={usd(TOTAL)} />
      <div className="px-1">
        <div className="text-[13.5px] font-bold">{E2("Se cobra ahora", "You’re charged now")}</div>
        <div className="mt-1 text-pretty text-[12px] font-medium leading-[1.5] text-ink/70">{E2("Cancelas gratis hasta el viernes 1, 6:00 PM. Después, y si no recoges, no se devuelve.", "Free cancellation until Friday the 1st, 6:00 PM. After that, or if you don’t pick up, there is no refund.")}</div>
        <button type="button" role="checkbox" aria-checked={false} className="mt-2 flex min-h-11 w-full items-center gap-2.5 text-left">
          <span className="grid size-5 flex-none place-items-center rounded-md border-[1.5px] border-ink/20 bg-white" />
          <span className="text-[12.5px] font-semibold text-ink/75">{E2("Avísame de los próximos Fogones", "Tell me about the next Fogones")}</span>
        </button>
      </div>
    </>);
  return <Paso c={c} paso={2} izq={izq} der={der} boton={<Button variant="action" block onClick={nada}>{E2("Pagar", "Pay")} {usd(TOTAL)}</Button>} />;
}
function FogonListo({ c }: { c: Ctx }) {
  const { E2 } = c;
  const izq = (
    <>
      <div className="rounded-[22px] border border-line bg-white p-5 lg:p-6">
        <div className="flex items-start gap-3.5">
          <span className="grid size-[46px] flex-none place-items-center rounded-[15px] bg-open/10"><Icon name="check" size={22} color="var(--tl-open-text)" strokeWidth={2.4} /></span>
          <div className="min-w-0 flex-1">
            <div className={K}>{E2("CONFIRMADO", "CONFIRMED")}</div>
            <div className="mt-[7px] text-balance font-display text-[24px] font-extrabold leading-[1.1] tracking-[-0.04em] lg:text-[28px]">{E2("Sábado 2 de enero, 11:30 AM", "Saturday, January 2, 11:30 AM")}</div>
          </div>
        </div>
        <div className="mt-[18px] border-t border-ink/[.07] pt-4"><Donde t={E2("Dirección de ejemplo, Hazleton", "Sample address, Hazleton")} s={E2("Recoges aquí.", "Pick up here.")} boton={E2("Cómo llegar", "Directions")} /></div>
      </div>
      <div className={caja}>
        <div className={K}>{E2("TU CÓDIGO PARA RECOGER", "YOUR PICKUP CODE")}</div>
        <div className="mt-2 font-mono text-[34px] font-bold leading-none tracking-[0.3em]">4827</div>
        <div className="mt-2 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Dilo al recibir tu pedido.", "Say it when you get your order.")}</div>
      </div>
    </>);
  const der = (
    <>
      <Resumen c={c} lineas={lineas(c)} cargos={cargos(c)} total={usd(TOTAL)} />
      <div className="flex"><Button variant="secondary" icon="clock" block onClick={nada}>{E2("Cambiar la hora", "Change the time")}</Button></div>
      <div className="flex justify-center"><button type="button" className="min-h-11 text-[13px] font-bold text-danger">{E2("Cancelar", "Cancel")}</button></div>
    </>);
  return <Marco c={c} titulo={E2("Tu pedido", "Your order")} sub={E2("PEDIDO #F-1042 · COCINA DOÑA LILA", "ORDER #F-1042 · COCINA DOÑA LILA")} izq={izq} der={der} />;
}

const p = (id: string, es: string, en: string, que: string, v: Pantalla["v"]): Pantalla => ({ id, donde: "cliente", grupo: "fogon", es, en, que, v });
export const CLIENTE_FOGON: Pantalla[] = [
  ...PARTE1,
  p("fogon-ficha", "Ficha con el Fogón encima del menú", "Listing with the Fogón above the menu", "Una sola pieza nueva; la ficha no cambia.", (c) => <FogonFicha c={c} />),
  p("fogon-venta", "La página de la venta", "The sale page", "Portada, fechas, zona y productos con unidades.", (c) => <Venta c={c} />),
  p("fogon-carrito", "Carrito con reloj", "Cart with hold timer", "El reloj a la vista.", (c) => <FogonCarrito c={c} />),
  p("fogon-pagar-hora", "Pago 1 de 2: hora", "Checkout 1 of 2: time", "Horas llenas apagadas.", (c) => <FogonHora c={c} />),
  p("fogon-pagar-pago", "Pago 2 de 2: pago", "Checkout 2 of 2: payment", "Cargos que suman y casilla apagada.", (c) => <FogonPago c={c} />),
  p("fogon-listo", "Confirmado", "Confirmed", "Dirección, número y código.", (c) => <FogonListo c={c} />),
];
