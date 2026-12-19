"use server";
/* C-2a (19 dic) · Super Admin › Colas › Cotizaciones y piezas: cerrar una solicitud (pq o pz) que sigue abierta. Motivo de una lista cerrada (lo ven la persona y los
   negocios) y nota interna de 3 a 300 letras (solo la auditoría). Se cierra en UNA transacción con su fila de auditoría (solo inserción): la solicitud pasa a
   «cancelled» y los destinos vivos a «closed»; nada se borra. Después, el aviso a la persona y a cada negocio que tenía el aviso vivo. Una solicitud ya elegida
   (cita o apartado), vencida o cancelada no se cierra. Permiso: Colas › aprobar, y la ciudad de la solicitud tiene que ser de las del rol. */
import { revalidatePath } from "next/cache";
import { auditar, staff } from "@/lib/admin";
import { txAcceso } from "@/lib/acceso-db";
import { avisar, avisarNegocio } from "@/lib/avisos";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { MOTIVOS_CIERRE, NUM_COT, avisoCierreNegocio, avisoCierrePersona } from "@/lib/admin-cotizaciones-comun";
import type { ResAdm } from "./acciones-colas";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const notaDe = (m: unknown) => { const x = String(m ?? "").replace(/\s+/g, " ").trim(); return x.length >= 3 && x.length <= 300 ? x : null; };

export async function cotizacionCerrar(numero: string, motivo: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("colas", "aprobar")) return no(E2("Tu rol ve la lista, pero no cierra solicitudes.", "Your role sees the list but does not close requests."));
  if (!NUM_COT.test(String(numero ?? ""))) return no(E2("Esa solicitud ya no está.", "That request is no longer there."));
  const m = typeof motivo === "string" && Object.hasOwn(MOTIVOS_CIERRE, motivo) ? MOTIVOS_CIERRE[motivo]! : null;
  if (!m) return no(E2("Elige el motivo: es lo que ven la persona y los negocios.", "Choose the reason: it is what the person and the businesses see."));
  const n = notaDe(nota);
  if (!n) return no(E2("Escribe tu nota (de 3 a 300 letras): queda en la auditoría.", "Write your note (3 to 300 characters): it stays in the audit log."));
  const r = await txAcceso({ equipo: s.id }, async (c): Promise<{ error: string } | { error?: undefined; uid: string; negocios: string[] }> => {
    const q = (await c.query<{ id: string; st: string; ciudad: string; uid: string; mode: string }>(
      `select r.id::text, r.status as st, r.city_id as ciudad, r.user_id::text as uid, r.mode from service_requests r where r.number = $1 and r.mode in ('pq', 'pz') for update of r`, [numero])).rows[0];
    if (!q || (s.cities.length > 0 && !s.cities.includes(q.ciudad))) return { error: E2("Esa solicitud ya no está.", "That request is no longer there.") };
    if (q.st !== "sent" && q.st !== "answered") return { error: E2("Esta solicitud ya cambió: ya no se puede cerrar.", "This request already changed: it can no longer be closed.") };
    await c.query(`update service_requests set status = 'cancelled', updated_at = now() where id = $1::bigint`, [q.id]);
    const B = (await c.query<{ b: string }>(`update request_targets set status = 'closed' where request_id = $1::bigint and status in ('sent', 'rng', 'see', 'ten', 'con') returning business_id as b`, [q.id])).rows.map((x) => x.b);
    await auditar(c, { actor: s.id, action: "solicitud.cerrar", targetKind: "service_request", targetId: q.id, city: q.ciudad, before: { estado: q.st, numero },
      after: { estado: "cerrada por el equipo", numero, motivo: m.es, negocios: B.length, ref: { solicitud: q.id } }, reason: `${m.es} · ${n}` });
    return { uid: q.uid, negocios: B };
  });
  if (r.error !== undefined) return no(r.error);
  revalidatePath("/admin/colas/cotizaciones");
  const p = avisoCierrePersona(numero, m), b = avisoCierreNegocio(numero, m);
  await avisar(r.uid, "msg_equipo", { texto: p.es, texto_en: p.en }, { href: `/pre/${numero}`, ref: ["request", numero] });
  for (const x of r.negocios) await avisarNegocio(x, "biz_msg_equipo", { texto: b.es, texto_en: b.en }, { ref: ["request", numero] });
  return { ok: true, mensaje: E2("Solicitud cerrada. Avisamos a la persona y a los negocios. Quedó en la auditoría.", "Request closed. We told the person and the businesses. It is in the audit log.") };
}
