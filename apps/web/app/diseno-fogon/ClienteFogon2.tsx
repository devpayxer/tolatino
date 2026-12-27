"use client";
/* Comida para otro día (KZ) y base del cliente · pantallas COMPUESTAS con datos de ejemplo (solo /diseno-fogon; nada llama al servidor). Marcado y clases copiados de MenuCliente,
   FichaNueva, Pagar y Pedido. Las pantallas del Fogón están en ClienteFogon.tsx, que importa de aquí las piezas comunes. */
import * as UI from "@tolatino/ui";
import { fotoFondo, PestanasFicha } from "@tolatino/ui";
import fPollo from "./fotos/pollo.webp";
import fCerdo from "./fotos/cerdo.webp";
import fRajas from "./fotos/rajas.webp";
import type { ComponentType, ReactNode } from "react";
import { usd } from "@/lib/dinero-comun";
import type { Ctx, Pantalla } from "./tipos";

type N = "Button" | "Icon" | "Tag" | "Chip" | "MenuItemRow" | "CartLine" | "OrderBar" | "DateStrip" | "TimeSlots" | "OrderTracker" | "StepHeader" | "MenuTile";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const { Button, Icon, Tag, Chip, MenuItemRow, CartLine, OrderBar, DateStrip, TimeSlots, OrderTracker, StepHeader, MenuTile } = UI as unknown as Record<N, ComponentType<any>>;
export const nada = () => undefined;
export const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
export const caja = "rounded-[18px] border border-ink/[.07] bg-white p-[15px]";
export const H2 = "font-display text-[18px] font-extrabold leading-none tracking-[-0.03em] lg:text-[20px]";
export const FOTO = {
  tamales: "/paginas/food-platos-tamales.a82b80f7.webp", casera: "/paginas/food-formato-comida-casera.f7d23303.webp", antojos: "/paginas/food-pais-dominicana.2f81ffe8.webp",
  desayuno: "/paginas/food-platos-desayunos.2ca0fb7d.webp", arroz: "/paginas/food-platos-pupusas.413c02c2.webp", pollo: "/paginas/food-platos-pollo-asado.25f34c61.webp",
  empanadas: "/paginas/food-platos-empanadas.cf6bb96d.webp", tostones: "/paginas/food-pais-todas.88fe12fe.webp", flan: "/paginas/food-dulces-postres.c4ac0138.webp",
  // De uso libre (Pexels: 10949543, 29465177, 31843933); solo para esta maqueta.
  tPollo: fPollo.src, tCerdo: fCerdo.src, tRajas: fRajas.src,
};
export const Foto = ({ src, w, className }: { src: string; w: number; className: string }) => <div aria-hidden className={`bg-photo-bg ${className}`} style={{ background: `center/cover ${fotoFondo(src, w)}` }} />;

