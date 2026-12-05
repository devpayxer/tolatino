import "server-only";
import { db } from "./db";
import { borrarConVariantes } from "./fotos-privadas";
import { mediosListos } from "./medios";

/* 9w-12c · Lo que corre el barrido para el Mandao de quien lo pide (lib/barrido.ts, tarea «mandao»; cada paso y cada elemento por su cuenta: barrido-uno).
   1. «Cada semana»: el Mandao de la semana, la víspera (mandao-cliente.ts › pedirCadaSemana), y el que nació sin quedar retenido, otra vez con su llave.
   2. La cancelación a medias: cada cobro de cancelación quieto más de 2 minutos se termina o se suelta (mandao-cliente.ts › terminarCancelacion).
   3. La captura al «Recogí» que no salió (el toque se cortó o lanzó antes): otra vez (capturarAlRecoger). La que Stripe no contestó va por su camino
      (repartidor-dinero.ts › capturasTramoAlLibro, «pagosRepartidor»).
   4. La foto de lo que mandas que ningún Mandao tomó (se subió y no se pidió) sale del almacén a las 24 horas (purgarFotosSinMandao); la que sí, queda
      de su operación y la purga purgarFotosEntrega (repartidor-barrido.ts) a los días de Configuración.
   5. El Mandao programado de una cuenta que se está borrando (revisión de 9w-12e): al llegar su ventana, o vencidos los 30 días, se cancela sin cargo y
      se suelta lo retenido (cancelarDeCuentasEnBorrado). Guardián mandaoDeCuentaEnBorrado (al revés: alreves9w12e).
   3b. (9w-12h1) La vuelta al origen que el toque no alcanzó a retener o a cobrar (cobrarVuelta; guardián vueltaSeCobra, al revés: alreves9w12h1).
   3c. (revisión de 9w-12h1) La vuelta que quedó sin cobrar y sin alerta (la consulta la cerró fallida): su alerta vuelta:<tramo>. Mismo guardián.
   6. (9w-12j1) El dinero que se quedaba quieto (LAUNCH 9w-12h1 y 9w-12i2; guardián mandaoDineroNoSeQueda, al revés: alreves9w12j1):
      a. «vueltas sin ida»: la vuelta (tramo 2) de una ida que lleva 2 minutos en «nadie lo tomó» suelta lo retenido (mandao-cliente.ts › soltarVueltaSinIda).
      b. «verificaciones vencidas»: el cobro que esperaba la verificación del banco y venció hace 2 minutos (mandao-cliente.ts › verificacionVencida: nada
         queda programado ni buscando sin retención).
      c. «retenciones por vencer»: lo retenido de un Mandao que lleva 6 días sin cobrarse (Stripe lo suelta a los 7): una alerta de dinero hold_stuck
         mdo-vence:<cobro> por cobro (una persona decide antes de que venza), que se cierra sola cuando deja de estar retenido.
      d. «pendientes sin intento»: el cobro que nació y nunca llegó a Stripe (el proceso se cortó antes; sin failure_code nadie lo cerraba) se marca a las
         24 horas (corte:sin_respuesta) para que la consulta por su dato (barrerPagos › resolverCobroTramo) lo cierre con lo que diga Stripe.
   Guardián mandaoBarridos (al revés: alreves9w12c). */

/* 9w-12c · La captura del cobro del Mandao al «Recogí» (LAUNCH «Captura del cobro del Mandao al Recogí»; plan §2.4: se retiene al pedir y se cobra al
   recoger). Lo retenido de cada tramo (kind 'leg') se cobra al repartidor del tramo (cobrarTramo: la base exige repartidor; idempotente). La propina
   sigue al «Entregado» (asentarEntrega) y la cancelación o la vuelta tienen su propio cobro. Lo llama repTramoPaso al marcar «Recogí» (app/repartidor/
   acciones.ts) y el barrido para el que quedó sin cobrar. Nunca lanza ni le dice «no» al repartidor que ya recogió: sin respuesta de Stripe queda
   «cobrar:…» para capturasTramoAlLibro; cualquier otro «no» deja su alerta de dinero (una vez por cobro). Devuelve cuántos cobró. */
