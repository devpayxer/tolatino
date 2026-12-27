"use client";
/* Comida parte 2 · C-7c, pastel a la medida: el panel del negocio · pantallas COMPUESTAS con datos de ejemplo (solo /diseno-fogon; nada llama al servidor). Los bloques del panel,
   como PanelFogon.tsx. Comparado (BU): Square (el estimado que el cliente aprueba y paga) y Etsy (el pedido a la medida se contesta con un precio, desde el mismo mensaje). */
import { fotoFondo, type PanelFila as Fila } from "@tolatino/ui";
import { usd } from "@/lib/dinero-comun";
import { nombre, PASTEL, PRECIO } from "./ClientePastel";
import { chips, Dos, grupo } from "./PanelFogon";
import type { Ctx, Pantalla } from "./tipos";

const nada = () => undefined;
const foto = (src: string) => ({ img: fotoFondo(src, 360), imgW: "64px" });

/* ── Los pedidos de pasteles, por lo que les toca ── */
function Lista(c: Ctx) {
  const { E2 } = c;
  const por: Fila[] = [
    { key: "v", ...foto(PASTEL.flores), t: E2("Pastel de 2 pisos · 30 porciones", "2-tier cake · 30 servings"), s: E2("Rosa M. · para el sáb 16 de enero", "Rosa M. · for Sat, January 16"), m: E2("RESPONDE ANTES DE MAÑANA, 3:12 PM", "REPLY BEFORE TOMORROW, 3:12 PM"), mFg: "var(--tl-danger)", chev: false, acts: [{ l: E2("Ver y poner precio", "View and set price"), v: "primary", onClick: nada }] },
    { key: "l", ...foto(PASTEL.azul), t: E2("Pastel de 1 piso · 15 porciones", "1-tier cake · 15 servings"), s: E2("Luis A. · para el vie 22 de enero", "Luis A. · for Fri, January 22"), m: E2("RESPONDE ANTES DE MAÑANA, 6:40 PM", "REPLY BEFORE TOMORROW, 6:40 PM"), mFg: "var(--tl-danger)", chev: false, acts: [{ l: E2("Ver y poner precio", "View and set price"), v: "secondary", onClick: nada }] }];
  const espera: Fila[] = [{ key: "m", ...foto(PASTEL.rosa), t: E2("Pastel de 2 pisos · 40 porciones", "2-tier cake · 40 servings"), s: E2("Marta G. · para el dom 24 de enero", "Marta G. · for Sun, January 24"), m: E2("VALE HASTA EL VIE 1", "GOOD UNTIL FRI 1"), r: usd(22000), chev: true, onClick: nada }];
  const pagados: Fila[] = [
    { key: "a", t: E2("Sáb 9 · Pastel de 1 piso", "Sat 9 · 1-tier cake"), s: E2("Ana P. · 20 porciones · 1:00 PM", "Ana P. · 20 servings · 1:00 PM"), r: usd(8500), compact: true, chev: true, onClick: nada },
    { key: "b", t: E2("Dom 10 · Pastel de 2 pisos", "Sun 10 · 2-tier cake"), s: E2("Iván R. · 35 porciones · 11:00 AM", "Iván R. · 35 servings · 11:00 AM"), r: usd(19500), compact: true, chev: true, onClick: nada }];
  return <Dos c={c}
    arriba={[{ type: "head", eye: E2("PEDIDOS", "ORDERS"), t: E2("Pasteles a la medida", "Custom cakes"), act: { l: E2("Ajustes", "Settings"), v: "secondary", onClick: nada } }]}
    izq={[grupo(E2("ESPERAN TU PRECIO · 2", "AWAITING YOUR PRICE · 2")), { type: "rows", items: por }]}
    der={[grupo(E2("ESPERAN AL CLIENTE · 1", "AWAITING THE CUSTOMER · 1")), { type: "rows", items: espera }, grupo(E2("PAGADOS · 2", "PAID · 2")), { type: "rows", items: pagados }]} />;
}

