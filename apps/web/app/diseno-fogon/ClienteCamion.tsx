"use client";
/* Comida parte 2 · C-9, camión y ambulante: lo que ve el cliente · pantallas COMPUESTAS con datos de ejemplo (solo /diseno-fogon; nada llama al servidor). Las piezas de ClienteFogon2.tsx y
   ClientePastel.tsx, y el mapa de siempre (MiniMapa). Comparado (BU): StreetFoodFinder (los que están cerca ahora y las paradas del resto de la semana) y Roaming Hunger (la página del camión con su
   calendario). Se toma la semana en una lista corta y el mapa; lo que se agrega es pedir para una parada y qué pasa si el camión no llega. Reglas: comida-parte-2.md, T1 a T11. */
import type { ReactNode } from "react";
import { MiniMapa } from "@/app/_dir/MiniMapa";
import { usd } from "@/lib/dinero-comun";
import type { LL } from "@/lib/mapa-geo";
import { Button, caja, Donde, Ficha, Foto, H2, K, Marco, MenuItemRow, nada, OrderTracker, Resumen, Tag, Tarjeta, TimeSlots } from "./ClienteFogon2";
import { Encabezado } from "./ClientePastel";
import type { Ctx, Pantalla } from "./tipos";

export const CAMION = "Camión Doña Lila";
export const FC = { camion: "/paginas/food-formato-camion-de-comida.c8d8bf17.webp", tacos: "/paginas/food-platos-tacos.83eecb46.webp", torta: "/paginas/food-platos-sandwiches-y-tortas.b96e08a1.webp", agua: "/paginas/food-bebidas-aguas-frescas-y-raspados.7942b9b5.webp" };
const PUNTO: LL = [40.9584, -75.9746];
const NEG = "CAMIÓN DOÑA LILA";
export const SUB = 2800, IMPUESTO = 168, SERVICIO = 224, TOTAL_CAMION = SUB + IMPUESTO + SERVICIO;
/* Las paradas de la semana. Hoy es viernes 15 de enero. */
export type Parada = { k: string; dow: [string, string]; d: string; lugar: [string, string]; hora: string; hoy?: boolean };
export const PARADAS: Parada[] = [
  { k: "a", dow: ["VIE", "FRI"], d: "15", lugar: ["Main St y Broad St", "Main St and Broad St"], hora: "11:00 AM – 2:00 PM", hoy: true },
  { k: "b", dow: ["VIE", "FRI"], d: "15", lugar: ["Estacionamiento del parque", "The park’s parking lot"], hora: "5:00 – 8:00 PM", hoy: true },
  { k: "c", dow: ["SÁB", "SAT"], d: "16", lugar: ["Mercado de los sábados", "Saturday market"], hora: "12:00 – 4:00 PM" },
  { k: "d", dow: ["MIÉ", "WED"], d: "20", lugar: ["Main St y Broad St", "Main St and Broad St"], hora: "11:00 AM – 2:00 PM" }];

const parque = (c: Ctx) => c.E2("Estacionamiento del parque", "The park’s parking lot");
const Suelto = ({ children }: { children: ReactNode }) => <button type="button" className="min-h-11 text-[13.5px] font-bold text-ink/70">{children}</button>;
export const Mapa = ({ c, etiqueta, lugar, pie, puntos }: { c: Ctx; etiqueta: string; lugar?: string; pie?: string; puntos?: { ll: LL; color: string }[] }) =>
  <div className={caja}><MiniMapa centro={PUNTO} z={puntos ? 14 : 16} etiqueta={etiqueta} lugar={lugar} pie={pie} puntos={puntos} desk={c.desk} /></div>;
const Cuenta = ({ c }: { c: Ctx }) => <Resumen c={c} lineas={[[2, c.E2("Tacos de carne asada (3)", "Carne asada tacos (3)"), usd(2400)], [1, c.E2("Agua de jamaica", "Hibiscus drink"), usd(400)]]} cargos={[["Subtotal", usd(SUB)], [c.E2("Impuesto", "Tax"), usd(IMPUESTO)], [c.E2("Cargo de servicio", "Service fee"), usd(SERVICIO)]]} total={usd(TOTAL_CAMION)} />;
const Escribir = ({ c }: { c: Ctx }) => <div className="flex"><Button variant="secondary" icon="chat" block onClick={nada}>{c.E2("Escribir al negocio", "Message the business")}</Button></div>;
const recoge = (c: Ctx) => <div className={caja}><Donde t={parque(c)} s={c.E2("Hoy, 5:30 PM. Con tu código.", "Today, 5:30 PM. With your code.")} boton={c.E2("Cómo llegar", "Directions")} /></div>;