export async function capturarAlRecoger(tramo: string | number): Promise<number> {
  const t = String(tramo);
  if (!/^\d{1,18}$/.test(t)) return 0;
  const L = (await db().query<{ id: string; drv: string }>(
    `select c.id::text, d.user_id::text as drv from leg_charges c join delivery_legs l on l.id = c.leg_id join shipments s on s.operation_id = l.operation_id
       join delivery_drivers d on d.id = l.driver_id
      where c.leg_id = $1::bigint and c.kind = 'leg' and c.status = 'held' and c.pi is not null and s.service = 'mandao'
        and l.status in ('picked_up', 'at_dropoff', 'returning', 'delivered', 'returned') order by c.id`, [t])).rows;
  if (!L.length) return 0;
  const RD = await import("./repartidor-dinero");
  let n = 0;
  for (const c of L) {
    try {
      const r = await RD.cobrarTramo(c.id, c.drv);
      if (r.ok) { n++; continue; }
      const e = (await db().query<{ st: string; fc: string | null }>(`select status as st, failure_code as fc from leg_charges where id = $1::bigint`, [c.id])).rows[0];
      if (e?.st === "held" && /^cobrar:/.test(e.fc ?? "")) continue;
      await RD.alertarAsiento(t, `cobro-tramo:${c.id}`, `el cobro ${c.id} no se cobró al recoger: ${r.msg.es}`, `charge ${c.id} was not collected at pickup: ${r.msg.en}`);
    } catch (x) {
      await RD.alertarAsiento(t, `cobro-tramo:${c.id}`, String((x as Error)?.message ?? x), String((x as Error)?.message ?? x));
    }
  }
  return n;
}

/* 9w-12h1 · La vuelta al origen se cobra y se paga (plan §3.6 «Ya recogido y no hay quien reciba: … vuelve al origen. El repartidor cobra la ida y la
   vuelta (return_pay); lo paga quien pidió, sin cargo de To'Latino en la vuelta»; §10 #8; auditoría del triángulo 9w-12, caso 12). Como la ida: se
   RETIENE al empezar la vuelta («Nadie recibe», returning) y se COBRA al «Devuelto» (returned, con su foto), al repartidor que la hizo (cobrarTramo); el
   asiento return_pay lo pone la regla única (asentarEntrega → asentarSiToca, guardián asientoUnaRegla). El monto lo pone la base (leg_charges_antes:
   el pago al repartidor de la cotización del tramo, sin cargo de To'Latino). Con la tarjeta del Mandao, fuera de sesión (quien pidió no está en la app),
   con la llave mdo-vuelta:<tramo>: el toque y el barrido son el MISMO cobro. Solo si la ida tiene su cobro (sin el dinero del repartidor no hay vuelta
   que cobrar). Si no se puede cobrar (el banco la rechaza, o pide verificar sin la persona; o la cuenta de quien pidió se está borrando: lo de fuera de
   sesión no se retiene, 9w-12e), el repartidor ya hizo la vuelta: la alerta de dinero vuelta:<tramo> (una vez) para que una persona decida (un ajuste al
   repartidor). Nunca lanza hacia el repartidor ni le dice «no». Guardián vueltaSeCobra; al revés: alreves9w12h1; de punta a punta: din9w12h1. */
