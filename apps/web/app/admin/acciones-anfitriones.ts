"use server";
/* Super Admin › Contenido › Anfitriones (decisión AO): encender y apagar cada voz y editar su estilo, los tipos de publicación, la pregunta del día,
   el control por ciudad y «Pausar a todos». Todo lo decide lib/anfitriones.ts (permiso, límites y auditoría con motivo). Nada aquí llama al modelo. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { ciudadCambiar, pausarTodos, preguntaAgregar, preguntaRetirar, tipoCambiar, vozCambiar, type ResAnf } from "@/lib/anfitriones";
import { fuenteEstado, fuenteGuardar, probarFuente, type PruebaFuente } from "@/lib/anfitriones-fuentes";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ResAdm } from "./acciones-colas";

// «Probar» además devuelve su desglose (cuántas trajo, con enlace, entrarían y por qué se descartarían): solo números y nombres de alojador.
type ConPrueba = { prueba?: PruebaFuente };
const fin = async (r: ResAnf & ConPrueba): Promise<ResAdm & ConPrueba> => {
  if (r.ok) revalidatePath("/admin/contenido");
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const p = r.prueba ? { prueba: r.prueba } : {};
  return r.ok ? { ok: true, mensaje: r.mensaje, ...p } : { ok: false, mensaje: r.mensaje ?? E2("No se pudo.", "It didn’t work."), ...p };
};
const sinRol = async (): Promise<ResAdm> => { const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { ok: false, mensaje: E2("Tu rol no puede hacer esto.", "Your role can't do this.") }; };

export async function anfVoz(id: string, p: { active?: boolean; style?: string }, motivo: string): Promise<ResAdm> {
  const s = await staff();
  if (!s) return sinRol();
  return fin(await vozCambiar(s, String(id ?? ""), { active: typeof p?.active === "boolean" ? p.active : undefined, style: typeof p?.style === "string" ? p.style : undefined }, String(motivo ?? "")));
}
export async function anfTipo(key: string, active: boolean, motivo: string): Promise<ResAdm> {
  const s = await staff();
  if (!s) return sinRol();
  return fin(await tipoCambiar(s, String(key ?? ""), active === true, String(motivo ?? "")));
}
export async function anfPregunta(body: string, voz: string, motivo: string): Promise<ResAdm> {
  const s = await staff();
  if (!s) return sinRol();
  return fin(await preguntaAgregar(s, String(body ?? ""), String(voz ?? ""), String(motivo ?? "")));
}
export async function anfPreguntaRetirar(id: string, motivo: string): Promise<ResAdm> {
  const s = await staff();
  if (!s) return sinRol();
  return fin(await preguntaRetirar(s, String(id ?? ""), String(motivo ?? "")));
}
export async function anfCiudad(ciudad: string, mode: string, mp: number, mr: number, motivo: string): Promise<ResAdm> {
  const s = await staff();
  if (!s) return sinRol();
  return fin(await ciudadCambiar(s, String(ciudad ?? ""), { mode: String(mode ?? ""), mp: Number(mp), mr: Number(mr) }, String(motivo ?? "")));
}
export async function anfPausa(pausa: boolean, motivo: string): Promise<ResAdm> {
  const s = await staff();
  if (!s) return sinRol();
  return fin(await pausarTodos(s, pausa === true, String(motivo ?? "")));
}

/* 5b · Fuentes de noticias: alta o edición (la URL con las reglas del lector), encender, apagar o retirar, y «Probar» (una lectura). */
export async function anfFuente(id: string | null, d: { nombre: string; url: string; pais: string; tema: string; lang: string; veto: string }, motivo: string): Promise<ResAdm> {
  const s = await staff();
  if (!s) return sinRol();
  const t = (x: unknown, n: number) => String(x ?? "").slice(0, n);
  return fin(await fuenteGuardar(s, id == null ? null : t(id, 20), { nombre: t(d?.nombre, 80), url: t(d?.url, 600), pais: t(d?.pais, 4), tema: t(d?.tema, 20), lang: t(d?.lang, 4), veto: t(d?.veto, 1500) }, String(motivo ?? "")));
}
export async function anfFuenteEstado(id: string, estado: string, motivo: string): Promise<ResAdm> {
  const s = await staff();
  if (!s) return sinRol();
  return fin(await fuenteEstado(s, String(id ?? "").slice(0, 20), String(estado ?? ""), String(motivo ?? "")));
}
export async function anfFuenteProbar(id: string): Promise<ResAdm & ConPrueba> {
  const s = await staff();
  if (!s) return sinRol();
  return fin(await probarFuente(s, String(id ?? "").slice(0, 20)));
}
