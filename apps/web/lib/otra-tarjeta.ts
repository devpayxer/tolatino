import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { CON_CARGOS_SQL, deQueEs, OTRA_TARJETA_SQL, YA_COBRADO_SQL, porDecir } from "./cobro-dicho";
import { cuentaDeOperacion } from "./cuenta-cobro-dueno";
import { db } from "./db";
import { decideElNegocio, EN_PERSONA_VALE_SQL } from "./pedido-sin-cobro";
import { alNoRetener, CAPTURA_TERMINAL } from "./deposito-comun";
import { usd } from "./dinero-comun";
import { guardia } from "./guardia-retencion";
import { montoVisto } from "./monto-visto";
import { pasarela, type Verificar } from "./pagos/pasarela";
import { bancoPide } from "./pagos/verificacion";
import { puedeCobrarNuevo, textoParte } from "./partes-vivas";
import { tarjetaParaCobrar } from "./tarjeta-viva";
import { recogerQuitaSql } from "./reparto-comun";

/* 25 dic (dinero) · Un pedido que sigue en pie y cuya retención el banco ya no deja cobrar tiene salida:
     · pagarConOtra: la persona elige otra tarjeta y se retiene en ella lo mismo que estaba retenido (nunca más). El cobro es el MISMO renglón del libro, con su nueva retención; la de antes
       queda escrita en la línea de tiempo del pedido.
     · cobrarEnTienda: si se recoge, el negocio lo pasa a pagarse en la tienda (sin los cargos de la app).
     · cancelar, que ya existía.
   Un pedido de comida ya aceptado se cobra al momento en la otra tarjeta. Si el cliente no la pone a tiempo (pedido-sin-cobro › PLAZO_SQL), el negocio puede cobrarEnPersona o cancelarlo.
   Las dos sueltan primero la retención vieja: si el banco resulta haberla cobrado, no se retiene otra ni se manda a pagar otra vez. Prueba: pruebas/e2e/no-se-entrega-sin-cobro.cjs. */
type Bi = { es: string; en: string };
export type ResOtra = { ok: true; monto: number } | { ok: false; msg: Bi; tarjeta?: true; verificar?: Verificar; cambio?: true };
const no = (es: string, en: string, x: { tarjeta?: true; cambio?: true } = {}): Extract<ResOtra, { ok: false }> => ({ ok: false, msg: { es, en }, ...x });
/* Lo de más del mercado que la persona todavía no aprobó: se suelta y no pasa a la otra tarjeta (se cobraría más de lo aprobado). */
const SOBRA_SQL = `(payments.kind = 'extra' and exists (select 1 from operations z where z.id = payments.operation_id and not (coalesce(z.details, '{}'::jsonb) ? 'approved_at')))`;
const NUM = /^(?:[A-Z]-\d{1,10}|\d{1,12})$/; // la comida va sin letra
type Fila = { id: string; pi: string; pk: string; monto: number; fee: number; svc: number; codigo: string | null; obo: string | null; sobra: boolean };
type Op = { id: string; num: string; uid: string; biz: string; city: string; kind: string; mode: string; otra: boolean; detail: string | null };
async function leer(c: PoolClient, numero: string, donde: "user_id" | "business_id", quien: string): Promise<{ o: Op; P: Fila[] } | null> {
  // Primero los cobros y después la operación, como todo lo que mueve dinero.
  const w = donde === "user_id" ? "o.user_id = $2::uuid" : "o.business_id = $2";
  const id = (await c.query<{ id: string }>(`select o.id::text from operations o where o.number = $1 and ${w} and o.kind in ('hold', 'market_order', 'order')`, [numero, quien])).rows[0]?.id;
  if (!id) return null;
  const P = (await c.query<Fila>(`select id::text, stripe_payment_intent as pi, kind as pk, coalesce(held_cents, amount_cents) as monto, fee_cents as fee, service_cents as svc, failure_code as codigo, stripe_on_behalf_of as obo, ${SOBRA_SQL} as sobra
      from payments where operation_id = $1::bigint and kind in ('full', 'extra', 'deposit') and status = 'held' order by payments.id for update`, [id])).rows;
  const o = (await c.query<Op>(`select o.id::text, o.number as num, o.user_id::text as uid, o.business_id as biz, o.city_id as city, o.kind, o.mode, o.status_detail as detail, ${OTRA_TARJETA_SQL} as otra from operations o where o.id = $1::bigint for update of o`, [id])).rows[0]!;
  return { o, P };
}
const muertas = (P: Fila[]) => P.filter((p) => CAPTURA_TERMINAL.has(p.codigo ?? ""));
const evento = (c: Pick<PoolClient, "query">, op: string, kind: string, actor: "user" | "member", id: string, nota: Bi) =>
  c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, id, JSON.stringify(nota)]);
