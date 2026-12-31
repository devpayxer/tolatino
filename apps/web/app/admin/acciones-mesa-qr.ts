"use server";
/* C-11b · El QR de la mesa desde el Super Admin: pausarlo en un negocio y perdonar una cuenta sin pagar, con motivo. Permisos, ciudad, «nada tuyo» y registro: lib/mesa-qr-equipo.ts. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import { pausarMesasEquipo, perdonarCuentaEquipo } from "@/lib/mesa-qr-equipo";
import type { ResAdm } from "./acciones-colas";

export async function mesasPausaEquipo(negocio: string, pausar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra otra vez.", "Sign in again.") };
  const r = await pausarMesasEquipo(s, { negocio, pausar: pausar === true, motivo });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath(`/admin/negocios/${negocio}`);
  return { ok: true, mensaje: pausar === true ? E2("En pausa. No entran rondas nuevas; las cuentas abiertas se pagan.", "On hold. No new rounds; open checks can still be paid.") : E2("Listo. El negocio vuelve a recibir desde la mesa.", "Done. The business takes table orders again.") };
}
export async function mesaPerdonar(negocio: string, cuenta: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra otra vez.", "Sign in again.") };
  const r = await perdonarCuentaEquipo(s, { cuenta, motivo });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath(`/admin/negocios/${negocio}`);
  return { ok: true, mensaje: E2("Cuenta perdonada. No se movió dinero.", "Check forgiven. No money moved.") };
}
