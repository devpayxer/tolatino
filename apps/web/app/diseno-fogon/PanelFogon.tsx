"use client";
/* Comida para otro día y Fogón · EL PANEL DEL NEGOCIO, compuesto con DATOS DE EJEMPLO (solo /diseno-fogon; nada llama al servidor; las acciones no hacen nada).
   Todo con los bloques del panel (PanelBloques), como Encargos.tsx y Entrega.tsx. En computadora, dos columnas.
   Comparado (BU): DoorDash y Toast (pedidos programados: hasta cuándo se pide y tope por franja; lista de preparación por producto) y
   Square Online (venta anticipada con cupo por producto y agenda por fecha de entrega). */
import { FOTO as CLI } from "./ClienteFogon2";
import * as UI from "@tolatino/ui";
import { fotoFondo, PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import type { ComponentType, ReactNode } from "react";
import { usd } from "@/lib/dinero-comun";
import type { Ctx, Pantalla } from "./tipos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, QtyStepper, Tag } = UI as unknown as Record<"Button" | "QtyStepper" | "Tag", ComponentType<any>>;
const nada = () => undefined;
export type Lista = (Bloque | null | false)[];
export const Bq = ({ B }: { B: Lista }) => <PanelBloques bloques={B} h1={24} />;

/* El título arriba y, en computadora, dos columnas; en el teléfono, una debajo de la otra. */
export function Dos({ c, arriba, izq, der, ancho = "minmax(0,1.15fr) minmax(0,1fr)" }: { c: Ctx; arriba: Lista; izq: Lista; der: Lista; ancho?: string }): ReactNode {
  if (!c.desk) return <Bq B={[...arriba, ...izq, ...der]} />;
  const col = { display: "flex", flexDirection: "column", gap: 12, minWidth: 0 } as const;
  return (<>
    <Bq B={arriba} />
    <div style={{ display: "grid", gridTemplateColumns: ancho, gap: 24, alignItems: "start" }}>
      <div style={col}><Bq B={izq} /></div>
      <div style={col}><Bq B={der} /></div>
    </div>
  </>);
}

export const chips = (k: string, items: [string, boolean][]): Bloque => ({ type: "chips", k, items: items.map(([l, on]) => ({ l, v: on ? "selected" : "filter", onClick: nada })) });
const paso = (t: string, v: string, s?: string): Bloque => ({ type: "step", t, v, s, onM: nada, onP: nada });
const boton = (l: string, icon?: string): Bloque => ({ type: "acts", pt: "4px", items: [{ l, v: "primary", icon, onClick: nada }] });
export const grupo = (k: string): Bloque => ({ type: "group", k, first: true });

export const FOTO = {
  portada: CLI.tamales,
  pollo: CLI.tPollo,
  cerdo: CLI.tCerdo,
  rajas: CLI.tRajas,
  reyes: "/paginas/food-dulces-panaderia.72644226.webp",
  antes: "/paginas/food-platos-empanadas.cf6bb96d.webp",
};

/* Lo que se vende en el Fogón, por docena: cuántas hay, cuántas van vendidas para el sábado y el domingo, y cuántas del sábado están hechas. De aquí salen todas las cifras:
   vendidas 49 de 60 (31 el sábado, 18 el domingo), quedan 11 (7, 4 y agotado: lo mismo que ve el cliente). */
export const PRODUCTOS = [
  { k: "pollo", es: "Tamales de pollo", en: "Chicken tamales", cents: 2400, hay: 25, sab: 12, dom: 6, hechas: 8 },
  { k: "cerdo", es: "Tamales de cerdo", en: "Pork tamales", cents: 2600, hay: 20, sab: 10, dom: 6, hechas: 4 },
  { k: "rajas", es: "Tamales de rajas", en: "Poblano tamales", cents: 2400, hay: 15, sab: 9, dom: 6, hechas: 0 },
] as const;
const suma = (f: (p: (typeof PRODUCTOS)[number]) => number) => PRODUCTOS.reduce((n, p) => n + f(p), 0);
const HAY = suma((p) => p.hay), SAB = suma((p) => p.sab), DOM = suma((p) => p.dom), VAN = SAB + DOM, HECHAS = suma((p) => p.hechas);
const VENTAS = suma((p) => (p.sab + p.dom) * p.cents); // sin impuesto ni envíos
export const ENVIO = 400, RECOGEN = 9, ENTREGAS = 5, PEDIDOS = RECOGEN + ENTREGAS + 7; // sábado: 9 recogen y 5 van con el repartidor; domingo: 7

/* Una fila con su acción a la derecha: la tarjeta y los textos de «rows» del panel. */
export const Linea = ({ t, s, m, pct, dim, der }: { t: string; s?: string; m?: string; pct?: number; dim?: boolean; der: ReactNode }) => (
  <div role="listitem" style={{ minWidth: 0, padding: "10px 12px", borderRadius: 14, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", alignItems: "center", gap: 12 }}>
    <span style={{ flex: 1, minWidth: 0 }}>
      <span style={{ display: "block", font: "700 14px/1.3 Manrope,sans-serif", color: dim ? "rgba(11,14,18,.6)" : "var(--tl-ink)" }}>{t}</span>
      {s ? <span style={{ display: "block", marginTop: 3, font: "500 12.5px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{s}</span> : null}
      {m ? <span style={{ display: "block", marginTop: 4, font: "600 9.5px 'JetBrains Mono',ui-monospace,monospace", letterSpacing: ".06em", color: "rgba(11,14,18,.6)" }}>{m}</span> : null}
      {pct != null ? <span style={{ display: "block", marginTop: 7, height: 5, borderRadius: 99, background: "rgba(11,14,18,.07)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: `${pct}%`, borderRadius: 99, background: "var(--tl-ink)" }} /></span> : null}
    </span>
    <span style={{ flex: "none" }}>{der}</span>
  </div>);
export const lineas = (cols: number, L: ReactNode[]): Bloque => ({ type: "pieza", el: <div role="list" style={{ display: "grid", gridTemplateColumns: `repeat(${cols},minmax(0,1fr))`, gap: 8 }}>{L}</div> });

/* ── Recibir pedidos cuando estás cerrado ── */
function Ajuste(c: Ctx) {
  const { E2 } = c;
  const frase: Bloque = { type: "note", tone: "info", icon: "calendar", t: E2("Hoy tus clientes pueden pedir desde el sábado 2 de enero. Para ese día, hasta el viernes a las 11:00 AM.", "Today your customers can order from Saturday, January 2 on. For that day, until Friday at 11:00 AM.") };
  return <Dos c={c}
    arriba={[{ type: "head", onBack: nada, eye: E2("PEDIDOS · HORARIO", "ORDERS · HOURS"), t: E2("Recibir pedidos cuando estás cerrado", "Take orders while you’re closed") }]}
    izq={[
      chips(E2("PARA CUÁNDO PUEDEN PEDIR", "WHAT THEY CAN ORDER FOR"), [[E2("Apagado", "Off"), false], [E2("Próxima apertura", "Next opening"), false], [E2("7 días", "7 days"), true], [E2("14 días", "14 days"), false]]),
      chips(E2("PEDIDOS HASTA", "ORDER DEADLINE"), [[E2("Al abrir", "At opening"), false], [E2("2 h antes", "2 h before"), false], ["4 h", false], ["12 h", false], [E2("1 día", "1 day"), true], [E2("2 días", "2 days"), false], [E2("3 días", "3 days"), false]]),
      paso(E2("Pedidos por día", "Orders per day"), "40", E2("0 = sin tope", "0 = no limit")),
      paso(E2("Pedidos cada media hora", "Orders every half hour"), "4", E2("0 = sin tope", "0 = no limit")),
      !c.desk && frase,
      boton(E2("Guardar", "Save"), "check"),
    ]}
    der={c.desk ? [
      grupo(E2("ASÍ QUEDA HOY, MIÉRCOLES 30", "HOW IT LOOKS TODAY, WEDNESDAY 30")),
      frase,
      { type: "kv", cols: 2, items: [
        { k: E2("PRÓXIMA APERTURA", "NEXT OPENING"), v: E2("Sáb 2, 11:00 AM", "Sat 2, 11:00 AM") },
        { k: E2("SE PIDE HASTA", "ORDER BY"), v: E2("Vie 1, 11:00 AM", "Fri 1, 11:00 AM") },
        { k: E2("YA PEDIDOS PARA EL SÁBADO", "ALREADY ORDERED FOR SATURDAY"), v: E2("14 de 40", "14 of 40") },
        { k: E2("CADA MEDIA HORA", "EVERY HALF HOUR"), v: E2("Hasta 4", "Up to 4") }] },
    ] : []} />;
}

/* ── La agenda por fecha: 14 pedidos = 2 por responder + 12 aceptados ── */
const POR_RESPONDER: [string, string, number, number][] = [["Marisol P.", "12:30 PM", 4, 6200], ["Kevin A.", "1:00 PM", 2, 2850]];
const ACEPTADOS: [string, string, number][] = [["11:30 AM", "Yaritza V.", 3], ["11:30 AM", "Carlos M.", 1], ["11:30 AM", "Daniela R.", 5], ["11:30 AM", "José L.", 2], ["12:00 PM", "Ana G.", 6], ["12:00 PM", "Ramón T.", 2],
  ["12:30 PM", "Lucía F.", 3], ["1:00 PM", "Héctor S.", 4], ["1:30 PM", "Nayeli C.", 1], ["2:00 PM", "Pedro D.", 2], ["2:30 PM", "Wanda O.", 3], ["3:00 PM", "Julio B.", 2]];
function Agenda(c: Ctx) {
  const { E2 } = c;
  const platos = (n: number) => E2(`${n} ${n === 1 ? "plato" : "platos"}`, `${n} ${n === 1 ? "item" : "items"}`);
  return <Dos c={c} ancho="minmax(0,1fr) minmax(0,1.35fr)"
    arriba={[{ type: "head", eye: E2("PEDIDOS PARA OTRO DÍA", "ORDERS FOR ANOTHER DAY"), t: E2("Sáb 2 de enero · 14 pedidos", "Sat, Jan 2 · 14 orders") },
      { type: "tabs", items: [{ l: E2("Sáb 2", "Sat 2"), n: "14", on: true, onClick: nada }, { l: E2("Dom 3", "Sun 3"), n: "5", on: false, onClick: nada }, { l: E2("Lun 4", "Mon 4"), n: "2", on: false, onClick: nada }] }]}
    izq={[grupo(E2("ESPERAN TU RESPUESTA · 2", "AWAITING YOUR REPLY · 2")),
      { type: "rows", items: POR_RESPONDER.map(([n, h, q, cents]): Fila => ({ key: n, t: `${h} · ${n}`, s: `${platos(q)} · ${usd(cents)}`, m: E2("RESPONDE ANTES DEL SÁB, 11:10 AM", "REPLY BEFORE SAT, 11:10 AM"), mFg: "var(--tl-danger)", bd: "1.5px solid var(--tl-ink)", chev: false,
        acts: [{ l: E2("Aceptar", "Accept"), v: "secondary", icon: "check", onClick: nada }, { l: E2("Rechazar", "Decline"), v: "secondary", onClick: nada }] })) }]}
    der={[grupo(E2("ACEPTADOS · 12", "ACCEPTED · 12")),
      { type: "rows", cols: c.desk ? "repeat(2,minmax(0,1fr))" : undefined, items: ACEPTADOS.map(([h, n, q]): Fila => ({ key: n, t: `${h} · ${n}`, s: platos(q), compact: true, chev: true, onClick: nada })) }]} />;
}

/* ── Fogón: el prendido, el programado y el anterior ── */
function Lista(c: Ctx) {
  const { E2 } = c;
  return <Dos c={c}
    arriba={[{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: "Fogón", s: c.desk ? E2("Vende por adelantado y cocina solo lo que te pidieron.", "Sell ahead and cook only what was ordered.") : undefined, act: { l: E2("Prender un Fogón", "Start a Fogón"), icon: "plus", onClick: nada } }]}
    izq={[{ type: "evhd", eye: E2("PRENDIDO AHORA", "LIVE NOW"), tag: E2("PRENDIDO", "LIVE"), tone: "signal", img: fotoFondo(FOTO.portada, 360), t: E2("Tamales de fin de año", "New Year’s tamales"),
      when: E2("Pedidos hasta el viernes 1, 6:00 PM", "Orders until Friday 1, 6:00 PM"), where: E2("Entrega sáb 2 y dom 3", "Handed over Sat 2 and Sun 3"),
      progT: E2(`${VAN} docenas vendidas de ${HAY}`, `${VAN} of ${HAY} dozen sold`), progR: `${Math.round((VAN / HAY) * 100)}%`, pct: `${Math.round((VAN / HAY) * 100)}%`, barC: "var(--tl-ink)",
      stats: [{ k: E2("VENTAS", "SALES"), v: usd(VENTAS) }, { k: E2("PEDIDOS", "ORDERS"), v: String(PEDIDOS) }, { k: E2("QUEDAN", "LEFT"), v: String(HAY - VAN) }],
      tools: [{ l: E2("Qué cocinar", "Prep list"), icon: "restaurant", onClick: nada }, { l: E2("Quién recoge", "Pickups"), icon: "bag", onClick: nada }, { l: E2("Compartir", "Share"), icon: "share", onClick: nada }] }]}
    der={[grupo(E2("PROGRAMADO", "SCHEDULED")),
      { type: "evrow", items: [{ key: "r", img: fotoFondo(FOTO.reyes, 360), bm: E2("ENE", "JAN"), bd: "4", m: E2("ABRE EL LUNES", "OPENS MONDAY"), t: E2("Pasteles de Reyes", "Three Kings cakes"), s: E2("Lunes 4, 9:00 AM", "Monday 4, 9:00 AM"), l: E2("20 A LA VENTA", "20 FOR SALE"), r: usd(1800), onClick: nada }] },
      grupo(E2("ANTERIORES", "PAST")),
      { type: "rows", items: [{ key: "a", img: fotoFondo(FOTO.antes, 360), imgW: "64px", t: E2("Empanadas de Nochebuena", "Christmas Eve empanadas"), s: E2("24 de dic · 80 de 80 vendidas", "Dec 24 · 80 of 80 sold"), chev: false, acts: [{ l: E2("Hacer otro igual", "Run it again"), v: "secondary", icon: "plus", onClick: nada }] }] }]} />;
}

const cabeza = (c: Ctx, n: number, t: string): Bloque => ({ type: "head", onBack: nada, eye: c.E2(`PRENDER UN FOGÓN · PASO ${n} DE 3`, `START A FOGÓN · STEP ${n} OF 3`), t });

/* ── Paso 1: cuándo y dónde ── */
function Paso1(c: Ctx) {
  const { E2 } = c;
  return <Dos c={c} ancho="minmax(0,1fr) minmax(0,1fr)"
    arriba={[cabeza(c, 1, E2("Cuándo y dónde", "When and where"))]}
    izq={[
      { type: "field", k: E2("TÍTULO", "TITLE"), val: E2("Tamales de fin de año", "New Year’s tamales"), onChange: nada },
      { type: "photos", k: E2("FOTO", "PHOTO"), count: "1/3", cols: 3, items: [{ key: "p", bg: fotoFondo(FOTO.portada, 360), onClick: nada }], addL: E2("Agregar foto", "Add photo"), onAdd: nada },
      { type: "field", k: E2("TEXTO CORTO", "SHORT TEXT"), area: true, rows: 3, val: E2("Hechos en casa, en hoja de plátano. Pide por docena y recibe el primer fin de semana del año.", "Homemade, wrapped in banana leaf. Order by the dozen and get them the first weekend of the year."), onChange: nada },
    ]}
    der={[
      chips(E2("ABREN LOS PEDIDOS", "ORDERS OPEN"), [[E2("Ahora", "Now"), true], [E2("Día y hora", "Day and time"), false]]),
      { type: "rows", items: [{ key: "c", icon: "clock", t: E2("Cierran los pedidos", "Orders close"), s: E2("Viernes 1 de enero, 6:00 PM", "Friday, January 1, 6:00 PM"), onClick: nada }] },
      chips(E2("DÍAS DE ENTREGA", "HANDOVER DAYS"), [[E2("Sáb 2", "Sat 2"), true], [E2("Dom 3", "Sun 3"), true], [E2("Otro día", "Another day"), false]]),
      { type: "rows", items: [
        { key: "h", icon: "calendar", t: E2("Horario de entrega", "Handover hours"), s: E2("10:00 AM a 2:00 PM", "10:00 AM to 2:00 PM"), onClick: nada },
        { key: "r", icon: "bag", t: E2("Recogen en tu local", "Pickup at your place"), tgOn: true, onTg: nada },
        { key: "e", icon: "truck", t: E2("Entrega con tu repartidor", "Delivery with your driver"), s: E2(`${usd(ENVIO)} por entrega`, `${usd(ENVIO)} per delivery`), tgOn: true, onTg: nada }] },
      boton(E2("Seguir", "Continue")),
    ]} />;
}

/* ── Paso 2: qué vendes ── */
const filaProducto = (c: Ctx, p: (typeof PRODUCTOS)[number], extra: Partial<Fila>): Fila => ({ key: p.k, img: fotoFondo(FOTO[p.k], 360), imgW: "64px", t: c.E2(p.es, p.en), chev: false, ...extra });
function Paso2(c: Ctx) {
  const { E2 } = c;
  return <Dos c={c}
    arriba={[cabeza(c, 2, E2("Qué vendes", "What you sell"))]}
    izq={[
      grupo(E2("PRODUCTOS · CUÁNTAS DOCENAS HAY", "ITEMS · DOZENS AVAILABLE")),
      { type: "rows", items: PRODUCTOS.map((p) => filaProducto(c, p, { s: E2(`${usd(p.cents)} la docena`, `${usd(p.cents)} per dozen`), qv: p.hay, onQm: nada, onQp: nada })) },
      { type: "acts", items: [{ l: E2("Agregar del menú", "Add from menu"), v: "secondary", icon: "restaurant", onClick: nada }, { l: E2("Producto nuevo", "New item"), v: "secondary", icon: "plus", onClick: nada }] },
    ]}
    der={[
      grupo(E2("TOPES", "LIMITS")),
      paso(E2("Docenas por persona", "Dozens per person"), "4"),
      paso(E2("Pedidos cada media hora", "Orders every half hour"), "3"),
      { type: "kv", cols: 2, items: [{ k: E2("A LA VENTA", "FOR SALE"), v: E2(`${HAY} docenas`, `${HAY} dozen`) }, { k: E2("SI VENDES TODO", "IF IT ALL SELLS"), v: usd(suma((p) => p.hay * p.cents)) }] },
      boton(E2("Seguir", "Continue")),
    ]} />;
}

/* ── Paso 3: revisa y prende ── */
function Paso3(c: Ctx) {
  const { E2 } = c;
  const cliente: Lista = [
    grupo(E2("ASÍ LO VE TU CLIENTE", "WHAT YOUR CUSTOMER SEES")),
    { type: "evrow", items: [{ key: "v", img: fotoFondo(FOTO.portada, 360), bm: E2("ENE", "JAN"), bd: "2", m: "FOGÓN · COCINA DOÑA LILA", t: E2("Tamales de fin de año", "New Year’s tamales"), s: E2("Pide hasta el viernes 1, 6:00 PM", "Order by Friday 1, 6:00 PM"), l: E2("DESDE, LA DOCENA", "FROM, PER DOZEN"), r: usd(2400) }] },
    { type: "rows", items: PRODUCTOS.map((p) => filaProducto(c, p, { r: usd(p.cents), compact: true })) },
  ];
  return <Dos c={c}
    arriba={[cabeza(c, 3, E2("Revisa y prende", "Review and start"))]}
    izq={[
      { type: "kv", cols: 2, items: [
        { k: E2("CIERRAN LOS PEDIDOS", "ORDERS CLOSE"), v: E2("Vie 1, 6:00 PM", "Fri 1, 6:00 PM") }, { k: E2("ENTREGA", "HANDOVER"), v: E2("Sáb 2 y dom 3, 10\u00a0AM a\u00a02\u00a0PM", "Sat 2 and Sun 3, 10\u00a0AM to\u00a02\u00a0PM") },
        { k: E2("CÓMO", "HOW"), v: E2("Recoger y entrega", "Pickup and delivery") }, { k: E2("A LA VENTA", "FOR SALE"), v: E2(`${HAY} docenas`, `${HAY} dozen`) },
        { k: E2("POR PERSONA", "PER PERSON"), v: E2("Hasta 4 docenas", "Up to 4 dozen") }, { k: E2("CADA MEDIA HORA", "EVERY HALF HOUR"), v: E2("3 pedidos", "3 orders") }] },
      { type: "rows", items: [
        { key: "com", icon: "dollar", t: E2("Tu comisión es 5% en vez de 10%", "Your fee is 5% instead of 10%"), chev: false },
        { key: "cob", icon: "wallet", t: E2("Se cobra al pedir", "Charged when ordered"), s: E2("Lo recibes al día siguiente de entregar.", "You get it the day after handover."), chev: false }] },
      ...(c.desk ? [] : cliente),
      boton(E2("Prender Fogón", "Start Fogón"), "hot"),
    ]}
    der={c.desk ? cliente : []} />;
}

/* ── Qué cocinar del sábado 2: una fila por producto. El botón suma o corrige una; tocar la fila abre el campo de cantidad del panel para escribirla. ── */
function Cocinar(c: Ctx) {
  const { E2, desk } = c;
  return <Bq B={[
    { type: "head", onBack: nada, eye: E2("QUÉ COCINAR", "PREP LIST"), t: E2("Sáb 2 de enero", "Sat, January 2"), s: E2(`${SAB} docenas: ${HECHAS} hechas, faltan ${SAB - HECHAS}.`, `${SAB} dozen: ${HECHAS} made, ${SAB - HECHAS} to go.`), act: { l: E2("Imprimir", "Print"), v: "secondary", onClick: nada } },
    { type: "tabs", items: [{ l: E2("Sáb 2", "Sat 2"), n: String(SAB), on: true, onClick: nada }, { l: E2("Dom 3", "Sun 3"), n: String(DOM), on: false, onClick: nada }] },
    { type: "group", k: E2("DOCENAS HECHAS", "DOZENS MADE"), first: true, link: E2("Ver por hora", "See by hour"), onLink: nada },
    lineas(desk ? 2 : 1, PRODUCTOS.map((p) => <Linea key={p.k} t={E2(p.es, p.en)} s={E2(`${p.hechas} de ${p.sab}`, `${p.hechas} of ${p.sab}`)} pct={Math.round((p.hechas / p.sab) * 100)} der={<QtyStepper value={p.hechas} size="sm" onDec={nada} onInc={nada} />} />)),
    { type: "rows", k: E2("NOTAS DE LOS CLIENTES", "CUSTOMER NOTES"), cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: [
      { key: "n1", icon: "edit", t: E2("Sin picante", "Not spicy"), s: E2("3 docenas de pollo · Yaritza V.", "3 dozen chicken · Yaritza V."), compact: true, chev: false },
      { key: "n2", icon: "edit", t: E2("Salsa aparte", "Sauce on the side"), s: E2("2 docenas de cerdo · Carlos M.", "2 dozen pork · Carlos M."), compact: true, chev: false }] },
  ]} />;
}

/* ── Quién recoge el sábado: 9 pedidos, 20 docenas (las otras 11 van con el repartidor en 5 pedidos). Cada línea: [pollo, cerdo, rajas]. ── */
const RECOGE: [string, [string, number, [number, number, number], boolean?][]][] = [
  ["10:00 AM", [["Yaritza V.", 1041, [3, 0, 0], true], ["Carlos M.", 1043, [0, 2, 0]]]],
  ["10:30 AM", [["Daniela R.", 1044, [1, 0, 0]], ["José L.", 1047, [2, 1, 1]]]],
  ["11:00 AM", [["Ana G.", 1048, [1, 1, 0]], ["Ramón T.", 1052, [0, 1, 1]]]],
  ["12:00 PM", [["Lucía F.", 1055, [1, 2, 0]], ["Héctor S.", 1058, [0, 0, 1]], ["Nayeli C.", 1060, [1, 1, 0]]]],
];
/* Quién recoge en bloques: la cabeza y la lista por separado (panel-fogon-codigo pone el cuadro del código antes de la lista). */
export function recogeBloques(c: Ctx, cols: number): { arriba: Lista; lista: Lista } {
  const { E2 } = c;
  const nombre = [E2("pollo", "chicken"), E2("cerdo", "pork"), E2("rajas", "peppers")];
  const docenas = RECOGE.flatMap(([, L]) => L).reduce((n, [, , q]) => n + q[0] + q[1] + q[2], 0);
  const fila = ([quien, num, q, listo]: (typeof RECOGE)[number][1][number]) => {
    const lleva = q.map((n, i) => (n ? `${n} ${nombre[i]}` : "")).filter(Boolean).join(", ");
    const total = q.reduce((t, n, i) => t + n * PRODUCTOS[i]!.cents, 0);
    return <Linea key={num} t={`${quien} · #${num}`} s={E2(`Docenas: ${lleva}`, `Dozens: ${lleva}`)} m={E2(`PAGADO ${usd(total)}`, `PAID ${usd(total)}`)} dim={listo}
      der={listo ? <Tag tone="signal">{E2("ENTREGADO", "HANDED OVER")}</Tag> : <Button variant="secondary" size="sm" icon="check" onClick={nada}>{E2("Entregado", "Handed over")}</Button>} />;
  };
  return { arriba: [
    { type: "head", onBack: nada, eye: E2("QUIÉN RECOGE", "PICKUPS"), t: E2("Sábado 2 de enero", "Saturday, January 2"), s: E2(`${RECOGEN} pedidos, ${docenas} docenas. Otros ${ENTREGAS}, con ${SAB - docenas} docenas, van con tu repartidor.`, `${RECOGEN} orders, ${docenas} dozen. Another ${ENTREGAS}, with ${SAB - docenas} dozen, go out with your driver.`) }], lista: RECOGE.flatMap(([hora, L]): Bloque[] => [grupo(hora), lineas(cols, L.map(fila))]) };
}
function Recoge(c: Ctx) {
  const { arriba, lista } = recogeBloques(c, c.desk ? 2 : 1);
  return <Bq B={[...arriba, ...lista]} />;
}

const mk = (id: string, grupoNav: "ped" | "ven", es: string, en: string, que: string, V: (c: Ctx) => ReactNode): Pantalla => ({ id, donde: "panel", grupo: grupoNav, es, en, que, v: (c) => <V {...c} /> });
export const PANEL_FOGON: Pantalla[] = [
  mk("panel-f1-ajuste", "ped", "Panel · Recibir pedidos cuando estás cerrado", "Panel · Take orders while closed", "Para cuándo, hasta cuándo, topes y la frase que lo resume.", Ajuste),
  mk("panel-f1-agenda", "ped", "Panel · Agenda por fecha", "Panel · Calendar by date", "Primero los que esperan respuesta; los aceptados por hora.", Agenda),
  mk("panel-fogon-lista", "ven", "Panel · Fogón", "Panel · Fogón", "El prendido, el programado, el anterior y «Prender un Fogón».", Lista),
  mk("panel-fogon-1", "ven", "Panel · Prender un Fogón · 1 de 3", "Panel · Start a Fogón · 1 of 3", "Cuándo y dónde.", Paso1),
  mk("panel-fogon-2", "ven", "Panel · Prender un Fogón · 2 de 3", "Panel · Start a Fogón · 2 of 3", "Qué vendes, cuántas hay y los topes.", Paso2),
  mk("panel-fogon-3", "ven", "Panel · Prender un Fogón · 3 de 3", "Panel · Start a Fogón · 3 of 3", "Resumen, comisión, cobro y cómo lo ve el cliente.", Paso3),
  mk("panel-fogon-cocinar", "ped", "Panel · Qué cocinar", "Panel · Prep list", "Total, avance por sabor y notas.", Cocinar),
  mk("panel-fogon-recoge", "ped", "Panel · Quién recoge", "Panel · Pickups", "Por hora, qué lleva, pagado y marcar entregado.", Recoge),
];
