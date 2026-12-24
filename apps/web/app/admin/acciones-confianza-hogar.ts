"use server";
/* Hogar H-3 · Negocio 360 › Confianza: el equipo retira una declaración que no es cierta, o la devuelve. neg:editar, la ciudad de quien actúa, nunca sobre su propio negocio, con
   motivo (el negocio lo lee en su panel) y auditoría en la misma transacción. Desde aquí nadie marca nada como verificado: eso es la cola Licencias. */
import { revalidatePath } from "next/cache";
import { auditar, staff } from "@/lib/admin";
import { tx } from "@/lib/db";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import { esSuNegocio } from "@/lib/su-persona";
import type { ResAdm } from "./acciones-colas";

export async function declaracionQuitar(negocio: string, id: string, quitar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
  const s = await staff();
  if (!s || !s.puede("neg", "editar")) return no(E2("Tu rol no puede hacer esto.", "Your role can't do this."));
  const m = typeof motivo === "string" ? motivo.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300) : "";
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  if (typeof negocio !== "string" || !/^\d{1,18}$/.test(String(id))) return no(E2("Esa declaración ya no está.", "That declaration is gone."));
  const r = await tx(async (c) => {
    const d = (await c.query<{ clase: string; status: string; ciudad: string }>(
      `select d.class as clase, d.status, d.city_id as ciudad from business_declarations d join businesses b on b.id = d.business_id
        where d.id = $1::bigint and d.business_id = $2 and (cardinality($3::text[]) = 0 or b.city_id = any($3::text[])) for update of d`, [id, negocio, s.cities])).rows[0];
    if (!d || d.status !== (quitar ? "on" : "removed")) return E2("Esa declaración ya no está.", "That declaration is gone.");
    if (await esSuNegocio(c, s.id, negocio)) return E2("Este negocio es tuyo: lo hace otra persona del equipo.", "This business is yours: someone else on the team does it.");
    // Devolverla no la declara por el negocio: queda libre para que él la vuelva a poner.
    await c.query(quitar ? `update business_declarations set status = 'removed', removed_by = $2::uuid, removed_reason = $3, updated_at = now() where id = $1::bigint`
      : `update business_declarations set status = 'withdrawn', removed_by = null, removed_reason = null, updated_at = now() where id = $1::bigint and $2::uuid is not null and $3::text is not null`, [id, s.id, m]);
    await auditar(c, { actor: s.id, action: quitar ? "negocio.declaracion_quitar" : "negocio.declaracion_devolver", targetKind: "business", targetId: negocio, city: d.ciudad, reason: m, before: { declaracion: quitar ? "declarada" : "retirada" }, after: { declaracion: quitar ? "retirada" : "libre para declarar", ref: { clase: d.clase, id } } });
    return null;
  });
  if (r) return no(r);
  revalidatePath(`/admin/negocios/${negocio}`);
  return { ok: true, mensaje: quitar ? E2("Retirada. El negocio ve el motivo en su panel.", "Removed. The business sees the reason in its dashboard.") : E2("Lista: el negocio ya puede declararla otra vez.", "Done: the business can declare it again.") };
}
