import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { anotarDevolucionPago, devDeLaLlave, ejecutarDevolucionPago } from "./cobros";
import { db, tx } from "./db";
import type { DevCancelar } from "./devolucion-cancelar";
import { usd } from "./dinero-comun";
import { esNoEntrega, NO_ENTREGA_L, NO_ENTREGA_SQL, vuelve, type NoEntrega } from "./encargo-no-entregado-comun";
import { PROBLEMAS } from "./repartidor";

/* P-2b (la revisión; plan docs/diseno/plan/productos-p2b.md) · «No se pudo entregar»: el cierre de un encargo con entrega que ya salió. Como DoorDash y Uber
   Eats («customer unavailable»: se espera, queda quién lo dice y el viaje no se devuelve; si falla quien lo lleva, todo vuelve).
   - Dos motivos: nadie lo recibió (desde que empieza su franja) y no pudimos llevarlo. Cuánto vuelve: encargo-no-entregado-comun › vuelve.
   - Una vez: el cobro con candado primero y después la operación, como apartados › entregarPagado; el estado se mira con los candados puestos, así que contra
     «Entregado» gana uno solo. La devolución se anota en esa misma transacción con la llave pcx-<operación>, la del encargo que cancela el negocio: hay una
     sola por encargo y el barrido (encargos › barrerEncargosSinDevolver) la reconoce. Si no se puede anotar, no se cierra nada.
   - Rastro: el evento y la auditoría dicen quién lo dice (la persona del panel y, si lo avisó, el repartidor con su hora). Guardián encargoConFecha. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
export type ResNoEntrega = { ok: true; ya?: true; devolucion: DevCancelar } | { ok: false; msg: Bi; cambio?: number };
class Alto extends Error { constructor(readonly msg: Bi) { super(msg.es); } }

/* El cobro y su cuenta. candado: en la transacción que cierra, primero se bloquea el cobro y después se lee (así se ve lo que otro acaba de anotar). */
type Cuenta = { pid: string; st: string; cobrado: number; devuelto: number };
async function cuentaDe(c: Pick<PoolClient, "query">, op: string, candado: boolean): Promise<Cuenta | null> {
  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "encargos" });
  if (candado) await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'full' order by payments.id for update`, [op]);
  const p = (await c.query<{ pid: string; st: string; amt: number; ref: number }>(
    `select id::text as pid, status as st, amount_cents as amt, refunded_cents as ref from payments where operation_id = $1::bigint and kind = 'full' order by payments.id desc limit 1`, [op])).rows[0];
  if (!p) return null;
  const pend = (await c.query<{ n: number }>(`select coalesce(sum(amount_cents), 0)::int as n from refunds where payment_id = $1::bigint and status = 'pending'`, [p.pid])).rows[0]!.n;
  return { pid: p.pid, st: p.st, cobrado: p.amt, devuelto: p.ref + pend };
}

/* Lo que el panel enseña antes de confirmar: cuánto vuelve con cada motivo, y desde cuándo vale «nadie lo recibió». null = no aplica. */
export type VistaNoEntrega = { nadie: number; negocio: number; empezo: boolean };
export async function vistaNoEntrega(op: string, negocio: string): Promise<VistaNoEntrega | null> {
  const o = (await qAcceso<{ envio: number; propina: number; empezo: boolean }>({ negocio },
    `select o.delivery_cents as envio, o.tip_cents as propina, now() >= o.scheduled_at as empezo from operations o join operation_encargos e on e.operation_id = o.id and e.modo = 'delivery'
      where o.id = $1::bigint and o.business_id = $2 and o.status = 'confirmed' and o.stage = 'on_the_way'`, [op, negocio])).rows[0];
  if (!o) return null;
  const p = await txAcceso({ negocio }, (c) => cuentaDe(c, op, false));
  if (!p) return null;
  const x = { ...p, envio: o.envio, propina: o.propina };
  return { nadie: vuelve("enc_nadie", x), negocio: vuelve("enc_no_llevado", x), empezo: o.empezo };
}
/* Al aceptar uno con entrega: si hoy no hay quien lo lleve, el panel lo advierte (no lo impide: puede arreglarse antes de su día). */
export async function sinQuienLoLleve(negocio: string): Promise<"apagada" | "sin_repartidor" | null> {
  const r = (await db().query<{ on: boolean; rep: boolean }>(
    `select coalesce(s.delivery, false) and coalesce(s.who, 'team') = 'team' and 'pedidos' = any(b.modules_on) and not (coalesce(b.modules_off, '{}') ? 'delivery') as on,
            exists (select 1 from delivery_drivers d where d.business_id = b.id and d.kind = 'fixed' and d.status = 'active' and d.user_id is not null and repartidor_sancionado(d.user_id) is null) as rep
       from businesses b left join delivery_settings s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  return !r?.on ? "apagada" : r.rep ? null : "sin_repartidor";
}

