import "server-only";
import { esPedido } from "./encargos-comun";
import { COBRO_ABIERTO } from "./reparto-comun";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { EN_DUDA, quedaDe, type Duda } from "./cobro-queda";
import { anotarDevolucionPago, cobrarOperacion, deberResto, devDeLaLlave, ejecutarDevolucionPago } from "./cobros";
import { dicho, dichoDeLaOperacion, saldar } from "./devolucion-sola";
import { RESUELTA_SQL, yaLaResolvio, deber, decirNegocio, tomarCobros } from "./salida-tienda";
import { db, tx } from "./db";
import { dineroAlCancelarVarios, type DevCancelar } from "./devolucion-cancelar";
import { usd } from "./dinero-comun";
import { esNoEntrega, faltaNadie, NO_ENTREGA_L, NO_ENTREGA_SQL, vuelve, type NoEntrega, type PruebaNadie, type ReglaNoEntrega } from "./encargo-no-entregado-comun";
import { comoVaNadie, dineroDeNadie, dineroDelCancelado, DISPUTA_VIVA, enRevision, llaveCancelado, llaveDeuda, porDevolverCancelado } from "./mercado";
import { pruebasNadie, type PruebasNadie } from "./nadie-abre";
import { PROBLEMAS } from "./repartidor";

/* P-2b (la revisión; plan docs/diseno/plan/productos-p2b.md) · «No se pudo entregar»: el cierre de un encargo con entrega que ya salió. Como DoorDash y Uber
   Eats («customer unavailable»: se espera, queda quién lo dice y el viaje no se devuelve; si falla quien lo lleva, todo vuelve).
   - Dos motivos: nadie lo recibió (desde que empieza su franja) y no pudimos llevarlo. Cuánto vuelve: encargo-no-entregado-comun › vuelve.
   - Una vez: el cobro con candado primero y después la operación, como apartados › entregarPagado; el estado se mira con los candados puestos, así que contra
     «Entregado» gana uno solo. La devolución se anota en esa misma transacción con la llave pcx-<operación>, la del encargo que cancela el negocio: hay una
     sola por encargo y el barrido (encargos › barrerEncargosSinDevolver) la reconoce. Si no se puede anotar, no se cierra nada.
   - Rastro: el evento y la auditoría dicen quién lo dice (la persona del panel y, si lo avisó, el repartidor con su hora). Guardián encargoConFecha.
   A-1, pieza 4 (docs/diseno/plan/a1-pedidos-sin-callejon.md, reglas 5 a 9 y 13) · El MISMO motor cierra también la comida normal, Mercados y el envío de Tiendas:
   - «No pudimos llevarlo», en los tres: vuelve todo (lo retenido se suelta, también lo de más de Mercados; lo cobrado se devuelve). En efectivo, $0.
   - «Nadie lo recibió» (nadie-abre › pruebasNadie: sin las tres pruebas del repartidor que lo lleva, no): en Comida no vuelve nada (EA-1); en Mercados, todo
     menos envío y propina (de lo retenido se cobra solo eso); en Tiendas no existe. Con alcohol sigue por el camino del repartidor (alcohol-entrega).
   - Con DoorDash (vivo o que lo llevó) no se cierra desde aquí. Con una disputa, nadie.
   - Las llaves: pcx-<pedido> en Comida (la de cancelar), mcx-<pedido>-p<cobro> en Mercados (mercado › llaveCancelado), anx-<pedido> en Tiendas. La pasarela,
     siempre después del commit; si el proceso muere ahí, lo terminan los barridos (barrerNoEntregados y los de siempre).
   - Las existencias no vuelven solas: lo que salió no está en el estante. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
export type ResNoEntrega = { ok: true; ya?: true; devolucion: DevCancelar; dinero?: Bi /* A-1 · lo que pasó con el dinero, para la pantalla del negocio */ } | { ok: false; msg: Bi; cambio?: number; faltan?: PruebaNadie[] };
class Alto extends Error { constructor(readonly msg: Bi) { super(msg.es); } }

/* El cobro y su cuenta. candado: en la transacción que cierra, primero se bloquea el cobro y después se lee (así se ve lo que otro acaba de anotar). */
type Cuenta = { pid: string | null; st: string | null; pids: string[]; cobrado: number; retenido: number; devuelto: number; duda: Duda };
/* A-1 · Los cobros del pedido (el primero y, en Mercados, lo de más con su OK), sumados: lo cobrado, lo que sigue retenido y lo devuelto (con lo que va en
   camino). Sin cobro (en efectivo) todo es 0. pid y st: los del primero. */
