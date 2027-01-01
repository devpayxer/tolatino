"use server";
/* C-11b · El QR de la mesa, desde el panel. Mismo sitio, miembro activo del negocio, y su parte: encenderlo y las mesas van con «Lo que vendes» (cat); las rondas y las cuentas, con «Hoy y pedidos» (ord);
   devolver, con «Cobros» (pay). Los montos los calcula la base. */
import { mismoOrigen } from "@/lib/cuenta";
import type { DevueltoVisto } from "@/lib/cobros";
import { devolverMesa } from "@/lib/mesa-qr-cobro";
import { cerrarCuenta, encenderMesas, guardarMesa, pasoRonda, quitarPlato } from "@/lib/mesa-qr-panel";
import { accesoPanel } from "@/lib/panel";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const r2 = (r: { ok: true } | { ok: false; msg: { es: string; en: string } }): Res => (r.ok ? { ok: true } : { ok: false, mensaje: r.msg });
async function entrar(id: unknown, parte: "ord" | "cat" | "pay") { if (!(await mismoOrigen())) return null; return typeof id === "string" ? accesoPanel(id, parte) : null; }

export async function mesasEncender(id: string, activo: boolean): Promise<Res> {
  const a = await entrar(id, "cat"); if (!a) return SIN_ACCESO;
  return r2(await encenderMesas(a.negocio.id, a.yo.id, activo === true));
}
export async function mesaGuardar(id: string, x: { id?: string | null; nombre?: string; activa?: boolean; codigoNuevo?: boolean }): Promise<Res> {
  const a = await entrar(id, "cat"); if (!a) return SIN_ACCESO;
  if (!x || typeof x !== "object") return no("Revisa la mesa.", "Check the table.");
  return r2(await guardarMesa(a.negocio.id, a.yo.id, x));
}
export async function mesaRonda(id: string, ronda: string, paso: string, motivo?: string): Promise<Res> {
  const a = await entrar(id, "ord"); if (!a) return SIN_ACCESO;
  return r2(await pasoRonda(a.negocio.id, String(ronda ?? ""), String(paso ?? ""), motivo));
}
export async function mesaQuitarPlato(id: string, linea: string, motivo: string): Promise<Res> {
  const a = await entrar(id, "ord"); if (!a) return SIN_ACCESO;
  return r2(await quitarPlato(a.negocio.id, a.yo.id, String(linea ?? ""), String(motivo ?? "")));
}
export async function mesaCerrar(id: string, cuenta: string, como: string, motivo: string): Promise<Res> {
  const a = await entrar(id, "ord"); if (!a) return SIN_ACCESO;
  return r2(await cerrarCuenta(a.negocio.id, a.yo.id, String(cuenta ?? ""), String(como ?? ""), String(motivo ?? "")));
}
export async function mesaDevolver(id: string, numero: string, x: { centavos: number; motivo: string; visto: DevueltoVisto; clave: string }): Promise<Res> {
  const a = await entrar(id, "pay"); if (!a) return SIN_ACCESO;
  if (!x || typeof x !== "object") return no("Revisa cuánto devuelves.", "Check how much you refund.");
  return r2(await devolverMesa(a.negocio.id, String(numero ?? ""), { centavos: x.centavos, motivo: x.motivo, visto: x.visto, clave: x.clave, actorId: a.yo.id }));
}
