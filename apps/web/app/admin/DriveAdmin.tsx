"use client";
/* 9dd-8 · Super Admin › DoorDash (plan docs/diseno/plan/doordash-drive.md §1.5 y §9). Tres pantallas y un trozo del Negocio 360, todo compuesto con los bloques
   del sistema (PanelBloques, ConfirmarMotivo, Toast): ninguna pieza nueva.
   · DriveCiudad  · Repartidores › DoorDash: conexión con «Probar», los límites de la ciudad (versionados, motivo obligatorio, historial), «DoorDash para
                    cocinas de casa» y los negocios en pausa.
   · DriveVivo    · Transacciones › DoorDash: la operación en vivo (pedidos con Drive por estado; «Cancelar en DoorDash» y «Volver a pedir Dasher»).
   · DriveLibro   · Transacciones › DoorDash › Libro, Recobros, Créditos y Soporte.
   · driveBloques · Negocio 360 › Dinero: lo de Drive de ese negocio y «Pausar DoorDash».
   La pantalla NO calcula dinero ni decide permisos: lo que muestra viene del servidor (lib/drive-admin.ts) y cada acción vuelve a pedir su permiso. */
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { CiudadDrive, DriveNegocio, EstadoVivo, FilaVivo, LibroDrive, TabLibro, VistaDriveCiudad, VivoDrive } from "@/lib/drive-admin";
import type { LimitesDrive } from "@/lib/drive-dinero";
import { llaveProbar } from "./acciones-apps";
import { driveCancelar, driveCocinasCasa, driveLimitesGuardar, drivePausar, driveRecobros, driveVolverAPedir, driveLiberar } from "./acciones-drive";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";
import { usd } from "@/lib/dinero-comun";
import { textoPrueba } from "./IntegracionesProveedores";

