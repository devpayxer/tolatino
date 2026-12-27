import { franjaRepTexto } from "@/lib/pedido-tarde-comun";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { OfertaRep, OfertaTramo } from "@/lib/repartidor-ofertas";
import type { LugarVisto } from "@/lib/reparto-envios";
import type { Turno, Viaje } from "./turno";
import { usd as money } from "@/lib/dinero-comun";

/* 9w-7 · Las pantallas del turno del repartidor (R-001, Main.dc.html 1a–2f), como bloques del sistema (PanelBloques): funciones puras de lo que el
   servidor dio y de los toques de la persona. Ninguna cuenta dinero ni decide nada: el pago, las millas y los segundos vienen del servidor; los pasos
   los dice la base (9w-4). Una pieza del diseño sin equivalente en el sistema (el mapa de fondo, el anillo de la cuenta regresiva, el teclado grande)
   no se inventa: queda en LAUNCH → 9w-10. */
type Tr = (a: string, b: string) => string;
type Fn = () => void;

/* ════════ La oferta ════════
   TODA oferta (la de un viaje —Envío, Mandao— y la de un pedido del negocio) se pinta con bloquesOferta y dice, ANTES de aceptar, cuánto paga, las millas y la zona
   (guardián ofertaDiceCuantoPaga). El pago de un viaje independiente es el de la cotización; el de un fijo, lo acordado con su negocio. */
