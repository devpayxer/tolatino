"use client";
/* 9j · Super Admin › Sistema › Flags (prototipo secSys «flags»; lib/sistema/flags.ts): cada interruptor con su estado, su alcance y quién lo cambió.
   Los que tienen su pantalla llevan ahí; los demás se encienden o apagan aquí con motivo; los «por ciudad o porcentaje» (scopable) se acotan con el
   editor. Compuesto con PanelBloques y ConfirmarMotivo (patrón 2ao). ES/EN por el idioma del admin. */
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Alcance, CiudadFlag, FlagAdm } from "@/lib/sistema/flags";
import { flagGuardar } from "./acciones-sistema";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { PestanasSistema } from "./sistema/Pestanas";
import { cuandoL, par, selectorIdioma, type L } from "./TextosComun";
import { enteroDe, leerEntero, malEscrito, tecleo, cajaCantidad } from "@/lib/dinero-comun";

/* 9w-p1 · El grupo «Repartidor independiente, Envíos y Mandao»: los interruptores reparto.* con su nombre en ES/EN (el `note` de la base es de una sola lengua). Cada uno se
   enciende por ciudad (por eso se abren con el editor); todos nacen apagados. */
const REPARTO = (E2: (a: string, b: string) => string): Record<string, { t: string; n: string }> => ({
  "reparto.independientes": { t: E2("Repartidores independientes", "Independent drivers"), n: E2("El alta del independiente: documentos, antecedentes y banco.", "The independent sign-up: documents, background check and bank.") },
  "repartidor.dinero": { t: E2("Dinero del independiente", "Independent driver money"), n: E2("Cuentas de pago, cobro por tramo y pago del lunes del independiente.", "Payment accounts, per-leg charges and the Monday payout for independent drivers.") },
  "reparto.envios": { t: E2("Envíos de los negocios", "Business shipments"), n: E2("Llevar, recoger e ida y vuelta desde el panel.", "Deliver, pick up and round trips from the dashboard.") },
  "reparto.mandao": { t: E2("Mandao", "Mandao"), n: E2("Mandar algo de persona a persona.", "Send something person to person.") },
  "reparto.chat_cliente": { t: E2("Chat del cliente con su repartidor", "Customer chat with their driver"), n: E2("El cliente le escribe a su repartidor, con la entrega activa.", "The customer writes to their driver while the delivery is active.") },
  "reparto.llamada_oculta": { t: E2("Llamada con número oculto", "Hidden-number call"), n: E2("Llamar al repartidor o a la otra persona sin ver su número.", "Call the driver or the other person without seeing their number.") },
  "repartidor.cobrar_ahora": { t: E2("Cobrar ahora del independiente", "Independent «Cash out now»"), n: E2("El pago al momento del repartidor independiente, con su cargo.", "The independent driver's instant payout, with its fee.") },
});
/* 9al-7 · El grupo «Alcohol» (plan alcohol §7.6): alcohol.* por ciudad, todos apagados de fábrica. Mientras el candado de producción esté puesto (§4.5,
   motivo 1) encenderlos no vende nada en producción; aquí solo se nombran en ES/EN y se agrupan. */
