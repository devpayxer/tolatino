import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { DIAS_S } from "./citas-salud";
import { tx } from "./db";
import { VUELVE, type ProximaCliente } from "./salud-proxima-comun";

/* DO-3 · Doctores: cuándo volver (como el «recall» de Zocdoc y de MyChart). La app deja pedir hasta DIAS_S días adelante, así que un «vuelve en 3 meses» se perdía.
   · El consultorio lo marca en una cita que terminó (hasta 30 días después); nunca en una a la que la persona no llegó.
   · La persona lo ve en su cita y lo puede quitar. Recibe UN aviso, neutro, cuando ya puede pedirla; ninguno si ya tiene otra cita ahí.
   · La fecha vive en op_private (RLS) y se borra 30 días después de cumplirse. La auditoría no la dice. */
type Bi = { es: string; en: string };
type Res = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string): Res => ({ ok: false, msg: { es, en } });
const TERMINADA = `o.kind = 'appointment' and o.details->>'rubro' = 'salud' and o.status = 'done' and coalesce(o.status_detail, '') <> 'noshow'`;
export const PUEDE_MARCAR = `${TERMINADA} and o.done_at > now() - interval '30 days'`;

export async function proximaPoner(negocio: string, numero: string, cuando: string | null, alGuardar: (c: PoolClient) => Promise<void>): Promise<Res> {
  const v = cuando === null ? null : VUELVE.find((x) => x[0] === cuando);
  if (v === undefined) return no("Elige cuándo.", "Choose when.");
  return tx(async (c) => {
    await ponerAcceso(c, { negocio });
    const o = (await c.query<{ id: string; fecha: string | null }>(
      `select o.id::text, ((o.done_at at time zone ci.timezone) + $3::interval)::date::text as fecha from operations o join cities ci on ci.id = o.city_id
        where o.business_id = $1 and o.number = $2 and ${PUEDE_MARCAR} for update of o`, [negocio, numero, v?.[3] ?? null])).rows[0];
    if (!o) return no("Esto se marca en una cita terminada, hasta 30 días después.", "This is set on a finished visit, up to 30 days later.");
    // Una sola vez avisada (o quitada por la persona), esa cita ya no la vuelve a tocar.
    const p = (await c.query<{ ya: boolean }>(`select follow_sent_at is not null as ya from op_private where operation_id = $1::bigint for update`, [o.id])).rows[0];
    if (p?.ya) return no("Ya no se puede cambiar en esta cita.", "It can no longer be changed on this visit.");
    await c.query(`insert into op_private (operation_id, follow_on) values ($1::bigint, $2::date)
                   on conflict (operation_id) do update set follow_on = excluded.follow_on where op_private.follow_sent_at is null`, [o.id, o.fecha]);
    await alGuardar(c);
    return { ok: true as const };
  });
}

/* La persona lo quita: se borra la fecha y no se le avisa. */
export async function proximaQuitar(userId: string, numero: string): Promise<Res> {
  const n = (await qAcceso({ usuario: userId }, `update op_private p set follow_on = null, follow_sent_at = coalesce(p.follow_sent_at, now()) from operations o
     where o.id = p.operation_id and o.user_id = $1 and o.number = $2 and o.kind = 'appointment' and o.details->>'rubro' = 'salud' and p.follow_on is not null`, [userId, numero])).rowCount;
  return n ? { ok: true } : no("Ya estaba quitado.", "It was already removed.");
}

export async function proximaDe(userId: string, numero: string): Promise<ProximaCliente | null> {
  return (await qAcceso<ProximaCliente>({ usuario: userId },
    `select p.follow_on::text as fecha, p.follow_on - ${DIAS_S - 1} <= (now() at time zone ci.timezone)::date as ya, p.follow_sent_at is null as aviso
       from op_private p join operations o on o.id = p.operation_id join cities ci on ci.id = o.city_id where o.user_id = $1 and o.number = $2 and ${TERMINADA} and p.follow_on is not null`, [userId, numero])).rows[0] ?? null;
}

const HOY = `(now() at time zone 'UTC')::date`; // solo márgenes (uno o dos días de más); lo que decide es la hora de cada ciudad
/* El barrido: reclama en una sola sentencia (un aviso por cita, aunque corran dos) y borra lo que ya pasó. De día en la ciudad, y no antes de 2 horas de terminar, por si el consultorio se equivocó.
   Ni a quien ya tiene otra cita ahí, ni a quien ya volvió, ni a una cuenta que se borró. Un aviso que no quedó se suelta para la próxima vuelta. */
export async function barrerProximas() {
  const r = (await qAcceso<{ id: string; number: string; uid: string }>({ sistema: "barrido-citas" },
    `update op_private p set follow_sent_at = now() from operations o
      where o.id = p.operation_id and p.operation_id in (
        select p2.operation_id from op_private p2 join operations o on o.id = p2.operation_id join cities ci on ci.id = o.city_id join businesses b on b.id = o.business_id join users u on u.id = o.user_id and u.status not in ('deleted_pending', 'deleted', 'merged')
         where p2.follow_on <= ${HOY} + 15 and p2.follow_sent_at is null and ${TERMINADA} and b.status = 'active' and o.done_at < now() - interval '2 hours'
           and p2.follow_on - ${DIAS_S - 1} <= (now() at time zone ci.timezone)::date and extract(hour from now() at time zone ci.timezone) between 9 and 18
           and not exists (select 1 from operations x where x.user_id = o.user_id and x.business_id = o.business_id and x.kind = 'appointment'
                             and (x.status in ('pending', 'change_proposed', 'confirmed') or (x.status = 'done' and coalesce(x.status_detail, '') <> 'noshow' and x.id <> o.id and x.scheduled_at > o.scheduled_at)))
         order by p2.follow_on limit 200 for update of p2 skip locked)
        and p.follow_sent_at is null
      returning o.id::text, o.number, o.user_id::text as uid`)).rows;
  if (r.length) { const { avisar } = await import("./avisos"); for (const x of r)
    if ((await avisar(x.uid, "sal_cita_volver", {}, { href: `/cita/${x.number}`, ref: ["appointment", x.number] })) === false)
      await qAcceso({ sistema: "barrido-citas" }, `update op_private set follow_sent_at = null where operation_id = $1::bigint and follow_on is not null`, [x.id]); }
  await qAcceso({ sistema: "barrido-citas" }, `update op_private set follow_on = null, follow_sent_at = coalesce(follow_sent_at, now()) where follow_on < ${HOY} - 30`);
  return r.length;
}