/* Las paradas: el día, el lugar, las horas y pedir. `aqui`: en la primera está ahora. */
function Paradas({ c, aqui, L = PARADAS }: { c: Ctx; aqui?: boolean; L?: Parada[] }) {
  const { E2 } = c;
  return (
    <div className={caja}><div className="font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{aqui ? E2("Dónde va a estar", "Where it’ll be") : E2("Después", "After that")}</div>
      <div className="mt-1.5">{L.map((x, i) => (
        <div key={x.k} className={`flex items-center gap-3 py-3 ${i ? "border-t border-ink/[.07]" : ""}`}>
          <span className="grid w-11 flex-none place-items-center rounded-[12px] bg-ink/5 py-1.5"><span className="font-mono text-[9px] font-bold tracking-[0.08em] text-ink/60">{x.hoy ? E2("HOY", "TODAY") : E2(...x.dow)}</span><span className="font-display text-[17px] font-extrabold leading-[1.1]">{x.d}</span></span>
          <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold leading-[1.35]">{E2(...x.lugar)}</div><div className="mt-0.5 text-[12px] font-medium leading-[1.4] text-ink/60">{x.hora}</div></div>
          {aqui && !i ? <Tag tone="signal">{E2("AHORA", "NOW")}</Tag> : <button type="button" className="min-h-11 flex-none text-[12.5px] font-bold text-action">{E2("Pedir", "Order")}</button>}
        </div>))}</div>
    </div>);
}
const Seguir = ({ c, on }: { c: Ctx; on?: boolean }) => (
  <div className={`${caja} flex items-center gap-3`}><div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold">{on ? c.E2("Lo sigues", "You follow it") : c.E2("Entérate cuando llegue", "Know when it arrives")}</div><div className="mt-0.5 text-[12px] font-medium leading-[1.45] text-ink/60">{c.E2("Un aviso al día como mucho, aunque haga varias paradas.", "One alert a day at most, even with several stops.")}</div></div>
    <Button variant={on ? "soft" : "secondary"} size="sm" onClick={nada}>{on ? c.E2("Siguiendo", "Following") : c.E2("Seguir", "Follow")}</Button></div>);

/* ── 1. La página del camión ── */
function Pagina({ c, como }: { c: Ctx; como: "aqui" | "luego" | "nada" }) {
  const { E2, desk, es } = c, aqui = como === "aqui", hay = como !== "nada";
  const fila = (n: string, d: string, p: string, image: string) => <div key={n} className="grid min-w-0"><MenuItemRow lang={es ? "ES" : "EN"} card name={n} desc={d} price={p} qty={0} image={image} abre={!hay} onOpen={nada} onPlus={nada} onMinus={nada} /></div>;
  const donde = aqui
    ? <div className="rounded-[18px] border border-line bg-white p-[15px]"><Donde t={E2("Está en Main St y Broad St", "It’s at Main St and Broad St")} s={E2("Hasta las 2:00 PM. Listo en unos 15 min.", "Until 2:00 PM. Ready in about 15 min.")} boton={E2("Cómo llegar", "Directions")} /></div>
    : hay ? <div className="rounded-[18px] border border-line bg-white p-[15px]"><Donde t={E2("Hoy, 5:00 PM: estacionamiento del parque", "Today, 5:00 PM: the park’s parking lot")} s={E2("Pide ya y recoge cuando llegue.", "Order now and pick up when it arrives.")} boton={E2("Pedir", "Order")} /></div>
      : <div className="rounded-[18px] border border-line bg-white p-[15px]"><Donde t={E2("Todavía no hay paradas esta semana", "No stops yet this week")} s={E2("Síguelo y te avisamos cuando llegue a una.", "Follow it and we’ll tell you when it reaches one.")} /></div>;
  const paradas = hay ? <Paradas c={c} L={PARADAS.slice(aqui ? 1 : 2)} /> : null;
  const menu = (
    <div className={desk ? "flex flex-col gap-7" : ""}>
      {desk ? null : <div className="flex flex-col gap-3 px-5 pt-3">{paradas}<Seguir c={c} /></div>}
      <div className={desk ? "" : "px-5 pt-6"}><div className={H2}>{E2("Menú", "Menu")}</div><div className={desk ? "mt-3 grid grid-cols-2 gap-2.5" : "mt-2.5 flex flex-col gap-2.5"}>
        {fila(E2("Tacos de carne asada (3)", "Carne asada tacos (3)"), E2("Con cebolla, cilantro y limón.", "With onion, cilantro and lime."), usd(1200), FC.tacos)}
        {fila(E2("Torta de pollo", "Chicken torta"), E2("Con aguacate y frijoles.", "With avocado and beans."), usd(1100), FC.torta)}
        {fila(E2("Agua de jamaica", "Hibiscus drink"), E2("16 onzas.", "16 ounces."), usd(400), FC.agua)}</div></div>
    </div>);
  return <Ficha c={c} abierto={aqui} aviso={donde} menu={menu} riel={<div className="flex flex-col gap-3">{paradas}<Seguir c={c} /></div>}
    neg={{ n: CAMION, k: E2("CAMIÓN DE COMIDA · HAZLETON", "FOOD TRUCK · HAZLETON"), abierto: aqui, estado: aqui ? E2("Aquí ahora · hasta las 2 PM", "Here now · until 2 PM") : hay ? E2("Llega hoy a las 5 PM", "Arrives today at 5 PM") : E2("Sin paradas", "No stops"), fotos: [FC.camion, FC.tacos, FC.torta] }} />;
}

