import "server-only";
import { db, tx } from "./db";
import { pideConfirmar, type CambioPrecio } from "./dinero-comun";

/* 9w-1 · Los términos del repartidor FIJO de un negocio (decisión AZ: al fijo le paga el negocio lo acordado; plan repartidor-envios-mandao.md §2.1;
   migración 0268, driver_terms). El negocio propone (turno, pago por entrega, cada cuánto); el repartidor los ve y acepta o rechaza; cambiar es proponer
   otra fila, y al aceptarla la anterior queda terminada. Lo acordado no se edita (la base lo impone).
   Quién ve qué (el servidor decide; la base no tiene sesión): el repartidor, SOLO los de sus filas (delivery_drivers.user_id = él); el negocio, SOLO los
   de sus repartidores (business_id = el suyo, que la ruta ya validó). Un independiente no tiene términos (no es de ningún negocio). */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
export type Periodo = "weekly" | "biweekly" | "monthly";
export type Terminos = { id: string; repartidor: string; negocio: string; turno: string; pagoCents: number; periodo: Periodo; estado: "propuesta" | "vigente" | "rechazada" | "terminada"; desde: string };
const COLS = `t.id::text, t.driver_id::text as repartidor, t.business_id as negocio, t.shift as turno, t.pay_per_delivery_cents as "pagoCents", t.pay_period as periodo,
  case when t.ended_at is not null then 'terminada' when t.rejected_at is not null then 'rechazada' when t.accepted_at is not null then 'vigente' else 'propuesta' end as estado,
  to_char(t.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde`;

/* Los términos de este repartidor (todas sus filas de fijo), los más nuevos primero. Nunca los de otra persona. */
export async function misTerminos(userId: string): Promise<Terminos[]> {
  return (await db().query<Terminos>(
    `select ${COLS} from driver_terms t join delivery_drivers d on d.id = t.driver_id
      where d.user_id = $1::uuid and d.kind = 'fixed' and d.business_id = t.business_id order by t.created_at desc, t.id desc limit 50`, [userId])).rows;
}

/* Lo que el negocio le propone a quien todavía NO aceptó su invitación (la fila invitada no tiene persona: user_id nulo): lo ve ANTES de aceptarla, con
   el mismo código y el mismo teléfono con que la aceptaría (lib/repartidor.ts › aceptarInvitacion; `tel` es el de su sesión, ya verificado). Un código
   de otro teléfono no enseña nada. */
