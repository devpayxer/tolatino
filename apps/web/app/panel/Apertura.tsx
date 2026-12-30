"use client";
/* F-1 (plan docs/diseno/plan/fogon-f1.md; OK del fundador a las pantallas el 26 dic) · Los pedidos para otro día en el panel del negocio de Comida:
   - «Recibir pedidos cuando estás cerrado» (?det=apr): para cuándo pueden pedir, hasta cuándo y los topes. Lo abre quien lleva «Hoy y pedidos»;
   - la agenda por fecha (/panel/{negocio}/otro-dia): arriba los días; lo que espera respuesta y lo aceptado.
   Todo con los bloques del panel. Aceptar cobra: lo decide el servidor (pedidos › cambiarPaso). Comparado (BU): DoorDash y Toast (pedidos programados), Square Online (agenda por entrega). */
import { diaBoton } from "@/lib/encargos-comun";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { usd } from "@/lib/dinero-comun";
import type { EncargoAgenda } from "@/lib/encargos-panel";
import { nombreVisible } from "@/lib/textos-cuenta";
import { aperturaGuardar } from "./acciones-apertura";
import type { Ctx, Editor } from "./Panel";
import { paso } from "./Pedidos";

type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
type Lista = (Bloque | null | false)[];
const Bq = ({ B }: { B: Lista }) => <PanelBloques bloques={B.filter(Boolean) as Bloque[]} h1={24} />;
/* En computadora ancha, dos columnas; si no, una debajo de la otra. */
const dos = (c: Ctx, izq: Lista, der: Lista): (Bloque | null)[] => (c.desk && c.w >= 1100 && !c.ruta.det && izq.length > 0 && der.length > 0 ? [{ type: "pieza", el: (
  <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1.35fr)", gap: 24, alignItems: "start" }}>
    {[izq, der].map((B, i) => <div key={i} style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}><Bq B={B} /></div>)}
  </div>) }] : [...izq, ...der].map((b) => b || null));
const DIAS: [number, string, string][] = [[0, "Apagado", "Off"], [1, "Próxima apertura", "Next opening"], [7, "7 días", "7 days"], [14, "14 días", "14 days"]];
const CIERRES: [number, string, string][] = [[0, "Al abrir", "At opening"], [120, "2 h antes", "2 h before"], [240, "4 h", "4 h"], [720, "12 h", "12 h"], [1440, "1 día", "1 day"], [2880, "2 días", "2 days"], [4320, "3 días", "3 days"]];
const cuantos = (c: Ctx, n: number) => c.E2(`${n} ${n === 1 ? "pedido" : "pedidos"}`, `${n} ${n === 1 ? "order" : "orders"}`);

/* Hoy · la entrada a la agenda. null: no hay nada que enseñar. */
export function filaOtroDia(c: Ctx): Bloque | null {
  const { E2 } = c, a = c.enc?.ape;
  if (!a || (!a.pend && !a.futuros && !(a.ciudad && a.dias))) return null;
  const s = [a.pend ? E2(`${a.pend} ${a.pend === 1 ? "espera" : "esperan"} tu respuesta`, `${a.pend} waiting for your reply`) : "", a.futuros ? E2(`${a.futuros} ${a.futuros === 1 ? "aceptado" : "aceptados"}`, `${a.futuros} accepted`) : ""].filter(Boolean).join(" · ");
  return { type: "rows", k: E2("PARA OTRO DÍA", "FOR ANOTHER DAY"), items: [{ icon: "calendar", t: E2("Pedidos para otro día", "Orders for another day"), s: s || E2("Tu agenda por fecha", "Your calendar by date"),
    tag: a.pend ? E2("POR RESPONDER", "TO ANSWER") : null, tone: "action", chev: true, bd: a.pend ? "1.5px solid var(--tl-ink)" : undefined, onClick: () => c.nav(`/panel/${c.d.id}/otro-dia`) }] };
}
/* Pedidos en línea y la agenda · la entrada al ajuste. */
export function filaAjusteOtroDia(c: Ctx): Bloque | null {
  const { E2 } = c, a = c.enc?.ape;
  if (!a || (!a.ciudad && !a.dias)) return null;
  const d = DIAS.find(([k]) => k === a.dias);
  return { type: "rows", items: [{ icon: "calendar", t: E2("Recibir pedidos cuando estás cerrado", "Take orders while you’re closed"), s: a.pausado ? E2("Pausado por To’Latino", "Paused by To’Latino") : !a.ciudad ? E2("No está disponible en tu ciudad ahora", "Not available in your city right now") : d ? E2(d[1], d[2]) : "",
    tag: a.dias && a.ciudad && !a.pausado ? E2("ENCENDIDO", "ON") : null, tone: "signal", chev: true, onClick: () => c.det("apr") }] };
}
/* En el horario: cambiarlo no cancela lo que ya se pidió para otro día. */
export function notaHorarioOtroDia(c: Ctx): Bloque | null {
  const { E2 } = c, a = c.enc?.ape, n = (a?.pend ?? 0) + (a?.futuros ?? 0);
  return n ? { type: "note", tone: "warn", icon: "calendar", t: E2(`Tienes ${cuantos(c, n)} para otro día. Si cambias tu horario ${n === 1 ? "sigue en pie: míralo" : "siguen en pie: míralos"} y avisa si no vas a abrir.`, `You have ${cuantos(c, n)} for another day. If you change your hours ${n === 1 ? "it stands: check it" : "they stand: check them"} and let people know if you won’t open.`),
    cta: E2("Ver", "See"), onCta: () => c.nav(`/panel/${c.d.id}/otro-dia`) } : null;
}

