"use server";
/* 9a-adm · Super Admin › Eventos y boletos › Incidencias de puerta y Auditoría de la puerta. Cada acción obtiene el Staff con requerir("evt", …) ANTES de llamar a
   lib/puerta-flujo.ts (que además mira el permiso y las ciudades, y la base, que sea del equipo): estado y nota piden evt:aprobar; exportar, evt:exportar con motivo
   (queda en door_exports y en la auditoría del equipo). La nota interna solo la escribe y la lee el equipo: al negocio le llega el mensaje, nunca la nota. */
import { revalidatePath } from "next/cache";
import { requerir } from "@/lib/admin";
import { mismoOrigen } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import { decidirTelefonoAdmin } from "@/lib/puerta-aparatos";
import { negocioDeIncidencia } from "@/lib/puerta-admin";
import { esSuNegocio } from "@/lib/su-persona";
import { estadoIncidencia, exportarAdmin, notaIncidencia, type TipoExport } from "@/lib/puerta-flujo";
import type { ResAdm } from "./acciones-colas";

const ID = /^\d{1,18}$/;
const bi = async () => { const es = (await idioma()) !== "en"; return { es, E2: (a: string, b: string) => dosIdiomas(es, a, b) }; };
const listo = (id?: string) => { revalidatePath("/admin/eventos/puerta/incidencias"); if (id) revalidatePath(`/admin/eventos/puerta/incidencias?id=${id}`); };
const quitaControl = (m: unknown, max: number) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, max) : "");

/* Cambiar el estado (en revisión · esperando al negocio · resuelta con motivo) y/o quedársela o pasarla a otra persona del equipo. «Resuelta» es final (la base). */
export async function puertaIncEstado(id: string, estado: "en_revision" | "esperando_negocio" | "resuelta" | null, dueno: string | null, motivo: string): Promise<ResAdm> {
  const { E2 } = await bi();
  const s = await requerir("evt", "aprobar");
  if (!(await mismoOrigen())) return { ok: false, mensaje: E2("No permitido.", "Not allowed.") };
  if (!ID.test(String(id))) return { ok: false, mensaje: E2("Esa incidencia no existe.", "That incident does not exist.") };
  if (estado !== null && !["en_revision", "esperando_negocio", "resuelta"].includes(String(estado))) return { ok: false, mensaje: E2("Ese estado no existe.", "That status does not exist.") };
  if (await esSuNegocio(db(), s.id, await negocioDeIncidencia(String(id)))) return { ok: false, mensaje: E2("Esta incidencia es de un negocio tuyo: la decide otra persona del equipo.", "This incident is about a business of yours: another team member decides it.") };
  // A quién se la pasa (evt:aprobar, de esa ciudad y que no sea de ese negocio) y quién la decide: lo exige la base (puerta_puede_decidir en puerta_incidencia_admin).
  const r = await estadoIncidencia(s, String(id), estado, dueno === null ? null : String(dueno), quitaControl(motivo, 300));
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  listo(String(id));
  return { ok: true, mensaje: estado === "resuelta" ? E2("Resuelta. Ya no cambia más y queda en la auditoría.", "Resolved. It does not change anymore and stays in the audit log.") : dueno ? E2("Listo. Queda con esa persona.", "Done. It is now with that person.") : E2("Estado cambiado. Queda en la auditoría.", "Status changed. It stays in the audit log.") };
}

/* Escribir en la línea de tiempo: la nota interna (solo el equipo) o el mensaje al negocio (el negocio lo ve y puede contestar). */
export async function puertaIncNota(id: string, tipo: "nota_interna" | "mensaje_negocio", texto: string): Promise<ResAdm> {
  const { E2 } = await bi();
  const s = await requerir("evt", "aprobar");
  if (!(await mismoOrigen())) return { ok: false, mensaje: E2("No permitido.", "Not allowed.") };
  if (!ID.test(String(id)) || (tipo !== "nota_interna" && tipo !== "mensaje_negocio")) return { ok: false, mensaje: E2("Esa incidencia no existe.", "That incident does not exist.") };
  if (await esSuNegocio(db(), s.id, await negocioDeIncidencia(String(id)))) return { ok: false, mensaje: E2("Esta incidencia es de un negocio tuyo: la decide otra persona del equipo.", "This incident is about a business of yours: another team member decides it.") };
  const r = await notaIncidencia(s, String(id), tipo, quitaControl(texto, 1000));
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  listo(String(id));
  return { ok: true, mensaje: tipo === "nota_interna" ? E2("Nota guardada. Solo la ve el equipo.", "Note saved. Only the team sees it.") : E2("Mensaje enviado al negocio.", "Message sent to the business.") };
}

/* S-67 · Los teléfonos de la puerta: permitir uno que espera, negarlo, o permitir otra vez uno revocado. evt:aprobar, con motivo (cómo se comprobó quién es), nunca lo suyo y auditado
   (lib/puerta-aparatos.ts). Es la salida del dueño que perdió su único teléfono y no tiene llave de acceso. */
export async function puertaTelefono(que: "permitir" | "negar" | "reabrir", id: string, motivo: string): Promise<ResAdm> {
  const { E2 } = await bi();
  const s = await requerir("evt", "aprobar");
  if (!(await mismoOrigen())) return { ok: false, mensaje: E2("No permitido.", "Not allowed.") };
  const r = await decidirTelefonoAdmin(s, que, String(id), quitaControl(motivo, 300));
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath("/admin/eventos/puerta");
  return { ok: true, mensaje: que === "negar" ? E2("Listo. Ese teléfono no abre y queda en la auditoría.", "Done. That phone cannot open and it stays in the audit log.") : E2("Permitido. Le avisamos a la persona y queda en la auditoría.", "Allowed. We told the person and it stays in the audit log.") };
}

/* Exportar un CSV de la auditoría de una fecha: evt:exportar y motivo; sin teléfonos ni correos. El servidor devuelve el aviso si llegó al tope de filas. */
export type ResExport = { ok: true; csv: string; nombre: string; filas: number; aviso: string | null } | { ok: false; mensaje: string };
export async function puertaExportar(fecha: string, tipo: TipoExport, motivo: string): Promise<ResExport> {
  const { es, E2 } = await bi();
  const s = await requerir("evt", "exportar");
  if (!(await mismoOrigen())) return { ok: false, mensaje: E2("No permitido.", "Not allowed.") };
  const r = await exportarAdmin(s, String(fecha), tipo, quitaControl(motivo, 300));
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  return { ok: true, csv: r.csv, nombre: `puerta-${tipo}-${fecha}.csv`, filas: r.filas, aviso: r.aviso ? (es ? r.aviso.es : r.aviso.en) : null };
}