async function cuentaDe(c: Pick<PoolClient, "query">, op: string, candado: boolean): Promise<Cuenta> {
  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "encargos" });
  if (candado) await c.query(`select 1 from payments where operation_id = $1::bigint and kind in ('full', 'extra') order by payments.id for update`, [op]);
  const P = (await c.query<{ pid: string; kind: string; st: string; amt: number; held: number; ref: number }>(
    `select id::text as pid, kind, status as st, amount_cents as amt, coalesce(held_cents, amount_cents) as held, refunded_cents as ref from payments where operation_id = $1::bigint and kind in ('full', 'extra') order by payments.id`, [op])).rows;
  const f = P.find((p) => p.kind === "full"), y: Cuenta = { pid: f?.pid ?? null, st: f?.st ?? null, pids: P.map((p) => p.pid), cobrado: 0, retenido: 0, devuelto: 0, duda: null };
  for (const p of P) {
    if (p.st === "held") { y.retenido += p.held; continue; }
    if (!COBRADO.has(p.st)) continue;
    const q = await quedaDe(c, p.pid); // S-95 · una sola cuenta de lo que ya volvió o va en camino
    y.cobrado += p.amt; y.devuelto += q.devuelto; y.duda ??= q.duda;
  }
  return y;
}
const COBRADO = new Set(["captured", "partially_refunded", "refunded"]);
/* DoorDash lo tiene o lo llevó: su cierre es el de Drive (decisión BO). */
const CON_DOORDASH = `exists (select 1 from drive_deliveries dd where dd.operation_id = o.id and (dd.status not in ('cancelled', 'quote_rejected') or dd.picked_up_at is not null))`;
const ES_ENCARGO = `exists (select 1 from operation_encargos e where e.operation_id = o.id)`;
const CON_ENVIO = `o.kind in ('order', 'market_order', 'hold') and not o.mayoreo and coalesce(o.mode, 'pickup') = 'delivery'`;
type Tipo = { kind: string; enc: boolean };
/* Mercados sigue la regla de los encargos (DD); la comida normal, la suya (EA-1). */
const reglaDe = (o: Tipo): ReglaNoEntrega => (!o.enc && o.kind === "order" ? "normal" : "encargo");

/* Lo que el panel enseña antes de confirmar: cuánto vuelve con cada motivo, y desde cuándo vale «nadie lo recibió». null = no aplica. */
export type VistaNoEntrega = { nadie: number; negocio: number; empezo: boolean;
  /* A-1 · Solo de lo que no es un encargo: si «nadie lo recibió» se ofrece, qué pruebas del repartidor hay y cuánto de lo que vuelve estaba solo retenido. */
  ofreceNadie?: boolean; pruebas?: PruebasNadie; retenido?: number };
