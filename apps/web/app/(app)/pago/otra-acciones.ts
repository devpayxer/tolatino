"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { pagarConOtra } from "@/lib/otra-tarjeta";
import type { Verificar } from "@/lib/pagos/pasarela";

/* La persona elige otra tarjeta para algo que sigue en pie y cuya retención el banco ya soltó (lib/otra-tarjeta.ts decide). visto: el monto que la pantalla enseña. */
type Bi = { es: string; en: string };
export async function pagarOtraTarjeta(numero: string, pm: string, visto: number): Promise<{ ok: true; monto: number } | { ok: false; msg: Bi; tarjeta?: true; cambio?: true; verificar?: Verificar }> {
  const SIN = { ok: false as const, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (!(await mismoOrigen())) return SIN;
  const u = await yo(); if (!u) return SIN;
  return pagarConOtra(u.id, String(numero ?? ""), String(pm ?? ""), visto);
}
