import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import type { Staff } from "./admin";
import { cobrarOperacion } from "./cobros";
import { db, tx } from "./db";
import { motivoDinero } from "./dinero-comun";
import type { NoFogon } from "./fogon";
import { DISPUTA_VIVA } from "./mercado";
import { AYUDA_EQ, cerrarNoRecogido } from "./pedido-tarde";
import { AYUDA_VIVA_SQL, FOGON_SIN_MARCAR_SQL } from "./pedido-tarde-comun";
import { operacionCerrada } from "./sistema/vidrio";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* Fogón · Un pedido que quedó sin marcar y su día ya pasó (plan docs/diseno/plan/fogon-f3.md, reglas 13 y 14). Tres salidas: «Se lo entregué» (aquí), «No lo recogió» (pedido-tarde › cerrarNoRecogido, el
   motor de los demás pedidos) y devolver (pedido-cancelar). Las dos primeras no mueven el cobro: la comida se hizo. Quien pidió recibe el aviso y tiene 7 días para pedir ayuda, que detiene el pago al negocio.
   Comparado (BU): Uber Eats y DoorDash (el negocio o soporte cierran lo que nadie recogió, con su registro, y el cliente puede reclamar) y Square (marcar cumplido un pedido atrasado). */
type Bi = { es: string; en: string };
const no = (es: string, en: string): NoFogon => ({ ok: false, msg: { es, en } });
type Quien = { negocio: string; userId: string } | { equipo: string; motivo: string };
export async function entregadoDespues(q: Quien, numero: string): Promise<{ ok: true; ya?: true } | NoFogon> {
  const eq = "equipo" in q, entra = eq ? { equipo: q.equipo } : { negocio: q.negocio };
  const o0 = /^\d{1,12}$/.test(numero) ? (await qAcceso<{ id: string; abierto: boolean }>(entra, `select o.id::text, ${FOGON_SIN_MARCAR_SQL} as abierto from operations o where o.number = $1 and o.kind = 'order' and ($2::text is null or o.business_id = $2)`, [numero, eq ? null : q.negocio])).rows[0] : undefined;
  if (!o0) return no("Ese pedido no existe.", "That order does not exist.");
  if (o0.abierto) await cobrarOperacion(o0.id); // un cobro a medias se termina antes, fuera de la transacción
  const r = await tx(async (c0): Promise<{ ok: true; ya?: true } | NoFogon> => {
    const c = c0 as PoolClient;
    await ponerAcceso(c, entra);
    await c.query(`select 1 from payments where operation_id = $1::bigint order by payments.id for update`, [o0.id]);
    await c.query(`select 1 from operations o where o.id = $1::bigint for update of o`, [o0.id]);
    const o = (await c.query<{ vivo: boolean; hecho: boolean; stage: string | null; ciudad: string; pago: string | null; ayuda: boolean; disputa: boolean }>(
      `select ${FOGON_SIN_MARCAR_SQL} as vivo, o.status = 'done' as hecho, o.stage, o.city_id as ciudad, (select p.status from payments p where p.operation_id = o.id and p.kind = 'full' order by p.id desc limit 1) as pago, ${AYUDA_VIVA_SQL} as ayuda,
              exists (select 1 from payments p join disputes d on d.payment_id = p.id where p.operation_id = o.id and d.status in ${DISPUTA_VIVA}) as disputa from operations o where o.id = $1::bigint`, [o0.id])).rows[0]!;
    if (o.hecho) return { ok: true, ya: true };
    if (!o.vivo) return no("Este pedido ya cambió. Actualiza la pantalla.", "This order already changed. Refresh the screen.");
    if (o.disputa) return no("El cliente reclamó este cobro a su banco: se resuelve desde la disputa.", "The client disputed this charge with their bank: it is resolved from the dispute.");
    if (o.ayuda) return eq ? AYUDA_EQ : no("El cliente pidió ayuda con este pedido: contéstale. Si en 24 horas no la pasa a To'Latino, puedes cerrarlo.", "The client asked for help with this order: answer them. If they do not send it to To'Latino within 24 hours, you can close it.");
    if (!["captured", "partially_refunded", "refunded"].includes(o.pago ?? "")) return no("El banco todavía no cobra este pedido. Prueba en un momento.", "The bank has not charged this order yet. Try again in a moment.");
    await c.query(`update operations set status = 'done', stage = 'picked_up', done_at = now(), details = details || jsonb_build_object('recogido_con', $2::text), updated_at = now() where id = $1::bigint`, [o0.id, eq ? "equipo" : "negocio"]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'picked_up', $2, $3, $4::jsonb)`, [o0.id, eq ? "admin" : "member", eq ? q.equipo : q.userId,
      JSON.stringify(eq ? { es: "To'Latino lo cerró como entregado después de su día", en: "To'Latino closed it as handed over after its day" } : { es: "El negocio dijo después de su día que lo entregó", en: "The business said after its day that it was handed over" })]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ($1, $2, 'pedido.entregado_despues', 'operation', $3, $4, $5::jsonb, $6::jsonb, $7)`,
      [eq ? "staff" : "user", eq ? q.equipo : q.userId, o0.id, o.ciudad, JSON.stringify({ pedido: `#${numero}`, estado: o.stage ?? "preparing" }), JSON.stringify({ pedido: `#${numero}`, estado: "entregado", sin_codigo: true }), eq ? q.motivo : "Se marcó después de su día"]);
    return { ok: true };
  });
  if (r.ok) await avisarEntregadoDespues(o0.id);
  return r;
}
async function avisarEntregadoDespues(op: string): Promise<void> {
  const o = (await db().query<{ uid: string; num: string; biz: string; con: string }>(`select o.user_id::text as uid, o.number as num, b.name as biz, o.details->>'recogido_con' as con from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint and o.status = 'done' and o.details->>'recogido_con' in ('negocio', 'equipo')`, [op])).rows[0];
  if (!o) return;
  const quien: Bi = o.con === "equipo" ? { es: "To’Latino", en: "To’Latino" } : { es: "El negocio", en: "The business" };
  await (await import("./avisos")).avisar(o.uid, "fog_entregado", { quien, num: `#${o.num}`, negocio: o.biz }, { href: `/pedido/${o.num}`, ref: ["order", o.num], unaVez: `fog_entregado:${op}` }).catch(() => undefined);
  await (await import("./correo/recibos")).reciboPedido(op);
}