export async function vistaNoEntrega(op: string, negocio: string): Promise<VistaNoEntrega | null> {
  const o = (await qAcceso<{ kind: string; enc: boolean; envio: number; propina: number; empezo: boolean; alcohol: boolean; pago: boolean }>({ negocio },
    `select o.kind, ${ES_ENCARGO} as enc, coalesce(o.delivery_cents, 0) as envio, coalesce(o.tip_cents, 0) as propina, coalesce(now() >= o.scheduled_at, true) as empezo, o.alcohol, o.pay_mode = 'app' as pago from operations o
      where o.id = $1::bigint and o.business_id = $2 and ${CON_ENVIO} and o.status = 'confirmed' and o.stage = 'on_the_way' and not ${CON_DOORDASH}`, [op, negocio])).rows[0];
  if (!o) return null;
  const { p, pruebas } = await txAcceso({ negocio }, async (c) => ({ p: await cuentaDe(c, op, false), pruebas: o.enc || o.kind === "hold" || o.alcohol ? null : await pruebasNadie(c, op) }));
  if (o.enc && !p.pid) return null;
  const x = { cobrado: p.cobrado + p.retenido, devuelto: p.devuelto, envio: o.envio, propina: o.propina };
  const v = { nadie: vuelve("enc_nadie", x, reglaDe(o)), negocio: vuelve("enc_no_llevado", x), empezo: o.empezo };
  return o.enc ? v : { ...v, ofreceNadie: !!pruebas, retenido: p.retenido, ...(pruebas ? { pruebas } : {}) };
}
/* Lo mismo, por el número (los paneles de Mercados y Tiendas). */
export async function vistaNoEntregaDe(negocio: string, numero: string): Promise<VistaNoEntrega | null> {
  const o = NUMERO.test(numero) ? (await qAcceso<{ id: string }>({ negocio }, `select o.id::text from operations o where o.business_id = $1 and o.number = $2 and ${CON_ENVIO}`, [negocio, numero])).rows[0] : undefined;
  return o ? vistaNoEntrega(o.id, negocio) : null;
}
const NUMERO = /^(?:[AM]-)?\d{1,12}$/;
/* Al aceptar uno con entrega: si hoy no hay quien lo lleve, el panel lo advierte (no lo impide: puede arreglarse antes de su día). */
export async function sinQuienLoLleve(negocio: string): Promise<"apagada" | "sin_repartidor" | null> {
  const r = (await db().query<{ on: boolean; rep: boolean }>(
    `select coalesce(s.delivery, false) and coalesce(s.who, 'team') = 'team' and 'pedidos' = any(b.modules_on) and not (coalesce(b.modules_off, '{}') ? 'delivery') as on,
            exists (select 1 from delivery_drivers d where d.business_id = b.id and d.kind = 'fixed' and d.status = 'active' and d.user_id is not null and repartidor_sancionado(d.user_id) is null) as rep
       from businesses b left join delivery_settings s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  return !r?.on ? "apagada" : r.rep ? null : "sin_repartidor";
}

const llaveDe = (op: string) => `pcx-${op}`;
const llaveTienda = (op: string) => `anx-${op}`;
/* Una sola llave por cierre: un encargo, siempre la suya (la que leen comoQuedo y su barrido), sea del tipo que sea. */
const llaveSegun = (op: string, kind: string, enc = false) => (kind === "hold" && !enc ? llaveTienda(op) : llaveDe(op));
/* visto: el monto que la pantalla enseñó al confirmar; si ya no es ese, no se hace nada y se dice el nuevo. */
export async function noEntregado(x: { negocio: string; numero: string; userId: string; motivo: unknown; visto: unknown }): Promise<ResNoEntrega> {
  const numero = String(x.numero ?? "");
  if (!esNoEntrega(x.motivo)) return no("Elige qué pasó.", "Choose what happened.");
  const m: NoEntrega = x.motivo;
  const o0 = NUMERO.test(numero) ? (await qAcceso<{ id: string; kind: string; enc: boolean; clase: string | null; camino: boolean }>({ negocio: x.negocio },
    `select o.id::text, o.kind, ${ES_ENCARGO} as enc, (select e.clase from operation_encargos e where e.operation_id = o.id) as clase, o.status = 'confirmed' and o.stage = 'on_the_way' as camino from operations o where o.business_id = $1 and o.number = $2 and ${CON_ENVIO}`, [x.negocio, numero])).rows[0] : undefined;
  if (!o0) return no("Ese pedido no existe.", "That order does not exist.");
  const S: Bi = o0.enc && !esPedido(o0.clase) ? { es: "encargo", en: "special order" } : { es: "pedido", en: "order" }, normal = !o0.enc, merc = o0.kind === "market_order", nadaVuelve = m === "enc_nadie" && reglaDe(o0) === "normal";
  // «Nadie abre» en Comida deja el cobro como está: si se quedó a medias al aceptar, se termina antes (fuera de la transacción).
  if (normal && o0.kind === "order" && m === "enc_nadie" && o0.camino) await cobrarOperacion(o0.id);
  const h: { hecho: boolean; refs: string[] } = { hecho: false, refs: [] };
  const r = await tx(async (c0): Promise<ResNoEntrega | null> => {
    const c = c0 as PoolClient;
    await ponerAcceso(c, { negocio: x.negocio });
    const p = await cuentaDe(c, o0.id, true);
    const o = (await c.query<{ status: string; stage: string | null; motivo: string | null; ciudad: string; envio: number; propina: number; empezo: boolean; drv: string | null; quien: string | null; pago: boolean; alcohol: boolean }>(
      `select o.status, o.stage, o.cancel_reason as motivo, o.city_id as ciudad, coalesce(o.delivery_cents, 0) as envio, coalesce(o.tip_cents, 0) as propina, clock_timestamp() >= o.scheduled_at as empezo, o.driver_id::text as drv,
              o.pay_mode = 'app' as pago, o.alcohol, (select nullif(trim(u.first_name), '') from users u where u.id = $2::uuid) as quien from operations o where o.id = $1::bigint for update of o`, [o0.id, x.userId])).rows[0]!;
    if (o.status === "cancelled" && esNoEntrega(o.motivo)) return null; // el segundo toque: ya está hecho
    if (o.status === "done") return no(`Este ${S.es} ya se marcó «Entregado».`, `This ${S.en} was already marked “Delivered”.`);
    if (o.status !== "confirmed" || o.stage !== "on_the_way") return no(`Este ${S.es} no está en camino. Actualiza la pantalla.`, `This ${S.en} is not on its way. Refresh the screen.`);
    if ((await c.query(`select 1 from operations o where o.id = $1::bigint and ${CON_DOORDASH}`, [o0.id])).rowCount) return no("Lo lleva DoorDash: se cierra solo con lo que DoorDash reporte. Si hay un problema, escríbenos.", "DoorDash has it: it closes on its own with what DoorDash reports. If there is a problem, contact us.");
    let pruebas: PruebasNadie | null = null;
    if (o0.enc) {
      if (m === "enc_nadie" && !o.empezo) return no("Su franja todavía no empieza: «Nadie lo recibió» se marca desde esa hora.", "Its time window has not started: “Nobody received it” can be marked from then on.");
      if (!p.pid || !COBRADO.has(p.st ?? "")) return no("El cobro de este encargo no está cerrado. Escríbenos y lo revisamos.", "This special order’s charge is not settled. Contact us and we will review it.");
    } else if (m === "enc_nadie") {
      if (o0.kind === "hold") return no("Un envío de la tienda se cierra con «No pudimos llevarlo».", "A store shipment is closed with “We could not deliver it”.");
      if (o.alcohol) return no("Este pedido lleva alcohol: lo cierra el repartidor con la revisión de la identificación.", "This order has alcohol: the driver closes it with the ID check.");
      pruebas = await pruebasNadie(c, o0.id);
      if (pruebas.faltan.length) { const f = faltaNadie(pruebas.faltan); return { ...no(`Para marcar «Nadie lo recibió» falta del repartidor: ${f.es}. Sin eso, usa «No pudimos llevarlo».`, `To mark “Nobody received it”, the driver still needs: ${f.en}. Without that, use “We could not deliver it”.`), faltan: pruebas.faltan }; }
      if (o.pago && (merc ? p.cobrado + p.retenido <= 0 : !COBRADO.has(p.st ?? ""))) return no("El banco todavía no cobra este pedido. Prueba en un momento o usa «No pudimos llevarlo».", "The bank has not charged this order yet. Try again in a moment or use “We could not deliver it”.");
    }
    if (p.pids.length && (await c.query(`select 1 from disputes where payment_id = any($1::bigint[]) and status in ${DISPUTA_VIVA} limit 1`, [p.pids])).rowCount)
      return no("El cliente reclamó este cobro a su banco: lo resuelve el equipo de To'Latino. Escríbenos.", "The client disputed this charge with their bank: the To'Latino team handles it. Contact us.");
    if (p.duda === "camino" && !nadaVuelve) return no(EN_DUDA.es, EN_DUDA.en); // S-95 · en minutos se sabe cuánto vuelve
    const monto = vuelve(m, { cobrado: p.cobrado + p.retenido, devuelto: p.devuelto, envio: o.envio, propina: o.propina }, reglaDe(o0));
    if (Number(x.visto) !== monto) return { ...no(`El monto cambió: ahora se devuelven ${usd(monto)}. Revisa y confirma otra vez.`, `The amount changed: ${usd(monto)} is now refunded. Review and confirm again.`), cambio: monto };
    // Quién lo dice: la persona del panel y, si el repartidor avisó que nadie contestó, él y a qué hora.
    const rep = pruebas ? pruebas.aviso : o.drv && m === "enc_nadie" ? (await c.query<{ rep: string; hora: string }>(
      `select d.display_name as rep, to_char(e.at at time zone k.timezone, 'HH24:MI') as hora from operation_events e join delivery_drivers d on d.id = $2::bigint and d.user_id = uuid_o_nulo(e.actor_id)
         join operations o on o.id = e.operation_id and o.business_id = d.business_id join cities k on k.id = o.city_id
        where e.operation_id = $1::bigint and (e.kind = 'driver_issue' and starts_with(e.note->>'es', $3) or e.kind = 'driver_nobody') order by e.at desc, e.id desc limit 1`, [o0.id, o.drv, `Problema: ${PROBLEMAS.noresponde!.es}`])).rows[0] ?? null : null;
    const l = NO_ENTREGA_L[m], q = o.quien ?? "", nota = {
      es: `No se pudo entregar: ${l.es}. Lo dice ${q || "el negocio"}${rep ? `; ${rep.rep} avisó a las ${rep.hora} que nadie contestaba` : ""}`,
      en: `Could not deliver: ${l.en}. Stated by ${q || "the business"}${rep ? `; ${rep.rep} reported at ${rep.hora} that nobody answered` : ""}`, ...(pruebas?.foto ? { foto: pruebas.foto } : {}) };
    await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'business', cancel_reason = $2,
                     details = details || jsonb_build_object('cxNeg', jsonb_build_object('m', $2::text, 't', null)), updated_at = now() where id = $1::bigint`, [o0.id, m]);
    // S-82 · «No pudimos llevarlo» en Comida y Tiendas: todo vuelve, y queda escrito aquí mismo (lib/devolucion-sola.ts lo devuelve después del commit).
    const sola = normal && !merc && m === "enc_no_llevado";
    if (sola) await deber(c, { opId: o0.id, idem: llaveSegun(o0.id, o0.kind, o0.enc), motivo: l, por: "business", actorId: x.userId });
    // Lo demás: lo cobrado se devuelve; lo retenido se suelta después del commit. Mercados reparte lo suyo entre sus dos cobros (mercado › porDevolverCancelado).
    const deLoCobrado = Math.min(monto, Math.max(0, p.cobrado - p.devuelto));
    const D = sola ? [] : merc ? await porDevolverCancelado(c, o0.id) : deLoCobrado > 0 && p.pid ? [{ paymentId: p.pid, centavos: deLoCobrado, idem: llaveSegun(o0.id, o0.kind, o0.enc) }] : [];
    // Una resuelta a mano no se aclara sola: el pedido se cierra igual, lo que falte queda como deuda y el equipo recibe su alerta (lib/cobro-queda-alertas.ts).
    if (!sola && p.duda === "mano" && !merc && p.pid && !nadaVuelve) await deberResto(c, { opId: o0.id, pago: p.pid, idem: llaveSegun(o0.id, o0.kind, o0.enc), motivo: l, por: "business", actorId: x.userId, seQueda: m === "enc_nadie" ? o.envio + o.propina : 0 });
    else for (const d of D) {
      const an = await anotarDevolucionPago(c, { ...d, por: "business", actorId: x.userId, motivo: `${o0.enc ? "Encargo" : "Pedido"} no entregado: ${l.es}`, nadieMira: true });
      if (!an.ok) throw new Alto(an.msg); // no se cierra sin su devolución
      h.refs.push(an.id);
    }
    await c.query(`update delivery_offers set status = 'cancelled' where operation_id = $1::bigint and status = 'open'`, [o0.id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'not_delivered', 'member', $2, $3::jsonb)`, [o0.id, x.userId, JSON.stringify(nota)]);
    const ref = /^\d/.test(numero) ? `#${numero}` : numero;
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('user', $1, 'pedido.no_entregado', 'operation', $2, $3, $4::jsonb, $5::jsonb, $6)`,
      [x.userId, o0.id, o.ciudad, JSON.stringify({ pedido: ref, estado: "on_the_way" }),
        JSON.stringify({ pedido: ref, estado: "cancelado", motivo: m, devuelve: monto, yaDevuelto: p.devuelto, envio: o.envio, propina: o.propina, repartidor: rep, ...(normal ? { retenido: p.retenido, efectivo: !o.pago } : {}), ...(pruebas ? { pruebas: { llego: pruebas.llego, llamadas: pruebas.llamadas, foto: pruebas.foto } } : {}) }), l.es]);
    h.hecho = true;
    return null;
  }).catch((e: unknown): ResNoEntrega => { if (e instanceof Alto) return { ok: false, msg: e.msg };
    if ((e as { hint?: string })?.hint === "cobro_abierto") return { ok: false, msg: COBRO_ABIERTO }; // 0829 · un cobro en efectivo por aclarar: primero se decide
    throw e; });
  if (r) return r;
  if (normal) {
    // El segundo toque solo dice cómo quedó: el dinero y los avisos los manda el que cerró (y, si murió, barrerNoEntregados).
    const d = h.hecho ? await trasCerrar(o0.id) : await comoVa(o0.id);
    if (h.hecho) await avisarNormal(o0.id, d);
    return { ok: true, ...(h.hecho ? {} : { ya: true as const }), devolucion: d.L[0] ?? { e: "nada", monto: 0 }, dinero: d.negocio };
  }
  for (const id of h.refs) await ejecutarDevolucionPago(id, { nadieMira: true });
  const d = await comoQuedo(o0.id);
  if (h.hecho) await avisar(o0.id, d); // el segundo toque no avisa con la devolución a medias; si el proceso murió, el barrido (avisarPendientes)
  return { ok: true, ...(h.hecho ? {} : { ya: true as const }), devolucion: d };
}
/* Lo que pasó de verdad con la devolución del cierre (de la base, por su llave). */
export async function comoQuedo(op: string): Promise<DevCancelar> {
  const p = (await qAcceso<{ id: string }>({ sistema: "encargos" }, `select id::text from payments where operation_id = $1::bigint and kind = 'full' order by payments.id desc limit 1`, [op])).rows[0];
  const k = p && (await devDeLaLlave(p.id, llaveDe(op)));
  if (k || !p) return k || { e: "nada", monto: 0 };
  // Quedó como deuda (S-95): no sale sola hasta que el equipo confirme cuánto volvió.
  const d = (await qAcceso<{ n: number }>({ sistema: "encargos" }, `select cobro_tope_equipo($2::bigint) - keep_cents as n from refund_dues where operation_id = $1::bigint and status <> 'done' limit 1`, [op, p.id])).rows[0];
  return d && d.n > 0 ? { e: "fallida", monto: d.n } : { e: "nada", monto: 0 };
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

/* ── A-1 · Lo que no es un encargo: el dinero después del commit, los avisos y la red ── */
type Cierre = { kind: string; m: NoEntrega; pago: boolean };
const cierreDe = async (op: string): Promise<Cierre | undefined> => (await db().query<Cierre>(`select o.kind, o.cancel_reason as m, o.pay_mode = 'app' as pago from operations o where o.id = $1::bigint and o.status = 'cancelled' and o.cancel_reason in ${NO_ENTREGA_SQL} and not ${ES_ENCARGO}`, [op])).rows[0];
/* L: lo que pasó con lo que vuelve; cliente y negocio: la frase del dinero, con espacio delante. */
type Queda = { L: DevCancelar[]; cliente: Bi; negocio: Bi };
const YA_EQUIPO: Bi = { es: " El equipo de To'Latino ya resolvió la devolución de este pago.", en: " The To'Latino team already settled the refund for this payment." }, EQUIPO: Queda = { L: [], cliente: YA_EQUIPO, negocio: YA_EQUIPO };
const NADA: Queda = { L: [], cliente: { es: "", en: "" }, negocio: { es: "", en: "" } };
/* Con el commit hecho: manda lo anotado, suelta lo retenido y devuelve lo que la pasarela cobró entre medias. Repetirlo no mueve nada dos veces. */
async function trasCerrar(op: string): Promise<Queda> {
  const z = await cierreDe(op);
  if (!z) return NADA;
  if (z.kind === "market_order" && z.pago) {
    if (z.m === "enc_nadie") { const d = await dineroDeNadie(op); return frases(z, d.L, d.queda); }
    return frases(z, await dineroDelCancelado(op, { es: "No se pudo entregar el pedido", en: "The order could not be delivered" }), 0);
  }
  const L = z.pago ? await saldarCierre(op, z) : [];
  return L.length ? frases(z, L, 0) : comoVa(op);
}
/* Cómo está el dinero ahora, sin mover nada. */
async function comoVa(op: string): Promise<Queda> {
  const z = await cierreDe(op);
  if (!z) return NADA;
  if (!z.pago) return frases(z, [], 0);
  if (z.kind === "market_order" && z.m === "enc_nadie") { const d = await comoVaNadie(op); return frases(z, d.L, d.queda); }
  const P = (await qAcceso<{ id: string; st: string; held: number; mano: boolean; queda: number; banco: number; disputa: boolean; resuelta: boolean }>({ sistema: "encargos" },
    `select p.id::text, p.status as st, coalesce(p.held_cents, p.amount_cents) as held, cobro_en_duda(p.id) is not distinct from 'mano' as mano,
            cobro_queda(p.id) as queda, cobro_al_banco(p.id) as banco, cobro_en_disputa(p.id) as disputa,
            not exists (select 1 from refund_dues d where d.operation_id = p.operation_id) and ${RESUELTA_SQL("$2::text")} as resuelta from payments p where p.operation_id = $1::bigint and p.kind in ('full', 'extra') order by p.id`, [op, llaveSegun(op, z.kind)])).rows;
  const revisa = z.kind === "market_order" ? await enRevision(op) : new Map<string, number>();
  const L: DevCancelar[] = [];
  for (const p of P) {
    if (p.st === "held") L.push({ e: "retenida", monto: p.held });
    else if (p.st === "released") L.push({ e: "liberada", monto: p.held });
    else if (COBRADO.has(p.st)) {
      const d = await devDeLaLlave(p.id, z.kind === "market_order" ? llaveCancelado(op, p.id) : llaveSegun(op, z.kind)), q = p;
      if (d && (d.e === "hecha" || d.e === "en_camino")) L.push(d);
      else if (revisa.has(p.id)) L.push({ e: "revision", monto: revisa.get(p.id)! }); // el equipo ya lo había revisado con el pedido vivo: decide él
      else if (q.queda <= 0 && q.banco > 0) L.push({ e: "banco", monto: q.banco });
      // S-98 · Con una disputa abierta nada va en camino: espera a que el banco la cierre.
      else if (q.disputa) L.push({ e: "disputada", monto: q.queda });
      else if (q.resuelta) return EQUIPO; // quizá por fuera de Stripe: ni «va en camino» ni «no se cobró nada»
      else if (d) L.push(d);
      else if (z.m === "enc_no_llevado") L.push(q.queda > 0 ? { e: p.mano ? "fallida" : "en_camino", monto: q.queda } : { e: "hecha", monto: 0 }); // el resto lo manda el barrido; o ya había vuelto todo
    }
  }
  return frases(z, L, 0);
}
/* La frase del dinero para la página de quien pidió (lib/cierre-cliente.ts). Solo lee. */
export const dineroNoEntregadoCliente = async (op: string): Promise<Bi> => (await comoVa(op)).cliente;
function frases(z: Cierre, L: DevCancelar[], queda: number): Queda {
  const con = (t: Bi): Bi => ({ es: t.es ? ` ${t.es.trim()}` : "", en: t.en ? ` ${t.en.trim()}` : "" });
  const no0: Bi = { es: "No se cobró nada.", en: "Nothing was charged." };
  if (!z.pago) return { L: [], cliente: con(no0), negocio: con(no0) };
  if (z.m === "enc_no_llevado") return { L, cliente: con(dineroAlCancelarVarios(L)), negocio: con(dineroAlCancelarVarios(L, "negocio")) };
  if (z.kind === "order") return { L: [], cliente: con({ es: "No hay devolución: el pedido se preparó y el viaje se hizo.", en: "There is no refund: the order was prepared and the trip was made." }),
    negocio: con({ es: "No se devuelve nada: el cobro queda como está.", en: "Nothing is refunded: the charge stays as it is." }) };
  // Mercados, nadie abrió: lo que se queda es el viaje; lo demás, según de verdad pasó. Con algo cobrado al lado, lo soltado nunca es «No se cobró nada».
  const viaje: Bi = queda > 0 ? { es: `Quedan cobrados ${usd(queda)} del envío: el viaje se hizo.`, en: `${usd(queda)} stays charged for delivery: the trip was made.` } : { es: "", en: "" };
  const resto = (para: "cliente" | "negocio"): Bi => {
    const T = L.map((d): Bi => (d.e === "liberada" ? { es: `Se soltó el resto de la retención: ${usd(d.monto)}.`, en: `The rest of the hold was released: ${usd(d.monto)}.` }
      : d.e === "retenida" ? { es: `La retención de ${usd(d.monto)} todavía no se resuelve: la seguimos revisando sola.`, en: `The ${usd(d.monto)} hold is not settled yet: we keep checking it automatically.` } : dineroAlCancelarVarios([d], para)));
    return { es: T.map((t) => t.es.trim()).join(" "), en: T.map((t) => t.en.trim()).join(" ") };
  };
  const junta = (para: "cliente" | "negocio"): Bi => { const x = resto(para); return con({ es: `${x.es} ${viaje.es}`.trim() || no0.es, en: `${x.en} ${viaje.en}`.trim() || no0.en }); };
  return { L, cliente: junta("cliente"), negocio: junta("negocio") };
}
/* S-82 · «No pudimos llevarlo» en Comida o Tiendas: todo vuelve, retenido o cobrado (también lo que la pasarela cobró después de cerrarlo). La deuda ya quedó escrita al cerrar; uno de antes, aquí.
   Mercados tiene la suya (mercado › devolverCancelado). */
async function saldarCierre(op: string, z: Cierre): Promise<DevCancelar[]> {
  if (z.m !== "enc_no_llevado" || z.kind === "market_order") return [];
  const idem = llaveSegun(op, z.kind);
  const hay = await tx(async (c0) => { const c = c0 as PoolClient; await tomarCobros(c, op); if (await yaLaResolvio(c, idem)) return false; await deber(c, { opId: op, idem, motivo: { es: "No se pudo entregar el pedido", en: "The order could not be delivered" }, por: "policy", actorId: null }); return true; });
  if (!hay) return []; // la resolvió el equipo
  return saldar(idem);
}
export async function devolverTarde(op: string): Promise<void> { const z = await cierreDe(op); if (z) await saldarCierre(op, z); }
/* Al cliente, con el motivo y lo que pasó con su dinero; al repartidor, que ya no lo lleva. Una vez cada uno. */
async function avisarNormal(op: string, d: Queda, barrido = false): Promise<void> {
  const o = (await db().query<{ uid: string; biz: string; bname: string; num: string; kind: string; m: NoEntrega; sms: boolean; drv: string | null; salio: boolean }>(
    `select o.user_id::text as uid, coalesce(o.stage, '') = 'on_the_way' as salio, o.business_id as biz, b.name as bname, o.number as num, o.kind, o.cancel_reason as m, coalesce((o.details->>'sms')::boolean, true) as sms, (select d.user_id::text from delivery_drivers d where d.id = o.driver_id) as drv
       from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint and o.status = 'cancelled' and o.cancel_reason in ${NO_ENTREGA_SQL}`, [op])).rows[0];
  if (!o) return;
  const A = await import("./avisos"), l = NO_ENTREGA_L[o.m], mi = (t: string) => t.charAt(0).toLowerCase() + t.slice(1), tienda = o.kind === "hold", comida = o.kind === "order", mercado = !tienda && !comida;
  const num = comida ? `#${o.num}` : o.num, llave = tienda || comida ? llaveSegun(op, o.kind) : llaveDeuda(op);
  const ref: [string, string] = [tienda ? "apartado" : "order", o.num];
  // Si el proceso murió y el barrido del dinero ya se lo dijo (lib/devolucion-sola.ts), aquí no se repite: solo se anota.
  const dichoYa = mercado ? await db().query(`select 1 from refund_dues where operation_id = $1::bigint and told_at > '-infinity' limit 1`, [op]) : await db().query(`select 1 from refund_dues where idem_key = $1 and told_at > '-infinity'`, [llave]);
  if (dichoYa.rowCount) await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`dlv_no_entregado:${op}:${o.uid}`]);
  else await A.avisar(o.uid, "dlv_no_entregado", { negocio: o.bname, num, motivo: { es: mi(l.es), en: mi(l.en) }, dinero: d.cliente },
    { href: tienda ? `/apartado/${o.num}` : comida ? `/pedido/${o.num}` : `/mercado/${o.num}`, ref, unaVez: `dlv_no_entregado:${op}`, ...(tienda && !o.sms ? { sinSms: true } : {}) }).catch(() => undefined);
  // repartidor2-9 · Si ya había salido, lo tiene en la mano: que lo devuelva al local.
  if (o.drv) await A.avisar(o.drv, o.salio ? "drv_devuelve" : "drv_cx", { negocio: o.bname, num }, { href: "/repartidor", ref, unaVez: `drv_cx:${op}` }).catch(() => undefined);
  if (barrido && !tienda && !comida && o.m === "enc_nadie") return; // el viaje se queda: no hay deuda
  if (barrido) await decirNegocio({ biz: o.biz, kind: o.kind, num: o.num }, llave, d.L); // al cerrarlo lo leyó en su pantalla; si el proceso murió, no
  if (mercado) await dichoDeLaOperacion(op);
  await dicho(llave);
}
/* El barrido: si el proceso murió después de cerrar, el dinero y los avisos salen igual; y lo que la pasarela cobró después de cerrarlo vuelve. Lo retenido lo
   sueltan también los de siempre (repararPagos, repararMercado, repararApartados). Dos listas, cada una con su índice: los de hoy y
   ayer sin su aviso (0564), y los de 60 días que todavía tienen algo cobrado o retenido (0566): lo que ya no debe nada no se vuelve a leer. */