export type OfertaVista = {
  id: string; clase: "viaje" | "pedido"; eye: string; pago: string; millas: string; zona: string; recoges: string; llevas: string; tags: string[]; seg: number; aTodos: boolean;
};
const mi = (n: number | null) => (n == null ? "—" : `${Number(n).toFixed(1)} mi`);
const TAM = (E2: Tr): Record<string, string> => ({ envelope: E2("Sobre", "Envelope"), bag: E2("Bolsa", "Bag"), box: E2("Caja", "Box"), large: E2("Grande", "Large") });
const MARCA = (E2: Tr): Record<string, string> => ({ hanger: E2("En gancho", "On a hanger"), fragile: E2("Frágil", "Fragile"), no_fold: E2("No doblar", "Do not fold"), signature: E2("Pide firma", "Needs signature") });
export function ofertaDeViaje(o: OfertaTramo, E2: Tr): OfertaVista {
  const t = TAM(E2), m = MARCA(E2);
  const pago = o.pago.cents != null ? money(o.pago.cents) : E2("Lo acordado con tu negocio", "What you agreed with your business");
  return { id: o.id, clase: "viaje", aTodos: o.aTodos, seg: o.seg, pago, millas: mi(o.millas), zona: `${o.recogida ?? "—"} → ${o.entrega ?? "—"}`,
    eye: `${o.servicio === "mandao" ? "MANDAO" : E2("ENVÍO", "DELIVERY")}${o.vuelta.de === 2 ? ` · ${E2("IDA Y VUELTA", "ROUND TRIP")} ${o.vuelta.seq} ${E2("DE", "OF")} 2` : ""}`,
    recoges: o.recogida ?? "—", llevas: o.entrega ?? "—", tags: [o.que, t[o.tamano] ?? o.tamano, ...o.marcas.map((x) => m[x] ?? x)].filter(Boolean) };
}
export function ofertaDePedido(o: OfertaRep, E2: Tr): OfertaVista {
  const acordado = o.acordado;
  const base = acordado != null ? money(acordado) : E2("Lo acordado con tu negocio", "What you agreed with your business");
  return { id: o.id, clase: "pedido", aTodos: false, seg: o.seg, pago: o.propina ? `${base} + ${money(o.propina)} ${E2("de propina", "tip")}` : base, millas: mi(o.mi), zona: o.calle ?? "—",
    eye: `${o.negocio.nombre.toUpperCase()} · ${o.mercado ? E2("MERCADO", "MARKET") : E2("PEDIDO", "ORDER")}`, recoges: o.negocio.direccion ?? o.negocio.nombre, llevas: o.calle ?? "—",
    tags: [...(o.encargo ? [`${o.encargo.pedido ? E2("Pedido", "Order") : E2("Encargo", "Special order")} · ${E2(franjaRepTexto(o.encargo).es, franjaRepTexto(o.encargo).en)}`] : []), `${o.items} ${o.items === 1 ? E2("artículo", "item") : E2("artículos", "items")}`, o.efectivo != null ? E2(`Cobrar ${money(o.efectivo)}`, `Collect ${money(o.efectivo)}`) : E2("Pagado", "Paid")] };
}
export function bloquesOferta(a: { E2: Tr; o: OfertaVista; quedan: number; pend: boolean; rechazando: boolean; motivo: string; motivos: [string, string][];
  aceptar: Fn; pedirRechazo: Fn; rechazar: Fn; cancelarRechazo: Fn; elegirMotivo: (k: string) => void }): Bloque[] {
  const { E2, o } = a, B: Bloque[] = [];
  B.push({ type: "head", eye: o.eye, t: E2("Nuevo pedido", "New order"), s: o.aTodos ? E2("Se lo ofrecemos a varios: el primero que acepta se lo lleva.", "We offered it to several drivers: the first to accept gets it.") : E2("Te lo ofrecemos a ti.", "We offered it to you.") });
  B.push({ type: "note", tone: a.quedan <= 10 ? "warn" : "info", icon: "clock", t: a.quedan > 0 ? E2(`Quedan ${a.quedan} s para aceptar`, `${a.quedan} s left to accept`) : E2("La oferta venció", "The offer expired") });
  // Lo que importa antes de aceptar: cuánto pagan, cuántas millas y por dónde (la calle, sin número ni nombres).
  B.push({ type: "kpis", cols: "repeat(2,minmax(0,1fr))", items: [{ k: E2("GANAS", "YOU EARN"), v: o.pago, bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: E2("MILLAS", "MILES"), v: o.millas }] });
  B.push({ type: "kv", items: [...(o.zona !== o.llevas ? [{ k: E2("ZONA", "AREA"), v: o.zona }] : []), { k: E2("RECOGES EN", "PICK UP AT"), v: o.recoges }, { k: E2("LLEVAS A", "DELIVER TO"), v: o.llevas }] });
  if (o.tags.length) B.push({ type: "chips", k: E2("LO QUE LLEVAS", "WHAT YOU CARRY"), items: o.tags.map((l) => ({ l, v: "filter" })) });
  if (!a.rechazando) {
    B.push({ type: "acts", items: [{ l: E2("Aceptar", "Accept"), v: "primary", icon: "check", off: a.pend || a.quedan === 0, onClick: a.aceptar }, { l: E2("Rechazar", "Decline"), v: "secondary", off: a.pend, onClick: a.pedirRechazo }] });
  } else {
    B.push({ type: "group", k: E2("¿POR QUÉ LA RECHAZAS? · OPCIONAL", "WHY ARE YOU DECLINING? · OPTIONAL") });
    B.push({ type: "chips", items: a.motivos.map(([k, l]) => ({ l, v: a.motivo === k ? "selected" : "filter", onClick: () => a.elegirMotivo(k) })) });
    B.push({ type: "acts", items: [{ l: E2("Rechazar", "Decline"), v: "primary", off: a.pend, onClick: a.rechazar }, { l: E2("Volver", "Back"), v: "secondary", onClick: a.cancelarRechazo }] });
    B.push({ type: "note", tone: "ink", icon: "shield", t: E2("Rechazar no te castiga: solo no se te vuelve a ofrecer ese viaje.", "Declining does not penalize you: that trip just is not offered to you again.") });
  }
  return B;
}
export const MOTIVOS_RECHAZO = (E2: Tr): [string, string][] => [["lejos", E2("Muy lejos", "Too far")], ["pago", E2("No me conviene el pago", "The pay doesn't work for me")], ["ahora", E2("Ahora no puedo", "I can't right now")], ["otro", E2("Otra razón", "Another reason")]];

