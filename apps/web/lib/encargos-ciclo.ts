import "server-only";
import { soloCobros } from "./aviso-dinero";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { CAPTURA_TERMINAL, cobrarOperacion } from "./cobros";
import { db, tx } from "./db";
import { dineroAlCancelar, dineroAlNegocio, type DevCancelar } from "./devolucion-cancelar";
import { usd } from "./dinero-comun";
import { voyADecirlo } from "./devolucion-sola";
import { cajasVuelven, cancelarEncargo, devolverEncargo, encargoDicho } from "./encargos";
import { deber, decirNegocio, tomarCobros } from "./salida-tienda";
import { NO_ENTREGA_L, type NoEntrega } from "./encargo-no-entregado-comun";
import { cobrarAntesDeSalir } from "./encargo-salida";
import { deClase, diaTexto, esPedido, FRANJA_MIN, franjaTexto, horaPared, momentoTexto } from "./encargos-comun";

/* P-2 (DB; plan docs/diseno/plan/productos-p2.md) · La vida de un encargo después de enviarse, sea un pedido o un apartado (lo dice la operación, no la categoría): cobrar al aceptar, cancelar, el paso
   a «En cocina» en su día, el recordatorio al negocio y TODOS sus avisos. Las reglas (fechas, cupo, plazos, devolución) son del motor, lib/encargos.ts.
   - Aceptar deja stage 'accepted' (pedidos › cambiarPaso) y cobra el total. Un «no» claro de la tarjeta lo deshace: no hay encargo aceptado sin cobro. Sin
     respuesta de la pasarela queda «cobro pendiente» y el barrido insiste.
   - Los avisos llevan la fecha y lo que de verdad pasó con el dinero; nunca el texto ni la foto. Guardián encargoConFecha. */
type Bi = { es: string; en: string };
type D = { id: string; numero: string; uid: string; cliente: string; biz: string; negocio: string; status: string; fecha: string; hora: string; responde: string | null; total: number; apartado: boolean; sms: boolean; entrega: boolean; mayoreo: boolean; clase: string; local: string | null; lugar: string | null /* C-9 · la parada del camión */ };
const DATO = `select o.id::text, o.number as numero, o.user_id::text as uid, coalesce(nullif(u.first_name, ''), '') as cliente, o.business_id as biz, b.name as negocio, o.status,
          e.fecha::text as fecha, to_char(o.scheduled_at at time zone c.timezone, 'HH24:MI') as hora, to_char(o.respond_by at time zone c.timezone, 'YYYY-MM-DD HH24:MI') as responde, case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end as total, e.mayoreo, e.clase, case when o.pay_mode = 'local' then o.details->>'pago_local' end as local, o.kind = 'hold' as apartado, coalesce((o.details->>'sms')::boolean, true) as sms, e.modo = 'delivery' as entrega, (select q.lugar from camion_pedidos q where q.operation_id = o.id) as lugar
     from operations o join operation_encargos e on e.operation_id = o.id join users u on u.id = o.user_id join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
    where true`;
const porId = async (id: string): Promise<D | null> => (await db().query<D>(`${DATO} and o.id = $1::bigint`, [id])).rows[0] ?? null;
const porNumero = async (n: string): Promise<D | null> => (await db().query<D>(`${DATO} and o.number = $1`, [n])).rows[0] ?? null;
const conEspacio = (x: Bi): Bi => ({ es: ` ${x.es}`, en: ` ${x.en}` });
const base = (d: D) => ({ negocio: d.negocio, num: d.numero, dia: diaTexto(d.fecha), hora: d.entrega ? { es: `entrega de ${franjaTexto(d.hora)}`, en: `delivery ${franjaTexto(d.hora)}` } : horaPared(d.hora), franja: franjaTexto(d.hora), ...(d.lugar ? { lugar: d.lugar } : {}) });
/* A dónde lleva el aviso: la página del pedido (1051) o la del apartado (A-12). */
const sitio = (d: D) => d.mayoreo ? { cliente: `/mercado/${d.numero}`, panel: `/panel/${d.biz}/hoy?det=merc:${d.numero}`, ref: ["order", d.numero] as [string, string] } : ({ cliente: `/${d.apartado ? "apartado" : "pedido"}/${d.numero}`, panel: `/panel/${d.biz}/hoy?det=${d.apartado ? "apt" : "ped"}:${d.numero}`, ref: [d.apartado ? "apartado" : "order", d.numero] as [string, string] });
/* P-3 · Un pedido de mayoreo dice lo mismo con sus palabras (siempre con el día). La llave de «una vez» es la del encargo: los barridos miran esa. */
const MAYOREO: Record<string, string> = { enc_ok: "may_ok", enc_no: "may_no", enc_exp: "may_exp", enc_cx: "may_cx", enc_cx_neg: "may_cx_neg", enc_tarjeta: "may_tarjeta", enc_cobro: "may_cobro", enc_listo: "may_listo", enc_camino: "may_camino",
  biz_enc_req: "biz_may_req", biz_enc_cx: "biz_may_cx", biz_enc_tarjeta: "biz_may_tarjeta", biz_enc_prep: "biz_may_prep", biz_enc_tarde: "biz_may_tarde", biz_enc_camino: "biz_may_camino" };
