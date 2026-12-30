"use client";
/* Comida parte 2 · C-10, comida por semana: lo que ve el cliente · pantallas COMPUESTAS con datos de ejemplo (solo /diseno-fogon; nada llama al servidor). Las piezas de ClienteFogon2.tsx y
   ClientePastel.tsx. Comparado (BU): CookUnity (saltar o cambiar platos hasta el corte, pausa de hasta 8 semanas) y HelloFresh (la semana saltada queda marcada; el corte, un día y hora fijos).
   Se toma el calendario y el corte a la vista; lo que cambia es que aquí se avisa antes de cobrar y una pausa que termina pregunta. Reglas: comida-parte-2.md, W1 a W15. */
import * as UI from "@tolatino/ui";
import type { ComponentType, ReactNode } from "react";
import { usd } from "@/lib/dinero-comun";
import { Button, caja, Chip, Donde, Ficha, Foto, FOTO, H2, Icon, K, Marco, MenuItemRow, nada, OrderTracker, Resumen, Tag, Tarjeta } from "./ClienteFogon2";
import { Alergia, Encabezado } from "./ClientePastel";
import type { Ctx, Pantalla } from "./tipos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { QtyStepper } = UI as unknown as Record<"QtyStepper", ComponentType<any>>;
export const SEMANA = { cajas: "/paginas/food-formato-comida-preparada-por-semana.10000e1c.webp", churrasco: "/paginas/food-platos-bbq-y-asados.9992d06c.webp", vegetales: "/paginas/food-platos-vegetariana-y-vegana.1998dbc7.webp", sancocho: "/paginas/food-pais-panamena.b6c813ea.webp" };
export const PLANES = [{ d: 3, cents: 3900 }, { d: 5, cents: 6000 }, { d: 7, cents: 7700 }] as const;
const PLAN = 6000, IMPUESTO = 360, SERVICIO = 480;
export const TOTAL_SEMANA = PLAN + IMPUESTO + SERVICIO;
/* Los platos de la semana: cuántos escogió este cliente (mio), cuántos pone la cocina a quien no escoge (coc) y cuántos van en total esa semana (84, los mismos que el panel). */
export const PLATOS = [
  { k: "a", es: "Arroz con habichuelas", en: "Rice and beans", des: "Con ensalada y maduros.", den: "With salad and sweet plantains.", foto: FOTO.arroz, mio: 2, coc: 2, van: 26, nuez: false },
  { k: "b", es: "Pollo crujiente con papas", en: "Crispy chicken and fries", des: "Con ensalada de repollo.", den: "With coleslaw.", foto: FOTO.pollo, mio: 1, coc: 2, van: 20, nuez: false },
  { k: "c", es: "Sancocho", en: "Sancocho stew", des: "Res, yuca y plátano, con arroz.", den: "Beef, yuca and plantain, with rice.", foto: SEMANA.sancocho, mio: 1, coc: 1, van: 17, nuez: false },
  { k: "d", es: "Churrasco a la parrilla", en: "Grilled skirt steak", des: "Con moro de guandules.", den: "With pigeon pea rice.", foto: SEMANA.churrasco, mio: 1, coc: 1, van: 14, nuez: false },
  { k: "e", es: "Bowl de vegetales", en: "Veggie bowl", des: "Quinua, aguacate y nueces.", den: "Quinoa, avocado and tree nuts.", foto: SEMANA.vegetales, mio: 0, coc: 1, van: 7, nuez: true },
] as const;