export type Vuelta = "retenida" | "cobrada" | "nada" | "no";
const LLAVE_VUELTA = (t: string) => `mdo-vuelta:${t}`;
async function alertaVuelta(t: string, monto: number, ciudad: string | null, por: { es: string; en: string }): Promise<void> {
  await (await import("./dinero-alertas")).alertar("gateway_review", `vuelta:${t}`, { monto, ciudad, detalle: {
    es: `La vuelta al origen del tramo ${t} (${(await import("./dinero-comun")).usd(monto)}) no se pudo cobrar a quien pidió el Mandao: ${por.es}. El repartidor ya la hizo: decide si se le paga con un ajuste.`,
    en: `The return trip of leg ${t} (${(await import("./dinero-comun")).usd(monto)}) could not be charged to whoever ordered the Mandao: ${por.en}. The driver already made it: decide whether to pay them with an adjustment.` } }).catch(() => false);
}
export async function retenerVuelta(tramo: string | number): Promise<Vuelta> {
  const t = String(tramo);
  if (!/^\d{1,18}$/.test(t)) return "nada";
  const x = (await db().query<{ op: string; uid: string; pm: string; cliente: string | null; q: string; ciudad: string; pago: number; borrando: boolean }>(
    `select l.operation_id::text as op, s.requested_by::text as uid, m.pm, m.customer as cliente, l.quote_id::text as q, l.city_id as ciudad, q.driver_pay_cents as pago,
            exists (select 1 from users u where u.id = s.requested_by and u.delete_at is not null) as borrando
       from delivery_legs l join shipments s on s.operation_id = l.operation_id join mandao_orders m on m.operation_id = s.operation_id join delivery_quotes q on q.id = l.quote_id
      where l.id = $1::bigint and s.service = 'mandao' and l.status in ('returning', 'returned')
        and exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind = 'leg' and c.status in ('held', 'captured', 'partially_refunded', 'refunded'))`, [t])).rows[0];
  if (!x) return "nada";
  const ya = (await db().query<{ st: string }>(`select status as st from leg_charges where idem_key = $1`, [`tramo:${LLAVE_VUELTA(t)}`])).rows[0]?.st;
  if (ya && ["captured", "partially_refunded", "refunded"].includes(ya)) return "cobrada";
  if (ya === "held") return "retenida";
  if (ya === "failed" || ya === "released") return "no";
  if (x.borrando) {
    await alertaVuelta(t, x.pago, x.ciudad, { es: "la cuenta de quien lo pidió se está borrando (no se le cobra nada más)", en: "the account that ordered it is being deleted (nothing more is charged)" });
    return "no";
  }
  const RD = await import("./repartidor-dinero");
  const r = await RD.retenerTramo({ tramo: t, clase: "return", quien: x.uid, pm: x.pm, llave: LLAVE_VUELTA(t), cotizacion: x.q, operacion: x.op, cliente: x.cliente, fuera: true });
  if (r.ok && r.estado === "retenido") return "retenida";
  if (r.ok) {
    // Fuera de sesión nadie puede verificar: se suelta (no queda una retención colgada) y una persona decide.
    await RD.soltarCobro(r.cobro);
    await alertaVuelta(t, x.pago, x.ciudad, { es: "el banco pidió verificar el cobro y la persona no estaba en la app", en: "the bank asked to verify the charge and the person was not in the app" });
    return "no";
  }
  // Sin respuesta del banco (o pasada la llave): el cobro sigue pendiente y el barrido lo vuelve a intentar con la MISMA llave (o la consulta lo cierra).
  if ((await db().query<{ st: string }>(`select status as st from leg_charges where idem_key = $1`, [`tramo:${LLAVE_VUELTA(t)}`])).rows[0]?.st === "pending") return "no";
  await alertaVuelta(t, x.pago, x.ciudad, { es: r.msg.es.replace(/\.$/, "").toLowerCase(), en: r.msg.en.replace(/\.$/, "").toLowerCase() });
  return "no";
}
/* Al «Devuelto»: retener (si el toque de «Nadie recibe» no llegó a hacerlo) y cobrar la vuelta al repartidor del tramo. El asiento lo pone quien llama
   (asentarEntrega) o la red del barrido de pagos. Sin respuesta de Stripe queda «cobrar:…» para capturasTramoAlLibro; cualquier otro «no» deja su alerta. */
