import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { EnvioVisto, TipoEnvio } from "@/lib/reparto-envios";
import type { Periodo } from "@/lib/repartidor-terminos";
import { usd } from "@/lib/dinero-comun";

/* 9w-p1 · Las pantallas del PANEL que el plan deja sin diseño (repartidor-envios-mandao.md §6.3 y §6.4), COMPUESTAS con los bloques del sistema
   (PanelBloques) para que el fundador las apruebe con capturas: Envíos · Entrega › Repartidores (invitar con términos) · Entrega › Si no hay repartidor ·
   Pedidos › «Mandar a independientes» y «Nadie lo tomó» · Cobros › lo que costaron los independientes. Funciones puras, sin servidor: lo que muestran
   es lo que dan lib/reparto-envios.ts (crearEnvio, cotizarTramos, envioListo, nuevoLink, listaEnvios, envioDelNegocio), lib/repartidor-terminos.ts
   (proponerTerminos: turno 2–80 letras, pago $0–$100, cada semana / dos semanas / mes) y lib/repartidor.ts (quitarRepartidor). Con el mismo texto de
   error del servidor donde lo hay. TODAVÍA NO ESTÁN CONECTADAS: las ve solo /diseno-9w/* (sandbox) con datos de ejemplo; al conectarlas, Panel.tsx llama
   a estas funciones con el Ctx y las acciones (docs/REVISION.md y LAUNCH, línea 9w-p1). Lo que el sistema no tiene no se inventa: queda como pregunta. */
type Tr = (a: string, b: string) => string;
type Fn = () => void;
const noop: Fn = () => undefined;

/* ════════ Envíos ════════ */
export type TipoPanel = "deliver" | "collect" | "round";
export const TIPO_PANEL = (E2: Tr): Record<TipoEnvio, string> => ({ deliver: E2("Llevar", "Deliver"), collect: E2("Recoger", "Pick up"), round: E2("Ida y vuelta", "Round trip"),
  send: E2("Mandar", "Send"), fetch: E2("Traer", "Fetch"), between: E2("Entre dos personas", "Between two people") });
/* Los estados del envío tal como los dice la pantalla (los de EnvioLink y mandao-vista: la misma palabra en cada lugar). */
export const ESTADO_TRAMO = (E2: Tr): Record<string, [string, string]> => ({
  scheduled: [E2("PROGRAMADO", "SCHEDULED"), "neutral"], waiting_counterpart: [E2("ESPERANDO A LA OTRA PERSONA", "WAITING FOR THE OTHER PERSON"), "action"], searching: [E2("BUSCANDO REPARTIDOR", "FINDING A DRIVER"), "action"],
  offered: [E2("BUSCANDO REPARTIDOR", "FINDING A DRIVER"), "action"], accepted: [E2("EN CAMINO A RECOGER", "ON THE WAY TO PICK UP"), "action"], at_pickup: [E2("EN LA RECOGIDA", "AT PICKUP"), "action"],
  picked_up: [E2("EN CAMINO", "ON THE WAY"), "action"], at_dropoff: [E2("LLEGÓ", "ARRIVED"), "action"], delivered: [E2("ENTREGADO", "DELIVERED"), "signal"], returning: [E2("VOLVIENDO", "RETURNING"), "action"],
  returned: [E2("DEVUELTO", "RETURNED"), "signal"], no_driver: [E2("NADIE LO TOMÓ", "NO ONE TOOK IT"), "danger"], cancelled: [E2("CANCELADO", "CANCELLED"), "neutral"] });
export type FilaEnvio = { numero: string; tipo: TipoEnvio; que: string; para: string; estado: string; cuando: string; total?: number };
export function bloquesEnviosLista(a: { E2: Tr; filas: FilaEnvio[]; filtro: "todos" | "activos" | "historial"; setFiltro?: (f: "todos" | "activos" | "historial") => void; nuevo?: Fn; abrir?: (n: string) => void; mas?: Fn }): Bloque[] {
  const { E2 } = a, ET = ESTADO_TRAMO(E2), TT = TIPO_PANEL(E2), ACT = new Set(["done", "cancelled", "delivered", "returned", "no_driver"]);
  const hechos = a.filas.filter((f) => ACT.has(f.estado)), vivos = a.filas.filter((f) => !ACT.has(f.estado));
  const ver = a.filtro === "historial" ? hechos : a.filtro === "activos" ? vivos : a.filas;
  const B: Bloque[] = [{ type: "head", eye: E2("ENTREGAS DE TU NEGOCIO", "YOUR BUSINESS DELIVERIES"), t: E2("Envíos", "Shipments"), s: E2("Lleva algo a un cliente, recoge algo de un cliente o haz el viaje de ida y vuelta. Lo entrega un independiente.", "Take something to a customer, pick something up from one, or do the round trip. An independent driver does it."),
    act: { l: E2("Nuevo envío", "New shipment"), icon: "plus", onClick: a.nuevo ?? noop } },
  { type: "chips", items: [{ l: E2("Todos", "All"), v: a.filtro === "todos" ? "selected" : "filter", onClick: () => a.setFiltro?.("todos") }, { l: `${E2("Activos", "Active")} · ${vivos.length}`, v: a.filtro === "activos" ? "selected" : "filter", onClick: () => a.setFiltro?.("activos") }, { l: E2("Historial", "History"), v: a.filtro === "historial" ? "selected" : "filter", onClick: () => a.setFiltro?.("historial") }] }];
  if (!ver.length) { B.push({ type: "empty", icon: "truck", t: a.filtro === "historial" ? E2("Todavía no hay historial", "No history yet") : E2("Todavía no hay envíos", "No shipments yet"),
    s: a.filtro === "historial" ? E2("Aquí quedan los envíos que ya se entregaron o se cancelaron.", "Delivered and cancelled shipments stay here.") : E2("Pide el primero: dices qué es, a quién y cuándo, ves el precio y lo manda un independiente.", "Request the first one: say what it is, who for and when, see the price, and an independent driver takes it."),
    cta: a.filtro === "historial" ? undefined : E2("Nuevo envío", "New shipment"), onCta: a.nuevo ?? noop }); return B; }
  B.push({ type: "rows", items: ver.map((f): Fila => { const [tag, tone] = ET[f.estado] ?? [f.estado.toUpperCase(), "neutral"];
    return { key: f.numero, icon: f.tipo === "round" ? "share" : f.tipo === "collect" ? "bag" : "truck", t: `${TT[f.tipo]} · ${f.que}`, s: `${f.para} · ${f.cuando}`, m: f.total != null ? usd(f.total) : undefined, tag, tone, chev: true, onClick: () => a.abrir?.(f.numero) }; }) });
  if (a.mas) B.push({ type: "acts", items: [{ l: E2("Ver más antiguos", "See older"), v: "secondary", onClick: a.mas }] });
  return B;
}

