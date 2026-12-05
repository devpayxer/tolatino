import "server-only";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { PASOS_CANCELABLES } from "./reparto-comun";
import { moverTramo } from "./reparto-envios";
import { buscarRepartidor } from "./repartidor-ofertas";
import { sinRepartidorDetalle } from "./repartidor-dinero";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 9w-12i4 · Super Admin › el detalle de un envío › «Cancelar» y «Volver a buscar» (plan repartidor-envios-mandao.md §6.5, «Operación en vivo»). Las dos con
   «Transacciones › aprobar», en las ciudades del rol, con su motivo (3 a 200 letras) y su auditoría; lo suyo (su persona o un negocio suyo) lo decide otra
   persona del equipo (esSuPersona / esSuNegocio, antes de escribir).
   · Cancelar: cada tramo en pie pasa a «cancelled» por moverTramo con el papel del equipo (la base decide si el paso existe y exige el motivo; cancelar la ida
     cancela sola la vuelta programada) y se suelta lo retenido con sinRepartidorDetalle, la MISMA función que usa quien cancela un Mandao (cancelarMandao) y el
     barrido. Aquí NUNCA se cobra nada (ni la cancelación con el repartidor en camino): lo hace el equipo, no la persona. Un tramo ya recogido no se cancela
     (después de recoger lo termina soporte). Lo ya CAPTURADO no se devuelve aquí: se cuenta (`capturados`) y se devuelve con «Devolver al cliente» de cada cobro
     (repDevolver → devolverTramo), que ya tiene su motivo, su candado y su auditoría. No hay lógica de dinero nueva.
   · Volver a buscar: un tramo «nadie lo tomó» (no_driver) vuelve a «buscando» (moverTramo, papel del equipo) y se da la primera ronda (buscarRepartidor, la
     función del despacho). Solo si lo retenido sigue en pie: si «nadie lo tomó» ya soltó el dinero del tramo, buscar otra vez dejaría a quien lo tome sin con qué
     pagarle, y volver a retener es de quien paga (pedirlo otra vez); se dice así. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
const ID = /^[0-9]{1,18}$/, NUM = /^[A-Za-z0-9-]{2,24}$/;
const TERMINADO = new Set(["delivered", "returned", "cancelled"]);
/* Los pasos con palabras para el historial (nada interno en la auditoría que lee una persona). */
const PASO_ES: Record<string, string> = { scheduled: "Programado", waiting_counterpart: "Esperando a la otra persona", searching: "Buscando repartidor", offered: "Ofrecido", accepted: "Aceptado", at_pickup: "En la recogida", no_driver: "Nadie lo tomó" };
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
  if (vivos.some((t) => !PASOS_CANCELABLES.has(t.estado))) return no("Ya se recogió: ya no se puede cancelar. Si hay un problema, lo termina soporte.", "It was already picked up: it can no longer be canceled. If there is a problem, support finishes it.");
  // Cada tramo en pie, en orden: la ida primero (cancelarla cancela sola la vuelta programada; se vuelve a mirar el estado de cada uno antes de moverlo).
  let cancelados = 0, falla: Bi | null = null;
  for (const t of vivos) {
    const ahora = (await db().query<{ s: string }>(`select status as s from delivery_legs where id = $1::bigint`, [t.id])).rows[0]?.s;
    if (!ahora || TERMINADO.has(ahora)) continue;
    const r = await moverTramo({ userId: s.id, papel: "admin", staff: s }, t.id, "cancelled", { nota: m });
    if (!r.ok) { falla = r.msg; break; }
    cancelados++;
  }
  // Lo retenido de cada tramo que QUEDÓ cancelado se suelta (nunca el de uno que sigue en pie); la red del barrido, canceladosPorSoltar, lo vuelve a intentar si
  // Stripe no contestó.
  const ids = e.tramos.map((t) => t.id);
  const hoy = (await db().query<{ id: string; s: string }>(`select id::text, status as s from delivery_legs where id = any($1::bigint[]) order by delivery_legs.id`, [ids])).rows;
  let quedan = 0;
  for (const t of hoy) if (t.s === "cancelled") {
    const r = await sinRepartidorDetalle(t.id).catch(() => null);
    quedan += r?.quedan ?? 0;
  }
  const capturados = (await db().query<{ n: number }>(
    `select count(*)::int as n from leg_charges c where c.leg_id = any($1::bigint[]) and c.kind in ('leg', 'tip') and c.status in ('captured', 'partially_refunded') and c.refunded_cents < c.amount_cents`, [ids])).rows[0]?.n ?? 0;
  if (cancelados > 0) await tx((c) => auditar(c, { actor: s.id, action: "reparto.cancelar", targetKind: "operation", targetId: e.op, city: e.ciudad, before: { envio: String(numero), tramos: vivos.map((t) => PASO_ES[t.estado] ?? "—") }, after: { cancelados, capturados, quedan }, reason: m }));
  // Un Mandao: quien lo pidió lo sabe, con el mismo aviso de siempre («mandao_cancelado») y diciendo que no se le cobró nada. Un Envío de negocio: lo ve el negocio en su panel.
  if (cancelados > 0 && !e.negocio) {
    const { avisar } = await import("./avisos");
    await avisar(e.pide, "mandao_cancelado", { numero: String(numero), cargo: { es: "No se te cobró nada: lo canceló el equipo de To’Latino.", en: "You were not charged: the To’Latino team canceled it." } },
      { href: `/mandao?n=${String(numero)}`, unaVez: `mdo-cancel-equipo:${e.op}` }).catch(() => undefined);
  }
  if (falla) return { ok: false, msg: cancelados ? { es: `${falla.es} (se cancelaron ${cancelados} de ${vivos.length} tramos; mira el detalle).`, en: `${falla.en} (${cancelados} of ${vivos.length} legs were canceled; check the detail).` } : falla };
  return { ok: true, cancelados, capturados, quedan };
}