type EF = (es: string, en: string) => string;
export const dineroDrive = usd;
const cuando = (iso: string | null, en: boolean) => (iso ? new Intl.DateTimeFormat(en ? "en-US" : "es-US", { timeZone: "America/New_York", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\./g, "") : "—");
const hora = (iso: string | null, en: boolean) => (iso ? new Intl.DateTimeFormat(en ? "en-US" : "es-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "—");

/* Lo que dice cada estado de la entrega de DoorDash y de qué color va. */
const ESTADO = (E2: EF): Record<string, [string, "action" | "signal" | "neutral" | "danger" | "warn"]> => ({
  requesting: [E2("PIDIENDO", "REQUESTING"), "action"], quote: [E2("COTIZADA", "QUOTED"), "action"], quote_rejected: [E2("RECHAZADA", "REJECTED"), "neutral"],
  created: [E2("BUSCANDO DASHER", "FINDING A DASHER"), "action"], confirmed: [E2("DASHER ASIGNADO", "DASHER ASSIGNED"), "action"], enroute_to_pickup: [E2("VA AL NEGOCIO", "GOING TO THE BUSINESS"), "action"],
  arrived_at_pickup: [E2("EN EL NEGOCIO", "AT THE BUSINESS"), "action"], picked_up: [E2("RECOGIDO", "PICKED UP"), "action"], enroute_to_dropoff: [E2("EN CAMINO", "ON THE WAY"), "action"],
  arrived_at_dropoff: [E2("LLEGÓ", "ARRIVED"), "action"], delivered: [E2("ENTREGADA", "DELIVERED"), "signal"], enroute_to_return: [E2("REGRESA", "RETURNING"), "warn"],
  arrived_at_return: [E2("EN LA VUELTA", "AT RETURN"), "warn"], returned: [E2("DEVUELTA", "RETURNED"), "neutral"], cancelled: [E2("CANCELADA", "CANCELED"), "neutral"],
});
/* Por qué una entrega está en soporte (el servidor guarda un código corto; aquí se dice con palabras). */
export function motivoSoporte(E2: EF, r: string | null): string {
  if (!r) return "";
  if (r === "sin_respuesta") return E2("DoorDash no contesta sobre esta entrega desde hace más de 30 minutos: puede tenerla o no, y el pedido no vuelve solo al panel.", "DoorDash has not answered about this delivery for over 30 minutes: it may or may not have it, and the order does not go back to the dashboard by itself.");
  if (r === "otra_cuenta") return E2("Se aceptó con otra cuenta o llave de DoorDash y la de ahora no la encuentra: puede seguir viva en la otra.", "It was accepted with another DoorDash account or key and the current one cannot find it: it may still be live in the other one.");
  if (r.startsWith("huerfana:")) return E2("Se canceló aquí mientras DoorDash la aceptaba y DoorDash no dejó cancelarla: puede entregarla y cobrarla. Hay que cancelarla con su soporte.", "It was canceled here while DoorDash was accepting it and DoorDash would not let it be canceled: it may deliver and charge it. It has to be canceled with their support.");
  if (r.startsWith("cancelar:")) return E2("Se intentó cancelar antes de que la aceptara y DoorDash no contestó que la soltaba: sigue viva allá hasta que lo confirme.", "A cancel was tried before it was accepted and DoorDash did not answer that it released it: it stays live there until it confirms.");
  return E2("DoorDash ya asignó un Dasher: la cancelación solo la hace su soporte.", "DoorDash already assigned a Dasher: only its support can cancel it.");
}
const textoLibro = (E2: EF, k: string) => ({
  fee: E2("Costo de la entrega", "Delivery cost"), tip: E2("Propina al Dasher", "Dasher tip"), cancel_fee: E2("Cargo por cancelar", "Cancellation fee"), return_fee: E2("Cargo por devolver", "Return fee"),
  adjustment: E2("Ajuste", "Adjustment"), credit: E2("Crédito de DoorDash", "DoorDash credit"), absorbed: E2("Lo absorbe To’Latino", "To’Latino absorbs"), invoice_payment: E2("Pago a DoorDash", "Payment to DoorDash"),
} as Record<string, string>)[k] ?? k;
const textoRecobro = (E2: EF, k: string) => ({ reverse: E2("Cobrado al negocio", "Charged to the business"), return: E2("Devuelto al negocio", "Returned to the business"), carry: E2("Deuda del negocio", "Business debt"), carry_settled: E2("Deuda saldada", "Debt settled") } as Record<string, string>)[k] ?? k;

type Pagina = { eye: string; t: string; s: string };
const hojas = (desk: boolean, cm: Bloque[]) => <PanelBloques bloques={cm} h1={desk ? 26 : 22} />;

/* ═════════════ Repartidores › DoorDash (por ciudad) ═════════════ */
export function DriveCiudad({ ciudades, v }: { ciudades: CiudadDrive[]; v: VistaDriveCiudad }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x";
  const [R, setR] = useState<LimitesDrive>(v.limites), [conf, setConf] = useState<Confirmar | null>(null), [revisar, setRevisar] = useState(false), [toast, setToast] = useToast();
  const [prueba, setPrueba] = useState<string | null>(null), [probando, setProbando] = useState(false);
  // 9dd-4: quién puede usar DoorDash en la ciudad (familias del catálogo y subcategorías cerradas), en la MISMA versión que los límites.
  const [K, setK] = useState({ categorias: v.categorias.categorias, bloqueadas: v.categorias.bloqueadas });
  useEffect(() => { setR(v.limites); setK({ categorias: v.categorias.categorias, bloqueadas: v.categorias.bloqueadas }); setRevisar(false); setConf(null); }, [v]);
  const L = v.limites, T = v.techos, ES = ESTADO(E2);
  const campos: { k: keyof LimitesDrive; es: string; en: string; sEs: string; sEn: string; paso: number; f: "$" | "mi" | "min" }[] = [
    { k: "clienteMin", es: "Lo mínimo que paga el cliente", en: "Least the customer pays", sEs: "Con $0 un negocio puede ofrecer la entrega gratis", sEn: "With $0 a business can offer free delivery", paso: 25, f: "$" },
    { k: "topeMax", es: "Lo más que un negocio puede cubrir por pedido", en: "Most a business can cover per order", sEs: "Pasado este tope, el pedido no se manda a DoorDash", sEn: "Above this cap, the order is not sent to DoorDash", paso: 50, f: "$" },
    { k: "pedidoMin", es: "Pedido mínimo para DoorDash", en: "Minimum order for DoorDash", sEs: "Subtotal del pedido; debajo, no se manda", sEn: "Order subtotal; below it, it is not sent", paso: 500, f: "$" },
    { k: "pedidoMax", es: "Pedido máximo para DoorDash", en: "Maximum order for DoorDash", sEs: "Subtotal del pedido; arriba, no se manda", sEn: "Order subtotal; above it, it is not sent", paso: 1000, f: "$" },
    { k: "millasMax", es: "Distancia máxima", en: "Maximum distance", sEs: "Más lejos no se manda", sEn: "Farther than this is not sent", paso: 1, f: "mi" },
    { k: "esperaMin", es: "Minutos que se espera al equipo", en: "Minutes to wait for the team", sEs: "Antes de mandar a DoorDash un pedido que el equipo no tomó", sEn: "Before sending DoorDash an order the team did not take", paso: 1, f: "min" },
  ];
  const fmt = (c: (typeof campos)[number], x: number) => (c.f === "$" ? dineroDrive(x) : c.f === "mi" ? `${x} mi` : `${x} min`);
  const mover = (k: keyof LimitesDrive, paso: number) => setR((r) => { const [a, b] = T[k]; return { ...r, [k]: Math.min(b, Math.max(a, r[k] + paso)) }; });
  const igual = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
  const nombre = (id: string) => { const o = [...v.categorias.opciones, ...v.categorias.subOpciones].find((x) => x.id === id); return o ? E2(o.es, o.en) : id; };
  const lista = (x: string[]) => (x.length ? x.map(nombre).join(", ") : E2("ninguna", "none"));
  const cambioCat = !igual(K.categorias, v.categorias.categorias), cambioSub = !igual(K.bloqueadas, v.categorias.bloqueadas);
  const quitar = (a: string[], id: string) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]);
  const cambios = [...campos.filter((c) => R[c.k] !== L[c.k]), ...(cambioCat ? ["cat"] : []), ...(cambioSub ? ["sub"] : [])];
  const malPedido = R.pedidoMin >= R.pedidoMax;
  const cab: Bloque[] = [
    { type: "head", eye: E2("SUPER ADMIN · REPARTIDORES", "SUPER ADMIN · DRIVERS"), t: "DoorDash", h1: desk ? 26 : 22,
      s: E2("DoorDash Drive es el respaldo cuando el equipo del negocio no puede llevar un pedido. Aquí van los límites de cada ciudad, la conexión y quién queda fuera. Cada cambio pide su motivo y queda en el historial.",
        "DoorDash Drive is the backup when a business's team cannot carry an order. Here are each city's limits, the connection and who is left out. Every change asks for its reason and goes in the history.") },
    { type: "tabs", items: [{ l: E2("Repartidores", "Drivers"), on: false, onClick: () => router.push("/admin/repartidores") }, { l: E2("Incidencias", "Incidents"), on: false, onClick: () => router.push("/admin/repartidores?tab=incid") },
      { l: E2("Tarifas", "Rates"), on: false, onClick: () => router.push("/admin/repartidores/tarifas") }, { l: E2("Lo que no se manda", "What can't be sent"), on: false, onClick: () => router.push("/admin/repartidores/prohibidos") },
      { l: "DoorDash", on: true, onClick: () => router.push("/admin/repartidores/doordash") }] },
    { type: "chips", items: ciudades.map((c) => ({ l: c.abierta ? c.nombre : E2(`${c.nombre} · pronto`, `${c.nombre} · soon`), v: c.id === v.ciudad.id ? "selected" : "filter", onClick: () => router.push(`/admin/repartidores/doordash?ciudad=${c.id}`) })) },
  ];
  const cm = <PanelBloques bloques={[{ type: "head", eye: "DOORDASH", t: v.ciudad.nombre, onBack: () => { setConf(null); setRevisar(false); }, h1: desk ? 26 : 22 }]} />;
  const hecho = (m: string) => { setToast(m); setConf(null); setRevisar(false); refrescar(router); };
  const caja = (...x: React.ReactNode[]) => <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>{x}<Toast t={toast} desk={desk} /></div>;

  if (conf) return caja(cm, <ConfirmarMotivo key="c" c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => hecho(r.mensaje ?? E2("Listo.", "Done."))} />);
  if (revisar) return caja(cm,
    <PanelBloques key="r" bloques={[{ type: "rows", k: E2("LO QUE CAMBIA", "WHAT CHANGES"), items: [...campos.filter((c) => R[c.k] !== L[c.k]).map((c): Fila => ({ key: c.k, t: `${E2(c.es, c.en)} ${fmt(c, L[c.k])} → ${fmt(c, R[c.k])}`, compact: true })),
      ...(cambioCat ? [{ key: "cat", t: `${E2("Pueden usar DoorDash", "Can use DoorDash")}: ${lista(v.categorias.categorias)} → ${lista(K.categorias)}`, compact: true }] : []),
      ...(cambioSub ? [{ key: "sub", t: `${E2("Nunca con DoorDash", "Never with DoorDash")}: ${lista(v.categorias.bloqueadas)} → ${lista(K.bloqueadas)}`, compact: true }] : [])] }]} />,
    <ConfirmarMotivo key="g" desk={desk} onBack={() => setRevisar(false)} onDone={(r) => hecho(r.mensaje ?? E2("Límites guardados", "Limits saved"))} c={{
      titulo: E2(`Guardar los límites de ${v.ciudad.nombre}`, `Save ${v.ciudad.nombre}'s limits`), cta: E2("Guardar", "Save"),
      sub: E2("Es una versión nueva: la anterior se queda en el historial. Rige para los pedidos nuevos; lo que ya se pidió se queda como se vio. Lo que un negocio ya eligió se recorta al usarse si pasa de lo nuevo.",
        "It is a new version: the previous one stays in the history. It applies to new orders; what was already ordered stays as seen. What a business already chose is trimmed on use if it goes over the new limit."),
      plantillas: [E2("DoorDash cambió su tarifa", "DoorDash changed its rate"), E2("Se prueba una ciudad con menos riesgo", "Testing a city with less risk"), E2("Los negocios piden cubrir más", "Businesses ask to cover more")],
      nota: "interna", hacer: (m) => driveLimitesGuardar(v.ciudad.id, R, m, L.id, cambioCat || cambioSub ? K : null) }} />);

  const dr = v.drive, c = v.conexion, p = c.prueba;
  const modoTxt = c.modo === "simulador" ? E2("Simulador (pruebas)", "Simulator (testing)") : c.modo === "drive" ? E2("Conectado con las llaves de este entorno", "Connected with this environment's keys") : E2("Sin llaves: DoorDash no se puede llamar", "No keys: DoorDash cannot be called");
  const probar = async () => {
    setProbando(true);
    const r = await llaveProbar("doordash_developer_id");
    setProbando(false); setPrueba(textoPrueba(E2, r.resultado)); refrescar(router);
  };
  const B: Bloque[] = [
    { type: "group", k: E2("CONEXIÓN", "CONNECTION"), first: true },
    { type: "kv", cols: desk ? 3 : 1, items: [
      { k: E2("ESTADO", "STATE"), v: modoTxt, fg: c.modo === "apagado" ? "var(--tl-danger)" : undefined },
      { k: E2("ÚLTIMA PRUEBA", "LAST TEST"), v: p ? `${p.ok ? E2("Sirvió", "Worked") : E2("Falló", "Failed")} · ${cuando(p.at, en)}` : E2("Nunca", "Never"), fg: p && !p.ok ? "var(--tl-danger)" : undefined },
      { k: E2("NEGOCIOS DADOS DE ALTA", "BUSINESSES SET UP"), v: E2(`${c.negocios.ok} listos · ${c.negocios.pendientes} pendientes · ${c.negocios.fallidos} con error`, `${c.negocios.ok} ready · ${c.negocios.pendientes} pending · ${c.negocios.fallidos} with errors`) },
    ] },
    ...(prueba ? [{ type: "note" as const, tone: "info" as const, icon: "info", t: prueba }] : []),
    ...(!dr ? [{ type: "note" as const, tone: "warn" as const, icon: "info", t: E2(`DoorDash está apagado en ${v.ciudad.nombre} («reparto.drive»): los pedidos siguen como hoy. Se enciende en Sistema › Flags, por ciudad.`, `DoorDash is off in ${v.ciudad.nombre} (“reparto.drive”): orders go on as today. It is turned on in System › Flags, by city.`),
      cta: E2("Ver Flags", "See Flags"), onCta: () => router.push("/admin/sistema/flags") }] : []),
    ...(v.puede.probar ? [{ type: "acts" as const, items: [{ l: probando ? E2("Probando…", "Testing…") : E2("Probar", "Test"), v: "secondary", icon: "bolt", off: probando, onClick: () => void probar() }] }] : []),
    { type: "group", k: E2("LÍMITES DE LA CIUDAD", "CITY LIMITS") },
    { type: "note", tone: "info", icon: "info", t: v.puede.limites ? E2("Cada negocio elige dentro de estos límites en su panel. La base los vuelve a revisar al guardar: ningún negocio puede quedar fuera.", "Each business chooses within these limits in its dashboard. The database checks them again on save: no business can end up outside them.")
      : E2("Tu rol puede ver los límites pero no cambiarlos (hace falta el permiso de dinero y de planes en esta ciudad).", "Your role can see the limits but not change them (the money and plans permissions in this city are needed).") },
    ...campos.map((x): Bloque => ({ type: "step", t: E2(x.es, x.en), s: E2(x.sEs, x.sEn), v: fmt(x, R[x.k]), onM: () => v.puede.limites && mover(x.k, -x.paso), onP: () => v.puede.limites && mover(x.k, x.paso) })),
    ...(malPedido ? [{ type: "note" as const, tone: "danger" as const, icon: "warning", t: E2("El pedido mínimo tiene que ser menor que el máximo.", "The minimum order has to be lower than the maximum.") }] : []),
    ...(v.puede.limites ? [{ type: "acts" as const, items: [{ l: cambios.length ? E2(`Revisar y guardar · ${cambios.length} ${cambios.length === 1 ? "cambio" : "cambios"}`, `Review and save · ${cambios.length} ${cambios.length === 1 ? "change" : "changes"}`) : E2("Sin cambios", "No changes"),
      v: "action", off: !cambios.length || malPedido || !K.categorias.length, onClick: () => setRevisar(true) }, ...(cambios.length ? [{ l: E2("Descartar", "Discard"), v: "secondary", onClick: () => { setR(L); setK({ categorias: v.categorias.categorias, bloqueadas: v.categorias.bloqueadas }); } }] : [])] }] : []),
    { type: "group", k: E2("QUIÉN PUEDE USAR DOORDASH", "WHO CAN USE DOORDASH") },
    { type: "note", tone: "info", icon: "info", t: E2("DoorDash lleva comida y mercado. Un negocio de una familia que no está marcada, o de una subcategoría cerrada, no ve DoorDash: su equipo lleva sus pedidos. Los artículos que DoorDash no lleva (alcohol, tabaco, medicinas…) los marca cada negocio en «Lo que vendes». Se guarda con «Revisar y guardar», con su motivo.",
      "DoorDash carries food and groceries. A business from a family that is not marked, or from a closed subcategory, does not see DoorDash: its team delivers its orders. Items DoorDash does not carry (alcohol, tobacco, medicine…) are marked by each business in “What you sell”. It is saved with “Review and save”, with its reason.") },
    { type: "chips", k: E2("PUEDEN USAR DOORDASH", "CAN USE DOORDASH"), items: v.categorias.opciones.map((o) => ({ l: E2(o.es, o.en), v: K.categorias.includes(o.id) ? "selected" : "filter",
      onClick: () => v.puede.limites && setK((k) => ({ ...k, categorias: quitar(k.categorias, o.id) })) })) },
    { type: "chips", k: E2("NUNCA CON DOORDASH", "NEVER WITH DOORDASH"), items: v.categorias.subOpciones.map((o) => ({ l: E2(o.es, o.en), v: K.bloqueadas.includes(o.id) ? "selected" : "filter",
      onClick: () => v.puede.limites && setK((k) => ({ ...k, bloqueadas: quitar(k.bloqueadas, o.id) })) })) },
    ...(!K.categorias.length ? [{ type: "note" as const, tone: "danger" as const, icon: "warning", t: E2("Marca al menos una familia. Para quitar DoorDash de la ciudad entera se apaga «reparto.drive» en Sistema › Flags.", "Mark at least one family. To turn DoorDash off for the whole city, turn off “reparto.drive” in System › Flags.") }] : []),
    { type: "group", k: E2("COCINAS DE CASA", "HOME KITCHENS") },
    { type: "rows", items: [{ key: "cocinas", icon: "home", t: E2("DoorDash para cocinas de casa", "DoorDash for home kitchens"),
      s: v.cocinasCasa ? E2("Encendido: DoorDash lleva los pedidos de quien cocina en casa, como a los demás.", "On: DoorDash carries orders from people who cook at home, like everyone else.")
        : E2("Apagado: DoorDash no lleva cocinas de casa en esta ciudad; esos pedidos siguen con el repartidor del negocio o van al panel.", "Off: DoorDash does not carry home kitchens in this city; those orders stay with the business's driver or go to the dashboard."),
      tgOn: v.cocinasCasa, onTg: v.puede.cocinas ? () => setConf({
        titulo: v.cocinasCasa ? E2(`Apagar DoorDash para cocinas de casa en ${v.ciudad.nombre}`, `Turn off DoorDash for home kitchens in ${v.ciudad.nombre}`) : E2(`Encender DoorDash para cocinas de casa en ${v.ciudad.nombre}`, `Turn on DoorDash for home kitchens in ${v.ciudad.nombre}`),
        cta: v.cocinasCasa ? E2("Apagar", "Turn off") : E2("Encender", "Turn on"), peligro: v.cocinasCasa,
        sub: v.cocinasCasa ? E2("Las cocinas de casa dejan de usar DoorDash aquí: lo que ya van llevando se termina y lo nuevo sigue con su repartidor o al panel. Las demás ciudades no cambian.", "Home kitchens stop using DoorDash here: what is already on its way finishes and new orders go with their driver or to the dashboard. Other cities do not change.")
          : E2("Las cocinas de casa vuelven a poder usar DoorDash aquí. Las demás ciudades no cambian.", "Home kitchens can use DoorDash here again. Other cities do not change."),
        plantillas: v.cocinasCasa ? [E2("DoorDash no acepta comida hecha en casa", "DoorDash does not accept home-made food"), E2("Lo pidió el abogado", "The lawyer asked for it")] : [E2("DoorDash confirmó que las acepta", "DoorDash confirmed it accepts them")],
        nota: "interna", hacer: (m) => driveCocinasCasa(v.ciudad.id, !v.cocinasCasa, m) }) : undefined }] },
    ...(!v.puede.cocinas ? [{ type: "note" as const, tone: "info" as const, icon: "info", t: E2("Este interruptor lo cambia quien puede editar Sistema en esta ciudad.", "Whoever can edit System in this city changes this switch.") }] : []),
    { type: "group", k: E2("NEGOCIOS EN PAUSA", "PAUSED BUSINESSES") },
    v.pausados.length
      ? { type: "rows", items: v.pausados.map((x): Fila => ({ key: x.negocio, icon: "lock", t: x.nombre, s: `${E2("Desde", "Since")} ${cuando(x.desde, en)} · ${x.quien} · ${x.motivo}`, tag: E2("EN PAUSA", "PAUSED"), tone: "danger", chev: v.puede.pausar,
        onClick: v.puede.pausar ? () => setConf({ titulo: E2(`Reanudar DoorDash para ${x.nombre}`, `Resume DoorDash for ${x.nombre}`), cta: E2("Reanudar", "Resume"), sub: E2("Vuelve a quedar como lo tenía antes de la pausa.", "It goes back to what it had before the pause."),
          plantillas: [E2("Se resolvió lo que motivó la pausa", "What caused the pause was resolved")], nota: "interna", hacer: (m) => drivePausar(x.negocio, false, m) }) : undefined })) }
      : { type: "note", tone: "info", icon: "info", t: E2("Ningún negocio en pausa. Para pausar uno: Negocios › su 360° › Dinero › «Pausar DoorDash».", "No business is paused. To pause one: Businesses › its 360° › Money › “Pause DoorDash”.") },
    { type: "group", k: E2("HISTORIAL DE LÍMITES", "LIMITS HISTORY") },
    v.historial.length
      ? { type: "rows", items: v.historial.map((h, i): Fila => ({ key: h.id, icon: "clock", t: `${cuando(h.cuando, en)} · ${h.quien}`, tag: i === 0 ? E2("VIGENTE", "CURRENT") : undefined, tone: "signal", compact: true,
        s: `${h.motivo} · ${E2("cliente mín.", "customer min.")} ${dineroDrive(h.v.clienteMin)} · ${E2("tope", "cap")} ${dineroDrive(h.v.topeMax)} · ${E2("pedido", "order")} ${dineroDrive(h.v.pedidoMin)}–${dineroDrive(h.v.pedidoMax)} · ${h.v.millasMax} mi · ${h.v.esperaMin} min${h.cat ? ` · ${E2("pueden", "can")}: ${lista(h.cat.categorias)} · ${E2("nunca", "never")}: ${lista(h.cat.bloqueadas)}` : ""}` })) }
      : { type: "note", tone: "info", icon: "info", t: E2("Todavía nadie cambió los límites: rigen los de fábrica ($0 al cliente, tope $15, pedido hasta $300, 10 millas, 3 minutos; DoorDash solo para Comida y Mercados, nunca licorerías, cerveza y vino, tabaquerías ni vape).", "Nobody has changed the limits yet: the defaults apply ($0 to the customer, $15 cap, orders up to $300, 10 miles, 3 minutes; DoorDash only for Food and Markets, never liquor, beer and wine, smoke or vape shops).") },
  ];
  void ES;
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>{hojas(desk, [...cab, ...B])}<Toast t={toast} desk={desk} /></div>;
}

