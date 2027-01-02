import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { soloCobros } from "./aviso-dinero";
import { anotarDevolucionPago, bajarLoRetenido, ejecutarDevolucionPago } from "./cobros";
import { tx } from "./db";
import { usd } from "./dinero-comun";
import { LISTO_AHORA_SQL } from "./pedido-tarde-comun";
import { cobroPorAclarar, totalPagaSql, yaSalioSql } from "./reparto-comun";

/* 1 ene 2027 · Comida, pasar a recoger (docs/diseno/plan/comida-ayuda-motor.md, E1 a E6; 1517) · Un pedido a domicilio que nadie lleva todavía pasa a recogerse, una vez y sin vuelta. Vuelven el
   envío y la propina; el cargo de servicio se queda. El pedido conserva los montos con que se hizo (operations_totales_fijos): lo que ya no se paga lo dice pickup_switches.
   Sin cobrar: baja lo retenido. Cobrado: devolución con la llave prc-<pedido>-p<cobro>, que se manda después de guardar. En efectivo: se paga menos en el local.
   Si el banco resultó haber cobrado lo de antes (el cobro se cruzó con el cambio), lo de más vuelve con esa misma llave: devolverLoDeRecoger, al anotar el cobro y en el barrido.
   Con DoorDash pedido o con su reparto ya fijado no se puede, y recogerDelCliente lo dice para que no se ofrezca. Guardián pasarARecoger. */
type Bi = { es: string; en: string };
type No = { ok: false; msg: Bi; cambio?: { antes: number; paga: number; vuelve: number } };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const NUM = /^\d{1,12}$/;
export const llaveRecoger = (op: string, pago: string) => `prc-${op}-p${pago}`;

type Fila = { id: string; negocio: string; ciudad: string; on: boolean; status: string; stage: string | null; mode: string | null; ya: boolean; conductor: boolean; salio: boolean; alcohol: boolean; encargo: boolean; drive: boolean; externa: boolean; recoge: boolean; caja: boolean; abierto: boolean; listo: string | null;
  enApp: boolean; antes: number; envio: number; propina: number; pago: string | null; pst: string | null; monto: number | null; fee: number | null; servicio: number | null; devuelto: number | null; fallo: string | null; duda: boolean; cobros: number };
const HORA = `greatest(now(), coalesce(o.scheduled_at + make_interval(mins => o.extra_min), now()), coalesce(${LISTO_AHORA_SQL}, now())) at time zone c.timezone`;
const FILA = `select o.id::text, o.business_id as negocio, o.city_id as ciudad, flag_en_ciudad('comida.pasar_a_recoger', o.city_id) and not o.mayoreo and exists (select 1 from businesses bc where bc.id = o.business_id and bc.category_id = 'NEG-FOOD') as on, o.status, o.stage, o.mode, exists (select 1 from pickup_switches s where s.operation_id = o.id) as ya,
       o.driver_id is not null as conductor, ${yaSalioSql("o")} as salio, coalesce(o.alcohol, false) as alcohol, exists (select 1 from operation_encargos e where e.operation_id = o.id) as encargo,
       exists (select 1 from operation_drive_splits s where s.operation_id = o.id) or exists (select 1 from drive_deliveries d where d.operation_id = o.id and (d.picked_up_at is not null or d.status not in ('cancelled', 'quote_rejected'))) as drive,
       o.status = 'confirmed' and o.details->>'ext' is not null as externa, coalesce(ds.pickup, true) as recoge, coalesce(ds.pay_cash_pickup, true) as caja, negocio_abierto(o.business_id, ${HORA}) as abierto, to_char(${HORA}, 'HH24:MI') as listo,
       o.pay_mode = 'app' as "enApp", ${totalPagaSql("o")} as antes, o.delivery_cents as envio, o.tip_cents as propina, p.id::text as pago, p.status as pst, p.amount_cents as monto, p.fee_cents as fee, p.service_cents as servicio, p.refunded_cents as devuelto, p.failure_code as fallo,
       coalesce(cobro_en_duda(p.id) is not null or cobro_en_disputa(p.id) or exists (select 1 from refunds r where r.payment_id = p.id and r.status <> 'failed'), false) as duda,
       (select count(*)::int from payments x where x.operation_id = o.id and x.status <> 'released') as cobros
  from operations o join cities c on c.id = o.city_id left join delivery_settings ds on ds.business_id = o.business_id
  left join lateral (select * from payments p where p.operation_id = o.id and p.kind = 'full' and p.status <> 'released' order by p.id desc limit 1) p on true`;