/* ════════ Desconectado · Buscando (1a, 1b) ════════ */
export function bloquesTurno(a: { E2: Tr; t: Turno; nombre: string; pend: boolean; hoy: { entregas: number; propinas: number }; sinUbic: string | null;
  conectar: Fn; desconectar: Fn; fuente: (id: string, on: boolean) => void; ocupadas: Record<string, true>; unirme: Fn }): Bloque[] {
  const { E2, t } = a, B: Bloque[] = [];
  const fnom = (f: Turno["fuentes"][number]) => (f.kind === "independent" ? "To'Latino" : f.nombre ?? "—");
  const fsub = (f: Turno["fuentes"][number]) => (f.kind === "independent" ? (f.puede ? E2("Pedidos independientes", "Independent orders") : f.estado === "paused" ? E2("En pausa: revisa tus documentos en Perfil", "Paused: check your documents in Profile") : f.estado === "suspended" ? E2("Tu cuenta de independiente está suspendida", "Your independent account is suspended") : E2("Tus papeles siguen en revisión", "Your paperwork is still in review")) : E2("Tu equipo", "Your team"));
  const on = t.enLinea, hay = t.fuentes.some((f) => f.receiving && f.puede);
  B.push({ type: "head", eye: "TO'LATINO REPARTIDOR", t: on ? E2("Buscando pedidos", "Looking for orders") : E2("Desconectado", "Offline"),
    s: on ? E2("Te avisamos en cuanto llegue uno. Deja la app abierta.", "We tell you as soon as one arrives. Keep the app open.") : E2("Elige de dónde recibir pedidos y conéctate.", "Choose where to receive orders from and go online.") });
  if (t.suspendido) B.push({ type: "note", tone: "danger", icon: "lock", t: E2("Tu cuenta de repartidor está suspendida: no puedes conectarte ni recibir ofertas. Te mandamos el motivo y hasta cuándo.", "Your driver account is suspended: you cannot go online or get offers. We sent you the reason and until when.") });
  if (on && a.sinUbic) B.push({ type: "note", tone: "warn", icon: "pin", t: E2("Sin tu ubicación no te llegan pedidos de To'Latino. Actívala en los ajustes del teléfono.", "Without your location you do not get To'Latino orders. Turn it on in the phone settings.") });
  if (!t.fuentes.length) B.push({ type: "note", tone: "ink", icon: "info", t: E2("Todavía no recibes pedidos de ningún lugar. Entra a un negocio con un código o termina tu alta en Cuenta.", "You do not receive orders from anywhere yet. Join a business with a code or finish your sign-up in Account.") });
  else B.push({ type: "rows", k: `${E2("RECIBIR PEDIDOS DE", "RECEIVE ORDERS FROM")} · ${t.fuentes.filter((f) => f.receiving && f.puede).length}/${t.fuentes.length}`,
    items: t.fuentes.map((f): Fila => ({ key: f.id, icon: f.kind === "independent" ? "truck" : "store", t: fnom(f), s: fsub(f), tgOn: f.receiving && f.puede, tgBusy: !!a.ocupadas[f.id], onTg: () => { if (!a.ocupadas[f.id]) a.fuente(f.id, !(f.receiving && f.puede)); }, lock: !f.puede })) });
  B.push({ type: "rows", items: [{ icon: "users", t: E2("Unirme a un negocio con un código", "Join a business with a code"), chev: true, onClick: a.unirme }] });
  if (on) {
    B.push({ type: "acts", items: [{ l: E2("Desconectarme", "Go offline"), v: "secondary", off: a.pend, onClick: a.desconectar }] });
  } else {
    B.push({ type: "acts", items: [{ l: E2("Conectarme", "Go online"), v: "primary", icon: "truck", off: a.pend || !hay || t.suspendido, onClick: a.conectar }] });
    if (!hay && !t.suspendido && t.fuentes.length) B.push({ type: "note", tone: "ink", icon: "info", t: E2("Prende al menos un lugar de donde recibir pedidos.", "Turn on at least one place to receive orders from.") });
  }
  return B;
}

/* ════════ El viaje (2a–2f) ════════ */
const lugar = (l: LugarVisto, E2: Tr) => {
  const c = l.completa;
  const dir = c ? [c.calle, c.apto, c.zip].filter(Boolean).join(", ") : l.calle ?? "—";
  return { nombre: l.nombre ?? (l.quien === "negocio" ? E2("El negocio", "The business") : l.quien === "tu" ? E2("Quien pide", "Who requested it") : E2("La otra persona", "The other person")), dir, notas: c?.notas ?? null, nav: dir };
};
export type PasoViaje = "at_pickup" | "picked_up" | "at_dropoff" | "delivered" | "returning" | "returned";
export type ArgsViaje = {
  E2: Tr; v: Viaje; err: string; pend: boolean; enCola: boolean; rechazado: string | null; reintentar: Fn; check: boolean; setCheck: (b: boolean) => void; fotoId: string | null; subiendo: boolean; tomarFoto: Fn;
  codigo: string; setCodigo: (c: string) => void; soltando: boolean; motivo: string; setMotivo: (m: string) => void; pedirSoltar: Fn; cancelarSoltar: Fn; soltar: Fn;
  paso: (a: PasoViaje) => void; navegar: (dir: string) => void; problema: Fn; terminar: Fn; seguir: Fn;
  // 9w-12i1 · Escribir (frase fija) o llamar desde el viaje, y «Nadie en el origen». La frase elegida y los toques; lo demás lo decide la base.
  frase: string | null; setFrase: (k: string | null) => void; escribir: Fn; llamar: (a: string) => void; nadieOrigen: Fn;
  // 9w-12o1 (B8) · El PIN del último «Llamar» (del servidor): To'Latino lo pide si el número con el que marcas no viene verificado.
  pinLlamada: string | null;
  // 9w-12k3 (B-2) · «No puedo recogerlo»: el motivo (el mismo campo que «Soltar»), pedirlo, volver y mandarlo.
  negando: boolean; pedirNegar: Fn; cancelarNegar: Fn; negar: Fn;
};
/* 9w-12i1 · Las frases fijas del viaje (las mismas del servidor, lib/repartidor-tramo.ts › FRASES_TRAMO y FRASES_DEL_PASO) y a quién se llama. */
const FRASES_VIAJE = (E2: Tr): Record<string, string> => ({ afuera: E2("Llegué, estoy afuera.", "I'm here, I'm outside."), puerta: E2("Estoy en la puerta, ¿me abres?", "I'm at the door, can you open?"),
  direccion: E2("No encuentro la dirección.", "I can't find the address."), cinco: E2("Llego en unos 5 minutos.", "About 5 minutes out."), nadie: E2("Nadie abre. Espero unos minutos.", "No one is answering. I'll wait a few minutes.") });
