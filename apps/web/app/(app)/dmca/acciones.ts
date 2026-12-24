"use server";
/* 24 dic (carril Confianza, pieza 2) · /dmca: mandar el aviso y confirmar su correo, con o sin cuenta. Mismo origen y topes por conexión (lib/derechos.ts). */
import { headers } from "next/headers";
import { mismoOrigen } from "@/lib/cuenta";
import type { EntradaAviso } from "@/lib/derechos-comun";
import { confirmarAviso, mandarAviso, type ResAviso } from "@/lib/derechos";
import { conexionLink } from "@/lib/link-ip";

const FUERA = { ok: false as const, msg: { es: "No se pudo. Recarga la página e inténtalo otra vez.", en: "Could not do it. Reload the page and try again." } };
export async function enviarAviso(p: EntradaAviso, en: boolean): Promise<ResAviso> {
  if (!(await mismoOrigen())) return FUERA;
  const h = await headers();
  return mandarAviso(p, { host: h.get("x-forwarded-host") || h.get("host"), conexion: await conexionLink(), en: en === true });
}
export async function confirmar(token: string) {
  if (!(await mismoOrigen())) return FUERA;
  return confirmarAviso(token);
}