/* Nuevo envío: lo que crearEnvio pide (tipo, qué es, categoría, tamaño, marcas, valor ≤ $100, cuándo, quién paga, quién pone la dirección, cobro por el link,
   aceptar lo prohibido) y la cotización que da cotizarTramos (viaje en millas, cargo de To'Latino, vuelta, total). */
export type NuevoForm = { tipo: TipoPanel; cliente: string; tel: string; calle: string; zip: string; que: string; categoria: string; tamano: string; marcas: string[]; valor: string; cuando: "asap" | "later" | "counterpart"; hora: string;
  paga: "business" | "counterpart"; laPone: "requester" | "counterpart"; cobro: string; acepto: boolean };
export type LineaCot = { l: string; cents: number };
export type CotPanel = { millas: number; minutos: number; lineas: LineaCot[]; vuelta: LineaCot | null; totalCents: number; vence: string } | null;
const CAT = (E2: Tr): [string, string][] => [["comida", E2("Comida", "Food")], ["llaves", E2("Llaves", "Keys")], ["documentos", E2("Documentos", "Documents")], ["ropa", E2("Ropa", "Clothes")], ["regalo", E2("Regalo", "Gift")], ["otro", E2("Otro", "Other")]];
const TAM = (E2: Tr): [string, string][] => [["envelope", E2("Sobre", "Envelope")], ["bag", E2("Bolsa", "Bag")], ["box", E2("Caja", "Box")], ["large", E2("Grande", "Large")]];
const MAR = (E2: Tr): [string, string][] => [["hanger", E2("Con gancho", "On a hanger")], ["fragile", E2("Frágil", "Fragile")], ["no_fold", E2("No doblar", "Do not fold")], ["signature", E2("Pide firma", "Needs signature")]];
export function bloquesEnvioNuevo(a: { E2: Tr; f: NuevoForm; cot: CotPanel; error?: { es: string; en: string } | null; es: boolean; enviando?: boolean; set?: (p: Partial<NuevoForm>) => void; volver?: Fn; cotizar?: Fn; pedir?: Fn; prohibidos?: Fn }): Bloque[] {
  const { E2, f } = a, S = (p: Partial<NuevoForm>) => a.set?.(p);
  const ch = (k: string, val: string, ops: [string, string][], on: (v: string) => void, help?: string): Bloque => ({ type: "chips", k, help, items: ops.map(([v, l]) => ({ l, v: val === v ? "selected" : "filter", onClick: () => on(v) })) });
  const B: Bloque[] = [{ type: "head", eye: E2("ENVÍOS", "SHIPMENTS"), t: E2("Nuevo envío", "New shipment"), s: E2("Un independiente lo recoge y lo lleva. Ves el precio antes de pedirlo.", "An independent driver picks it up and brings it. You see the price before you request it."), onBack: a.volver ?? noop },
    { type: "group", k: E2("QUÉ NECESITAS", "WHAT YOU NEED"), first: true },
    ch("", f.tipo, [["deliver", E2("Llevar a un cliente", "Take to a customer")], ["collect", E2("Recoger de un cliente", "Pick up from a customer")], ["round", E2("Ida y vuelta", "Round trip")]], (v) => S({ tipo: v as TipoPanel }),
      f.tipo === "round" ? E2("LLEVA, ESPERA Y TRAE DE VUELTA. «YA ESTÁ LISTO» AVISA CUANDO EL TRABAJO TERMINÓ.", "TAKES IT, WAITS AND BRINGS IT BACK. “READY” TELLS THE DRIVER WHEN THE WORK IS DONE.") : undefined),
    { type: "group", k: E2("EL CLIENTE", "THE CUSTOMER") },
    { type: "field", k: E2("NOMBRE", "NAME"), val: f.cliente, onChange: (v) => S({ cliente: v }), ph: E2("Ej. Marisol Peña", "e.g. Marisol Peña") },
    { type: "field", k: E2("TELÉFONO", "PHONE"), val: f.tel, onChange: (v) => S({ tel: v }), ph: "(570) 555-0123", im: "tel", help: E2("Le llega el link para ver el envío. Solo se usa para esto.", "They get the link to follow the shipment. It is only used for this.") },
    ch(E2("QUIÉN PONE LA DIRECCIÓN", "WHO SETS THE ADDRESS"), f.laPone, [["requester", E2("La pongo yo", "I set it")], ["counterpart", E2("La pone el cliente", "The customer sets it")]], (v) => S({ laPone: v as NuevoForm["laPone"] })),
    ...(f.laPone === "requester" ? [{ type: "field", k: E2("CALLE Y NÚMERO", "STREET AND NUMBER"), val: f.calle, onChange: (v: string) => S({ calle: v }), ph: "214 N Wyoming St", max: 120 } as Bloque,
      { type: "field", k: "ZIP", val: f.zip, onChange: (v: string) => S({ zip: v.replace(/\D/g, "").slice(0, 5) }), ph: "18201", im: "numeric", max: 5 } as Bloque]
      : [{ type: "note", tone: "info", icon: "pin", t: E2("El cliente recibe el link y pone su dirección. El envío no sale hasta que la ponga.", "The customer gets the link and sets their address. The shipment does not leave until they do.") } as Bloque]),
    { type: "group", k: E2("QUÉ ES", "WHAT IT IS") },
    { type: "field", k: E2("DESCRIPCIÓN", "DESCRIPTION"), val: f.que, onChange: (v) => S({ que: v }), ph: E2("Ej. Vestido para arreglar", "e.g. Dress to alter"), max: 60 },
    ch(E2("CATEGORÍA", "CATEGORY"), f.categoria, CAT(E2), (v) => S({ categoria: v })), ch(E2("TAMAÑO", "SIZE"), f.tamano, TAM(E2), (v) => S({ tamano: v })),
    { type: "chips", k: E2("CUIDADOS", "HANDLING"), items: MAR(E2).map(([v, l]) => ({ l, v: f.marcas.includes(v) ? "selected" : "filter", onClick: () => S({ marcas: f.marcas.includes(v) ? f.marcas.filter((x) => x !== v) : [...f.marcas, v] }) })) },
    { type: "field", k: E2("VALOR DECLARADO · OPCIONAL", "DECLARED VALUE · OPTIONAL"), val: f.valor, onChange: (v) => S({ valor: v.replace(/[^\d.]/g, "") }), ph: "0", pre: "$", im: "decimal", help: E2("Hasta $100. To'Latino no asegura la mercancía.", "Up to $100. To'Latino does not insure the goods.") },
    { type: "group", k: E2("CUÁNDO Y QUIÉN PAGA", "WHEN AND WHO PAYS") },
    ch(E2("CUÁNDO", "WHEN"), f.cuando, [["asap", E2("Ahora", "Now")], ["later", E2("Programarlo", "Schedule it")], ["counterpart", E2("Cuando el cliente diga", "When the customer says")]], (v) => S({ cuando: v as NuevoForm["cuando"] })),
    ...(f.cuando === "later" ? [{ type: "field", k: E2("HORA · HASTA 6 DÍAS ADELANTE", "TIME · UP TO 6 DAYS AHEAD"), val: f.hora, onChange: (v: string) => S({ hora: v }), ph: E2("Ej. mañana 2:00 PM", "e.g. tomorrow 2:00 PM") } as Bloque] : []),
    ch(E2("QUIÉN PAGA EL ENVÍO", "WHO PAYS FOR THE SHIPMENT"), f.paga, [["business", E2("Mi negocio", "My business")], ["counterpart", E2("El cliente, desde el link", "The customer, from the link")]], (v) => S({ paga: v as NuevoForm["paga"] }),
      f.paga === "counterpart" ? E2("EL CLIENTE VE EL PRECIO Y PAGA CON TARJETA EN SU LINK. NADA SE COBRA A TU NEGOCIO.", "THE CUSTOMER SEES THE PRICE AND PAYS BY CARD IN THEIR LINK. NOTHING IS CHARGED TO YOUR BUSINESS.") : E2("SE COBRA A TU NEGOCIO CUANDO UN INDEPENDIENTE LO TOMA.", "CHARGED TO YOUR BUSINESS WHEN AN INDEPENDENT DRIVER TAKES IT.")),
    { type: "field", k: E2("COBRAR AL CLIENTE POR EL LINK · OPCIONAL", "CHARGE THE CUSTOMER IN THE LINK · OPTIONAL"), val: f.cobro, onChange: (v) => S({ cobro: v.replace(/[^\d.]/g, "") }), ph: "0", pre: "$", im: "decimal",
      help: E2("Lo del trabajo o la mercancía (por ejemplo, el arreglo del vestido). Va a tu cuenta de cobros.", "What the work or goods cost (for example, the dress alteration). It goes to your payout account.") }];
  if (a.cot) { const c = a.cot;
    B.push({ type: "group", k: E2("EL PRECIO", "THE PRICE") }, { type: "kv", items: [
      { k: E2(`VIAJE · ${c.millas} MI`, `TRIP · ${c.millas} MI`), v: usd(c.lineas.reduce((s, x) => s + (x.l.startsWith("To'Latino") ? 0 : x.cents), 0)) },
      ...c.lineas.filter((x) => x.l.startsWith("To'Latino")).map((x) => ({ k: E2("CARGO DE TO'LATINO", "TO'LATINO FEE"), v: usd(x.cents) })),
      ...(c.vuelta ? [{ k: E2("VUELTA", "RETURN"), v: usd(c.vuelta.cents) }] : []), { k: E2("TOTAL", "TOTAL"), v: usd(c.totalCents), fg: "var(--tl-ink)" }] },
      { type: "note", tone: "info", icon: "clock", t: E2(`Este precio vale ${c.vence}. Si cambia antes de pedir: «El precio cambió. Revisa el nuevo antes de pagar.»`, `This price holds ${c.vence}. If it changes before you request: “The price changed. Check the new one before paying.”`) });
  } else B.push({ type: "acts", items: [{ l: E2("Ver el precio", "See the price"), v: "secondary", onClick: a.cotizar ?? noop }] });
  if (a.error) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(a.error.es, a.error.en) });
  B.push({ type: "rows", items: [{ icon: f.acepto ? "check" : "shield", t: E2("Confirmo que no es nada de lo prohibido", "I confirm it is nothing prohibited"), s: E2("Armas, drogas, dinero, animales y lo demás de la lista. Ver la lista.", "Weapons, drugs, cash, animals and the rest of the list. See the list."), tgOn: f.acepto, onTg: () => S({ acepto: !f.acepto }), onClick: a.prohibidos ?? noop, chev: false }] },
    { type: "acts", items: [{ l: a.enviando ? E2("Pidiendo…", "Requesting…") : a.cot ? E2(`Pedir el envío · ${usd(a.cot.totalCents)}`, `Request the shipment · ${usd(a.cot.totalCents)}`) : E2("Pedir el envío", "Request the shipment"), v: "primary", off: !a.cot || !f.acepto || !!a.enviando, onClick: a.pedir ?? noop }] });
  return B;
}