export async function cobrarVuelta(tramo: string | number): Promise<Vuelta> {
  const t = String(tramo);
  if (!/^\d{1,18}$/.test(t)) return "nada";
  const v = await retenerVuelta(t);
  if (v !== "retenida") return v;
  const c = (await db().query<{ id: string; drv: string; monto: number; uid: string; numero: string }>(
    `select c.id::text, d.user_id::text as drv, c.amount_cents as monto, c.payer_user::text as uid, o.number as numero
       from leg_charges c join delivery_legs l on l.id = c.leg_id join delivery_drivers d on d.id = l.driver_id join operations o on o.id = l.operation_id
      where c.idem_key = $1 and c.status = 'held' and c.pi is not null and l.status = 'returned'`, [`tramo:${LLAVE_VUELTA(t)}`])).rows[0];
  if (!c) return "retenida";
  const RD = await import("./repartidor-dinero");
  const r = await RD.cobrarTramo(c.id, c.drv);
  if (r.ok) {
    const { usd } = await import("./dinero-comun");
    await (await import("./avisos")).avisar(c.uid, "mandao_vuelta", { numero: c.numero, monto: usd(c.monto) }, { href: `/mandao?n=${c.numero}`, unaVez: `mdo-vuelta:${c.id}` }).catch(() => undefined);
    return "cobrada";
  }
  const e = (await db().query<{ st: string; fc: string | null }>(`select status as st, failure_code as fc from leg_charges where id = $1::bigint`, [c.id])).rows[0];
  if (e?.st === "held" && /^cobrar:/.test(e.fc ?? "")) return "retenida";
  await RD.alertarAsiento(t, `cobro-tramo:${c.id}`, `la vuelta (cobro ${c.id}) no se cobró: ${r.msg.es}`, `the return trip (charge ${c.id}) was not collected: ${r.msg.en}`);
  return "no";
}
/* Lo que sigue al «Devuelto» de un Mandao: la vuelta al origen se cobra (cobrarVuelta) y la vuelta del pedido (tramo 2), que la base canceló porque la ida
   no se entregó (0270), suelta lo que tenía retenido (D2: antes quedaba retenido hasta que Stripe lo vencía). Lo llama repTramoPaso; lo que no alcanza a
   hacer lo termina el barrido (barrerMandao «vueltas» y barrerPagos «cancelados»). Nunca lanza. */
export async function trasDevolver(tramo: string | number): Promise<void> {
  const t = String(tramo);
  if (!/^\d{1,18}$/.test(t)) return;
  await cobrarVuelta(t).catch(() => "no");
  const dos = (await db().query<{ id: string }>(
    `select d.id::text from delivery_legs u join delivery_legs d on d.operation_id = u.operation_id and d.seq = 2
      where u.id = $1::bigint and u.seq = 1 and u.status = 'returned' and d.status = 'cancelled'`, [t]).catch(() => ({ rows: [] as { id: string }[] }))).rows[0];
  // 9w-12k1 · Con el candado del tramo (repartidor-ofertas.ts › soltarTramoConCandado: el barrido de pagos «cancelados» puede estar soltándolo a la vez). Lo
  // llama el «Devuelto» del repartidor (una petición web): espera a lo sumo SOLTAR_ESPERA_WEB_MS; lo que no alcance lo suelta el barrido de pagos.
  if (dos) { const O = await import("./repartidor-ofertas"); await O.soltarTramoConCandado(dos.id, { esperaMs: O.SOLTAR_ESPERA_WEB_MS }).catch(() => null); }
}

/* 9w-12c · La foto de lo que mandas que se subió y no la tomó ningún Mandao (/api/mandao/foto la deja con dueña 'mandao' hasta que se pide;
   mandao-cliente.ts › pedirMandao la ata a su operación). A las 24 horas sale del almacén (la fila queda con purged_at). La que un Mandao sí tomó y
   quedó con 'mandao' (de antes de 9w-12c) se ata aquí a su operación. */