const semana = (c: Ctx) => c.E2("Comida por semana", "Weekly meals");
const NEG = "COCINA DOÑA LILA";
const cinco = (c: Ctx) => c.E2("5 platos a la semana", "5 meals a week");
const cargos = (c: Ctx): [string, string][] => [["Subtotal", usd(PLAN)], [c.E2("Impuesto", "Tax"), usd(IMPUESTO)], [c.E2("Cargo de servicio", "Service fee"), usd(SERVICIO)]];
const Cuenta = ({ c }: { c: Ctx }) => <Resumen c={c} lineas={[[1, cinco(c), usd(PLAN)]]} cargos={cargos(c)} total={usd(TOTAL_SEMANA)} />;
const Suelto = ({ children, rojo }: { children: ReactNode; rojo?: boolean }) => <button type="button" className={`min-h-11 text-[13.5px] font-bold ${rojo ? "text-danger" : "text-ink/70"}`}>{children}</button>;
const Escribir = ({ c }: { c: Ctx }) => <div className="flex"><Button variant="secondary" icon="chat" block onClick={nada}>{c.E2("Escribir al negocio", "Message the business")}</Button></div>;
const recoge = (c: Ctx) => <div className={caja}><Donde t={c.E2("Domingo 17 de enero, 12:00 a 4:00 PM", "Sunday, January 17, 12:00 to 4:00 PM")} s={c.E2("123 Main St, Hazleton. Con tu código.", "123 Main St, Hazleton. With your code.")} boton={c.E2("Cómo llegar", "Directions")} /></div>;
/* Los platos que lleva una semana. */
const Lleva = ({ c, t, der }: { c: Ctx; t: string; der?: ReactNode }) => (
  <div className={caja}>
    <div className="flex items-center justify-between gap-3"><div className="font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{t}</div>{der}</div>
    <div className="mt-3 flex flex-col gap-3">{PLATOS.filter((p) => p.mio).map((p) => (
      <div key={p.k} className="flex items-center gap-3"><Foto src={p.foto} w={160} className="size-[52px] flex-none rounded-[12px]" /><span className="min-w-0 flex-1 text-[13.5px] font-bold leading-[1.35]">{c.E2(p.es, p.en)}</span><span className="flex-none font-mono text-[12.5px] font-bold">{p.mio}×</span></div>))}</div>
  </div>);

/* ── 1. En la página del negocio ── */
function FichaSemana({ c }: { c: Ctx }) {
  const { E2, desk, es } = c, lang = es ? "ES" : "EN";
  const fila = (n: string, d: string, p: string, image: string, abre = false) => <div key={n} className="grid min-w-0"><MenuItemRow lang={lang} card abre={abre} name={n} desc={d} price={p} qty={0} image={image} onOpen={nada} onPlus={nada} onMinus={nada} /></div>;
  const seccion = (t: string, L: ReactNode) => <div key={t} className={desk ? "" : "px-5 pt-6"}><div className={H2}>{t}</div><div className={desk ? "mt-3 grid grid-cols-2 gap-2.5" : "mt-2.5 flex flex-col gap-2.5"}>{L}</div></div>;
  const menu = (
    <div className={desk ? "flex flex-col gap-7" : ""}>
      {seccion(semana(c), fila(E2("3, 5 o 7 platos a la semana", "3, 5 or 7 meals a week"), E2("Recoges los domingos. Saltas o terminas cuando quieras.", "Pick up on Sundays. Skip or end anytime."), E2("Desde $39", "From $39"), SEMANA.cajas, true))}
      {seccion(E2("Para hoy", "For today"), <>
        {fila(E2("Arroz con habichuelas", "Rice and beans"), E2("Con ensalada y maduros.", "With salad and sweet plantains."), usd(1300), FOTO.arroz)}
        {fila(E2("Empanadas (3)", "Empanadas (3)"), E2("De res, pollo o queso.", "Beef, chicken or cheese."), usd(900), FOTO.empanadas)}</>)}
    </div>);
  const riel = (
    <div className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white p-5 shadow-[var(--shadow-float)]">
      <span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.03em]">{E2("Tu pedido", "Your order")}</span>
      <div className="flex items-center gap-3 py-1"><span className="grid size-11 flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="bag" size={19} /></span><span className="text-[13.5px] font-medium leading-[1.45] text-ink/65">{E2("Agrega algo del menú para empezar.", "Add something from the menu to start.")}</span></div>
    </div>);
  return <Ficha c={c} abierto aviso={null} riel={riel} menu={menu} />;
}

