"use client";
/* P-2 (DB; plan docs/diseno/plan/productos-p2.md) · Encargos de Comida en el panel: la agenda por fecha (lo que hay que hacer, con el texto y la foto), los
   que esperan respuesta aparte, la configuración de cada producto y los ajustes del negocio. Todo lo decide el servidor (lib/encargos-panel.ts y
   acciones-encargos.ts); aquí solo se arma con los bloques del sistema. La agenda pide «Hoy y pedidos»; configurar, «Lo que vendes».
   Comparado (BU): Square Online (pedidos con anticipación por día, con su tope) y la agenda de pasteles de Publix (mensaje y foto junto a la línea);
   Etsy (cada producto define sus datos: texto o foto, obligatorio u opcional).
   Punto de unión pendiente: el editor del producto (Menu.tsx / acciones-menu.ts, otra sesión) enlazará a `?det=enc:<id>` de Lo que vendes › Encargos. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { AgendaEncargos, AjustesEncargo, EncargoAgenda } from "@/lib/encargos-panel";
import type { Personalizado } from "@/lib/encargos";
import { CAMPOS_MAX, PAQUETES, TOPE_TEXTO_MAX } from "@/lib/encargos-comun";
import { nombreVisible } from "@/lib/textos-cuenta";
import { usd as money } from "@/lib/dinero-comun";
import { encargoGuardarAjustes, encargoGuardarItem, type EncargoItemIn } from "./acciones-encargos";
import type { Ctx, Editor } from "./Panel";
import { e2De } from "@/lib/encargos-comun";

export type EncPanel = { on: boolean; pend: number; futuros: number; agenda?: AgendaEncargos; aj?: AjustesEncargo; det?: EncargoAgenda | null; ape?: import("@/lib/apertura-panel").ApePanel | null /* F-1 · los pedidos para otro día: aparte (pend y futuros de aquí no los cuentan) */ };
type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };

const puede = (c: Ctx, p: string) => c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes(p);
const tabs = (c: Ctx, on: "agenda" | "conf"): Bloque | null => puede(c, "ord") && puede(c, "cat") ? { type: "tabs", items: [
  { l: c.E2("Agenda", "Calendar"), on: on === "agenda", onClick: () => c.nav(`/panel/${c.d.id}/encargos`) },
  { l: c.E2("Productos y ajustes", "Items and settings"), on: on === "conf", onClick: () => c.nav(`/panel/${c.d.id}/vendes/encargos`) },
] } : null;

/* Fila de entrada (Hoy, Lo que vendes y Pedidos en línea). null: no hay nada que enseñar. */
export function filaEncargos(c: Ctx, donde: "hoy" | "vendes"): Bloque | null {
  const { E2 } = c, e = c.enc;
  if (!e || (!e.on && !e.pend && !e.futuros)) return null;
  const s = [e.pend ? E2(`${e.pend} ${e.pend === 1 ? "espera" : "esperan"} tu respuesta`, `${e.pend} waiting for your reply`) : "",
    e.futuros ? E2(`${e.futuros} ${e.futuros === 1 ? "aceptado" : "aceptados"} para otros días`, `${e.futuros} accepted for later days`) : ""].filter(Boolean).join(" · ");
  const vacio = donde === "vendes" ? E2("Pasteles, tamales y lo que se pide con días de anticipación", "Cakes, tamales and anything ordered days ahead") : E2("Tu agenda por fecha", "Your calendar by date");
  return { type: "rows", lim: donde === "hoy" ? "enc" : undefined, k: donde === "hoy" ? E2("ENCARGOS CON FECHA", "SPECIAL ORDERS BY DATE") : undefined, items: [{ icon: "calendar", t: E2("Encargos", "Special orders"), s: s || vacio,
    tag: e.pend ? E2("POR RESPONDER", "TO ANSWER") : null, tone: "action", chev: true, bd: e.pend ? "1.5px solid var(--tl-ink)" : undefined,
    onClick: () => c.nav(`/panel/${c.d.id}/${donde === "vendes" && puede(c, "cat") ? "vendes/encargos" : "encargos"}`) }] };
}

