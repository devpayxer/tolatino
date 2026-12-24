"use server";
/* C-6, pieza 8 · Leer la carta de una foto (Lo que vendes › Menú). Cada acción: mismo sitio y persona del negocio con «Lo que vendes» (parte cat), como acciones-menu.ts; quien solo
   mira no empieza, no aplica y no descarta. Lo que llega se valida en lib/carta-foto.ts, y lo que cambia el menú deja su línea en la auditoría. */
import { after } from "next/server";
import { aplicarCarta, descartarCarta, empezarLectura, leerCarta, verCarta, type VistaCarta } from "@/lib/carta-foto";
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { Res } from "./acciones";

const SIN_ACCESO = { ok: false as const, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
async function entrar(id: unknown): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, "cat") : null;
}

/* La lectura abierta (o la que se pide): para volver a entrar y para esperar. */
export async function cartaVer(negocio: string, lectura?: string | null): Promise<VistaCarta | null> {
  const a = await entrar(negocio);
  return a ? verCarta(a.negocio, typeof lectura === "string" ? lectura : null) : null;
}
export async function cartaEmpezar(negocio: string, fotos: string[]): Promise<{ ok: true; id: string } | Extract<Res, { ok: false }>> {
  const a = await entrar(negocio);
  if (!a || a.soloVer) return SIN_ACCESO;
  const r = await empezarLectura(a.negocio, a.yo.id, fotos);
  if (r.ok) { const n = a.negocio.id; after(() => leerCarta(n, r.id)); }   // se contesta ya; leer tarda
  return r;
}
export async function cartaAplicar(negocio: string, lectura: string, p: unknown): Promise<{ ok: true; platos: number } | Extract<Res, { ok: false }>> {
  const a = await entrar(negocio);
  if (!a || a.soloVer) return SIN_ACCESO;
  return aplicarCarta(a.negocio, a.yo.id, lectura, p);
}
export async function cartaDescartar(negocio: string, lectura: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a || a.soloVer) return SIN_ACCESO;
  return descartarCarta(a.negocio, a.yo.id, lectura);
}