export async function terminosDeInvitacion(tel: string, codigo: string): Promise<Terminos | null> {
  const k = String(codigo ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (k.length !== 6 || !tel) return null;
  return (await db().query<Terminos>(
    `select ${COLS} from driver_terms t join delivery_drivers d on d.id = t.driver_id
      where d.invite_code = $1 and d.phone = $2 and d.status = 'invited' and d.kind = 'fixed' and d.invite_expires_at > now() and d.business_id = t.business_id
        and t.accepted_at is null and t.rejected_at is null and t.ended_at is null`, [k, tel])).rows[0] ?? null;
}

/* Los términos de UN repartidor de este negocio (Panel › Entrega). null si ese repartidor no es del negocio. */
export async function terminosDeRepartidor(negocio: string, driverId: string): Promise<Terminos[] | null> {
  if (!/^\d{1,18}$/.test(String(driverId))) return null;
  if (!(await db().query(`select 1 from delivery_drivers where id = $1::bigint and business_id = $2 and kind = 'fixed'`, [driverId, negocio])).rowCount) return null;
  return (await db().query<Terminos>(`select ${COLS} from driver_terms t where t.driver_id = $1::bigint and t.business_id = $2 order by t.created_at desc, t.id desc limit 50`, [driverId, negocio])).rows;
}

/* El negocio propone términos a uno de SUS repartidores (invitado o activo). Una propuesta abierta a la vez: la nueva reemplaza a la anterior sin respuesta. */
export async function proponerTerminos(negocio: string, actorId: string, driverId: string, d: { turno: string; pagoCents: number; periodo: Periodo; confirmado?: CambioPrecio[] | null }):
  Promise<{ ok: true; id: string } | { ok: false; msg: Bi; confirma?: CambioPrecio[] }> {
  const turno = String(d?.turno ?? "").replace(/\s+/g, " ").trim();
  if (turno.length < 2 || turno.length > 80) return no("Escribe el turno (de 2 a 80 letras).", "Write the shift (2 to 80 characters).");
  if (!Number.isInteger(d?.pagoCents) || d.pagoCents < 0 || d.pagoCents > 10000) return no("El pago por entrega va de $0 a $100.", "Pay per delivery goes from $0 to $100.");
  if (!["weekly", "biweekly", "monthly"].includes(d?.periodo)) return no("Elige cada cuánto se paga.", "Choose how often it's paid.");
  if (!/^\d{1,18}$/.test(String(driverId))) return no("Ese repartidor no es de tu negocio.", "That driver isn't on your team.");
  return tx(async (c) => {
    const x = (await c.query<{ id: string }>(`select id::text from delivery_drivers where id = $1::bigint and business_id = $2 and kind = 'fixed' and status in ('invited', 'active') for update`, [driverId, negocio])).rows[0];
    if (!x) return no("Ese repartidor no es de tu negocio.", "That driver isn't on your team.");
    // Frente a lo último que se propuso o acordó: diez veces o más se confirma (el panel manda `confirmado`, aunque sea null).
    const era = d.confirmado === undefined ? null : (await c.query<{ p: number }>(`select pay_per_delivery_cents as p from driver_terms where driver_id = $1::bigint and rejected_at is null and ended_at is null order by id desc limit 1`, [x.id])).rows[0];
    const pide = !era ? null : pideConfirmar([{ campo: "pago", nombre: { es: "Pago por entrega", en: "Pay per delivery" }, antes: era.p, ahora: d.pagoCents }], d.confirmado);
    if (pide) return { ok: false as const, msg: pide.mensaje, confirma: pide.confirma };
    await c.query(`update driver_terms set ended_at = now(), ended_reason = 'reemplazada' where driver_id = $1::bigint and accepted_at is null and rejected_at is null and ended_at is null`, [x.id]);
    const id = (await c.query<{ id: string }>(
      `insert into driver_terms (driver_id, business_id, city_id, shift, pay_per_delivery_cents, pay_period, proposed_by) select d.id, d.business_id, d.city_id, $2, $3, $4, $5::uuid from delivery_drivers d where d.id = $1::bigint and d.kind = 'fixed' returning id::text`,
      [x.id, turno, d.pagoCents, d.periodo, actorId])).rows[0]!.id;
    return { ok: true as const, id };
  });
}

/* El repartidor responde a la propuesta de SUS términos. Aceptar termina los vigentes de antes. */
export async function responderTerminos(userId: string, termsId: string, acepta: boolean): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!/^\d{1,18}$/.test(String(termsId))) return no("Esa propuesta ya no está.", "That offer is no longer there.");
  return tx(async (c) => {
    const t = (await c.query<{ id: string; did: string }>(
      `select t.id::text, t.driver_id::text as did from driver_terms t join delivery_drivers d on d.id = t.driver_id
        where t.id = $1::bigint and d.user_id = $2::uuid and d.kind = 'fixed' and d.status in ('invited', 'active') and t.accepted_at is null and t.rejected_at is null and t.ended_at is null
        for update of t`, [termsId, userId])).rows[0];
    if (!t) return no("Esa propuesta ya no está.", "That offer is no longer there.");
    if (acepta) {
      await c.query(`update driver_terms set ended_at = now(), ended_reason = 'cambiaron' where driver_id = $1::bigint and accepted_at is not null and ended_at is null`, [t.did]);
      await c.query(`update driver_terms set accepted_at = now() where id = $1::bigint`, [t.id]);
    } else await c.query(`update driver_terms set rejected_at = now() where id = $1::bigint`, [t.id]);
    return { ok: true as const };
  });
}
