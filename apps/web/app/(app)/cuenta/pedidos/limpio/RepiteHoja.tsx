"use client";
/* R1 · «Volver a pedir» cuando algo cambió o el negocio está cerrado: la hoja del dibujo aprobado (comida, tanda 1). Solo pinta lo que dijo el servidor. */
import { Foto } from "@tolatino/ui";
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Cambio, Repetido } from "@/lib/repetir-pedido";
import { usd2 } from "../../fechas";

export type RepetidoCarro = Extract<Repetido, { lineas: unknown }>;
export function RepiteHoja({ r, es, cerrar, menu, pagar }: { r: RepetidoCarro; es: boolean; cerrar: () => void; menu: () => void; pagar: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), tx = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const que = (c: Cambio) => c.que === "precio" ? E2(`Ahora cuesta ${usd2(c.ahora!)}. Antes, ${usd2(c.antes!)}.`, `Now ${usd2(c.ahora!)}. Before, ${usd2(c.antes!)}.`)
    : c.que === "opcion" ? E2(`Ya no tiene ${c.opcion!.es}. Va sin eso.`, `No longer comes with ${c.opcion!.en || c.opcion!.es}. Added without it.`)
    : c.que === "quedan" ? E2(`Quedan ${c.ahora}. Antes pediste ${c.antes}.`, `${c.ahora} left. You ordered ${c.antes} before.`)
    : c.que === "elige" ? E2("Cambiaron sus opciones. Escógelo otra vez en el menú.", "Its options changed. Choose it again on the menu.")
    : c.que === "hoy_no" ? E2("Hoy no hay.", "Not available today.") : E2("Ya no lo venden.", "They no longer sell it.");
  const va = r.cambios.filter((c) => c.que === "precio" || c.que === "opcion" || c.que === "quedan"), no = r.cambios.filter((c) => !va.includes(c));
  const fila = (c: Cambio, i: number) => <div className="lf-ren" key={i} data-cambio={c.que}>{c.foto ? <Foto src={c.foto} alt="" ancho={64} /> : <span className="lf-sinf"><Ic n="img" /></span>}<div><b>{tx(c.nombre)}</b><small>{que(c)}</small></div></div>;
  return (
    <Hoja t={E2("Volver a pedir", "Reorder")} cerrarL={E2("Cerrar", "Close")} onCerrar={cerrar} data-repite=""
      pie={r.lineas.length ? <><button type="button" className="lc-b2" onClick={menu}>{E2("Ver el menú", "See the menu")}</button><button type="button" className="lc-gde lf-reparte" onClick={pagar}><span>{E2("Ir a pagar", "Checkout")}</span><span>{usd2(r.subtotal)}</span></button></>
        : <button type="button" className="lc-gde" onClick={menu}>{E2("Ver el menú de hoy", "See today's menu")}</button>}>
      <p>{!r.cambios.length ? E2("Todo sigue igual que la última vez.", "Everything is the same as last time.")
        : r.lineas.length ? E2(`El menú de ${r.nombre} cambió desde tu último pedido. Van los precios de hoy.`, `${r.nombre}'s menu changed since your last order. These are today's prices.`)
        : E2(`De este pedido hoy no queda nada en ${r.nombre}.`, `Nothing from this order is available today at ${r.nombre}.`)}</p>
      {!r.abierto ? <AvisoLf tono="av" t={E2("Ahora está cerrado. Escoges la hora al pagar.", "Closed right now. You choose the time at checkout.")} /> : null}
      {va.length ? <><h3>{E2("Cambió", "Changed")}</h3>{va.map(fila)}</> : null}
      {no.length ? <><h3>{E2("No va en este pedido", "Not in this order")}</h3>{no.map(fila)}</> : null}
      {r.lineas.length ? <p className="lf-leg">{E2("No se cobra nada hasta que lo revises y pagues.", "Nothing is charged until you review it and pay.")}</p> : null}
    </Hoja>);
}
