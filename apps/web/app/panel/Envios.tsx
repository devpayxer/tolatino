"use client";
/* 9w-con (parte 2) · Panel › Envíos: las pantallas aprobadas de 9w (envios-bloques.ts) con los datos de verdad. Solo existe con «reparto.envios» encendido
   en la ciudad (el servidor no manda `env` si está apagado). Lista, un envío (ya listo, link de la otra persona, cancelar, «Volver a buscar» con tope) y
   Cobros de independientes en solo lectura. Crear un envío NO está aquí: pide cotizar y cobrar (dinero), eso lo hace quien tiene la plata (ver reporte). */
import { abrirTelefono } from "@/lib/nativo/senal";
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { EnvioVisto } from "@/lib/reparto-envios";
import type { CobroIndep, FilaPanel } from "@/lib/envios-buscar";
import type { BusquedaVivo, SinRepartidor } from "@/lib/envios-panel";
import type { Terminos } from "@/lib/repartidor-terminos";
import type { RepPanel } from "@/lib/repartidor";
import { envAsignar, envCancelar, envCompartir, envLinkNuevo, envLinkQuitar, envLlamar, envSinRepartidor, envVolverABuscar, envYaListo } from "./acciones-envios";
import type { CambioPrecio } from "@/lib/dinero-comun";
import { repProponer, repQuitar } from "./acciones-repartidores";
import { bloquesCobrosIndep, bloquesEnviosLista, bloquesEnvioDetalle, bloquesRepartidorDetalle, bloquesSinRepartidor, type RepFila, type TerminosForm } from "./envios-bloques";
import { uuid } from "@/lib/uuid";
import { notaCobros, tieneCobros } from "./cobros-permiso";
import type { Ctx, Sec } from "./Panel";

export type EnvPanel = { filas?: FilaPanel[]; siguiente?: string | null; cobros?: CobroIndep | null; sinRep?: SinRepartidor | null;
  det?: { e: EnvioVisto; linkVigente: boolean; buscarRestan: number; listo: boolean; cobrado?: boolean; busqueda?: BusquedaVivo | null; llamarTramo?: string | null; tramoSin?: string | null; equipo?: { id: string; nombre: string; enLinea: boolean }[] } | null };
