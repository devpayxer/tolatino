"use client";
/* USR-PEDIDOS (diseño «To'Latino Mi cuenta» · ordersV): filtro (Todos, En curso, Entregados, Cancelados), los pedidos
   agrupados por mes con el negocio, el estado, número, pickup o delivery, la fecha, lo que pediste y el total. «Volver a
   pedir» en los entregados. Cada uno abre la página del pedido (recibo, estado en vivo y acciones). */
import type { ApartadoCliente } from "@/lib/puestos";
import { bloquesPuestos } from "./puestos-bloques";
import { useRouter } from "next/navigation";
import type { EstPed, FiltroPed, MiPedido, MisPedidos } from "@/lib/mi-cuenta";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../Marco";
import { diaCorto, diaHoraL, diaL, elDia, horaDe, mesLargo, usd2 } from "../fechas";
import { useAhora } from "@/lib/ahora";
import { ESTADOS } from "@/lib/puestos-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ApartadoCuenta } from "@/lib/apartados";
import type { MedidaMia } from "@/lib/medida";
import type { misSemanas } from "@/lib/semana";
import { abrirComoLlegar } from "@/lib/como-llegar";

import { usd as money } from "@/lib/dinero-comun";
import { comoSePago } from "@/lib/como-se-pago";
import { diaTexto } from "@/lib/encargos-comun";
import { useLimpio, useRotulo } from "../limpio/Interruptor";
import type { ReactNode } from "react";
import { useRepetir } from "./repetir";
export const tagPed = (st: EstPed, mode: string, es: boolean): [string, string] => {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return st === "curso" ? [E2("EN CURSO", "IN PROGRESS"), "action"] : st === "camino" ? [E2("EN CAMINO", "ON THE WAY"), "action"] : st === "dev" ? [E2("DEVUELTO A LA TIENDA", "RETURNED TO STORE"), "neutral"] : st === "hecho" ? (mode === "delivery" ? [E2("ENTREGADO", "DELIVERED"), "signal"] : [E2("RECOGIDO", "PICKED UP"), "signal"])
    : st === "no" ? [E2("NO LO ACEPTARON", "NOT ACCEPTED"), "neutral"] : st === "exp" ? [E2("SIN RESPUESTA", "NO REPLY"), "neutral"] : [E2("CANCELADO", "CANCELED"), "neutral"];
};