/* La retención vieja, suelta de verdad en el banco. Falso: no se sabe, o resultó cobrada (el barrido lo anota y el equipo ya tiene su alerta). */
const vieja = async (p: Fila, o: Op) => (await import("./cobros")).soltarSuelta(p.pi, { que: { es: `${o.num} (la tarjeta que ya no se dejaba cobrar)`, en: `${o.num} (the card that could no longer be charged)` }, monto: p.monto, persona: o.uid, negocio: o.biz, ciudad: o.city, luego: "deja", ultimo: false });
const EN_REVISION = no("Tu banco todavía no contesta por el cobro de antes. Espera unos minutos y vuelve a intentarlo.", "Your bank has not answered about the earlier charge yet. Wait a few minutes and try again.");

/* Lo que hay que volver a retener de un pedido (0: nada). La pantalla de la persona lo enseña con «Elegir otra tarjeta». */
export async function faltaTarjeta(quien: { usuario: string } | { negocio: string }, numero: string): Promise<number> {
  if (!NUM.test(numero)) return 0;
  const u = "usuario" in quien;
  return Number((await qAcceso<{ n: number }>(quien, `select coalesce(sum(coalesce(p.held_cents, p.amount_cents)), 0)::int as n from operations o join payments p on p.operation_id = o.id
      where o.number = $1 and ${u ? "o.user_id = $2::uuid" : "o.business_id = $2"} and ${OTRA_TARJETA_SQL} and p.kind in ('full', 'extra', 'deposit') and p.status = 'held' and p.failure_code = any($3::text[])
        and not (p.kind = 'extra' and not (coalesce(o.details, '{}'::jsonb) ? 'approved_at')) and not negocio_se_fue(o.business_id)`,
    [numero, u ? quien.usuario : quien.negocio, [...CAPTURA_TERMINAL]])).rows[0]?.n ?? 0);
}