/* ── 2. Escoger el plan y los platos (la misma pantalla para cambiarlos después) ── */
const Plan = ({ c, on }: { c: Ctx; on: number }) => (
  <div role="radiogroup" aria-label={c.E2("Platos por semana", "Meals per week")} className="grid grid-cols-3 gap-2">{PLANES.map((p) => (
    <button key={p.d} type="button" role="radio" aria-checked={p.d === on} className={`flex min-h-[86px] flex-col items-center justify-center rounded-[14px] border-[1.5px] px-1.5 ${p.d === on ? "border-ink bg-ink text-white" : "border-ink/[.12] bg-white"}`}>
      <span className="font-display text-[22px] font-extrabold leading-none tracking-[-0.03em]">{p.d}</span><span className="mt-1.5 text-[12px] font-semibold">{c.E2("platos", "meals")}</span><span className="mt-1 text-[13px] font-bold">{usd(p.cents)}</span></button>))}</div>);
function Escoger({ c, cambia, choca }: { c: Ctx; cambia?: boolean; choca?: boolean }) {
  const { E2, es, desk } = c, n = choca ? 0 : 5;
  const izq = (
    <>
      {choca ? <Encabezado k={E2("FALTAN TUS PLATOS", "YOUR MEALS ARE MISSING")} t={E2("Escoge antes del jueves, 8:00 PM", "Choose before Thursday, 8:00 PM")} s={E2("El menú de la cocina lleva nueces y las marcaste como alergia, así que no lo ponemos por ti. Si no escoges, esta semana se salta y no pagas nada.", "The kitchen’s menu has tree nuts, which you marked as an allergy, so we won’t choose it for you. If you don’t choose, this week is skipped and you pay nothing.")} /> : null}
      {choca ? <Alergia c={c} /> : null}
      {cambia || choca ? null : <div className={caja}><div className="text-[14px] font-bold">{E2("¿Cuántos platos a la semana?", "How many meals a week?")}</div><div className="mt-3"><Plan c={c} on={5} /></div></div>}
      <div>
        <div className="flex items-baseline justify-between gap-3 px-1"><span className={H2}>{E2("Semana del 17 de enero", "Week of January 17")}</span><span className="flex-none font-mono text-[11px] font-bold tracking-[0.06em] text-ink/60">{E2(`${n} DE 5`, `${n} OF 5`)}</span></div>
        <div className={desk ? "mt-3 grid grid-cols-2 gap-2.5" : "mt-2.5 flex flex-col gap-2.5"}>{PLATOS.map((p) => <div key={p.k} className="grid min-w-0"><MenuItemRow lang={es ? "ES" : "EN"} card name={E2(p.es, p.en)} desc={E2(p.des, p.den)} price={E2("Incluido", "Included")} qty={choca ? 0 : p.mio} image={p.foto} tags={p.nuez ? [{ label: E2("NUECES", "TREE NUTS"), tone: choca ? "danger" : "neutral" }] : []} onOpen={nada} onPlus={nada} onMinus={nada} /></div>)}</div>
        {choca ? null : <p className="m-0 px-1 pt-3 text-[12.5px] font-medium leading-[1.5] text-ink/70">{E2("Si una semana no escoges, va el menú de la cocina. Si ese menú lleva algo que marcaste como alergia, no se cobra hasta que escojas.", "If you don’t choose one week, you get the kitchen’s menu. If that menu has something you marked as an allergy, you aren’t charged until you choose.")}</p>}
      </div>
      {cambia || choca ? null : <div className={caja}><div className="flex items-baseline justify-between gap-2.5"><span className="text-[14px] font-bold">{E2("Alergias", "Allergies")}</span><span className="font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{E2("OPCIONAL", "OPTIONAL")}</span></div>
        <div className="mt-2.5 flex flex-wrap gap-2">{[E2("Leche", "Milk"), E2("Huevo", "Egg"), E2("Nueces", "Tree nuts"), E2("Trigo", "Wheat"), E2("Otra", "Other")].map((x) => <Chip key={x} variant="filter" onClick={nada}>{x}</Chip>)}</div></div>}
    </>);
  const boton = cambia || choca ? <Button variant="action" block disabled={choca} onClick={nada}>{choca ? E2("Escoge 5 platos", "Choose 5 meals") : E2("Guardar mis platos", "Save my meals")}</Button> : <Button variant="action" block onClick={nada}>{E2("Seguir", "Continue")} · {usd(PLAN)}</Button>;
  const saltar = <Suelto>{E2("Saltar esta semana", "Skip this week")}</Suelto>;
  const der = choca ? (desk ? null : saltar) : desk ? <Lleva c={c} t={E2("Tu semana", "Your week")} /> : null;
  return <Marco c={c} titulo={cambia || choca ? E2("Tus platos", "Your meals") : semana(c)} sub={E2(`${NEG} · CAMBIAS HASTA EL JUE 14, 8 PM`, `${NEG} · CHANGE UNTIL THU 14, 8 PM`)} izq={izq} der={der} barra={choca && desk ? <div className="grid gap-2">{boton}{saltar}</div> : boton} />;
}

