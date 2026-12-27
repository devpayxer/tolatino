"use client";
/* Comida parte 2 · C-7c, pastel a la medida: lo que ve el cliente · pantallas COMPUESTAS con datos de ejemplo (solo /diseno-fogon; nada llama al servidor). Mismas piezas que
   ClienteFogon2.tsx y el marcado de los campos del encargo (encargo.tsx). Comparado (BU): Etsy (pedido a la medida: el vendedor manda un precio que solo ve quien lo pidió y se
   compra desde ahí) y Uber Eats y DoorDash (la hoja de un producto: foto, opciones y un solo botón con lo que sigue). */
import type { ReactNode } from "react";
import { usd } from "@/lib/dinero-comun";
import fAzul from "./fotos/pastel-azul.webp";
import fFlores from "./fotos/pastel-flores.webp";
import fRosa from "./fotos/pastel-rosa.webp";
import { Button, caja, Chip, DateStrip, Donde, Ficha, Foto, FOTO, H2, Icon, K, Marco, MenuItemRow, nada, OrderTracker, Resumen, Tarjeta, TimeSlots } from "./ClienteFogon2";
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import type { Ctx, Pantalla } from "./tipos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { QtyStepper } = UI as unknown as Record<"QtyStepper", ComponentType<any>>;

/* De uso libre (Pexels: 34833097, 9475871, 1835765); solo para esta maqueta. */
export const PASTEL = { rosa: fRosa.src, flores: fFlores.src, azul: fAzul.src };
export const PRECIO = 18000, IMPUESTO = 1080, SERVICIO = 499, TOTAL = PRECIO + IMPUESTO + SERVICIO;

export const nombre = (c: Ctx) => c.E2("Pastel de 2 pisos", "2-tier cake");
export const Linea = ({ a, b }: { a: string; b: string }) => (
  <div className="flex items-baseline justify-between gap-4 border-t border-ink/[.07] py-2.5 first:border-t-0"><span className="flex-none text-[12.5px] font-medium text-ink/60">{a}</span><span className="min-w-0 text-right text-[13px] font-bold">{b}</span></div>);
const detalles = (c: Ctx): [string, string][] => [
  [c.E2("Para", "For"), c.E2("Sáb 16 de enero, 12:00 PM", "Sat, January 16, 12:00 PM")], [c.E2("Porciones", "Servings"), "30"],
  [c.E2("Sabor", "Flavor"), c.E2("Vainilla", "Vanilla")], [c.E2("Relleno", "Filling"), c.E2("Fresa", "Strawberry")], [c.E2("Alergias", "Allergies"), c.E2("Nueces", "Tree nuts")]];
const idea = (c: Ctx) => c.E2("Quinceañera. Rosado con flores, como la foto, y «Valeria» en dorado.", "Quinceañera. Pink with flowers, like the photo, and “Valeria” in gold.");

/* ── 1. La ficha: el pastel a la medida es un producto más del menú ── */
function FichaPastel({ c }: { c: Ctx }) {
  const { E2, desk, es } = c, lang = es ? "ES" : "EN";
  const fila = (n: string, d: string, p: string, image: string) => <div key={n} className="grid min-w-0"><MenuItemRow lang={lang} card name={n} desc={d} price={p} qty={0} image={image} onPlus={nada} onMinus={nada} /></div>;
  const seccion = (t: string, L: ReactNode) => <div key={t} className={desk ? "" : "px-5 pt-6"}><div className={H2}>{t}</div><div className={desk ? "mt-3 grid grid-cols-2 gap-2.5" : "mt-2.5 flex flex-col gap-2.5"}>{L}</div></div>;
  const menu = (
    <div className={desk ? "flex flex-col gap-7" : ""}>
      {seccion(E2("Pasteles a la medida", "Custom cakes"), <>
        {fila(nombre(c), E2("De 25 a 60 porciones. Pide con 5 días.", "25 to 60 servings. Order 5 days ahead."), E2("Desde $150", "From $150"), PASTEL.rosa)}
        {fila(E2("Pastel de 1 piso", "1-tier cake"), E2("De 10 a 25 porciones. Pide con 3 días.", "10 to 25 servings. Order 3 days ahead."), E2("Desde $65", "From $65"), PASTEL.azul)}</>)}
      {seccion(E2("Para hoy", "For today"), <>
        {fila(E2("Flan de la casa", "House flan"), E2("Una porción.", "One serving."), usd(500), FOTO.flan)}
        {fila(E2("Empanadas (3)", "Empanadas (3)"), E2("De res, pollo o queso.", "Beef, chicken or cheese."), usd(900), FOTO.empanadas)}</>)}
    </div>);
  const riel = (
    <div className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white p-5 shadow-[var(--shadow-float)]">
      <span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.03em]">{E2("Tu pedido", "Your order")}</span>
      <div className="flex items-center gap-3 py-1"><span className="grid size-11 flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="bag" size={19} /></span><span className="text-[13.5px] font-medium leading-[1.45] text-ink/65">{E2("Agrega algo del menú para empezar.", "Add something from the menu to start.")}</span></div>
    </div>);
  return <Ficha c={c} abierto aviso={null} riel={riel} menu={menu} />;
}

