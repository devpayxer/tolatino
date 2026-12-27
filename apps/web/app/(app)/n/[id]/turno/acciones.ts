"use server";
/* Ig-6 · Apartar un turno: mismo sitio y con sesión; todo lo demás lo decide la base (aid_turno_apartar). */
import { mismoOrigen, yo } from "@/lib/cuenta";
import { apartarTurno } from "@/lib/turnos";
import { msgTurno } from "@/lib/turnos-comun";

type Bi = { es: string; en: string };
export async function turnoApartar(x: { negocio: string; ymd: string; min: number; apodo: string; cuantos: number }): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen()) || !x || typeof x !== "object") return { ok: false, msg: msgTurno("no") };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para apartar tu turno.", en: "Sign in to book your turn." } };
  const r = await apartarTurno(u.id, x);
  return r === "ok" ? { ok: true } : { ok: false, msg: msgTurno(r) };
}