export async function barrerNoEntregados(): Promise<void> {
  const L = (await qAcceso<{ id: string }>({ sistema: "encargos" },
    `select x.id::text from (
       (select o.id, o.cancelled_at from operations o
         where o.status = 'cancelled' and o.cancel_reason in ${NO_ENTREGA_SQL} and o.cancelled_at between now() - interval '3 days' and now() - interval '2 minutes' and o.kind in ('order', 'market_order', 'hold') and not ${ES_ENCARGO}
           and not exists (select 1 from notif_once n where n.key = 'dlv_no_entregado:' || o.id || ':' || o.user_id) order by o.cancelled_at, o.id limit 50)
       union
       (select o.id, o.cancelled_at from operations o
         where o.status = 'cancelled' and o.cancel_reason = 'enc_no_llevado' and o.pay_status in ('held', 'captured', 'partially_refunded') and o.cancelled_at between now() - interval '60 days' and now() - interval '2 minutes' and o.kind in ('order', 'hold') and not ${ES_ENCARGO} and exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded') and p.amount_cents > p.refunded_cents
               and not exists (select 1 from refunds r where r.payment_id = p.id and (r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) = case when o.kind = 'hold' then 'anx-' else 'pcx-' end || o.id))
               and not ${RESUELTA_SQL("case when o.kind = 'hold' then 'anx-' else 'pcx-' end || o.id")}
               and not exists (select 1 from refund_dues d where d.operation_id = o.id)
               and cobro_queda(p.id) > 0) order by o.cancelled_at, o.id limit 50)) x
      order by x.cancelled_at, x.id limit 50`)).rows;
  const B = new (await import("./barrido-uno")).Fallos("noEntregados");
  await B.cada(L, (x) => `op ${x.id}`, async (x) => avisarNormal(x.id, await trasCerrar(x.id), true));
  B.fin();
}
