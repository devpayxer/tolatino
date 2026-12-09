"use server";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { cancelarEnvio, enviosEncendido, volverABuscar } from "@/lib/envios-buscar";
import { envioDelNegocio, envioListo, nuevoLink, revocarLink } from "@/lib/reparto-envios";
import type { Res } from "./acciones";

/* 9w-con (parte 2) · Panel › Envíos: cada acción es del negocio (parte «Entrega», dlv) y del interruptor reparto.envios de su ciudad; el servidor decide
   (lib/reparto-envios.ts, lib/envios-buscar.ts). Cada acción deja su fila en la auditoría (después del cambio, que lo hace reparto-envios.ts por su cuenta). */
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
async function entrar(id: unknown): Promise<Acceso | null> {
  if (!(await mismoOrigen()) || typeof id !== "string") return null;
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
export async function envCancelar(id: string, numero: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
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