/* Lo que pidió el cliente en una línea: los textos en una frase y cada foto en su fila (la miniatura abre la foto). */
export const textosPersonal = (c: Ctx, p: Personalizado[]) => p.filter((x) => x.texto).map((x) => `${c.es ? x.etiqueta.es : x.etiqueta.en || x.etiqueta.es}: «${x.texto}»`);
export function fotosPersonal(c: Ctx, p: Personalizado[], de: string): Fila[] {
  const { E2, es } = c;
  return p.filter((x) => x.foto || x.fotoVencida).map((x): Fila => ({ key: `${x.linea}:${x.campo}`, t: es ? x.etiqueta.es : x.etiqueta.en || x.etiqueta.es,
    s: x.foto ? `${de} · ${E2("toca para verla", "tap to see it")}` : E2("La foto ya no está disponible.", "The photo is no longer available."), compact: true, chev: false,
    ...(x.foto ? { img: `url("${x.foto}")`, imgW: "64px", onClick: () => window.open(x.foto!, "_blank", "noopener") } : { icon: "image" }) }));
}
export const avisoSinPersonal = (c: Ctx): Bloque | null => (c.d.soloVer ? { type: "note", tone: "info", icon: "lock", t: c.E2("El texto y la foto que pidió cada cliente solo los ve el negocio.", "The text and photo each client asked for are only visible to the business.") } : null);

const ETIQUETA = (c: Ctx, x: EncargoAgenda): [string, string] => x.estado === "pend" ? [c.E2("POR RESPONDER", "TO ANSWER"), "action"] : x.cobroPendiente ? [c.E2("COBRO PENDIENTE", "CHARGE PENDING"), "danger"]
  : x.estado === "futuro" ? [c.E2("ACEPTADO", "ACCEPTED"), "neutral"] : x.estado === "cocina" ? [c.E2("EN PREPARACIÓN", "IN PREPARATION"), "signal"]
    : x.estado === "listo" ? [c.E2("LISTO", "READY"), "signal"] : x.estado === "camino" ? [c.E2("EN CAMINO", "ON THE WAY"), "action"] : [c.E2("ENTREGADO", "HANDED OVER"), "neutral"];

/* Un encargo en la agenda: su cabecera (abre el detalle) y, debajo, cada cosa que hay que hacer con su texto y su foto. */
function encargoBloque(c: Ctx, x: EncargoAgenda, conDia: { es: string; en: string } | null): Bloque {
  const { E2, es } = c, [tag, tone] = ETIQUETA(c, x), quien = nombreVisible(x.quien, es), dia = conDia ? `${es ? conDia.es : conDia.en} · ` : "";
  // P-2b · Con entrega: la franja, a qué zona (la calle, en su detalle ya aceptado), quién lo lleva, a qué hora sale y si ya pasó sin salir.
  const lleva = x.modo === "delivery";
  const donde = lleva ? [x.cerca ? `${x.cerca.zip}${x.cerca.mi != null ? ` · ${x.cerca.mi} mi` : ""}` : "", x.repartidor ? `${E2("lo lleva ", "with ")}${x.repartidor}` : ""].filter(Boolean).join(" · ") : "";
  const cabeza: Fila = { key: x.numero, icon: lleva ? "truck" : "calendar", t: `${dia}${lleva ? x.franja : x.hora} · ${quien}`, s: `${lleva ? E2("Entrega", "Delivery") : E2("Recoger", "Pickup")} · #${x.numero} · ${x.total} · ${x.pago === "app" ? E2("tarjeta", "card") : E2("efectivo al recoger", "cash at pickup")}${donde ? ` · ${donde}` : ""}`,
    m: x.noSalio ? E2("PASÓ LA FRANJA Y NO HA SALIDO", "THE WINDOW PASSED AND IT HAS NOT LEFT") : lleva && (x.estado === "cocina" || x.estado === "listo") && x.sale ? `${E2("SALE A LAS ", "LEAVES AT ")}${x.sale}` : x.estado === "pend" && x.responde ? `${E2("RESPONDE ANTES DE ", "REPLY BEFORE ")}${(es ? x.responde.es : x.responde.en).toUpperCase()}` : x.estado === "futuro" ? `${E2("LA PREPARACIÓN EMPIEZA ", "PREPARATION STARTS ")}${(es ? x.empieza.es : x.empieza.en).toUpperCase()}` : undefined,
    mFg: x.estado === "pend" || x.noSalio ? "var(--tl-danger)" : undefined, tag, tone, chev: true, bd: x.estado === "pend" ? "1.5px solid var(--tl-ink)" : undefined, onClick: () => c.det(`ped:${x.numero}`) };
  const lineas = x.lineas.flatMap((l): Fila[] => {
    const nombre = `${l.q} × ${es ? l.name.es : l.name.en || l.name.es}`;
    return [{ key: l.id, icon: "check", ibg: "var(--tl-paper)", ifg: "rgba(11,14,18,.6)", t: nombre, compact: true, chev: false,
      s: [l.opts.map((o) => (es ? o.es : o.en || o.es)).join(" · "), ...textosPersonal(c, l.personal), l.nota ? `“${l.nota}”` : ""].filter(Boolean).join(" · ") || undefined },
    ...fotosPersonal(c, l.personal, nombre)];
  });
  return { type: "rows", gap: "4px", items: [cabeza, ...lineas, ...(x.nota ? [{ key: "nota", icon: "edit", t: E2("Nota del cliente", "Client note"), s: x.nota, compact: true, chev: false } as Fila] : [])] };
}

