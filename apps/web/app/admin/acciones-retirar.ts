"use server";
/* ADM-20 (23 dic) · Retirar un cambio sensible que uno mismo pidió (borrar o fusionar una cuenta; fusionar, cambiar de categoría o de dueño un negocio), mientras
   nadie lo haya decidido, lo tenga tomado alguien o no. Solo quien lo pidió, con el permiso con que se pide (usr:editar o neg:editar) y su motivo. No lo aplica ni
   decide el de otra persona: eso sigue en decidirCambio (acciones-colas.ts), que exige que sea OTRA. Bloquea en el mismo orden que decidirCambio (el caso y después
   el pedido): si coinciden retirar y aplicar, gana una y la otra dice que ya se decidió. Al quedar «retirado», la ficha 360 vuelve a ofrecer el botón.
   Comparado con GitHub (quien abre una pull request la cierra sin que otro la apruebe, y queda en el historial) y con Stripe (quien pide un cambio programado lo
   cancela antes de que empiece). Guardián deshacerAntesDeQuePase. */
import { revalidatePath } from "next/cache";
import { auditar, staff } from "@/lib/admin";
import { tx } from "@/lib/db";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import type { ResAdm } from "./acciones-colas";

export async function retirarCambio(caso: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
  const s = await staff();
  if (!s) return no(E2("Tu sesión no sirve para esto.", "Your session can't do this."));
  // eslint-disable-next-line no-control-regex
  const m = typeof motivo === "string" ? motivo.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim() : "";
  if (m.length < 3 || m.length > 500) return no(E2("Escribe por qué lo retiras (de 3 a 500 letras).", "Write why you’re withdrawing it (3 to 500 characters)."));
  if (!/^\d{1,18}$/.test(String(caso))) return no(E2("Ese pedido no existe.", "That request doesn’t exist."));
  const r = await tx(async (c): Promise<{ msg: string } | { kind: string; id: string; dup: string | null }> => {
    const q = (await c.query<{ id: string; status: string; subject_id: string; city_id: string | null }>(
      `select id::text, status, subject_id, city_id from queue_items where id = $1::bigint and queue = 'cambio' and subject_kind = 'sensitive_change' for update`, [caso])).rows[0];
    const sc = q ? (await c.query<{ id: string; status: string; target_kind: string; target_id: string; suya: boolean; dup: string | null }>(
      `select id, status, target_kind, target_id, cuenta_que_queda(requested_by) = cuenta_que_queda($2::uuid) as suya, payload->>'dup' as dup from sensitive_changes where id = $1 for update`, [q.subject_id, s.id])).rows[0] : undefined;
    if (!q || !sc || (s.cities.length && (!q.city_id || !s.cities.includes(q.city_id)))) return { msg: E2("Ese pedido no existe.", "That request doesn’t exist.") };
    if (!sc.suya) return { msg: E2("Lo pidió otra persona del equipo: solo quien lo pidió lo retira.", "Another team member requested it: only the person who requested it can withdraw it.") };
    if (!s.puede(sc.target_kind === "user" ? "usr" : "neg", "editar")) return { msg: E2("Tu rol ya no pide estos cambios: tampoco los retira.", "Your role no longer requests these changes, so it can’t withdraw them.") };
    if (q.status !== "open" || sc.status !== "pending") return { msg: E2("Este cambio ya se decidió.", "This change has already been decided.") };
    await c.query(`update sensitive_changes set status = 'withdrawn', decided_by = $2, decided_at = now(), decision_reason = $3 where id = $1`, [sc.id, s.id, m]);
    await c.query(`update queue_items set status = 'decided', decision = 'retirar', reason = $2, decided_by = $3, decided_at = now() where id = $1::bigint`, [q.id, m, s.id]);
    await auditar(c, { actor: s.id, action: "cambio.retirar", targetKind: "sensitive_change", targetId: sc.id, city: q.city_id, before: { estado: "pendiente" }, after: { estado: "retirado por quien lo pidió" }, reason: m });
    return { kind: sc.target_kind, id: sc.target_id, dup: sc.dup };
  });
  if ("msg" in r) return no(r.msg);
  revalidatePath("/admin/colas"); revalidatePath("/admin");
  const ficha = r.kind === "user" ? "/admin/usuarios" : "/admin/negocios";
  revalidatePath(ficha); revalidatePath(`${ficha}/${r.id}`);
  if (r.dup) revalidatePath(`${ficha}/${r.dup}`);
  return { ok: true, mensaje: E2("Retirado. No se aplicó nada y queda en el historial.", "Withdrawn. Nothing was applied and it stays in the history.") };
}
