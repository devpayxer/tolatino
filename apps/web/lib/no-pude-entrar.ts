import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { quienCita } from "./citas-quien-regla";
import { aDom } from "./citas-salidas";
import { txAuditada, type AlGuardar } from "./db";
import { avisoAusente, esMotivoEntrar, faltaParaEntrar, MOTIVOS_ENTRAR, type MotivoEntrar } from "./no-pude-entrar-texto";
import { notaLinea } from "./nota-linea";
import { VE_TELEFONO } from "./ve-telefono";
import { soloLectura } from "./vista-equipo";

/* 24 dic · «No había nadie» cuando el cliente avisó que no estaría y dejó cómo entrar. El negocio dice por qué no pudo entrar (lista corta y nota), con una foto del lugar, y tiene que haber
   llamado desde la app después de marcar «Llegué»; si falta algo, no se marca y se dice qué. Queda en details.ausencia (motivo, nota, foto y quién lo marcó).
   El cliente contesta con la misma espera que «No llegó» (lib/cita-no-llego.ts › abrirEspera); en este caso su respuesta va directa al equipo de To'Latino. En Hogar el depósito vuelve al cliente, conteste o no (S-134).
   La llamada que cuenta es el toque en «Llamar» de esta cita: la hace el teléfono de quien va, así que se sabe que la pidió, no que le contestaran. */
type Bi = { es: string; en: string };
export type Ausencia = { motivo?: string | null; nota?: string | null; foto?: string | null };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, NUM = /^C-\d{1,10}$/;
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
type Q = Pick<PoolClient, "query">;

/* Llamó después de la última vez que marcó «Llegué». Quien ya no tiene teléfono (borró su cuenta) no se puede llamar: ahí no se pide. */
export const LLAMO_SQL = `(u.phone is null or exists (select 1 from operation_events e where e.operation_id = o.id and e.kind = 'called' and e.actor = 'member'
        and e.at >= coalesce((select max(l.at) from operation_events l where l.operation_id = o.id and l.kind = 'arrived'), 'infinity'::timestamptz)))`;
export const llamoAlCliente = async (c: Q, opId: string): Promise<boolean> =>
  (await c.query<{ v: boolean }>(`select ${LLAMO_SQL} as v from operations o join users u on u.id = o.user_id where o.id = $1::bigint`, [opId])).rows[0]?.v === true;

/* Con la cita bloqueada por citaPaso, que ya vio que se puede marcar. La foto es privada, la subió quien la manda y todavía no es de nada. */
export async function anotarAusencia(c: Q, opId: string, actorId: string, x: Ausencia | null | undefined): Promise<{ ok: true; motivo: Bi; nota: string } | { ok: false; msg: Bi }> {
  const nota = String(x?.nota ?? "").replace(/\s+/g, " ").trim().slice(0, 200), foto = typeof x?.foto === "string" && UUID.test(x.foto) ? x.foto : null, motivo = esMotivoEntrar(x?.motivo) ? (x!.motivo as MotivoEntrar) : null;
  const falta = faltaParaEntrar({ motivo: !!motivo, nota: nota.length >= 5, foto: !!foto, llamo: await llamoAlCliente(c, opId) });
  if (falta) return { ok: false, msg: falta };
  const limpia = notaLinea(nota, 200);
  if (!limpia.ok) return limpia;
  await c.query(`select 1 from media where id = $1::uuid for update`, [foto]); // primero la fila y después, en otra consulta, dónde está puesta: dos citas a la vez no toman la misma
  const m = await c.query(`select 1 from media m where m.id = $1::uuid and m.uploaded_by = $2::uuid and m.private and m.owner_kind = 'user' and m.status = 'visible' and m.created_at > now() - interval '1 day'
      and not exists (select 1 from operations o where o.kind = 'appointment' and o.details ? 'ausencia' and o.details #>> '{ausencia,foto}' = m.id::text) and not exists (select 1 from request_targets t where t.reply_photo = m.id)
      and not exists (select 1 from rentals r where r.damage_photo = m.id) and not foto_de_un_puesto(m.id)`, [foto, actorId]);
  if (!m.rowCount) return no("Esa foto ya no está o es de otra cosa. Toma una del lugar.", "That photo is gone or belongs to something else. Take one of the place.");
  const u = await c.query(`update operations o set details = o.details || jsonb_build_object('ausencia', $2::jsonb) where o.id = $1::bigint and not o.details ? 'ausencia'`, [opId, JSON.stringify({ motivo, nota, foto, por: actorId })]);
  return u.rowCount ? { ok: true, motivo: MOTIVOS_ENTRAR[motivo!], nota } : no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
}
/* Lo que dice el aviso al cliente. `dinero`: cita-no-llego › dineroEspera (hasta cuándo contesta y qué pasa con su depósito). */
export const avisoNoEntro = (x: { motivo: Bi; nota: string }, dinero: Bi) => ({ motivo: { es: `${x.motivo.es} («${x.nota}»)`, en: `${x.motivo.en} (“${x.nota}”)` }, dinero });

/* «Llamar» desde el detalle de la cita: queda anotado en su historial y contesta el número, que abre el teléfono. Solo a domicilio y con la cita en marcha. */
export async function llamarAlCliente(negocio: string, numero: string, actorId: string, alGuardar?: AlGuardar): Promise<{ ok: true; tel: string } | { ok: false; msg: Bi }> {
  if (!NUM.test(numero) || soloLectura()) return no("Esa cita no existe.", "That booking does not exist.");
  let tel = "";
  const r = await txAuditada(alGuardar, async (c): Promise<{ ok: true } | { ok: false; msg: Bi }> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    await ponerAcceso(c, { negocio });
    const o = (await c.query<{ id: string; status: string; detail: string | null; det: Record<string, unknown>; mid: string | null; tel: string | null }>(
      `select o.id::text, o.status, o.status_detail as detail, o.details as det, o.member_id::text as mid, case when ${VE_TELEFONO("o")} then u.phone end as tel from operations o join users u on u.id = o.user_id
        where o.business_id = $1 and o.number = $2 and o.kind = 'appointment' for update of o`, [negocio, numero])).rows[0];
    // E-6 · Quien lleva «Hoy y pedidos», cualquiera; quien solo tiene «Mis citas», la que atiende.
    if (!o || !aDom(o.det) || !(await quienCita(c, negocio, actorId, o))) return no("Esa cita no existe.", "That booking does not exist.");
    if (o.status !== "confirmed" || !["", "road", "in", "est", "work", "xtra", "ready"].includes(o.detail ?? "")) return no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
    if (!o.tel) return no("Este cliente no tiene teléfono: escríbele por Mensajes.", "This customer has no phone number: write through Messages.");
    // Dos toques seguidos son la misma llamada.
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) select $1::bigint, 'called', 'member', $2, $3::jsonb
        where not exists (select 1 from operation_events e where e.operation_id = $1::bigint and e.kind = 'called' and e.at > now() - interval '1 minute'
          and e.at >= coalesce((select max(l.at) from operation_events l where l.operation_id = $1::bigint and l.kind = 'arrived'), '-infinity'::timestamptz))`, [o.id, actorId, JSON.stringify({ es: "Llamaste al cliente desde la app", en: "You called the customer from the app" })]);
    tel = o.tel;
    return { ok: true };
  });
  return r.ok ? { ok: true, tel } : r;
}
export { avisoAusente };