/* ── 2. Pedir precio ── */
const Campo = ({ t, r, children }: { t: string; r?: string; children: ReactNode }) => (
  <div className="border-t border-ink/[.07] pt-4 first:border-t-0 first:pt-0"><div className="flex items-baseline justify-between gap-2.5"><span className="text-[14px] font-bold">{t}</span>{r ? <span className="flex-none font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{r}</span> : null}</div><div className="mt-2.5">{children}</div></div>);
const Chips = ({ L, on }: { L: string[]; on: number }) => <div className="flex flex-wrap gap-2">{L.map((x, i) => <Chip key={x} variant={i === on ? "selected" : "filter"} onClick={nada}>{x}</Chip>)}</div>;
const Miniatura = ({ src, quitar }: { src: string; quitar?: string }) => (
  <span className="relative flex-none"><Foto src={src} w={240} className="size-[76px] rounded-[14px]" />
    {quitar ? <button type="button" aria-label={quitar} className="absolute -right-1.5 -top-1.5 grid size-7 place-items-center rounded-full bg-ink"><Icon name="close" size={13} color="var(--tl-white)" /></button> : null}</span>);

function Pedir({ c }: { c: Ctx }) {
  const { E2 } = c;
  const dias = [["12", "MAR", "TUE"], ["13", "MIÉ", "WED"], ["14", "JUE", "THU"], ["15", "VIE", "FRI"], ["16", "SÁB", "SAT"], ["17", "DOM", "SUN"], ["18", "LUN", "MON"]] as const;
  const opc = E2("OPCIONAL", "OPTIONAL");
  const izq = (
    <>
      <div className={`${caja} flex flex-col gap-4`}>
        <div className="flex items-center justify-between gap-4"><div><div className="text-[14px] font-bold">{E2("Porciones", "Servings")}</div><div className="mt-0.5 text-[12px] font-medium text-ink/60">{E2("De 25 a 60", "25 to 60")}</div></div><QtyStepper value={30} onDec={nada} onInc={nada} decLabel={E2("Menos porciones", "Fewer servings")} incLabel={E2("Más porciones", "More servings")} /></div>
        <Campo t={E2("Sabor", "Flavor")}><Chips on={0} L={[E2("Vainilla", "Vanilla"), "Chocolate", E2("Zanahoria", "Carrot"), E2("Coco", "Coconut")]} /></Campo>
        <Campo t={E2("Relleno", "Filling")}><Chips on={1} L={[E2("Dulce de leche", "Dulce de leche"), E2("Fresa", "Strawberry"), E2("Piña", "Pineapple"), E2("Sin relleno", "No filling")]} /></Campo>
      </div>
      <div className={`${caja} flex flex-col gap-4`}>
        <Campo t={E2("Cuenta tu idea", "Tell us your idea")} r={`${idea(c).length}/300`}><textarea readOnly rows={3} value={idea(c)} aria-label={E2("Cuenta tu idea", "Tell us your idea")} className="w-full resize-none rounded-[14px] border border-ink/[.12] bg-white px-3.5 py-3 text-[13.5px] font-medium leading-[1.5] text-ink outline-none" /></Campo>
        <Campo t={E2("Fotos de ejemplo", "Example photos")} r={`${opc} · 1/3`}><div className="flex gap-3 pt-1"><Miniatura src={PASTEL.flores} quitar={E2("Quitar la foto", "Remove the photo")} /><button type="button" className="grid size-[76px] flex-none place-items-center rounded-[14px] border border-dashed border-ink/30" aria-label={E2("Agregar foto", "Add photo")}><Icon name="plus" size={20} /></button></div></Campo>
        <Campo t={E2("Alergias", "Allergies")} r={opc}><Chips on={2} L={[E2("Lácteos", "Dairy"), E2("Huevo", "Egg"), E2("Nueces", "Tree nuts"), E2("Trigo", "Wheat"), E2("Otra", "Other")]} /></Campo>
      </div>
      <div className={caja}>
        <div className="text-[14px] font-bold">{E2("¿Para cuándo?", "For when?")}</div>
        <div className="mt-2.5 grid min-w-0"><DateStrip days={dias.map(([n, a, b]) => ({ id: n, num: n, dow: E2(a, b), off: n === "14" }))} selected="16" onSelect={nada} /></div>
        <div className="mt-3 text-[13.5px] font-bold">{E2("Sábado 16 de enero", "Saturday, January 16")}</div>
        <div className="mt-2 grid"><TimeSlots slots={["10:00 AM", "11:00 AM", "12:00 PM", "1:00 PM", "2:00 PM", "3:00 PM"].map((t) => ({ t, taken: false }))} selected="12:00 PM" onSelect={nada} /></div>
      </div>
    </>);
  const der = c.desk ? (
    <div className={caja}><Foto src={PASTEL.rosa} w={480} className="h-[190px] rounded-[14px]" /><div className="mt-3.5 flex items-baseline justify-between gap-3"><span className="font-display text-[18px] font-extrabold tracking-[-0.03em]">{nombre(c)}</span><span className="text-[13.5px] font-bold">{E2("Desde $150", "From $150")}</span></div>
      <div className="mt-2.5">{detalles(c).slice(0, 4).map(([a, b]) => <Linea key={a} a={a} b={b} />)}</div></div>) : null;
  return <Marco c={c} titulo={nombre(c)} sub={E2("DESDE $150 · PIDE CON 5 DÍAS", "FROM $150 · ORDER 5 DAYS AHEAD")} izq={izq} der={der}
    barra={<div className="grid gap-2"><Button variant="action" block onClick={nada}>{E2("Pedir precio", "Ask for a price")}</Button><div className="text-center text-[12px] font-medium text-ink/65">{E2("Pedir es gratis. Si no responde en 24 horas, se cierra solo.", "Asking is free. If they don’t reply in 24 hours, it closes on its own.")}</div></div>} />;
}

/* ── 3. Llegó el precio ── */
export const Encabezado = ({ k, t, s, children }: { k: string; t: string; s: string; children?: ReactNode }) => (
  <div className="rounded-[22px] border border-line bg-white p-5 lg:p-6"><div className={K}>{k}</div><div className="mt-[7px] text-balance font-display text-[26px] font-extrabold leading-[1.1] tracking-[-0.04em] lg:text-[32px]">{t}</div><div className="mt-[7px] text-pretty text-[13.5px] font-medium leading-[1.5] text-ink/65">{s}</div>{children}</div>);
const Pedido = ({ c }: { c: Ctx }) => (
  <div className={caja}>
    <div className="font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{c.E2("Lo que pediste", "What you asked for")}</div>
    <div className="mt-3 flex items-start gap-3"><Miniatura src={PASTEL.flores} /><p className="m-0 min-w-0 text-[13px] font-medium leading-[1.5] text-ink/75">{idea(c)}</p></div>
    <div className="mt-2.5 border-t border-ink/[.07]">{detalles(c).map(([a, b]) => <Linea key={a} a={a} b={b} />)}</div>
  </div>);
/* Con una alergia marcada, antes de aprobar: el texto que ya usa AlergiaPedido.tsx al pagar. */
export const Alergia = ({ c }: { c: Ctx }) => (
  <div className="flex items-start gap-[11px] rounded-2xl bg-pro/[.16] px-4 py-3.5"><span className="grid flex-none pt-px"><Icon name="info" size={17} color="var(--tl-pro-ink)" /></span>
    <div className="min-w-0"><div className="text-[13.5px] font-bold">{c.E2("Marcaste una alergia: nueces", "You marked an allergy: tree nuts")}</div><p className="m-0 mt-1 text-[12.5px] font-medium leading-[1.5] text-ink/75">{c.E2("Ninguna cocina puede garantizar cero contacto con un alérgeno. Si tu alergia es grave, llama antes de pedir.", "No kitchen can guarantee zero contact with an allergen. If your allergy is severe, call before ordering.")}</p></div></div>);
function Precio({ c }: { c: Ctx }) {
  const { E2 } = c;
  const izq = (
    <>
      <Encabezado k={E2("TE PUSIERON PRECIO", "YOUR PRICE IS IN")} t={usd(PRECIO)} s={E2("Vale hasta el sábado 2 de enero, 4:10 PM.", "Good until Saturday, January 2, 4:10 PM.")}>
        <div className="mt-4 rounded-[14px] bg-ink/5 px-4 py-3"><div className="text-[12.5px] font-bold">Cocina Doña Lila</div><p className="m-0 mt-1 text-[13.5px] font-medium leading-[1.5]">{E2("Dos pisos, 30 porciones. Las flores son de azúcar y «Valeria» va en dorado.", "Two tiers, 30 servings. The flowers are sugar and “Valeria” goes in gold.")}</p></div>
      </Encabezado>
      <Alergia c={c} />
      <Pedido c={c} />
    </>);
  const aprobar = <Button variant="action" block onClick={nada}>{E2("Aprobar y pagar", "Approve and pay")}</Button>;
  const der = (
    <>
      {c.desk ? <Resumen c={c} lineas={[[1, nombre(c), usd(PRECIO)]]} cargos={cargos(c)} total={usd(TOTAL)} /> : null}
      <div className="grid gap-2">{c.desk ? aprobar : null}<Button variant="secondary" block onClick={nada}>{E2("Pedir un cambio", "Ask for a change")}</Button><button type="button" className="min-h-11 text-[13.5px] font-bold text-ink/70">{E2("No, gracias", "No, thanks")}</button></div>
    </>);
  return <Marco c={c} titulo={nombre(c)} sub={E2("PARA EL SÁB 16 DE ENE", "FOR SAT, JAN 16")} izq={izq} der={der} barra={c.desk ? undefined : aprobar} />;
}

/* ── 4. Aprobar y pagar ── */
const cargos = (c: Ctx): [string, string][] => [["Subtotal", usd(PRECIO)], [c.E2("Impuesto", "Tax"), usd(IMPUESTO)], [c.E2("Cargo de servicio", "Service fee"), usd(SERVICIO)]];
function Pagar({ c }: { c: Ctx }) {
  const { E2 } = c;
  const izq = (
    <>
      <div className={`${caja} flex items-center gap-3.5`}><Miniatura src={PASTEL.flores} /><div className="min-w-0"><div className="text-[15px] font-bold">{nombre(c)} · {E2("30 porciones", "30 servings")}</div><div className="mt-1 text-[12.5px] font-medium leading-[1.45] text-ink/65">{E2("Vainilla con fresa. Alergia: nueces.", "Vanilla with strawberry. Allergy: tree nuts.")}</div></div></div>
      <div className={caja}><div className={K}>{E2("RECOGES", "PICKUP")}</div><div className="mt-[11px]"><Donde t={E2("Sábado 16 de enero, 12:00 PM", "Saturday, January 16, 12:00 PM")} s={E2("Zona de Hazleton. La dirección se ve al pagar.", "Hazleton area. The address shows once you pay.")} /></div></div>
      <div className={caja}><div className={K}>{E2("PAGO", "PAYMENT")}</div><div className="mt-[11px]"><Tarjeta c={c} /></div>
        <div className="mt-3 border-t border-ink/[.07] pt-3 text-[12.5px] font-medium leading-[1.5] text-ink/70">{E2("Cancelas gratis hasta el lunes 11 de enero, 12:00 PM. Después no se devuelve, porque ya lo están haciendo.", "Free cancellation until Monday, January 11, 12:00 PM. No refunds after that, because it’s already being made.")}</div></div>
    </>);
  return <Marco c={c} titulo={E2("Finalizar pedido", "Checkout")} sub="COCINA DOÑA LILA" izq={izq} der={<Resumen c={c} lineas={[[1, nombre(c), usd(PRECIO)]]} cargos={cargos(c)} total={usd(TOTAL)} />}
    barra={<Button variant="action" block onClick={nada}>{E2("Pagar", "Pay")} {usd(TOTAL)}</Button>} />;
}

/* ── 5. Confirmado ── */
function Confirmado({ c }: { c: Ctx }) {
  const { E2, desk } = c;
  const steps = [{ label: E2("Pagado", "Paid"), time: E2("Hoy 5:02 PM", "Today 5:02 PM"), state: "done" }, { label: E2("Se prepara", "Being made"), time: E2("Desde el lun 11", "From Mon 11"), state: "next" },
    { label: E2("Listo para recoger", "Ready for pickup"), time: E2("Sáb 16, 12:00 PM", "Sat 16, 12:00 PM"), state: "next" }];
  const donde = <div className={caja}><Donde t="123 Main St, Hazleton" s={E2("Recoges aquí con tu código.", "Pick up here with your code.")} boton={E2("Cómo llegar", "Directions")} /></div>;
  const izq = (<><Encabezado k={E2("CONFIRMADO", "CONFIRMED")} t={E2("Tu pastel es para el sábado 16 de enero, 12:00 PM", "Your cake is set for Saturday, January 16, 12:00 PM")} s={E2("Te avisamos cuando esté listo.", "We’ll let you know when it’s ready.")} /><div className="grid"><OrderTracker steps={steps} horizontal={desk} /></div>{desk ? null : donde}<Pedido c={c} /></>);
  const der = (
    <>
      {desk ? donde : null}
      <Resumen c={c} lineas={[[1, nombre(c), usd(PRECIO)]]} cargos={cargos(c)} total={usd(TOTAL)} />
      <div className="flex"><Button variant="secondary" icon="chat" block onClick={nada}>{E2("Escribir al negocio", "Message the business")}</Button></div>
      <div className="flex flex-wrap items-center gap-x-3"><button type="button" className="min-h-11 text-[13px] font-bold text-danger">{E2("Cancelar pedido", "Cancel order")}</button><span className="text-[12px] font-medium text-ink/60">{E2("Gratis hasta el lunes 11, 12:00 PM.", "Free until Monday the 11th, 12:00 PM.")}</span></div>
    </>);
  return <Marco c={c} titulo={E2("Tu pedido", "Your order")} sub={E2("PEDIDO #1062 · COCINA DOÑA LILA", "ORDER #1062 · COCINA DOÑA LILA")} izq={izq} der={der} />;
}

/* ── 6. Lo que pasa cuando no sale derecho: espera, precio vencido y «no puedo hacerlo» ── */
function Espera({ c }: { c: Ctx }) {
  const { E2, desk } = c;
  const steps = [{ label: E2("Pediste precio", "You asked for a price"), time: E2("Hoy 3:12 PM", "Today 3:12 PM"), state: "done" }, { label: E2("El negocio responde", "The business replies"), time: E2("Hasta mañana 3:12 PM", "By tomorrow 3:12 PM"), state: "current" }, { label: E2("Apruebas y pagas", "You approve and pay"), time: "", state: "next" }];
  return <Marco c={c} titulo={nombre(c)} sub={E2("PARA EL SÁB 16 DE ENE", "FOR SAT, JAN 16")}
    izq={<><Encabezado k={E2("ESPERANDO EL PRECIO", "WAITING FOR THE PRICE")} t={E2("Cocina Doña Lila ya tiene tu idea", "Cocina Doña Lila has your idea")} s={E2("Te avisamos cuando ponga el precio. Si no responde antes de mañana a las 3:12 PM, se cierra solo y no pagas nada.", "We’ll let you know when the price is in. If there’s no reply by tomorrow at 3:12 PM, it closes on its own and you pay nothing.")} /><div className="grid"><OrderTracker steps={steps} horizontal={desk} /></div>{desk ? <Pedido c={c} /> : null}</>}
    der={<>{desk ? null : <Pedido c={c} />}<div className="flex"><Button variant="secondary" icon="chat" block onClick={nada}>{E2("Escribir al negocio", "Message the business")}</Button></div><button type="button" className="min-h-11 text-[13.5px] font-bold text-danger">{E2("Ya no lo quiero", "I no longer want it")}</button></>} />;
}
function Vencido({ c }: { c: Ctx }) {
  const { E2 } = c;
  return <Marco c={c} titulo={nombre(c)} sub={E2("PARA EL SÁB 16 DE ENE", "FOR SAT, JAN 16")}
    izq={<><Encabezado k={E2("PRECIO VENCIDO", "PRICE EXPIRED")} t={E2("Este precio ya no vale", "This price is no longer good")} s={E2("Eran $180, hasta el sábado 2 de enero. No se te cobró nada. Tu idea sigue guardada.", "It was $180, good until Saturday, January 2. You weren’t charged. Your idea is still saved.")} /><Pedido c={c} /></>}
    der={<div className="grid gap-2">{c.desk ? <Button variant="action" block onClick={nada}>{E2("Pedir precio otra vez", "Ask for a price again")}</Button> : null}<Button variant="secondary" block onClick={nada}>{E2("Cambiar algo primero", "Change something first")}</Button></div>}
    barra={c.desk ? undefined : <Button variant="action" block onClick={nada}>{E2("Pedir precio otra vez", "Ask for a price again")}</Button>} />;
}
function NoPuede({ c }: { c: Ctx }) {
  const { E2 } = c;
  const otro = <Button variant="action" block onClick={nada}>{E2("Escoger otra fecha", "Pick another date")}</Button>;
  return <Marco c={c} titulo={nombre(c)} sub={E2("PARA EL SÁB 16 DE ENE", "FOR SAT, JAN 16")}
    izq={<><Encabezado k={E2("NO SE PUDO", "NOT THIS TIME")} t={E2("Cocina Doña Lila no puede hacerlo ese día", "Cocina Doña Lila can’t make it that day")} s={E2("No se te cobró nada.", "You weren’t charged.")}>
      <div className="mt-4 rounded-[14px] bg-ink/5 px-4 py-3"><div className="text-[12.5px] font-bold">Cocina Doña Lila</div><p className="m-0 mt-1 text-[13.5px] font-medium leading-[1.5]">{E2("Ese sábado tengo una boda. El domingo 17 sí puedo.", "I have a wedding that Saturday. I can do Sunday the 17th.")}</p></div></Encabezado><Pedido c={c} /></>}
    der={<div className="grid gap-2">{c.desk ? otro : null}<Button variant="secondary" block onClick={nada}>{E2("Ver otras reposterías", "See other bakeries")}</Button></div>} barra={c.desk ? undefined : otro} />;
}

export const CLIENTE_PASTEL: Pantalla[] = [
  { id: "pastel-ficha", donde: "cliente", grupo: "c7c", es: "El pastel, en el menú", en: "The cake, on the menu", que: "Un producto más, con «Desde».", v: (c) => <FichaPastel c={c} /> },
  { id: "pastel-pedir", donde: "cliente", grupo: "c7c", es: "Pedir precio", en: "Asking for a price", que: "Porciones, idea, foto y fecha. Un día lleno sale apagado.", v: (c) => <Pedir c={c} /> },
  { id: "pastel-precio", donde: "cliente", grupo: "c7c", es: "Llegó el precio", en: "The price is in", que: "Cuánto, hasta cuándo vale y qué incluye.", v: (c) => <Precio c={c} /> },
  { id: "pastel-pagar", donde: "cliente", grupo: "c7c", es: "Aprobar y pagar", en: "Approve and pay", que: "Se paga completo y se dice hasta cuándo se cancela.", v: (c) => <Pagar c={c} /> },
  { id: "pastel-confirmado", donde: "cliente", grupo: "c7c", es: "Confirmado", en: "Confirmed", que: "Para cuándo, dónde y lo que pidió.", v: (c) => <Confirmado c={c} /> },
  { id: "pastel-espera", donde: "cliente", grupo: "c7c", es: "Esperando el precio", en: "Waiting for the price", que: "Hasta cuándo, y qué pasa si nadie responde.", v: (c) => <Espera c={c} /> },
  { id: "pastel-vencido", donde: "cliente", grupo: "c7c", es: "El precio se venció", en: "The price expired", que: "No se cobró; la idea sigue guardada.", v: (c) => <Vencido c={c} /> },
  { id: "pastel-no", donde: "cliente", grupo: "c7c", es: "El negocio no puede", en: "The business can’t", que: "Por qué, y otra fecha u otro negocio.", v: (c) => <NoPuede c={c} /> },
];