/* ═════════════ Transacciones › DoorDash ═════════════ */
const PESTANAS = (E2: EF, soporte: number): { k: string; l: string; n?: string }[] => [
  { k: "vivo", l: E2("En vivo", "Live") }, { k: "libro", l: E2("Libro", "Ledger") }, { k: "recobros", l: E2("Recobros", "Recoveries") }, { k: "creditos", l: E2("Créditos", "Credits") },
  { k: "soporte", l: E2("En soporte", "In support"), n: soporte ? String(soporte) : undefined },
];
function useIr() {
  const router = useRouter(), path = usePathname(), sp = useSearchParams();
  return (p: Record<string, string | null>) => { const u = new URLSearchParams(sp.toString()); for (const [k, x] of Object.entries(p)) { if (x === null || x === "") u.delete(k); else u.set(k, x); } router.push(`${path}${u.toString() ? `?${u}` : ""}`); };
}
function construirCab({ tab, ciudades, ciudad, soporte, desk, E2, ir }: { tab: string; ciudades: CiudadDrive[]; ciudad: string | null; soporte: number; desk: boolean; E2: EF; ir: (p: Record<string, string | null>) => void }): Bloque[] {
  return [
    { type: "head", eye: E2("SUPER ADMIN · TRANSACCIONES", "SUPER ADMIN · TRANSACTIONS"), t: "DoorDash", h1: desk ? 26 : 22,
      s: E2("Las entregas de respaldo en vivo, lo que se le debe a DoorDash, lo que se recupera de cada negocio y lo que está atorado en soporte.", "Live backup deliveries, what is owed to DoorDash, what is recovered from each business and what is stuck in support.") },
    { type: "tabs", items: PESTANAS(E2, soporte).map((x) => ({ l: x.l, n: x.n, on: x.k === tab, onClick: () => ir({ tab: x.k === "vivo" ? null : x.k, despues: null, estado: null }) })) },
    ...(ciudades.length > 1 ? [{ type: "chips" as const, items: [{ l: E2("Todas", "All"), v: !ciudad ? "selected" : "filter", onClick: () => ir({ ciudad: null, despues: null }) },
      ...ciudades.map((c) => ({ l: c.nombre, v: c.id === ciudad ? "selected" : "filter", onClick: () => ir({ ciudad: c.id, despues: null }) }))] }] : []),
  ];
}