export async function pagarConOtra(userId: string, numero: string, pm: unknown, visto: unknown): Promise<ResOtra> {
  if (!NUM.test(String(numero))) return no("Ese pedido no existe.", "That order does not exist.");
  if (typeof pm !== "string" || !/^pm_[A-Za-z0-9_]{3,80}$/.test(pm)) return no("Elige la tarjeta con que pagas.", "Choose the card you pay with.", { tarjeta: true });
  const tv = await tarjetaParaCobrar(userId, pm);
  if (!tv.ok) return { ok: false, msg: tv.mensaje, tarjeta: true };
  const c = await db().connect(), gd = guardia(c);
  let total = 0, cobros: string[] = [], aviso: Op | null = null, muertoEra = "";
  try {
    await c.query("begin");
    await ponerAcceso(c, { usuario: userId });
    await c.query(`select pg_advisory_xact_lock(hashtext('otra-tarjeta:' || $1))`, [numero]);
    const x = await leer(c, numero, "user_id", userId);
    if (!x) { await c.query("rollback"); return no("Ese pedido no existe.", "That order does not exist."); }
    const Q = muertas(x.P), M = Q.filter((p) => !p.sobra), p0 = M[0];
    if (!x.o.otra || !p0) { await c.query("rollback"); return no("Este pedido ya cambió: no hace falta otra tarjeta. No se cobró nada ahora.", "This order already changed: no other card is needed. Nothing was charged now.", { cambio: true }); }
    total = M.reduce((s, p) => s + p.monto, 0);
    const v = montoVisto({ total: visto }, { total });
    if (!v.vale) { await c.query("rollback"); return { ok: false, msg: v.msg, cambio: true }; }
    const cta = await cuentaDeOperacion(c, x.o.id);
    if (!cta?.cobra) { await c.query("rollback"); return no("El negocio no está cobrando con tarjeta ahora. Escríbele para acordar el pago.", "The business is not taking cards right now. Message them to agree on payment."); }
    const pn = await puedeCobrarNuevo({ negocio: x.o.biz }, c);
    if (!pn.ok) { await c.query("rollback"); return { ok: false, msg: textoParte(pn.parte, "cliente") }; }
    // Una sola retención por lo que falta. Se queda en el primer renglón; los demás (lo de más del mercado) quedan soltados.
    for (const p of Q) {
      if ((await vieja(p, x.o)).e !== "liberada") { await c.query("rollback"); return EN_REVISION; }
      if (p !== p0) await c.query(`update payments set status = 'released', released_at = now(), failure_code = null, updated_at = now() where id = $1::bigint and status = 'held'`, [p.id]);
    }
    const fee = Math.min(M.reduce((s, p) => s + p.fee, 0), total), svc = Math.min(M.reduce((s, p) => s + p.svc, 0), fee), base = `otra-${x.o.id}-${p0.id}-${p0.pi.slice(-10)}-` /* una llave por retención muerta: elegir la misma tarjeta otra vez retiene de nuevo */, idem = `${base}${pm.slice(-24)}`;
    const cliente = await pasarela.cliente(userId, pm).catch(() => null);
    const ret = await pasarela.retener({ centavos: total, comision: fee, destino: cta.cuenta, pm, cliente, pago: base, idem: `${base}${pm.slice(-24)}`, usuario: { id: userId, negocio: x.o.biz, ciudad: x.o.city },
      meta: { order: numero, business_id: x.o.biz, kind: "otra_tarjeta" }, ...(p0.obo ? { aNombreDe: p0.obo } : {}) });
    if (!ret.ok) { await c.query("rollback"); return { ok: false, msg: alNoRetener(ret, { es: "No se cobró nada.", en: "Nothing was charged." }), tarjeta: true }; }
    const suya = { pi: ret.pi, que: { es: `${numero}: otra tarjeta (se retuvo y no se guardó)`, en: `${numero}: another card (held and not saved)` }, monto: total, persona: userId, negocio: x.o.biz, ciudad: x.o.city, llave: p0.obo ? `${idem}-a-${p0.obo}` : idem };
    if (ret.estado === "accion") { await c.query("rollback"); return bancoPide(ret, suya); }
    await gd.tomar(suya);
    const u = await c.query(`update payments set stripe_payment_intent = $2, amount_cents = $3, held_cents = $3, fee_cents = $4, service_cents = $11, card_brand = $5, card_last4 = $6, payment_method = $7, card_fingerprint = $8,
        simulated = $9, held_at = now(), failure_code = null, hold_checked_at = null, updated_at = now() where id = $1::bigint and status = 'held' and stripe_payment_intent = $10`,
      [p0.id, ret.pi, total, fee, ret.marca, ret.ultimos4, pm, ret.huella && /^[A-Za-z0-9_]{6,64}$/.test(ret.huella) ? ret.huella : null, ret.pi.startsWith("pi_sim_"), p0.pi, svc]);
    if (!u.rowCount) throw new Error("otra tarjeta: el cobro cambió");
    // El mercado que ya mandó el peso: el plazo para dar su OK (y el recordatorio) cuenta desde esta tarjeta, no desde la que se cayó.
    await c.query(`update operations o set pay_status = 'held', updated_at = now(), details = case when o.kind = 'market_order' and o.status_detail = 'pesado' and o.details ? 'weighed_at' and not (o.details ? 'ok_mas_no') and not (o.details ? 'approved_at')
      then (o.details - 'rec10') || jsonb_build_object('weighed_at', now()) else o.details end where o.id = $1::bigint`, [x.o.id]);
    await evento(c, x.o.id, "otra_tarjeta", "user", userId, { es: `Pagó con otra tarjeta: ${usd(total)} retenidos (la de antes: ${p0.pi})`, en: `Paid with another card: ${usd(total)} held (the earlier one: ${p0.pi})` });
    if (p0.pk === "deposit") await porDecir(c, x.o.id);
    await gd.guardar();
    cobros = Q.map((p) => p.id); aviso = x.o; muertoEra = p0.pk;
  } catch (e) {
    await gd.fallo();
    throw e;
  } finally { c.release(); }
  const A = await import("./dinero-alertas"), hecho: Bi = { es: "Cerrada sola: la persona eligió otra tarjeta y lo retenido vuelve a estar en pie.", en: "Closed by itself: the person chose another card and the hold stands again." };
  for (const id of cobros) await A.cerrarAlertaSola("hold_stuck", `cobrar:${id}`, hecho).catch(() => undefined);
  const o = aviso as Op, plan = muertoEra === "deposit" && o.kind === "hold";
  if (plan) { await (await import("./layaway")).activarPlan(o.id, { usuario: userId }); return { ok: true, monto: total }; } // el abono se cobra ya y el plan empieza (avisa a los dos)
  // Un pedido de comida ya aceptado se cobra al momento, como al aceptar. Si el banco no contesta, queda retenido y el barrido lo cobra; si dice que no, se vuelve a decir (pedido-sin-cobro).
  let cobrado = false;
  if (o.kind === "order") {
    const r = await (await import("./cobros")).cobrarOperacion(o.id).catch(() => null);
    if (r && !r.ok && CAPTURA_TERMINAL.has(r.codigo)) return no("Esa tarjeta tampoco se dejó cobrar. No se cobró nada: prueba con otra.", "That card could not be charged either. Nothing was charged: try another one.", { tarjeta: true });
    cobrado = r?.ok === true || !!(await qAcceso({ sistema: "cobros" }, `select 1 from payments where operation_id = $1::bigint and kind = 'full' and status = 'captured'`, [o.id])).rowCount; // lo que quedó en la base: otro pudo cobrarlo a la vez
  }
  // Por cobrar: un pedido de comida que el banco todavía no confirma (se reintenta solo). Lo demás se cobra a su hora: ahí «retenido» es lo que hay.
  const espera = o.kind === "order" && !cobrado;
  await (await import("./avisos")).avisarNegocio(o.biz, "biz_otra_tarjeta", { num: await deQueEs(o.id), dice: { es: cobrado ? `se cobraron ${usd(total)} en otra tarjeta. Ya puedes seguir.` : espera ? `hay ${usd(total)} retenidos en otra tarjeta y el banco todavía no confirma el cobro: lo seguimos intentando. Ya puedes seguir.` : `hay ${usd(total)} retenidos en otra tarjeta. Ya puedes seguir.`,
    en: cobrado ? `${usd(total)} was charged to another card. You can continue.` : espera ? `${usd(total)} is on hold on another card and the bank has not confirmed the charge yet: we keep trying. You can continue.` : `${usd(total)} is on hold on another card. You can continue.`,
    sin: espera ? { es: "ya puedes seguir: el banco todavía no confirma el cobro y lo seguimos intentando.", en: "you can continue: the bank has not confirmed the charge yet and we keep trying." } : { es: "ya puedes seguir: el pago está en orden.", en: "you can continue: the payment is in order." } } }, { href: `/panel/${o.biz}/hoy?det=${o.kind === "order" ? "ped" : o.kind === "hold" ? "apt" : "merc"}:${o.num}`, ref: (await import("./cobros")).refDe(o.kind, o.num).ref }).catch(() => undefined);
  return { ok: true, monto: total };
}

