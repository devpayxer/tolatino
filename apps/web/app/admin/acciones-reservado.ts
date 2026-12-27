"use server";
/* Seguridad · S-99 · «Abrir con motivo» de una ficha o una fila reservada, de cualquier clase. El permiso, la ciudad, el motivo, los 10 minutos y el rastro los pone
   lib/sistema/vidrio.ts abrirCaso(); aquí solo se pregunta quién es y se dice en su idioma. */
import { staff } from "@/lib/admin";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { abrirCaso, esClaseCaso } from "@/lib/sistema/vidrio";

export async function abrirReservado(clase: string, id: string, motivo: string): Promise<{ ok: true; mensaje?: string } | { ok: false; mensaje: string }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra con tu cuenta del equipo.", "Sign in with your team account.") };
  if (!esClaseCaso(clase)) return { ok: false, mensaje: E2("Ese caso no existe o tu rol no lo ve.", "That case does not exist, or your role cannot see it.") };
  const r = await abrirCaso(s, clase, String(id ?? "").slice(0, 200), String(motivo ?? ""));
  return { ok: r.ok, mensaje: E2(r.msg.es, r.msg.en) };
}