function filaEntrega({ x, en, E2 }: { x: FilaVivo; en: boolean; E2: EF }): Fila {
  const ES = ESTADO(E2), [tag, tono] = ES[x.estado] ?? [x.estado, "neutral" as const];
  return {
    key: x.id, icon: x.soporte ? "warning" : "truck", t: `#${x.numero} · ${x.negocio}`,
    s: [x.dasher ? `${x.dasher}${x.vehiculo ? ` · ${x.vehiculo}` : ""}` : null, x.entrega ? E2(`llega ${hora(x.entrega, en)}`, `arrives ${hora(x.entrega, en)}`) : null,
      x.costo !== null ? dineroDrive(x.costo) : null, x.intento > 1 ? E2(`intento ${x.intento}`, `attempt ${x.intento}`) : null, x.firma ? E2(`firma pendiente de ${x.firma.para}`, `signature pending from ${x.firma.para}`) : null, cuando(x.cambio, en)].filter(Boolean).join(" · "),
    tag: x.soporte ? E2("SOPORTE", "SUPPORT") : tag, tone: x.soporte ? "danger" : tono, chev: true,
  };
}

function construirDetalle({ x, en, E2, desk, setConf, onBack, ir }: { x: FilaVivo; en: boolean; E2: EF; desk: boolean; setConf: (c: Confirmar) => void; onBack: () => void; ir: (ruta: string) => void }): Bloque[] {
  const ES = ESTADO(E2);
  const cancelar = (): Confirmar => ({
    titulo: E2(`Cancelar en DoorDash · #${x.numero}`, `Cancel at DoorDash · #${x.numero}`), cta: E2("Cancelar", "Cancel"), peligro: true,
    sub: E2("DoorDash solo deja cancelar antes de asignar Dasher: después pasa a su soporte y aquí queda en «En soporte». Si cancelas también el pedido, se le devuelve todo al cliente.", "DoorDash only lets you cancel before a Dasher is assigned: after that it goes to its support and stays here under “In support”. If you also cancel the order, the customer is refunded in full."),
    elegir: { label: E2("QUÉ SE CANCELA", "WHAT IS CANCELED"), items: [{ k: "entrega", l: E2("Solo la entrega (el pedido sigue en el panel)", "Only the delivery (the order stays in the dashboard)") }, { k: "pedido", l: E2("La entrega y el pedido (se devuelve al cliente)", "The delivery and the order (the customer is refunded)") }], ini: "entrega" },
    plantillas: [E2("El negocio no puede cumplir el pedido", "The business cannot fulfill the order"), E2("El cliente pidió cancelar", "The customer asked to cancel"), E2("Error nuestro", "Our mistake")],
    nota: "interna", hacer: (m, e) => driveCancelar(x.opId, e === "pedido", m) });
  const volver = (): Confirmar => ({
    titulo: E2(`Volver a pedir Dasher · #${x.numero}`, `Request a Dasher again · #${x.numero}`), cta: E2("Volver a pedir", "Request again"),
    sub: E2("Manda el pedido otra vez a DoorDash con un intento nuevo. El precio que vio el cliente no cambia.", "It sends the order to DoorDash again with a new attempt. The price the customer saw does not change."),
    plantillas: [E2("DoorDash no encontró Dasher", "DoorDash found no Dasher"), E2("Ya se resolvió lo que lo impedía", "What was blocking it is solved")], nota: "interna", hacer: (m) => driveVolverAPedir(x.opId, m) });
  const liberar = (): Confirmar => ({
    titulo: E2(`DoorDash confirmó que no la tiene · #${x.numero}`, `DoorDash confirmed it does not have it · #${x.numero}`), cta: x.firma?.mia ? E2("Firmar y liberar", "Sign and release") : E2("Firmar", "Sign"), peligro: true,
    sub: E2("Solo si DoorDash confirmó, por teléfono o con su soporte, que no tiene esta entrega. Hacen falta dos personas del equipo: tú firmas y nombras a la otra; ella firma con su sesión y te nombra a ti, y entonces se libera. El motivo es de 10 a 200 letras.",
      "Only if DoorDash confirmed, by phone or with its support, that it does not have this delivery. Two team members are needed: you sign and name the other; they sign with their session and name you, and then it is released. The reason is 10 to 200 characters."),
    elegir: { label: E2("LA OTRA FIRMA", "THE OTHER SIGNATURE"), items: x.firmantes.map((f) => ({ k: f.id, l: f.nombre })), ini: x.firma?.mia ? x.firma.quienId : undefined },
    plantillas: [E2("DoorDash confirmó por teléfono que no la tiene", "DoorDash confirmed by phone that it does not have it"), E2("El soporte de DoorDash confirmó que no existe", "DoorDash support confirmed it does not exist")],
    nota: "interna", hacer: (m, e) => driveLiberar(x.id, m, e ?? "") });
  const [tag] = ES[x.estado] ?? [x.estado];
  return [
    { type: "head", eye: E2("DOORDASH · ENTREGA", "DOORDASH · DELIVERY"), t: `#${x.numero} · ${x.negocio}`, s: `${tag} · ${x.ciudad}`, onBack, h1: desk ? 26 : 22 },
    ...(x.soporte ? [{ type: "note" as const, tone: "danger" as const, icon: "warning", t: `${motivoSoporte(E2, x.soporte)} ${E2("En soporte desde", "In support since")} ${cuando(x.soporteDesde, en)}.` }] : []),
    ...(x.firma ? [{ type: "note" as const, tone: "warn" as const, icon: "info", t: x.firma.suya ? E2(`Firmaste ${cuando(x.firma.desde, en)} para liberarla. Falta la firma de ${x.firma.para}, con su sesión.`, `You signed ${cuando(x.firma.desde, en)} to release it. ${x.firma.para}'s signature is missing, with their session.`)
      : x.firma.mia ? E2(`${x.firma.quien} firmó para liberarla y te nombró. Si confirmas lo mismo, firma tú y se libera.`, `${x.firma.quien} signed to release it and named you. If you confirm the same, sign and it is released.`)
      : E2(`${x.firma.quien} firmó para liberarla y nombró a ${x.firma.para}.`, `${x.firma.quien} signed to release it and named ${x.firma.para}.`) }] : []),
    { type: "kv", cols: desk ? 3 : 2, items: [
      { k: E2("ESTADO", "STATE"), v: tag }, { k: E2("INTENTO", "ATTEMPT"), v: String(x.intento) },
      { k: "DASHER", v: x.dasher ? `${x.dasher}${x.vehiculo ? ` · ${x.vehiculo}` : ""}` : "—" },
      { k: E2("RECOGE", "PICKUP"), v: x.recoge ? hora(x.recoge, en) : "—" }, { k: E2("ENTREGA", "DROPOFF"), v: x.entrega ? hora(x.entrega, en) : "—" },
      { k: E2("COSTO PARA TO’LATINO", "COST TO TO’LATINO"), v: x.costo !== null ? dineroDrive(x.costo) : E2("Sin aceptar", "Not accepted") }, { k: E2("PROPINA", "TIP"), v: x.propina !== null ? dineroDrive(x.propina) : "—" },
      { k: E2("PEDIDA", "REQUESTED"), v: cuando(x.creada, en) },
      ...(x.cancelo ? [{ k: E2("CANCELÓ", "CANCELED BY"), v: `${({ business: E2("el negocio", "the business"), tolatino: "To’Latino", doordash: "DoorDash", customer: E2("el cliente", "the customer") } as Record<string, string>)[x.cancelo] ?? x.cancelo}${x.motivoCancel ? ` · ${x.motivoCancel}` : ""}` }] : []),
    ] },
    { type: "acts", items: [
      ...(x.puedeCancelar ? [{ l: E2("Cancelar en DoorDash", "Cancel at DoorDash"), v: "danger", icon: "close", onClick: () => setConf(cancelar()) }] : []),
      ...(x.puedeVolver ? [{ l: E2("Volver a pedir Dasher", "Request a Dasher again"), v: "action", icon: "truck", onClick: () => setConf(volver()) }] : []),
      ...(x.puedeLiberar ? [{ l: E2("DoorDash confirmó que no la tiene", "DoorDash confirmed it does not have it"), v: "danger", icon: "lock", off: !x.firmantes.length, onClick: () => setConf(liberar()) }] : []),
      ...(x.seguir ? [{ l: E2("Ver el seguimiento", "See tracking"), v: "secondary", icon: "pin", onClick: () => window.open(x.seguir!, "_blank", "noopener,noreferrer") }] : []),
      { l: E2("Ver el pedido", "See the order"), v: "secondary", icon: "bag", onClick: () => ir(`/admin/transacciones?q=${encodeURIComponent(x.numero)}`) },
    ] },
    ...(!x.puedeCancelar && !x.puedeVolver ? [{ type: "note" as const, tone: "info" as const, icon: "info", t: E2("Para cancelar o volver a pedir hace falta el permiso de dinero en esta ciudad; el servidor lo vuelve a revisar. Una entrega terminada no se cancela.", "Canceling or requesting again needs the money permission in this city; the server checks it again. A finished delivery cannot be canceled.") }] : []),
  ];
}

