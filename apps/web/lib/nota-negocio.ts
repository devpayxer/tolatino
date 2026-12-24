import "server-only";
import { auditar, type Staff } from "./admin";
import { colasVisibles } from "./admin-colas";
import { db, tx } from "./db";
import { OPERACION_DELICADA } from "./operacion-delicada";

/* 24 dic (S-93) · La nota que alguien le escribió al negocio, vista desde «Panel del dueño» (el equipo, solo lectura). El panel nunca la manda a esa vista
   (sinTextoDePersonas, lib/vista-equipo.ts); aquí está lo único que el equipo puede saber de ella:
   - hayNotaParaNegocio: si la hay, sin leerla (la página enseña «Hay una nota para el negocio»);
   - leerNotaNegocio: el texto, a quien trabaja las ayudas de esa ciudad y con un motivo escrito, que queda en la auditoría ANTES de leerla.
   Lo delicado (salud, trámites, niños, iglesias) no se abre por aquí: solo se dice que la hay. Lo cifrado (op_private) ni se pregunta. Guardián notaDelNegocio. */
export type NotaNegocio = { det: string; delicada: boolean };
type Bi = { es: string; en: string };
const DE_OPERACION = /^(?:ped|rsv|cita|noche|insc|vis|apt|merc|fiesta|viaje|evp):((?:[A-Z]{1,2}-)?\d{1,12})$/, DE_SOLICITUD = /^sol:([A-Z]-\d{1,10})$/;

/* La operación o la solicitud de ESTE negocio. Las dos piden lo mismo: $1 el negocio, $2 el número. */
const OPERACION = `select o.id::text, o.city_id as city, ${OPERACION_DELICADA("o")} as delicada,
    nullif(trim(concat_ws(E'\\n', nullif(trim(o.customer_note), ''), (select string_agg(coalesce(l.name->>'es', '') || ': ' || trim(l.instructions), E'\\n' order by l.id) from operation_lines l where l.operation_id = o.id and trim(coalesce(l.instructions, '')) <> ''))), '') as nota
    from operations o where o.business_id = $1 and o.number = $2`;
const SOLICITUD = `select r.id::text, r.city_id as city, negocio_delicado(t.business_id) as delicada, nullif(trim(r.form->>'nota'), '') as nota
    from request_targets t join service_requests r on r.id = t.request_id where t.business_id = $1 and r.number = $2`;
const HAY = { op: `select x.nota is not null as hay, x.delicada, x.id, x.city from (${OPERACION}) x`, sol: `select x.nota is not null as hay, x.delicada, x.id, x.city from (${SOLICITUD}) x` };
const TEXTO = { op: `select x.nota from (${OPERACION}) x where not x.delicada`, sol: `select x.nota from (${SOLICITUD}) x where not x.delicada` };
const cual = (det: string): { k: "op" | "sol"; num: string } | null => {
  const o = DE_OPERACION.exec(det)?.[1], s = DE_SOLICITUD.exec(det)?.[1];
  return o ? { k: "op", num: o } : s ? { k: "sol", num: s } : null;
};

export async function hayNotaParaNegocio(negocio: string, det: string | null): Promise<NotaNegocio | null> {
  const q = det ? cual(det) : null;
  if (!q) return null;
  const r = (await db().query<{ hay: boolean; delicada: boolean }>(HAY[q.k], [negocio, q.num])).rows[0];
  return r?.hay ? { det: det!, delicada: r.delicada } : null;
}

export async function leerNotaNegocio(s: Staff, negocio: string, det: string, motivo: string): Promise<{ ok: true; nota: string } | { ok: false; msg: Bi }> {
  const m = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300), q = cual(String(det ?? ""));
  if (m.length < 10) return { ok: false, msg: { es: "Escribe por qué necesitas leerla (al menos 10 letras).", en: "Write why you need to read it (at least 10 letters)." } };
  const no: { ok: false; msg: Bi } = { ok: false, msg: { es: "Esa nota no se puede abrir desde aquí.", en: "That note can’t be opened from here." } };
  if (!q) return no;
  if (!colasVisibles(s).includes("sop")) return { ok: false, msg: { es: "Tu rol no lee las notas de los clientes.", en: "Your role can’t read customer notes." } };
  return tx(async (c) => {
    const x = (await c.query<{ id: string; city: string | null; delicada: boolean; hay: boolean }>(HAY[q.k], [negocio, q.num])).rows[0];
    // Las ciudades de su rol (las mismas con que abrió el panel); una nota de otra ciudad contesta lo mismo que si no existiera.
    if (!x || !x.hay || x.delicada || (s.ciudadesRol.length && (!x.city || !s.ciudadesRol.includes(x.city)))) return no;
    await auditar(c, { actor: s.id, action: "nota.negocio.leer", targetKind: det.startsWith("sol:") ? "service_request" : "operation", targetId: x.id, city: x.city, after: { numero: q.num, negocio }, reason: m });
    const nota = (await c.query<{ nota: string | null }>(TEXTO[q.k], [negocio, q.num])).rows[0]?.nota;
    return nota ? { ok: true as const, nota } : no;
  });
}
