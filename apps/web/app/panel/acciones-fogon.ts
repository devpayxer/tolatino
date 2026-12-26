"use server";
/* F-3 (plan docs/diseno/plan/fogon-f3.md) · Las acciones del Fogón en el panel del negocio. Todas piden «Hoy y pedidos» (ord) y la base decide lo demás (lib/fogon-panel.ts deja su auditoría). */
import { mismoOrigen } from "@/lib/cuenta";
import { guardarBorrador, publicarVenta, type VentaIn } from "@/lib/fogon-panel";
import { sumarHechas } from "@/lib/fogon-panel-lee";
import { accesoPanel } from "@/lib/panel";
import type { Res } from "./acciones";

const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
const entrar = async (id: unknown) => ((await mismoOrigen()) && typeof id === "string" ? accesoPanel(id, "ord") : null);

export async function fogonGuardar(negocio: string, id: string | null, v: VentaIn): Promise<Res & { id?: string }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await guardarBorrador(a.negocio.id, a.yo.id, typeof id === "string" ? id : null, v);
  return r.ok ? { ok: true, id: r.id } : { ok: false, mensaje: r.msg };
}
export async function fogonPrender(negocio: string, id: string): Promise<Res & { enlace?: string }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await publicarVenta(a.negocio.id, a.yo.id, String(id ?? ""));
  return r.ok ? { ok: true, enlace: r.enlace } : { ok: false, mensaje: r.msg };
}
/* «Hechas» de un producto en un día: suma o corrige. */
export async function fogonHechas(negocio: string, producto: string, dia: string, mas: number): Promise<Res & { hechas?: number }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await sumarHechas(a.negocio.id, String(producto ?? ""), String(dia ?? ""), Number(mas));
  return r.ok ? { ok: true, hechas: r.hechas } : { ok: false, mensaje: r.msg };
}