/* ── 3. Apuntarse: qué se cobra, cuándo, y cómo se para ── */
function Apuntarse({ c }: { c: Ctx }) {
  const { E2 } = c;
  const izq = (
    <>
      <Encabezado k={E2("HOY NO PAGAS NADA", "YOU PAY NOTHING TODAY")} t={E2(`${usd(TOTAL_SEMANA)} el jueves 14, 8:00 PM`, `${usd(TOTAL_SEMANA)} on Thursday the 14th, 8:00 PM`)} s={E2("Después, lo mismo cada jueves, solo por las semanas que no saltes. Te avisamos un día antes de cada cobro.", "Then the same every Thursday, only for the weeks you don’t skip. We remind you a day before each charge.")} />
      <div className={caja}><div className={K}>{E2("RECOGES", "PICKUP")}</div><div className="mt-[11px]"><Donde t={E2("Los domingos, 12:00 a 4:00 PM", "Sundays, 12:00 to 4:00 PM")} s={E2("Zona de Hazleton. La dirección se ve con el primer cobro.", "Hazleton area. The address shows with the first charge.")} /></div></div>
      <div className={caja}><div className={K}>{E2("PAGO", "PAYMENT")}</div><div className="mt-[11px]"><Tarjeta c={c} /></div>
        <ul className="m-0 mt-3 flex list-none flex-col gap-2.5 border-t border-ink/[.07] p-0 pt-3.5">{[E2("Saltas, pausas o terminas con un toque, hasta el jueves a las 8:00 PM.", "Skip, pause or end with one tap, until Thursday at 8:00 PM."), E2("Después de cobrar, o si no recoges, esa semana no se devuelve.", "Once charged, or if you don’t pick up, that week isn’t refunded."), E2("Si la cocina no puede, no pagas o se te devuelve todo.", "If the kitchen can’t make it, you don’t pay or you get it all back.")].map((t) => (
          <li key={t} className="flex items-start gap-2.5 text-[12.5px] font-medium leading-[1.5] text-ink/75"><span className="mt-0.5 grid flex-none"><Icon name="check" size={14} strokeWidth={2.2} /></span>{t}</li>))}</ul></div>
    </>);
  const der = (
    <><Cuenta c={c} />
      <button type="button" role="checkbox" aria-checked className="flex min-h-11 w-full items-start gap-2.5 px-1 text-left"><span className="grid size-5 flex-none place-items-center rounded-md border-[1.5px] border-ink bg-ink"><Icon name="check" size={13} color="var(--tl-white)" strokeWidth={2.4} /></span>
        <span className="text-[12.5px] font-semibold leading-[1.45] text-ink/75">{E2(`Acepto que se cobren ${usd(TOTAL_SEMANA)} cada semana a mi tarjeta hasta que yo lo termine.`, `I agree to a ${usd(TOTAL_SEMANA)} charge to my card every week until I end it.`)}</span></button></>);
  return <Marco c={c} titulo={E2("Apuntarte", "Sign up")} sub={NEG} izq={izq} der={der} barra={<Button variant="action" block onClick={nada}>{E2("Apuntarme", "Sign me up")}</Button>} />;
}