const llaveDe = (op: string) => `pcx-${op}`;
/* visto: el monto que la pantalla enseñó al confirmar; si ya no es ese, no se hace nada y se dice el nuevo. */
export async function noEntregado(x: { negocio: string; numero: string; userId: string; motivo: unknown; visto: unknown }): Promise<ResNoEntrega> {
  const numero = String(x.numero ?? "");
  if (!esNoEntrega(x.motivo)) return no("Elige qué pasó.", "Choose what happened.");
  const m: NoEntrega = x.motivo;
  const o0 = /^\d{1,12}$/.test(numero) ? (await qAcceso<{ id: string }>({ negocio: x.negocio },
    `select o.id::text from operations o join operation_encargos e on e.operation_id = o.id and e.modo = 'delivery' where o.business_id = $1 and o.number = $2 and o.kind = 'order'`, [x.negocio, numero])).rows[0] : undefined;
  if (!o0) return no("Ese encargo no existe.", "That special order does not exist.");
  const h: { hecho: boolean; ref: string | null } = { hecho: false, ref: null };
  const r = await tx(async (c0): Promise<ResNoEntrega | null> => {
    const c = c0 as PoolClient;
    await ponerAcceso(c, { negocio: x.negocio });
    const p = await cuentaDe(c, o0.id, true);
    const o = (await c.query<{ status: string; stage: string | null; motivo: string | null; ciudad: string; envio: number; propina: number; empezo: boolean; drv: string | null; quien: string | null }>(
      `select o.status, o.stage, o.cancel_reason as motivo, o.city_id as ciudad, o.delivery_cents as envio, o.tip_cents as propina, clock_timestamp() >= o.scheduled_at as empezo, o.driver_id::text as drv,
              (select nullif(trim(u.first_name), '') from users u where u.id = $2::uuid) as quien from operations o where o.id = $1::bigint for update of o`, [o0.id, x.userId])).rows[0]!;
    if (o.status === "cancelled" && esNoEntrega(o.motivo)) return null; // el segundo toque: ya está hecho
    if (o.status === "done") return no("Este encargo ya se marcó «Entregado».", "This special order was already marked “Delivered”.");
    if (o.status !== "confirmed" || o.stage !== "on_the_way") return no("Este encargo no está en camino. Actualiza la pantalla.", "This special order is not on its way. Refresh the screen.");
    if (m === "enc_nadie" && !o.empezo) return no("Su franja todavía no empieza: «Nadie lo recibió» se marca desde esa hora.", "Its time window has not started: “Nobody received it” can be marked from then on.");
    if (!p || !["captured", "partially_refunded", "refunded"].includes(p.st)) return no("El cobro de este encargo no está cerrado. Escríbenos y lo revisamos.", "This special order’s charge is not settled. Contact us and we will review it.");
    if ((await c.query(`select 1 from disputes where payment_id = $1::bigint and status in ('needs_response', 'under_review', 'lost', 'accepted') limit 1`, [p.pid])).rowCount)
      return no("El cliente reclamó este cobro a su banco: lo resuelve el equipo de To'Latino. Escríbenos.", "The client disputed this charge with their bank: the To'Latino team handles it. Contact us.");
    const monto = vuelve(m, { ...p, envio: o.envio, propina: o.propina });
    if (Number(x.visto) !== monto) return { ...no(`El monto cambió: ahora se devuelven ${usd(monto)}. Revisa y confirma otra vez.`, `The amount changed: ${usd(monto)} is now refunded. Review and confirm again.`), cambio: monto };
    // Quién lo dice: la persona del panel y, si el repartidor avisó que nadie contestó, él y a qué hora.
    const rep = o.drv && m === "enc_nadie" ? (await c.query<{ rep: string; hora: string }>(
      `select d.display_name as rep, to_char(e.at at time zone k.timezone, 'HH24:MI') as hora from operation_events e join delivery_drivers d on d.id = $2::bigint and d.user_id = uuid_o_nulo(e.actor_id)
         join operations o on o.id = e.operation_id and o.business_id = d.business_id join cities k on k.id = o.city_id
        where e.operation_id = $1::bigint and e.kind = 'driver_issue' and starts_with(e.note->>'es', $3) order by e.at desc, e.id desc limit 1`, [o0.id, o.drv, `Problema: ${PROBLEMAS.noresponde!.es}`])).rows[0] ?? null : null;
    const l = NO_ENTREGA_L[m], q = o.quien ?? "", nota = {
      es: `No se pudo entregar: ${l.es}. Lo dice ${q || "el negocio"}${rep ? `; ${rep.rep} avisó a las ${rep.hora} que nadie contestaba` : ""}`,
      en: `Could not deliver: ${l.en}. Stated by ${q || "the business"}${rep ? `; ${rep.rep} reported at ${rep.hora} that nobody answered` : ""}` };
    await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'business', cancel_reason = $2,
                     details = details || jsonb_build_object('cxNeg', jsonb_build_object('m', $2::text, 't', null)), updated_at = now() where id = $1::bigint`, [o0.id, m]);
    if (monto > 0) {
      const an = await anotarDevolucionPago(c, { paymentId: p.pid, centavos: monto, por: "business", actorId: x.userId, motivo: `Encargo no entregado: ${l.es}`, idem: llaveDe(o0.id), nadieMira: true });
      if (!an.ok) throw new Alto(an.msg); // no se cierra sin su devolución
      h.ref = an.id;
    }
    await c.query(`update delivery_offers set status = 'cancelled' where operation_id = $1::bigint and status = 'open'`, [o0.id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'not_delivered', 'member', $2, $3::jsonb)`, [o0.id, x.userId, JSON.stringify(nota)]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('user', $1, 'pedido.no_entregado', 'operation', $2, $3, $4::jsonb, $5::jsonb, $6)`,
      [x.userId, o0.id, o.ciudad, JSON.stringify({ pedido: `#${numero}`, estado: "on_the_way" }),
        JSON.stringify({ pedido: `#${numero}`, estado: "cancelado", motivo: m, devuelve: monto, yaDevuelto: p.devuelto, envio: o.envio, propina: o.propina, repartidor: rep }), l.es]);
    h.hecho = true;
    return null;
  }).catch((e: unknown): ResNoEntrega => { if (e instanceof Alto) return { ok: false, msg: e.msg }; throw e; });
  if (r) return r;
  if (h.ref) await ejecutarDevolucionPago(h.ref, { nadieMira: true });
  const d = await comoQuedo(o0.id);
  if (h.hecho) await avisar(o0.id, d); // el segundo toque no avisa con la devolución a medias; si el proceso murió, el barrido (avisarPendientes)
  return { ok: true, ...(h.hecho ? {} : { ya: true as const }), devolucion: d };
}
/* Lo que pasó de verdad con la devolución del cierre (de la base, por su llave). */
export async function comoQuedo(op: string): Promise<DevCancelar> {
  const p = (await qAcceso<{ id: string }>({ sistema: "encargos" }, `select id::text from payments where operation_id = $1::bigint and kind = 'full' order by payments.id desc limit 1`, [op])).rows[0];
  return (p && (await devDeLaLlave(p.id, llaveDe(op)))) || { e: "nada", monto: 0 };
}
/* A quien encargó, con el monto y por qué; al repartidor, que ya no lo lleva. Una vez cada uno. */
async function avisar(op: string, d: DevCancelar): Promise<void> {
  const o = (await db().query<{ m: NoEntrega }>(`select cancel_reason as m from operations where id = $1::bigint and status = 'cancelled' and cancel_reason in ${NO_ENTREGA_SQL}`, [op])).rows[0];
  if (o) await (await import("./encargos-ciclo")).avisarNoEntregado(op, o.m, d);
}
/* El barrido: si el proceso murió después de cerrar, el aviso sale igual. */
export async function avisarPendientes(): Promise<void> {
  const L = (await db().query<{ id: string }>(
    `select o.id::text from operation_encargos e join operations o on o.id = e.operation_id
      where e.modo = 'delivery' and e.fecha > (now() - interval '30 days')::date and o.status = 'cancelled' and o.cancel_reason in ${NO_ENTREGA_SQL}
        and o.cancelled_at between now() - interval '3 days' and now() - interval '2 minutes'
        and not exists (select 1 from notif_once n where n.key = 'enc_no_entregado:' || o.id || ':' || o.user_id) order by o.cancelled_at, o.id limit 50`)).rows;
  const B = new (await import("./barrido-uno")).Fallos("encargos.noEntregado");
  await B.cada(L, (x) => `op ${x.id}`, async (x) => avisar(x.id, await comoQuedo(x.id)));
  B.fin();
}