/* F-1 · Un pedido para otro día dice lo mismo con sus palabras (1391): «pedido», nunca «encargo». */
const plantilla = (d: D, tpl: string) => (d.mayoreo ? MAYOREO[tpl] ?? tpl : d.clase === "fogon" && tpl === "enc_ok" ? "ape_fogon" /* nadie lo aceptó: quedó hecho al pagar (1401); su llave es la de siempre */ : d.clase === "semana" && tpl === "enc_ok" ? "sem_cobrada" /* 1432 · la comida de una semana */ : d.clase === "parada" && tpl === "enc_ok" ? "cam_ok" /* 1433 · un camión */ : esPedido(d.clase) ? tpl.replace(/^(biz_)?enc_/, "$1ape_") : tpl);
async function alCliente(d: D, tpl: string, x: Record<string, string | Bi> = {}) {
  return (await import("./avisos")).avisar(d.uid, plantilla(d, tpl), { ...base(d), ...x }, { href: sitio(d).cliente, ref: sitio(d).ref, sinSms: !d.sms, unaVez: `${tpl}:${d.id}` });
}
async function alNegocio(d: D, tpl: string, x: import("./aviso-dinero").VarsNegocio = {}) {
  return (await import("./avisos")).avisarNegocio(d.biz, plantilla(d, tpl), { ...base(d), ...x }, { href: sitio(d).panel, ref: sitio(d).ref, unaVez: `${tpl}:${d.id}` });
}