export async function purgarFotosSinMandao(): Promise<number> {
  await db().query(
    `update media m set owner_id = (select min(s.operation_id)::text from shipments s where s.photo_media_id = m.id)
      where m.owner_kind = 'delivery' and m.owner_id = 'mandao' and exists (select 1 from shipments s where s.photo_media_id = m.id)`);
  if (!mediosListos()) return 0;
  const U = await import("./barrido-uno"), B = new U.Fallos("fotosSinMandao");
  let n = 0;
  await U.porTandas(B, 200, async (vistos) => (await db().query<{ id: string; url: string; w: number | null; var_widths: number[] | null }>(
    `select m.id::text, m.url, m.w, m.var_widths from media m
      where m.owner_kind = 'delivery' and m.owner_id = 'mandao' and m.private and m.purged_at is null and m.created_at < now() - interval '24 hours'
        and not exists (select 1 from shipments s where s.photo_media_id = m.id) and not (m.id = any($1::uuid[]))
      order by m.created_at, m.id limit 200`, [vistos])).rows, (m) => m.id, async (m) => {
    await borrarConVariantes(m.url, m.w, m.var_widths);
    await db().query(`update media set purged_at = now(), status = 'removed', removed_reason = 'sin_mandao' where id = $1::uuid and purged_at is null and owner_id = 'mandao'`, [m.id]);
    n++;
  });
  B.fin();
  return n;
}

/* Revisión de 9w-12e · Lo programado de una cuenta que pidió borrarse (users.delete_at) no sale: despacho_programados se lo salta (0287) y aquí se cancela
   sin cargo, soltando lo retenido, cuando llega su ventana (la misma antelación del despacho) o cuando vencen los 30 días (la purga espera a que ese
   viaje ya no necesite la dirección: 0286). Antes de la ventana, dentro de los 30 días, no se toca: si la persona cancela el borrado, su Mandao sigue.
   Solo el Mandao: el Envío de un negocio es del negocio. Devuelve cuántos canceló. */
export async function cancelarDeCuentasEnBorrado(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("mandaoDeBorrado");
  const M = await import("./mandao-cliente");
  let n = 0;
  await U.porTandas(B, 200, async (vistos) => (await db().query<{ id: string }>(
    `select s.operation_id::text as id from delivery_legs l join shipments s on s.operation_id = l.operation_id join operations o on o.id = s.operation_id
       join users u on u.id = s.requested_by
      where l.status = 'scheduled' and l.seq = 1 and s.service = 'mandao' and o.status = 'confirmed' and u.delete_at is not null
        and (u.delete_at <= now() or (l.quote_id is not null and s.window_start is not null and s.window_start <= now() + make_interval(mins => cfg_int('despacho_programado_min'))))
        and not (s.operation_id = any($1::bigint[]))
      order by s.operation_id limit 200`, [vistos])).rows, (x) => x.id, async (x) => { if (await M.cancelarPorBorrado(x.id)) n++; });
  B.fin();
  return n;
}

/* 9w-12j1 · (LAUNCH 9w-12h1 (a)) Lo retenido de un Mandao (el viaje, la propina o la vuelta al origen) que lleva 6 días sin cobrarse: Stripe lo suelta
   solo a los 7 y nadie se enteraba (la vuelta al origen que el repartidor no marcó «Devuelto», un programado que no salió…). Una alerta de dinero por
   cobro (hold_stuck mdo-vence:<cobro>) con el tramo y su estado, para que una persona lo cobre o lo suelte a tiempo; se cierra sola cuando el cobro
   deja de estar retenido. Devuelve cuántas alertas nuevas dejó. */
