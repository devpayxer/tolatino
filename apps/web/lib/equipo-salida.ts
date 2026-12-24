import "server-only";
import { qAcceso, ponerAcceso } from "./acceso-db";
import { db, tx } from "./db";
import type { DevCuenta } from "./devolucion-cancelar";
import { uuidONulo } from "./llave-sql";

/* Equipo E-4 (docs/diseno/plan/carril-equipo.md) · Lo que tiene a su nombre alguien del equipo, y qué hacer con eso ANTES de que se vaya (o deje de atender). Tres salidas: pasarlo a
   otra persona, dejarlo por asignar, o cancelarlo con aviso y devolución. Fresha obliga a mover las citas antes de archivar a alguien, y Square avisa cuántas tiene: aquí se ven las dos cosas
   juntas y se elige en la misma pantalla. En la base, nada vivo queda a nombre de quien ya no está (disparador de la 1245), aunque la salida venga de otra parte. */
type Bi = { es: string; en: string };
export type QueTiene = {
  citas: number; empezadas: number; clientes: number; conversaciones: number; conDinero: number; silla: number; proxima: string | null;
  reparte: boolean; aQuien: { id: string; nombre: string }[];
};
export type Salida = "pasar" | "soltar" | "cancelar";
export const esSalida = (x: unknown): x is Salida => x === "pasar" || x === "soltar" || x === "cancelar";
export type Hecho = { pasadas: number; sueltas: number; canceladas: number };

type Viva = { id: string; numero: string; status: string; empezada: boolean; dinero: boolean; silla: boolean };
/* Sus citas vivas. `dinero`: hay algo retenido o cobrado sin devolver; `silla`: ese dinero está en la cuenta de la silla que renta. */
async function vivas(negocio: string, mid: string): Promise<Viva[]> { // `payments` está protegida por fila: sin decir qué negocio pide, el dinero no se ve
  return (await qAcceso<Viva>({ negocio },
    `select v.id::text, v.number as numero, v.status, v.detalle not in ('', 'seg') as empezada, coalesce(p.hay, false) as dinero, coalesce(p.hay, false) and m.kind = 'renter' and b.svc_model = 'chair' as silla
       from citas_vivas_de($1::uuid) v join business_members m on m.id = $1::uuid and m.business_id = $2 join businesses b on b.id = m.business_id
       left join lateral (select true as hay from payments x where x.operation_id = v.id and x.kind <> 'plan' and x.status in ('held', 'captured', 'partially_refunded') limit 1) p on true
      order by v.scheduled_at, v.id`, [mid, negocio])).rows;
}

/* Lo que ve quien va a quitarla. Solo cuentas: el nombre de los clientes no viaja (quien maneja el equipo puede no llevar Hoy). */
export async function queTiene(negocio: string, miembro: string): Promise<QueTiene | null> {
  const mid = uuidONulo(miembro);
  if (!mid) return null;
  const m = (await db().query<{ uid: string | null }>(`select user_id::text as uid from business_members where id = $1::uuid and business_id = $2 and status = 'active'`, [mid, negocio])).rows[0];
  if (!m) return null;
  const [L, c, h, r, g] = await Promise.all([
    vivas(negocio, mid),
    db().query<{ n: number; prox: string | null }>(`select count(distinct v.user_id)::int as n, min(v.scheduled_at) filter (where v.scheduled_at > now())::text as prox from citas_vivas_de($1::uuid) v`, [mid]),
    qAcceso<{ n: number }>({ negocio }, `select count(*)::int as n from chat_threads where business_id = $1 and assigned_user_id = $2::uuid`, [negocio, m.uid]),
    db().query(`select 1 from delivery_drivers where business_id = $1 and user_id = $2::uuid and status = 'active' limit 1`, [negocio, m.uid]),
    db().query<{ id: string; nombre: string }>(`select id::text, display_name as nombre from business_members where business_id = $1 and status = 'active' and takes_bookings and hidden_by_admin is null and id <> $2::uuid order by (kind = 'owner') desc, sort, display_name`, [negocio, mid]),
  ]);
  return {
    citas: L.filter((x) => !x.empezada).length, empezadas: L.filter((x) => x.empezada).length, clientes: c.rows[0]?.n ?? 0, conversaciones: h.rows[0]?.n ?? 0,
    conDinero: L.filter((x) => x.dinero).length, silla: L.filter((x) => x.silla).length, proxima: c.rows[0]?.prox ?? null, reparte: !!r.rowCount, aQuien: g.rows,
  };
}

const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
const MOTIVO: Bi = { es: "Quien te iba a atender ya no está disponible.", en: "The person who was going to see you is no longer available." };
const fallo = (d: DevCuenta) => d.fallidas + d.retenidas > 0;

