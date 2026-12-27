"use server";
/* 9al-13 · Super Admin › Colas › Constancias RAMP: ver el archivo (enlace de 5 minutos), aprobar, rechazar con motivo y revocar una aprobada. El permiso es el de
   los papeles de los repartidores (Repartidores › aprobar, en su ciudad), el mismo que abre un documento; la base lo repite todo (alcohol_ramp_revisar y
   alcohol_ramp_revocar: equipo activo de la ciudad, nunca de su propio negocio ni su propia constancia) y aquí se pregunta antes (rampEsSuya), también
   para ver el archivo. Una sola persona decide: 0443 no pide segunda firma
   para la RAMP (la licencia de licor sí, y va por su cola). La nota de quien decide (3 a 300) va como `reason` de su auditoría, en la MISMA transacción. */
import { revalidatePath } from "next/cache";
import { auditar, staff } from "@/lib/admin";
import { revisarRamp, revocarRamp, RECHAZOS_RAMP } from "@/lib/alcohol-entrega";
import { enlaceRamp, rampEsSuya } from "@/lib/alcohol-ramp";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ResAdm } from "./acciones-colas";

const ID = /^[0-9]{1,18}$/;
const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const notaDe = (m: unknown) => { const x = String(m ?? "").replace(/\s+/g, " ").trim(); return x.length >= 3 && x.length <= 300 ? x : null; };
const listo = () => { revalidatePath("/admin/colas/ramp"); revalidatePath("/admin/repartidores"); };

export async function rampEnlace(id: string): Promise<{ ok: true; url: string } | { ok: false; mensaje: string }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("dlv", "aprobar")) return { ok: false, mensaje: E2("Tu rol ve la cola, pero no abre las constancias: las abre quien las revisa.", "Your role sees the queue but does not open certificates: whoever reviews them does.") };
  if (await rampEsSuya(s.id, String(id ?? ""))) return { ok: false, mensaje: E2("Esta constancia es de un negocio tuyo o tuya: la revisa otra persona del equipo.", "This certificate belongs to a business of yours or to you: another team member reviews it.") };
  const e = await enlaceRamp(s, String(id ?? ""));
  return e ? { ok: true, url: e.url } : { ok: false, mensaje: E2("Esa constancia ya no está.", "That certificate is no longer there.") };
}

export async function rampRevisar(id: string, aprobar: boolean, rechazo: string | null, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("dlv", "aprobar")) return no(E2("Tu rol no revisa constancias.", "Your role does not review certificates."));
  if (!ID.test(String(id ?? ""))) return no(E2("Esa constancia ya no está.", "That certificate is no longer there."));
  const n = notaDe(nota);
  if (!n) return no(E2("Escribe tu nota (de 3 a 300 letras): queda en la auditoría.", "Write your note (3 to 300 characters): it stays in the audit log."));
  if (await rampEsSuya(s.id, String(id))) return no(E2("Esta constancia es de un negocio tuyo o tuya: la revisa otra persona del equipo.", "This certificate belongs to a business of yours or to you: another team member reviews it."));
  if (aprobar !== true && rechazo === "menores") {
    const h = await (await import("@/lib/retencion-papel")).retenerDesdeCola(s, "constancia", String(id ?? ""), n);
    if (!h.ok) return no(es ? h.msg.es : h.msg.en);
    listo();
    return { ok: true, mensaje: E2("Quitado y conservado aparte. Lo decide un Admin.", "Removed and kept separately. An Admin decides.") };
  }
  const ok = aprobar === true, motivo = !ok && typeof rechazo === "string" && Object.hasOwn(RECHAZOS_RAMP, rechazo) ? rechazo : null;
  if (!ok && !motivo) return no(E2("Elige el motivo del rechazo.", "Choose the reason for the rejection."));
  const r = await revisarRamp(s.id, String(id), ok, motivo, (c, x) => auditar(c, { actor: s.id, action: ok ? "repartidor.ramp.aprobar" : "repartidor.ramp.rechazar", targetKind: "alcohol_ramp", targetId: x.id,
    after: { constancia: "RAMP", resultado: ok ? "aprobada" : "rechazada", ...(motivo ? { motivo: RECHAZOS_RAMP[motivo]!.es } : {}), ref: { constancia: x.id } }, reason: n }));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, mensaje: ok ? E2("Aprobada: desde ya puede llevar alcohol de ese negocio. Quedó en la auditoría.", "Approved: from now on they can carry that business’s alcohol. It’s in the audit log.")
    : E2("Rechazada con el motivo que elegiste. El negocio y el repartidor lo ven. Quedó en la auditoría.", "Rejected with the reason you chose. The business and the driver see it. It’s in the audit log.") };
}

export async function rampRevocar(id: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("dlv", "aprobar")) return no(E2("Tu rol no revoca constancias.", "Your role does not revoke certificates."));
  if (!ID.test(String(id ?? ""))) return no(E2("Esa constancia ya no está.", "That certificate is no longer there."));
  const n = notaDe(nota);
  if (!n) return no(E2("Escribe tu nota (de 3 a 300 letras): queda en la auditoría.", "Write your note (3 to 300 characters): it stays in the audit log."));
  if (await rampEsSuya(s.id, String(id))) return no(E2("Esta constancia es de un negocio tuyo o tuya: la revoca otra persona del equipo.", "This certificate belongs to a business of yours or to you: another team member revokes it."));
  const r = await revocarRamp(s.id, String(id), (c, x) => auditar(c, { actor: s.id, action: "repartidor.ramp.revocar", targetKind: "alcohol_ramp", targetId: x.id, after: { constancia: "RAMP", resultado: "revocada", ref: { constancia: x.id } }, reason: n }));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, mensaje: E2("Revocada: desde ya no lleva alcohol de ese negocio. Quedó en la auditoría.", "Revoked: from now on they don’t carry that business’s alcohol. It’s in the audit log.") };
}