const ALCOHOL = (E2: (a: string, b: string) => string): Record<string, { t: string; n: string }> => ({
  "alcohol.venta": { t: E2("Venta de alcohol", "Alcohol sales"), n: E2("Recoger en el local, con licencia vigente y la edad declarada.", "Pickup at the store, with a current license and declared age.") },
  "alcohol.entrega": { t: E2("Entrega de alcohol", "Alcohol delivery"), n: E2("Llevar alcohol a domicilio, con identificación en la puerta.", "Deliver alcohol, with ID checked at the door.") },
  "alcohol.noche": { t: E2("Vida nocturna con alcohol", "Nightlife with alcohol"), n: E2("Bebidas de bares y discotecas, siempre consumo en el local.", "Drinks from bars and clubs, always consumed on site.") },
  "alcohol.drive": { t: E2("Alcohol por DoorDash Drive", "Alcohol through DoorDash Drive"), n: E2("Solo con la adenda de alcohol, el permiso del Super Admin y el consentimiento del cliente.", "Only with the alcohol addendum, Super Admin approval and customer consent.") },
});
/* P-1 · Los interruptores de Tiendas con su nombre en ES/EN. */
const TIENDAS = (E2: (a: string, b: string) => string): Record<string, { t: string; n: string }> => ({
  "tiendas.pago_recoger": { t: E2("Pagar en línea lo que se recoge", "Pay online for pickup"), n: E2("Las tiendas pueden cobrar con tarjeta los apartados que se recogen; se cobra al entregar.", "Stores can charge pickup holds by card; charged at handover.") },
});
/* Ig-7 · El aviso de velorio, con su nombre y qué pasa al apagarlo. */
const IGLESIAS = (E2: (a: string, b: string) => string): Record<string, { t: string; n: string }> => ({
  "iglesias_velorio": { t: E2("Avisos de velorio", "Funeral notices"), n: E2("Funerarias con licencia e iglesias verificadas. Apagado, ninguno se publica ni se ve; quitar, cerrar y borrar siguen.", "Licensed funeral homes and verified churches. Off, none is posted or shown; removing, closing and deleting keep working.") },
});
/* A-2 · El interruptor del panel en vivo, con su nombre y qué pasa al apagarlo (el `note` de la base es de una sola lengua). */
const PANEL = (E2: (a: string, b: string) => string): Record<string, { t: string; n: string }> => ({
  "panel.en_vivo": { t: E2("Panel en vivo y con sonido", "Live dashboard with sound"), n: E2("Apagado, el panel del negocio vuelve a actualizarse solo al recargar y no suena.", "Off, the business dashboard only updates on reload again and stays silent.") },
  "panel.limpio": { t: E2("Panel nuevo del negocio", "New business dashboard"), n: E2("Encendido, todos los negocios ven el menú, el Inicio y los Pedidos nuevos. Apagado, el panel de siempre.", "On, every business sees the new menu, Home and Orders. Off, the usual dashboard.") },
  "cliente.limpio": { t: E2("App nueva del cliente", "New customer app"), n: E2("Encendido, todos ven el marco, Inicio, Negocios, las listas, Buscar, el mapa y la ciudad nuevos. Apagado, la app de siempre.", "On, everyone sees the new frame, Home, Businesses, lists, Search, map and city. Off, the usual app.") },
});
/* ADM-35 · La descripción de los demás interruptores (`note` nace en las migraciones, solo en español): lista cerrada, por su clave. */
const NOTAS = (E2: (a: string, b: string) => string): Record<string, string> => ({
  "compa.use.neighbor": E2("El Compa · vecinos", "El Compa · neighbors"),
  "compa.use.owner": E2("El Compa · panel del negocio", "El Compa · business dashboard"),
  "compa.use.auto_reply": E2("El Compa · respuestas automáticas", "El Compa · automatic replies"),
  "compa.use.copilot": E2("El Compa · copiloto del equipo", "El Compa · team copilot"),
  "compa.channel.app": E2("El Compa · app y web", "El Compa · app and web"),
  "compa.channel.whatsapp": E2("El Compa · WhatsApp", "El Compa · WhatsApp"),
  "compa.channel.sms": E2("El Compa · SMS", "El Compa · SMS"),
  "app.cascara.cliente": E2("App To'Latino", "To'Latino app"),
  "app.cascara.negocio": E2("App To'Latino Negocios", "To'Latino Business app"),
  "app.cascara.delivery": E2("App To'Latino Repartidor", "To'Latino Driver app"),
  "app.cascara.checkin": E2("App To'Latino Puerta", "To'Latino Door app"),
  "push.webpush": E2("Push · Web Push (VAPID)", "Push · Web Push (VAPID)"),
  "push.apns": E2("Push · Apple (APNs)", "Push · Apple (APNs)"),
  "push.fcm": E2("Push · Android (FCM)", "Push · Android (FCM)"),
  "app.reportar": E2("Apps · «Reportar un problema» (apagado: Soporte de siempre)", "Apps · “Report a problem” (off: the usual Support)"),
  "app.errores": E2("Apps · recibir errores y cierres (apagado: se descartan)", "Apps · receive errors and crashes (off: they are discarded)"),
  "app.ubicacion_vivo": E2("Apps · ubicación en vivo del repartidor durante la entrega (apagado: no se guarda ni se ve)", "Apps · driver live location during the delivery (off: not saved or shown)"),
  "app.wallet.apple": E2("Apps · el boleto en Apple Wallet (apagado: no se emiten pases nuevos; los emitidos siguen recibiendo cambios)", "Apps · tickets in Apple Wallet (off: no new passes are issued; issued ones keep getting updates)"),
  "app.wallet.google": E2("Apps · el boleto en Google Wallet (apagado: no se emiten pases nuevos; los emitidos siguen recibiendo cambios)", "Apps · tickets in Google Wallet (off: no new passes are issued; issued ones keep getting updates)"),
  "cuenta.llaves": E2("Cuenta · entrar con Face ID o huella (llaves de acceso). Apagado: no se ofrecen ni entran; el código por SMS sigue igual", "Account · sign in with Face ID or fingerprint (passkeys). Off: not offered or accepted; the SMS code works as before"),
  "app.tiendas.tuberia": E2("Apps · la tubería de las tiendas entrega llaves y recibe builds del CI (apagado: no entrega nada)", "Apps · the store pipeline hands out keys and receives CI builds (off: hands out nothing)"),
  "app.tiendas.publico": E2("Apps · envíos a revisión pública y lanzamientos en las tiendas: SOLO en la Fase 9, con el OK del fundador", "Apps · public store review submissions and releases: ONLY in Phase 9, with the founder’s OK"),
  "app.revision.cuentas": E2("Apps · las cuentas de revisión de Apple y Google entran con su código fijo (apagado: no entran). En producción, Fase 9.", "Apps · Apple and Google review accounts sign in with their fixed code (off: they cannot). In production, Phase 9."),
  "web.pie_todas": E2("El pie de la web (Términos, Privacidad, Ayuda…) también bajo el Inicio, la ficha y Buscar", "The web footer (Terms, Privacy, Help…) also under Home, business pages and Search"),
  "reporte.diario": E2("El reporte diario al fundador a las 7:30 AM de Hazleton (correo y push a los Admins)", "The daily report to the founder at 7:30 AM Hazleton time (email and push to Admins)"),
  "growth.landing": E2("La landing de acceso anticipado en «/» (se enciende en producción con el OK-1, 9t)", "The early access landing at “/” (turned on in production with OK-1, 9t)"),
  "panel.vistas_unicas": E2("Las vistas del panel del negocio sin repetidos (una persona, una vez por día). Apagado hasta que el fundador apruebe las capturas nuevas.", "Business dashboard views without repeats (one person, once a day). Off until the founder approves the new screenshots."),
  "app.vitals": E2("Web Vitals de teléfonos reales (LCP, INP, CLS): solo cifras por día y ruta, sin personas. Apagado: la puerta /api/vitales no guarda nada.", "Web Vitals from real phones (LCP, INP, CLS): only daily figures per route, no people. Off: /api/vitales saves nothing."),
  "productos.encargos": E2("Encargos con fecha (pasteles, tamales, grabados): se retiene al enviar y se cobra todo cuando el negocio acepta. Por ciudad. Apagarlo solo deja de ofrecerlo; los encargos vivos siguen su curso.", "Made-to-order with a date (cakes, tamales, engravings): held on sending and charged in full when the business accepts. By city. Turning it off only stops offering it; live orders run their course."),
  "comida.proxima_apertura": E2("Comida: pedir para otro día con el local cerrado, si el negocio lo enciende. Se retiene al enviar y se cobra cuando acepta. Por ciudad. Apagarlo solo deja de ofrecerlo; los pedidos vivos siguen su curso.", "Food: order for another day while the business is closed, if the business turns it on. Held on sending and charged when they accept. By city. Turning it off only stops offering it; live orders run their course."),
  "comida.pastel_medida": E2("Comida: pasteles a la medida. El cliente pide precio, el negocio lo pone y se cobra al aprobarlo. Por ciudad. Apagarlo deja de ofrecerlo: los precios ya puestos no se pueden pagar mientras esté apagado y los pedidos pagados se entregan.", "Food: custom cakes. The customer asks for a price, the business sets it and it is charged on approval. By city. Turning it off stops offering them: prices already set can't be paid while it is off, and paid orders are fulfilled."),
  "comida.camion": E2("Comida: paradas de camiones y ambulantes. El negocio publica dónde va a estar; la gente pide, paga y recoge en esa parada. Por ciudad. Apagarlo: no se publican paradas ni entran pedidos nuevos; lo pagado se entrega.", "Food: truck and street vendor stops. The business publishes where it will be; people order, pay and pick up at that stop. By city. Turning it off: no new stops or orders; what’s paid is delivered."),
  "comida.camion_irse": E2("Comida: un camión puede irse antes de su hora con pedidos por recoger. Se le devuelve todo a quien todavía no le toca o lleva menos de 30 minutos tarde. Por ciudad. Apagado, con pedidos por recoger espera a la hora publicada.", "Food: a truck can leave before its time with orders still to pick up. Anyone whose time hasn’t come, or who is less than 30 minutes late, is fully refunded. By city. Off: with orders left it waits until the published time."),
  "comida.semana": E2("Comida: comida por semana. El cliente se apunta, escoge sus platos y se cobra cada semana antes de que la cocina cocine. Por ciudad. Apagarlo: nadie nuevo se apunta y en el corte no se cobra; lo pagado se entrega.", "Food: weekly meals. Customers sign up, pick their meals and are charged each week before the kitchen cooks. By city. Turning it off: no one new signs up and nothing is charged at the cutoff; what’s paid is delivered."),
  "comida.catering": E2("Comida: catering. El cliente pide una propuesta, paga el depósito y el resto se cobra solo antes del evento. Por ciudad. Apagarlo deja de recibir solicitudes; lo confirmado sigue su curso.", "Food: catering. The customer asks for a proposal, pays the deposit, and the balance is charged automatically before the event. Per city. Off stops new requests; confirmed events continue."),
  "comida.chef": E2("Comida: chef para un evento, con propuesta, depósito y resto en la app. Por ciudad. Apagarlo deja de recibir solicitudes; lo confirmado sigue su curso.", "Food: chef for an event, with proposal, deposit and balance in the app. Per city. Off stops new requests; confirmed events continue."),
  "comida.barra": E2("Comida: barra sin alcohol, jugos y café para un evento. Por ciudad. Apagarlo deja de recibir solicitudes; lo confirmado sigue su curso.", "Food: alcohol-free bar, juices and coffee for an event. Per city. Off stops new requests; confirmed events continue."),
  "comida.camion_evento": E2("Comida: contratar un camión para un evento. Por ciudad. Apagarlo deja de recibir solicitudes; lo confirmado sigue su curso.", "Food: book a food truck for an event. Per city. Off stops new requests; confirmed events continue."),
  "comida.fogon": E2("Comida: ventas con día, cantidad y cierre (Fogón). Se cobra al pedir. Por ciudad. Apagarlo solo deja de ofrecerlo; los pedidos pagados se entregan, y se puede cancelar una venta en Negocios 360°.", "Food: sales with a date, a quantity and a deadline (Fogón). Charged when ordering. Per city. Turning it off only stops offering it; paid orders are handed over, and a sale can be cancelled in Business 360°."),
  "operaciones.partes_vivas": E2("Un negocio que ya no está publicado o se quedó sin dueño, y una cuenta en borrado, no empiezan ni aceptan operaciones nuevas. Lo ya aceptado sigue.", "A business that is no longer published or lost its owner, and an account being deleted, cannot start or accept new transactions. What was already accepted goes on."),
  "reparto.drive": E2("DoorDash Drive de respaldo: el pedido que el equipo del negocio no puede llevar lo lleva DoorDash. Apagado de fábrica; por ciudad.", "DoorDash Drive as backup: DoorDash takes the order the business’s team cannot. Off by default; by city."),
  "reparto.drive_sin_cocinas_casa": E2("Encendido en una ciudad: DoorDash Drive NO lleva cocinas de casa. Apagado (de fábrica): las llevan como a los demás.", "On in a city: DoorDash Drive does NOT carry home kitchens. Off (default): carried like the rest."),
});
export function SistemaFlags({ flags, ciudades, l, editar }: { flags: FlagAdm[]; ciudades: CiudadFlag[]; l: L; editar: boolean }) {
  const { E2 } = par(l), cuando = cuandoL(l), router = useRouter(), w = useAncho(), desk = w >= 1024;
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const [sel, setSel] = useState<FlagAdm | null>(null);
  const [on, setOn] = useState(true), [scope, setScope] = useState<Alcance>("all"), [cities, setCities] = useState<string[]>([]), [pct, setPct] = useState("10");
  const nombre = (id: string) => ciudades.find((c) => c.id === id)?.name ?? id;
  const alcance = (f: Pick<FlagAdm, "scope" | "cities" | "percent">) => f.scope === "all" ? E2("Todas las ciudades", "All cities")
    : f.scope === "city" ? f.cities.map(nombre).join(", ") : `${f.percent} %${f.cities.length ? ` ${E2("en", "in")} ${f.cities.map(nombre).join(", ")}` : ` ${E2("de todas las ciudades", "of all cities")}`}`;
  const hecho = (m: string) => { setToast(m); setConf(null); setSel(null); refrescar(router); };
  const guardar = (f: FlagAdm, c: { enabled: boolean; scope: Alcance; cities: string[]; percent: number }, titulo: string) => setConf({
    titulo, cta: E2("Guardar", "Save"), sub: E2("Aplica al momento en todos los procesos. Queda en la auditoría con tu motivo.", "Applies right away in every process. It goes in the audit log with your reason."),
    plantillas: [E2("Prueba con pocas personas antes de abrirlo a todos.", "Test with a few people before opening it to everyone."), E2("Se apaga mientras se arregla un problema.", "Turned off while a problem is fixed.")],
    nota: "interna", hacer: async (m) => { const r = await flagGuardar(f.key, c.enabled, c.scope, c.cities, c.percent, m); return r.ok ? { ok: true, mensaje: E2(r.msg.es, r.msg.en) } : { ok: false, mensaje: E2(r.msg.es, r.msg.en) }; },
  });
  const cab: Bloque[] = [
    { type: "head", eye: E2("SUPER ADMIN · SISTEMA", "SUPER ADMIN · SYSTEM"), t: E2("Flags", "Flags"), h1: desk ? 26 : 22,
      s: E2("Los interruptores de la plataforma: qué está encendido, dónde y para cuántos. Cada cambio pide motivo y queda en la auditoría.", "The platform switches: what is on, where and for how many. Every change asks for a reason and goes in the audit log.") },
    selectorIdioma(l, router),
  ];
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => hecho(r.mensaje ?? E2("Listo.", "Done."))} />
      <Toast t={toast} desk={desk} />
    </div>);
  if (sel) {
    const B: Bloque[] = [
      { type: "head", eye: E2("SISTEMA · FLAGS", "SYSTEM · FLAGS"), t: sel.key, s: NOTAS(E2)[sel.key] ?? sel.note ?? undefined, onBack: () => setSel(null), h1: desk ? 26 : 22 },
      { type: "chips", k: E2("INTERRUPTOR", "SWITCH"), items: [{ l: E2("Encendido", "On"), v: on ? "selected" : "filter", onClick: () => setOn(true) }, { l: E2("Apagado", "Off"), v: !on ? "selected" : "filter", onClick: () => setOn(false) }] },
      { type: "chips", k: E2("ALCANCE", "SCOPE"), items: ([["all", E2("Todas las ciudades", "All cities")], ["city", E2("Por ciudad", "By city")], ["percent", E2("Por porcentaje", "By percentage")]] as [Alcance, string][])
        .map(([k, t]) => ({ l: t, v: scope === k ? "selected" : "filter", onClick: () => setScope(k) })) },
    ];
    if (scope !== "all") B.push({ type: "chips", k: scope === "city" ? E2("CIUDADES", "CITIES") : E2("CIUDADES (NINGUNA = TODAS)", "CITIES (NONE = ALL)"),
      items: ciudades.map((c) => ({ l: c.name, v: cities.includes(c.id) ? "selected" : "filter", onClick: () => setCities((x) => (x.includes(c.id) ? x.filter((y) => y !== c.id) : [...x, c.id])) })) });
    if (scope === "percent") B.push(cajaCantidad(E2, { k: E2("PORCENTAJE DE PERSONAS (1 A 99)", "PERCENTAGE OF PEOPLE (1 TO 99)"), val: pct, decimales: 0, cero: false, suf: "%", min: 1, max: 99, help: E2("La misma persona cae siempre del mismo lado: subir de 10 a 20 % suma personas, nunca cambia a las que ya lo tenían.", "The same person always lands on the same side: going from 10 to 20% adds people, it never changes those who already had it."), onChange: (v) => setPct(v) }));
    B.push({ type: "note", tone: "info", icon: "info", t: E2(`Ahora: ${sel.enabled ? "encendido" : "apagado"} · ${alcance(sel)}.`, `Now: ${sel.enabled ? "on" : "off"} · ${alcance(sel)}.`) },
      { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "action", off: (scope === "city" && !cities.length) || (scope === "percent" && !(enteroDe(pct) >= 1 && enteroDe(pct) <= 99)),
        onClick: () => guardar(sel, { enabled: on, scope, cities: scope === "all" ? [] : cities, percent: scope === "percent" ? enteroDe(pct) : enteroDe(pct, 0) || 0 }, E2(`Cambiar ${sel.key}`, `Change ${sel.key}`)) }] });
    return <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}><PanelBloques bloques={B} /><Toast t={toast} desk={desk} /></div>;
  }
  const RP = { ...REPARTO(E2), ...ALCOHOL(E2) }, reparto = flags.filter((f) => REPARTO(E2)[f.key]), alcohol = flags.filter((f) => f.key.startsWith("alcohol."));
  const NOM = { ...RP, ...TIENDAS(E2), ...IGLESIAS(E2), ...PANEL(E2) }, NT = NOTAS(E2);
  const grupos = [reparto, alcohol, flags.filter((f) => !RP[f.key] && !f.key.startsWith("alcohol."))].filter((g) => g.length);
  const abrir = (f: FlagAdm) => { setSel(f); setOn(f.enabled); setScope(f.scope); setCities(f.cities); setPct(String(f.scope === "percent" ? f.percent : 10)); };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PanelBloques bloques={cab} h1={desk ? 26 : 22} />
      <PestanasSistema on="flags" l={l} />
      <PanelBloques bloques={[
        { type: "note", tone: "info", icon: "info", t: E2("Los que tienen su pantalla (El Compa, las apps, Push, las fichas, el pie de la web) se cambian ahí. Por ciudad o por porcentaje solo los que el código lee persona por persona.", "Those with their own screen (El Compa, the apps, Push, the listings, the web footer) are changed there. By city or percentage only those the code reads person by person.") },
        ...grupos.map((g) => ({ type: "rows" as const, k: g === reparto ? E2("REPARTIDOR INDEPENDIENTE, ENVÍOS Y MANDAO", "INDEPENDENT DRIVERS, SHIPMENTS AND MANDAO") : g === alcohol ? E2("ALCOHOL · APAGADO EN PRODUCCIÓN HASTA QUITAR EL CANDADO", "ALCOHOL · OFF IN PRODUCTION UNTIL THE LOCK IS REMOVED") : E2(`${g.length} INTERRUPTORES`, `${g.length} FLAGS`), cols: desk ? "repeat(auto-fill,minmax(360px,1fr))" : undefined, items: g.map((f) => ({
          key: f.key, icon: "bolt", t: NOM[f.key] ? `${NOM[f.key]!.t} · ${f.key}` : f.key,
          s: f.segundaEtapa ? `${NOM[f.key] ? NOM[f.key]!.n + " · " : ""}${E2("Segunda etapa: no se enciende mientras el reparto esté en la etapa 1 (repartidor del negocio y DoorDash Drive). Lo cambia una migración con la decisión del fundador.", "Second stage: it cannot be turned on while delivery is in stage 1 (the business's own driver and DoorDash Drive). A migration changes it, on the founder's decision.")}` : `${NOM[f.key] ? NOM[f.key]!.n : NT[f.key] ?? f.note ?? ""}${NOM[f.key] || f.note ? " · " : ""}${f.duenio ? `${E2("Se cambia en", "Changed in")} ${E2(f.duenio.t.es, f.duenio.t.en)}` : alcance(f)}${f.por ? ` · ${f.por} · ${cuando(f.at)}` : ""}`,
          tag: f.segundaEtapa ? E2("SEGUNDA ETAPA", "SECOND STAGE") : !f.enabled ? E2("APAGADO", "OFF") : f.scope === "all" ? E2("ENCENDIDO", "ON") : f.scope === "city" ? E2("POR CIUDAD", "BY CITY") : `${f.percent} %`,
          tone: !f.enabled ? "neutral" : f.scope === "all" ? "signal" : "action",
          dim: f.segundaEtapa || undefined,
          tgOn: f.duenio || f.scopable || f.segundaEtapa ? undefined : f.enabled,
          onTg: editar && !f.duenio && !f.scopable && !f.segundaEtapa ? () => { setSel(f); guardar(f, { enabled: !f.enabled, scope: "all", cities: [], percent: 100 }, f.enabled ? E2(`Apagar ${f.key}`, `Turn off ${f.key}`) : E2(`Encender ${f.key}`, `Turn on ${f.key}`)); } : undefined,
          chev: !!f.duenio || (editar && f.scopable && !f.segundaEtapa),
          onClick: f.duenio ? () => router.push(f.duenio!.href) : editar && f.scopable && !f.segundaEtapa ? () => abrir(f) : undefined,
        })) })),
      ]} />
      <Toast t={toast} desk={desk} />
    </div>);
}