export function Pedidos({ dib, puestos = [], medidas = [], semanas = [], d, f, es, yo, pagina, apartados = [] }: { dib?: ReactNode; puestos?: ApartadoCliente[]; medidas?: MedidaMia[] /* C-7c · los pedidos de precio que siguen abiertos */; semanas?: Awaited<ReturnType<typeof misSemanas>> /* C-10 · sus planes de comida por semana */; d: MisPedidos; f: FiltroPed; es: boolean; yo: Yo; pagina: boolean; apartados?: ApartadoCuenta[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio(), ahora = useAhora();
  const router = useRouter(), ui = useCuentaUi(), rep = useRepetir(es, ui.toast);
  // R1 · Con el dibujo nuevo, «Volver a pedir» arma el carrito de hoy; si no (o con comida.repetir apagado), abre el menú como siempre. Lo del mercado no es de este motor.
  const otraVez = (o: MiPedido) => { const hoy = () => router.push(`/n/${o.biz}?tab=menu`); if (limpio && !o.merc) void rep.repite(o.num, hoy); else hoy(); };
  const ir = (q: string) => router.push("/cuenta/pedidos" + q);
  const B: Bloque[] = [];
  B.push({ type: "chips", items: ([["todo", E2("Todos", "All")], ["curso", E2("En curso", "In progress")], ["hechos", E2("Entregados", "Completed")], ["cx", E2("Cancelados", "Canceled")]] as [FiltroPed, string][])
    .map(([k, l]) => ({ l: k === "todo" ? `${l} · ${d.n.todo}` : l, on: f === k, onClick: () => ir(k === "todo" ? "" : `?f=${k}`) })) });
  // C-7c · Los pasteles a la medida sin terminar: el que ya tiene precio dice hasta cuándo vale.
  if (medidas.length) {
    B.push({ type: "sec", t: E2("Pasteles a la medida", "Custom cakes"), mt: "4px" });
    B.push({ type: "rows", rows: medidas.map((m): Fila => { const ve = m.vence ? diaTexto(m.vence.slice(0, 10)) : null, para = diaTexto(m.fecha); return { key: m.id, ini: m.negocio.slice(0, 1), t: `${es ? m.nombre.es : m.nombre.en || m.nombre.es} · ${E2(`${m.porciones} porciones`, `${m.porciones} servings`)}`, tag: m.estado === "precio" ? [E2("TIENE PRECIO", "PRICE IS IN"), "signal"] : [E2("ESPERA PRECIO", "NEEDS A PRICE"), "action"],
      s: u(`${m.negocio}${E2(" · PARA EL ", " · FOR ")}${es ? para.es : para.en}${ve ? `${E2(" · VALE HASTA EL ", " · GOOD UNTIL ")}${es ? ve.es : ve.en}` : ""}`), v: m.cents != null ? money(m.cents) : undefined, chev: true, on: () => router.push(`/pastel/p/${m.id}`) }; }) });
  }
  // C-10 · Los planes de comida por semana que siguen, con lo próximo de cada uno.
  if (semanas.length) {
    B.push({ type: "sec", t: E2("Comida por semana", "Weekly meals"), mt: "4px" });
    B.push({ type: "rows", rows: semanas.map((m): Fila => { const dia = m.dia ? diaTexto(m.dia) : null; return { key: `sem-${m.id}`, ini: m.negocio.slice(0, 1), t: `${m.negocio} · ${E2(`${m.dias} platos a la semana`, `${m.dias} meals a week`)}`,
      tag: m.pide ? [E2("FALTA TU RESPUESTA", "NEEDS YOU"), "action"] : m.estado === "activo" ? [E2("ACTIVO", "ACTIVE"), "signal"] : [E2("EN PAUSA", "PAUSED"), "neutral"],
      s: u((m.estado !== "activo" ? E2("SIN COMIDA NI COBROS", "NO MEALS, NO CHARGES") : dia ? `${E2("PARA EL ", "FOR ")}${es ? dia.es : dia.en}` : E2("SIN PRÓXIMA SEMANA", "NO UPCOMING WEEK"))), chev: true, on: () => router.push(`/semana/p/${m.id}`) }; }) });
  }
  // 9t · Apartados (diseño ordersV: «LO RECOGES Y PAGAS EN EL LOCAL»): los que siguen vivos, cada uno con su página, cómo llegar y el negocio.
  if (f === "todo" && apartados.length) {
    B.push({ type: "sec", t: E2("Apartados", "On hold"), s: apartados.some((a) => a.ship) ? undefined : apartados.some((a) => a.pagado || a.encargo || a.plan) ? E2("LO RECOGES EN EL LOCAL", "PICK UP IN STORE") : E2("LO RECOGES Y PAGAS EN EL LOCAL", "PICK UP AND PAY IN STORE"), mt: "4px" });
    B.push({ type: "rows", rows: apartados.map((a): Fila => {
      const tag: [string, string] = a.encargo ? (a.st === "confirmed" ? [E2("CONFIRMADO", "CONFIRMED"), "signal"] : [E2("ESPERANDO", "WAITING"), "action"]) : a.plan ? [E2("EN PLAN", "ON LAYAWAY"), "action"] : a.st === "confirmed" ? (a.ship ? [E2("CONFIRMADO", "CONFIRMED"), "signal"] : [E2("LISTO", "READY"), "signal"])
        : a.st === "change_proposed" ? [E2("FALTA ALGO", "SOMETHING IS OUT"), "action"] : [E2("ESPERANDO", "WAITING"), "action"];
      // P-2 · Un encargo se lista con su fecha (y, esperando, hasta cuándo contestan).
      const enc = a.encargo;
      const cuandoE = enc ? `${E2(" · PARA EL ", " · FOR ")}${es ? enc.para.es : enc.para.en}${enc.responde ? `${E2(" · CONTESTAN ANTES DEL ", " · ANSWER BY ")}${es ? enc.responde.es : enc.responde.en}` : ""}` : "";
      const cuando = enc ? cuandoE : a.hasta && !a.plan && !a.ship ? `${E2(" · VENCE ", " · EXPIRES ")}${diaCorto(a.hasta, a.tz, es)} ${horaDe(a.hasta, a.tz, es)}` : a.st === "pending" ? E2(" · ESPERANDO QUE CONFIRMEN", " · WAITING FOR THEM TO CONFIRM") : "";
      // A-2 · D1 · Retenido no es «pagado»: lo dice el cobro (lib/como-se-pago.ts), también en un encargo y en un envío ya cobrado.
      return {
        key: a.numero, ph: a.foto, ini: a.bname.slice(0, 1), t: a.items.length ? `${a.items.slice(0, 2).join(", ")}${a.items.length > 2 ? E2(` y ${a.items.length - 2} más`, ` and ${a.items.length - 2} more`) : ""}` : a.bname, tag,
        s: u(`${a.bname}${cuando}`), v: money(a.tot), vs: a.plan ? E2("EN PLAN DE PAGOS", "ON LAYAWAY") : a.ship && !a.cobro.cob && a.cobro.ret ? E2("SE COBRA CUANDO LO ENVÍAN", "CHARGED WHEN THEY SHIP IT")
            : !a.cobro.cob && a.cobro.ret && !(a.encargo && a.st === "confirmed") ? (a.encargo ? E2("PAGO RETENIDO", "PAYMENT ON HOLD") : E2("PAGO EN LÍNEA", "ONLINE PAYMENT"))
            : a.pagado || a.encargo || a.ship ? comoSePago({ c: a.cobro, pm: a.pm, en: "vivo", delivery: a.ship, encargoAceptado: !!a.encargo && a.st === "confirmed" }, E2) : E2("AL RECOGER", "AT PICKUP"),
        chev: true, on: () => router.push(`/apartado/${a.numero}`),
        acts: [...(!a.ship && (a.lat != null || a.dir) ? [[E2("Cómo llegar", "Directions"), "secondary", () => abrirComoLlegar({ lat: a.lat, lng: a.lng, dir: a.dir, nombre: a.bname })] as [string, string, () => void]] : []),
          [E2("Ver el negocio", "See business"), "secondary", () => router.push(`/n/${a.biz}`)]],
      };
    }) });
  }
  B.push(...bloquesPuestos(puestos, es, (h) => router.push(h))); // P-3 · Apartados en el mercado
  if (!d.filas.length && !puestos.length && !medidas.length && !semanas.length) B.push({ type: "empty", dib, ic: "bag", t: f === "todo" ? E2("Todavía no tienes pedidos", "No orders yet") : E2("Nada por aquí", "Nothing here"),
    s: E2("Pide a los negocios de tu ciudad y aquí ves cada pedido con su recibo.", "Order from businesses in your city and every order shows here with its receipt."), cta: E2("Pedir comida", "Order food"), onCta: () => router.push("/negocios") });
  // Por mes; los que van en curso, arriba.
  const grupos = new Map<string, MiPedido[]>();
  for (const o of d.filas) { const k = o.st === "curso" || o.st === "camino" ? "curso" : o.mes; grupos.set(k, [...(grupos.get(k) ?? []), o]); }
  for (const [k, L] of grupos) {
    B.push({ type: "sec", t: k === "curso" ? E2("En curso", "In progress") : mesLargo(L[0]!.at, L[0]!.tz, es), fs: "15px", mt: "6px" });
    B.push({ type: "rows", rows: L.map((o): Fila => {
      const vivo = o.st === "curso" || o.st === "camino", cx = o.st === "cx" || o.st === "no" || o.st === "exp", items = o.items;
      return {
        key: o.num, ph: o.foto, ini: o.bname.slice(0, 1), t: o.bname, tag: tagPed(o.st, o.mode, es),
        // P-2 · Un encargo se lista siempre con la fecha para la que es.
        s: u(`#${o.num} · ${o.mode === "delivery" ? "DELIVERY" : E2("PARA RECOGER", "PICKUP")} · ${o.para && o.otro ? E2(`PARA EL ${diaTexto(o.para).es}`, `FOR ${diaTexto(o.para).en}`) : o.para ? E2(`ENCARGO PARA EL ${diaTexto(o.para).es}`, `FOR ${diaTexto(o.para).en}`) : diaCorto(o.at, o.tz, es)}`),
        x: items.length ? `${items.slice(0, 2).join(", ")}${items.length > 2 ? E2(` y ${items.length - 2} más`, ` and ${items.length - 2} more`) : ""}` : "",
        v: money(o.merc && o.cobro.cob > 0 ? (o.may ? o.cobro.cob : o.cobro.cob - o.cobro.dev) : o.real ?? o.total) /* lo del mercado se cobra por lo que pesó: cobrado, lo neto; pesado, lo real; si no, el estimado */, vs: comoSePago({ c: o.cobro, pm: o.pm, en: vivo ? "vivo" : cx ? "cerrado" : "hecho", delivery: o.mode === "delivery", porPeso: o.merc && o.real === null, encargoAceptado: !!o.para && o.aceptado }, E2), chev: true, on: () => router.push(o.merc ? `/mercado/${o.num}` : `/pedido/${o.num}`),
        acts: o.st === "hecho" ? [[E2("Volver a pedir", "Order again"), "secondary", () => otraVez(o)], ...(!o.rev ? [[E2("Escribir reseña", "Write review"), "primary", () => router.push(`/n/${o.biz}/resena?pedido=${o.num}`)] as [string, string, () => void]] : [])] : undefined,
      };
    }) });
  }
  if (d.sig) B.push({ type: "more", l: E2("Ver más pedidos", "See more orders"), on: () => ir(`?${new URLSearchParams({ ...(f !== "todo" ? { f } : {}), antes: d.sig! })}`) });
  if (pagina) B.push({ type: "more", l: E2("Volver a los más recientes", "Back to the latest"), on: () => ir(f === "todo" ? "" : `?f=${f}`) });
  if (limpio) {
    /* 31 dic (MJ) · El dibujo: pestañas sin número; lo que es para otro día, las compras, la comida y los apartados; cada fila con qué, de quién, cuándo y cuánto. */
    const viejas = new Map(B.flatMap((b) => (b.type === "rows" ? b.rows : [])).map((r) => [r.key, r])), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), menor = (x?: string) => (x ? x.toLowerCase() : x);
    const dl = (iso: string) => elDia(diaL(iso, yo.tz, es, ahora, true), es), linea = (x: string) => (/^\d+\s*[×x]\s/.test(x) ? x.replace(/^(\d+)\s*[×x]\s*/, "$1 ") : `1 ${x}`), sinCant = (x: string) => x.replace(/^\d+\s*[×x]\s*/, "");
    const L: Bloque[] = B.filter((b) => b.type === "chips").map((b) => (b.type === "chips" ? { ...b, items: b.items.map((x) => ({ ...x, l: x.l.replace(/ · \d+$/, "") })) } : b));
    const otroDia: Fila[] = [...medidas.map((m): Fila => ({ key: m.id, ph: null, ini: m.negocio.slice(0, 1), t: nm(m.nombre), tag: m.estado === "precio" ? [E2("Te dieron precio", "Price is in"), "pro"] : [E2("Esperando precio", "Waiting for a price"), ""],
        lin: [`${m.negocio}, ${E2(`${m.porciones} porciones`, `${m.porciones} servings`)}`, `${E2("Para", "For")} ${dl(m.fecha.slice(0, 10))}${m.cents != null ? `, ${usd2(m.cents)}` : ""}`, m.vence ? `${E2("El precio vale hasta", "Price good until")} ${dl(m.vence.slice(0, 10))}` : null], chev: true, on: () => router.push(`/pastel/p/${m.id}`) })),
      ...semanas.map((m): Fila => ({ key: `sem-${m.id}`, ph: null, ini: m.negocio.slice(0, 1), t: `${E2("Comida por semana", "Weekly meals")}, ${E2(`${m.dias} platos`, `${m.dias} meals`)}`, tag: m.pide ? [E2("Falta tu respuesta", "Needs you"), "pro"] : m.estado === "activo" ? [E2("Activo", "Active"), "signal"] : [E2("En pausa", "Paused"), ""],
        lin: [m.negocio, m.estado !== "activo" ? E2("Sin comida ni cobros", "No meals, no charges") : m.dia ? `${E2("Para", "For")} ${dl(m.dia.slice(0, 10))}` : null], chev: true, on: () => router.push(`/semana/p/${m.id}`) }))];
    if (otroDia.length) L.push({ type: "sec", t: E2("Para otro día", "For another day") }, { type: "rows", rows: otroDia });
    const TAG = (o: MiPedido): [string, string] => (o.st === "camino" ? [E2("En camino", "On the way"), "action"] : o.st === "curso" ? (o.para && !o.otro && o.aceptado ? [E2("Encargo aceptado", "Order accepted"), "action"] : [E2("En curso", "In progress"), "action"]) : o.st === "hecho" ? (o.mode === "delivery" ? [E2("Entregado", "Delivered"), "signal"] : [E2("Recogido", "Picked up"), "signal"])
      : o.st === "dev" ? [E2("Devuelto a la tienda", "Returned to store"), ""] : o.st === "no" ? [E2("No lo aceptaron", "Not accepted"), ""] : o.st === "exp" ? [E2("Sin respuesta", "No reply"), ""] : [E2("Cancelado", "Canceled"), ""]);
    const orden = [...d.filas].sort((a, b) => Number(b.st === "curso" || b.st === "camino") - Number(a.st === "curso" || a.st === "camino"));
    const ped = (o: MiPedido): Fila => { const v = viejas.get(o.num)!, mas = o.items.length > 3 ? E2(` y ${o.items.length - 3} más`, ` and ${o.items.length - 3} more`) : "", cent = o.merc && o.cobro.cob > 0 ? (o.may ? o.cobro.cob : o.cobro.cob - o.cobro.dev) : o.real ?? o.total;
      return { key: o.num, ph: o.plato ?? o.foto, ini: o.bname.slice(0, 1), tag: TAG(o), chev: true, on: v.on, acts: v.acts, t: o.merc && o.items.length ? `${sinCant(o.items[0]!)}${o.items.length > 1 ? E2(` y ${o.items.length - 1} más`, ` and ${o.items.length - 1} more`) : ""}` : o.bname, lin: [o.merc ? o.bname : `${o.items.slice(0, 3).map(linea).join(", ")}${mas}`],
        pie: [o.para ? `${E2("Para", "For")} ${dl(o.para)}` : diaHoraL(o.at, o.tz, es, ahora), usd2(cent)], pago: menor(v.vs) }; };
    const comida = orden.filter((o) => !o.merc), merc = orden.filter((o) => o.merc), aqui = f === "todo" || f === "curso";
    if (merc.length) L.push(...(aqui ? [{ type: "sec" as const, t: E2("Compras, apartados y rentas", "Shopping, holds and rentals") }] : []), { type: "rows", rows: merc.map(ped) });
    if (comida.length) L.push(...(f === "todo" ? [{ type: "sec" as const, t: E2("Comida", "Food") }] : []), { type: "rows", rows: comida.map(ped) });
    if (!d.filas.length && !otroDia.length && !apartados.length && !puestos.length) L.push({ type: "empty", dib, ic: "bag", t: E2("Nada por aquí", "Nothing here"), s: "", cta: E2("Buscar comida", "Find food"), onCta: () => router.push("/c/comida") });
    L.push(...B.filter((b) => b.type === "more"));
    if (f === "todo" && (apartados.length || puestos.length)) L.push({ type: "sec", t: E2("Apartados", "On hold") }, { type: "rows", rows: [
      ...apartados.map((a): Fila => { const v = viejas.get(a.numero)!, enc = a.encargo; return { key: a.numero, ph: a.foto, ini: a.bname.slice(0, 1), t: v.t!, chev: true, on: v.on, lin: [`${a.bname}${v.vs === E2("AL RECOGER", "AT PICKUP") ? E2(", pagas al recoger", ", pay at pickup") : ""}`],
        tag: !enc && !a.plan && !a.ship && a.st === "confirmed" && a.hasta ? [`${E2("Apartado hasta", "Held until")} ${dl(a.hasta)}`, "action"] : v.tag,
        pie: [...(enc ? [`${E2("Para el", "For")} ${nm(enc.para)}`, ...(enc.responde ? [`${E2("contestan antes del", "answer by")} ${nm(enc.responde)}`] : [])] : []), usd2(a.tot)], pago: v.vs === E2("AL RECOGER", "AT PICKUP") ? undefined : menor(v.vs) }; }),
      ...puestos.map((a): Fila => ({ key: a.numero, ph: null, ini: a.puesto.nombre.slice(0, 1), t: a.lineas.map((l) => `${l.q} ${nm(l.nombre)}`).join(", "), lin: [`${a.puesto.nombre}, ${a.negocio.nombre}`], tag: [nm(ESTADOS[a.estado]), a.estado === "aceptado" ? "signal" : a.estado === "pendiente" ? "action" : ""],
        pie: [nm(a.dia), usd2(a.total)], pago: E2("pagas en el puesto", "you pay at the stall"), chev: true, on: () => router.push(`/puesto/apartado/${a.numero}`) })),
    ] });
    return <><Marco es={es} code="USR-PEDIDOS" t={E2("Pedidos", "Orders")} s="" blocks={L} yo={yo} ui={ui} />{rep.hoja}</>;
  }
  return <Marco es={es} code="USR-PEDIDOS" t={E2("Pedidos", "Orders")} s={`${d.n.todo}${d.n.todo === 1 ? E2(" PEDIDO · RECIBO Y ESTADO", " ORDER · RECEIPT AND STATUS") : E2(" PEDIDOS · RECIBOS Y ESTADO", " ORDERS · RECEIPTS AND STATUS")}`} blocks={B} yo={yo} ui={ui} />;
}
