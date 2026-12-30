"use client";
/* El cliente del Fogón, los casos que no son «comprar ahora» (todavía no abre, ya cerró, se acabó el reloj) y el día de recoger · pantallas COMPUESTAS con datos de ejemplo
   (solo /diseno-fogon; nada llama al servidor). Reusa la venta y las piezas de ClienteFogon.tsx y ClienteFogon2.tsx. */
import { usd } from "@/lib/dinero-comun";
import type { Ctx, Pantalla } from "./tipos";
import { Button, Donde, Foto, FOTO, Icon, K, Marco, Resumen, Tag, caja, nada } from "./ClienteFogon2";
import { Venta } from "./ClienteFogon";

/* Todavía no abre (lunes 28): el mismo aviso de la ficha cerrada (F-1) y lo que habrá de cada producto. */
const HAY: Record<string, number> = { pollo: 25, cerdo: 20, rajas: 15 };
function Programado({ c }: { c: Ctx }) {
  const { E2 } = c;
  const aviso = (
    <div className="flex items-start gap-[11px] rounded-2xl bg-ink/5 px-3.5 py-[13px]">
      <span className="grid flex-none pt-px"><Icon name="clock" size={17} /></span>
      <div className="min-w-0">
        <div className="text-[13.5px] font-bold leading-[1.35]">{E2("Abre el miércoles 30 a las 9:00 AM", "Opens Wednesday the 30th at 9:00 AM")}</div>
        <div className="mt-[3px] text-[12.5px] font-medium leading-[1.5] text-ink/65">{E2("Pedidos hasta el viernes 1, 6:00 PM.", "Orders close Friday the 1st, 6:00 PM.")}</div>
      </div>
    </div>);
  const boton = <Button variant="action" icon="bell" block onClick={nada}>{E2("Avísame cuando abra", "Tell me when it opens")}</Button>;
  return <Venta c={c} previo={{ aviso, boton, hay: (x) => E2(`${HAY[x.id]} DOCENAS`, `${HAY[x.id]} DOZEN`) }} />;
}

function Cerrado({ c }: { c: Ctx }) {
  const { E2, desk } = c;
  const texto = (
    <div className="min-w-0">
      <div className={K}>COCINA DOÑA LILA</div>
      <h1 className="m-0 mt-2 text-balance font-display text-[27px] font-extrabold leading-[1.08] tracking-[-0.04em] lg:text-[38px]">{E2("Tamales de fin de año", "New Year’s tamales")}</h1>
      <div className="mt-3.5"><Tag tone="ink">{E2("YA CERRÓ", "CLOSED")}</Tag></div>
      <p className="m-0 mt-3 text-pretty text-[14px] font-medium leading-[1.5] text-ink/70">{E2("Esta venta ya no recibe pedidos. Sigue a Cocina Doña Lila y te avisamos de la próxima.", "This sale no longer takes orders. Follow Cocina Doña Lila and we’ll tell you about the next one.")}</p>
    </div>);
  const botones = (
    <div className="grid gap-2.5">
      <Button variant="action" icon="heart" block onClick={nada}>{E2("Seguir a Cocina Doña Lila", "Follow Cocina Doña Lila")}</Button>
      <Button variant="secondary" icon="restaurant" block onClick={nada}>{E2("Ver su menú", "See their menu")}</Button>
    </div>);
  if (!desk) return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <Foto src={FOTO.tamales} w={480} className="h-[260px]" />
      <div className="px-4 py-5">{texto}</div>
      <div className="mt-auto px-4 pb-5">{botones}</div>
    </div>);
  return (
    <div className="grid min-h-dvh content-center bg-paper px-[30px] py-10">
      <div className="mx-auto grid w-full max-w-[1120px] grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-center gap-12">
        <Foto src={FOTO.tamales} w={800} className="h-[420px] rounded-[22px]" />
        <div>{texto}<div className="mt-6 max-w-[372px]">{botones}</div></div>
      </div>
    </div>);
}