/* Un pedido del mercado que se recoge y cuya tarjeta ya no se deja cobrar pasa a pagarse en la tienda. Solo si no lleva cargos de la app y nada se cobró ya. (El apartado pagado en línea ya lo hace al entregarlo.) */
export async function cobrarEnTienda(negocio: string, numero: string, actorId: string): Promise<{ ok: true; monto: number } | { ok: false; msg: Bi }> {
  if (!NUM.test(String(numero))) return no("Ese pedido no existe.", "That order does not exist.");
  type R = { ok: true; o: Op; ids: string[]; monto: number } | { ok: false; msg: Bi };
  const r = await txAcceso({ negocio }, async (c): Promise<R> => {
    const x = await leer(c, numero, "business_id", negocio);
    if (!x || x.o.kind !== "market_order") return no("Ese pedido no existe.", "That order does not exist.");
    const M = muertas(x.P);
    if (!x.o.otra || !M.length || M.length !== x.P.length) return no("La tarjeta de este pedido sí se puede cobrar, o el pedido ya cambió. Actualiza la pantalla.", "This order’s card can be charged, or the order already changed. Refresh the screen.");
    // Una parte ya se cobró en la app (lo primero salió y la diferencia no): en la tienda se cobraría otra vez. Queda otra tarjeta para la diferencia, o cancelar.
    if ((await c.query(`select 1 from payments where operation_id = $1::bigint and ${YA_COBRADO_SQL} limit 1`, [x.o.id])).rowCount) return no("Una parte de este pedido ya se cobró en la app: en la tienda se cobraría dos veces. Espera la otra tarjeta o cancélalo.", "Part of this order was already charged in the app: charging at the store would charge it twice. Wait for the other card or cancel it.");
    // Los cargos de la app van congelados en el pedido: aquí se dice antes de soltar nada en el banco.
    if ((await c.query(`select 1 from operations o where o.id = $1::bigint and ${CON_CARGOS_SQL}`, [x.o.id])).rowCount) return no("Este pedido lleva cargos de la app y no se puede cobrar en la tienda. Espera la otra tarjeta o cancélalo.", "This order has app fees and cannot be charged at the store. Wait for the other card or cancel it.");
    if (x.o.mode !== "pickup") return no("Este pedido se entrega: pide otra tarjeta o cancélalo.", "This order is delivered: ask for another card or cancel it.");
    if (!["pesado", "listo"].includes(x.o.detail ?? "")) return no("Primero pesa el pedido y manda el total.", "First weigh the order and send the total.");
    for (const p of M) if ((await vieja(p, x.o)).e !== "liberada") return no("El banco todavía no contesta por el cobro de antes. Espera unos minutos y vuelve a intentarlo.", "The bank has not answered about the earlier charge yet. Wait a few minutes and try again.");
    await c.query(`update payments set status = 'released', released_at = now(), updated_at = now() where id = any($1::bigint[]) and status = 'held'`, [M.map((p) => p.id)]);
    await c.query(`update operations set pay_mode = 'local', pay_status = 'released', updated_at = now() where id = $1::bigint`, [x.o.id]);
    const monto = (await (await import("./mercado")).totalesDe(c, x.o.id)).real;
    await evento(c, x.o.id, "a_caja", "member", actorId, { es: `La tarjeta no se dejó cobrar: se paga en la tienda (${usd(monto)})`, en: `The card could not be charged: paid at the store (${usd(monto)})` });
    return { ok: true, o: x.o, ids: M.map((p) => p.id), monto };
  });
  if (!r.ok) return r;
  const A = await import("./dinero-alertas");
  for (const id of r.ids) await A.cerrarAlertaSola("hold_stuck", `cobrar:${id}`, { es: "Cerrada sola: la tarjeta no se dejó cobrar y se paga en la tienda.", en: "Closed by itself: the card could not be charged and it is paid at the store." }).catch(() => undefined);
  const R = (await import("./cobros")).refDe("market_order", r.o.num);
  await (await import("./avisos")).avisar(r.o.uid, "cobro_tienda", { num: r.o.num, monto: usd(r.monto) }, { href: R.href, ref: R.ref }).catch(() => undefined);
  return { ok: true, monto: r.monto };
}