export function DriveVivo({ ciudades, ciudad, estado, d }: { ciudades: CiudadDrive[]; ciudad: string | null; estado: EstadoVivo; d: VivoDrive }) {
  const desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x", ir = useIr(), router = useRouter();
  const [sel, setSel] = useState<string | null>(null), [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const x = d.filas.find((f) => f.id === sel) ?? null;
  const hecho = (m: string) => { setToast(m); setConf(null); setSel(null); refrescar(router); };
  const cab = construirCab({ tab: "vivo", ciudades, ciudad, soporte: d.soporte, desk, E2, ir });
  const caja = (...n: React.ReactNode[]) => <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>{n}<Toast t={toast} desk={desk} /></div>;
  const detalle = x ? construirDetalle({ x, en, E2, desk, setConf, onBack: () => setSel(null), ir: (r) => router.push(r) }) : null;
  if (conf) return caja(<PanelBloques key="h" bloques={[{ type: "head", eye: "DOORDASH", t: x ? `#${x.numero}` : "DoorDash", onBack: () => setConf(null), h1: desk ? 26 : 22 }]} />,
    <ConfirmarMotivo key="c" c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => hecho(r.mensaje ?? E2("Listo.", "Done."))} />);
  if (detalle) return caja(<PanelBloques key="d" bloques={detalle} />);
  const n = (...k: string[]) => k.reduce((a, s) => a + (d.cuentas[s] ?? 0), 0);
  const filtros: [EstadoVivo, string][] = [["activas", E2("Activas", "Active")], ["soporte", E2("En soporte", "In support")], ["terminadas", E2("Terminadas", "Finished")], ["todas", E2("Todas", "All")]];
  const B: Bloque[] = [
    { type: "kpis", cols: desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("PIDIENDO", "REQUESTING"), v: String(n("requesting", "quote")), s: E2("hablando con DoorDash", "talking to DoorDash") },
      { k: E2("BUSCANDO Y VA AL NEGOCIO", "FINDING AND GOING TO THE BUSINESS"), v: String(n("created", "confirmed", "enroute_to_pickup", "arrived_at_pickup")), s: E2("todavía sin recoger", "not picked up yet") },
      { k: E2("EN CAMINO AL CLIENTE", "ON THE WAY TO THE CUSTOMER"), v: String(n("picked_up", "enroute_to_dropoff", "arrived_at_dropoff", "enroute_to_return", "arrived_at_return")), s: E2("ya recogidas", "already picked up") },
      { k: E2("EN SOPORTE", "IN SUPPORT"), v: String(d.soporte), s: d.soporte ? E2("hay que moverlas con DoorDash", "to be moved with DoorDash") : E2("ninguna", "none"), bg: d.soporte ? "var(--tl-ink)" : undefined, fg: d.soporte ? "var(--tl-white)" : undefined, onClick: () => ir({ estado: "soporte", despues: null }) },
    ] },
    { type: "chips", items: filtros.map(([k, l]) => ({ l, v: estado === k ? "selected" : "filter", onClick: () => ir({ estado: k === "activas" ? null : k, despues: null }) })) },
    d.filas.length
      ? { type: "rows", k: E2("ENTREGAS DE DOORDASH", "DOORDASH DELIVERIES"), items: d.filas.map((f) => ({ ...filaEntrega({ x: f, en, E2 }), onClick: () => setSel(f.id) })) }
      : { type: "empty", icon: "truck", t: estado === "soporte" ? E2("Nada en soporte", "Nothing in support") : E2("Sin entregas de DoorDash en esta vista", "No DoorDash deliveries in this view"), s: E2("Aquí aparecen los pedidos que lleva DoorDash, con su estado, apenas se piden.", "Orders carried by DoorDash show up here, with their state, as soon as they are requested.") },
    ...(d.mas ? [{ type: "acts" as const, items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => ir({ despues: d.mas }) }] }] : []),
  ];
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>{hojas(desk, [...cab, ...B])}<Toast t={toast} desk={desk} /></div>;
}

