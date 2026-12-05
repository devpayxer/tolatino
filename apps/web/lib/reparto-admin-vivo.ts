import "server-only";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { PASOS_CANCELABLES, PASOS_EN_CAMINO } from "./reparto-comun";
import { buscarRepartidor, SOLTAR_ESPERA_WEB_MS, soltarTramoConCandado } from "./repartidor-ofertas";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 9w-12i4 · Super Admin › el detalle de un envío › «Cancelar» y «Volver a buscar» (plan repartidor-envios-mandao.md §6.5, «Operación en vivo»). Las dos con
   «Transacciones › aprobar», en las ciudades del rol, con su motivo (3 a 200 letras) y su auditoría; lo suyo (su persona o un negocio suyo) lo decide otra
   persona del equipo (esSuPersona / esSuNegocio, antes de escribir).
   · Cancelar: los tramos en pie pasan a «cancelled» con el papel del equipo y el motivo (tramo_mover: la base decide si el paso existe; cancelar la ida
     cancela sola la vuelta programada) y se suelta lo retenido con sinRepartidorDetalle (con el candado del tramo: soltarTramoConCandado, 9w-12j4), la MISMA función que usa quien cancela un Mandao (cancelarMandao) y el
     barrido. Aquí NUNCA se cobra nada: lo hace el equipo, no la persona. Revisión de Opus (9w-12i4) · (1) Con un repartidor en camino (PASOS_EN_CAMINO) el
     equipo NO cancela: cancelar gratis le quitaría lo de la cancelación (es de quien pide, desde su Mandao; si el problema es el repartidor, «Quitar y
     reasignar»). Un tramo ya recogido tampoco (lo termina soporte). (2) Todo bajo el candado de los tramos del envío y en UNA transacción, con la auditoría
     dentro: un repartidor que acepta mientras tanto espera al candado y encuentra el tramo cancelado (antes: se leía, y entre la lectura y el cambio un
     repartidor podía aceptar y el equipo lo cancelaba gratis con él en camino); o se cancelan todos o ninguno. (3) `capturados` cuenta solo lo cobrado de los
     tramos que ESTA acción canceló (antes contaba el de una ida ya entregada y mandaba a «Devolver al cliente» lo que el repartidor sí se ganó), y el aviso
     de un Mandao con una parte ya cobrada no dice «No se te cobró nada». Lo ya CAPTURADO de un tramo cancelado no se devuelve aquí: se cuenta y se devuelve
     con «Devolver al cliente» de cada cobro (repDevolver → devolverTramo), que ya tiene su motivo, su candado y su auditoría. No hay lógica de dinero nueva.
   · Volver a buscar: un tramo «nadie lo tomó» (no_driver) vuelve a «buscando» con el papel del equipo y se da la primera ronda (buscarRepartidor, la función
     del despacho). Revisión de Opus (9w-12i4) · Solo un tramo SIN cobros de tarjeta (un Envío de negocio): el de un Mandao suelta su dinero solo al quedar
     «nadie lo tomó» (el barrido, en ese mismo minuto, y lo reintenta mientras Stripe no conteste), así que «retenido» en la base no asegura que siga retenido
     en Stripe (una vuelta sin respuesta pudo soltarlo) ni que el barrido no lo esté soltando en ese momento: buscar otra vez dejaría a quien lo tome sin con qué
     pagarle. Volver a retener es de quien paga (pedirlo otra vez); se dice así. Bajo el candado del tramo, en una transacción con su auditoría. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
const ID = /^[0-9]{1,18}$/, NUM = /^[A-Za-z0-9-]{2,24}$/;
const TERMINADO = new Set(["delivered", "returned", "cancelled"]);
/* Los pasos con palabras para el historial (nada interno en la auditoría que lee una persona). */
const PASO_ES: Record<string, string> = { scheduled: "Programado", waiting_counterpart: "Esperando a la otra persona", searching: "Buscando repartidor", offered: "Ofrecido", accepted: "Aceptado", at_pickup: "En la recogida", no_driver: "Nadie lo tomó" };
const EN_CAMINO = no("Un repartidor ya va en camino: el equipo no lo cancela gratis (le quitaría lo de la cancelación). Si quien lo pidió quiere cancelar, lo hace desde su app y la cancelación va entera al repartidor; si el problema es el repartidor, quítalo con «Quitar y reasignar».",
  "A driver is already on the way: the team does not cancel it for free (the driver would lose the cancellation fee). If the requester wants to cancel, they do it from their app and the fee goes entirely to the driver; if the problem is the driver, remove them with “Remove and reassign”.");