/* La cabecera de la ficha (versión reducida de FichaNueva) y sus pestañas. */
export type NegFicha = { n: string; k: string; estado: string; abierto: boolean; fotos: [string, string, string] };
export function Ficha({ c, abierto, aviso, menu, riel, barra, neg }: { c: Ctx; abierto: boolean; aviso: ReactNode; menu: ReactNode; riel: ReactNode; barra?: ReactNode; neg?: NegFicha }) {
  const { E2, desk } = c, N = neg?.n ?? "Cocina Doña Lila", F = neg?.fotos ?? [FOTO.casera, FOTO.antojos, FOTO.desayuno];
  const estado = (
    <span className="inline-flex items-center gap-2 text-[13.5px] font-extrabold" style={{ color: abierto ? "var(--tl-open-text)" : neg ? "var(--tl-ink)" : "var(--tl-danger)" }}>
      <span className="size-2 flex-none rounded-full" style={{ background: abierto ? "var(--tl-open)" : neg ? "var(--tl-ink)" : "var(--tl-danger)" }} />{neg?.estado ?? (abierto ? E2("Abierto · cierra 8 PM", "Open · closes 8 PM") : E2("Cerrado", "Closed"))}
    </span>);
  const meta = (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="inline-flex items-center gap-1 text-[13.5px] font-extrabold"><Icon name="star" size={14} />4.8<span className="font-medium text-ink/60">{E2("(212 reseñas)", "(212 reviews)")}</span></span>
      <span className="font-mono text-[11px] font-bold tracking-[0.08em] text-ink/60">{neg?.k ?? E2("COMIDA CASERA · HAZLETON", "HOME COOKING · HAZLETON")}</span>
      {estado}
    </div>);
  const tabs = [{ id: "res", label: E2("Resumen", "Overview") }, { id: "cat", label: E2("Menú", "Menu") }, { id: "rev", label: E2("Reseñas", "Reviews") }, { id: "hor", label: E2("Horario", "Hours") }];
  if (!desk) return (
    <div className="min-h-dvh bg-white pb-[120px]">
      <Foto src={F[0]!} w={480} className="h-[176px]" />
      <div className="px-5 pt-4"><h1 className="m-0 font-display text-[27px] font-extrabold leading-[1.08] tracking-[-0.04em]">{N}</h1>{meta}</div>
      <div className="mt-2"><PestanasFicha modo="movil" items={tabs} active="cat" onChange={nada} /></div>
      {aviso ? <div className="mx-5 mt-4">{aviso}</div> : null}
      {menu}
      {barra ? <div className="fixed inset-x-3.5 bottom-[22px] z-30 grid grid-cols-[minmax(0,1fr)]">{barra}</div> : null}
    </div>);
  return (
    <div className="min-h-dvh bg-white">
      <div className="mx-auto max-w-[1240px] px-8 pb-14 pt-5">
        <div className="grid h-[264px] grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 overflow-hidden rounded-[22px]">
          <Foto src={F[0]!} w={800} className="h-full" /><Foto src={F[1]!} w={360} className="h-full" /><Foto src={F[2]!} w={360} className="h-full" />
        </div>
        <div className="flex items-end justify-between gap-6 pb-3.5 pt-5">
          <div className="min-w-0"><h1 className="m-0 font-display text-[40px] font-extrabold leading-[1.04] tracking-[-0.045em]">{N}</h1>{meta}</div>
          <div className="flex flex-none gap-2"><Button variant="secondary" size="sm" icon="heart" onClick={nada}>{E2("Guardar", "Save")}</Button><Button variant="secondary" size="sm" icon="share" onClick={nada}>{E2("Compartir", "Share")}</Button></div>
        </div>
        <PestanasFicha modo="escritorio" items={tabs} active="cat" onChange={nada} />
        <div className="grid grid-cols-[minmax(0,1fr)_372px] items-start gap-12 pt-7">
          <div className="min-w-0">{aviso ? <div className="mb-6">{aviso}</div> : null}{menu}</div>
          <aside>{riel}</aside>
        </div>
      </div>
    </div>);
}

type Plato = [string, string, string, string, number, string];
export function Menu({ c, puesto }: { c: Ctx; puesto: boolean }) {
  const { E2, desk, es } = c, lang = es ? "ES" : "EN";
  const platos: [string, string, Plato[]][] = [
    ["pl", E2("Platos", "Plates"), [
      ["a", E2("Arroz con pollo y habichuelas", "Chicken with rice and beans"), E2("Pollo guisado, arroz blanco y habichuelas rojas.", "Braised chicken, white rice and red beans."), usd(1300), puesto ? 1 : 0, FOTO.arroz],
      ["b", E2("Pollo frito con papas", "Fried chicken and fries"), E2("Cuatro piezas con salsa de la casa.", "Four pieces with house sauce."), usd(1250), 0, FOTO.pollo]]],
    ["an", E2("Antojitos", "Snacks"), [
      ["c", E2("Empanadas (3)", "Empanadas (3)"), E2("De res, pollo o queso.", "Beef, chicken or cheese."), usd(900), 0, FOTO.empanadas],
      ["d", E2("Tostones", "Tostones"), E2("Con mojo de ajo.", "With garlic sauce."), usd(600), 0, FOTO.tostones],
      ["e", E2("Flan de la casa", "House flan"), E2("Una porción.", "One serving."), usd(500), 0, FOTO.flan]]]];
  const fila = ([id, name, desc, price, qty, image]: Plato) => <div key={id} className="grid min-w-0"><MenuItemRow lang={lang} card name={name} desc={desc} price={price} qty={qty} image={image} onPlus={nada} onMinus={nada} /></div>;
  return (
    <div className={desk ? "flex flex-col gap-7" : ""}>
      {platos.map(([k, t, l]) => (
        <div key={k} className={desk ? "" : "px-5 pt-6"}>
          <div className={H2}>{t}</div>
          <div className={desk ? "mt-3 grid grid-cols-2 gap-2.5" : "mt-2.5 flex flex-col gap-2.5"}>{l.map(fila)}</div>
        </div>))}
    </div>);
}

