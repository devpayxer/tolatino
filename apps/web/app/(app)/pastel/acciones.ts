"use server";
/* C-7c (plan docs/diseno/plan/comida-parte-2.md) · Lo que hace el cliente con un pastel a la medida: pedir precio, pedirlo otra vez, cambiar de fecha, retirarlo y pagarlo. Decide el servidor
   (lib/medida.ts); sin cuenta se mira, para pedir hay que entrar. */
import { after } from "next/server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { ENTORNO } from "@/lib/entorno";
import { contexto, evento } from "@/lib/eventos";
import { ACEPTABLES, aceptar, contextoAceptar } from "@/lib/legal";
import * as M from "@/lib/medida";

type No = M.NoMedida;
const no = (es: string, en: string, x: Partial<No> = {}): No => ({ ok: false, msg: { es, en }, ...x });
const ORIGEN = no("Recarga la página.", "Reload the page.");
/* La persona, con su nombre: el negocio la llama así al entregar. */
async function quien(): Promise<{ id: string } | No> {
  const u = await yo();
  if (!u) return no("Entra para pedir precio.", "Sign in to ask for a price.", { entrar: true });
  return u.first_name ? { id: u.id } : no("Dinos tu nombre para el pedido.", "Tell us your name for the order.", { perfil: true });
}
export async function pedir(i: M.PedirIn, de: string | null): Promise<{ ok: true; id: string } | No> {
  if (!(await mismoOrigen())) return ORIGEN;
  const u = await quien();
  if ("ok" in u) return u;
  return de ? M.pedirOtraVez(u.id, String(de), i) : M.pedirPrecio(u.id, i);
}
export async function pedirIgual(id: string): Promise<{ ok: true; id: string } | No> {
  if (!(await mismoOrigen())) return ORIGEN;
  const u = await quien();
  return "ok" in u ? u : M.repetir(u.id, String(id));
}
export async function cambiarFecha(id: string, fecha: string, hora: string): Promise<{ ok: true } | No> {
  if (!(await mismoOrigen())) return ORIGEN;
  const u = await quien();
  return "ok" in u ? u : M.otraFecha(u.id, String(id), fecha, hora);
}
export async function yaNo(id: string): Promise<{ ok: true } | No> {
  if (!(await mismoOrigen())) return ORIGEN;
  const u = await quien();
  return "ok" in u ? u : M.retirar(u.id, String(id));
}
/* La cuenta con lo que va eligiendo (dirección, propina). Solo lee. */
export async function cuentaPastel(id: string, x: M.EntregaMedida) {
  if (!(await mismoOrigen())) return ORIGEN;
  const u = await quien();
  return "ok" in u ? u : M.pagoMedida(u.id, String(id), x ?? {});
}
export async function pagarPastel(p: M.PagarMedidaIn): Promise<{ ok: true; numero: string; cobro: "cobrado" | "pendiente" } | No> {
  if (!(await mismoOrigen())) return ORIGEN;
  const u = await quien();
  if ("ok" in u) return u;
  const ctx = await contexto(), r = await M.pagarMedida(u.id, p, ENTORNO);
  if (!r.ok) return r;
  // 9e · Al pagar acepta los Términos y la Privacidad vigentes, como en cualquier pedido.
  const a = await contextoAceptar();
  await aceptar(u.id, ACEPTABLES, { via: "primer_pedido", app: a.app, ipHash: a.ipHash }).catch(() => 0);
  after(() => evento("pedir", { ref: r.numero, userId: u.id, props: { medida: true } }, ctx));
  return r;
}