/* Encargos (/panel/{negocio}/encargos): la agenda. */
export function agendaBloques(c: Ctx): Sec {
  const { E2, es } = c, A = c.enc?.agenda;
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("ENCARGOS CON FECHA", "SPECIAL ORDERS BY DATE"), t: E2("Agenda de encargos", "Special order calendar"), s: E2("Lo que te pidieron con anticipación, por el día en que se entrega.", "What was ordered ahead, by the day it is handed over."), onBack: () => c.go("hoy") }, tabs(c, "agenda"), avisoSinPersonal(c)];
  if (!A) return { blocks: out, ed: null };
  if (!c.enc?.on) out.push({ type: "note", tone: "info", icon: "calendar", t: E2("Los encargos no están disponibles en tu ciudad ahora. Los que ya entraron siguen su curso aquí.", "Special orders are not available in your city right now. The ones already placed carry on here.") });
  const pend = A.dias.flatMap((d) => d.encargos.filter((x) => x.estado === "pend").map((x) => ({ x, dia: d.dia })));
  if (pend.length) {
    out.push({ type: "group", k: `${E2("ESPERAN TU RESPUESTA · ", "AWAITING YOUR REPLY · ")}${pend.length}` });
    for (const { x, dia } of pend) out.push(encargoBloque(c, x, dia));
  }
  for (const d of A.dias) {
    const L = d.encargos.filter((x) => x.estado !== "pend");
    if (!L.length) continue;
    const atrasado = d.fecha < A.hoy;
    out.push({ type: "group", k: `${d.hoy ? E2("HOY · ", "TODAY · ") : atrasado ? E2("ATRASADO · ", "OVERDUE · ") : ""}${(es ? d.dia.es : d.dia.en).toUpperCase()}${d.cupo != null ? ` · ${d.cuantos} ${E2("DE", "OF")} ${d.cupo}` : ""}` });
    if (atrasado) out.push({ type: "note", tone: "warn", icon: "warning", t: E2("Su día ya pasó: márcalo «Entregado» o cancélalo y se le devuelve todo.", "Its day has passed: mark it handed over, or cancel it and the client is refunded in full.") });
    for (const x of L) out.push(encargoBloque(c, x, null));
  }
  if (!A.dias.length) out.push({ type: "empty", icon: "calendar", t: E2("Sin encargos por ahora", "No special orders yet"), s: E2("Cuando te pidan uno, sale aquí con su día.", "When someone places one, it shows here with its day.") });
  if (A.mas) out.push({ type: "note", tone: "info", icon: "info", t: E2("Se muestran los 200 más próximos.", "Showing the next 200.") });
  return { blocks: out, ed: null };
}

const resumen = (c: Ctx, r: { lead: number; pack: number; min: number; campos: { es: string; en: string }[] }) => {
  const { E2, es } = c;
  return [E2(`${r.lead} ${r.lead === 1 ? "día" : "días"} antes`, `${r.lead} ${r.lead === 1 ? "day" : "days"} ahead`), r.pack > 1 ? E2(`paquetes de ${r.pack}`, `packs of ${r.pack}`) : "",
    r.min > 1 ? (r.pack > 1 ? E2(`mínimo ${r.min} paquetes`, `minimum ${r.min} packs`) : E2(`mínimo ${r.min}`, `minimum ${r.min}`)) : "",
    r.campos.map((x) => (es ? x.es : x.en || x.es)).join(", ")].filter(Boolean).join(" · ");
};