export const Modos = ({ c, sel = "pickup" }: { c: Ctx; sel?: "pickup" | "delivery" }) => (
  <div role="tablist" className="flex gap-1.5 rounded-[14px] bg-ink/5 p-1">
    {([["pickup", c.E2("Recoger", "Pickup"), "bag"], ["delivery", c.E2("Entrega", "Delivery"), "truck"]] as const).map(([k, l, ic]) => (
      <button key={k} type="button" role="tab" aria-selected={k === sel} className={`flex h-11 flex-1 items-center justify-center gap-[7px] rounded-[11px] text-[12.5px] font-bold ${k === sel ? "bg-white text-ink shadow-[0_1px_4px_rgba(11,14,18,.1)]" : "bg-transparent text-ink/60"}`}><Icon name={ic} size={15} />{l}</button>))}
  </div>);

export const Fila = ({ a, b }: { a: string; b: string }) => <div className="flex justify-between gap-3"><span>{a}</span><span className="font-mono text-ink">{b}</span></div>;
export const Total = ({ v }: { v: string }) => <div className="flex items-baseline justify-between"><span className="text-[13.5px] font-bold text-ink">Total</span><span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.02em] text-ink">{v}</span></div>;

/* Resumen con las líneas «2×» (Pedido.tsx y Pagar.tsx) y cada cargo en su línea. */
export function Resumen({ c, lineas, cargos, total }: { c: Ctx; lineas: [number, string, string][]; cargos: [string, string][]; total: string }) {
  return (
    <div className={caja}>
      <div className="font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{c.E2("Tu pedido", "Your order")}</div>
      <div className="mt-2">
        {lineas.map(([q, n, p], i) => (
          <div key={n} className={`flex gap-2.5 py-2.5 ${i ? "border-t border-ink/[.07]" : ""}`}>
            <span className="min-w-5 flex-none font-display text-[12px] font-extrabold leading-[1.4]">{q}×</span>
            <div className="min-w-0 flex-1 text-[13px] font-bold leading-[1.35]">{n}</div>
            <span className="flex-none font-mono text-[12.5px] font-bold">{p}</span>
          </div>))}
      </div>
      <div className="mt-1.5 flex flex-col gap-[9px] border-t border-line pt-3 text-[12.5px] font-medium text-ink/60">
        {cargos.map(([a, b]) => <Fila key={a} a={a} b={b} />)}
        <div className="h-px bg-line" />
        <Total v={total} />
      </div>
    </div>);
}

/* Recoger en / dirección (Pagar.tsx). */
export const Donde = ({ t, s, boton }: { t: string; s: string; boton?: string }) => (
  <div className="flex items-center gap-[11px]">
    <span className="grid size-9 flex-none place-items-center rounded-[11px] bg-action/10"><Icon name="store" size={17} color="var(--tl-action)" /></span>
    <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold">{t}</div><div className="mt-0.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{s}</div></div>
    {boton ? <button type="button" className="inline-flex min-h-11 flex-none items-center text-[12px] font-bold text-action">{boton}</button> : null}
  </div>);

export const Tarjeta = ({ c }: { c: Ctx }) => (
  <button type="button" className="flex w-full items-center gap-3 rounded-[14px] border border-ink/[.12] px-3.5 py-3 text-left">
    <span className="grid h-[26px] w-[40px] flex-none place-items-center rounded-[6px] bg-ink font-mono text-[8.5px] font-extrabold tracking-[0.06em] text-white">VISA</span>
    <span className="min-w-0 flex-1 text-[14px] font-bold">Visa ··4242</span>
    <span className="flex-none text-[12.5px] font-bold text-action">{c.E2("Cambiar", "Change")}</span>
  </button>);

