"use server";
/* Ig-7 · Lo que hace el público en un aviso de velorio: «Quitar este aviso» (sin cuenta) y guardarlo (con cuenta). Decide la base (1030). */
import { ipCliente, mismoOrigen, SIN_IP, yo } from "@/lib/cuenta";
import { huella } from "@/lib/cifrado";
import { redDeIp } from "@/lib/link-ip";
import { guardarVelorio, quitarVelorio } from "@/lib/velorio";
import type { MotivoQuitar } from "@/lib/velorio-comun";

export async function velorioQuitar(id: string, motivo: MotivoQuitar): Promise<{ ok: boolean; cola?: boolean }> {
  if (!(await mismoOrigen()) || typeof id !== "string" || typeof motivo !== "string") return { ok: false };
  const ip = await ipCliente(), red = ip && ip !== SIN_IP ? redDeIp(ip) : null; // sin IP conocida no hay «mismo origen»: solo cuentan los topes
  const r = await quitarVelorio(id, motivo, red ? huella(`velorio:${red}`) : null);
  return r === "no" ? { ok: false } : { ok: true, cola: r === "cola" };
}
export async function velorioGuardar(id: string): Promise<{ ok: boolean; on?: boolean; entrar?: boolean }> {
  if (!(await mismoOrigen()) || typeof id !== "string") return { ok: false };
  const u = await yo();
  if (!u) return { ok: false, entrar: true };
  const on = await guardarVelorio(id, u.id);
  return on === null ? { ok: false } : { ok: true, on };
}