const RECOGIDO = no("Ya se recogió: ya no se puede cancelar. Si hay un problema, lo termina soporte.", "It was already picked up: it can no longer be canceled. If there is a problem, support finishes it.");
const CON_TARJETA = no("Este viaje se paga con la tarjeta de quien lo pidió: cuando nadie lo toma, ese dinero se suelta solo, y buscar otra vez dejaría a quien lo tome sin con qué pagarle. Cancélalo, y quien lo pidió puede pedirlo otra vez.",
  "This trip is paid with the requester’s card: when nobody takes it, that money is released on its own, and searching again would leave whoever takes it with nothing to be paid with. Cancel it, and the requester can order it again.");
const motivoLimpio = (m: unknown) => String(m ?? "").replace(/\s+/g, " ").trim();

type Tramo = { id: string; seq: number; estado: string; usuario: string | null };
async function envioDelEquipo(s: Staff, numero: string) {
  const e = (await db().query<{ op: string; ciudad: string; pide: string; negocio: string | null }>(
    `select o.id::text as op, sh.city_id as ciudad, sh.requested_by::text as pide, sh.business_id as negocio
       from shipments sh join operations o on o.id = sh.operation_id where o.number = $1 and ($2::text[] is null or sh.city_id = any($2::text[]))`, [numero, s.cities.length ? s.cities : null])).rows[0];
  if (!e) return null;
  const tramos = (await db().query<Tramo>(
    `select l.id::text, l.seq, l.status as estado, d.user_id::text as usuario from delivery_legs l left join delivery_drivers d on d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent') where l.operation_id = $1::bigint order by l.seq`, [e.op])).rows;
  return { ...e, tramos };
}