/* Por qué no (null: se puede). Todo lo que se mira al enseñarlo se mira otra vez al confirmar, con los cobros y el pedido tomados. */
function porQueNo(o: Fila): No | null {
  if (o.ya) return no("Este pedido ya es para recoger.", "This order is already a pickup.");
  if (o.mode !== "delivery") return no("Este pedido no es a domicilio.", "This order is not a delivery.");
  if (!["pending", "confirmed"].includes(o.status)) return no("Este pedido ya cambió. Actualiza la pantalla.", "This order already changed. Refresh the screen.");
  if (o.drive) return no("Este pedido lo lleva DoorDash y no se puede pasar a recoger.", "DoorDash is delivering this order, so it can’t be changed to pickup.");
  if (o.conductor || o.salio || ["on_the_way", "delivered"].includes(o.stage ?? "")) return no("Ya hay un repartidor con este pedido: no se puede pasar a recoger.", "A driver already has this order, so it can’t be changed to pickup.");
  if (o.externa) return no("Este negocio entrega con otra app y no se puede pasar a recoger.", "This business delivers with another app, so it can’t be changed to pickup.");
  if (o.alcohol) return no("Un pedido con alcohol no se puede pasar a recoger.", "An order with alcohol can’t be changed to pickup.");
  if (o.encargo) return no("Un encargo no se puede pasar a recoger aquí. Escríbele al negocio.", "A special order can’t be changed to pickup here. Message the business.");
  if (!o.recoge) return no("Este negocio no entrega pedidos en el local.", "This business doesn’t offer pickup.");
  if (!o.abierto) return no("A esa hora el local está cerrado.", "The store is closed at that time.");
  if (!o.enApp && !o.caja) return no("Este negocio no cobra en efectivo al recoger.", "This business doesn’t take cash at pickup.");
  const quedaria = o.antes - o.envio - o.propina;
  // El cobro tiene que estar entero y sin nada pendiente: lo retenido o lo cobrado es justo el total, sin un «no» del banco, sin devoluciones y sin disputa.
  if (o.enApp ? !o.pago || o.cobros !== 1 || o.duda || o.fallo !== null || o.monto !== o.antes || !(o.pst === "held" || (o.pst === "captured" && o.devuelto === 0)) : o.cobros !== 0) return no("El pago de este pedido todavía se está revisando. Prueba en unos minutos.", "The payment for this order is still being checked. Try again in a few minutes.");
  if (quedaria <= 0) return no("Este pedido no se puede pasar a recoger.", "This order can’t be changed to pickup.");
  return null;
}
const cuenta = (o: Fila) => ({ antes: o.antes, envio: o.envio, propina: o.propina, vuelve: o.envio + o.propina, paga: o.antes - o.envio - o.propina });
const comoPaga = (o: Fila): "retenido" | "cobrado" | "persona" => (!o.enApp ? "persona" : o.pst === "held" ? "retenido" : "cobrado");

/* Lo que ve quien pidió: null si no aplica o está apagado; si no se puede, por qué; si se puede, los montos que tiene que mandar de vuelta al confirmar. */
export type Recoger = { puede: false; msg: Bi } | ({ puede: true; como: "retenido" | "cobrado" | "persona"; listo: string | null } & ReturnType<typeof cuenta>);
export async function recogerDelCliente(userId: string, numero: string): Promise<Recoger | null> {
  if (!NUM.test(numero)) return null;
  const o = (await txAcceso({ sistema: "pasar-a-recoger" }, (c) => c.query<Fila>(`${FILA} where o.number = $1 and o.user_id = $2::uuid and o.kind = 'order'`, [numero, userId]))).rows[0];
  if (!o || !o.on || o.ya || o.mode !== "delivery" || !["pending", "confirmed"].includes(o.status)) return null;
  const m = porQueNo(o);
  return m ? { puede: false, msg: m.msg } : { puede: true, como: comoPaga(o), listo: o.listo, ...cuenta(o) };
}