/* Entró un encargo: el negocio lo sabe, con su fecha y hasta cuándo contesta. */
export async function avisarEncargoNuevo(numero: string): Promise<void> {
  const d = await porNumero(numero);
  if (d?.status === "pending" && d.responde) await alNegocio(d, "biz_enc_req", { cliente: d.cliente, responde: momentoTexto(d.responde) });
}
/* Los avisos de siempre de un pedido (avisos › avisarPedido) cuando es un encargo: con su fecha. true = era un encargo (no se manda el otro). */
export async function avisarPasoEncargo(numero: string, tpl: "ord_ok" | "ord_no" | "ord_ready" | "ord_way"): Promise<boolean> {
  const d = await porNumero(numero);
  if (!d) return false;
  if (tpl === "ord_no") {
    // dueno-7 · Primero por qué no pudo (si lo dijo) y después lo del dinero, como en un pedido del día (avisos › avisarPedido).
    const cx = (await db().query<{ cx: { m: string; t: string | null } | null }>(`select details->'cxNeg' as cx from operations where id = $1::bigint and kind = 'order'`, [d.id])).rows[0]?.cx, dv = dineroAlCancelar(await devolverEncargo(d.id, null));
    const m = cx ? (await import("./pedido-cancelar-comun")).motivoCxNegTexto(cx.m, cx.t) : null;
    await alCliente(d, "enc_no", { dinero: m ? { es: `Motivo: ${m.es}. ${dv.es}`, en: `Reason: ${m.en}. ${dv.en}` } : dv });
    await encargoDicho(d.id);
  }
  // P-2b · Con entrega, «Listo» es del negocio (puede marcarse días antes): quien encargó se entera cuando sale.
  if (tpl === "ord_ready" && !d.entrega) await alCliente(d, "enc_listo");
  if (tpl === "ord_way") await alCliente(d, "enc_camino");
  return true; // ord_ok lo manda terminarAceptar, con lo que pasó con el cobro
}
/* El negocio no contestó: ya se soltó la tarjeta (pedidos › vencer). */
export async function avisarEncargoVencido(opId: string): Promise<void> {
  const d = await porId(opId);
  if (!d) return;
  const dev = await devolverEncargo(opId, null);
  if (!(await voyADecirlo(`ccx-${opId}`))) return; // con una tanda larga, el barrido de las deudas pudo decirlo ya
  await alCliente(d, "enc_exp", { dinero: dineroAlCancelar(dev) });
  await decirNegocio({ biz: d.biz, kind: d.mayoreo ? "market_order" : d.apartado ? "hold" : "order", num: d.numero }, `ccx-${opId}`, dev.e === "nada" ? [] : [dev]);
  await encargoDicho(opId);
}
/* Se entregó en el mostrador (lib/apartados-encargo.ts): cómo se comprobó quién lo recogió. Ya estaba cobrado. */
export async function avisarEncargoRecogido(opId: string, como: Bi): Promise<void> {
  const d = await porId(opId);
  if (d) await alCliente(d, "enc_recogido", { como });
}
/* Lo canceló el negocio (lib/pedido-cancelar.ts). false = no es un encargo. */
export async function avisarEncargoCanceladoNegocio(opId: string, motivo: Bi, dev: DevCancelar): Promise<boolean> {
  const d = await porId(opId);
  if (d) await alCliente(d, "enc_cx_neg", { motivo, dinero: dineroAlCancelar(dev) });
  if (d) await encargoDicho(opId);
  return !!d;
}

/* P-2b · Salió y no se entregó (lib/encargo-no-entregado.ts): a quien encargó, el motivo y lo que vuelve (y lo que no); al repartidor, que ya no lo lleva. */
export async function avisarNoEntregado(opId: string, m: NoEntrega, dev: DevCancelar): Promise<void> {
  const d = await porId(opId);
  if (!d) return;
  const x = dineroAlCancelar(dev), nada = dev.e === "nada", l = NO_ENTREGA_L[m], mi = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  const dinero = m === "enc_nadie" ? { es: `${nada ? "" : `${x.es} `}El envío y la propina no se devuelven: el viaje se hizo.`, en: `${nada ? "" : `${x.en} `}The delivery fee and the tip are not refunded: the trip was made.` } : nada ? { es: "Ya se te había devuelto todo lo cobrado.", en: "Everything charged had already been refunded to you." } : x;
  await alCliente(d, "enc_no_entregado", { motivo: { es: mi(l.es), en: mi(l.en) }, dinero: conEspacio(dinero) });
  const r = (await db().query<{ uid: string }>(`select d.user_id::text as uid from operations o join delivery_drivers d on d.id = o.driver_id and d.business_id = o.business_id where o.id = $1::bigint and d.user_id is not null`, [opId])).rows[0];
  if (r) await (await import("./avisos")).avisar(r.uid, "drv_ord_cx", { negocio: d.negocio, num: d.numero }, { href: "/repartidor", ref: ["order", d.numero], unaVez: `drv_ord_cx:${d.id}` }).catch(() => undefined);
}

/* Quien encargó lo cancela (pedidos › cancelarDelCliente): decide el motor; aquí se avisa con lo que de verdad pasó. */
export async function cancelarEncargoCliente(userId: string, numero: string, motivo: string | null): Promise<{ ok: true; devolucion: DevCancelar } | { ok: false; msg: Bi }> {
  const r = await cancelarEncargo(userId, numero, motivo);
  if (!r.ok) return { ok: false, msg: r.msg };
  const d = r.ya ? null : await porId(r.opId); // un segundo toque no avisa: lo hace quien lo cerró o, si se cortó, el barrido (lib/devolucion-sola.ts)
  if (d) {
    await alCliente(d, "enc_cx", { dinero: dineroAlCancelar(r.devolucion) });
    await alNegocio(d, "biz_enc_cx", { dinero: soloCobros(dineroAlNegocio(r.devolucion)) });
    await encargoDicho(r.opId);
  }
  return { ok: true, devolucion: r.devolucion };
}