export async function cancelarEnvioEquipo(s: Staff, numero: string, motivo: string): Promise<{ ok: true; cancelados: number; capturados: number; quedan: number } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no cancela envíos.", "Your role does not cancel deliveries.");
  const m = motivoLimpio(motivo);
  if (m.length < 3 || m.length > 200) return no("Escribe por qué se cancela (de 3 a 200 letras).", "Write why it is canceled (3 to 200 characters).");
  if (!NUM.test(String(numero ?? ""))) return no("Ese envío ya no está.", "That delivery is no longer there.");
  const e = await envioDelEquipo(s, String(numero));
  if (!e) return no("Ese envío ya no está.", "That delivery is no longer there.");
  if (await esSuPersona(db(), s.id, e.pide, ...e.tramos.map((t) => t.usuario))) return no("Ese envío es tuyo (lo pediste o lo llevas): lo decide otra persona del equipo.", "That delivery is yours (you requested it or deliver it): another team member decides it.");
  if (await esSuNegocio(db(), s.id, e.negocio)) return no("Ese envío es de un negocio tuyo: lo decide otra persona del equipo.", "That delivery belongs to a business of yours: another team member decides it.");
  const vivos = e.tramos.filter((t) => !TERMINADO.has(t.estado));
  if (!vivos.length) return no("Ese envío ya terminó: no hay nada que cancelar.", "That delivery already ended: there is nothing to cancel.");
  if (vivos.some((t) => PASOS_EN_CAMINO.has(t.estado))) return EN_CAMINO;
  if (vivos.some((t) => !PASOS_CANCELABLES.has(t.estado))) return RECOGIDO;
  // Bajo el candado de TODOS los tramos del envío (en orden, como tramo_mover), se vuelve a mirar cada paso y se cancela; la auditoría va en la misma
  // transacción. Un error de la base deshace todo (ninguno queda cancelado a medias).
  let r: { ok: true; ids: string[]; antes: string[] } | { ok: false; msg: Bi };
  try {
    r = await tx(async (c) => {
      const L = (await c.query<{ id: string; s: string }>(`select l.id::text, l.status as s from delivery_legs l where l.operation_id = $1::bigint order by l.id for update`, [e.op])).rows;
      const enPie = L.filter((t) => !TERMINADO.has(t.s));
      if (!enPie.length) return no("Ese envío ya terminó: no hay nada que cancelar.", "That delivery already ended: there is nothing to cancel.");
      if (enPie.some((t) => PASOS_EN_CAMINO.has(t.s))) return EN_CAMINO;
      if (enPie.some((t) => !PASOS_CANCELABLES.has(t.s))) return RECOGIDO;
      for (const t of enPie) {
        // La vuelta programada se cancela sola con la ida (delivery_legs_despues): se vuelve a mirar antes de moverla.
        const ahora = (await c.query<{ s: string }>(`select status as s from delivery_legs where id = $1::bigint`, [t.id])).rows[0]?.s;
        if (!ahora || TERMINADO.has(ahora)) continue;
        await c.query(`select (tramo_mover($1::bigint, 'cancelled', $2::uuid, 'admin', null, $3)).status`, [t.id, s.id, m]);
      }
      const antes = enPie.map((t) => PASO_ES[t.s] ?? "—");
      await auditar(c, { actor: s.id, action: "reparto.cancelar", targetKind: "operation", targetId: e.op, city: e.ciudad, before: { envio: String(numero), tramos: antes }, after: { cancelados: enPie.length }, reason: m });
      return { ok: true as const, ids: enPie.map((t) => t.id), antes };
    });
  } catch (x) {
    console.error(`[reparto] cancelar ${e.op}: ${String((x as Error)?.message ?? x).slice(0, 200)}`);
    return no("No se pudo cancelar: el envío cambió mientras tanto. Míralo otra vez.", "It could not be canceled: the delivery changed in the meantime. Look at it again.");
  }
  if (!r.ok) return r;
  // Lo retenido de cada tramo que ESTA acción canceló se suelta (nunca el de otro); la red del barrido, canceladosPorSoltar, lo vuelve a intentar si Stripe no
  // contestó. 9w-12j4 (revisión de Opus) · Es una petición web: si el barrido está soltando ESE tramo, se espera a lo sumo SOLTAR_ESPERA_WEB_MS (no los 15 s del barrido)
  // y lo que quede lo dice `quedan` (la red lo vuelve a intentar).
  let quedan = 0;
  for (const id of r.ids) {
    const x = await soltarTramoConCandado(id, { esperaMs: SOLTAR_ESPERA_WEB_MS }).catch(() => null);
    quedan += x?.quedan ?? 0;
  }
  // Lo ya cobrado de ESOS tramos (se devuelve con «Devolver al cliente»), y si el envío tiene algo cobrado de un tramo que sí se hizo (la ida entregada).
  const k = (await db().query<{ n: number; otros: number }>(
    `select count(*) filter (where c.leg_id = any($1::bigint[]))::int as n, count(*) filter (where not (c.leg_id = any($1::bigint[])))::int as otros
       from leg_charges c where c.leg_id in (select l.id from delivery_legs l where l.operation_id = $2::bigint) and c.status in ('captured', 'partially_refunded') and c.refunded_cents < c.amount_cents`, [r.ids, e.op])).rows[0];
  const capturados = k?.n ?? 0, yaCobrado = (k?.n ?? 0) + (k?.otros ?? 0) > 0;
  // Un Mandao: quien lo pidió lo sabe, con el mismo aviso de siempre («mandao_cancelado»). Un Envío de negocio: el negocio lo ve en su panel y, desde 9w-12j4, se le avisa (biz_env_cancelado_equipo).
  if (!e.negocio) {
    const { avisar } = await import("./avisos");
    const cargo = yaCobrado
      ? { es: "Lo que faltaba lo canceló el equipo de To’Latino, sin costo: no se te cobra nada más.", en: "The To’Latino team canceled what was left, at no cost: you won’t be charged anything else." }
      : { es: "No se te cobró nada: lo canceló el equipo de To’Latino.", en: "You were not charged: the To’Latino team canceled it." };
    await avisar(e.pide, "mandao_cancelado", { numero: String(numero), cargo }, { href: `/mandao?n=${String(numero)}`, unaVez: `mdo-cancel-equipo:${e.op}` }).catch(() => undefined);
  } else {
    // 9w-12j4 · Un Envío de negocio: el negocio lo sabe (antes solo lo veía si abría su panel). Plantilla ES/EN biz_env_cancelado_equipo (0296), a sus dueños, una vez por
    // envío (unaVez) y respetando lo que el negocio apagó en «Lo que te avisamos». El aviso nunca deshace la cancelación: si falla, queda en el registro del servidor.
    try {
      const { avisarNegocio } = await import("./avisos");
      await avisarNegocio(e.negocio, "biz_env_cancelado_equipo", { numero: String(numero) }, { href: `/panel/${e.negocio}/hoy`, ref: ["leg", r.ids[0]!], unaVez: `env-cancel-equipo:${e.op}` });
    } catch (x) { console.error(`[reparto] cancelar ${e.op}: el aviso al negocio no salió: ${String((x as Error)?.message ?? x).slice(0, 200)}`); }
  }
  return { ok: true, cancelados: r.ids.length, capturados, quedan };
}