/* Una llave por confirmación de «Cancelar»: la misma llave otra vez nunca cancela ni devuelve dos veces (el servidor la guarda en la auditoría). */
const nuevaLlave = () => uuid();
type Filtro = "todos" | "activos" | "historial";
const corto = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}`;
const hora = (iso: string) => `${corto(iso)} ${iso.slice(11, 16)}`;

export function enviosSeccion(c: Ctx): Sec {
  const { E2 } = c, env = c.env ?? {}, base = `/panel/${c.d.id}`;
  if (c.ruta.sub === "cobros" && env.cobros) return { blocks: bloquesCobrosIndep({ E2, c: env.cobros, volver: () => c.go("env"), abrir: (n) => c.det(`env:${n}`) }), ed: null };
  const filtro = (c.ui.envF as Filtro) ?? "todos";
  const B = bloquesEnviosLista({ E2, filtro, setFiltro: (f) => c.setUi({ envF: f }), abrir: (n) => c.det(`env:${n}`),
    filas: (env.filas ?? []).map((f) => ({ numero: f.numero, tipo: f.tipo, que: f.que, para: f.para || "—", estado: f.estado, cuando: corto(f.creado) })) });
  // Sin «Nuevo envío»: crear uno pide precio y cobro y no está conectado (se dice en el reporte); un botón que no hace nada no se deja.
  const head = B[0] as Extract<Bloque, { type: "head" }>; if (head && "act" in head) delete (head as { act?: unknown }).act;
  for (const b of B) if (b.type === "empty") { delete (b as { cta?: unknown }).cta; delete (b as { onCta?: unknown }).onCta; }
  B.push({ type: "rows", items: [...(!tieneCobros(c) ? [] : [{ icon: "wallet", t: E2("Lo que costaron los independientes", "What independent drivers cost"), s: E2("Últimos 30 días, solo lectura.", "Last 30 days, read only."), chev: true, onClick: () => c.go("env", "cobros") }]),
    { icon: "truck", t: E2("Si no hay repartidor", "If there is no driver"), s: E2("Independientes o esperar a tu equipo.", "Independent drivers or wait for your team."), chev: true, onClick: () => c.det("envsr") }] });
  void base;
  return { blocks: B, ed: null };
}

export function envioDetalle(c: Ctx): Sec | null {
  const { E2 } = c, det = c.env?.det;
  if (!det) return { blocks: [{ type: "empty", icon: "truck", t: E2("Ese envío no existe", "That shipment doesn't exist"), s: E2("Puede que ya no esté o que no sea de tu negocio.", "It may be gone or not belong to your business.") }], ed: null };
  const n = det.e.numero, id = c.d.id, lang = c.es ? "es" : "en";
  const canc = c.ui.envCanc as { n: string; llave: string } | undefined, confirma = canc?.n === n;
  const e: EnvioVisto = { ...det.e, tramos: det.e.tramos.map((t) => ({ ...t, pasos: t.pasos.map((p) => ({ ...p, at: hora(p.at) })) })) };
  const conRepartidorEnCamino = det.e.tramos.some((t) => ["accepted", "at_pickup"].includes(t.estado));
  const B: Bloque[] = bloquesEnvioDetalle({ E2, e, listo: det.listo, linkVigente: det.linkVigente, volver: () => c.closeDet(), busqueda: det.busqueda, equipo: det.equipo,
    ocupado: c.pending, confirmaCancelar: confirma, no: () => c.setUi({ envCanc: undefined }),
    // Con un repartidor en camino se cancela como siempre («Cancelar · $3 para el repartidor»); sin él, se abre la confirmación que cancela CON devolución completa.
    // S-50 · Con algo ya cobrado, cancelar devuelve dinero: sin «Cobros» no se abre la confirmación; se dice por qué.
    sinCobros: conRepartidorEnCamino ? null : notaCobros(c, det.cobrado === true),
    cancelar: () => (conRepartidorEnCamino ? void c.run(() => envCancelar(id, n), E2("Envío cancelado.", "Shipment cancelled.")) : c.setUi({ envCanc: { n, llave: nuevaLlave() } })),
    confirmar: () => { if (canc) void c.run(() => envCancelar(id, n, canc.llave), (r: { texto?: { es: string; en: string } }) => r?.texto?.[lang], () => c.setUi({ envCanc: undefined })); },
    asignar: (rid) => { if (det.tramoSin) void c.run(() => envAsignar(id, n, det.tramoSin!, rid), E2("Asignado a tu equipo. Le llega la oferta.", "Assigned to your team. They get the offer.")); },
    llamar: det.llamarTramo ? () => void c.run(async () => { const r = await envLlamar(id, n, det.llamarTramo!); if (r.ok) { c.toast(E2(`PIN de esta llamada: ${r.pin}. Márcalo si te lo piden.`, `PIN for this call: ${r.pin}. Enter it if asked.`)); abrirTelefono(r.numero); } return r.ok ? { ok: true as const } : r; }) : undefined,
    compartir: () => void c.run(async () => { const r = await envCompartir(id, n); if (r.ok && r.ruta) { try { await navigator.clipboard.writeText(`${location.origin}${r.ruta}`); } catch { /* sin portapapeles */ } } return r; }, E2("Link de seguimiento copiado. Solo ve los pasos del envío.", "Tracking link copied. It only shows the shipment's steps.")),
    yaListo: () => void c.run(() => envYaListo(id, n), E2("Marcado como listo.", "Marked as ready.")),
    nuevoLink: () => void c.run(async () => { const r = await envLinkNuevo(id, n); if (r.ok && r.ruta) { try { await navigator.clipboard.writeText(`${location.origin}${r.ruta}`); } catch { /* sin portapapeles */ } } return r; }, E2("Link nuevo creado y copiado. El anterior ya no sirve.", "New link created and copied. The old one no longer works.")),
    copiarLink: () => c.toast(E2("Por seguridad el link no se vuelve a mostrar. Crea uno nuevo para copiarlo.", "For security the link is never shown again. Create a new one to copy it.")),
    revocarLink: () => void c.run(() => envLinkQuitar(id, n), E2("Link quitado.", "Link removed.")),
    intentar: () => void c.run(() => envVolverABuscar(id, n), E2("Buscando otra vez.", "Searching again.")) });
  // «Intentar de nuevo» = «Volver a buscar»: el servidor lo limita por envío; sin intentos que quedan, se dice y no hay botón.
  if (!det.buscarRestan && det.e.tramos.some((t) => t.estado === "no_driver")) {
    const k = B.findIndex((b) => b.type === "acts");
    const a = B[k] as Extract<Bloque, { type: "acts" }> | undefined;
    if (a) { a.items = a.items.filter((x) => x.l !== E2("Intentar de nuevo", "Try again")); B.splice(k, 0, { type: "note", tone: "warn", icon: "warning", t: E2("Ya se buscó varias veces. Cancela el envío o pídelo de nuevo.", "We already searched several times. Cancel the shipment or request it again.") }); }
  }
  return { blocks: B, ed: null };
}

/* Entrega › «Si no hay repartidor» (eq-6/7/8 de la galería): lo elegido se guarda al tocar; los independientes necesitan su interruptor de la ciudad. */
export function sinRepartidorPantalla(c: Ctx): Sec | null {
  const { E2 } = c, s = c.env?.sinRep, id = c.d.id;
  if (!s) return { blocks: [{ type: "empty", icon: "truck", t: E2("No está disponible", "Not available"), s: E2("Inténtalo otra vez en un momento.", "Try again in a moment.") }], ed: null };
  return { blocks: bloquesSinRepartidor({ E2, fondo: s.fondo, interruptor: s.interruptor, volver: () => c.closeDet(),
    set: (f) => { if (f !== s.fondo) void c.run(() => envSinRepartidor(id, f), f === "independent" ? E2("Listo: si tu equipo no puede, se manda a independientes.", "Done: if your team can't, it goes to independent drivers.") : E2("Listo: si tu equipo no puede, el pedido espera.", "Done: if your team can't, the order waits.")); } }), ed: null };
}

/* Entrega › un repartidor: sus términos actuales y proponer otros (eq-4), y quitarlo con su confirmación (eq-5). */
type RepT = RepPanel & { terminos?: Terminos[] };
export function repartidorDetalle(c: Ctx, rid: string): Sec | null {
  const { E2 } = c, id = c.d.id, r = (c.reps as RepT[] | undefined)?.find((x) => x.id === rid);
  if (!r) return { blocks: [{ type: "empty", icon: "truck", t: E2("Ese repartidor no está", "That driver isn't here"), s: E2("Puede que ya no sea de tu equipo.", "They may no longer be on your team.") }], ed: null };
  const t = r.terminos?.find((x) => x.estado === "propuesta" || x.estado === "vigente") ?? r.terminos?.[0] ?? null;
  const fila: RepFila = { id: r.id, nombre: r.nombre, tel: r.tel, vehiculo: r.vehiculo, estado: r.estado, enLinea: r.enLinea, codigo: r.codigo, vence: r.vence, hoy: r.hoy.entregas,
    terminos: t ? { turno: t.turno, pagoCents: t.pagoCents, periodo: t.periodo, estado: t.estado } : null };
  const f = (c.ui.repT as (TerminosForm & { rid: string; error?: { es: string; en: string }; confirma?: CambioPrecio[] }) | undefined);
  const forma: TerminosForm = f?.rid === rid ? f : { turno: t?.turno ?? "", pago: t ? (t.pagoCents / 100).toFixed(2) : "", periodo: t?.periodo ?? "weekly" };
  const quitar = c.ui.repQ === rid;
  return { blocks: bloquesRepartidorDetalle({ E2, r: fila, f: forma, error: f?.rid === rid ? f.error : null, confirmaQuitar: quitar, volver: () => c.closeDet(),
    set: (p) => c.setUi({ repT: { ...forma, ...p, rid } }),
    proponer: () => void c.run(async () => { const x = await repProponer(id, rid, forma.turno, forma.pago, forma.periodo, f?.confirma ?? null); c.setUi({ repT: x.ok ? undefined : { ...forma, rid, error: x.mensaje, confirma: "confirma" in x ? x.confirma : undefined } }); return x; }, E2("Propuesta enviada. La persona la ve y acepta o no.", "Proposal sent. The person sees it and accepts or not.")),
    quitar: () => c.setUi({ repQ: rid }), no: () => c.setUi({ repQ: undefined }),
    confirmar: () => void c.run(() => repQuitar(id, rid, ""), E2("Quitado. Lo que tenía asignado queda sin repartidor.", "Removed. Their assigned orders are unassigned."), () => { c.setUi({ repQ: undefined }); c.closeDet(); }) }), ed: null };
}