/* ── 4. Mi plan: las semanas ── */
type Sem = { d: string; t: string; s: string; tag?: [string, string]; der?: string };
const Semanas = ({ c }: { c: Ctx }) => {
  const { E2 } = c;
  const L: Sem[] = [
    { d: "24", t: E2("Menú de la cocina", "Kitchen’s menu"), s: E2("Cambias hasta el jue 21, 8 PM", "Change until Thu 21, 8 PM"), der: E2("Escoger", "Choose") },
    { d: "31", t: E2("La saltaste", "You skipped it"), s: E2("No se cobra", "No charge"), tag: [E2("SALTADA", "SKIPPED"), "neutral"], der: E2("Volver a ponerla", "Put it back") },
    { d: "7", t: E2("La cocina descansa", "The kitchen is off"), s: E2("No se cobra a nadie", "No one is charged"), tag: [E2("SIN COMIDA", "NO MEALS"), "neutral"] },
    { d: "14", t: E2("El menú sale el lunes 8", "The menu comes out Monday the 8th"), s: E2("Cambias hasta el jue 11, 8 PM", "Change until Thu 11, 8 PM"), der: E2("Saltar", "Skip") }];
  return (
    <div className={caja}><div className="font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{E2("Las que siguen", "Coming up")}</div>
      <div className="mt-1.5">{L.map((x, i) => (
        <div key={x.d} className={`flex items-center gap-3 py-3 ${i ? "border-t border-ink/[.07]" : ""}`}>
          <span className="grid w-11 flex-none place-items-center rounded-[12px] bg-ink/5 py-1.5"><span className="font-mono text-[9px] font-bold tracking-[0.08em] text-ink/60">{E2(+x.d > 14 ? "ENE" : "FEB", +x.d > 14 ? "JAN" : "FEB")}</span><span className="font-display text-[17px] font-extrabold leading-[1.1]">{x.d}</span></span>
          <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold leading-[1.35]">{x.t}</div><div className="mt-0.5 text-[12px] font-medium leading-[1.4] text-ink/60">{x.s}</div></div>
          {x.der ? <button type="button" className="min-h-11 max-w-[104px] flex-none text-right text-[12.5px] font-bold leading-[1.3] text-action">{x.der}</button> : x.tag ? <Tag tone={x.tag[1]}>{x.tag[0]}</Tag> : null}
        </div>))}</div>
    </div>);
};
function MiPlan({ c, aviso }: { c: Ctx; aviso?: boolean }) {
  const { E2, desk } = c;
  const cambiar = <Button variant={aviso ? "secondary" : "action"} block onClick={nada}>{E2("Cambiar mis platos", "Change my meals")}</Button>, saltar = <Button variant="secondary" block onClick={nada}>{E2("Saltar esta semana", "Skip this week")}</Button>;
  const cab = aviso
    ? <Encabezado k={E2("MAÑANA SE COBRA", "CHARGED TOMORROW")} t={E2(`${usd(TOTAL_SEMANA)}, el jueves 14 a las 8:00 PM`, `${usd(TOTAL_SEMANA)}, Thursday the 14th at 8:00 PM`)} s={E2("Es tu comida del domingo 17, a tu Visa ··4242. Si no la quieres, sáltala antes de esa hora y no pagas nada.", "It’s your meals for Sunday the 17th, on your Visa ··4242. If you don’t want them, skip before then and you pay nothing.")}><div className="mt-4 grid grid-cols-2 gap-2">{saltar}{cambiar}</div></Encabezado>
    : <Encabezado k={E2("ESTA SEMANA", "THIS WEEK")} t={E2("Tu comida es para el domingo 17 de enero", "Your meals are set for Sunday, January 17")} s={E2(`Se cobran ${usd(TOTAL_SEMANA)} el jueves 14 a las 8:00 PM. Hasta ahí cambias o saltas gratis.`, `${usd(TOTAL_SEMANA)} is charged Thursday the 14th at 8:00 PM. Until then, change or skip for free.`)}><div className="mt-4 grid grid-cols-2 gap-2">{saltar}{cambiar}</div></Encabezado>;
  const der = (
    <>{desk && !aviso ? <Lleva c={c} t={E2("Tus platos", "Your meals")} /> : null}{aviso ? <Cuenta c={c} /> : null}
      {aviso ? null : <div className={caja}><div className={K}>{E2("TU PLAN", "YOUR PLAN")}</div><div className="mt-2.5 flex items-baseline justify-between gap-3"><span className="text-[14px] font-bold">{cinco(c)}</span><span className="text-[14px] font-bold">{usd(PLAN)}</span></div><div className="mt-3"><Tarjeta c={c} /></div></div>}
      <Escribir c={c} />
      {aviso ? null : <div className="grid grid-cols-2 gap-2"><Suelto>{E2("Pausar", "Pause")}</Suelto><Suelto rojo>{E2("Terminar", "End plan")}</Suelto></div>}</>);
  return <Marco c={c} titulo={semana(c)} sub={NEG} izq={<>{cab}{!desk || aviso ? <Lleva c={c} t={E2("Tus platos", "Your meals")} /> : null}{aviso ? null : <Semanas c={c} />}</>} der={der} />;
}