/* visto: lo que la pantalla dijo que pagaría. Si ya no es eso, no pasa nada y va lo nuevo. */
export async function pasarARecoger(userId: string, numero: string, visto: { paga: unknown }): Promise<{ ok: true; paga: number; vuelve: number } | No> {
  const nada = no("Ese pedido no existe.", "That order does not exist.");
  if (!NUM.test(numero)) return nada;
  const r = await tx(async (c): Promise<{ o: Fila; dev: string | null; cliente: string | null } | No> => {
    await ponerAcceso(c, { sistema: "pasar-a-recoger" });
    const id = (await c.query<{ id: string }>(`select id::text from operations where number = $1 and user_id = $2::uuid and kind = 'order'`, [numero, userId])).rows[0]?.id;
    if (!id) return nada;
    // El orden de candados del proyecto: los cobros y después el pedido. Lo que se decide se lee en otra consulta, con los dos tomados.
    await c.query(`select 1 from payments p where p.operation_id = $1::bigint order by p.id for update of p`, [id]);
    await c.query(`select 1 from operations o where o.id = $1::bigint for update of o`, [id]);
    const o = (await c.query<Fila>(`${FILA} where o.id = $1::bigint and o.user_id = $2::uuid`, [id, userId])).rows[0];
    if (!o || !o.on) return nada;
    const m = porQueNo(o);
    if (m) return m;
    if (await cobroPorAclarar(c, id)) return no("El pago de este pedido todavía se está revisando. Prueba en unos minutos.", "The payment for this order is still being checked. Try again in a few minutes.");
    const k = cuenta(o), como = comoPaga(o);
    if (visto?.paga !== k.paga) return { ...no(`El total cambió: ahora son ${usd(k.paga)}. Revísalo antes de confirmar.`, `The total changed: it is now ${usd(k.paga)}. Check it before you confirm.`), cambio: { antes: k.antes, paga: k.paga, vuelve: k.vuelve } };
    await c.query(`insert into pickup_switches (operation_id, business_id, user_id, city_id, delivery_cents, tip_cents, before_cents, pays_cents, how) values ($1::bigint, $2, $3::uuid, $4, $5, $6, $7, $8, $9)`,
      [id, o.negocio, userId, o.ciudad, k.envio, k.propina, k.antes, k.paga, como]);
    let dev: string | null = null;
    if (k.vuelve > 0 && como === "retenido") await bajarLoRetenido(c, id, k.paga, o.fee!, o.servicio ?? 0);
    if (k.vuelve > 0 && como === "cobrado") {
      const d = await anotarDevolucionPago(c, { paymentId: o.pago!, centavos: k.vuelve, por: "policy", actorId: null, motivo: "Pasó a recoger: vuelven el envío y la propina", idem: llaveRecoger(id, o.pago!), nadieMira: true });
      if (!d.ok) throw new Deshacer(d.msg);
      dev = d.id;
    }
    // La dirección sale del pedido, no solo de la pantalla; el código de entrega deja de existir y nadie lo puede tomar.
    await c.query(`update operations o set mode = 'pickup', pay_mode = case when o.pay_mode = 'app' then 'app' else 'local' end, updated_at = now(),
                     details = (o.details - array['to', 'drop', 'ext', 'tracking', 'eta', 'eta_n', 'avisosDrive', 'rep_nadie']) || jsonb_build_object('pickupNote', (select ds.pickup_note from delivery_settings ds where ds.business_id = o.business_id)) where o.id = $1::bigint`, [id]);
    await c.query(`delete from delivery_codes where operation_id = $1::bigint`, [id]);
    await c.query(`update delivery_offers set status = 'cancelled' where operation_id = $1::bigint and status = 'open'`, [id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'pickup_switch', 'user', $2, $3::jsonb)`, [id, userId, JSON.stringify({ es: `Pasó a recoger: paga ${usd(k.paga)} en vez de ${usd(k.antes)}`, en: `Changed to pickup: pays ${usd(k.paga)} instead of ${usd(k.antes)}` })]);
    return { o, dev, cliente: (await c.query<{ n: string | null }>(`select nullif(btrim(first_name), '') as n from users where id = $1::uuid`, [userId])).rows[0]?.n ?? null };
  }).catch((e): No => { if (e instanceof Deshacer) return { ok: false, msg: e.msg }; throw e; });
  if ("ok" in r) return r;
  if (r.dev) await ejecutarDevolucionPago(r.dev, { nadieMira: true }).catch((e) => console.error(`[recoger] devolución ${r.dev}: la termina el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  else await devolverLoDeRecoger(r.o.id).catch(() => undefined);
  const k = cuenta(r.o), persona = comoPaga(r.o) === "persona";
  await (await import("./avisos")).avisarNegocio(r.o.negocio, "biz_recoge", { num: numero, cliente: r.cliente ?? { es: "el cliente", en: "the customer" },
    dinero: soloCobros(persona ? { es: `Paga ${usd(k.paga)} en el local.`, en: `They pay ${usd(k.paga)} at the store.` } : k.vuelve ? { es: `Le vuelven ${usd(k.vuelve)} del envío y la propina.`, en: `They get back ${usd(k.vuelve)} for delivery and tip.` } : { es: "", en: "" }) },
    { href: `/panel/${r.o.negocio}/hoy?det=ped:${numero}`, ref: ["order", numero], actor: userId, unaVez: `biz_recoge:${r.o.id}` }).catch((e) => console.error(`[recoger] aviso del pedido ${r.o.id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  return { ok: true, paga: k.paga, vuelve: k.vuelve };
}
class Deshacer extends Error { constructor(readonly msg: Bi) { super("recoger"); } }

/* El cobro se cruzó con el cambio: el banco cobró el total de antes. Lo de más vuelve, una vez, y la fila dice que se cobró. True si este cobro queda explicado por eso. */
export async function devolverLoDeRecoger(op: string): Promise<boolean> {
  const dev = await tx(async (c) => {
    await ponerAcceso(c, { sistema: "pasar-a-recoger" });
    if (!(await c.query(`select 1 from pickup_switches where operation_id = $1::bigint and how = 'retenido'`, [op])).rowCount) return null;
    await c.query(`select 1 from payments p where p.operation_id = $1::bigint order by p.id for update of p`, [op]);
    const x = await deMas(c, op);
    if (!x) return null;
    await c.query(`update pickup_switches set how = 'cobrado' where operation_id = $1::bigint and how = 'retenido'`, [op]);
    const d = await anotarDevolucionPago(c, { paymentId: x.pago, centavos: x.mas, por: "policy", actorId: null, motivo: "Pasó a recoger: vuelven el envío y la propina", idem: llaveRecoger(op, x.pago), nadieMira: true });
    if (!d.ok) throw new Deshacer(d.msg);
    return d.id;
  }).catch((e) => { if (e instanceof Deshacer) { console.error(`[recoger] pedido ${op}: la devolución espera: ${e.msg.es}`); return null; } throw e; });
  if (!dev) return false;
  await ejecutarDevolucionPago(dev, { barrido: true, nadieMira: true });
  return true;
}
const DE_MAS = `s.how = 'retenido' and p.kind = 'full' and p.status in ('captured', 'partially_refunded') and p.amount_cents = s.before_cents and s.before_cents > s.pays_cents and (o.status in ('confirmed', 'done') or (o.status = 'cancelled' and o.cancel_reason = 'no_recogido'))`;
const deMas = async (c: PoolClient, op: string) => (await c.query<{ pago: string; mas: number }>(`select p.id::text as pago, s.before_cents - s.pays_cents as mas from pickup_switches s join operations o on o.id = s.operation_id join payments p on p.operation_id = o.id where s.operation_id = $1::bigint and ${DE_MAS} limit 1`, [op])).rows[0] ?? null;

export async function barrerRecoger(): Promise<number> {
  const L = (await qAcceso<{ op: string }>({ sistema: "pasar-a-recoger" }, `select s.operation_id::text as op from pickup_switches s join operations o on o.id = s.operation_id join payments p on p.operation_id = o.id where ${DE_MAS} order by s.created_at, s.operation_id limit 50`)).rows;
  let n = 0;
  const B = new (await import("./barrido-uno")).Fallos("recoger");
  await B.cada(L, (x) => `pedido ${x.op}`, async (x) => { if (await devolverLoDeRecoger(x.op)) n++; });
  B.fin();
  return n;
}
/* ¿Otro monto en el cobro porque pasó a recoger? Entonces no hay nada que aclarar: ya vuelve solo (dinero-alertas › alertarOtroMontoPago). */
export const loExplicaRecoger = async (pago: string, cobrado: number): Promise<boolean> => !!(await qAcceso({ sistema: "pasar-a-recoger" }, `select 1 from payments p join pickup_switches s on s.operation_id = p.operation_id where p.id = $1::bigint and p.kind = 'full' and s.before_cents = $2::int and s.before_cents > s.pays_cents`, [pago, cobrado])).rowCount;
