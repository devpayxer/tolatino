"use server";
/* F-3 (plan docs/diseno/plan/fogon-f3.md) · Lo que hace el cliente en una venta con fecha: guardar su carrito, elegir la hora, pagar, anotarse en la espera y pedir aviso de las próximas. El servidor decide
   todo (lib/fogon.ts); sin cuenta se mira, para guardar algo hay que entrar. */
import { after } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { ENTORNO } from "@/lib/entorno";
import { contexto, evento } from "@/lib/eventos";
import { pagarFogon, type EntregaIn, type LineaIn, type NoFogon, type PagoIn } from "@/lib/fogon";
import { cambiarMiHora, elegirHoraFogon, pagoFogon, ponerAvisame, ponerCesta, ventaVista, type CestaV, type PagoV } from "@/lib/fogon-cliente";
import { tomarEnlace, verEnlace } from "@/lib/fogon-enlace";
import { anotarseEnEspera, salirDeEspera } from "@/lib/fogon-espera";
import { ACEPTABLES, aceptar, contextoAceptar } from "@/lib/legal";

type No = NoFogon & { entrar?: true; perfil?: true };
const no = (es: string, en: string, x: Partial<No> = {}): No => ({ ok: false, msg: { es, en }, ...x });
const ENLACE = /^[0-9a-f]{18}$/;
/* La persona, con su nombre: el negocio la llama así al entregar. */
type Quien = { id: string } | No;
async function quien(enlace: unknown): Promise<Quien> {
  if (!(await mismoOrigen())) return no("Recarga la página.", "Reload the page.");
  if (typeof enlace !== "string" || !ENLACE.test(enlace)) return no("Recarga la página.", "Reload the page.");
  const u = await yo();
  if (!u) return no("Entra para pedir.", "Sign in to order.", { entrar: true });
  return u.first_name ? { id: u.id } : no("Dinos tu nombre para el pedido.", "Tell us your name for the order.", { perfil: true });
}
export async function guardarCesta(enlace: string, lineas: LineaIn[]): Promise<{ ok: true; cesta: CestaV | null } | No> {
  const u = await quien(enlace);
  return "ok" in u ? u : ponerCesta(u.id, enlace, lineas);
}
export async function elegirHora(enlace: string, x: { hora: string; modo?: "pickup" | "delivery" }): Promise<{ ok: true } | No> {
  const u = await quien(enlace);
  return "ok" in u ? u : elegirHoraFogon(u.id, enlace, x);
}
/* La cuenta con lo que va eligiendo (dirección, propina). Solo lee. */
export async function cuentaDelPago(enlace: string, x: EntregaIn): Promise<{ ok: true; pago: PagoV | null } | No> {
  const u = await quien(enlace);
  return "ok" in u ? u : { ok: true, pago: await pagoFogon(u.id, enlace, x ?? {}) };
}
export async function pagarVenta(enlace: string, p: PagoIn & { avisame?: boolean }): Promise<{ ok: true; numero: string; cobro: "cobrado" | "pendiente" } | No> {
  const u = await quien(enlace);
  if ("ok" in u) return u;
  const ctx = await contexto(), r = await pagarFogon(u.id, p, ENTORNO);
  if (!r.ok) return r;
  // 9e · Al pagar acepta los Términos y la Privacidad vigentes, como en cualquier pedido.
  const a = await contextoAceptar();
  await aceptar(u.id, ACEPTABLES, { via: "primer_pedido", app: a.app, ipHash: a.ipHash }).catch(() => 0);
  if (typeof p.avisame === "boolean") await ponerAvisame(u.id, enlace, p.avisame).catch(() => false); // lo que dejó marcado; sin marcar, nadie queda apuntado
  after(() => evento("pedir", { ref: r.numero, userId: u.id, props: { fogon: enlace } }, ctx));
  return r;
}
/* «Avísame» de un producto agotado: su lugar en la fila. Quitarse es el mismo botón. */
export async function esperarProducto(enlace: string, linea: LineaIn): Promise<{ ok: true; lugar: number } | No> {
  const u = await quien(enlace);
  if ("ok" in u) return u;
  const v = await ventaVista(enlace, null);
  if (!v) return no("Esa venta no existe.", "That sale does not exist.");
  return anotarseEnEspera(u.id, { venta: v.id, enlace, linea, modo: v.recoge ? "pickup" : "delivery" });
}
export async function dejarDeEsperar(enlace: string, producto: string): Promise<{ ok: true } | No> {
  const u = await quien(enlace);
  if ("ok" in u) return u;
  await salirDeEspera(u.id, String(producto ?? ""));
  return { ok: true };
}
/* Cambiar la hora de un pedido ya pagado: el mismo día, con lugar. */
export async function cambiarHoraPedido(numero: string, hora: string): Promise<{ ok: true; hora: { es: string; en: string } } | No> {
  if (!(await mismoOrigen())) return no("Recarga la página.", "Reload the page.");
  const u = await yo();
  return u ? cambiarMiHora(u.id, String(numero ?? ""), String(hora ?? "")) : no("Entra para cambiarlo.", "Sign in to change it.", { entrar: true });
}
/* «Avísame cuando abra» y «Seguir»: un aviso cuando este negocio prenda su próximo Fogón. Se quita en el mismo botón. */
export async function avisameVenta(enlace: string, si: boolean): Promise<{ ok: true; si: boolean } | No> {
  const u = await quien(enlace);
  if ("ok" in u) return u;
  return (await ponerAvisame(u.id, enlace, si === true)) ? { ok: true, si: si === true } : no("Esa venta no existe.", "That sale does not exist.");
}
/* El enlace que le mandó el negocio: con su cuenta pasa a ser su carrito y se paga como cualquiera. */
export async function tomarPedidoAMano(t: string): Promise<{ ok: true; pagado: boolean; enlace: string } | No> {
  if (!(await mismoOrigen())) return no("Recarga la página.", "Reload the page.");
  const u = await yo();
  if (!u) return no("Entra para pagar.", "Sign in to pay.", { entrar: true });
  if (!u.first_name) return no("Dinos tu nombre para el pedido.", "Tell us your name for the order.", { perfil: true });
  const r = await tomarEnlace(u.id, String(t ?? ""));
  if (!r.ok) return r;
  const v = await verEnlace(t);
  return v ? { ok: true, pagado: r.pagado, enlace: v.enlace } : no("Ese enlace no existe.", "That link does not exist.");
}
