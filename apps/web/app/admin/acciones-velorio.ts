"use server";
/* Ig-7 · Lo que decide el equipo sobre un aviso de velorio: desde su caso (cola «velorio») o desde Negocios 360° (esconder o devolver uno ya revisado, sin caso abierto). Las mismas puertas que las demás colas: colas:aprobar, la cola de su rol, su ciudad y que no
   sea de su negocio; la base (velorio_decidir, 1030) vuelve a exigirlo y compara la versión y la petición que esta persona vio. El motivo es de una lista: nada escrito a
   mano sobre una familia queda en la cola ni en la auditoría. */
import { revalidatePath } from "next/cache";
import { ponerAcceso } from "@/lib/acceso-db";
import { auditar, staff, type Staff } from "@/lib/admin";
import { colasVisibles } from "@/lib/admin-colas";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";
import { ID_VEL, partesVelorio } from "@/lib/velorio";
import { MOTIVOS_EQUIPO_VEL, type DecisionVel } from "@/lib/velorio-comun";
import type { ResAdm } from "./acciones-colas";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
type Pide = { caso: string | null; aviso: string | null; que: DecisionVel; version: number; peticion: string | null; motivo: string };
export async function decidirVelorio(caso: string, que: DecisionVel, version: number, peticion: string | null, motivo: string): Promise<ResAdm> {
  return resolverVel((await mismoOrigen()) ? await staff() : null, { caso: String(caso), aviso: null, que, version, peticion, motivo });
}
/* Negocios 360° › Lo que vende › Avisos de velorio: un aviso ya aprobado no tiene caso abierto. Solo esconder y devolver; si después queda algo por revisar, la base abre su caso. */
export async function velorioDesdeNegocio(aviso: string, que: "esconder" | "devolver", version: number, peticion: string | null, motivo: string): Promise<ResAdm> {
  return resolverVel((await mismoOrigen()) ? await staff() : null, { caso: null, aviso: String(aviso), que: que === "esconder" ? "esconder" : "devolver", version, peticion, motivo });
}
async function resolverVel(s: Staff | null, x: Pide): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), { que, version, peticion } = x;
  if (!s || !s.puede("colas", "aprobar") || !colasVisibles(s).includes("velorio")) return no(E2("Tu rol solo puede ver los avisos de velorio.", "Your role can only view funeral notices."));
  if ((x.caso !== null ? !/^\d{1,18}$/.test(x.caso) : !ID_VEL.test(x.aviso ?? "")) || !Object.hasOwn(MOTIVOS_EQUIPO_VEL, que) || !Number.isInteger(version) || (peticion !== null && !/^\d{1,18}$/.test(peticion))) return no(E2("Elige qué decides.", "Pick what you decide."));
  const m = MOTIVOS_EQUIPO_VEL[que].find((y) => y.es === x.motivo || y.en === x.motivo);
  if (!m) return no(E2("Elige un motivo de la lista: aquí no se escribe nada de la familia.", "Pick a reason from the list: nothing about the family is written here."));
  const r = await tx(async (c) => {
    await ponerAcceso(c, { equipo: s.id });
    // El candado del aviso va antes que el del caso: el mismo orden que quitar, editar y cerrar.
    const sid = x.caso === null ? x.aviso! : (await c.query<{ sid: string }>(`select subject_id as sid from queue_items where id = $1::bigint and queue = 'velorio' and subject_kind = 'wake_notice'`, [x.caso])).rows[0]?.sid;
    if (!sid) return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    await c.query(`select velorio_candado($1::uuid)`, [sid]);
    const q = (await c.query<{ id: string; suyo: boolean; de: string | null }>(`select id::text, caso_es_de(id, $2::uuid) as suyo, assigned_to::text as de from queue_items where queue = 'velorio' and subject_kind = 'wake_notice' and subject_id = $1 and status = 'open' for update`, [sid, s.id])).rows[0];
    if (x.caso !== null && q?.id !== x.caso) return E2("Este caso ya se decidió.", "This case was already decided.");
    const w = await partesVelorio(c, sid);
    if (!w) return E2("Este aviso ya se cerró.", "This notice is already closed.");
    if (s.cities.length && !s.cities.includes(w.city)) return E2("Este aviso es de otra ciudad.", "This notice is from another city.");
    if (q?.suyo) return E2("Es tuyo o lo hiciste tú: lo decide otra persona del equipo.", "It is yours or you made it: another team member decides it.");
    if (await esSuPersona(c, s.id, w.anoto)) return E2("Es tuyo o lo hiciste tú: lo decide otra persona del equipo.", "It is yours or you made it: another team member decides it.");
    if (await esSuNegocio(c, s.id, w.negocio)) return E2("Es de un negocio tuyo: lo decide otra persona del equipo.", "It is about a business of yours: another team member decides it.");
    if (q?.de && q.de !== s.id) return E2("Lo tiene otra persona del equipo.", "Another team member has it.");
    const v = (await c.query<{ v: string }>(`select velorio_decidir($1::uuid, $2::uuid, $3, $4::int, $5::bigint) as v`, [s.id, sid, que, version, peticion])).rows[0]?.v;
    if (v === "cambio") return E2("Cambió mientras lo mirabas. Ábrelo otra vez y decide sobre lo de ahora.", "It changed while you were looking. Open it again and decide on what is there now.");
    if (v !== "ok" && v !== "sigue") return E2("Este aviso ya se cerró.", "This notice is already closed.");
    if (q && v === "ok") await c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4, decided_at = now() where id = $1::bigint`, [q.id, que, m.es, s.id]);
    else if (q) await c.query(`update queue_items set priority = 'normal' where id = $1::bigint and not exists (select 1 from wake_removals r where r.notice_id = $2::uuid and r.decision is null)`, [q.id, sid]);
    await auditar(c, { actor: s.id, action: `velorio.${que}`, targetKind: "wake_notice", targetId: sid, city: w.city, before: { version, peticion }, after: { caso: v === "ok" ? "cerrado" : "abierto", desde: x.caso === null ? "negocio" : "cola" }, reason: m.es });
    return `ok|${v}`;
  });
  if (!r.startsWith("ok|")) return no(r);
  revalidatePath("/admin/colas"); revalidatePath("/admin/negocios"); revalidatePath("/admin");
  return { ok: true, mensaje: r === "ok|sigue" ? E2("Hecho. Todavía queda algo por revisar en este aviso: está en Colas.", "Done. There is still something to review on this notice: it is in Queues.") : E2("Hecho. No queda nada por revisar.", "Done. There is nothing left to review.") };
}