/* Detalle de un envío del negocio: el estado de cada tramo (EnvioVisto), el repartidor sin teléfono, el link de la otra persona, «Ya está listo» (solo ida y vuelta,
   envioListo) y cancelar. */
/* W2 · Además: la búsqueda en vivo (minutos que faltan y a cuántos se les ofreció; nunca quiénes), «Asignar a mi equipo», «Llamar al repartidor», «Compartir» el
   seguimiento y la confirmación de «Cancelar» con la devolución completa (lo decide el servidor; aquí solo se dice). */
export type BusquedaEnvio = { minutosRestan: number; ofrecidos: number };
export function bloquesEnvioDetalle(a: { E2: Tr; e: EnvioVisto; listo: boolean; linkVigente: boolean; volver?: Fn; yaListo?: Fn; copiarLink?: Fn; nuevoLink?: Fn; revocarLink?: Fn; cancelar?: Fn; intentar?: Fn; msg?: { es: string; en: string } | null;
  busqueda?: BusquedaEnvio | null; equipo?: { id: string; nombre: string; enLinea: boolean }[]; asignar?: (rid: string) => void; llamar?: Fn; compartir?: Fn; confirmaCancelar?: boolean; confirmar?: Fn; no?: Fn; ocupado?: boolean; sinCobros?: Bloque | null }): Bloque[] {
  const { E2, e } = a, ET = ESTADO_TRAMO(E2), TT = TIPO_PANEL(E2);
  const sin = e.tramos.find((t) => t.estado === "no_driver"), vivo = e.tramos.find((t) => !["delivered", "returned", "cancelled", "no_driver"].includes(t.estado));
  const B: Bloque[] = [{ type: "head", eye: `${TT[e.tipo].toUpperCase()} · ${e.numero}`, t: e.que, s: E2(`Para ${e.otra.nombre}`, `For ${e.otra.nombre}`), onBack: a.volver ?? noop }];
  if (sin) B.push({ type: "note", tone: "danger", icon: "warning", t: E2("Nadie lo tomó. No se te cobró nada. Puedes intentarlo otra vez o cancelarlo: si ya se había cobrado algo, se devuelve completo.", "No one took it. You were not charged. You can try again or cancel it: if anything had been charged, it is refunded in full.") });
  // COD (QA de Mandao) · El código de entrega bloqueado (del servidor; nunca el código) y quién canceló: lo mismo que ven el link y el repartidor. Guardián codigoBloqueadoSeDice.
  const bloq = e.tramos.find((t) => t.bloqueo && ["at_dropoff", "returning", "returned"].includes(t.estado));
  if (bloq) B.push({ type: "note", tone: "danger", icon: "lock", t: bloq.estado !== "at_dropoff"
    ? E2("El código de entrega se bloqueó por intentos equivocados y no se pudo entregar: vuelve a donde se recogió.", "The delivery code locked after wrong tries and it couldn't be delivered: it goes back to where it was picked up.")
    : bloq.bloqueo === "agotado" ? E2("El código se volvió a bloquear y ya no se puede abrir otra vez: el repartidor lo lleva de vuelta.", "The code locked again and can't be opened a second time: the driver takes it back.")
    : E2("El código de entrega se bloqueó (se escribió mal 5 veces). Nuestro equipo puede abrirlo una vez; si necesitas ayuda, escríbenos desde Ayuda y soporte. El cliente lo ve en su link.", "The delivery code locked (entered wrong 5 times). Our team can open it once; if you need help, write to us from Help and support. The customer sees this on their link.") });
  const canc = e.tramos.find((t) => t.estado === "cancelled" && (t.cancelo === "driver" || t.cancelo === "admin"));
  if (canc) B.push({ type: "note", tone: "info", icon: "info", t: canc.cancelo === "driver" ? E2("El repartidor no pudo recogerlo y se canceló. No se te cobró nada; nuestro equipo lo revisa.", "The driver couldn't pick it up and it was cancelled. You were not charged; our team is reviewing it.")
    : E2("Nuestro equipo canceló este envío. No se cobró nada.", "Our team cancelled this shipment. Nothing was charged.") });
  const hecho1 = e.tipo === "round" && !a.listo && ["at_dropoff", "delivered"].includes(e.tramos[0]?.estado ?? "") && !!e.tramos[1] && e.tramos[1].estado !== "cancelled";
  if (hecho1) B.push({ type: "note", tone: "warn", icon: "clock", t: E2("Cuando el trabajo esté hecho, marca «Ya está listo» y el repartidor lo trae de vuelta.", "When the work is done, mark “Ready” and the driver brings it back.") });
  if (a.busqueda) B.push({ type: "note", tone: "info", icon: "clock", t: a.busqueda.ofrecidos
    ? E2(`Buscando un repartidor independiente. Se ofreció a ${a.busqueda.ofrecidos} ${a.busqueda.ofrecidos === 1 ? "repartidor" : "repartidores"}; quedan unos ${a.busqueda.minutosRestan} min.`, `Finding an independent driver. Offered to ${a.busqueda.ofrecidos} ${a.busqueda.ofrecidos === 1 ? "driver" : "drivers"}; about ${a.busqueda.minutosRestan} min left.`)
    : E2(`Buscando un repartidor independiente. Quedan unos ${a.busqueda.minutosRestan} min.`, `Finding an independent driver. About ${a.busqueda.minutosRestan} min left.`) });
  B.push({ type: "group", k: E2("TRAMOS", "LEGS"), first: true }, { type: "rows", items: e.tramos.map((t): Fila => { const [tag, tone] = ET[t.estado] ?? [t.estado, "neutral"];
    return { key: t.id, icon: t.seq === 2 ? "share" : "truck", t: t.seq === 2 ? E2("Vuelta", "Return") : E2("Ida", "Trip"), s: `${t.recogida.calle ?? "—"} → ${t.entrega.calle ?? "—"}${t.repartidor ? ` · ${t.repartidor.nombre}${t.repartidor.vehiculo ? `, ${t.repartidor.vehiculo}` : ""}` : ""}`, m: t.precioCents != null ? usd(t.precioCents) : undefined, tag, tone, compact: true }; }) },
    { type: "kv", items: [{ k: E2("QUÉ ES", "WHAT IT IS"), v: `${e.que} · ${(TAM(E2).find(([k]) => k === e.tamano) ?? [0, e.tamano])[1]}` }, { k: E2("QUIÉN PAGA", "WHO PAYS"), v: e.paga === "business" ? E2("Tu negocio", "Your business") : E2("El cliente, desde el link", "The customer, from the link") },
      ...(e.cobro ? [{ k: E2("SE LE COBRA AL CLIENTE", "CUSTOMER IS CHARGED"), v: `${usd(e.cobro.cents)} · ${e.cobro.rotulo}` }] : []), ...(e.valorCents ? [{ k: E2("VALOR DECLARADO", "DECLARED VALUE"), v: usd(e.valorCents) }] : [])] },
    { type: "group", k: E2("LINK DE LA OTRA PERSONA", "THE OTHER PERSON'S LINK") },
    { type: "rows", items: [{ icon: "share", t: a.linkVigente ? E2("Link vigente", "Link active") : E2("Sin link vigente", "No active link"), s: a.linkVigente ? E2("Vence a los 7 días, o 24 horas después de terminar. Solo lo abre un teléfono a la vez.", "Expires after 7 days, or 24 hours after it ends. Only one phone can open it at a time.") : E2("Crea uno nuevo para que el cliente siga el envío.", "Create a new one so the customer can follow the shipment."), tag: a.linkVigente ? E2("VIGENTE", "ACTIVE") : null, tone: "signal" }] });
  const acts: { l: string; v?: string; icon?: string | null; onClick?: Fn }[] = [];
  if (hecho1) acts.push({ l: E2("Ya está listo", "Ready"), v: "primary", icon: "check", onClick: a.yaListo ?? noop });
  if (sin) acts.push({ l: E2("Intentar de nuevo", "Try again"), v: "primary", onClick: a.intentar ?? noop });
  acts.push(a.linkVigente ? { l: E2("Copiar link", "Copy link"), v: "secondary", icon: "share", onClick: a.copiarLink ?? noop } : { l: E2("Crear link nuevo", "Create new link"), v: "secondary", icon: "share", onClick: a.nuevoLink ?? noop });
  if (a.linkVigente) acts.push({ l: E2("Quitar el link", "Revoke the link"), v: "secondary", onClick: a.revocarLink ?? noop });
  if (a.llamar && vivo?.repartidor) acts.push({ l: E2("Llamar al repartidor", "Call the driver"), v: "secondary", icon: "phone", onClick: a.llamar });
  if (a.compartir) acts.push({ l: E2("Compartir el seguimiento", "Share tracking"), v: "secondary", icon: "share", onClick: a.compartir });
  if (!a.sinCobros && vivo && ["scheduled", "waiting_counterpart", "searching", "offered"].includes(vivo.estado)) acts.push({ l: E2("Cancelar · gratis", "Cancel · free"), v: "danger", onClick: a.cancelar ?? noop });
  else if (vivo && ["accepted"].includes(vivo.estado)) acts.push({ l: E2("Cancelar · $3 para el repartidor", "Cancel · $3 goes to the driver"), v: "danger", onClick: a.cancelar ?? noop });
  else if (!a.sinCobros && !vivo && sin) acts.push({ l: E2("Cancelar el envío", "Cancel the shipment"), v: "danger", onClick: a.cancelar ?? noop });
  B.push({ type: "acts", items: acts });
  if (a.sinCobros) B.push(a.sinCobros);
  if (a.confirmaCancelar && !a.sinCobros) B.push({ type: "note", tone: "warn", icon: "warning", t: E2("Se cancela el envío y, si ya se había cobrado algo, se devuelve completo a quien pagó. Si nada se cobró, no se cobra nada.", "The shipment is cancelled and, if anything had been charged, it is refunded in full to whoever paid. If nothing was charged, nothing is charged.") },
    { type: "acts", items: [{ l: a.ocupado ? E2("Cancelando…", "Cancelling…") : E2("Sí, cancelar y devolver todo", "Yes, cancel and refund in full"), v: "danger", off: !!a.ocupado, onClick: a.confirmar ?? noop }, { l: E2("No, volver", "No, go back"), v: "secondary", onClick: a.no ?? noop }] });
  if (a.equipo?.length && (sin || vivo?.estado === "searching" || vivo?.estado === "offered")) B.push({ type: "group", k: E2("ASIGNAR A MI EQUIPO", "ASSIGN TO MY TEAM") },
    { type: "rows", items: a.equipo.map((r): Fila => ({ key: r.id, icon: "users", t: r.nombre, s: r.enLinea ? E2("En línea", "Online") : E2("Fuera de línea", "Offline"), tag: r.enLinea ? E2("EN LÍNEA", "ONLINE") : null, tone: "signal", chev: true, onClick: () => a.asignar?.(r.id) })) });
  if (a.msg) B.push({ type: "note", tone: "ok", icon: "check", t: E2(a.msg.es, a.msg.en) });
  B.push({ type: "group", k: E2("HISTORIAL", "HISTORY") }, { type: "timeline", items: e.tramos.flatMap((t) => t.pasos.map((p, i, arr) => ({ t: `${t.seq === 2 ? E2("Vuelta", "Return") : E2("Ida", "Trip")} · ${ET[p.estado]?.[0].toLowerCase() ?? p.estado}`, s: p.at, now: t === vivo && i === arr.length - 1 }))) });
  return B;
}