/* Cuándo: los días (DateStrip) y las horas (TimeSlots), como en el encargo de Pagar.tsx. Una hora llena sale apagada. */
export function Cuando({ c, horas, llenas, sel }: { c: Ctx; horas: string[]; llenas: string[]; sel: string }) {
  const full = c.E2("Lleno", "Full");
  return (
    <>
      <div className="mt-[11px] grid min-w-0"><DateStrip days={[{ id: "2", dow: c.E2("SÁB", "SAT"), num: "2" }, { id: "3", dow: c.E2("DOM", "SUN"), num: "3" }]} selected="2" onSelect={nada} /></div>
      <div className="mt-3 text-[13.5px] font-bold">{c.E2("Sábado 2 de enero", "Saturday, January 2")}</div>
      <div className="mt-2 grid"><TimeSlots slots={horas.map((t) => (llenas.includes(t) ? { t: `${t.replace(/ (AM|PM)/, "")} · ${full}`, taken: true } : { t, taken: false }))} selected={sel} onSelect={nada} /></div>
    </>);
}

/* Marco de finalizar pedido y de pedido (Pagar.tsx / Pedido.tsx): teléfono una columna y barra abajo; computadora, dos columnas. */
export function Marco({ c, titulo, sub, izq, der, barra, arriba, volver = "Cocina Doña Lila" }: { c: Ctx; volver?: string; titulo: string; sub: string; izq: ReactNode; der: ReactNode; barra?: ReactNode; arriba?: ReactNode }) {
  if (!c.desk) return (
    <div className="min-h-dvh bg-paper pb-[120px]">
      <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3">
        <button type="button" aria-label={c.E2("Volver", "Back")} className="grid size-11 flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={18} strokeWidth={2} /></button>
        <div className="min-w-0 flex-1">
          <div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{titulo}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{sub}</div>
        </div>
      </div>
      {arriba}
      <div className="flex flex-col gap-3 px-4 pt-4">{izq}{der}</div>
      {barra ? <div className="fixed inset-x-0 bottom-0 z-30 grid border-t border-ink/[.08] bg-white px-4 pb-5 pt-3">{barra}</div> : null}
    </div>);
  return (
    <div className="min-h-dvh bg-paper px-[30px] pb-[60px] pt-[22px]">
      <div className="mx-auto max-w-[1180px]">
        <button type="button" className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} />{volver}</button>
        <div className="mt-2 flex items-center justify-between gap-6"><h1 className="m-0 font-display text-[32px] font-extrabold leading-none tracking-[-0.045em]">{titulo}</h1>{arriba}</div>
        <div className="mt-[9px] font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{sub}</div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_372px] items-start gap-x-12">
          <div className="flex min-w-0 flex-col gap-3.5">{izq}</div>
          <aside className="flex flex-col gap-3">{der}{barra ? <div className="grid">{barra}</div> : null}</aside>
        </div>
      </div>
    </div>);
}

