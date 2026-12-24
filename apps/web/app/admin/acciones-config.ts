"use server";
/* 5i · Super Admin › Sistema › Configuración: cambiar un valor del catálogo (config_keys). Solo un Admin (como el prototipo: «Solo Admin
   cambia la configuración»). El servidor decide todo en cambiarConfig (lib/config.ts): que la clave exista y se cambie aquí, que sea un
   entero dentro de sus límites (la base lo vuelve a imponer) y la AuditEntry con antes → después y el motivo. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { cambiarConfig } from "@/lib/config";
import { cambiarModelo } from "@/lib/compa/admin-compa";
import type { ResAdm } from "./acciones-colas";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { type CambioPrecio } from "@/lib/dinero-comun";

const motivoOk = (m: unknown) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 500) : "");

export async function configCambiar(key: string, valor: string, motivo: string, confirmado: CambioPrecio[] | null = null): Promise<ResAdm & { confirma?: CambioPrecio[] }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin" || !s.puede("sys", "editar")) return { ok: false, mensaje: E2("Solo un Admin cambia la configuración.", "Only an Admin changes settings.") };
  if (typeof key !== "string" || !/^[a-z0-9_]{3,60}$/.test(key)) return { ok: false, mensaje: E2("Ese valor no existe en la configuración.", "That value does not exist in the settings.") };
  const r = await cambiarConfig(s.id, key, String(valor ?? ""), motivoOk(motivo), { confirmado });
  if (!r.ok) return { ok: false, mensaje: r.en ? E2(r.msg, r.en) : r.msg, confirma: r.confirma };   // BJ (0317): el «no» de los costos de «Cobrar ahora» viene en los dos idiomas
  revalidatePath("/admin/sistema/configuracion");
  return { ok: true, mensaje: E2("Guardado. Aplica desde ahora en todas las ciudades y quedó en la auditoría.", "Saved. It applies from now on in every city and it's in the audit log.") };
}

/* 7i · Configuración › El Compa › MODELO DE CADA PAPEL: el modelo cotidiano y el del copiloto, de los encendidos en compa_models. Solo un Admin;
   cambiarModelo lo vuelve a revisar, deja la auditoría y el motivo. */
export async function configModelo(papel: string, id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin" || !s.puede("sys", "editar")) return { ok: false, mensaje: E2("Solo un Admin cambia la configuración.", "Only an Admin changes settings.") };
  const r = await cambiarModelo(s, String(papel ?? ""), String(id ?? ""), motivoOk(motivo));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  revalidatePath("/admin/sistema/configuracion");
  return { ok: true, mensaje: r.msg };
}