/* ════════ Entrega › Repartidores: invitar con términos, cambiar, quitar ════════ */
export type PeriodoTxt = Record<Periodo, string>;
export const PERIODOS = (E2: Tr): PeriodoTxt => ({ weekly: E2("Cada semana", "Every week"), biweekly: E2("Cada dos semanas", "Every two weeks"), monthly: E2("Cada mes", "Every month") });
export type TerminosForm = { turno: string; pago: string; periodo: Periodo };
export type RepFila = { id: string; nombre: string; tel: string; vehiculo: string | null; estado: "invited" | "active"; enLinea: boolean; codigo: string | null; vence: string | null; hoy: number; terminos: { turno: string; pagoCents: number; periodo: Periodo; estado: "propuesta" | "vigente" | "rechazada" | "terminada" } | null };
export function bloquesRepartidores(a: { E2: Tr; fijos: RepFila[]; invitar?: Fn; abrir?: (id: string) => void; volver?: Fn }): Bloque[] {
  const { E2 } = a, P = PERIODOS(E2), TE: Record<string, [string, string]> = { propuesta: [E2("ESPERANDO RESPUESTA", "WAITING FOR REPLY"), "action"], vigente: [E2("TÉRMINOS VIGENTES", "TERMS IN FORCE"), "signal"], rechazada: [E2("TÉRMINOS RECHAZADOS", "TERMS DECLINED"), "danger"], terminada: [E2("TÉRMINOS TERMINADOS", "TERMS ENDED"), "neutral"] };
  const B: Bloque[] = [{ type: "head", eye: E2("ENTREGA", "DELIVERY"), t: E2("Tus repartidores", "Your drivers"), s: E2("Gente de tu equipo que reparte tus pedidos. Les propones el turno y el pago por entrega; ellos aceptan o no.", "People on your team who deliver your orders. You propose the shift and pay per delivery; they accept or not."), act: { l: E2("Invitar", "Invite"), icon: "plus", onClick: a.invitar ?? noop }, onBack: a.volver }];
  if (!a.fijos.length) { B.push({ type: "empty", icon: "truck", t: E2("Todavía no tienes repartidores", "You have no drivers yet"), s: E2("Invita a alguien de tu equipo con su teléfono y los términos.", "Invite someone on your team with their phone and the terms."), cta: E2("Invitar", "Invite"), onCta: a.invitar ?? noop }); return B; }
  B.push({ type: "rows", items: a.fijos.map((r): Fila => { const t = r.terminos, [tag, tone] = r.estado === "invited" ? [E2("INVITADO", "INVITED"), "action"] : t ? TE[t.estado] ?? [null, "neutral"] : [E2("SIN TÉRMINOS", "NO TERMS"), "neutral"];
    return { key: r.id, icon: "users", t: r.nombre, s: r.estado === "invited" ? E2(`Código ${r.codigo} · vence ${r.vence}`, `Code ${r.codigo} · expires ${r.vence}`) : t ? `${t.turno} · ${usd(t.pagoCents)} ${E2("por entrega", "per delivery")} · ${P[t.periodo].toLowerCase()}` : `${r.vehiculo ?? "—"} · ${r.enLinea ? E2("en línea", "online") : E2("fuera de línea", "offline")}`, m: r.estado === "active" ? E2(`${r.hoy} hoy`, `${r.hoy} today`) : undefined, tag, tone, chev: true, onClick: () => a.abrir?.(r.id) }; }) });
  return B;
}
export function bloquesInvitar(a: { E2: Tr; nombre: string; tel: string; f: TerminosForm; error?: { es: string; en: string } | null; enviando?: boolean; set?: (p: Partial<TerminosForm>) => void; setNombre?: (v: string) => void; setTel?: (v: string) => void; volver?: Fn; enviar?: Fn }): Bloque[] {
  const { E2, f } = a, P = PERIODOS(E2), pago = Number(f.pago);
  const B: Bloque[] = [{ type: "head", eye: E2("ENTREGA · REPARTIDORES", "DELIVERY · DRIVERS"), t: E2("Invitar con términos", "Invite with terms"), s: E2("La invitación lleva el turno y el pago. La persona los ve antes de aceptar.", "The invitation carries the shift and the pay. The person sees them before accepting."), onBack: a.volver ?? noop },
    { type: "group", k: E2("LA PERSONA", "THE PERSON"), first: true },
    { type: "field", k: E2("NOMBRE", "NAME"), val: a.nombre, onChange: a.setNombre ?? noop, ph: E2("Ej. Luis Ortega", "e.g. Luis Ortega") }, { type: "field", k: E2("TELÉFONO", "PHONE"), val: a.tel, onChange: a.setTel ?? noop, ph: "(570) 555-0123", im: "tel", help: E2("Le llega un código por mensaje.", "They get a code by text message.") },
    { type: "group", k: E2("LOS TÉRMINOS", "THE TERMS") },
    { type: "field", k: E2("TURNO", "SHIFT"), val: f.turno, onChange: (v) => a.set?.({ turno: v }), ph: E2("Ej. Viernes y sábado, 5 a 10 PM", "e.g. Friday and Saturday, 5 to 10 PM"), max: 80, count: `${f.turno.length}/80` },
    { type: "field", k: E2("PAGO POR ENTREGA", "PAY PER DELIVERY"), val: f.pago, onChange: (v) => a.set?.({ pago: v.replace(/[^\d.]/g, "") }), pre: "$", im: "decimal", help: E2("De $0 a $100. Lo pagas tú, fuera de la app. La propina es 100 % del repartidor.", "From $0 to $100. You pay it, outside the app. The tip is 100% the driver's.") },
    { type: "chips", k: E2("CADA CUÁNTO SE LE PAGA", "HOW OFTEN THEY ARE PAID"), items: (Object.keys(P) as Periodo[]).map((p) => ({ l: P[p], v: f.periodo === p ? "selected" : "filter", onClick: () => a.set?.({ periodo: p }) })) },
    { type: "note", tone: "info", icon: "info", t: E2("Si la persona los rechaza o no responde, puedes proponer otros. Cambiarlos reemplaza la propuesta anterior.", "If the person declines or does not reply, you can propose others. Changing them replaces the earlier proposal.") }];
  if (a.error) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(a.error.es, a.error.en) });
  B.push({ type: "acts", items: [{ l: a.enviando ? E2("Enviando…", "Sending…") : E2("Enviar invitación", "Send invitation"), v: "primary", off: f.turno.trim().length < 2 || !(pago >= 0 && pago <= 100) || !f.pago || !a.nombre.trim() || a.tel.replace(/\D/g, "").length < 10 || !!a.enviando, onClick: a.enviar ?? noop }] });
  return B;
}
export function bloquesRepartidorDetalle(a: { E2: Tr; r: RepFila; f: TerminosForm; error?: { es: string; en: string } | null; confirmaQuitar?: boolean; set?: (p: Partial<TerminosForm>) => void; volver?: Fn; proponer?: Fn; quitar?: Fn; confirmar?: Fn; no?: Fn }): Bloque[] {
  const { E2, r, f } = a, P = PERIODOS(E2), t = r.terminos;
  const B: Bloque[] = [{ type: "head", eye: E2("REPARTIDOR", "DRIVER"), t: r.nombre, s: [r.vehiculo, r.tel].filter(Boolean).join(" · ") || "—", onBack: a.volver ?? noop }];
  if (t) B.push({ type: "group", k: E2("TÉRMINOS ACTUALES", "CURRENT TERMS"), first: true }, { type: "kv", items: [{ k: E2("TURNO", "SHIFT"), v: t.turno }, { k: E2("PAGO POR ENTREGA", "PAY PER DELIVERY"), v: usd(t.pagoCents) }, { k: E2("SE PAGA", "PAID"), v: P[t.periodo] }, { k: E2("ESTADO", "STATUS"), v: t.estado === "vigente" ? E2("Vigentes", "In force") : t.estado === "propuesta" ? E2("Esperando respuesta", "Waiting for reply") : t.estado === "rechazada" ? E2("Rechazados", "Declined") : E2("Terminados", "Ended") }] });
  B.push({ type: "group", k: E2("CAMBIAR LOS TÉRMINOS", "CHANGE THE TERMS"), first: !t },
    { type: "field", k: E2("TURNO", "SHIFT"), val: f.turno, onChange: (v) => a.set?.({ turno: v }), max: 80, count: `${f.turno.length}/80` },
    { type: "field", k: E2("PAGO POR ENTREGA", "PAY PER DELIVERY"), val: f.pago, onChange: (v) => a.set?.({ pago: v.replace(/[^\d.]/g, "") }), pre: "$", im: "decimal" },
    { type: "chips", items: (Object.keys(P) as Periodo[]).map((p) => ({ l: P[p], v: f.periodo === p ? "selected" : "filter", onClick: () => a.set?.({ periodo: p }) })) });
  if (a.error) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(a.error.es, a.error.en) });
  B.push({ type: "acts", items: [{ l: E2("Proponer los nuevos", "Propose the new terms"), v: "primary", onClick: a.proponer ?? noop }] });
  if (a.confirmaQuitar) B.push({ type: "note", tone: "warn", icon: "warning", t: E2("Lo que tenía asignado y no entregó vuelve a «sin repartidor» para que se lo des a otro. Ya no podrá entrar con su código.", "What was assigned and not delivered goes back to “no driver” so you can give it to someone else. They can no longer sign in with their code.") },
    { type: "acts", items: [{ l: E2("Sí, quitarlo", "Yes, remove"), v: "danger", onClick: a.confirmar ?? noop }, { l: E2("No", "No"), v: "secondary", onClick: a.no ?? noop }] });
  else B.push({ type: "acts", items: [{ l: E2("Quitar del equipo", "Remove from the team"), v: "secondary", onClick: a.quitar ?? noop }] });
  return B;
}