/* Lo que vendes › Encargos: los productos (cada uno abre su hoja) y los ajustes del negocio. */
export function confBloques(c: Ctx): Sec {
  const { E2, es, d } = c, a = c.enc?.aj;
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: E2("Encargos", "Special orders"), s: E2("Lo que te piden con días de anticipación: pasteles, tamales, charolas.", "What people order days ahead: cakes, tamales, trays."), onBack: () => c.go("mod") }, tabs(c, "conf")];
  if (!a) return { blocks: out, ed: null };
  if (!a.on) out.push({ type: "note", tone: "warn", icon: "calendar", t: E2("Los encargos todavía no están disponibles en tu ciudad. Puedes apagar productos, pero no encender ninguno.", "Special orders are not available in your city yet. You can turn items off, but not on.") });
  const items = (c.menu?.items ?? []).filter((i) => !i.hidden);
  out.push({ type: "group", k: E2("PRODUCTOS POR ENCARGO", "MADE-TO-ORDER ITEMS"), first: true });
  if (items.length) out.push({ type: "rows", items: items.map((i): Fila => {
    const r = a.items[i.id], on = !!r?.on;
    return { key: i.id, icon: on ? "calendar" : "restaurant", t: es ? i.name.es : i.name.en || i.name.es, s: on ? resumen(c, r!) : E2("No es por encargo", "Not made to order"),
      tag: on ? E2("POR ENCARGO", "MADE TO ORDER") : null, tone: "signal", compact: true, chev: true, onClick: () => c.det(`enc:${i.id}`) };
  }) });
  else out.push({ type: "empty", icon: "restaurant", t: E2("Todavía no tienes productos", "You have no items yet"), s: E2("Agrégalos en tu Menú y aquí eliges cuáles van por encargo.", "Add them in your Menu and pick here which ones are made to order."), cta: E2("Ir al Menú", "Go to Menu"), onCta: () => c.go("mod", "menu") });
  const base = { conTope: a.cupoDia != null, cupo: a.cupoDia ?? 10, dias: a.diasMax, efectivo: a.efectivo };
  const F = c.form("encaj:" + d.id, base), v = F.d;
  out.push({ type: "group", k: E2("AJUSTES", "SETTINGS") });
  out.push({ type: "rows", items: [{ icon: "calendar", t: E2("Tope de encargos por día", "Daily order limit"), s: v.conTope ? E2("Cuando un día se llena, ya no se puede elegir.", "Once a day is full, it can no longer be picked.") : E2("Sin tope: se pueden pedir todos los que quieran para un mismo día.", "No limit: any number can be ordered for the same day."), tgOn: v.conTope, onTg: () => F.set({ conTope: !v.conTope }) }] });
  if (v.conTope) out.push({ type: "step", t: E2("Encargos por día", "Orders per day"), v: String(v.cupo), onM: () => F.set({ cupo: Math.max(1, v.cupo - 1) }), onP: () => F.set({ cupo: Math.min(500, v.cupo + 1) }) });
  out.push({ type: "step", t: E2("Hasta cuántos días adelante", "How many days ahead"), s: E2(`Como máximo ${a.topes.diasMax}. Se cobra al aceptar: mientras más lejos, más tiempo cobrado sin entregar.`, `Up to ${a.topes.diasMax}. The charge happens on acceptance: the further out, the longer you hold money for an order not yet handed over.`),
    v: E2(`${v.dias} días`, `${v.dias} days`), onM: () => F.set({ dias: Math.max(1, v.dias - 1) }), onP: () => F.set({ dias: Math.min(a.topes.diasMax, v.dias + 1) }) });
  out.push({ type: "rows", items: [{ icon: "dollar", t: E2("Efectivo al recoger", "Cash at pickup"), s: v.efectivo ? E2("También se puede encargar pagando en tu local. No se retiene nada.", "Orders can also be paid at your store. Nothing is held.") : E2("Apagado: los encargos se pagan con tarjeta en la app.", "Off: special orders are paid by card in the app."), tgOn: v.efectivo, onTg: () => F.set({ efectivo: !v.efectivo }) }] });
  out.push({ type: "note", tone: "ink", icon: "shield", t: E2(`Con tarjeta, el total se retiene al enviar y se cobra cuando aceptas. Tienes hasta ${a.topes.responderH} h para contestar; si no, vence y se suelta la tarjeta. El cliente cancela gratis hasta que empieza la preparación.`,
    `By card, the total is held when the order is sent and charged when you accept. You have up to ${a.topes.responderH} h to reply; otherwise it expires and the hold is released. The client cancels for free until preparation starts.`) });
  const ed: Editor = { F, l: E2("Guardar", "Save"), valid: true, apply: (x: typeof v) => encargoGuardarAjustes(d.id, { cupoDia: x.conTope ? x.cupo : null, diasMax: x.dias, efectivo: x.efectivo }), toast: E2("Ajustes guardados.", "Settings saved.") };
  return { blocks: out, ed };
}

