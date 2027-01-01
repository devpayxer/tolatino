import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";
import { auditar, type Staff } from "./admin";
import { PEDIDO_DEL_DIA } from "./ayuda-platos";
import { tapar } from "./compa/tapar";
import { ABIERTO } from "./delicado-equipo";
import { esSuNegocio, esSuPersona, partesDelCaso } from "./su-persona";

/* 1 ene 2027 · Comida, un reporte de salud sobre un pedido (docs/diseno/plan/comida-ayuda-motor.md, S1 a S3; 1516) · Una alergia, algo que cayó mal o algo en la comida va directo a una persona del
   equipo, la primera de la lista, con o sin otra ayuda abierta. El negocio no lo ve ni recibe aviso. El equipo lo abre con motivo (queda en la auditoría) y nunca se contesta solo ni con dinero.
   Guardián saludSoloDelEquipo. */
type Bi = { es: string; en: string };
type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const SUYO = no("Este caso es tuyo o de un negocio tuyo: lo contesta otra persona del equipo.", "This case is yours or about a business of yours: another team member answers it.");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type QueSalud = "alergia" | "malestar" | "objeto";
export const QUE_SALUD: Record<QueSalud, Bi> = { alergia: { es: "Una alergia", en: "An allergy" }, malestar: { es: "Me cayó mal", en: "It made me sick" }, objeto: { es: "Había algo en la comida", en: "There was something in the food" } };
export const EMERGENCIA: Bi = { es: "Si es una emergencia, llama al 911.", en: "If it is an emergency, call 911." };
const MAX = 300;
/* El pedido que ya salió de la cocina, hasta 30 días. Que el negocio o el repartidor no lo hayan marcado no lo frena. */
const SE_PUEDE = `flag_en_ciudad('comida.ayuda_por_plato', o.city_id) and ${PEDIDO_DEL_DIA} and (o.status = 'done' or o.stage in ('ready', 'on_the_way', 'delivered', 'picked_up')) and o.status not in ('cancelled', 'declined', 'expired')
  and coalesce(o.done_at, o.updated_at) > now() - interval '30 days'`;