/* ════════ Entrega › Si no hay repartidor ════════ */
export type SinRepFondo = "independent" | "wait";
export function bloquesSinRepartidor(a: { E2: Tr; fondo: SinRepFondo; costo?: { entrega: number; millas: number; ejemplo: number }; interruptor: boolean; set?: (f: SinRepFondo) => void; volver?: Fn }): Bloque[] {
  const { E2 } = a, B: Bloque[] = [{ type: "head", eye: E2("ENTREGA", "DELIVERY"), t: E2("Si no hay repartidor", "If there is no driver"), s: E2("Qué pasa con un pedido de delivery cuando ninguno de tu equipo está en línea.", "What happens to a delivery order when none of your team is online."), onBack: a.volver }];
  if (!a.interruptor) B.push({ type: "note", tone: "info", icon: "clock", t: E2("Los repartidores independientes todavía no están encendidos en tu ciudad. Mientras tanto el pedido espera a tu equipo.", "Independent drivers are not turned on in your city yet. For now the order waits for your team.") });
  B.push({ type: "group", k: E2("ELIGE", "CHOOSE"), first: true }, { type: "rows", items: [
    { key: "independent", icon: "truck", t: E2("Mandarlo a independientes", "Send it to independent drivers"), s: E2("Un repartidor independiente de To'Latino lo recoge. El cliente paga el cargo de delivery de la tarifa.", "An independent To'Latino driver picks it up. The customer pays the delivery charge from the rate."), chev: false, onClick: () => a.set?.("independent"), tgOn: a.fondo === "independent", onTg: () => a.set?.("independent") },
    { key: "wait", icon: "clock", t: E2("Esperar a mi equipo", "Wait for my team"), s: E2("El pedido queda esperando hasta que uno de tus repartidores se conecte, o lo entregas tú.", "The order waits until one of your drivers connects, or you deliver it yourself."), chev: false, onClick: () => a.set?.("wait"), tgOn: a.fondo === "wait", onTg: () => a.set?.("wait") }] });
  if (a.fondo === "independent") B.push(...(a.costo ? [{ type: "group", k: E2("LO QUE CUESTA", "WHAT IT COSTS") } as Bloque, { type: "kv", items: [{ k: E2("ENTREGA BASE", "BASE DELIVERY"), v: usd(a.costo.entrega) }, { k: E2("CADA MILLA EXTRA", "EACH EXTRA MILE"), v: usd(a.costo.millas) }, { k: E2("UN VIAJE DE 2 MI, POR EJEMPLO", "A 2 MI TRIP, FOR EXAMPLE"), v: usd(a.costo.ejemplo) }] } as Bloque] : [{ type: "note", tone: "info", icon: "info", t: E2("El cargo es el de la tarifa de tu ciudad; lo ves en el precio de cada viaje.", "The charge is your city's rate; you see it in each trip's price.") } as Bloque]),
    { type: "note", tone: "info", icon: "info", t: E2("Solo se cobra cuando alguien lo toma. Si nadie lo toma, no se cobra nada y el pedido vuelve a ti.", "It is charged only when someone takes it. If no one does, nothing is charged and the order comes back to you.") });
  return B;
}