/* ── Super Admin ── El equipo cierra uno que el negocio dejó sin marcar: no devuelve nada (para eso están «Cancelar pedido» y «Devolver»). El permiso de dinero, su ciudad, nunca lo suyo ni lo de su negocio, y su motivo. */
export async function cerrarPedidoEquipo(s: Staff, x: { numero: unknown; que: unknown; motivo: unknown }): Promise<{ ok: true } | NoFogon> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no cierra pedidos cobrados (es el permiso de dinero).", "Your role does not close paid orders (it's the money permission).");
  if (x?.que !== "entregado" && x?.que !== "no_recogido") return no("Elige qué pasó.", "Choose what happened.");
  const mo = motivoDinero(x?.motivo, { min: 3, max: 300 });
  if (!mo.ok) return { ok: false, msg: mo.msg };
  const numero = String(x?.numero ?? ""), o = /^\d{1,12}$/.test(numero) ? (await db().query<{ id: string; uid: string; biz: string }>(
    `select o.id::text, o.user_id::text as uid, o.business_id as biz from operations o where o.number = $1 and o.kind = 'order' and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))`, [numero, s.ciudadesRol])).rows[0] : undefined;
  if (!o) return no("Ese pedido no existe o no es de tus ciudades.", "That order does not exist or is not in your cities.");
  if (await esSuPersona(db(), s.id, o.uid)) return no("Ese pedido es de tu cuenta, o de una que se juntó con la tuya: lo cierra otra persona del equipo.", "That order belongs to your account, or one merged with yours: another team member closes it.");
  if (await esSuNegocio(db(), s.id, o.biz)) return no("Ese pedido es de un negocio tuyo: lo cierra otra persona del equipo.", "That order belongs to a business of yours: another team member closes it.");
  if (await operacionCerrada(s.id, numero)) return no("Esa operación es reservada: ábrela con su motivo antes de decidir.", "That transaction is private: open it with a reason before deciding.");
  const q = { equipo: s.id, motivo: mo.m }, r = x.que === "entregado" ? await entregadoDespues(q, numero) : await cerrarNoRecogido(q, numero);
  if (!r.ok) return r;
  if (r.ya) return no("Ese pedido ya estaba cerrado. Actualiza la pantalla.", "That order was already closed. Refresh the screen."); // lo cerró otra persona: ni aviso ni registro nuevos
  const como: Bi = x.que === "entregado" ? { es: "entregado", en: "handed over" } : { es: "no recogido", en: "not picked up" };
  await (await import("./avisos")).avisarNegocio(o.biz, "biz_fog_cerrado", { num: numero, como }, { href: `/panel/${o.biz}/hoy?det=ped:${numero}`, ref: ["order", numero], unaVez: `biz_fog_cerrado:${o.id}` }).catch(() => undefined);
  return { ok: true };
}
