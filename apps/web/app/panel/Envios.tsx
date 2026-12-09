"use client";
/* 9w-con (parte 2) · Panel › Envíos: las pantallas aprobadas de 9w (envios-bloques.ts) con los datos de verdad. Solo existe con «reparto.envios» encendido
   en la ciudad (el servidor no manda `env` si está apagado). Lista, un envío (ya listo, link de la otra persona, cancelar, «Volver a buscar» con tope) y
   Cobros de independientes en solo lectura. Crear un envío NO está aquí: pide cotizar y cobrar (dinero), eso lo hace quien tiene la plata (ver reporte). */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { EnvioVisto } from "@/lib/reparto-envios";
import type { CobroIndep, FilaPanel } from "@/lib/envios-buscar";
import { envCancelar, envLinkNuevo, envLinkQuitar, envVolverABuscar, envYaListo } from "./acciones-envios";
import { bloquesCobrosIndep, bloquesEnviosLista, bloquesEnvioDetalle } from "./envios-bloques";
import type { Ctx, Sec } from "./Panel";

export type EnvPanel = { filas?: FilaPanel[]; siguiente?: string | null; det?: { e: EnvioVisto; linkVigente: boolean; buscarRestan: number; listo: boolean } | null; cobros?: CobroIndep | null };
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
  B.push({ type: "rows", items: [{ icon: "wallet", t: E2("Lo que costaron los independientes", "What independent drivers cost"), s: E2("Últimos 30 días, solo lectura.", "Last 30 days, read only."), chev: true, onClick: () => c.go("env", "cobros") }] });
  void base;
  return { blocks: B, ed: null };
}

export function envioDetalle(c: Ctx): Sec | null {
  const { E2 } = c, det = c.env?.det;
  if (!det) return { blocks: [{ type: "empty", icon: "truck", t: E2("Ese envío no existe", "That shipment doesn't exist"), s: E2("Puede que ya no esté o que no sea de tu negocio.", "It may be gone or not belong to your business.") }], ed: null };
  const n = det.e.numero, id = c.d.id;
  const e: EnvioVisto = { ...det.e, tramos: det.e.tramos.map((t) => ({ ...t, pasos: t.pasos.map((p) => ({ ...p, at: hora(p.at) })) })) };
  const B: Bloque[] = bloquesEnvioDetalle({ E2, e, listo: det.listo, linkVigente: det.linkVigente, volver: () => c.closeDet(),
    yaListo: () => void c.run(() => envYaListo(id, n), E2("Marcado como listo.", "Marked as ready.")),
    nuevoLink: () => void c.run(async () => { const r = await envLinkNuevo(id, n); if (r.ok && r.ruta) { try { await navigator.clipboard.writeText(`${location.origin}${r.ruta}`); } catch { /* sin portapapeles */ } } return r; }, E2("Link nuevo creado y copiado. El anterior ya no sirve.", "New link created and copied. The old one no longer works.")),
    copiarLink: () => c.toast(E2("Por seguridad el link no se vuelve a mostrar. Crea uno nuevo para copiarlo.", "For security the link is never shown again. Create a new one to copy it.")),
    revocarLink: () => void c.run(() => envLinkQuitar(id, n), E2("Link quitado.", "Link removed.")),
    cancelar: () => void c.run(() => envCancelar(id, n), E2("Envío cancelado.", "Shipment cancelled.")),
    intentar: () => void c.run(() => envVolverABuscar(id, n), E2("Buscando otra vez.", "Searching again.")) });
  // Sin repartidor se puede cancelar (la pantalla lo dice: «intentarlo otra vez, programarlo o cancelarlo»): gratis, nadie lo tomó.
  if (det.e.tramos.some((t) => t.estado === "no_driver")) {
    const a = B.find((b) => b.type === "acts") as Extract<Bloque, { type: "acts" }> | undefined;
    if (a && !a.items.some((x) => x.v === "danger")) a.items.push({ l: E2("Cancelar · gratis", "Cancel · free"), v: "danger", onClick: () => void c.run(() => envCancelar(id, n), E2("Envío cancelado.", "Shipment cancelled.")) });
  }
  // «Intentar de nuevo» = «Volver a buscar»: el servidor lo limita por envío; sin intentos que quedan, se dice y no hay botón.
  if (!det.buscarRestan && det.e.tramos.some((t) => t.estado === "no_driver")) {
    const k = B.findIndex((b) => b.type === "acts");
    const a = B[k] as Extract<Bloque, { type: "acts" }> | undefined;
    if (a) { a.items = a.items.filter((x) => x.l !== E2("Intentar de nuevo", "Try again")); B.splice(k, 0, { type: "note", tone: "warn", icon: "warning", t: E2("Ya se buscó varias veces. Cancela el envío o pídelo de nuevo.", "We already searched several times. Cancel the shipment or request it again.") }); }
  }
  return { blocks: B, ed: null };
}