/* ════════ Pedidos: «Mandar a independientes», la búsqueda y «Nadie lo tomó» ════════ */
export type BusquedaPedido = { numero: string; cliente: string; resumen: string; fase: "sin" | "buscando" | "tomado" | "nadie"; minutos?: number; maxMin?: number; repartidor?: string; costoCents: number };
export function bloquesPedidoIndep(a: { E2: Tr; p: BusquedaPedido; confirmaCancelar?: boolean; volver?: Fn; mandar?: Fn; entregoYo?: Fn; aRecoger?: Fn; cancelar?: Fn; confirmar?: Fn; no?: Fn; reintentar?: Fn }): Bloque[] {
  const { E2, p } = a, B: Bloque[] = [{ type: "head", eye: E2(`PEDIDO · ${p.numero}`, `ORDER · ${p.numero}`), t: p.cliente, s: p.resumen, onBack: a.volver ?? noop }];
  if (p.fase === "sin") B.push({ type: "note", tone: "warn", icon: "truck", t: E2("Ninguno de tu equipo está en línea.", "None of your team is online.") },
    { type: "kv", items: [{ k: E2("CARGO DE DELIVERY", "DELIVERY CHARGE"), v: usd(p.costoCents) }, { k: E2("SE COBRA", "CHARGED"), v: E2("Solo si alguien lo toma", "Only if someone takes it") }] },
    { type: "acts", items: [{ l: E2("Mandar a independientes", "Send to independent drivers"), v: "primary", icon: "truck", onClick: a.mandar ?? noop }, { l: E2("Lo entrego yo", "I'll deliver it"), v: "secondary", onClick: a.entregoYo ?? noop }] });
  if (p.fase === "buscando") B.push({ type: "note", tone: "info", icon: "clock", t: E2(`Buscando un repartidor independiente · ${p.minutos} de ${p.maxMin} min`, `Finding an independent driver · ${p.minutos} of ${p.maxMin} min`) },
    { type: "timeline", items: [{ t: E2("Pedido listo para entregar", "Order ready for delivery") }, { t: E2("Oferta enviada a los repartidores cercanos", "Offer sent to nearby drivers"), now: true }, { t: E2("Un repartidor lo toma", "A driver takes it"), future: true }] });
  if (p.fase === "tomado") B.push({ type: "note", tone: "ok", icon: "check", t: E2(`${p.repartidor} lo tomó. Va en camino a tu local.`, `${p.repartidor} took it. On the way to your place.`) }, { type: "kv", items: [{ k: E2("REPARTIDOR", "DRIVER"), v: p.repartidor ?? "—" }, { k: E2("CARGO DE DELIVERY", "DELIVERY CHARGE"), v: usd(p.costoCents) }] });
  if (p.fase === "nadie") {
    B.push({ type: "note", tone: "danger", icon: "warning", t: E2("Nadie lo tomó. No se te cobró nada.", "No one took it. You were not charged.") },
      { type: "group", k: E2("QUÉ QUIERES HACER", "WHAT DO YOU WANT TO DO"), first: true }, { type: "rows", items: [
        { icon: "truck", t: E2("Lo entrego yo", "I'll deliver it"), s: E2("Lo llevas tú o alguien de tu equipo.", "You or someone on your team takes it."), chev: true, onClick: a.entregoYo ?? noop },
        { icon: "store", t: E2("Cambiarlo a recoger", "Change it to pickup"), s: E2("El cliente lo recoge en tu local. Se le avisa.", "The customer picks it up at your place. They are told."), chev: true, onClick: a.aRecoger ?? noop },
        { icon: "close", t: E2("Cancelar el pedido", "Cancel the order"), s: E2("Se le devuelve todo al cliente.", "The customer is refunded in full."), chev: true, onClick: a.cancelar ?? noop },
        { icon: "clock", t: E2("Volver a buscar", "Search again"), s: E2("Se ofrece otra vez a los independientes cercanos. Hay un tope de veces.", "It is offered again to nearby independent drivers. There is a limit on tries."), chev: true, onClick: a.reintentar ?? noop }] });
    if (a.confirmaCancelar) B.push({ type: "note", tone: "warn", icon: "warning", t: E2("Se cancela el pedido y se le devuelve todo al cliente, con la propina.", "The order is cancelled and the customer is refunded in full, tip included.") },
      { type: "acts", items: [{ l: E2("Sí, cancelar y devolver todo", "Yes, cancel and refund in full"), v: "danger", onClick: a.confirmar ?? noop }, { l: E2("No, volver", "No, go back"), v: "secondary", onClick: a.no ?? noop }] });
  }
  return B;
}