/* ── Cobrar al aceptar ── */
export type CobroEncargo = "cobrado" | "pendiente" | "efectivo" | "rechazada" | "cancelado";
/* Cobra lo retenido. Un «no» claro de la tarjeta deshace la aceptación, con el candado y solo si el cobro sigue retenido (otro pudo cobrarlo o cancelarlo
   mientras tanto); lo retenido se suelta y, si resultó cobrado, se devuelve. */
/* Revisión de P-2 · Un «no» es solo lo que dice el banco o que el intento ya no se deja cobrar. Los pagos apagados, una llave mal puesta o cualquier otro error nuestro
   dejan el cobro pendiente y el barrido lo repite: no tumban un encargo bueno ni le dicen a la persona que su tarjeta falló. */
const TARJETA_NO = new Set([...CAPTURA_TERMINAL, "card_declined", "insufficient_funds", "expired_card", "incorrect_cvc", "authentication_required"]);
export async function cobrarEncargo(opId: string): Promise<CobroEncargo> {
  // Solo se cobra lo que sigue en pie: si el proceso murió después de cancelarlo, el barrido vuelve por aquí y no debe cobrar para luego devolver.
  const enPie = (await db().query(`select 1 from operations where id = $1::bigint and status = 'confirmed'`, [opId])).rowCount;
  const r = enPie ? await cobrarOperacion(opId) : null;
  if (r && !r.ok && TARJETA_NO.has(r.codigo)) {
    const quitado = await tx(async (c) => {
      await ponerAcceso(c, { sistema: "encargos" });
      await tomarCobros(c, opId);
      const o = (await c.query<{ status: string; stage: string | null; clase: string }>(
        `select o.status, o.stage, (select e.clase from operation_encargos e where e.operation_id = o.id) as clase from operations o where o.id = $1::bigint and exists (select 1 from operation_encargos e where e.operation_id = o.id) for update of o`, [opId])).rows[0];
      if (o?.status !== "confirmed" || !["accepted", "preparing"].includes(o.stage ?? "")) return false;
      const p = (await c.query<{ st: string }>(`select status as st from payments where operation_id = $1::bigint and kind = 'full' order by id desc limit 1`, [opId])).rows[0];
      if (p?.st !== "held") return false;
      await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system', cancel_reason = 'tarjeta', updated_at = now() where id = $1::bigint`, [opId]);
      await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'card_declined', 'system', $2::jsonb)`,
        [opId, JSON.stringify(deClase({ es: "La tarjeta no se dejó cobrar: el encargo no quedó en pie", en: "The card could not be charged: the special order did not go through" }, o.clase))]);
      await cajasVuelven(c, opId);
      await deber(c, { opId, idem: `ccx-${opId}`, motivo: deClase({ es: "La tarjeta del encargo no se dejó cobrar", en: "The special order's card could not be charged" }, o.clase), por: "policy", actorId: null });
      return true;
    });
    if (quitado) return "rechazada";
  }
  const x = (await qAcceso<{ st: string; pay: string | null; por: string | null }>({ sistema: "encargos" },
    `select o.status as st, o.cancel_reason as por, (select p.status from payments p where p.operation_id = o.id and p.kind = 'full' order by p.id desc limit 1) as pay from operations o where o.id = $1::bigint`, [opId])).rows[0];
  if (x?.st === "cancelled") return x.por === "tarjeta" ? "rechazada" : "cancelado";
  return !x?.pay ? "efectivo" : x.pay === "held" ? "pendiente" : x.pay === "released" ? "cancelado" : "cobrado";
}
/* Antes de «Entregado» o «En camino» (en Tiendas lo hace entregarPagado): lib/encargo-salida.ts, que comparten el panel y el repartidor. */
export const cobrarAntesDeEntregar = (negocio: string, numero: string): Promise<void> => cobrarAntesDeSalir({ negocio }, numero);
export { sigueSinCobrar } from "./encargo-salida";
const una = async (k: string) => ((await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [k])).rowCount ?? 0) > 0;
/* Después de aceptar (y otra vez desde el barrido, si el proceso murió o el cobro quedó pendiente): cobrar, decirlo una vez y mandar el recibo al cobrar. */
export async function terminarAceptar(opId: string): Promise<CobroEncargo> {
  const e = await cobrarEncargo(opId), d = await porId(opId);
  if (!d || e === "cancelado") return e;
  if (e === "rechazada") {
    const dev = await devolverEncargo(opId, null);
    await alCliente(d, "enc_tarjeta", { dinero: dineroAlCancelar(dev) });
    if (d.clase !== "fogon" && d.clase !== "semana" && d.clase !== "parada") await alNegocio(d, "biz_enc_tarjeta"); // F-2 · en una venta con fecha el negocio no llegó a saber de él
    await decirNegocio({ biz: d.biz, kind: d.mayoreo ? "market_order" : d.apartado ? "hold" : "order", num: d.numero }, `ccx-${opId}`, ["nada", "liberada", "retenida"].includes(dev.e) ? [] : [dev]); // solo si se había cobrado
    await encargoDicho(opId);
    return e;
  }
  const antes = (await db().query(`select 1 from notif_once where key = $1`, [`enc_ok:${opId}:${d.uid}`])).rowCount;
  if (d.clase === "fogon") await alNegocio(d, "biz_enc_fogon", { cliente: d.cliente });
  if (d.clase === "parada" && !(await db().query(`select 1 from operation_events where operation_id = $1::bigint and kind = 'accepted' and actor <> 'system'`, [opId])).rowCount) await alNegocio(d, "biz_cam_pedido", { cliente: d.cliente }); // C-9 · nadie lo aceptó: quedó hecho al pagar
  // C-7c · Un pastel a la medida: aprobaron su precio y pagaron. Aquí, y no al pagar, para que también salga si lo termina el barrido.
  if (d.clase === "encargo") { const P = await import("./medida"), id = await P.medidaDe(opId); if (id) await P.alNegocio(id, "biz_med_pago", `biz_med_pago:${id}`); }
  await alCliente(d, "enc_ok", { dinero: conEspacio(e === "cobrado" ? { es: `Se cobraron ${usd(d.total)} a tu tarjeta.`, en: `${usd(d.total)} was charged to your card.` }
    : e === "pendiente" ? { es: "El cobro de tu tarjeta está pendiente; te avisamos cuando pase.", en: "Your card charge is pending; we will let you know when it goes through." }
    : d.local === "tarjeta" ? { es: `Pagas ${usd(d.total)} con tarjeta en el local al recoger.`, en: `You pay ${usd(d.total)} by card at the store at pickup.` }
    : { es: "Pagas en efectivo al recoger.", en: "You pay cash at pickup." }) });
  if (e === "cobrado" && (await una(`enc_cobrado:${opId}`))) {
    if (antes) await alCliente(d, "enc_cobro", { monto: usd(d.total) });
    const R = await import("./correo/recibos");
    if (!d.mayoreo) await (d.apartado ? R.reciboEncargoApartado(opId) : R.reciboPedido(opId));
  }
  return e;
}

/* ── El barrido (lib/barrido.ts, cada minuto) ── */
/* A «En cocina» cuando empieza su preparación, una sola vez (la etapa es la marca). */
export async function prepararEncargos(): Promise<number> {
  return tx(async (c) => {
    const L = (await c.query<{ id: string }>(
      `with v as (select o.id from operation_encargos e join operations o on o.id = e.operation_id
                   where e.prep_from <= now() and e.prep_from > now() - interval '90 days' and o.status = 'confirmed' and o.stage = 'accepted'
                   order by e.prep_from, o.id limit 200 for update of o skip locked)
       update operations o set stage = 'preparing', updated_at = now() from v where o.id = v.id and o.kind in ('order', 'hold', 'market_order') returning o.id::text`)).rows;
    for (const x of L) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'preparing', 'system', $2::jsonb)`,
      [x.id, JSON.stringify({ es: "Empezó la preparación", en: "Preparation started" })]);
    return L.length;
  });
}
/* «Hoy empieza un encargo»: el día (del negocio) en que empieza la preparación, desde las 8 AM o cuando empiece; no si lo aceptó ese mismo día. */
async function recordarEncargos(): Promise<void> {
  const L = (await db().query<{ id: string }>(
    `select o.id::text from operation_encargos e join operations o on o.id = e.operation_id join cities c on c.id = o.city_id
      where e.clase <> 'parada' and e.prep_from > now() - interval '1 day' and e.prep_from < now() + interval '1 day' and o.status = 'confirmed' and o.stage in ('accepted', 'preparing')
        and (e.prep_from at time zone c.timezone)::date = (now() at time zone c.timezone)::date
        and (extract(hour from now() at time zone c.timezone) >= 8 or e.prep_from <= now())
        and (o.confirmed_at at time zone c.timezone)::date < (e.prep_from at time zone c.timezone)::date
        and not exists (select 1 from notif_once n where n.key = 'enc_prep:' || o.id) order by e.prep_from, o.id limit 200`)).rows;
  const B = new (await import("./barrido-uno")).Fallos("encargos.recordar");
  await B.cada(L, (x) => `op ${x.id}`, async (x) => {
    const d = await porId(x.id);
    // La marca se pone después de avisar: el aviso ya va una vez por dueño (unaVez) y así uno que no quedó se reintenta.
    if (d && (await alNegocio(d, "biz_enc_prep")) !== false) await una(`enc_prep:${x.id}`);
  });
  B.fin();
}
/* P-2b · La franja pasó y el encargo no ha salido: el negocio lo sabe una vez. Puede mandarlo ese día o después, entregarlo en el local o cancelarlo. */
async function avisarSinSalir(): Promise<void> {
  const L = (await db().query<{ id: string }>(
    `select o.id::text from operation_encargos e join operations o on o.id = e.operation_id
      where e.modo = 'delivery' and e.fecha >= (now() - interval '3 days')::date and e.fecha <= (now() + interval '1 day')::date and o.status = 'confirmed'
        and coalesce(o.stage, '') not in ('on_the_way', 'delivered') and o.scheduled_at + make_interval(mins => $1::int) <= now()
        and not exists (select 1 from notif_once n where n.key = 'enc_tarde:' || o.id) order by o.scheduled_at, o.id limit 200`, [FRANJA_MIN])).rows;
  const B = new (await import("./barrido-uno")).Fallos("encargos.sinSalir");
  await B.cada(L, (x) => `op ${x.id}`, async (x) => { await avisarEncargoSinSalir(x.id); });
  B.fin();
}
/* S-89 · El mismo aviso, una vez: lo pide también el reloj de lo que va tarde (pedido-tarde), que corre antes o después. false = no salió, se reintenta. */
export async function avisarEncargoSinSalir(id: string): Promise<boolean> {
  if ((await db().query(`select 1 from notif_once where key = $1`, [`enc_tarde:${id}`])).rowCount) return true;
  const d = await porId(id);
  if (!d || (await alNegocio(d, "biz_enc_tarde")) === false) return false;
  await una(`enc_tarde:${id}`);
  return true;
}
/* P-2b (la revisión) · Salió y nadie lo cerró: 2 horas después de su franja, el negocio lo sabe una vez; a las 24, una alerta al equipo, que se cierra sola
   cuando el encargo termina (entregado o no). Solo avisa: quien sabe qué pasó es el negocio. */
