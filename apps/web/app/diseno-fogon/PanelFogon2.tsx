"use client";
/* El panel del Fogón, los casos con pedidos dentro (cancelar la venta, avisar a todos, pedido a mano y entregar con código) · pantallas COMPUESTAS con datos de ejemplo
   (solo /diseno-fogon; nada llama al servidor). Mismos bloques que PanelFogon.tsx. El motivo de cancelar y el código copian a Apartados.tsx (Tiendas). */
import * as UI from "@tolatino/ui";
import { fotoFondo, type PanelBloqueT as Bloque } from "@tolatino/ui";
import type { ComponentType, ReactNode } from "react";
import { usd } from "@/lib/dinero-comun";
import type { Ctx, Pantalla } from "./tipos";
import { Bq, chips, Dos, ENTREGAS, ENVIO, FOTO, grupo, PRODUCTOS, RECOGEN, recogeBloques } from "./PanelFogon";

const { Icon, PanelBloques, TimeSlots } = UI as unknown as Record<"Icon" | "PanelBloques" | "TimeSlots", ComponentType<any>>; // eslint-disable-line @typescript-eslint/no-explicit-any
const nada = () => undefined;
const OTRO_MAX = 120, MOTIVOS: [string, string, string][] = [["agotado", "Se acabó un producto", "An item ran out"], ["cierre", "Cierre imprevisto", "Unexpected closure"], ["saturado", "La cocina no da abasto", "The kitchen is overwhelmed"], ["otro", "Otro motivo", "Other reason"]];

/* Lo pagado por los 21 pedidos: $1,208 en tamales, 6% de impuesto, 8% de servicio y 5 entregas. */
const PEDIDOS = 21, DEL_SAB = RECOGEN + ENTREGAS; // sábado 14, domingo 7
const VENTAS = PRODUCTOS.reduce((n, p) => n + (p.sab + p.dom) * p.cents, 0);
const DEVUELVE = Math.round(VENTAS * 1.14) + ENVIO * 5;

function Cancelar(c: Ctx) {
  const { E2 } = c;
  const texto = E2("Se fue la luz en la cocina y no vamos a poder cocinar. Perdona.", "The kitchen lost power and we won’t be able to cook. Sorry.");
  return <Dos c={c}
    arriba={[{ type: "head", onBack: nada, eye: E2("CANCELAR LA VENTA", "CANCEL THE SALE"), t: E2("Tamales de fin de año", "New Year’s tamales") },
      { type: "kv", cols: 2, items: [{ k: E2("PEDIDOS DENTRO", "ORDERS IN"), v: String(PEDIDOS) }, { k: E2("SE DEVUELVE COMPLETO", "REFUNDED IN FULL"), v: usd(DEVUELVE) }] }]}
    izq={[
      { type: "chips", k: E2("¿POR QUÉ? · LO VEN TUS CLIENTES", "WHY? · YOUR CUSTOMERS SEE IT"), items: MOTIVOS.map(([m, me, mi]) => ({ l: E2(me, mi), v: m === "cierre" ? "selected" : "filter", onClick: nada })) },
      { type: "field", k: E2("MENSAJE PARA TUS CLIENTES (OPCIONAL)", "MESSAGE TO YOUR CUSTOMERS (OPTIONAL)"), area: true, rows: 3, val: texto, count: `${texto.length}/${OTRO_MAX}`, max: OTRO_MAX, onChange: nada },
    ]}
    der={[
      { type: "note", tone: "warn", icon: "warning", t: E2("No se puede deshacer. Tú no cobras ni pagas nada por estos pedidos.", "This can’t be undone. You don’t collect or pay anything for these orders.") },
      { type: "acts", items: [{ l: E2("Cancelar la venta y devolver", "Cancel the sale and refund"), v: "danger", icon: "close", onClick: nada }, { l: E2("Volver", "Back"), v: "secondary", onClick: nada }] },
    ]} />;
}