export async function reportarSalud(userId: string, numero: string, x: { que?: unknown; texto?: unknown; foto?: unknown }): Promise<{ ok: true; msg: Bi; emergencia: Bi } | No> {
  const que = String(x?.que ?? "") as QueSalud, bruto = String(x?.texto ?? "").trim(), foto = x?.foto ? String(x.foto).toLowerCase() : null;
  if (!/^\d{1,12}$/.test(String(numero))) return no("Ese pedido no existe.", "That order does not exist.");
  if (!Object.hasOwn(QUE_SALUD, que)) return no("Elige qué pasó.", "Choose what happened.");
  if (bruto.length < 3) return no("Cuéntanos qué pasó.", "Tell us what happened.");
  if (bruto.length > MAX) return no(`Máximo ${MAX} letras.`, `Maximum ${MAX} letters.`);
  if (foto && !UUID.test(foto)) return no("Sube la foto otra vez.", "Upload the photo again.");
  const texto = tapar(bruto).texto.slice(0, MAX);
  return txAcceso({ usuario: userId }, async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('persona:' || $1))`, [userId]);
    const o = (await c.query<{ id: string; ok: boolean; abierto: boolean; n: number }>(
      `select o.id::text, (${SE_PUEDE}) as ok, exists (select 1 from health_reports h where h.operation_id = o.id and h.status = 'open') as abierto, (select count(*)::int from health_reports h where h.operation_id = o.id) as n
         from operations o where o.number = $1 and o.user_id = $2::uuid and o.kind = 'order' for update of o`, [numero, userId])).rows[0];
    if (!o) return no("Ese pedido no existe.", "That order does not exist.");
    if (o.abierto) return no("Ya lo tiene una persona del equipo. Te contesta pronto. Si es una emergencia, llama al 911.", "Someone on the team already has it and will reply soon. If it is an emergency, call 911.");
    if (!o.ok || o.n >= 5) return no("Escríbenos por Ayuda para contarnos. Si es una emergencia, llama al 911.", "Write to us through Help to tell us. If it is an emergency, call 911.");
    if (foto && !(await c.query(`select 1 from media where id = $1::uuid and uploaded_by = $2::uuid and owner_kind = 'user' and private and status = 'visible' and purged_at is null and url = '/api/medios/privada/' || id::text for update`, [foto, userId])).rowCount) return no("Sube la foto otra vez.", "Upload the photo again.");
    await c.query(
      `with h as (insert into health_reports (operation_id, business_id, city_id, user_id, kind, body, photo_id) select o.id, o.business_id, o.city_id, o.user_id, $2, $3, $4::uuid from operations o where o.id = $1::bigint returning id, business_id, city_id)
       insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select 'salud', 'health_report', h.id::text, h.business_id, h.city_id, 'alta' from h`, [o.id, que, texto, foto]);
    return { ok: true as const, msg: { es: "Ya lo tiene una persona del equipo. Te contesta pronto.", en: "Someone on the team has it and will reply soon." }, emergencia: EMERGENCIA };
  });
}

/* Lo que ve quien lo mandó. */
export type MiSalud = { que: QueSalud; texto: string | null; foto: string | null; cuando: string; respuesta: string | null };
export async function saludDelCliente(userId: string, numero: string): Promise<MiSalud[]> {
  if (!/^\d{1,12}$/.test(String(numero))) return [];
  return (await qAcceso<MiSalud>({ usuario: userId },
    `select h.kind as que, h.body as texto, (select m.url from media m where m.id = h.photo_id and m.status = 'visible' and m.purged_at is null) as foto, to_char(h.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as cuando, h.reply as respuesta
       from health_reports h join operations o on o.id = h.operation_id where o.number = $1 and h.user_id = $2::uuid order by h.id`, [numero, userId])).rows;
}

/* Para el equipo, con el caso abierto con motivo. Quien llama ya comprobó la cola, la ciudad y que no es suyo. */
export type CasoSalud = { num: string; que: QueSalud; texto: string | null; foto: string | null; cuando: string; persona: string | null; telefono: string | null; platos: { n: Bi; q: number }[]; otros: number };
export async function casoSalud(staffId: string, id: string): Promise<CasoSalud | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  return (await qAcceso<CasoSalud>({ equipo: staffId },
    `select o.number as num, h.kind as que, h.body as texto, (select m.url from media m where m.id = h.photo_id and m.status = 'visible' and m.purged_at is null) as foto, to_char(h.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as cuando,
            u.first_name as persona, u.phone as telefono,
            (select coalesce(jsonb_agg(jsonb_build_object('n', coalesce(linea_nombre(l.item_id, l.name, l.operation_id), l.name), 'q', l.qty) order by l.id), '[]'::jsonb) from operation_lines l where l.operation_id = o.id) as platos,
            (select count(*)::int from health_reports z where z.business_id = h.business_id and z.id <> h.id and z.created_at > now() - interval '30 days') as otros
       from health_reports h join operations o on o.id = h.operation_id left join users u on u.id = h.user_id where h.id = $2::bigint and ${ABIERTO("health_report", "$1", "h.id::text")}`, [staffId, id])).rows[0] ?? null;
}

/* Contestar y cerrar: una persona, con el caso abierto. Lo que se le escribe queda en el reporte, no en la auditoría. */
export async function contestarSalud(s: Staff, caso: string, respuesta: string): Promise<{ ok: true } | No> {
  const t = typeof respuesta === "string" ? respuesta.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim() : "";
  if (!/^\d{1,18}$/.test(String(caso))) return no("Ese caso no existe.", "That case does not exist.");
  if (t.length < 5) return no("Escríbele a la persona.", "Write to the person.");
  if (t.length > 500) return no("Máximo 500 letras.", "Maximum 500 letters.");
  if (!s.puede("colas", "aprobar") || !(s.colas ?? []).includes("salud")) return no("Tu rol no contesta estos casos.", "Your role does not answer these cases.");
  const r = await txAcceso({ equipo: s.id }, async (c) => {
    const h = (await c.query<{ id: string; city: string; uid: string | null; num: string; abierto: boolean }>(
      `select h.id::text, h.city_id as city, h.user_id::text as uid, o.number as num, ${ABIERTO("health_report", "$3", "h.id::text")} as abierto from health_reports h join operations o on o.id = h.operation_id
        where h.status = 'open' and h.id = (select entero_o_nulo(q.subject_id) from queue_items q where q.id = $1::bigint and q.queue = 'salud' and q.subject_kind = 'health_report' and q.status = 'open')
          and (cardinality($2::text[]) = 0 or h.city_id = any ($2::text[])) for update of h`, [caso, s.cities, s.id])).rows[0];
    if (!h) return no("Este caso ya se contestó, o no es de tus ciudades.", "This case was already answered, or it is not in your cities.");
    if (!h.abierto) return no("Es un caso reservado: ábrelo con tu motivo para seguir.", "This is a private case: open it with your reason to go on.");
    const P = await partesDelCaso(c, s.id, caso);
    if (P.desconocido) return SUYO;
    if (await esSuPersona(c, s.id, ...P.cuentas)) return SUYO;
    if (await esSuNegocio(c, s.id, ...P.negocios)) return SUYO;
    await c.query(`update health_reports set status = 'answered', reply = $2, answered_by = $3::uuid, answered_at = now() where id = $1::bigint`, [h.id, t, s.id]);
    await c.query(`update queue_items set status = 'decided', decision = 'contestado', reason = 'Reservado: la respuesta está en el caso.', decided_by = $2::uuid, decided_at = now() where id = $1::bigint`, [caso, s.id]);
    await auditar(c, { actor: s.id, action: "salud.contestar", targetKind: "health_report", targetId: h.id, city: h.city, after: { caso: "contestado" }, reason: "Reservado: la respuesta está en el caso." });
    return { ok: true as const, id: h.id, uid: h.uid, num: h.num };
  });
  if (!r.ok) return r;
  if (r.uid) await (await import("./avisos")).avisar(r.uid, "help_equipo", { num: r.num }, { href: `/pedido/${r.num}`, unaVez: `salud:${r.id}` }).catch(() => undefined);
  return { ok: true };
}
