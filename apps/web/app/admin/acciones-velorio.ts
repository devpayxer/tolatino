"use server";
/* Ig-7 · Lo que decide el equipo sobre un aviso de velorio (cola «velorio»). Las mismas puertas que las demás colas: colas:aprobar, la cola de su rol, su ciudad y que no
   sea de su negocio; la base (velorio_decidir, 1030) vuelve a exigirlo y compara la versión y la petición que esta persona vio. El motivo es de una lista: nada escrito a
   mano sobre una familia queda en la cola ni en la auditoría. */
import { revalidatePath } from "next/cache";
import { ponerAcceso } from "@/lib/acceso-db";
import { auditar, staff } from "@/lib/admin";
import { colasVisibles } from "@/lib/admin-colas";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import { esSuNegocio } from "@/lib/su-persona";
import { MOTIVOS_EQUIPO_VEL, type DecisionVel } from "@/lib/velorio-comun";
import type { ResAdm } from "./acciones-colas";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
export async function decidirVelorio(caso: string, que: DecisionVel, version: number, peticion: string | null, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = (await mismoOrigen()) ? await staff() : null;
  if (!s || !s.puede("colas", "aprobar") || !colasVisibles(s).includes("velorio")) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  if (!/^\d{1,18}$/.test(caso) || !Object.hasOwn(MOTIVOS_EQUIPO_VEL, que) || !Number.isInteger(version) || (peticion !== null && !/^\d{1,18}$/.test(peticion))) return no(E2("Elige qué decides.", "Pick what you decide."));
  const m = MOTIVOS_EQUIPO_VEL[que].find((x) => x.es === motivo || x.en === motivo);
  if (!m) return no(E2("Elige un motivo de la lista: aquí no se escribe nada de la familia.", "Pick a reason from the list: nothing about the family is written here."));
  const r = await tx(async (c) => {
    await ponerAcceso(c, { equipo: s.id });
    // El candado del aviso va antes que el del caso: el mismo orden que quitar, editar y cerrar.
    const k = (await c.query<{ sid: string }>(`select subject_id as sid from queue_items where id = $1::bigint and queue = 'velorio' and subject_kind = 'wake_notice'`, [caso])).rows[0];
    if (!k) return E2("Ese caso no es de esta cola.", "That case is not in this queue.");
    await c.query(`select velorio_candado($1::uuid)`, [k.sid]);
    const q = (await c.query<{ id: string; city: string; negocio: string; suyo: boolean; de: string | null }>(`select id::text, city_id as city, business_id as negocio, caso_es_de(id, $2::uuid) as suyo, assigned_to::text as de from queue_items where id = $1::bigint and status = 'open' for update`, [caso, s.id])).rows[0];
    if (!q) return E2("Este caso ya se decidió.", "This case was already decided.");
    if (s.cities.length && !s.cities.includes(q.city)) return E2("Este caso es de otra ciudad.", "This case is from another city.");
    if (q.suyo) return E2("Es tuyo o lo hiciste tú: lo decide otra persona del equipo.", "It is yours or you made it: another team member decides it.");
    if (await esSuNegocio(c, s.id, q.negocio)) return E2("Es de un negocio tuyo: lo decide otra persona del equipo.", "It is about a business of yours: another team member decides it.");
    if (q.de && q.de !== s.id) return E2("Lo tiene otra persona del equipo.", "Another team member has it.");
    const v = (await c.query<{ v: string }>(`select velorio_decidir($1::uuid, $2::uuid, $3, $4::int, $5::bigint) as v`, [s.id, k.sid, que, version, peticion])).rows[0]?.v;
    if (v === "cambio") return E2("Cambió mientras lo mirabas. Ábrelo otra vez y decide sobre lo de ahora.", "It changed while you were looking. Open it again and decide on what is there now.");
    if (v !== "ok" && v !== "sigue") return E2("Este aviso ya se cerró.", "This notice is already closed.");
    if (v === "ok") await c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4, decided_at = now() where id = $1::bigint`, [q.id, que, m.es, s.id]);
    else await c.query(`update queue_items set priority = 'normal' where id = $1::bigint and not exists (select 1 from wake_removals r where r.notice_id = $2::uuid and r.decision is null)`, [q.id, k.sid]);
    await auditar(c, { actor: s.id, action: `velorio.${que}`, targetKind: "wake_notice", targetId: k.sid, city: q.city, before: { version, peticion }, after: { caso: v === "ok" ? "cerrado" : "abierto" }, reason: m.es });
    return `ok|${v}`;
  });
  if (!r.startsWith("ok|")) return no(r);
  revalidatePath("/admin/colas"); revalidatePath("/admin");
  return { ok: true, mensaje: r === "ok|sigue" ? E2("Hecho. Todavía queda algo por revisar en este aviso.", "Done. There is still something to review on this notice.") : E2("Hecho. El caso quedó cerrado.", "Done. The case is closed.") };
}