function Avisar(c: Ctx) {
  const { E2 } = c, max = 160;
  const texto = E2("Cambió el punto de entrega: toca el timbre de la puerta de atrás. Tu hora sigue igual.", "The pickup spot changed: ring the back door bell. Your time stays the same.");
  return <Dos c={c}
    arriba={[{ type: "head", onBack: nada, eye: E2("TAMALES DE FIN DE AÑO", "NEW YEAR’S TAMALES"), t: E2("Avisar a quienes pidieron", "Message everyone who ordered") }]}
    izq={[
      chips(E2("DE QUÉ DÍA", "WHICH DAY"), [[E2(`Los dos días · ${PEDIDOS}`, `Both days · ${PEDIDOS}`), false], [E2(`Sáb 2 · ${DEL_SAB}`, `Sat 2 · ${DEL_SAB}`), true], [E2(`Dom 3 · ${PEDIDOS - DEL_SAB}`, `Sun 3 · ${PEDIDOS - DEL_SAB}`), false]]),
      chips(E2("A QUIÉNES", "TO WHOM"), [[E2(`Todo el sábado · ${DEL_SAB}`, `All Saturday · ${DEL_SAB}`), true], ["10:00 AM · 2", false], ["10:30 AM · 2", false], ["11:00 AM · 2", false], ["12:00 PM · 3", false], [E2(`A domicilio · ${ENTREGAS}`, `Delivery · ${ENTREGAS}`), false]]),
      { type: "field", k: E2("TU AVISO", "YOUR MESSAGE"), area: true, rows: 4, val: texto, count: `${texto.length}/${max}`, max, onChange: nada },
    ]}
    der={[
      grupo(E2("ASÍ LO VEN", "HOW THEY SEE IT")),
      { type: "rows", items: [{ key: "n", icon: "bell", t: "Cocina Doña Lila", s: texto, chev: false }] },
      { type: "acts", items: [{ l: E2(`Enviar a ${DEL_SAB} personas`, `Send to ${DEL_SAB} people`), v: "primary", icon: "check", onClick: nada }] },
    ]} />;
}

/* Pedido a mano: 1 docena de pollo y 1 de cerdo = $50, con 6% y 8% son $57. Creado a las 3:12 PM con 2 horas. */
function Mano(c: Ctx) {
  const { E2 } = c;
  const [pollo, cerdo, rajas] = PRODUCTOS;
  const fila = (p: (typeof PRODUCTOS)[number], quedan: number, qv: number) => ({ key: p.k, img: fotoFondo(FOTO[p.k], 360), imgW: "64px", t: E2(p.es, p.en), chev: false,
    ...(quedan ? { s: E2(`${usd(p.cents)} · quedan ${quedan}`, `${usd(p.cents)} · ${quedan} left`), qv, onQm: nada, onQp: nada } : { s: E2("Agotado", "Sold out") }) });
  const enlace = "tolatino.com/p/7KQ4M2";
  return <Dos c={c}
    arriba={[{ type: "head", onBack: nada, eye: E2("TAMALES DE FIN DE AÑO", "NEW YEAR’S TAMALES"), t: E2("Pedido a mano", "Manual order") }]}
    izq={[
      grupo(E2("QUÉ LLEVA · DOCENAS", "ITEMS · DOZENS")),
      { type: "rows", items: [fila(pollo, 7, 1), fila(cerdo, 4, 1), fila(rajas, 0, 0)] },
      chips(E2("RECOGE", "PICKUP"), [[E2("Sáb 2", "Sat 2"), true], [E2("Dom 3", "Sun 3"), false]]),
      grupo(E2("HORA", "TIME")),
      { type: "pieza", el: <TimeSlots slots={["10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM", "12:00 PM", "12:30 PM", "1:00 PM", "1:30 PM"].map((t) => (t === "12:00 PM" ? { t: `12:00 · ${E2("Lleno", "Full")}`, taken: true } : { t, taken: false }))} selected="11:00 AM" onSelect={nada} /> },
      { type: "field", k: E2("NOMBRE PARA RECONOCERLO", "NAME TO RECOGNIZE IT"), val: E2("Doña Carmen", "Doña Carmen"), onChange: nada },
      chips(E2("EL ENLACE DURA", "THE LINK LASTS"), [[E2("2 horas", "2 hours"), true], [E2("12 horas", "12 hours"), false], [E2("24 horas", "24 hours"), false]]),
    ]}
    der={[
      grupo(E2("ENLACE LISTO · PARA DOÑA CARMEN", "LINK READY · FOR DOÑA CARMEN")),
      { type: "rows", items: [{ key: "l", icon: "globe", t: enlace, s: E2("Con este enlace paga. Vence hoy a las 5:12 PM.", "They pay with this link. Expires today at 5:12 PM."), chev: false }] },
      { type: "kv", cols: 2, items: [{ k: E2("RECOGE", "PICKUP"), v: E2("Sáb 2, 11:00 AM", "Sat 2, 11:00 AM") }, { k: E2("PAGA", "PAYS"), v: usd(5700) }] },
      { type: "acts", items: [{ l: E2("Copiar enlace", "Copy link"), v: "primary", icon: "check", onClick: nada }, { l: E2("Compartir", "Share"), v: "secondary", icon: "share", onClick: nada }] },
    ]} />;
}

