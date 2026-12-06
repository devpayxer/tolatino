"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { pedirLlamadaPedido } from "@/lib/llamada";

/* 9w-12p1 · «Llamar al repartidor» desde el pedido de comida o del mercado (con la sesión de quien lo pidió). Con número oculto y las mismas reglas que un tramo
   (lib/llamada.ts › pedirLlamadaPedido; la base decide). Devuelve SOLO el número de To'Latino que el teléfono marca y el PIN de ese intento. */
type Bi = { es: string; en: string };
export async function llamarAlRepartidor(numero: string): Promise<{ ok: true; numero: string; pin: string } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para llamar.", en: "Sign in to call." } };
  const r = await pedirLlamadaPedido(u.id, String(numero ?? ""));
  return r.ok ? { ok: true, numero: r.numero, pin: r.pin } : r;
}
