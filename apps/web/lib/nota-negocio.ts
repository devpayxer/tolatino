import "server-only";
import { auditar, type Staff } from "./admin";
import { colasVisibles } from "./admin-colas";
import { db, tx } from "./db";
import { OPERACION_DELICADA } from "./operacion-delicada";

/* 24 dic (S-93) · La nota que alguien le escribió al negocio, vista desde «Panel del dueño» (el equipo, solo lectura). El panel nunca la manda a esa vista
   (sinTextoDePersonas, lib/vista-equipo.ts); aquí está lo único que el equipo puede saber de ella:
   - hayNotaParaNegocio: si la hay, sin leerla (la página enseña «Hay una nota para el negocio»);
   - leerNotaNegocio: el texto, a quien trabaja las ayudas de esa ciudad y con un motivo escrito, que queda en la auditoría ANTES de leerla.
   Lo delicado (salud, trámites, niños, iglesias) y lo cifrado no se abren por aquí: solo se dice que la hay. Guardián notaDelNegocio. */
export type NotaNegocio = { det: string; delicada: boolean };
type Bi = { es: string; en: string };
const DE_OPERACION = /^(?:ped|rsv|cita|noche|insc|vis|apt|merc|fiesta|viaje|evp):((?:[A-Z]{1,2}-)?\d{1,12})$/, DE_SOLICITUD = /^sol:([A-Z]-\d{1,10})$/;

/* La operación o la solicitud de ESTE negocio. Las dos piden lo mismo: $1 el negocio, $2 el número. */
const consulta = (det: string): { sql: string; num: string } | null => {
  const o = DE_OPERACION.exec(det)?.[1], s = DE_SOLICITUD.exec(det)?.[1];
  if (o) return { num: o, sql: `select o.id::text, o.city_id as city, ${OPERACION_DELICADA("o")} or exists (select 1 from op_private p where p.operation_id = o.id and p.note_enc is not null and coalesce(p.reason, '') not in ('casa', 'destinatario')) as delicada,
      nullif(trim(concat_ws(E'\\n', nullif(trim(o.customer_note), ''), (select string_agg(coalesce(l.name->>'es', '') || ': ' || trim(l.instructions), E'\\n' order by l.id) from operation_lines l where l.operation_id = o.id and trim(coalesce(l.instructions, '')) <> ''))), '') as nota,
      exists (select 1 from op_private p where p.operation_id = o.id and p.note_enc is not null and coalesce(p.reason, '') not in ('casa', 'destinatario')) as cifrada
      from operations o where o.business_id = $1 and o.number = $2` };
  if (s) return { num: s, sql: `select r.id::text, r.city_id as city, negocio_delicado(t.business_id) as delicada, nullif(trim(r.form->>'nota'), '') as nota, false as cifrada
      from request_targets t join service_requests r on r.id = t.request_id where t.business_id = $1 and r.number = $2` };
  return null;
};

export async function hayNotaParaNegocio(negocio: string, det: string | null): Promise<NotaNegocio | null> {
  const q = det ? consulta(det) : null;
  if (!q) return null;
  const r = (await db().query<{ hay: boolean; delicada: boolean }>(`select x.nota is not null or x.cifrada as hay, x.delicada from (${q.sql}) x`, [negocio, q.num])).rows[0];
  return r?.hay ? { det: det!, delicada: r.delicada } : null;
}

export async function leerNotaNegocio(s: Staff, negocio: string, det: string, motivo: string): Promise<{ ok: true; nota: string } | { ok: false; msg: Bi }> {
  const m = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300), q = consulta(String(det ?? ""));
  if (m.length < 10) return { ok: false, msg: { es: "Escribe por qué necesitas leerla (al menos 10 letras).", en: "Write why you need to read it (at least 10 letters)." } };
  const no: { ok: false; msg: Bi } = { ok: false, msg: { es: "Esa nota no se puede abrir desde aquí.", en: "That note can’t be opened from here." } };
  if (!q) return no;
  return tx(async (c) => {
    const x = (await c.query<{ id: string; city: string | null; delicada: boolean; hay: boolean }>(`select x.id, x.city, x.delicada, x.nota is not null as hay from (${q.sql}) x`, [negocio, q.num])).rows[0];
    if (!x || !x.hay || x.delicada) return no;
    if (!colasVisibles(s).includes("sop") || (s.cities.length && (!x.city || !s.cities.includes(x.city)))) return { ok: false as const, msg: { es: "Tu rol no lee las notas de los clientes en esa ciudad.", en: "Your role can’t read customer notes in that city." } };
    await auditar(c, { actor: s.id, action: "nota.negocio.leer", targetKind: det.startsWith("sol:") ? "service_request" : "operation", targetId: x.id, city: x.city, after: { numero: q.num, negocio }, reason: m });
    const nota = (await c.query<{ nota: string | null }>(`select x.nota from (${q.sql}) x`, [negocio, q.num])).rows[0]?.nota;
    return nota ? { ok: true as const, nota } : no;
  });
}