/* Entregar con código: el cuadro de Tiendas (Apartados.tsx) en la hoja del panel (Cierre.tsx › Hoja): sube de abajo en el teléfono y es el diálogo de siempre en computadora. La lista queda donde estaba. */
function Codigo(c: Ctx) {
  const { E2, desk } = c;
  const { arriba, lista } = recogeBloques(c, desk ? 2 : 1);
  const cuadro: Bloque[] = [
    { type: "head", eye: E2("ENTREGAR · #1043", "HAND OVER · #1043"), t: "Carlos M.", s: E2("2 docenas de cerdo · 10:00 AM", "2 dozen pork · 10:00 AM") },
    { type: "field", k: E2("CÓDIGO DE RECOGIDA (4 CIFRAS)", "PICKUP CODE (4 DIGITS)"), val: "3915", ph: "0000", im: "numeric", max: 4, onChange: nada, help: E2("Pídeselo: lo ve en su pedido. Intentos que quedan: 5.", "Ask for it: they see it in their order. Tries left: 5.") },
    { type: "acts", items: [{ l: E2("Entregar", "Hand over"), v: "primary", icon: "check", onClick: nada }] },
    { type: "note", tone: "info", icon: "info", t: E2("¿No tiene el código? Mira su identificación con foto y confirma que es quien pidió. Queda anotado y se le avisa.", "No code? Check their photo ID and make sure they are the person who ordered. It is recorded and they are told.") },
    { type: "acts", items: [{ l: E2("Revisé su identificación", "I checked their ID"), v: "secondary", icon: "check", onClick: nada }] },
  ];
  return <>
    <Bq B={[...arriba, ...lista]} />
    <div style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(11,14,18,.45)", display: "flex", alignItems: desk ? "flex-start" : "flex-end", justifyContent: "center", paddingTop: desk ? 70 : 0, boxSizing: "border-box" }}>
      <div role="dialog" aria-modal="true" aria-label={E2("Entregar", "Hand over")} style={{ width: "100%", maxWidth: desk ? 560 : "100%", maxHeight: "88%", overflowY: "auto", background: "var(--tl-white)", borderRadius: desk ? 22 : "26px 26px 0 0", padding: "16px 20px 24px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "flex-end" }}><button type="button" aria-label={E2("Cerrar", "Close")} style={{ width: 44, height: 44, border: 0, borderRadius: 12, background: "rgba(11,14,18,.05)", display: "grid", placeItems: "center" }}><Icon name="close" size={15} strokeWidth={2} /></button></div>
        <PanelBloques bloques={cuadro} h1={20} />
      </div>
    </div>
  </>;
}

const mk = (id: string, grupoNav: "ped" | "ven", es: string, en: string, que: string, V: (c: Ctx) => ReactNode): Pantalla => ({ id, donde: "panel", grupo: grupoNav, es, en, que, v: (c) => <V {...c} /> });
export const PANEL_FOGON2: Pantalla[] = [
  mk("panel-fogon-cancelar", "ven", "Panel · Cancelar la venta", "Panel · Cancel the sale", "Cuántos pedidos, cuánto se devuelve, motivo y que no se deshace.", Cancelar),
  mk("panel-fogon-avisar", "ven", "Panel · Avisar a quienes pidieron", "Panel · Message who ordered", "A quiénes, el texto, cómo se ve y enviar.", Avisar),
  mk("panel-fogon-mano", "ped", "Panel · Pedido a mano", "Panel · Manual order", "Productos, hora, nombre, duración y el enlace creado.", Mano),
  mk("panel-fogon-codigo", "ped", "Panel · Entregar con código", "Panel · Hand over with code", "El código de 4 cifras o la identificación, sobre Quién recoge.", Codigo),
];