/* ── 2. Los camiones de hoy, en el mapa ── */
function Hoy({ c }: { c: Ctx }) {
  const { E2 } = c;
  const L: [string, string, string, string, boolean][] = [
    [CAMION, E2("Main St y Broad St · hasta las 2 PM", "Main St and Broad St · until 2 PM"), "0.4 mi", FC.camion, true],
    [E2("Raspados El Sol", "El Sol Shaved Ice"), E2("Frente a la biblioteca · hasta las 6 PM", "In front of the library · until 6 PM"), "0.9 mi", FC.agua, true],
    [E2("Tortas La Rueda", "La Rueda Tortas"), E2("Llega a las 4 PM al centro", "Arrives downtown at 4 PM"), "1.2 mi", FC.torta, false]];
  const lista = <div className={caja}>{L.map(([n, s, m, f, on], i) => (
    <div key={n} className={`flex items-center gap-3 py-3 ${i ? "border-t border-ink/[.07]" : "pt-0"} last:pb-0`}><Foto src={f} w={160} className="size-[56px] flex-none rounded-[13px]" />
      <div className="min-w-0 flex-1"><div className="text-[14px] font-bold leading-[1.3]">{n}</div><div className="mt-0.5 text-[12px] font-medium leading-[1.4] text-ink/60">{s}</div><div className="mt-1 font-mono text-[11px] font-bold text-ink/60">{m}</div></div>
      {on ? <Tag tone="signal">{E2("AHORA", "NOW")}</Tag> : <Tag tone="neutral">{E2("LUEGO", "LATER")}</Tag>}</div>))}</div>;
  const mapa = <Mapa c={c} etiqueta={E2("CERCA DE TI", "NEAR YOU")} pie={E2("Violeta: tú. Verde: está ahora. Negro: llega hoy.", "Violet: you. Green: here now. Black: arrives today.")} puntos={[{ ll: [40.9568, -75.9801], color: "var(--tl-open)" }, { ll: [40.9617, -75.9705], color: "var(--tl-open)" }, { ll: [40.9551, -75.9688], color: "var(--tl-ink)" }]} />;
  return <Marco c={c} volver={E2("Comida", "Food")} titulo={E2("Camiones hoy", "Food trucks today")} sub={E2("HAZLETON · VIERNES 15 DE ENERO", "HAZLETON · FRIDAY, JANUARY 15")} izq={c.desk ? lista : <>{mapa}{lista}</>} der={c.desk ? mapa : null} />;
}