export function DriveLibro({ ciudades, ciudad, tab, d, puedeDinero }: { ciudades: CiudadDrive[]; ciudad: string | null; tab: TabLibro; d: LibroDrive; puedeDinero: boolean }) {
  const desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x", ir = useIr(), router = useRouter();
  const [sel, setSel] = useState<string | null>(null), [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const hecho = (m: string) => { setToast(m); setConf(null); setSel(null); refrescar(router); };
  const cab = construirCab({ tab, ciudades, ciudad, soporte: d.soporte, desk, E2, ir });
  const caja = (...n: React.ReactNode[]) => <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>{n}<Toast t={toast} desk={desk} /></div>;
  const x = d.soporteFilas.find((f) => f.id === sel) ?? null;
  if (conf) return caja(<PanelBloques key="h" bloques={[{ type: "head", eye: "DOORDASH", t: x ? `#${x.numero}` : "DoorDash", onBack: () => setConf(null), h1: desk ? 26 : 22 }]} />,
    <ConfirmarMotivo key="c" c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => hecho(r.mensaje ?? E2("Listo.", "Done."))} />);
  if (x) return caja(<PanelBloques key="d" bloques={construirDetalle({ x, en, E2, desk, setConf, onBack: () => setSel(null), ir: (r) => router.push(r) })} />);
  const B: Bloque[] = [
    { type: "kpis", cols: desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("SALDO CON DOORDASH", "BALANCE WITH DOORDASH"), v: dineroDrive(d.saldo.saldo), s: d.saldo.saldo < 0 ? E2("lo que se le debe", "what is owed") : E2("al corriente", "settled"), bg: "var(--tl-ink)", fg: "var(--tl-white)" },
      { k: E2("LO QUE ABSORBE TO’LATINO", "WHAT TO’LATINO ABSORBS"), v: dineroDrive(d.saldo.absorbido), s: E2("sale de nuestra reserva", "comes from our reserve") },
      { k: E2("RECOBROS SIN HACER", "RECOVERIES NOT DONE"), v: String(d.pendientesRecobro), s: d.deuda ? E2(`más ${dineroDrive(d.deuda)} de deuda de negocios`, `plus ${dineroDrive(d.deuda)} in business debt`) : E2("Stripe los vuelve a intentar", "Stripe retries them"), onClick: () => ir({ tab: "recobros", despues: null }) },
      { k: E2("EN SOPORTE", "IN SUPPORT"), v: String(d.soporte), s: d.soporte ? E2("pide mirarlas", "needs a look") : E2("ninguna", "none"), onClick: () => ir({ tab: "soporte", despues: null }) },
    ] },
  ];
  if (tab === "libro" || tab === "creditos") {
    B.push(d.libro.length
      ? { type: "rows", k: tab === "libro" ? E2("LIBRO DE DOORDASH · SOLO SE AGREGA", "DOORDASH LEDGER · APPEND ONLY") : E2("CRÉDITOS Y REEMBOLSOS DE DOORDASH", "DOORDASH CREDITS AND REFUNDS"), items: d.libro.map((l): Fila => ({
        key: l.id, icon: l.centavos > 0 ? "dollar" : "card", t: `${textoLibro(E2, l.kind)} · ${dineroDrive(l.centavos)}`,
        s: [l.numero ? `#${l.numero}` : null, l.negocio, cuando(l.cuando, en), l.fuente === "staff" && l.quien ? l.quien : null, l.nota].filter(Boolean).join(" · "), tag: l.centavos > 0 ? E2("A FAVOR", "IN FAVOR") : E2("COSTO", "COST"), tone: l.centavos > 0 ? "signal" : "neutral", compact: true })) }
      : { type: "empty", icon: "dollar", t: tab === "libro" ? E2("El libro está vacío", "The ledger is empty") : E2("Sin créditos de DoorDash", "No DoorDash credits"), s: tab === "libro" ? E2("Cada entrega aceptada deja aquí su costo y su propina.", "Every accepted delivery leaves its cost and tip here.") : E2("Lo que DoorDash acredita por una entrega queda aquí con su referencia.", "What DoorDash credits for a delivery goes here with its reference.") });
  }
  if (tab === "recobros") {
    B.push(d.recobros.length
      ? { type: "rows", k: E2("LO QUE SE RECUPERA DE CADA NEGOCIO", "WHAT IS RECOVERED FROM EACH BUSINESS"), items: d.recobros.map((r): Fila => ({
        key: r.id, icon: "dollar", t: `${textoRecobro(E2, r.kind)} · ${dineroDrive(r.centavos)}`, s: `#${r.numero} · ${r.negocio} · ${cuando(r.cuando, en)} · ${r.motivo}${r.codigo && r.estado === "fallo" ? ` · ${r.codigo}` : ""}`,
        tag: r.estado === "hecho" ? E2("HECHO", "DONE") : r.estado === "fallo" ? E2("FALLÓ", "FAILED") : E2("EN ESPERA", "WAITING"), tone: r.estado === "hecho" ? "signal" : r.estado === "fallo" ? "danger" : "action", chev: puedeDinero && r.estado !== "hecho",
        onClick: puedeDinero && r.estado !== "hecho" ? () => setConf({ titulo: E2(`Reintentar el recobro de #${r.numero}`, `Retry the recovery for #${r.numero}`), cta: E2("Reintentar", "Retry"),
          sub: E2("Vuelve a mandar a Stripe lo que falta de este pedido, con la misma llave: no se cobra dos veces.", "It sends Stripe what is missing for this order again, with the same key: it is not charged twice."), plantillas: [E2("Stripe no contestó", "Stripe did not answer")], nota: "interna", hacer: (m) => driveRecobros(r.opId, m) }) : undefined })) }
      : { type: "empty", icon: "dollar", t: E2("Sin recobros todavía", "No recoveries yet"), s: E2("Al cerrar cada entrega se recupera del pedido lo que cubre el negocio; aquí se ve cada paso con Stripe.", "When each delivery closes, what the business covers is recovered from the order; every Stripe step shows here.") });
  }
  if (tab === "soporte") {
    B.push({ type: "note", tone: "info", icon: "info", t: E2("Entregas que DoorDash tiene y no se resolvieron solas: sin respuesta, de otra cuenta, canceladas aquí pero vivas allá, o con Dasher ya asignado. Ábrelas para ver su motivo.", "Deliveries DoorDash has that did not resolve on their own: no answer, from another account, canceled here but live there, or with a Dasher already assigned. Open them to see why.") },
      d.soporteFilas.length
        ? { type: "rows", k: E2("EN SOPORTE", "IN SUPPORT"), items: d.soporteFilas.map((f): Fila => ({ ...filaEntrega({ x: f, en, E2 }), s: `${motivoSoporteCorto(E2, f.soporte)} · ${E2("desde", "since")} ${cuando(f.soporteDesde, en)}${f.firma ? ` · ${E2(`firma pendiente de ${f.firma.para}`, `signature pending from ${f.firma.para}`)}` : ""}`, onClick: () => setSel(f.id) })) }
        : { type: "empty", icon: "check", t: E2("Nada en soporte", "Nothing in support"), s: E2("Cuando DoorDash tenga una entrega que no se resuelva sola, aparece aquí con su motivo.", "When DoorDash has a delivery that does not resolve on its own, it shows here with its reason.") });
  }
  if (d.mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => ir({ despues: d.mas }) }] });
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>{hojas(desk, [...cab, ...B])}<Toast t={toast} desk={desk} /></div>;
}
const motivoSoporteCorto = (E2: EF, r: string | null) => !r ? "" : r === "sin_respuesta" ? E2("Sin respuesta de DoorDash", "No answer from DoorDash") : r === "otra_cuenta" ? E2("De otra cuenta de DoorDash", "From another DoorDash account")
  : r.startsWith("huerfana:") ? E2("Cancelada aquí, viva en DoorDash", "Canceled here, live at DoorDash") : r.startsWith("cancelar:") ? E2("DoorDash no soltó la cancelación", "DoorDash did not release the cancel") : E2("Con Dasher asignado: solo su soporte cancela", "Dasher assigned: only its support cancels");