/* ── Ver lo que pidió y ponerle precio ── */
function Responder(c: Ctx) {
  const { E2 } = c;
  const nota = E2("Dos pisos, 30 porciones. Las flores son de azúcar y «Valeria» va en dorado. La receta no lleva nueces.", "Two tiers, 30 servings. The flowers are sugar and “Valeria” goes in gold. The recipe has no nuts.");
  return <Dos c={c} ancho="minmax(0,1fr) minmax(0,1fr)"
    arriba={[{ type: "head", onBack: nada, eye: E2("ROSA M. · SÁB 16 DE ENERO, 12:00 PM", "ROSA M. · SAT, JANUARY 16, 12:00 PM"), t: nombre(c) }]}
    izq={[
      { type: "photos", k: E2("SU FOTO", "THEIR PHOTO"), cols: c.desk ? 2 : 1, items: [{ key: "f", bg: fotoFondo(PASTEL.flores, 800), onClick: nada }] },
      { type: "note", tone: "info", icon: "chat", t: E2("Quinceañera. Rosado con flores, como la foto, y «Valeria» en dorado.", "Quinceañera. Pink with flowers, like the photo, and “Valeria” in gold.") },
      { type: "kv", cols: 2, items: [{ k: E2("PORCIONES", "SERVINGS"), v: "30" }, { k: E2("SABOR", "FLAVOR"), v: E2("Vainilla", "Vanilla") }, { k: E2("RELLENO", "FILLING"), v: E2("Fresa", "Strawberry") }, { k: E2("ALERGIAS", "ALLERGIES"), v: E2("Nueces", "Tree nuts"), fg: "var(--tl-danger)" }] },
    ]}
    der={[
      { type: "field", k: E2("TU PRECIO", "YOUR PRICE"), val: "180.00", pre: "$", im: "decimal", onChange: nada, help: E2(`Recibes ${usd(PRECIO - PRECIO / 10)}. La comisión es del 10 %.`, `You get ${usd(PRECIO - PRECIO / 10)}. The commission is 10%.`) },
      { type: "field", k: E2("QUÉ INCLUYE", "WHAT’S INCLUDED"), area: true, rows: 3, val: nota, count: `${nota.length}/300`, max: 300, onChange: nada },
      { type: "note", tone: "info", icon: "calendar", t: E2("El sábado 16 tienes 1 de 3 pasteles. La fecha se aparta cuando pague.", "On Saturday the 16th you have 1 of 3 cakes. The date is held once they pay.") },
      { type: "acts", items: [{ l: E2("Mandar precio", "Send price"), v: "primary", onClick: nada }, { l: E2("Preguntar algo", "Ask a question"), v: "secondary", icon: "chat", onClick: nada }] },
      { type: "acts", items: [{ l: E2("No puedo hacerlo", "I can’t make it"), v: "secondary", onClick: nada }] },
    ]} />;
}

/* ── Los ajustes de un pastel a la medida ── */
function Ajustes(c: Ctx) {
  const { E2 } = c;
  const paso = (t: string, v: string, s?: string) => ({ type: "step" as const, t, v, s, onM: nada, onP: nada });
  return <Dos c={c} ancho="minmax(0,1fr) minmax(0,1fr)"
    arriba={[{ type: "head", onBack: nada, eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: nombre(c) }]}
    izq={[
      { type: "photos", k: E2("FOTOS DE TUS TRABAJOS", "PHOTOS OF YOUR WORK"), count: "2/6", cols: 3, items: [{ key: "a", bg: fotoFondo(PASTEL.rosa, 360), onClick: nada }, { key: "b", bg: fotoFondo(PASTEL.azul, 360), onClick: nada }], addL: E2("Agregar foto", "Add photo"), onAdd: nada },
      { type: "field", k: E2("PRECIO DESDE", "STARTING PRICE"), val: "150.00", pre: "$", im: "decimal", onChange: nada },
      chips(E2("SABORES", "FLAVORS"), [[E2("Vainilla", "Vanilla"), true], ["Chocolate", true], [E2("Zanahoria", "Carrot"), true], [E2("Coco", "Coconut"), true], [E2("Agregar", "Add"), false]]),
      chips(E2("RELLENOS", "FILLINGS"), [["Dulce de leche", true], [E2("Fresa", "Strawberry"), true], [E2("Piña", "Pineapple"), true], [E2("Agregar", "Add"), false]]),
    ]}
    der={[
      paso(E2("Porciones, mínimo", "Servings, minimum"), "25"), paso(E2("Porciones, máximo", "Servings, maximum"), "60"),
      paso(E2("Días de anticipación", "Days ahead"), "5", E2("También es hasta cuándo se cancela gratis.", "Also the free cancellation deadline.")),
      paso(E2("Pasteles por día", "Cakes per day"), "3", E2("Un día lleno ya no se puede escoger.", "A full day can’t be picked.")),
      { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "primary", icon: "check", onClick: nada }] },
    ]} />;
}

export const PANEL_PASTEL: Pantalla[] = [
  { id: "pastel-lista", donde: "panel", grupo: "ped", es: "Los pedidos de pasteles", en: "Cake requests", que: "Lo que espera tu precio va primero.", v: Lista },
  { id: "pastel-responder", donde: "panel", grupo: "ped", es: "Ponerle precio", en: "Setting the price", que: "Lo que pidió, tu precio y cuánto recibes.", v: Responder },
  { id: "pastel-ajustes", donde: "panel", grupo: "ven", es: "Sus ajustes", en: "Its settings", que: "Porciones, anticipación y cuántos por día.", v: Ajustes },
];