/* ── F-1 ── */
function F1Ficha({ c }: { c: Ctx }) {
  const { E2 } = c;
  const aviso = (
    <div className="flex items-start gap-[11px] rounded-2xl bg-ink/5 px-3.5 py-[13px]">
      <span className="grid flex-none pt-px"><Icon name="clock" size={17} color="var(--tl-danger)" /></span>
      <div className="min-w-0">
        <div className="text-[13.5px] font-bold leading-[1.35]">{E2("Abre el sábado a las 11:00 AM", "Opens Saturday at 11:00 AM")}</div>
        <div className="mt-[3px] text-[12.5px] font-medium leading-[1.5] text-ink/65">{E2("Pide desde ahora y elige la hora.", "Order now and pick the time.")}</div>
      </div>
    </div>);
  const para = E2("PARA EL SÁB 2 DE ENE", "FOR SAT, JAN 2");
  const riel = (
    <div className="flex flex-col gap-3.5 rounded-[22px] border border-ink/10 bg-white p-5 shadow-[var(--shadow-float)]">
      <div className="flex items-baseline justify-between gap-2.5"><span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.03em]">{E2("Tu pedido", "Your order")}</span><span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-ink/60">{E2("1 ARTÍCULO", "1 ITEM")}</span></div>
      <div><Modos c={c} /><div className="mt-[9px] flex items-center gap-[7px] font-mono text-[10px] font-bold tracking-[0.08em] text-ink/70"><Icon name="clock" size={13} />{para}</div></div>
      <div className="grid"><CartLine first name={E2("Arroz con pollo y habichuelas", "Chicken with rice and beans")} price={usd(1300)} qty={1} image={FOTO.arroz} onDec={nada} onInc={nada} /></div>
      <div className="flex flex-col gap-[9px] border-t border-line pt-3 text-[12.5px] font-medium text-ink/60"><Fila a="Subtotal" b={usd(1300)} /><Fila a={E2("Impuesto 6%", "Tax 6%")} b={usd(78)} /><Total v={usd(1378)} /></div>
      <div className="flex"><Button block onClick={nada}>{E2("Finalizar pedido", "Checkout")}</Button></div>
    </div>);
  return <Ficha c={c} abierto={false} aviso={aviso} riel={riel} menu={<Menu c={c} puesto />}
    barra={<OrderBar label={E2("Ver tu pedido · 1", "View your order · 1")} sub={para} total={usd(1378)} onClick={nada} />} />;
}

const lineasF1 = (c: Ctx): [number, string, string][] => [[2, c.E2("Arroz con pollo y habichuelas", "Chicken with rice and beans"), usd(2600)], [1, c.E2("Empanadas (3)", "Empanadas (3)"), usd(900)]];
const cargosF1 = (c: Ctx): [string, string][] => [["Subtotal", usd(3500)], [c.E2("Impuesto 6%", "Tax 6%"), usd(210)], [c.E2("Cargo de servicio", "Service fee"), usd(280)]];

function F1Pagar({ c }: { c: Ctx }) {
  const { E2 } = c;
  const izq = (
    <>
      <div className={caja}>
        <Modos c={c} />
        <div className={`mt-3.5 ${K}`}>{E2("RECOGER", "PICKUP")}</div>
        <div className="mt-[11px]"><Donde t={E2("Zona de Hazleton", "Hazleton area")} s={E2("La dirección se ve cuando el negocio acepte.", "The address shows once the business accepts.")} /></div>
      </div>
      <div className={caja}>
        <div className={K}>{E2("¿PARA CUÁNDO?", "FOR WHEN?")}</div>
        <Cuando c={c} horas={["11:30 AM", "12:00 PM", "12:30 PM", "1:00 PM", "1:30 PM", "2:00 PM", "2:30 PM", "3:00 PM", "3:30 PM"]} llenas={["11:30 AM"]} sel="12:30 PM" />
        <div className="mt-3 border-t border-ink/[.07] pt-3 text-[12px] font-medium leading-[1.5] text-ink/70">{E2("Cancelas gratis hasta el viernes 1 a las 11:00 AM.", "Free cancellation until Friday the 1st at 11:00 AM.")}</div>
      </div>
      <div className={caja}>
        <div className={K}>{E2("PAGO", "PAYMENT")}</div>
        <div className="mt-[11px]"><Tarjeta c={c} /></div>
        <div className="mt-3 flex items-center gap-2 text-[12.5px] font-semibold text-ink/70"><Icon name="lock" size={15} />{E2("Se cobra cuando el negocio acepte.", "You’re charged when the business accepts.")}</div>
      </div>
    </>);
  return <Marco c={c} titulo={E2("Finalizar pedido", "Checkout")} sub={E2("COCINA DOÑA LILA · 3 ARTÍCULOS", "COCINA DOÑA LILA · 3 ITEMS")} izq={izq}
    der={<Resumen c={c} lineas={lineasF1(c)} cargos={cargosF1(c)} total={usd(3990)} />}
    barra={<Button variant="action" block onClick={nada}>{E2("Enviar pedido", "Place order")} · {usd(3990)}</Button>} />;
}