export async function retencionesPorVencer(): Promise<number> {
  const DA = await import("./dinero-alertas"), { usd } = await import("./dinero-comun");
  const L = (await db().query<{ id: string; monto: number; ciudad: string | null; leg: string; estado: string; kind: string; numero: string }>(
    `select c.id::text, c.amount_cents as monto, c.city_id as ciudad, c.leg_id::text as leg, l.status as estado, c.kind, o.number as numero
       from leg_charges c join delivery_legs l on l.id = c.leg_id join shipments s on s.operation_id = l.operation_id join operations o on o.id = s.operation_id
      where c.status = 'held' and c.held_at < now() - interval '6 days' and s.service = 'mandao'
        and not exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'mdo-vence:' || c.id)
      order by c.held_at, c.id limit 200`)).rows;
  const QUE: Record<string, [string, string]> = { leg: ["el viaje", "the trip"], tip: ["la propina", "the tip"], return: ["la vuelta al origen", "the return trip"], cancel: ["la cancelación", "the cancellation"] };
  let n = 0;
  for (const c of L) {
    const q = QUE[c.kind] ?? [c.kind, c.kind];
    if (await DA.alertar("hold_stuck", `mdo-vence:${c.id}`, { monto: c.monto, ciudad: c.ciudad, detalle: {
      es: `Lo retenido de ${q[0]} del Mandao ${c.numero} (cobro ${c.id}, ${usd(c.monto)}) lleva 6 días sin cobrarse y Stripe lo suelta a los 7. El tramo ${c.leg} está en «${c.estado}»: cóbralo o suéltalo antes de que venza.`,
      en: `The hold for ${q[1]} of Mandao ${c.numero} (charge ${c.id}, ${usd(c.monto)}) has gone 6 days without being captured and Stripe releases it at 7. Leg ${c.leg} is «${c.estado}»: capture or release it before it expires.` } }).catch(() => false)) n++;
  }
  // Las que ya no hacen falta (el cobro ya no está retenido: se cobró, se soltó o venció): se cierran solas, con lo que pasó.
  const F = (await db().query<{ sujeto: string; st: string }>(
    `select a.subject_id as sujeto, c.status as st from money_alerts a join leg_charges c on c.id = case when a.subject_id ~ '^mdo-vence:[0-9]{1,18}$' then substr(a.subject_id, 11)::bigint end
      where a.kind = 'hold_stuck' and a.subject_id ~ '^mdo-vence:[0-9]{1,18}$' and c.status <> 'held'
        and not exists (select 1 from money_alert_notes x where x.alert_id = a.id and x.action in ('resuelta_sola', 'resuelta', 'resuelta_a_mano'))
      order by a.id limit 200`)).rows;
  for (const a of F) await DA.cerrarAlertaSola("hold_stuck", a.sujeto, { es: `El cobro ya no está retenido (${a.st}).`, en: `The charge is no longer held (${a.st}).` }).catch(() => false);
  return n;
}

