"use server";
import { revalidatePath } from "next/cache";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { contestar } from "@/lib/derechos";
import type { EntradaContra } from "@/lib/derechos-comun";

/* 24 dic · Contestar un aviso de derechos de autor (contranotificación): solo quien lo publicó; el servidor lo vuelve a comprobar. */
export async function contestarAviso(numero: string, p: EntradaContra) {
  const u = await yo();
  if (!u || !(await mismoOrigen())) return { ok: false as const, msg: { es: "Entra a tu cuenta y recarga la página.", en: "Sign in and reload the page." } };
  const r = await contestar(u.id, numero, p);
  if (r.ok) revalidatePath(`/cuenta/derechos/${numero}`);
  return r;
}