/* ── 5. Cobrada, y lo que sale distinto ── */
function Cobrada({ c, tarde }: { c: Ctx; tarde?: boolean }) {
  const { E2, desk } = c;
  const steps = [{ label: E2("Pagado", "Paid"), time: E2("Jue 14, 8:00 PM", "Thu 14, 8:00 PM"), state: "done" }, { label: E2("Se prepara", "Being made"), time: E2("Desde el vie 15", "From Fri 15"), state: "current" }, { label: E2("Listo para recoger", "Ready for pickup"), time: E2("Dom 17, 12:00 PM", "Sun 17, 12:00 PM"), state: "next" }];
  return <Marco c={c} titulo={E2("Tu semana", "Your week")} sub={E2(`PEDIDO #1071 · ${NEG}`, `ORDER #1071 · ${NEG}`)}
    izq={<><Encabezado k={tarde ? E2("YA NO SE PUEDE CAMBIAR", "TOO LATE TO CHANGE") : E2("PAGADA", "PAID")} t={tarde ? E2("Esta semana cerró el jueves a las 8:00 PM", "This week closed Thursday at 8:00 PM") : E2("Recoges el domingo 17 de enero", "Pick up on Sunday, January 17")} s={tarde ? E2("Tu cambio no se guardó: la cocina ya compró. Va lo que tenías. La semana del 24 sí la puedes cambiar o saltar.", "Your change wasn’t saved: the kitchen already shopped. You get what you had. You can still change or skip the week of the 24th.") : E2("Te avisamos cuando esté listo.", "We’ll let you know when it’s ready.")} />
      {tarde ? null : <div className="grid"><OrderTracker steps={steps} horizontal={desk} /></div>}{desk ? null : recoge(c)}<Lleva c={c} t={E2("Lo que llevas", "What you’re getting")} /></>}
    der={<>{desk ? recoge(c) : null}<Cuenta c={c} /><Escribir c={c} />{tarde && desk ? <div className="grid"><Button variant="action" block onClick={nada}>{E2("Ver la semana del 24", "See the week of the 24th")}</Button></div> : null}</>}
    barra={tarde && !desk ? <Button variant="action" block onClick={nada}>{E2("Ver la semana del 24", "See the week of the 24th")}</Button> : undefined} />;
}
/* Una pantalla de aviso: qué pasó, qué sigue y un botón. */
function Caso({ c, k, t, s, boton, otro, cuerpo, rojo }: { c: Ctx; k: string; t: string; s: string; boton: string; otro?: string; cuerpo?: ReactNode; rojo?: boolean }) {
  const b = <Button variant="action" block onClick={nada}>{boton}</Button>;
  return <Marco c={c} titulo={semana(c)} sub={NEG} izq={<><Encabezado k={k} t={t} s={s} />{cuerpo}</>} der={<div className="grid gap-2">{c.desk ? b : null}{otro ? <Suelto rojo={rojo}>{otro}</Suelto> : null}</div>} barra={c.desk ? undefined : b} />;
}
const TuPlan = ({ c, precio }: { c: Ctx; precio?: string }) => <div className={caja}><div className="flex items-center gap-3"><Foto src={SEMANA.cajas} w={160} className="size-[60px] flex-none rounded-[14px]" /><div className="min-w-0 flex-1"><div className="text-[14px] font-bold">{cinco(c)}</div><div className="mt-0.5 text-[12.5px] font-medium text-ink/60">{precio ?? c.E2(`${usd(PLAN)} a la semana`, `${usd(PLAN)} a week`)}</div></div></div></div>;
const PagoCaja = ({ c }: { c: Ctx }) => <div className={caja}><div className={K}>{c.E2("PAGO", "PAYMENT")}</div><div className="mt-[11px]"><Tarjeta c={c} /></div></div>;
const Pausar = ({ c }: { c: Ctx }) => <Marco c={c} titulo={c.E2("Pausar", "Pause")} sub={NEG}
  izq={<><div className={`${caja} flex items-center justify-between gap-4`}><div><div className="text-[14px] font-bold">{c.E2("¿Cuántas semanas?", "How many weeks?")}</div><div className="mt-0.5 text-[12px] font-medium text-ink/60">{c.E2("Hasta 8", "Up to 8")}</div></div><QtyStepper value={3} onDec={nada} onInc={nada} decLabel={c.E2("Menos semanas", "Fewer weeks")} incLabel={c.E2("Más semanas", "More weeks")} /></div>
    <Encabezado k={c.E2("SIN COMIDA NI COBROS", "NO MEALS, NO CHARGES")} t={c.E2("Del 17 al 31 de enero", "January 17 to 31")} s={c.E2("Al terminar te preguntamos si sigues. Si no respondes, no se cobra nada.", "When it ends, we ask if you want to continue. If you don’t reply, nothing is charged.")} /></>}
  der={null} barra={<Button variant="action" block onClick={nada}>{c.E2("Pausar 3 semanas", "Pause for 3 weeks")}</Button>} />;