/* ════════ Cobros: lo que costaron los independientes ════════ */
export type CostoIndep = { periodo: string; entregas: number; totalCents: number; filas: { numero: string; cuando: string; tipo: string; cents: number; estado: "cobrado" | "liberado" | "devuelto" }[] };
export function bloquesCobrosIndep(a: { E2: Tr; c: CostoIndep; volver?: Fn; abrir?: (n: string) => void }): Bloque[] {
  const { E2, c } = a, EST: Record<string, [string, string]> = { cobrado: [E2("COBRADO", "CHARGED"), "neutral"], liberado: [E2("NO SE COBRÓ", "NOT CHARGED"), "signal"], devuelto: [E2("DEVUELTO", "REFUNDED"), "signal"] };
  return [{ type: "head", eye: E2("COBROS", "PAYOUTS"), t: E2("Repartidores independientes", "Independent drivers"), s: E2("Lo que te costaron los viajes que tomó un independiente: pedidos y envíos.", "What trips taken by an independent driver cost you: orders and shipments."), onBack: a.volver },
    { type: "kpis", items: [{ k: c.periodo.toUpperCase(), v: usd(c.totalCents), s: E2("lo que costaron", "what they cost") }, { k: E2("VIAJES", "TRIPS"), v: String(c.entregas), s: E2("tomados por independientes", "taken by independents") }] },
    { type: "group", k: E2("DETALLE", "DETAIL") },
    c.filas.length ? { type: "rows", items: c.filas.map((f): Fila => ({ key: f.numero, icon: f.tipo === "pedido" ? "bag" : "truck", t: `${f.tipo === "pedido" ? E2("Pedido", "Order") : E2("Envío", "Shipment")} · ${f.numero}`, s: f.cuando, m: f.estado === "cobrado" ? usd(f.cents) : "—", tag: EST[f.estado]![0], tone: EST[f.estado]![1], chev: true, onClick: () => a.abrir?.(f.numero) })) }
      : { type: "empty", icon: "wallet", t: E2("Todavía no hay viajes", "No trips yet"), s: E2("Cuando un independiente tome un pedido o un envío tuyo, aparece aquí.", "When an independent driver takes one of your orders or shipments, it appears here.") },
    { type: "note", tone: "info", icon: "info", t: E2("Solo se cobra el viaje que alguien tomó. Si nadie lo toma, no se cobra, y si se cancela se devuelve completo. La propina es 100 % del repartidor.", "Only a trip someone took is charged. If no one takes it, nothing is charged, and a cancelled one is refunded in full. The tip is 100% the driver's.") }];
}