/* Un pedido de comida cuyo cliente no puso otra tarjeta a tiempo pasa a pagarse en persona: en el local al recogerlo, o en efectivo al repartidor del negocio. Se cobra lo que vio
   sin los cargos de la app, como un pedido en efectivo; lo congelado al pedir no se toca (reparto-comun › totalPagaSql). Suelta antes la retención vieja: si el banco resulta haberla cobrado, no se manda a pagar otra vez. Prueba: pedido-cobro-dicho.cjs (P). */
export async function cobrarEnPersona(negocio: string, numero: string, actorId: string, audita: (c: PoolClient) => Promise<void>): Promise<{ ok: true; monto: number } | { ok: false; msg: Bi }> {
  if (!/^\d{1,12}$/.test(String(numero))) return no("Ese pedido no existe.", "That order does not exist.");
  type R = { ok: true; o: Op; id: string; monto: number; falto: number; nombre: string } | { ok: false; msg: Bi };
  const r = await txAcceso({ negocio }, async (c): Promise<R> => {
    // La misma cerradura que pagarConOtra: o paga con otra tarjeta o se cobra en persona, nunca las dos.
    await c.query(`select pg_advisory_xact_lock(hashtext('otra-tarjeta:' || $1))`, [numero]);
    const x = await leer(c, numero, "business_id", negocio), p = x?.P[0];
    if (!x || x.o.kind !== "order") return no("Ese pedido no existe.", "That order does not exist.");
    if (!x.o.otra || !p || x.P.length !== 1 || muertas(x.P).length !== 1) return no("Este pedido ya cambió: su pago con tarjeta sigue en pie. Actualiza la pantalla.", "This order already changed: its card payment still stands. Refresh the screen.");
    if (!(await decideElNegocio(c, x.o.id))) return no("El cliente todavía está a tiempo de poner otra tarjeta.", "The client still has time to add another card.");
    const v = (await c.query<{ vale: boolean; total: number; quita: number; nombre: string; cobrado: boolean }>(`select ${EN_PERSONA_VALE_SQL} as vale, o.total_cents - o.service_fee_cents - o.small_order_fee_cents as total, ${recogerQuitaSql("o")} as quita, b.name as nombre, exists (select 1 from payments where payments.operation_id = o.id and ${YA_COBRADO_SQL}) as cobrado
        from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint`, [x.o.id])).rows[0]!;
    v.total -= v.quita; // 1517 · pasó a recoger: sin el envío ni la propina
    if (v.cobrado) return no("Una parte de este pedido ya se cobró en la app: en persona se cobraría dos veces. Espera la otra tarjeta o cancélalo.", "Part of this order was already charged in the app: charging in person would charge it twice. Wait for the other card or cancel it.");
    if (!v.vale) return no("Este pedido no se puede cobrar en persona: espera la otra tarjeta o cancélalo.", "This order cannot be charged in person: wait for the other card or cancel it.");
    if ((await vieja(p, x.o)).e !== "liberada") return no("El banco todavía no contesta por el cobro de antes. Espera unos minutos y vuelve a intentarlo.", "The bank has not answered about the earlier charge yet. Wait a few minutes and try again.");
    await c.query(`update payments set status = 'released', released_at = now(), updated_at = now() where id = $1::bigint and status = 'held'`, [p.id]);
    await c.query(`update operations set pay_mode = case when mode = 'delivery' then 'entrega' else 'local' end, pay_status = 'released', updated_at = now() where id = $1::bigint`, [x.o.id]);
    await evento(c, x.o.id, "en_persona", "member", actorId, { es: `La tarjeta no se dejó cobrar: se paga en persona (${usd(v.total)})`, en: `The card could not be charged: paid in person (${usd(v.total)})` });
    await audita(c);
    return { ok: true, o: x.o, id: p.id, monto: v.total, falto: p.monto, nombre: v.nombre };
  });
  if (!r.ok) return r;
  await (await import("./dinero-alertas")).cerrarAlertaSola("hold_stuck", `cobrar:${r.id}`, { es: "Cerrada sola: la tarjeta no se dejó cobrar y se paga en persona.", en: "Closed by itself: the card could not be charged and it is paid in person." }).catch(() => undefined);
  const dl = r.o.mode === "delivery", m = usd(r.monto);
  await (await import("./avisos")).avisar(r.o.uid, "ord_sin_cobro", { num: r.o.num, negocio: r.nombre, monto: usd(r.falto), sigue: dl ? { es: `Tu pedido sigue: paga ${m} en efectivo al recibirlo.`, en: `Your order is still on: pay ${m} in cash when you receive it.` } : { es: `Tu pedido sigue: paga ${m} en el local al recogerlo.`, en: `Your order is still on: pay ${m} at the store when you pick it up.` } },
    { href: `/pedido/${r.o.num}`, ref: ["order", r.o.num], unaVez: `ord_en_persona:${r.o.id}` }).catch(() => undefined);
  return { ok: true, monto: r.monto };
}
