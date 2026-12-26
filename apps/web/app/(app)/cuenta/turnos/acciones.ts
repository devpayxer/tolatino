"use server";
/* Mi cuenta › Mis turnos: cancelar el propio (Ig-6). */
import { mismoOrigen, yo } from "@/lib/cuenta";
import { cancelarTurno } from "@/lib/turnos";

export async function turnoCancelar(id: string): Promise<{ ok: boolean }> {
  if (!(await mismoOrigen())) return { ok: false };
  const u = await yo();
  return { ok: !!u && (await cancelarTurno(u.id, String(id ?? ""))) };
}
