"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { pedirLlamadaPedido } from "@/lib/llamada";
import { ETAPA1_MSG, segundaEtapaAbierta } from "@/lib/reparto-etapa";

/* 9w-12p1 · «Llamar al repartidor» desde el pedido de comida o del mercado (con la sesión de quien lo pidió). Con número oculto y las mismas reglas que un tramo
   (lib/llamada.ts › pedirLlamadaPedido; la base decide). Devuelve SOLO el número de To'Latino que el teléfono marca y el PIN de ese intento. */
type Bi = { es: string; en: string };
export async function llamarAlRepartidor(numero: string): Promise<{ ok: true; numero: string; pin: string } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  if (!(await segundaEtapaAbierta())) return { ok: false, msg: ETAPA1_MSG }; // 9dd-5 · la llamada oculta y el chat del cliente son de la segunda etapa
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para llamar.", en: "Sign in to call." } };
  const r = await pedirLlamadaPedido(u.id, String(numero ?? ""));
  return r.ok ? { ok: true, numero: r.numero, pin: r.pin } : r;
}

/* 9w-con (parte 3) · El chat del cliente con su repartidor (pantallas 46-47). Con la sesión de quien pidió; el servidor decide todo (lib/chat-cliente.ts): que el pedido sea suyo,
   la entrega activa, el interruptor reparto.chat_cliente de la ciudad y el tope. Nunca sale el teléfono de nadie. */
export async function chatHilo(numero: string): Promise<{ ok: true; activo: boolean; nombre: string; msgs: { t: Bi; mio: boolean; at: string; de?: string | null }[]; restan: number } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  if (!(await segundaEtapaAbierta())) return { ok: false, msg: ETAPA1_MSG }; // 9dd-5 · la llamada oculta y el chat del cliente son de la segunda etapa
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para escribir.", en: "Sign in to write." } };
  const h = await (await import("@/lib/chat-cliente")).hiloDelCliente(u.id, String(numero ?? ""));
  return h ? { ok: true, ...h } : { ok: false, msg: { es: "El chat no está disponible.", en: "Chat is not available." } };
}
export async function chatEscribir(numero: string, kind: string, texto: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  if (!(await segundaEtapaAbierta())) return { ok: false, msg: ETAPA1_MSG }; // 9dd-5 · la llamada oculta y el chat del cliente son de la segunda etapa
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para escribir.", en: "Sign in to write." } };
  return (await import("@/lib/chat-cliente")).escribirAlRepartidor(u.id, String(numero ?? ""), String(kind ?? ""), String(texto ?? ""));
}