/* Se acabó el reloj: tenía 2 de pollo (todavía hay) y 1 de cerdo (se agotó mientras tanto). */
function Vencido({ c }: { c: Ctx }) {
  const { E2 } = c;
  const fila = (foto: string, n: string, abajo: React.ReactNode, i: number) => (
    <div className={`flex items-start gap-3 py-3 ${i ? "border-t border-ink/[.07]" : ""}`}>
      <Foto src={foto} w={96} className="size-14 flex-none rounded-[12px]" />
      <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold leading-[1.35]">{n}</div>{abajo}</div>
    </div>);
  const izq = (
    <>
      <div className="rounded-[22px] border border-line bg-white p-5 lg:p-6">
        <div className="flex items-start gap-3.5">
          <span className="grid size-[46px] flex-none place-items-center rounded-[15px] bg-ink/5"><Icon name="clock" size={22} strokeWidth={2.2} /></span>
          <div className="min-w-0 flex-1">
            <div className={K}>{E2("SE ACABÓ EL TIEMPO", "TIME RAN OUT")}</div>
            <div className="mt-[7px] text-balance font-display text-[24px] font-extrabold leading-[1.1] tracking-[-0.04em] lg:text-[28px]">{E2("Soltamos lo que tenías", "We released your items")}</div>
            <div className="mt-[7px] text-[13.5px] font-medium leading-[1.5] text-ink/[.62]">{E2("No se te cobró nada.", "You weren’t charged.")}</div>
          </div>
        </div>
      </div>
      <div className={caja}>
        <div className={K}>{E2("LO QUE TENÍAS", "WHAT YOU HAD")}</div>
        <div className="mt-1">
          {fila(FOTO.tPollo, E2("2 × Tamales de pollo, docena", "2 × Chicken tamales, dozen"), <div className="mt-1.5 font-mono text-[11px] font-bold tracking-[0.08em] text-open-text">{E2("TODAVÍA HAY", "STILL AVAILABLE")}</div>, 0)}
          {fila(FOTO.tCerdo, E2("1 × Tamales de cerdo, docena", "1 × Pork tamales, dozen"), <>
            <div className="mt-1.5"><Tag tone="ink">{E2("AGOTADO", "SOLD OUT")}</Tag></div>
            <div className="mt-2.5 flex"><Button variant="secondary" size="md" onClick={nada}>{E2("Anotarme en la lista de espera", "Join the waitlist")}</Button></div>
          </>, 1)}
        </div>
      </div>
    </>);
  const der = <Resumen c={c} lineas={[[2, E2("Tamales de pollo, docena", "Chicken tamales, dozen"), usd(4800)]]} cargos={[["Subtotal", usd(4800)], [E2("Impuesto 6%", "Tax 6%"), usd(288)], [E2("Cargo de servicio", "Service fee"), usd(384)]]} total={usd(5472)} />;
  return <Marco c={c} titulo={E2("Tu pedido", "Your order")} sub={E2("TAMALES DE FIN DE AÑO · COCINA DOÑA LILA", "NEW YEAR’S TAMALES · COCINA DOÑA LILA")} izq={izq} der={der}
    barra={<Button variant="action" block onClick={nada}>{E2("Volver a apartar lo que queda", "Hold what’s left again")}</Button>} />;
}

/* El día de recoger (sábado 2). El código con el marcado de «TU CÓDIGO PARA RECIBIR» de Pedido.tsx; el mismo de «fogon-listo». */
function Codigo({ c }: { c: Ctx }) {
  const { E2 } = c;
  const izq = (
    <>
      <div className="rounded-[22px] border border-line bg-white p-5 lg:p-6">
        <div className={K}>{E2("HOY RECOGES", "PICKUP TODAY")}</div>
        <div className="mt-[7px] font-display text-[30px] font-extrabold leading-[1.1] tracking-[-0.045em]">11:30 AM</div>
        <div className="mt-1 text-[13.5px] font-medium text-ink/[.62]">{E2("Sábado 2 de enero", "Saturday, January 2")}</div>
        <div className="mt-4 rounded-[14px] bg-paper px-3.5 py-4">
          <div className={K}>{E2("TU CÓDIGO PARA RECOGER", "YOUR PICKUP CODE")}</div>
          <div className="mt-2 font-mono text-[52px] font-bold leading-none tracking-[0.3em]">4827</div>
          <div className="mt-2.5 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Dilo solo cuando te entreguen tu pedido.", "Say it only when they hand you your order.")}</div>
        </div>
      </div>
      <div className={`${caja} px-4 py-3.5`}>
        <div className={K}>{E2("RECOGES EN", "PICK UP AT")}</div>
        <div className="mt-2.5"><Donde t={E2("Dirección de ejemplo, Hazleton", "Sample address, Hazleton")} s="Cocina Doña Lila" /></div>
      </div>
    </>);
  const der = <Resumen c={c} lineas={[[2, E2("Tamales de pollo, docena", "Chicken tamales, dozen"), usd(4800)], [1, E2("Tamales de cerdo, docena", "Pork tamales, dozen"), usd(2600)]]} cargos={[["Subtotal", usd(7400)], [E2("Impuesto 6%", "Tax 6%"), usd(444)], [E2("Cargo de servicio", "Service fee"), usd(592)]]} total={usd(8436)} />;
  return <Marco c={c} titulo={E2("Tu pedido", "Your order")} sub={E2("PEDIDO #F-1042 · COCINA DOÑA LILA", "ORDER #F-1042 · COCINA DOÑA LILA")} izq={izq} der={der}
    barra={<Button variant="action" icon="pin" block onClick={nada}>{E2("Cómo llegar", "Directions")}</Button>} />;
}

const p = (id: string, es: string, en: string, que: string, v: Pantalla["v"]): Pantalla => ({ id, donde: "cliente", grupo: "fogon", es, en, que, v });
export const CLIENTE_FOGON3: Pantalla[] = [
  p("fogon-programado", "La venta antes de abrir", "The sale before it opens", "Cuándo abre, sin botón de agregar y «Avísame cuando abra».", (c) => <Programado c={c} />),
  p("fogon-cerrado", "La venta ya cerrada", "The sale already closed", "Sin compra; seguir al negocio o ver su menú.", (c) => <Cerrado c={c} />),
  p("fogon-vencido", "Se acabó el reloj del carrito", "Cart hold expired", "No se cobró; qué queda y lista de espera.", (c) => <Vencido c={c} />),
  p("fogon-codigo", "El día de recoger: tu código", "Pickup day: your code", "Código grande, hora, dirección y cómo llegar.", (c) => <Codigo c={c} />),
];
