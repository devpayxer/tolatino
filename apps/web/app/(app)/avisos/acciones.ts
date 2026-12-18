"use server";
/* 18 dic · La campana (APP-NOTIF): tocar un aviso lo marca leído y devuelve a dónde lleva (el href del aviso guardado, nunca uno de la pantalla);
   «Marcar todo como leído». Solo la propia persona y desde nuestra página. */
import { abrirAviso, marcarLeidos } from "@/lib/avisos";
import { mismoOrigen, yo } from "@/lib/cuenta";

export async function avisoAbrir(id: string): Promise<{ ok: boolean; href: string | null }> {
  if (!(await mismoOrigen())) return { ok: false, href: null };
  const u = await yo();
  if (!u) return { ok: false, href: null };
  return { ok: true, href: await abrirAviso(u.id, String(id ?? "").slice(0, 20)) };
}
export async function avisosLeerTodo(): Promise<{ ok: boolean }> {
  if (!(await mismoOrigen())) return { ok: false };
  const u = await yo();
  if (!u) return { ok: false };
  await marcarLeidos(u.id);
  return { ok: true };
}