/* ── Recibir pedidos cuando estás cerrado (?det=apr) ── */
export function ajusteOtroDia(c: Ctx): Sec {
  const { E2, es, d } = c, a = c.enc!.ape!, F = c.form(`apr:${d.id}`, { dias: a.dias, cierreMin: a.cierreMin, capDia: a.capDia ?? 0, capMedia: a.capMedia ?? 0 }), v = F.d;
  const out: (Bloque | null)[] = [{ type: "head", onBack: c.closeDet, eye: E2("PEDIDOS · HORARIO", "ORDERS · HOURS"), t: E2("Recibir pedidos cuando estás cerrado", "Take orders while you’re closed") }];
  if (a.pausado) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino lo pausó en tu negocio: nadie puede pedir para otro día. Motivo: ${a.pausado}`, `To’Latino paused this for your business: nobody can order for another day. Reason: ${a.pausado}`) });
  else if (!a.ciudad) out.push({ type: "note", tone: "warn", icon: "calendar", t: E2("No está disponible en tu ciudad ahora. Lo que ya te pidieron sigue en pie; puedes apagarlo.", "It is not available in your city right now. What was already ordered stands; you can turn it off.") });
  out.push({ type: "chips", k: E2("PARA CUÁNDO PUEDEN PEDIR", "WHAT THEY CAN ORDER FOR"), items: DIAS.map(([k, x, y]) => ({ l: E2(x, y), v: v.dias === k ? "selected" : "filter", onClick: () => F.set({ dias: k }) })) });
  if (v.dias) {
    out.push({ type: "chips", k: E2("PEDIDOS HASTA", "ORDER DEADLINE"), items: CIERRES.map(([k, x, y]) => ({ l: E2(x, y), v: v.cierreMin === k ? "selected" : "filter", onClick: () => F.set({ cierreMin: k }) })) });
    const paso5 = (n: number, s: number) => (s < 0 ? (n <= 5 ? n - 1 : n - 5) : n < 5 ? n + 1 : n + 5);
    out.push({ type: "step", t: E2("Pedidos por día", "Orders per day"), s: E2("0 = sin tope", "0 = no limit"), v: String(v.capDia), onM: () => F.set({ capDia: Math.max(0, paso5(v.capDia, -1)) }), onP: () => F.set({ capDia: Math.min(500, paso5(v.capDia, 1)) }) });
    out.push({ type: "step", t: E2("Pedidos cada media hora", "Orders every half hour"), s: E2("0 = sin tope", "0 = no limit"), v: String(v.capMedia), onM: () => F.set({ capMedia: Math.max(0, v.capMedia - 1) }), onP: () => F.set({ capMedia: Math.min(100, v.capMedia + 1) }) });
  }
  // Cómo queda hoy sale del servidor, con lo guardado: con cambios sin guardar no se adivina.
  const q = a.desde, L = (x: { es: string; en: string }) => (es ? x.es : x.en), n = a.pend + a.futuros;
  if (!F.dirty && a.dias && q) out.push({ type: "note", tone: "info", icon: "calendar", t: E2(`Hoy tus clientes pueden pedir desde el ${q.dia.es}. Para ese día, hasta el ${q.cierra.es}.`, `Today your customers can order from ${q.dia.en} on. For that day, until ${q.cierra.en}.`) },
    { type: "kv", items: [{ k: E2("ABRES", "YOU OPEN"), v: L(q.abre) }, { k: E2("SE PIDE HASTA", "ORDER BY"), v: L(q.cierra) }, { k: E2("YA PEDIDOS PARA ESE DÍA", "ALREADY ORDERED FOR THAT DAY"), v: a.capDia ? E2(`${q.van} de ${a.capDia}`, `${q.van} of ${a.capDia}`) : String(q.van) }, { k: E2("CADA MEDIA HORA", "EVERY HALF HOUR"), v: a.capMedia ? E2(`Hasta ${a.capMedia}`, `Up to ${a.capMedia}`) : E2("Sin tope", "No limit") }] });
  else if (!F.dirty && a.dias && a.ciudad && !a.pausado && a.paraHoy) out.push({ type: "note", tone: "info", icon: "calendar", t: E2("Todavía te pueden pedir para hoy. Al cerrar, tus clientes podrán pedir para tu próxima apertura.", "You can still be ordered from for today. Once you close, customers can order for your next opening.") });
  else if (!F.dirty && a.dias && a.ciudad && !a.pausado) out.push({ type: "note", tone: "warn", icon: "calendar", t: E2("Hoy no hay ningún día con sitio: revisa tu horario y los topes.", "No day has room today: check your hours and the limits.") });
  if (!v.dias && n) out.push({ type: "note", tone: "warn", icon: "calendar", t: E2(`Al apagarlo no entran más. ${n === 1 ? "Sigue en pie" : "Siguen en pie"} ${cuantos(c, n)} ya ${n === 1 ? "hecho" : "hechos"}.`, `Turning it off stops new ones. ${cuantos(c, n)} already placed still ${n === 1 ? "stands" : "stand"}.`) });
  const ed: Editor = { F, l: E2("Guardar", "Save"), valid: true, apply: (x: typeof v) => aperturaGuardar(d.id, { dias: x.dias, cierreMin: x.cierreMin, capDia: x.capDia || null, capMedia: x.capMedia || null }),
    toast: (r: { vivos?: number } | undefined) => (r?.vivos ? E2(`Guardado. Siguen en pie ${cuantos(c, r.vivos)} para otro día.`, `Saved. ${cuantos(c, r.vivos)} for another day still stand.`) : E2("Guardado.", "Saved.")) };
  return { blocks: out, ed };
}

/* ── La agenda por fecha (/panel/{negocio}/otro-dia) ── */
const ESTADO = (c: Ctx, x: EncargoAgenda): [string, string] | null => (x.cobroPendiente ? [c.E2("COBRO PENDIENTE", "CHARGE PENDING"), "danger"] : x.estado === "cocina" ? [c.E2("EN PREPARACIÓN", "IN PREPARATION"), "signal"] : x.estado === "listo" ? [c.E2("LISTO", "READY"), "signal"] : x.estado === "camino" ? [c.E2("EN CAMINO", "ON THE WAY"), "action"] : null);
export function agendaOtroDia(c: Ctx): (Bloque | null)[] {
  const { E2, es, d } = c, a = c.enc!.ape!, A = a.agenda, D = A?.dias ?? [], sel = D.find((x) => x.fecha === c.ui.apD) ?? D[0];
  const corto = (fecha: string) => { const z = diaBoton(fecha)[es ? "es" : "en"]; return z.charAt(0).toUpperCase() + z.slice(1); };
  const cab: Bloque = { type: "head", eye: E2("PEDIDOS PARA OTRO DÍA", "ORDERS FOR ANOTHER DAY"), t: sel ? `${corto(sel.fecha)} · ${cuantos(c, sel.encargos.length)}` : E2("Pedidos para otro día", "Orders for another day"), onBack: () => c.go("hoy") };
  if (!sel || !A) return [cab, { type: "empty", icon: "calendar", t: E2("Sin pedidos para otro día", "No orders for another day"), s: E2("Cuando te pidan uno, sale aquí con su día.", "When someone places one, it shows here with its day.") }, filaAjusteOtroDia(c)];
  const plat = (n: number) => E2(`${n} ${n === 1 ? "plato" : "platos"}`, `${n} ${n === 1 ? "item" : "items"}`), quien = (x: EncargoAgenda) => nombreVisible(x.quien, es), hora = (x: EncargoAgenda) => (x.modo === "delivery" ? x.franja : x.hora);
  const lleva = (x: EncargoAgenda) => (x.modo === "delivery" ? ` · ${E2("Entrega", "Delivery")}` : ""), abre = (x: EncargoAgenda) => () => c.det(`ped:${x.numero}`);
  const aceptar = (x: EncargoAgenda) => () => (x.alergia ? c.det(`ped:${x.numero}`) : paso(c, { numero: x.numero, who: x.quien, modo: x.modo === "delivery" ? "Delivery" : "Pickup", amt: x.cents,
    encargo: { clase: "apertura", entrega: x.modo === "delivery", fecha: x.fecha, dia: sel.dia, hora: x.hora, responde: x.responde, futuro: true } }, "aceptar"));
  const pend = sel.encargos.filter((x) => x.estado === "pend"), ya = sel.encargos.filter((x) => x.estado !== "pend"), atras = sel.fecha < A.hoy;
  return [cab, D.length > 1 ? { type: "tabs", items: D.map((x) => ({ l: x.hoy ? E2("Hoy", "Today") : corto(x.fecha), n: String(x.encargos.length), on: x === sel, onClick: () => c.setUi({ apD: x.fecha }) })) } : null,
    atras ? { type: "note", tone: "warn", icon: "warning", t: E2("Su día ya pasó: márcalos «Entregado» o cancélalos y se devuelve todo.", "Its day has passed: mark them handed over, or cancel them and the client is refunded in full.") } : null,
    ...dos(c, pend.length ? [{ type: "group", k: `${E2("ESPERAN TU RESPUESTA · ", "AWAITING YOUR REPLY · ")}${pend.length}`, first: true }, { type: "rows", items: pend.map((x): Fila => ({ key: x.numero, t: `${hora(x)} · ${quien(x)}`, s: `${plat(x.platos)} · ${usd(x.cents)}${lleva(x)}`,
      m: x.alergia ? E2("PETICIÓN DE ALERGIA · ÁBRELO PARA CONTESTAR", "ALLERGY REQUEST · OPEN IT TO ANSWER") : x.responde ? `${E2("RESPONDE ANTES DEL ", "REPLY BEFORE ")}${(es ? x.responde.es : x.responde.en).toUpperCase()}` : undefined, mFg: "var(--tl-danger)", bd: "1.5px solid var(--tl-ink)", chev: true, onClick: abre(x),
      ...(d.soloVer ? {} : { acts: [{ l: x.alergia ? E2("Contestar", "Answer") : E2("Aceptar", "Accept"), v: "secondary", icon: x.alergia ? null : "check", off: c.pending, onClick: aceptar(x) }, { l: E2("Rechazar", "Decline"), v: "secondary", icon: null, off: c.pending, onClick: () => { c.setUi({ [`noPed:${x.numero}`]: true }); c.det(`ped:${x.numero}`); } }] }) })) }] : [],
    ya.length ? [{ type: "group", k: `${E2("ACEPTADOS · ", "ACCEPTED · ")}${ya.length}`, first: true }, { type: "rows", cols: c.desk && c.w >= 1100 && !c.ruta.det ? "repeat(2,minmax(0,1fr))" : undefined, items: ya.map((x): Fila => { const e = ESTADO(c, x);
      return { key: x.numero, t: `${hora(x)} · ${quien(x)}`, s: `${plat(x.platos)}${lleva(x)}`, compact: true, chev: true, tag: e?.[0] ?? null, tone: e?.[1], onClick: abre(x) }; }) }] : []),
    A.mas ? { type: "note", tone: "info", icon: "info", t: E2("Se muestran los 200 más próximos.", "Showing the next 200.") } : null, filaAjusteOtroDia(c)];
}