export const CAMINO_AVISO_H = 2, CAMINO_ALERTA_H = 24;
async function avisarEnCamino(): Promise<void> {
  const L = (await db().query<{ id: string; ciudad: string; tarde: boolean; aviso: boolean; alerta: boolean }>(
    `select * from (select o.id::text, o.city_id as ciudad, o.scheduled_at, o.scheduled_at + make_interval(mins => $1::int, hours => $3::int) <= now() as tarde, exists (select 1 from notif_once n where n.key = 'enc_camino2h:' || o.id) as aviso,
              exists (select 1 from money_alerts a where a.kind = 'encargo_stuck' and a.subject_id = 'encargo:' || o.id) as alerta
         from operation_encargos e join operations o on o.id = e.operation_id
        where e.modo = 'delivery' and e.fecha <= (now() + interval '1 day')::date and o.status = 'confirmed' and o.stage = 'on_the_way'
          and o.scheduled_at + make_interval(mins => $1::int, hours => $2::int) <= now()) x
      where not x.aviso or x.tarde and not x.alerta order by x.scheduled_at, x.id limit 200`, [FRANJA_MIN, CAMINO_AVISO_H, CAMINO_ALERTA_H])).rows;
  const B = new (await import("./barrido-uno")).Fallos("encargos.enCamino");
  await B.cada(L, (x) => `op ${x.id}`, async (x) => {
    const d = await porId(x.id);
    if (!d) return;
    if (!x.aviso && (await alNegocio(d, "biz_enc_camino")) !== false) await una(`enc_camino2h:${x.id}`);
    if (x.tarde && !x.alerta) await (await import("./dinero-alertas")).alertar("encargo_stuck", `encargo:${x.id}`, { monto: d.total, negocio: d.biz, ciudad: x.ciudad, detalle: {
      es: `El encargo #${d.numero} de ${d.negocio} sigue «En camino» un día después de su franja. Habla con el negocio: que lo marque «Entregado» o «No se pudo entregar»`,
      en: `${d.negocio}'s special order #${d.numero} is still “On the way” a day after its window. Contact the business: it should be marked “Delivered” or “Could not deliver”` } });
  });
  const C = (await db().query<{ s: string }>(
    `select a.subject_id as s from money_alerts a where a.kind = 'encargo_stuck' and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola', 'resuelta_a_mano')
        and exists (select 1 from operations o where o.id = entero_o_nulo(substr(a.subject_id, 9)) and o.kind in ('order', 'market_order') and o.status <> 'confirmed') order by a.id limit 200`)).rows;
  await B.cada(C, (x) => x.s, async (x) => { await (await import("./dinero-alertas")).cerrarAlertaSola("encargo_stuck", x.s, { es: "Cerrada sola: el encargo ya terminó.", en: "Closed by itself: the special order is finished." }); });
  B.fin();
}
/* Los aceptados con el cobro pendiente, o cuyo proceso murió antes de avisar o de mandar el recibo. */
async function terminarPendientes(): Promise<void> {
  const L = (await qAcceso<{ id: string }>({ sistema: "encargos" },
    `select o.id::text from operation_encargos e join operations o on o.id = e.operation_id
       left join lateral (select p.status as st, p.failure_code as fallo from payments p where p.operation_id = o.id and p.kind = 'full' order by p.id desc limit 1) p on true
      where e.fecha > (now() - interval '30 days')::date and o.confirmed_at < now() - interval '1 minute'
        and (o.status = 'confirmed' and (p.st = 'held' and (o.stage in ('accepted', 'preparing') or o.stage = 'ready' and coalesce(p.fallo, '') <> all($1::text[]))
               or p.st = 'captured' and not exists (select 1 from notif_once n where n.key = 'enc_cobrado:' || o.id)
               or o.confirmed_at > now() - interval '3 days' and not exists (select 1 from notif_once n where n.key = 'enc_ok:' || o.id || ':' || o.user_id))
             or o.status = 'cancelled' and o.cancel_reason = 'tarjeta' and o.cancelled_at > now() - interval '3 days' and not exists (select 1 from notif_once n where n.key = 'enc_tarjeta:' || o.id || ':' || o.user_id)
               and not exists (select 1 from refund_dues d where d.idem_key = 'ccx-' || o.id and d.told_at > '-infinity'))
      order by o.confirmed_at, o.id limit 50`, [[...TARJETA_NO]])).rows;
  const B = new (await import("./barrido-uno")).Fallos("encargos.cobrar");
  await B.cada(L, (x) => `op ${x.id}`, (x) => terminarAceptar(x.id));
  B.fin();
}
export async function barrerEncargos(): Promise<void> {
  const B = new (await import("./barrido-uno")).Fallos("encargos");
  await B.uno("preparar", prepararEncargos); await B.uno("cobrar", terminarPendientes); await B.uno("recordar", recordarEncargos); await B.uno("sinSalir", avisarSinSalir);
  await B.uno("enCamino", avisarEnCamino); await B.uno("noEntregado", async () => (await import("./encargo-no-entregado")).avisarPendientes());
  B.fin();
}