function F1Enviado({ c }: { c: Ctx }) {
  const { E2, desk } = c;
  const steps = [
    { label: E2("Pedido enviado", "Order sent"), time: E2("Hoy 3:12 PM", "Today 3:12 PM"), state: "current" },
    { label: E2("Aceptado", "Accepted"), time: "", state: "next" },
    { label: E2("Preparando", "Preparing"), time: "", state: "next" },
    { label: E2("Listo para recoger", "Ready for pickup"), time: E2("Sáb 12:30 PM", "Sat 12:30 PM"), state: "next" }];
  const izq = (
    <>
      <div className="rounded-[22px] border border-line bg-white p-5 lg:p-6">
        <div className="flex items-start gap-3.5">
          <span className="grid size-[46px] flex-none place-items-center rounded-[15px] bg-action/10"><Icon name="clock" size={22} color="var(--tl-action)" strokeWidth={2.2} /></span>
          <div className="min-w-0 flex-1">
            <div className={K}>{E2("ESPERANDO RESPUESTA", "WAITING FOR A REPLY")}</div>
            <div className="mt-[7px] text-balance font-display text-[24px] font-extrabold leading-[1.1] tracking-[-0.04em] lg:text-[28px]">{E2("Para el sábado 2 de enero, 12:30 PM", "For Saturday, January 2, 12:30 PM")}</div>
            <div className="mt-[7px] text-pretty text-[13.5px] font-medium leading-[1.5] text-ink/[.62]">{E2("Te avisamos cuando Cocina Doña Lila lo acepte.", "We’ll let you know when Cocina Doña Lila accepts it.")}</div>
          </div>
        </div>
        <div className="mt-[18px] border-t border-ink/[.07] pt-4"><span className="rounded-lg bg-pro/[.16] px-[9px] py-1.5 font-mono text-[9.5px] font-extrabold tracking-[0.08em] text-pro-ink">{E2(`RETENIDO ${usd(3990)} · SE COBRA AL ACEPTAR`, `HELD ${usd(3990)} · CHARGED WHEN ACCEPTED`)}</span></div>
      </div>
      <div className="grid"><OrderTracker steps={steps} horizontal={desk} /></div>
    </>);
  const der = (
    <>
      <div className={caja}><div className={K}>{E2("RECOGES EN", "PICK UP AT")}</div><div className="mt-2 text-[13.5px] font-bold">{E2("Zona de Hazleton", "Hazleton area")}</div><div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("La dirección se ve cuando el negocio acepte.", "The address shows once the business accepts.")}</div></div>
      <Resumen c={c} lineas={lineasF1(c)} cargos={cargosF1(c)} total={usd(3990)} />
      <div className="flex"><Button variant="secondary" icon="chat" block onClick={nada}>{E2("Escribir al negocio", "Message the business")}</Button></div>
      <div className="flex flex-wrap items-center gap-x-3"><button type="button" className="min-h-11 text-[13px] font-bold text-danger">{E2("Cancelar pedido", "Cancel order")}</button><span className="text-[12px] font-medium text-ink/60">{E2("Gratis hasta el viernes 1, 11:00 AM.", "Free until Friday the 1st, 11:00 AM.")}</span></div>
    </>);
  return <Marco c={c} titulo={E2("Tu pedido", "Your order")} sub={E2("PEDIDO #1038 · COCINA DOÑA LILA", "ORDER #1038 · COCINA DOÑA LILA")} izq={izq} der={der} />;
}

export const PARTE1: Pantalla[] = [
  { id: "f1-ficha", donde: "cliente", grupo: "f1", es: "Ficha cerrada que sí recibe pedidos", en: "Closed listing that takes orders", que: "El aviso dice cuándo abre y el pedido queda para ese día.", v: (c) => <F1Ficha c={c} /> },
  { id: "f1-pagar", donde: "cliente", grupo: "f1", es: "Finalizar pedido para la próxima apertura", en: "Checkout for the next opening", que: "Día y hora, hora llena apagada, total que suma.", v: (c) => <F1Pagar c={c} /> },
  { id: "f1-enviado", donde: "cliente", grupo: "f1", es: "Pedido enviado, esperando respuesta", en: "Order sent, waiting", que: "Para cuándo es y cómo cancelar.", v: (c) => <F1Enviado c={c} /> },
];
