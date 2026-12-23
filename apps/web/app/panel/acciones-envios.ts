"use server";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { cancelarEnvio, enviosEncendido, volverABuscar } from "@/lib/envios-buscar";
import { envioDelNegocio, envioListo, nuevoLink, revocarLink } from "@/lib/reparto-envios";
import { ponerSinRepartidor } from "@/lib/envios-panel";
import { segundaEtapaAbierta } from "@/lib/reparto-etapa";
import { cancelarEnvioConDevolucion, textoCancelado } from "@/lib/envios-cancelar";
import type { Res } from "./acciones";

/* 9w-con (parte 2) · Panel › Envíos: cada acción es del negocio (parte «Entrega», dlv) y del interruptor reparto.envios de su ciudad; el servidor decide
   (lib/reparto-envios.ts, lib/envios-buscar.ts). Cada acción deja su fila en la auditoría (después del cambio, que lo hace reparto-envios.ts por su cuenta). */
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
async function entrar(id: unknown): Promise<Acceso | null> {
  if (!(await mismoOrigen()) || typeof id !== "string") return null;
  if (!(await segundaEtapaAbierta())) return null; // 9dd-5 · Envíos es de la segunda etapa: con la etapa 1 ninguna acción de este archivo hace nada (guardián segundaEtapaApagada)
  const a = await accesoPanel(id, "dlv");
  return a && (await enviosEncendido(a.negocio.city_id)) ? a : null;
}
async function anotar(a: Acceso, action: string, numero: string) {
  await tx((c) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify({ envio: numero })]));
}
const quien = (a: Acceso) => ({ userId: a.yo.id, negocio: a.negocio.id });

export async function envYaListo(id: string, numero: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const r = await envioListo(a.negocio.id, String(numero ?? ""));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await anotar(a, "envio.ya_listo", String(numero)); return { ok: true };
}
/* Cancelar. Sin `llave`: el de siempre (cancelarEnvio: la base dice si se puede y si cobra algo; con un repartidor en camino, «Cancelar · $3»). Con `llave` (la que
   pone la pantalla al abrir la confirmación de «Nadie lo tomó» y de lo que aún no tiene repartidor): cancelar CON devolución completa de lo ya cobrado, en una
   transacción con su auditoría (lib/envios-cancelar.ts). El servidor decide el monto; la pantalla solo muestra. */
export async function envCancelar(id: string, numero: string, llave?: string): Promise<Res & { texto?: { es: string; en: string } }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  if (llave !== undefined) {
    const r = await cancelarEnvioConDevolucion(quien(a), String(numero ?? ""), String(llave), !!(await accesoPanel(id, "pay")));
    return r.ok ? { ok: true, texto: textoCancelado(r) } : { ok: false, mensaje: r.msg };
  }
  const r = await cancelarEnvio(quien(a), String(numero ?? ""), await envioDelNegocio(a.negocio.id, String(numero ?? "")));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await anotar(a, "envio.cancelar", String(numero)); return { ok: true };
}
export async function envVolverABuscar(id: string, numero: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const r = await volverABuscar(quien(a), String(numero ?? ""));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await anotar(a, "envio.volver_a_buscar", String(numero)); return { ok: true };
}
/* El link de la otra persona: nuevo (el anterior deja de servir) o quitarlo. La dirección solo existe al crearlo (la base guarda su hash): se devuelve para copiarla. */
export async function envLinkNuevo(id: string, numero: string): Promise<Res & { ruta?: string }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const r = await nuevoLink(quien(a), String(numero ?? ""), "counterpart");
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await anotar(a, "envio.link_nuevo", String(numero)); return { ok: true, ruta: r.ruta };
}
export async function envLinkQuitar(id: string, numero: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const r = await revocarLink(quien(a), String(numero ?? ""), "counterpart");
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await anotar(a, "envio.link_quitar", String(numero)); return { ok: true };
}

/* Compartir el seguimiento (el link «follow»: solo ve los pasos; con tope por envío en 24 horas, lo pone el servidor). Como el de la otra persona, la
   dirección solo existe al crearlo: se devuelve para copiarla. */
export async function envCompartir(id: string, numero: string): Promise<Res & { ruta?: string }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const r = await nuevoLink(quien(a), String(numero ?? ""), "follow");
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await anotar(a, "envio.compartir", String(numero)); return { ok: true, ruta: r.ruta };
}
/* «Llamar» al repartidor del tramo con número oculto (lib/llamada.ts, el mismo camino que POST /api/llamada con «negocio»): solo quien tiene el panel de
   Entrega de ESTE negocio y un tramo de un envío SUYO; devuelve el número de To'Latino y el PIN de ese intento, nunca el de nadie. */
export async function envLlamar(id: string, numero: string, tramo: string): Promise<{ ok: true; numero: string; pin: string } | { ok: false; mensaje: { es: string; en: string } }> {
  const a = await entrar(id); if (!a) return { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
  const e = await envioDelNegocio(a.negocio.id, String(numero ?? ""));
  if (!e || !e.tramos.some((t) => t.id === String(tramo))) return { ok: false, mensaje: { es: "Ese envío no existe.", en: "That delivery doesn't exist." } };
  const { pedirLlamada } = await import("@/lib/llamada");
  const r = await pedirLlamada({ userId: a.yo.id, negocio: a.negocio.id }, String(tramo), "driver");
  return r.ok ? { ok: true, numero: r.numero, pin: r.pin } : { ok: false, mensaje: r.msg };
}
/* Quitar a quien lo tenía y dárselo a alguien del equipo (reasignarTramo con el papel del negocio: el servidor mira que el tramo sea de SU negocio y que el
   repartidor sea de su equipo). El motivo va a la auditoría del viaje. */
export async function envAsignar(id: string, numero: string, tramo: string, rid: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  const e = await envioDelNegocio(a.negocio.id, String(numero ?? ""));
  if (!e || !e.tramos.some((t) => t.id === String(tramo))) return no("Ese envío no existe.", "That delivery doesn't exist.");
  const { reasignarTramo } = await import("@/lib/repartidor-ofertas");
  const r = await reasignarTramo({ userId: a.yo.id, negocio: a.negocio.id }, String(tramo), "Asignado por el negocio a su equipo", String(rid ?? ""));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await anotar(a, "envio.asignar_equipo", String(numero)); return { ok: true };
}
/* Entrega › «Si no hay repartidor»: independientes o esperar a mi equipo. */
export async function envSinRepartidor(id: string, fondo: string): Promise<Res> {
  if (!(await mismoOrigen()) || typeof id !== "string" || !(await segundaEtapaAbierta())) return SIN_ACCESO; // 9dd-5 · segunda etapa
  const a = await accesoPanel(id, "dlv"); if (!a) return SIN_ACCESO;
  const r = await ponerSinRepartidor(quien(a), String(fondo ?? ""));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