/* «Volver a buscar»: un tramo sin repartidor porque nadie lo tomó. */
export async function volverABuscarEquipo(s: Staff, tramo: string, motivo: string): Promise<{ ok: true; oferta: boolean } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no vuelve a buscar repartidor.", "Your role does not search for a driver again.");
  const m = motivoLimpio(motivo);
  if (m.length < 3 || m.length > 200) return no("Escribe por qué se vuelve a buscar (de 3 a 200 letras).", "Write why the search is restarted (3 to 200 characters).");
  if (!ID.test(String(tramo ?? ""))) return no("Ese viaje no existe.", "That trip does not exist.");
  const l = (await db().query<{ ciudad: string; estado: string; op: string; numero: string; pide: string; negocio: string | null; usuarios: string[] | null; conCobros: boolean }>(
    `select l.city_id as ciudad, l.status as estado, l.operation_id::text as op, o.number as numero, sh.requested_by::text as pide, sh.business_id as negocio,
            array(select d.user_id::text from delivery_legs x join delivery_drivers d on d.id = x.driver_id and (d.business_id is not null or d.kind = 'independent') where x.operation_id = l.operation_id) as usuarios,
            exists (select 1 from leg_charges c where c.leg_id = l.id) as "conCobros"
       from delivery_legs l join shipments sh on sh.operation_id = l.operation_id join operations o on o.id = l.operation_id
      where l.id = $1::bigint and ($2::text[] is null or l.city_id = any($2::text[]))`, [tramo, s.cities.length ? s.cities : null])).rows[0];
  if (!l) return no("Ese viaje no existe.", "That trip does not exist.");
  if (await esSuPersona(db(), s.id, l.pide, ...(l.usuarios ?? []))) return no("Ese envío es tuyo (lo pediste o lo llevas): lo decide otra persona del equipo.", "That delivery is yours (you requested it or deliver it): another team member decides it.");
  if (await esSuNegocio(db(), s.id, l.negocio)) return no("Ese envío es de un negocio tuyo: lo decide otra persona del equipo.", "That delivery belongs to a business of yours: another team member decides it.");
  if (l.estado !== "no_driver") return no("Solo se vuelve a buscar un viaje que nadie tomó.", "Only a trip that nobody took is searched again.");
  if (l.conCobros) return CON_TARJETA;
  // Bajo el candado del tramo: se vuelve a mirar el paso y que no tenga cobros, se mueve y se audita en la misma transacción.
  let r: { ok: true } | { ok: false; msg: Bi };
  try {
    r = await tx(async (c) => {
      const x = (await c.query<{ s: string; cobros: boolean }>(`select l.status as s, exists (select 1 from leg_charges k where k.leg_id = l.id) as cobros from delivery_legs l where l.id = $1::bigint for update`, [tramo])).rows[0];
      if (!x || x.s !== "no_driver") return no("Solo se vuelve a buscar un viaje que nadie tomó.", "Only a trip that nobody took is searched again.");
      if (x.cobros) return CON_TARJETA;
      await c.query(`select (tramo_mover($1::bigint, 'searching', $2::uuid, 'admin', null, $3)).status`, [tramo, s.id, m]);
      await auditar(c, { actor: s.id, action: "reparto.rebuscar", targetKind: "delivery_leg", targetId: String(tramo), city: l.ciudad, before: { envio: l.numero, paso: "Nadie lo tomó" }, after: { paso: "Buscando repartidor" }, reason: m });
      return { ok: true as const };
    });
  } catch (x) {
    console.error(`[reparto] volver a buscar ${tramo}: ${String((x as Error)?.message ?? x).slice(0, 200)}`);
    return no("No se pudo volver a buscar: el viaje cambió mientras tanto. Míralo otra vez.", "It could not search again: the trip changed in the meantime. Look at it again.");
  }
  if (!r.ok) return r;
  const b = await buscarRepartidor(String(tramo));
  return { ok: true, oferta: b.ok ? !!b.oferta : false };
}