/* ── 3. Pedir para una parada ── */
function Pagar({ c }: { c: Ctx }) {
  const { E2 } = c;
  return <Marco c={c} volver={CAMION} titulo={E2("Finalizar pedido", "Checkout")} sub={NEG}
    izq={<><div className={caja}><div className={K}>{E2("RECOGES EN ESTA PARADA", "PICKUP AT THIS STOP")}</div><div className="mt-[11px]"><Donde t={parque(c)} s={E2("Hoy, 5:00 a 8:00 PM", "Today, 5:00 to 8:00 PM")} boton={E2("Cambiar", "Change")} /></div>
        <div className="mt-3.5 text-[13.5px] font-bold">{E2("¿A qué hora?", "What time?")}</div><div className="mt-2 grid"><TimeSlots slots={["5:15 PM", "5:30 PM", "5:45 PM", "6:00 PM", "6:15 PM", "6:30 PM"].map((t, i) => (i ? { t, taken: false } : { t: `5:15 · ${E2("Lleno", "Full")}`, taken: true }))} selected="5:30 PM" onSelect={nada} /></div></div>
      <div className={caja}><div className={K}>{E2("PAGO", "PAYMENT")}</div><div className="mt-[11px]"><Tarjeta c={c} /></div></div></>}
    der={<><Cuenta c={c} /><p className="m-0 px-1 text-[12.5px] font-medium leading-[1.5] text-ink/70">{E2("Si el camión no llega o cambia de lugar, te avisamos y cancelas gratis.", "If the truck doesn’t show up or moves, we’ll tell you and you can cancel for free.")}</p></>}
    barra={<Button variant="action" block onClick={nada}>{E2("Pagar", "Pay")} · {usd(TOTAL_CAMION)}</Button>} />;
}
function Pedido({ c, llego }: { c: Ctx; llego?: boolean }) {
  const { E2, desk } = c;
  const steps = [{ label: E2("Pagado", "Paid"), time: "1:12 PM", state: "done" }, { label: llego ? E2("El camión llegó", "The truck arrived") : E2("Llega el camión", "The truck arrives"), time: llego ? "4:52 PM" : E2("Desde las 5:00 PM", "From 5:00 PM"), state: llego ? "done" : "current" }, { label: E2("Listo para recoger", "Ready for pickup"), time: "5:30 PM", state: llego ? "current" : "next" }];
  return <Marco c={c} volver={CAMION} titulo={E2("Tu pedido", "Your order")} sub={E2(`PEDIDO #1088 · ${NEG}`, `ORDER #1088 · ${NEG}`)}
    izq={<><Encabezado k={llego ? E2("YA LLEGÓ", "IT’S HERE") : E2("PAGADO", "PAID")} t={llego ? E2("El camión está en el parque", "The truck is at the park") : E2("Recoges hoy a las 5:30 PM", "Pick up today at 5:30 PM")} s={llego ? E2("Tu comida sale a las 5:30 PM. Da tu código al recoger.", "Your food is ready at 5:30 PM. Give your code at pickup.") : E2("Te avisamos cuando el camión llegue a la parada.", "We’ll tell you when the truck reaches the stop.")}>
        {llego ? <div className="mt-4 flex items-center justify-between rounded-[14px] bg-ink/5 px-4 py-3"><span className="text-[13.5px] font-bold">{E2("Tu código", "Your code")}</span><span className="font-display text-[24px] font-extrabold leading-none tracking-[0.06em]">4827</span></div> : null}</Encabezado>
      <div className="grid"><OrderTracker steps={steps} horizontal={desk} /></div>{desk ? null : recoge(c)}</>}
    der={<>{desk ? recoge(c) : null}{llego ? <Mapa c={c} etiqueta={E2("ESTÁ AQUÍ", "IT’S HERE")} lugar={parque(c)} /> : null}<Cuenta c={c} /><Escribir c={c} /></>} />;
}
/* Una pantalla de aviso: qué pasó, qué sigue y sus botones. */
function Caso({ c, k, t, s, boton, otro, cuerpo, sin }: { sin?: boolean; c: Ctx; k: string; t: string; s: string; boton: string; otro?: string; cuerpo?: ReactNode }) {
  const b = <Button variant="action" block onClick={nada}>{boton}</Button>;
  return <Marco c={c} volver={CAMION} titulo={sin ? c.E2("Finalizar pedido", "Checkout") : c.E2("Tu pedido", "Your order")} sub={sin ? NEG : c.E2(`PEDIDO #1088 · ${NEG}`, `ORDER #1088 · ${NEG}`)} izq={<><Encabezado k={k} t={t} s={s} />{cuerpo}</>} der={<div className="grid gap-2">{c.desk ? b : null}{otro ? <Suelto>{otro}</Suelto> : null}</div>} barra={c.desk ? undefined : b} />;
}
const Cambio = ({ c }: { c: Ctx }) => <div className={caja}>{([[c.E2("ANTES", "BEFORE"), parque(c), c.E2("Hoy, 5:30 PM", "Today, 5:30 PM"), false], [c.E2("AHORA", "NOW"), c.E2("Frente a la biblioteca", "In front of the library"), c.E2("Hoy, 5:30 PM · a 0.7 mi del anterior", "Today, 5:30 PM · 0.7 mi from the first one"), true]] as const).map(([k, t, s, on], i) => (
  <div key={k} className={i ? "mt-3 border-t border-ink/[.07] pt-3" : ""}><div className={K}>{k}</div><div className={`mt-1.5 text-[14px] font-bold ${on ? "" : "text-ink/60 line-through"}`}>{t}</div><div className="mt-0.5 text-[12.5px] font-medium text-ink/60">{s}</div></div>))}</div>;
