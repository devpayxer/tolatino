"use server";
/* 24 dic (carril Confianza, pieza 2) · Super Admin › Derechos de autor: dar de alta un aviso que llegó por carta o correo, y levantar o cerrar uno ya aceptado
   (se retiró, fue un error, terminó la demanda). Las decisiones del caso viven en acciones-colas.ts. */
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auditar, staff } from "@/lib/admin";
import { colasVisibles } from "@/lib/admin-colas";
import { db, tx } from "@/lib/db";
import type { CampoAviso, CosaD, EntradaAviso } from "@/lib/derechos-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";

type Res = { ok: true; mensaje: string } | { ok: false; mensaje: string; campo?: CampoAviso };
const no = (mensaje: string, campo?: CampoAviso): Res => ({ ok: false, mensaje, ...(campo ? { campo } : {}) });
async function quien() {
  const s = await staff();
  return s && s.puede("colas", "aprobar") && colasVisibles(s).includes("dmca") ? s : null;
}
export async function altaDerechos(p: EntradaAviso, source: "carta" | "correo", en: boolean): Promise<Res> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await quien();
  if (!s) return no(E2("Tu rol no puede hacer esto.", "Your role can't do this."));
  if (source !== "carta" && source !== "correo") return no(E2("Elige cómo llegó.", "Pick how it arrived."));
  const h = await headers(), r = await (await import("@/lib/derechos")).altaAMano(p, { staff: s.id, source, host: h.get("x-forwarded-host") || h.get("host"), en: en === true, ciudades: s.cities });
  if (!r.ok) return no(E2(r.msg.es, r.msg.en), r.campo);
  await auditar(db(), { actor: s.id, action: "derechos.alta", targetKind: "dmca_notice", targetId: r.id, city: r.ciudad, after: { aviso: r.numero, llego: source } });
  revalidatePath("/admin/colas");
  return { ok: true, mensaje: E2(`Aviso ${r.numero} en la cola.`, `Notice ${r.numero} is in the queue.`) };
}
/* «mostrar»: levanta el aviso y vuelve a mostrar lo que ocultó. «cerrar»: el caso termina y lo oculto sigue oculto. */
export async function levantarDerechos(numero: string, que: "mostrar" | "cerrar", porque: "retirado" | "error", motivo: string): Promise<Res> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await quien();
  if (!s || !s.puede("cont", "retirar") || !s.puede("neg", "retirar")) return no(E2("Tu rol no puede hacer esto.", "Your role can't do this."));
  const m = typeof motivo === "string" ? motivo.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 500) : "";
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  if ((que !== "mostrar" && que !== "cerrar") || (porque !== "retirado" && porque !== "error") || !/^DA-\d{1,12}$/.test(String(numero))) return no(E2("Ese aviso no existe.", "That notice does not exist."));
  const V = await import("@/lib/derechos-vuelta"), D = await import("@/lib/derechos");
  const r = await tx(async (c) => {
    // El mismo orden de candados que la contranotificación: la respuesta y después el aviso.
    await c.query(`select k.id from dmca_counters k join dmca_notices n on n.id = k.notice_id where n.number = $1 order by k.id for update of k`, [numero]);
    const n = (await c.query<{ id: string; ciudad: string; status: string }>(`select id::text, city_id as ciudad, status from dmca_notices where number = $1 for update`, [numero])).rows[0];
    if (!n || n.status !== "accepted") return E2("Ese aviso no existe o no se aceptó.", "That notice does not exist or was not accepted.");
    const L = (await c.query<{ id: string; kind: CosaD; target_id: string; business_id: string | null; user_id: string | null; city_id: string }>(`select id::text, kind, target_id, business_id, user_id::text, city_id from dmca_items where notice_id = $1::bigint and status = 'hidden' order by dmca_items.id for update`, [n.id])).rows;
    if (!(await D.deSusCiudades(c, s.cities, n.id))) return E2("Es de otra ciudad.", "It belongs to another city.");
    // Lo mismo que para decidir: ni quien lo publicó (aunque ya no quede nada oculto), ni su negocio, ni quien contestó, ni quien mandó el aviso.
    if (await D.esQuienAviso(c, s.id, n.id)) return E2("Es tuyo: lo decide otra persona del equipo.", "It’s yours: another team member decides it.");
    const P = (await c.query<{ user_id: string | null; business_id: string | null }>(`select user_id::text, business_id from dmca_items where notice_id = $1::bigint union select user_id::text, null from dmca_counters where notice_id = $1::bigint`, [n.id])).rows;
    if (await esSuPersona(c, s.id, ...P.map((x) => x.user_id))) return E2("Es tuyo: lo decide otra persona del equipo.", "It’s yours: another team member decides it.");
    if (await esSuNegocio(c, s.id, ...P.map((x) => x.business_id))) return E2("Es de un negocio tuyo: lo decide otra persona del equipo.", "It’s about a business of yours: another team member decides it.");
    if (que === "mostrar" && !L.length) return E2("No queda nada oculto por este aviso.", "Nothing is hidden by this notice anymore.");
    // Con una respuesta en pie, el aviso no se cierra callado: se levanta, o se decide en su caso. Una demanda terminada sí se cierra aquí.
    if (que === "cerrar" && (await c.query(`select 1 from dmca_counters where notice_id = $1::bigint and status in ('received', 'sent')`, [n.id])).rowCount) return E2("Tiene una respuesta sin terminar: decídela en su caso.", "It has an unfinished answer: decide it in its case.");
    const k = (await c.query<{ id: string }>(`update dmca_counters set status = 'closed' where notice_id = $1::bigint and status in ('received', 'sent', 'lawsuit') returning id::text`, [n.id])).rows.map((x) => x.id);
    await c.query(`update queue_items set status = 'decided', decision = 'levantado', reason = $2, decided_by = $3, decided_at = now() where queue = 'dmca' and subject_kind = 'dmca_counter' and subject_id = any ($1::text[]) and status = 'open'`, [k, m, s.id]);
    const v = que === "mostrar" ? await V.volverAMostrar(c, L, { why: porque, staff: s.id }) : { vuelven: [], siguen: [] };
    await V.cerrarAviso(c, n.id, true);
    await auditar(c, { actor: s.id, action: que === "mostrar" ? "derechos.levantar" : "derechos.cerrar", targetKind: "dmca_notice", targetId: n.id, city: n.ciudad, before: { aviso: numero, ocultas: L.length }, after: { decision: que === "mostrar" ? "levantado" : "cerrado", vuelven: v.vuelven.length, siguen: v.siguen.length }, reason: m });
    return { id: n.id, v };
  });
  if (typeof r === "string") return no(r);
  if (que === "mostrar") await D.avisarVuelta(r.id, r.v).catch(() => undefined);
  revalidatePath("/admin/colas"); revalidatePath("/admin/colas/derechos");
  return { ok: true, mensaje: que === "mostrar" ? E2(`Levantado. Se ven otra vez: ${r.v.vuelven.length}.${r.v.siguen.length ? ` Siguen ocultas por otra causa: ${r.v.siguen.length}.` : ""}`, `Lifted. Showing again: ${r.v.vuelven.length}.${r.v.siguen.length ? ` Still hidden for another reason: ${r.v.siguen.length}.` : ""}`) : E2("Cerrado. Lo oculto sigue oculto.", "Closed. What was hidden stays hidden.") };
}