type Campo = EncargoItemIn["campos"][number];
/* La hoja de un producto (?det=enc:<id>): encargo sí o no, anticipación, de a cuántos, mínimo y hasta 2 datos. */
export function productoEncargo(c: Ctx, id: string): Sec {
  const { E2, es, d } = c, a = c.enc?.aj, i = c.menu?.items.find((x) => x.id === id);
  if (!a || !i) return { blocks: [{ type: "head", t: E2("Producto no encontrado", "Item not found"), onBack: c.closeDet }, { type: "empty", icon: "restaurant", t: E2("Ese producto no existe", "That item does not exist"), s: E2("Puede ser de otro negocio o ya se quitó.", "It may belong to another business or was removed.") }], ed: null };
  const r = a.items[id], t = a.topes, maxLead = Math.max(t.leadMin, Math.min(t.leadMax, a.diasMax - 1));
  const base: { on: boolean; lead: number; pack: number; min: number; campos: Campo[] } = { on: !!r?.on, lead: r?.lead ?? Math.min(Math.max(2, t.leadMin), maxLead), pack: r?.pack ?? 1, min: r?.min ?? 1,
    campos: (r?.campos ?? []).map((x) => ({ k: x.k, tipo: x.tipo, es: x.es, en: x.en, req: x.req, ...(x.tope ? { tope: x.tope } : {}) })) };
  const F = c.form(`det:enc:${id}`, base), v = F.d;
  const campo = (n: number, p: Partial<Campo>) => F.set({ campos: v.campos.map((x, k) => (k === n ? { ...x, ...p } : x)) });
  const out: (Bloque | null)[] = [{ type: "head", eye: `${E2("POR ENCARGO", "MADE TO ORDER")} · ${money(i.cents)}`, t: es ? i.name.es : i.name.en || i.name.es, onBack: c.closeDet },
    { type: "rows", items: [{ icon: "calendar", t: E2("Se vende por encargo", "Sold as a special order"), s: v.on ? E2("Se pide con días de anticipación y se elige el día al pagar.", "It is ordered days ahead and the day is picked at checkout.") : E2("Apagado: se pide como cualquier producto.", "Off: it is ordered like any item."), tgOn: v.on, onTg: () => F.set({ on: !v.on }) }] }];
  if (v.on) {
    out.push({ type: "step", t: E2("Días de anticipación", "Days of notice"), s: E2(`De ${t.leadMin} a ${maxLead}.`, `From ${t.leadMin} to ${maxLead}.`), v: E2(`${v.lead} ${v.lead === 1 ? "día" : "días"}`, `${v.lead} ${v.lead === 1 ? "day" : "days"}`),
      onM: () => F.set({ lead: Math.max(t.leadMin, v.lead - 1) }), onP: () => F.set({ lead: Math.min(maxLead, v.lead + 1) }) });
    out.push({ type: "chips", k: E2("SE VENDE DE A", "SOLD IN PACKS OF"), help: v.pack > 1 ? E2(`El precio es por paquete de ${v.pack}.`, `The price is per pack of ${v.pack}.`) : E2("El precio es por unidad.", "The price is per unit."),
      items: PAQUETES.map((n) => ({ l: n === 1 ? E2("1 (por unidad)", "1 (each)") : String(n), v: v.pack === n ? "selected" : "filter", onClick: () => F.set({ pack: n }) })) });
    out.push({ type: "step", t: v.pack > 1 ? E2("Mínimo de paquetes", "Minimum packs") : E2("Mínimo de unidades", "Minimum units"), v: String(v.min), onM: () => F.set({ min: Math.max(1, v.min - 1) }), onP: () => F.set({ min: Math.min(20, v.min + 1) }) });
    out.push({ type: "group", k: E2(`LO QUE LE PIDES AL CLIENTE · HASTA ${CAMPOS_MAX}`, `WHAT YOU ASK THE CLIENT · UP TO ${CAMPOS_MAX}`) });
    v.campos.forEach((x, n) => {
      out.push({ type: "chips", k: E2(`DATO ${n + 1}`, `DETAIL ${n + 1}`), items: (["texto", "foto"] as const).map((k) => ({ l: k === "texto" ? E2("Texto", "Text") : E2("Foto", "Photo"), v: x.tipo === k ? "selected" : "filter", onClick: () => campo(n, { tipo: k }) })) });
      out.push({ type: "field", k: E2("CÓMO SE LLAMA · ESPAÑOL", "NAME · SPANISH"), val: x.es, max: 40, ph: x.tipo === "foto" ? E2("Ej. Foto de referencia", "e.g. Foto de referencia") : E2("Ej. Mensaje en el pastel", "e.g. Mensaje en el pastel"), onChange: (s) => campo(n, { es: s.slice(0, 40) }) });
      out.push({ type: "field", k: E2("CÓMO SE LLAMA · INGLÉS (OPCIONAL)", "NAME · ENGLISH (OPTIONAL)"), val: x.en, max: 40, ph: x.tipo === "foto" ? "e.g. Reference photo" : "e.g. Message on the cake", onChange: (s) => campo(n, { en: s.slice(0, 40) }) });
      if (x.tipo === "texto") { const tope = x.tope ?? 60; out.push({ type: "step", t: E2("Tope de letras", "Character limit"), v: String(tope), onM: () => campo(n, { tope: Math.max(10, tope - 10) }), onP: () => campo(n, { tope: Math.min(TOPE_TEXTO_MAX, tope + 10) }) }); }
      out.push({ type: "rows", items: [{ icon: "check", t: E2("Obligatorio", "Required"), s: x.req ? E2("No se puede encargar sin esto.", "It cannot be ordered without this.") : E2("El cliente puede dejarlo vacío.", "The client may leave it empty."), compact: true, tgOn: x.req, onTg: () => campo(n, { req: !x.req }) }] });
      out.push({ type: "acts", items: [{ l: E2(`Quitar el dato ${n + 1}`, `Remove detail ${n + 1}`), v: "secondary", icon: "close", onClick: () => F.set({ campos: v.campos.filter((_, k) => k !== n) }) }] });
    });
    if (v.campos.length < CAMPOS_MAX) out.push({ type: "acts", items: [{ l: E2("Pedir un dato", "Ask for a detail"), v: "secondary", icon: "plus", onClick: () => F.set({ campos: [...v.campos, { tipo: "texto", es: "", en: "", req: false, tope: 60 }] }) }] });
    out.push({ type: "note", tone: "info", icon: "info", t: E2("Sabor, relleno, porciones y pisos van como opciones del producto, en tu Menú.", "Flavor, filling, servings and tiers go as item options, in your Menu.") });
  }
  const valid = !v.on || v.campos.every((x) => x.es.trim().length >= 2);
  const ed: Editor = { F, l: E2("Guardar", "Save"), valid, apply: (x: typeof v) => encargoGuardarItem(d.id, id, x), toast: v.on ? E2("Guardado · ya se puede encargar.", "Saved · it can be ordered now.") : E2("Guardado · ya no es por encargo.", "Saved · no longer made to order.") };
  return { blocks: out, ed };
}

/* Lo que dice el aviso de «Aceptar» según lo que pasó con el dinero (lo decide el servidor: pedidos › cambiarPaso). */
export function avisoAceptado(c: Ctx, cobro: string | undefined, total: string, fecha: string, clase: string = "encargo"): string {
  const { E2 } = e2De(c.E2, clase); // F-1 · un pedido para otro día no se llama encargo
  if (cobro === "nodicho") return E2(`Encargo aceptado para el ${fecha}.`, `Special order accepted for ${fecha}.`); // sin Cobros
  if (cobro === "cobrado") return E2(`Encargo aceptado para el ${fecha}. Se cobraron ${total}.`, `Special order accepted for ${fecha}. ${total} was charged.`);
  if (cobro === "pendiente") return E2(`Encargo aceptado para el ${fecha}. El cobro quedó pendiente: se vuelve a intentar solo.`, `Special order accepted for ${fecha}. The charge is pending: it is retried automatically.`);
  return E2(`Encargo aceptado para el ${fecha}. Paga en efectivo al recoger.`, `Special order accepted for ${fecha}. They pay cash at pickup.`);
}