export async function barrerMandao(): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("mandao");
  const M = await import("./mandao-cliente");
  // 1. «Cada semana»: los que tocan (su ventana empieza en 24 horas o menos; next_on en la hora de la ciudad, con un día de margen).
  const S = (await B.uno("semanas", async () => (await db().query<{ id: string }>(
    `select r.id::text from mandao_recurrences r where r.status = 'active' and r.next_on <= (now() at time zone 'America/New_York')::date + 2 order by r.next_on, r.id limit 500`)).rows)) ?? [];
  await B.cada(S, (x) => `semana ${x.id}`, (x) => M.pedirCadaSemana(x.id));
  const SR = (await B.uno("semanasSinRetener", async () => (await db().query<{ op: string }>(
    `select s.operation_id::text as op from shipments s join operations o on o.id = s.operation_id
      where s.recurrence_id is not null and o.status = 'confirmed' and o.confirmed_at < now() - interval '2 minutes' and o.confirmed_at > now() - interval '2 days'
        and exists (select 1 from delivery_legs l where l.operation_id = s.operation_id and l.status = 'scheduled' and l.quote_id is not null
                      and not exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind = 'leg' and c.status in ('held', 'captured', 'partially_refunded', 'refunded')))
      order by o.confirmed_at, s.operation_id limit 200`)).rows)) ?? [];
  await B.cada(SR, (x) => `semana-cobro ${x.op}`, (x) => M.reintentarCadaSemana(x.op));
  // 2. La cancelación a medias: cobros de cancelación vivos (o cobrados con el Mandao sin cancelar) quietos más de 2 minutos.
  const C = (await B.uno("cancelaciones", async () => (await db().query<{ id: string }>(
    `select c.id::text from leg_charges c join delivery_legs l on l.id = c.leg_id join shipments s on s.operation_id = l.operation_id join operations o on o.id = s.operation_id
      where c.kind = 'cancel' and s.service = 'mandao' and c.updated_at < now() - interval '2 minutes'
        and (c.status in ('pending', 'held') or (c.status = 'captured' and o.status = 'confirmed' and l.status not in ('delivered', 'returned', 'cancelled')))
      order by c.updated_at, c.id limit 200`)).rows)) ?? [];
  await B.cada(C, (x) => `cancelación ${x.id}`, (x) => M.terminarCancelacion(x.id));
  // 3. Lo recogido sin cobrar (sin failure_code: lo «sin respuesta» lo reintenta capturasTramoAlLibro).
  const R = (await B.uno("recogidos", async () => (await db().query<{ leg: string }>(
    `select distinct c.leg_id::text as leg from leg_charges c join delivery_legs l on l.id = c.leg_id join shipments s on s.operation_id = l.operation_id
      where c.kind = 'leg' and c.status = 'held' and c.failure_code is null and c.pi is not null and c.updated_at < now() - interval '2 minutes' and s.service = 'mandao'
        and l.status in ('picked_up', 'at_dropoff', 'returning', 'delivered', 'returned') order by 1 limit 200`)).rows)) ?? [];
  await B.cada(R, (x) => `recogido ${x.leg}`, (x) => capturarAlRecoger(x.leg));
  // 3b. (9w-12h1) La vuelta al origen que el toque no alcanzó a retener o a cobrar (quieta más de 2 minutos; las retenciones duran ~7 días): sin su
  // cobro, o pendiente sin respuesta, o retenida con el tramo ya «Devuelto». Lo cobrado, lo fallido y lo soltado ya tienen su camino (o su alerta).
  const V = (await B.uno("vueltas", async () => (await db().query<{ leg: string }>(
    `select l.id::text as leg from delivery_legs l join shipments s on s.operation_id = l.operation_id
      where l.status in ('returning', 'returned') and l.status_at < now() - interval '2 minutes' and l.status_at > now() - interval '6 days' and s.service = 'mandao'
        and exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind = 'leg' and c.status in ('held', 'captured', 'partially_refunded', 'refunded'))
        and not exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind = 'return' and (c.status in ('captured', 'partially_refunded', 'refunded', 'failed', 'released')
                          or (c.status = 'held' and (l.status = 'returning' or c.failure_code is not null))))
      order by l.status_at, l.id limit 200`)).rows)) ?? [];
  await B.cada(V, (x) => `vuelta ${x.leg}`, async (x) => { if ((await cobrarVuelta(x.leg)) === "cobrada") await (await import("./repartidor-dinero")).asentarEntrega(x.leg); });
  // 3c. (revisión de 9w-12h1) La vuelta que quedó SIN cobrar y sin su alerta: el cobro que no tuvo respuesta y la consulta cerró como fallido un día
  // después (resolverCobroTramo: nadie avisaba y el repartidor se quedaba sin su vuelta en silencio), o el corte entre marcarlo y alertar. Una alerta por
  // tramo (vuelta:<tramo>); la captura rechazada ya dejó la suya (cobro-tramo:<cobro>).
  const VS = (await B.uno("vueltas sin alerta", async () => (await db().query<{ leg: string; monto: number; ciudad: string }>(
    `select l.id::text as leg, max(c.amount_cents)::int as monto, l.city_id as ciudad from delivery_legs l join shipments s on s.operation_id = l.operation_id
       join leg_charges c on c.leg_id = l.id and c.kind = 'return' and c.status in ('failed', 'released')
      where l.status in ('returning', 'returned') and l.status_at < now() - interval '2 minutes' and l.status_at > now() - interval '6 days' and s.service = 'mandao'
        and not exists (select 1 from leg_charges v where v.leg_id = l.id and v.kind = 'return' and v.status not in ('failed', 'released'))
        and not exists (select 1 from money_alerts a where a.kind = 'gateway_review' and a.subject_id in ('vuelta:' || l.id, 'cobro-tramo:' || c.id))
      group by l.id, l.city_id, l.status_at order by l.status_at, l.id limit 200`)).rows)) ?? [];
  await B.cada(VS, (x) => `vuelta sin alerta ${x.leg}`, (x) => alertaVuelta(x.leg, x.monto, x.ciudad, { es: "el cobro quedó sin hacerse (el banco no lo dejó pasar o no respondió)", en: "the charge was never made (the bank did not let it through or did not respond)" }));
  // 6a. (9w-12j1) La vuelta retenida de una ida que nadie tomó (2 minutos quieta: tiempo para «Intentar de nuevo» sin perder la retención). Lo marcado
  // y no soltado por un corte (soltar:0, quieto 2 minutos) se vuelve a soltar.
  const VI = (await B.uno("vueltas sin ida", async () => (await db().query<{ op: string }>(
    `select u.operation_id::text as op from delivery_legs u join delivery_legs d on d.operation_id = u.operation_id and d.seq = 2 join shipments s on s.operation_id = u.operation_id
      where u.seq = 1 and u.status = 'no_driver' and u.status_at < now() - interval '2 minutes' and d.status = 'scheduled' and s.service = 'mandao'
        and exists (select 1 from leg_charges c where c.leg_id = d.id and c.kind = 'leg' and not c.after_delivery and (c.status = 'held' or (c.status = 'pending' and c.pi is not null))
                      and (c.failure_code is null or (c.failure_code = 'soltar:0' and c.updated_at < now() - interval '2 minutes')))
      order by u.status_at, u.operation_id limit 200`)).rows)) ?? [];
  await B.cada(VI, (x) => `vuelta sin ida ${x.op}`, (x) => M.soltarVueltaSinIda(x.op));
  // 6b. (9w-12j1) La verificación del banco que nadie terminó (todas las de ese cobro vencieron hace 2 minutos o más).
  const VV = (await B.uno("verificaciones vencidas", async () => (await db().query<{ id: string }>(
    `select c.id::text from leg_charges c join delivery_legs l on l.id = c.leg_id join shipments s on s.operation_id = l.operation_id
      where c.status = 'pending' and c.pi is not null and c.kind in ('leg', 'tip') and not c.after_delivery and s.service = 'mandao'
        and exists (select 1 from payment_actions a where a.base_idem = 'tramo-' || c.id)
        and not exists (select 1 from payment_actions a where a.base_idem = 'tramo-' || c.id and a.expires_at > now() - interval '2 minutes')
      order by c.id limit 200`)).rows)) ?? [];
  await B.cada(VV, (x) => `verificación ${x.id}`, (x) => M.verificacionVencida(x.id));
  // 6c. (9w-12j1) Lo retenido de un Mandao que lleva 6 días sin cobrarse: alerta antes de que Stripe lo venza (a los 7). Y la que ya no hace falta se cierra.
  await B.uno("retenciones por vencer", () => retencionesPorVencer());
  // 6d. (9w-12j1) El cobro que nunca llegó a Stripe (pendiente sin intento ni failure_code): a las 24 horas, a la consulta por su dato.
  await B.uno("pendientes sin intento", async () => (await db().query(
    `update leg_charges set failure_code = 'corte:sin_respuesta'
      where id in (select c.id from leg_charges c join delivery_legs l on l.id = c.leg_id join shipments s on s.operation_id = l.operation_id
                    where c.status = 'pending' and c.pi is null and c.failure_code is null and c.created_at < now() - interval '24 hours' and s.service = 'mandao'
                    order by c.id limit 500)
        and status = 'pending' and pi is null and failure_code is null`)).rowCount ?? 0);
  // 4. Las fotos que ningún Mandao tomó.
  await B.uno("fotos", () => purgarFotosSinMandao());
  // 5. Lo programado de una cuenta que se está borrando: no sale ni se cobra.
  await B.uno("deBorrado", () => cancelarDeCuentasEnBorrado());
  B.fin();
}
