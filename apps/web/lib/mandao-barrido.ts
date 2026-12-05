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
  // 4. Las fotos que ningún Mandao tomó.
  await B.uno("fotos", () => purgarFotosSinMandao());
  // 5. Lo programado de una cuenta que se está borrando: no sale ni se cobra.
  await B.uno("deBorrado", () => cancelarDeCuentasEnBorrado());
  B.fin();
}
