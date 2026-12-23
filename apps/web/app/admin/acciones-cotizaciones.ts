"use server";
/* C-2a (19 dic) · Super Admin › Colas › Cotizaciones y piezas: cerrar una solicitud (pq o pz) que sigue abierta. Motivo de una lista cerrada (lo ven la persona y los
   negocios) y nota interna de 3 a 300 letras (solo la auditoría). Se cierra en UNA transacción con su fila de auditoría (solo inserción): la solicitud pasa a
   «cancelled» con la marca de quién la cerró y la clave del motivo (form.cierre: /pre/[num] dice «La cerró el equipo de To'Latino» y el motivo) y los
   destinos vivos a «closed»; nada se borra. Después, el aviso a la persona y a cada negocio que tenía el aviso vivo. Solo se cierra una solicitud abierta:
   «sent» o «answered» con al menos un destino vivo (DESTINO_VIVO, la misma regla del detalle; los vencimientos se miran dentro de la transacción, con la
   fila tomada). Una ya elegida (cita o apartado), vencida o cancelada no se cierra. Permiso: Colas › aprobar, y la ciudad de la solicitud tiene que ser
   de las del rol. Si la pidió su persona, o va a un negocio suyo, la decide otra persona del equipo (lib/su-persona.ts). */
import { revalidatePath } from "next/cache";
import { auditar, staff } from "@/lib/admin";
import { txAcceso } from "@/lib/acceso-db";
import { avisar, avisarNegocio } from "@/lib/avisos";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { DESTINO_VIVO } from "@/lib/fotos-privadas";
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";
import { MOTIVOS_CIERRE, NUM_COT, avisoCierreNegocio, avisoCierrePersona } from "@/lib/admin-cotizaciones-comun";
import type { ResAdm } from "./acciones-colas";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const notaDe = (m: unknown) => { const x = String(m ?? "").replace(/\s+/g, " ").trim(); return x.length >= 3 && x.length <= 300 ? x : null; };

export async function cotizacionCerrar(numero: string, motivo: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("colas", "aprobar")) return no(E2("Tu rol ve la lista, pero no cierra solicitudes.", "Your role sees the list but does not close requests."));
  if (!NUM_COT.test(String(numero ?? ""))) return no(E2("Esa solicitud ya no está.", "That request is no longer there."));
  const mk = typeof motivo === "string" && Object.hasOwn(MOTIVOS_CIERRE, motivo) ? motivo : null, m = mk ? MOTIVOS_CIERRE[mk]! : null;
  if (!m || !mk) return no(E2("Elige el motivo: es lo que ven la persona y los negocios.", "Choose the reason: it is what the person and the businesses see."));
  const n = notaDe(nota);
  if (!n) return no(E2("Escribe tu nota (de 3 a 300 letras): queda en la auditoría.", "Write your note (3 to 300 characters): it stays in the audit log."));
  const r = await txAcceso({ equipo: s.id }, async (c): Promise<{ error: string } | { error?: undefined; uid: string; negocios: string[] }> => {
    const q = (await c.query<{ id: string; st: string; ciudad: string; uid: string; mode: string; negocios: string[] }>(
      `select r.id::text, r.status as st, r.city_id as ciudad, r.user_id::text as uid, r.mode,
              array(select t.business_id from request_targets t where t.request_id = r.id order by t.sort, t.id) as negocios
         from service_requests r where r.number = $1 and r.mode in ('pq', 'pz', 'tr') for update of r`, [numero])).rows[0];
    if (!q || (s.cities.length > 0 && !s.cities.includes(q.ciudad))) return { error: E2("Esa solicitud ya no está.", "That request is no longer there.") };
    if (await esSuPersona(c, s.id, q.uid)) return { error: E2("Esta solicitud es tuya (de tu cuenta o de una que se juntó con la tuya): lo decide otra persona del equipo.", "This request is yours (from your account or one merged with yours): another team member decides it.") };
    if (await esSuNegocio(c, s.id, ...q.negocios)) return { error: E2("Esta solicitud va a un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "This request goes to a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.") };
    // Abierta de verdad: además del estado, algún destino sigue vivo (un plazo o un precio vencidos ya no cuentan), con la fila tomada.
    const viva = (await c.query<{ v: boolean }>(`select exists (select 1 from request_targets t join service_requests r on r.id = t.request_id where r.id = $1::bigint and ${DESTINO_VIVO}) as v`, [q.id])).rows[0]?.v === true;
    if (q.st !== "sent" && q.st !== "answered") return { error: E2("Esta solicitud ya cambió: ya no se puede cerrar.", "This request already changed: it can no longer be closed.") };
    if (!viva) return { error: E2("Esta solicitud ya venció: no hay nada que cerrar.", "This request already expired: there is nothing to close.") };
    await c.query(`update service_requests set status = 'cancelled', updated_at = now(),
                     form = coalesce(form, '{}'::jsonb) || jsonb_build_object('cierre', jsonb_build_object('por', 'equipo', 'motivo', $2::text)) where id = $1::bigint`, [q.id, mk]);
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