/* «Volver a buscar»: un tramo sin repartidor porque nadie lo tomó. */
export async function volverABuscarEquipo(s: Staff, tramo: string, motivo: string): Promise<{ ok: true; oferta: boolean } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no vuelve a buscar repartidor.", "Your role does not search for a driver again.");
  const m = motivoLimpio(motivo);
  if (m.length < 3 || m.length > 200) return no("Escribe por qué se vuelve a buscar (de 3 a 200 letras).", "Write why the search is restarted (3 to 200 characters).");
  if (!ID.test(String(tramo ?? ""))) return no("Ese viaje no existe.", "That trip does not exist.");
  const l = (await db().query<{ ciudad: string; estado: string; op: string; numero: string; pide: string; negocio: string | null; usuarios: string[] | null; soltado: boolean; vivo: boolean }>(
    `select l.city_id as ciudad, l.status as estado, l.operation_id::text as op, o.number as numero, sh.requested_by::text as pide, sh.business_id as negocio,
            array(select d.user_id::text from delivery_legs x join delivery_drivers d on d.id = x.driver_id and (d.business_id is not null or d.kind = 'independent') where x.operation_id = l.operation_id) as usuarios,
            exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind = 'leg' and c.status in ('released', 'failed')) as soltado,
            exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind = 'leg' and c.status in ('held', 'pending', 'captured', 'partially_refunded', 'refunded')) as vivo
       from delivery_legs l join shipments sh on sh.operation_id = l.operation_id join operations o on o.id = l.operation_id
      where l.id = $1::bigint and ($2::text[] is null or l.city_id = any($2::text[]))`, [tramo, s.cities.length ? s.cities : null])).rows[0];
  if (!l) return no("Ese viaje no existe.", "That trip does not exist.");
  if (await esSuPersona(db(), s.id, l.pide, ...(l.usuarios ?? []))) return no("Ese envío es tuyo (lo pediste o lo llevas): lo decide otra persona del equipo.", "That delivery is yours (you requested it or deliver it): another team member decides it.");
  if (await esSuNegocio(db(), s.id, l.negocio)) return no("Ese envío es de un negocio tuyo: lo decide otra persona del equipo.", "That delivery belongs to a business of yours: another team member decides it.");
  if (l.estado !== "no_driver") return no("Solo se vuelve a buscar un viaje que nadie tomó.", "Only a trip that nobody took is searched again.");
  if (l.soltado && !l.vivo) return no("El dinero de este viaje ya se soltó: sin él, quien lo tome no tendría con qué pagarle. Cancélalo y que se pida otra vez.", "The money for this trip was already released: without it, whoever takes it would have nothing to be paid with. Cancel it and have it ordered again.");
  const r = await moverTramo({ userId: s.id, papel: "admin", staff: s }, String(tramo), "searching", { nota: m });
  if (!r.ok) return r;
  const b = await buscarRepartidor(String(tramo));
  await tx((c) => auditar(c, { actor: s.id, action: "reparto.rebuscar", targetKind: "delivery_leg", targetId: String(tramo), city: l.ciudad, before: { envio: l.numero, paso: "Nadie lo tomó" }, after: { paso: "Buscando repartidor", oferta: b.ok ? !!b.oferta : false }, reason: m }));
  return { ok: true, oferta: b.ok ? !!b.oferta : false };
}