/* ═════════════ Negocio 360 › Dinero ═════════════ */
export function driveBloques(E2: EF, dr: DriveNegocio, id: string, nombre: string, setConf: (c: Confirmar) => void, en: boolean, desk: boolean): Bloque[] {
  const t = dr.total;
  const B: Bloque[] = [
    { type: "group", k: E2("DOORDASH · 90 DÍAS", "DOORDASH · 90 DAYS") },
    { type: "kpis", cols: desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("COSTO DE DRIVE", "DRIVE COST"), v: dineroDrive(t.costo), s: E2(`${t.entregas} ${t.entregas === 1 ? "entrega" : "entregas"} aceptadas`, `${t.entregas} accepted ${t.entregas === 1 ? "delivery" : "deliveries"}`) },
      { k: E2("PAGÓ EL CLIENTE", "CUSTOMER PAID"), v: dineroDrive(t.cliente), s: E2("en el cargo de entrega", "in the delivery fee") },
      { k: E2("CUBIERTO POR EL NEGOCIO", "COVERED BY THE BUSINESS"), v: dineroDrive(t.cubierto), s: E2("costo menos lo del cliente", "cost minus the customer's part") },
      { k: E2("RECOBRADO · PENDIENTE", "RECOVERED · PENDING"), v: `${dineroDrive(t.recobrado)} · ${dineroDrive(t.pendiente)}`, s: E2("de lo cubierto, con Stripe", "of what was covered, via Stripe"), bg: t.pendiente ? "var(--tl-ink)" : undefined, fg: t.pendiente ? "var(--tl-white)" : undefined },
    ] },
    { type: "kv", cols: desk ? 2 : 1, items: [
      { k: E2("USO DE DOORDASH", "DOORDASH USE"), v: dr.pausa ? E2("En pausa por el equipo", "Paused by the team") : dr.modo === "always" ? E2("Siempre", "Always") : dr.modo === "fallback" ? E2("De respaldo", "As backup") : E2("Apagado", "Off"), fg: dr.pausa ? "var(--tl-danger)" : undefined },
      { k: E2("EN SU CIUDAD", "IN ITS CITY"), v: dr.activo ? E2("DoorDash encendido", "DoorDash on") : E2("DoorDash apagado", "DoorDash off") },
    ] },
    ...(dr.pausa ? [{ type: "note" as const, tone: "danger" as const, icon: "lock", t: E2(`En pausa desde el ${cuando(dr.pausa.desde, en)} por ${dr.pausa.quien}: ${dr.pausa.motivo}. Sus pedidos siguen con su repartidor o van al panel.`, `Paused since ${cuando(dr.pausa.desde, en)} by ${dr.pausa.quien}: ${dr.pausa.motivo}. Its orders stay with its driver or go to the dashboard.`) }] : []),
  ];
  if (dr.filas.length) B.push({ type: "rows", k: E2("ÚLTIMOS PEDIDOS CON DRIVE", "LATEST ORDERS WITH DRIVE"), items: dr.filas.map((f): Fila => ({
    key: f.numero, icon: "truck", t: `#${f.numero} · ${E2("costo", "cost")} ${dineroDrive(f.costo)}`,
    s: `${E2("cliente", "customer")} ${dineroDrive(f.cliente)} · ${E2("cubierto", "covered")} ${dineroDrive(f.cubierto)} · ${E2("recobrado", "recovered")} ${dineroDrive(f.recobrado)}${f.pendiente ? ` · ${E2("pendiente", "pending")} ${dineroDrive(f.pendiente)}` : ""}`,
    tag: (ESTADO(E2)[f.estado] ?? [f.estado])[0], tone: f.pendiente ? "action" : "neutral", compact: true })) });
  else B.push({ type: "note", tone: "info", icon: "truck", t: E2("Sin entregas de DoorDash en 90 días.", "No DoorDash deliveries in 90 days.") });
  if (dr.puedePausar) B.push({ type: "acts", items: [dr.pausa
    ? { l: E2("Reanudar DoorDash", "Resume DoorDash"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2(`Reanudar DoorDash para ${nombre}`, `Resume DoorDash for ${nombre}`), cta: E2("Reanudar", "Resume"), sub: E2("Vuelve a quedar como lo tenía antes de la pausa.", "It goes back to what it had before the pause."),
      plantillas: [E2("Se resolvió lo que motivó la pausa", "What caused the pause was resolved")], nota: "interna", hacer: (m) => drivePausar(id, false, m) })
      }
    : { l: E2("Pausar DoorDash", "Pause DoorDash"), v: "danger", icon: "lock", onClick: () => setConf({ titulo: E2(`Pausar DoorDash para ${nombre}`, `Pause DoorDash for ${nombre}`), cta: E2("Pausar", "Pause"), peligro: true,
      sub: E2("Sus pedidos nuevos ya no van a DoorDash: siguen con su repartidor o van al panel. Lo que DoorDash ya lleva se termina. Se puede reanudar.", "Its new orders no longer go to DoorDash: they stay with its driver or go to the dashboard. What DoorDash already carries finishes. It can be resumed."),
      plantillas: [E2("Abuso de la entrega", "Delivery abuse"), E2("Saldo negativo con To’Latino", "Negative balance with To’Latino"), E2("Disputas seguidas", "Repeated disputes")], nota: "interna", hacer: (m) => drivePausar(id, true, m) }) }] });
  return B;
}
export type { Pagina };