const caso = (id: string, es: string, en: string, que: string, v: (c: Ctx) => ReactNode): Pantalla => ({ id: `semana-${id}`, donde: "cliente", grupo: "c10", es, en, que, v });
export const CLIENTE_SEMANA: Pantalla[] = [
  caso("ficha", "En la página del negocio", "On the business page", "Un renglón más del menú.", (c) => <FichaSemana c={c} />),
  caso("escoger", "Escoger plan y platos", "Choosing the plan and meals", "3, 5 o 7 platos, y qué pasa si no escoge.", (c) => <Escoger c={c} />),
  caso("apuntarse", "Apuntarse", "Signing up", "Hoy no paga; cuándo se cobra y cómo se para.", (c) => <Apuntarse c={c} />),
  caso("mia", "Su plan", "Their plan", "Las semanas, con saltar, cambiar, pausar y terminar.", (c) => <MiPlan c={c} />),
  caso("aviso", "Un día antes del cobro", "A day before the charge", "El monto, la hora y «Saltar».", (c) => <MiPlan c={c} aviso />),
  caso("cobrada", "La semana pagada", "The paid week", "Dónde y cuándo recoge.", (c) => <Cobrada c={c} />),
  caso("choca", "Sus alergias chocan con el menú", "Their allergies clash with the menu", "No se cobra hasta que escoja.", (c) => <Escoger c={c} choca />),
  caso("tarde", "Ya pasó el corte", "Past the cutoff", "El cambio no se guardó y por qué.", (c) => <Cobrada c={c} tarde />),
  caso("tarjeta", "La tarjeta no pasó", "The card was declined", "Hasta cuándo puede arreglarlo.", (c) => <Caso c={c} k={c.E2("NO SE PUDO COBRAR", "PAYMENT DIDN’T GO THROUGH")} t={c.E2("Tu tarjeta no pasó", "Your card was declined")} s={c.E2("Probamos otra vez mañana a las 8:00 AM. Si no pasa, la semana del 17 se salta sola y no pagas nada.", "We’ll try again tomorrow at 8:00 AM. If it doesn’t go through, the week of the 17th is skipped and you pay nothing.")} boton={c.E2(`Pagar ${usd(TOTAL_SEMANA)}`, `Pay ${usd(TOTAL_SEMANA)}`)} otro={c.E2("Saltar esta semana", "Skip this week")} cuerpo={<><PagoCaja c={c} /><Lleva c={c} t={c.E2("Tus platos", "Your meals")} /></>} />),
  caso("dos", "Dos semanas sin poder cobrar", "Two weeks without payment", "El plan queda en pausa.", (c) => <Caso c={c} k={c.E2("EN PAUSA", "ON HOLD")} t={c.E2("Pausamos tu plan", "We put your plan on hold")} s={c.E2("Tu tarjeta no pasó dos semanas seguidas. No debes nada y no se cobra más hasta que pongas una que funcione.", "Your card was declined two weeks in a row. You owe nothing, and nothing else is charged until you add one that works.")} boton={c.E2("Seguir con otra tarjeta", "Continue with another card")} otro={c.E2("Terminar mi plan", "End my plan")} rojo cuerpo={<><TuPlan c={c} /><PagoCaja c={c} /></>} />),
  caso("pausar", "Pausar", "Pausing", "Hasta 8 semanas.", (c) => <Pausar c={c} />),
  caso("sigue", "Terminó la pausa", "The pause ended", "Pregunta; no cobra sola.", (c) => <Caso c={c} k={c.E2("TERMINÓ TU PAUSA", "YOUR PAUSE ENDED")} t={c.E2("¿Sigues con tu comida?", "Want your meals back?")} s={c.E2("Si sigues, la primera es para el domingo 14 de febrero y se cobra el jueves 11. Si no respondes, no se cobra nada.", "If you continue, the first one is for Sunday, February 14, charged Thursday the 11th. If you don’t reply, nothing is charged.")} boton={c.E2("Sí, seguir", "Yes, continue")} otro={c.E2("Terminar mi plan", "End my plan")} rojo cuerpo={<TuPlan c={c} />} />),
  caso("precio", "El precio cambia", "The price changes", "Solo si acepta.", (c) => <Caso c={c} k={c.E2("CAMBIO DE PRECIO", "PRICE CHANGE")} t={c.E2("De $60 a $65 desde el 21 de febrero", "From $60 to $65 starting February 21")} s={c.E2("Solo cambia si lo aceptas. Si no, tu plan termina con la semana del 14 de febrero y no pagas más.", "It only changes if you accept. If not, your plan ends with the week of February 14 and you pay nothing more.")} boton={c.E2("Aceptar $65", "Accept $65")} otro={c.E2("Terminar mi plan", "End my plan")} rojo cuerpo={<TuPlan c={c} />} />),
  caso("devuelta", "La cocina canceló", "The kitchen canceled", "Todo de vuelta.", (c) => <Caso c={c} k={c.E2("SEMANA CANCELADA", "WEEK CANCELED")} t={c.E2(`Te devolvimos ${usd(TOTAL_SEMANA)}`, `We refunded ${usd(TOTAL_SEMANA)}`)} s={c.E2("Cocina Doña Lila no puede cocinar la semana del 17. El dinero llega a tu Visa ··4242 en 5 a 10 días. Tu plan sigue con la semana del 24.", "Cocina Doña Lila can’t cook the week of the 17th. The money reaches your Visa ··4242 in 5 to 10 days. Your plan continues with the week of the 24th.")} boton={c.E2("Ver la semana del 24", "See the week of the 24th")} cuerpo={<TuPlan c={c} />} />),
  caso("terminado", "Terminar", "Ending it", "Un toque, sin llamar a nadie.", (c) => <Caso c={c} k={c.E2("TERMINADO", "ENDED")} t={c.E2("Ya no se te cobra más", "You won’t be charged again")} s={c.E2("La semana del 17 ya estaba pagada: la recoges igual el domingo.", "The week of the 17th was already paid: you still pick it up on Sunday.")} boton={c.E2("Volver a apuntarme", "Sign up again")} cuerpo={<TuPlan c={c} />} />),
  caso("llena", "Sin menú o sin cupo", "No menu or no room", "Cuándo abre la próxima.", (c) => <Caso c={c} k={c.E2("ESTA SEMANA SE LLENÓ", "THIS WEEK IS FULL")} t={c.E2("Hay lugar desde el 24 de enero", "There’s room from January 24")} s={c.E2("El menú de esa semana sale el lunes 18. Te avisamos y escoges con calma; hasta entonces no se cobra nada.", "That week’s menu comes out Monday the 18th. We’ll let you know so you can choose; nothing is charged until then.")} boton={c.E2("Avísame cuando abra", "Tell me when it opens")} cuerpo={<TuPlan c={c} />} />),
];