const devuelto = (c: Ctx) => c.E2("El dinero llega a tu Visa ··4242 en 5 a 10 días.", "The money reaches your Visa ··4242 in 5 to 10 days.");

const caso = (id: string, es: string, en: string, que: string, v: (c: Ctx) => ReactNode): Pantalla => ({ id: `camion-${id}`, donde: "cliente", grupo: "c9", es, en, que, v });
export const CLIENTE_CAMION: Pantalla[] = [
  caso("hoy", "Los camiones de hoy", "Today’s trucks", "El mapa: quién está ahora y quién llega.", (c) => <Hoy c={c} />),
  caso("aqui", "La página: está aquí ahora", "The page: here now", "Dónde está, hasta cuándo y sus paradas.", (c) => <Pagina c={c} como="aqui" />),
  caso("luego", "La página: llega después", "The page: arriving later", "La próxima parada, y pedir desde ya.", (c) => <Pagina c={c} como="luego" />),
  caso("nada", "La página: sin paradas", "The page: no stops", "Seguirlo para enterarse.", (c) => <Pagina c={c} como="nada" />),
  caso("pagar", "Pedir para una parada", "Ordering for a stop", "El lugar, la hora y el total.", (c) => <Pagar c={c} />),
  caso("pedido", "Pagado", "Paid", "Espera a que el camión llegue.", (c) => <Pedido c={c} />),
  caso("llego", "El camión llegó", "The truck arrived", "El mapa y su código.", (c) => <Pedido c={c} llego />),
  caso("tarda", "No ha llegado", "It hasn’t arrived", "Espera o cancela gratis.", (c) => <Caso c={c} k={c.E2("TODAVÍA NO LLEGA", "NOT THERE YET")} t={c.E2("El camión va tarde", "The truck is running late")} s={c.E2("Tenía que estar desde las 5:00 PM y no ha dicho que llegó. Puedes esperar o cancelar gratis. Si no llega antes de las 8:00 PM, te devolvemos todo sin que hagas nada.", "It was due from 5:00 PM and hasn’t said it’s there. You can wait or cancel for free. If it doesn’t arrive by 8:00 PM, we refund you automatically.")} boton={c.E2("Esperar", "Wait")} otro={c.E2("Cancelar gratis", "Cancel for free")} cuerpo={<>{recoge(c)}<Escribir c={c} /></>} />),
  caso("nunca", "Nunca llegó", "It never came", "Todo de vuelta, sin pedirlo.", (c) => <Caso c={c} k={c.E2("NO LLEGÓ", "IT DIDN’T SHOW UP")} t={c.E2(`Te devolvimos ${usd(TOTAL_CAMION)}`, `We refunded ${usd(TOTAL_CAMION)}`)} s={`${c.E2("La parada terminó a las 8:00 PM y el camión no llegó. No tienes que hacer nada.", "The stop ended at 8:00 PM and the truck never came. You don’t have to do anything.")} ${devuelto(c)}`} boton={c.E2("Ver sus otras paradas", "See its other stops")} />),
  caso("cambio", "Cambió de lugar", "It changed places", "Lo acepta o cancela gratis.", (c) => <Caso c={c} k={c.E2("CAMBIÓ DE LUGAR", "NEW LOCATION")} t={c.E2("¿Te sirve el lugar nuevo?", "Does the new place work for you?")} s={c.E2("Responde antes de las 5:00 PM. Si no respondes, cancelamos tu pedido y te devolvemos todo.", "Reply before 5:00 PM. If you don’t, we cancel your order and refund everything.")} boton={c.E2("Sí, recojo ahí", "Yes, I’ll pick up there")} otro={c.E2("Cancelar gratis", "Cancel for free")} cuerpo={<Cambio c={c} />} />),
  caso("cambio-tarde", "Cambió de lugar a última hora", "Moved at the last minute", "30 minutos para contestar, y su pedido sigue guardado.", (c) => <Caso c={c} k={c.E2("CAMBIÓ DE LUGAR · 4:55 PM", "NEW LOCATION · 4:55 PM")} t={c.E2("¿Te sirve el lugar nuevo?", "Does the new place work for you?")} s={c.E2("Tienes hasta las 5:25 PM para contestar. Mientras tanto tu pedido sigue guardado. Si no respondes, te devolvemos todo.", "You have until 5:25 PM to answer. Your order is held in the meantime. If you don’t reply, we refund everything.")} boton={c.E2("Sí, recojo ahí", "Yes, I’ll pick up there")} otro={c.E2("Cancelar gratis", "Cancel for free")} cuerpo={<Cambio c={c} />} />),
  caso("sefue", "Se fue antes de la hora", "It left early", "Todo de vuelta.", (c) => <Caso c={c} k={c.E2("EL CAMIÓN SE FUE ANTES", "THE TRUCK LEFT EARLY")} t={c.E2(`Te devolvimos ${usd(TOTAL_CAMION)}`, `We refunded ${usd(TOTAL_CAMION)}`)} s={`${c.E2("Se fue a las 5:15 PM y tu pedido era para las 5:30 PM. No tienes que hacer nada.", "It left at 5:15 PM and your order was for 5:30 PM. You don’t have to do anything.")} ${devuelto(c)}`} boton={c.E2("Ver sus otras paradas", "See its other stops")} />),
  caso("cancelada", "Canceló la parada", "The stop was canceled", "Todo de vuelta.", (c) => <Caso c={c} k={c.E2("PARADA CANCELADA", "STOP CANCELED")} t={c.E2(`Te devolvimos ${usd(TOTAL_CAMION)}`, `We refunded ${usd(TOTAL_CAMION)}`)} s={`${c.E2("Camión Doña Lila no va hoy al parque: «Se dañó el generador».", "Camión Doña Lila isn’t going to the park today: “The generator broke down.”")} ${devuelto(c)}`} boton={c.E2("Ver sus otras paradas", "See its other stops")} />),
  caso("cerrada", "Ya no se pide para esa parada", "Too late for that stop", "Y cuál es la siguiente.", (c) => <Caso c={c} sin k={c.E2("ESTA PARADA YA CERRÓ", "THIS STOP IS CLOSED")} t={c.E2("La próxima es el sábado, 12:00 PM", "The next one is Saturday, 12:00 PM")} s={c.E2("La del parque recibe pedidos hasta las 7:30 PM. No se cobró nada y tu pedido sigue armado.", "The park stop takes orders until 7:30 PM. You weren’t charged and your order is still here.")} boton={c.E2("Pedir para el sábado", "Order for Saturday")} cuerpo={<Cuenta c={c} />} />),
  caso("sigue", "Lo sigue", "Following it", "Un aviso al día como mucho.", (c) => <Marco c={c} volver={CAMION} titulo={CAMION} sub={c.E2("LO SIGUES", "FOLLOWING")} izq={<><Encabezado k={c.E2("TU AVISO DE HOY · 10:56 AM", "TODAY’S ALERT · 10:56 AM")} t={c.E2("Ya está en Main St y Broad St", "It’s at Main St and Broad St")} s={c.E2("Hasta las 2:00 PM. Hoy también para en el parque, de 5:00 a 8:00 PM.", "Until 2:00 PM. Today it also stops at the park, 5:00 to 8:00 PM.")} /><Paradas c={c} aqui /></>} der={<Seguir c={c} on />} />),
];