/* Hace lo elegido con cada cita viva, ANTES de que la persona salga. Una cita, una transacción (con su candado). Si algo que tenía que devolverse no salió, se detiene: la persona no se
   quita todavía y se dice cuál. Lo cobrado en la cuenta de una silla rentada se cancela con devolución siempre: nadie más puede atender lo que esa silla ya cobró. */
export async function resolverLoSuyo(x: { negocio: string; miembro: string; que: Salida; a?: string | null; actor: string; ord: boolean; pay: boolean }): Promise<{ ok: true; hecho: Hecho } | { ok: false; msg: Bi }> {
  const hecho: Hecho = { pasadas: 0, sueltas: 0, canceladas: 0 }, L = await vivas(x.negocio, x.miembro);
  if (!L.length) return { ok: true, hecho };
  if (!x.ord) return no("Tiene citas por venir, y tú no llevas Hoy y pedidos. Pídeselo a quien es dueño.", "They have upcoming bookings, and you do not have Today and orders. Ask the owner.");
  const cancela = L.filter((v) => x.que === "cancelar" || v.silla);
  if (cancela.some((v) => v.empezada)) return no("Tiene un trabajo empezado con dinero de por medio. Ciérralo primero en Hoy.", "They have a job in progress with money involved. Close it first in Today.");
  if (x.que === "soltar" && L.some((v) => v.empezada)) return no("Tiene un trabajo empezado. Ciérralo en Hoy, o pásaselo a otra persona.", "They have a job in progress. Close it in Today, or hand it to someone else.");
  if (cancela.some((v) => v.dinero) && !x.pay) return no("Hay depósitos por devolver, y tú no llevas Cobros. Pídeselo a quien es dueño.", "There are deposits to refund, and you do not have Payouts. Ask the owner.");
  if (x.que === "pasar" && !uuidONulo(x.a)) return no("Elige a quién se las pasas.", "Choose who takes them.");
  const { cancelarCitaNegocio } = await import("./citas-negocio"), { citaPaso } = await import("./citas-flujo"), { relevar } = await import("./citas-relevo");
  for (const v of L) {
    if (cancela.includes(v)) {
      const r = v.status === "confirmed" ? await cancelarCitaNegocio(x.negocio, v.numero, MOTIVO.es, x.actor, x.pay) : await citaPaso(x.negocio, v.numero, "nopuedo", x.actor);
      if (!r.ok) return no(`La cita ${v.numero} no se pudo cancelar: ${r.msg.es}`, `Booking ${v.numero} could not be cancelled: ${r.msg.en}`);
      hecho.canceladas++;
      if ("devolucion" in r && r.devolucion && fallo(r.devolucion)) return no(`La cita ${v.numero} quedó cancelada, pero su devolución todavía no sale. La persona sigue en tu equipo: vuelve a intentarlo cuando esté devuelta.`, `Booking ${v.numero} is cancelled, but its refund has not gone through yet. The person is still on your team: try again once it is refunded.`);
    } else if (x.que === "pasar") {
      const r = await relevar({ negocio: x.negocio, numero: v.numero, a: x.a!, actor: x.actor, causa: "pasada" });
      if (r.ok) hecho.pasadas++; else hecho.sueltas++; // la que no puede tomar queda por asignar (la suelta la base al salir la persona) y se dice cuántas
    } else hecho.sueltas++;
  }
  return { ok: true, hecho };
}

/* Sigue en el equipo pero deja de atender (la suspendió To'Latino, o perdió Hoy): lo que quedaba «por asignar» se suelta aquí, sin quitarla. */
export async function soltarLoSuyo(negocio: string, miembro: string, actor: string): Promise<number> {
  return tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    await ponerAcceso(c, { negocio });
    const L = (await c.query<{ id: string; ciudad: string }>(`select o.id::text, o.city_id as ciudad from citas_vivas_de($1::uuid) v join operations o on o.id = v.id where o.business_id = $2 and v.detalle in ('', 'seg') order by o.id for update of o`, [miembro, negocio])).rows;
    for (const o of L) {
      await c.query(`update operations set member_id = null, updated_at = now(), status = case when status = 'change_proposed' then 'pending' else status end, respond_by = case when status = 'change_proposed' then greatest(respond_by, now() + interval '2 hours') else respond_by end where id = $1::bigint`, [o.id]);
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and kind = 'time' and status = 'open'`, [o.id]);
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'unassigned', 'member', $2, '{"es": "Quedó por asignar", "en": "Needs someone assigned"}'::jsonb)`, [o.id, actor]);
      await c.query(`insert into cita_relevos (operation_id, business_id, city_id, de_member, causa) values ($1::bigint, $2, $3, $4::uuid, 'soltada')`, [o.id, negocio, o.ciudad, miembro]);
    }
    return L.length;
  });
}