const FRASES_PASO: Partial<Record<string, string[]>> = { at_pickup: ["afuera", "puerta", "direccion"], picked_up: ["cinco", "direccion"], at_dropoff: ["afuera", "puerta", "nadie", "direccion"], returning: ["cinco", "afuera", "nadie"] };
const LLAMAR_A = (E2: Tr): Record<string, string> => ({ requester: E2("Llamar a quien lo pidió", "Call the requester"), business: E2("Llamar al negocio", "Call the business"),
  counterpart: E2("Llamar a la otra persona", "Call the other person"), origin: E2("Llamar a quien lo entrega", "Call the sender") });
export function bloquesViaje(a: ArgsViaje): Bloque[] {
  const { E2, v } = a, B: Bloque[] = [];
  const rec = lugar(v.recogida, E2), ent = lugar(v.entrega, E2);
  const ida = v.vuelta.de === 2 ? ` · ${E2("IDA Y VUELTA", "ROUND TRIP")} ${v.vuelta.seq} ${E2("DE", "OF")} 2` : "";
  const eye = `${v.servicio === "mandao" ? "MANDAO" : E2("ENVÍO", "DELIVERY")} ${v.numero}${ida}`;
  const pasoSigue = (l: string, icon: string, off: boolean, f: Fn) => B.push({ type: "acts", items: [{ l, v: "primary", icon, off: a.pend || a.enCola || off, onClick: f }] });
  // 9w-12j4 · Un «Llegué» guardado sin señal que se envió ya lejos del lugar: la base lo rechazó y NO se descartó; aquí está lo que dijo, en palabras, y «Reintentar» lo
  // manda otra vez desde donde estás (la base vuelve a mirar la distancia). Los pasos siguen cerrados hasta que se reintente.
  const sinCola = () => {
    if (a.rechazado) {
      B.push({ type: "note", tone: "warn", icon: "warning", t: a.rechazado });
      B.push({ type: "acts", items: [{ l: E2("Reintentar «Llegué» desde aquí", "Retry «I'm here» from here"), v: "primary", icon: "pin", off: a.pend, onClick: a.reintentar }] });
      return;
    }
    if (a.enCola) B.push({ type: "note", tone: "warn", icon: "wifi", t: E2("Tu último paso espera señal para enviarse. Se envía solo.", "Your last step is waiting for signal. It sends on its own.") }); };
  const probl = () => B.push({ type: "acts", items: [{ l: E2("Problema", "Problem"), v: "secondary", icon: "warning", onClick: a.problema }] });
  const err = () => { if (a.err) B.push({ type: "note", tone: "danger", icon: "warning", t: a.err }); };
  const TAMt = TAM(E2), MAR = MARCA(E2);
  const fotoPaso = (lista: boolean, tLista: string, tFalta: string): Fila => ({ icon: "image", t: lista ? tLista : tFalta,
    s: E2("Solo la ven quien pidió, el negocio y To'Latino.", "Only the requester, the business and To'Latino see it."), tag: lista ? E2("LISTA", "READY") : undefined, tone: "signal", chev: false, compact: true,
    acts: lista ? undefined : [{ l: a.subiendo ? E2("Subiendo…", "Uploading…") : E2("Tomar foto", "Take photo"), v: "primary", icon: "image", off: a.subiendo || a.pend, onClick: a.tomarFoto }] });
  const queLleva = (): Fila => ({ icon: "bag", t: v.que, s: [TAMt[v.tamano] ?? v.tamano, ...v.marcas.map((m) => MAR[m] ?? m)].join(" · "), chev: false, compact: true });
  // 9w-12c · «Detalle para el repartidor» que escribió quien pidió el Mandao (solo llega con el tramo suyo y en curso: tramoDelRepartidor).
  const nota = (): Fila[] => (v.nota ? [{ icon: "info", t: E2("Detalle de quien lo pide", "Note from the requester"), s: `“${v.nota}”`, chev: false, compact: true }] : []);
  // 9w-12i1 · Escribirle (una frase fija, le llega en la app a quien pidió o al negocio) o llamarle con número oculto. Cada uno queda como intento de contacto.
  const contactar = () => {
    const frases = FRASES_PASO[v.estado] ?? [], FR = FRASES_VIAJE(E2), LL = LLAMAR_A(E2);
    if (!frases.length) return;
    B.push({ type: "group", k: `${E2("ESCRÍBELE O LLÁMALE", "MESSAGE OR CALL")} · ${v.servicio === "mandao" ? E2("LE LLEGA A QUIEN LO PIDIÓ", "THE REQUESTER GETS IT") : E2("LE LLEGA AL NEGOCIO", "THE BUSINESS GETS IT")}` });
    B.push({ type: "chips", items: frases.map((k) => ({ l: FR[k] ?? k, v: a.frase === k ? "selected" : "filter", onClick: () => a.setFrase(a.frase === k ? null : k) })) });
    const acts: { l: string; v: string; icon: string; off?: boolean; onClick: Fn }[] = [];
    if (a.frase) acts.push({ l: E2("Enviar", "Send"), v: "primary", icon: "chat", off: a.pend || v.contacto.quedan === 0, onClick: a.escribir });
    for (const p of v.contacto.llamar) acts.push({ l: LL[p] ?? E2("Llamar", "Call"), v: "secondary", icon: "phone", off: a.pend, onClick: () => a.llamar(p) });
    if (acts.length) B.push({ type: "acts", items: acts });
    if (a.pinLlamada && v.contacto.llamar.length) B.push({ type: "note", tone: "ink", icon: "phone", t: E2(`PIN de esta llamada: ${a.pinLlamada}. Márcalo si te lo piden al llamar.`, `PIN for this call: ${a.pinLlamada}. Enter it if you're asked when calling.`) });
    if (v.contacto.quedan === 0) B.push({ type: "note", tone: "warn", icon: "chat", t: E2("Ya mandaste los mensajes de este viaje. Llama o usa «Problema».", "You already sent this trip's messages. Call or use \"Problem\".") });
  };
  // «Soltar este viaje» (antes de recoger: aceptado o ya en el lugar, 9w-12m2): el mismo formulario con su motivo y el mismo servidor (soltarTramo).
  const formSoltar = () => {
    B.push({ type: "group", k: E2("¿POR QUÉ LO SUELTAS? · LO VE SOPORTE", "WHY ARE YOU RELEASING IT? · SUPPORT SEES IT") });
    B.push({ type: "field", k: E2("TU MOTIVO", "YOUR REASON"), val: a.motivo, area: true, rows: 2, max: 120, count: `${a.motivo.length}/120`, onChange: (m: string) => a.setMotivo(m.slice(0, 120)) });
    B.push({ type: "acts", items: [{ l: E2("Soltar el viaje", "Release the trip"), v: "primary", off: a.pend || a.motivo.trim().length < 3, onClick: a.soltar }, { l: E2("Volver", "Back"), v: "secondary", onClick: a.cancelarSoltar }] });
    B.push({ type: "note", tone: "ink", icon: "info", t: E2("Solo se suelta antes de recoger. Se lo ofrecemos a otra persona y no se te vuelve a ofrecer.", "You can only release it before picking up. We offer it to someone else and it is not offered to you again.") });
  };
  if (v.estado === "accepted") {
    B.push({ type: "head", eye: `1 · ${E2("RECOGER", "PICK UP")} · ${eye}`, t: rec.nombre, s: rec.dir });
    B.push({ type: "rows", items: [{ icon: "pin", t: rec.dir, s: rec.notas ? `“${rec.notas}”` : undefined, chev: false, compact: true, acts: [{ l: E2("Navegar", "Navigate"), v: "secondary", icon: "pin", onClick: () => a.navegar(rec.nav) }] }, queLleva(), ...nota()] });
    err(); sinCola();
    pasoSigue(E2("Llegué al lugar", "I'm here"), "pin", false, () => a.paso("at_pickup"));
    if (!a.soltando) B.push({ type: "acts", items: [{ l: E2("Soltar este viaje", "Release this trip"), v: "secondary", onClick: a.pedirSoltar }] });
    else formSoltar();
  } else if (v.estado === "at_pickup") {
    const lista = !!a.fotoId || v.pruebas.includes("recogida");
    B.push({ type: "head", eye: `1 · ${E2("RECOGER", "PICK UP")} · ${eye}`, t: E2("Revisa lo que llevas", "Check what you carry"), s: rec.nombre });
    B.push({ type: "rows", k: E2("LO QUE LLEVAS", "WHAT YOU CARRY"), items: [{ ...queLleva(), sel: { on: a.check, onClick: () => a.setCheck(!a.check) } }, ...nota()] });
    // La foto de un paso es UNA (la que queda de evidencia): ya tomada, no se ofrece otra (A5, 9w-7b).
    B.push({ type: "rows", items: [fotoPaso(lista, E2("Foto de la recogida lista", "Pickup photo ready"), E2("Foto de lo que recoges", "Photo of what you pick up"))] });
    contactar();
    err(); sinCola();
    pasoSigue(E2("Recogí", "Picked up"), "check", !a.check || !lista, () => a.paso("picked_up"));
    // 9w-12k3 (B-2, plan §3.8) · Algo prohibido o abierto: se niega a recogerlo, con su motivo. El envío se cancela, no se cobra y soporte lo revisa.
    // 9w-12m2 · En la vuelta no hay «No puedo recogerlo» (la ida ya se entregó y se cobró): «Problema» lo decide soporte, y lo dice esta nota.
    if (v.vuelta.seq !== 1 && !a.soltando) B.push({ type: "note", tone: "ink", icon: "info", t: E2("Esto es la vuelta: la ida ya se entregó y se cobró. Si no puedes recogerlo, toca «Problema» y soporte decide contigo.", "This is the return trip: the first leg was already delivered and charged. If you can't pick it up, tap \"Problem\" and support decides with you.") });
    if (a.soltando) formSoltar();
    else if (v.vuelta.seq !== 1) { /* la vuelta: «Problema» (revisión Opus de 9w-12k3) */ }
    else if (!a.negando) B.push({ type: "acts", items: [{ l: E2("No puedo recogerlo", "I can't pick it up"), v: "secondary", icon: "warning", off: a.pend, onClick: a.pedirNegar }] });
    else {
      B.push({ type: "group", k: E2("¿POR QUÉ NO LO RECOGES? · LO VE SOPORTE", "WHY CAN'T YOU PICK IT UP? · SUPPORT SEES IT") });
      B.push({ type: "field", k: E2("TU MOTIVO", "YOUR REASON"), val: a.motivo, area: true, rows: 2, max: 120, count: `${a.motivo.length}/120`, onChange: (m: string) => a.setMotivo(m.slice(0, 120)) });
      B.push({ type: "acts", items: [{ l: E2("No lo recojo", "I won't pick it up"), v: "primary", off: a.pend || a.motivo.trim().length < 3, onClick: a.negar }, { l: E2("Volver", "Back"), v: "secondary", onClick: a.cancelarNegar }] });
      B.push({ type: "note", tone: "warn", icon: "info", t: E2("Se cancela el envío y a quien lo pidió no se le cobra. Úsalo con algo prohibido, abierto o que no es lo que dice. Soporte lo revisa contigo.", "The delivery is canceled and the requester is not charged. Use it for something prohibited, opened or not what it says. Support reviews it with you.") });
    }
    if (!a.soltando && !a.negando) B.push({ type: "acts", items: [{ l: E2("Soltar este viaje", "Release this trip"), v: "secondary", onClick: a.pedirSoltar }] });
    probl();
  } else if (v.estado === "picked_up") {
    B.push({ type: "head", eye: `2 · ${E2("ENTREGAR", "DELIVER")} · ${eye}`, t: ent.nombre, s: ent.dir });
    B.push({ type: "rows", items: [{ icon: "pin", t: ent.dir, s: ent.notas ? `“${ent.notas}”` : undefined, chev: false, compact: true, acts: [{ l: E2("Navegar", "Navigate"), v: "secondary", icon: "pin", onClick: () => a.navegar(ent.nav) }] },
      { icon: v.modo === "hand" ? "users" : "home", t: v.modo === "hand" ? E2("En mano, con el código", "In hand, with the code") : E2("Déjalo en la puerta, con foto", "Leave it at the door, with a photo"), chev: false, compact: true }, ...nota()] });
    contactar();
    err(); sinCola();
    pasoSigue(E2("Llegué", "I'm here"), "pin", false, () => a.paso("at_dropoff"));
    probl();
  } else if (v.estado === "at_dropoff") {
    const lista = !!a.fotoId || v.pruebas.includes("puerta");
    B.push({ type: "head", eye: `2 · ${E2("ENTREGAR", "DELIVER")} · ${eye}`, t: v.modo === "hand" ? E2("Entregar en mano", "Hand it over") : E2("Dejar en la puerta", "Leave at the door"), s: ent.dir });
    // COD (QA de Mandao) · El código bloqueado (la base lo dice: v.bloqueo; nunca el código): no se pide otra vez ni se ofrece «Entregado»; se dice qué pasó y
    // qué hacer. 'bloqueado': el equipo puede abrirlo una vez («Problema»; te avisamos al abrirlo). 'agotado': ya se abrió una vez y se volvió a bloquear: de vuelta.
    // Quien recibe y quien pidió ven lo mismo en su pantalla. Guardián codigoBloqueadoSeDice.
    const bloq = v.modo === "hand" ? v.bloqueo : null;
    if (bloq) {
      B.push({ type: "note", tone: "danger", icon: "lock", t: bloq === "agotado"
        ? E2("El código se volvió a bloquear y ya no se puede abrir otra vez. Llévalo de vuelta con «Nadie recibe». Quien recibe y quien lo pidió ya lo ven en su pantalla.", "The code locked again and can't be opened a second time. Take it back with \"No one is there\". The recipient and the requester already see this on their screen.")
        : E2("El código se bloqueó por intentos equivocados. Toca «Problema» para que nuestro equipo lo abra: te avisamos cuando puedas escribirlo otra vez. Quien recibe y quien lo pidió ya lo ven en su pantalla.", "The code locked after wrong tries. Tap \"Problem\" so our team can open it: we let you know when you can enter it again. The recipient and the requester already see this on their screen.") });
    } else if (v.modo === "hand") {
      B.push({ type: "field", k: E2("PÍDELE SU CÓDIGO · 4 NÚMEROS", "ASK FOR THEIR CODE · 4 DIGITS"), val: a.codigo, onChange: (c: string) => a.setCodigo(c.replace(/\D/g, "").slice(0, 4)),
        help: E2("Lo ve quien recibe en su pantalla. Tú nunca lo ves.", "The person receiving sees it on their screen. You never see it.") });
    } else {
      B.push({ type: "rows", items: [fotoPaso(lista, E2("Foto de la puerta lista", "Door photo ready"), E2("Foto de lo que dejas en la puerta", "Photo of what you leave at the door"))] });
    }
    err(); sinCola();
    if (!bloq) pasoSigue(E2("Entregado", "Delivered"), "check", v.modo === "hand" ? a.codigo.length !== 4 : !lista, () => a.paso("delivered"));
    if (bloq) probl();
    contactar();
    // Nadie recibe: después de 5 minutos en la puerta y con un intento de contacto (la base cuenta los dos y los exige, 9w-12i1), se lleva de vuelta al
    // origen (A4, 9w-7b). Sin intento todavía, el botón no se toca y la nota dice qué falta.
    const intento = v.contacto.intentos > 0;
    B.push({ type: "acts", items: [{ l: E2("Nadie recibe: llevarlo de vuelta", "No one is there: take it back"), v: "secondary", icon: "truck", off: a.pend || a.enCola || !intento, onClick: () => a.paso("returning") }] });
    B.push({ type: "note", tone: "ink", icon: "clock", t: intento ? E2("Si nadie recibe, espera 5 minutos en la puerta antes de llevarlo de vuelta.", "If no one is there, wait 5 minutes at the door before taking it back.")
      : E2("Si nadie recibe: escríbele o llámale desde aquí y espera 5 minutos en la puerta. Después puedes llevarlo de vuelta.", "If no one is there: message or call them from here and wait 5 minutes at the door. Then you can take it back.") });
    if (!bloq) probl();
  } else if (v.estado === "returning") {
    const lista = !!a.fotoId || v.pruebas.includes("devuelto");
    B.push({ type: "head", eye: `${E2("VUELTA", "RETURN")} · ${eye}`, t: E2("Llévalo de vuelta", "Take it back"), s: rec.dir });
    B.push({ type: "rows", items: [{ icon: "pin", t: rec.dir, s: rec.nombre, chev: false, compact: true, acts: [{ l: E2("Navegar", "Navigate"), v: "secondary", icon: "pin", onClick: () => a.navegar(rec.nav) }] },
      fotoPaso(lista, E2("Foto de la devolución lista", "Return photo ready"), E2("Foto al devolverlo", "Photo when you return it"))] });
    err(); sinCola();
    pasoSigue(E2("Devuelto", "Returned"), "check", !lista, () => a.paso("returned"));
    contactar();
    // 9w-12i1 · Nadie en el origen (§3.6): con la foto y un intento desde que empezó la vuelta, se deja en la puerta del origen y el equipo lo revisa.
    const intento = v.contacto.intentos > 0;
    B.push({ type: "acts", items: [{ l: E2("Nadie en el origen: dejarlo en la puerta", "No one at the pickup: leave it at the door"), v: "secondary", icon: "home", off: a.pend || a.enCola || !lista || !intento, onClick: a.nadieOrigen }] });
    B.push({ type: "note", tone: "ink", icon: "info", t: E2("Si tampoco hay nadie aquí: toma la foto, escríbele o llámale y déjalo en la puerta. Nuestro equipo lo revisa y le avisa a quien lo pidió.",
      "If no one is here either: take the photo, message or call them and leave it at the door. Our team reviews it and lets the requester know.") });
    probl();
  } else if (v.estado === "delivered" || v.estado === "returned") {
    // Entregado o devuelto (2f): lo que gana este viaje, SOLO si el servidor tiene un monto confirmado (miViaje: al independiente, lo asentado en su libro;
    // al fijo, lo acordado con su negocio). Sin eso, sin cifra: ni «Ganaste» ni la cotización (A2 y revisión de Fable, 9w-7b; guardián viajeSoloDelRepartidor).
    const dev = v.estado === "returned", deTL = v.pago.de === "tolatino";
    const gana = v.pago.cents != null ? money(v.pago.cents) : null;
    B.push({ type: "head", eye: `${dev ? E2("DEVUELTO", "RETURNED") : E2("ENTREGADO", "DELIVERED")} · ${eye}`, t: gana ? E2(`Ganaste ${gana}`, `You earned ${gana}`) : dev ? E2("Devuelto", "Returned") : E2("Entregado", "Delivered"),
      s: dev ? E2("Lo dejaste donde lo recogiste.", "You left it where you picked it up.") : E2("Buen trabajo.", "Nice work.") });
    B.push({ type: "kv", items: [{ k: E2("VIAJE", "TRIP"), v: dev ? E2("Devuelto", "Returned") : E2("Entregado", "Delivered") }, { k: E2("MILLAS", "MILES"), v: mi(v.millas) },
      { k: E2("PAGO DEL VIAJE", "TRIP PAY"), v: gana ?? (deTL ? E2("Por confirmar", "To be confirmed") : E2("Lo acordado con tu negocio", "What you agreed with your business")) }] });
    B.push({ type: "note", tone: "ink", icon: "info", t: deTL ? (gana ? E2("Ya está en tu saldo de Ganancias.", "It is already in your Earnings balance.") : E2("Tu pago del viaje aparece en Ganancias cuando se confirma.", "Your trip pay shows in Earnings once it is confirmed.")) : E2("Tu negocio te paga lo acordado.", "Your business pays you what you agreed.") });
    B.push({ type: "acts", items: [{ l: E2("Terminar", "Finish"), v: "secondary", off: a.pend, onClick: a.terminar }, { l: E2("Seguir conectado", "Stay online"), v: "primary", off: a.pend, onClick: a.seguir }] });
  } else {
    // Cualquier otro estado (buscando, ofrecido, cancelado, sin repartidor) no es un viaje suyo que pintar: miViaje no lo da; si llegara, solo «volver».
    B.push({ type: "head", eye: "TO'LATINO REPARTIDOR", t: E2("Ese viaje ya no está", "That trip is no longer there"), s: E2("Vuelve a tu turno.", "Go back to your shift.") });
    B.push({ type: "acts", items: [{ l: E2("Volver", "Back"), v: "primary", onClick: a.seguir }] });
  }
  return B;
}
