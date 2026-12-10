import "server-only";
import { db, tx } from "./db";

/* 9w-con (W2) · Panel › Envíos y Entrega: lo que las pantallas aprobadas piden al servidor además de lo que ya hay (reparto-envios.ts, envios-buscar.ts,
   repartidor-ofertas.ts › reasignarTramo, repartidor-terminos.ts › proponerTerminos). Sin dinero nuevo: aquí solo se lee y se elige el «qué pasa si no hay
   repartidor» del negocio (delivery_settings.fallback, que el despacho ya lee), y se lee la búsqueda en vivo de un tramo (sin nombres de repartidores). */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });

/* Entrega › «Si no hay repartidor»: lo elegido y si los independientes están encendidos en la ciudad del negocio. NO lee montos de la tarifa (el guardián
   cotizacionManda: lo que cuesta sale de una cotización, nunca de aquí): la pantalla dice que el cargo es el de la tarifa de la ciudad y que solo se cobra si
   alguien lo toma; los números por milla piden una función de lib/reparto-tarifas.ts (queda en el reporte). */
export type SinRepartidor = { fondo: "independent" | "wait"; interruptor: boolean };
export async function sinRepartidorDe(negocio: string): Promise<SinRepartidor | null> {
  const b = (await db().query<{ fondo: string | null; on: boolean }>(
    `select ds.fallback as fondo, flag_en_ciudad('reparto.independientes', b.city_id) as on from businesses b left join delivery_settings ds on ds.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  return b ? { fondo: b.fondo === "independent" ? "independent" : "wait", interruptor: b.on === true } : null;
}

/* Elegir qué pasa si el equipo no puede. Solo «independent» o «wait». «independent» exige el interruptor reparto.independientes de la ciudad (apagado de
   fábrica): sin él se dice y no se guarda (el despacho no ofrecería a nadie y el pedido quedaría esperando sin que el negocio lo sepa). La auditoría va en la
   misma transacción que el cambio. */
export async function ponerSinRepartidor(quien: { userId: string; negocio: string }, fondo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (fondo !== "independent" && fondo !== "wait") return no("Elige una de las dos opciones.", "Choose one of the two options.");
  return tx(async (c) => {
    const b = (await c.query<{ ciudad: string; on: boolean; antes: string | null }>(
      `select b.city_id as ciudad, flag_en_ciudad('reparto.independientes', b.city_id) as on, (select ds.fallback from delivery_settings ds where ds.business_id = b.id) as antes
         from businesses b where b.id = $1 for update of b`, [quien.negocio])).rows[0];
    if (!b) return no("Ese negocio no existe.", "That business doesn't exist.");
    if (fondo === "independent" && !b.on) return no("Los repartidores independientes todavía no están encendidos en tu ciudad.", "Independent drivers are not turned on in your city yet.");
    await c.query(`insert into delivery_settings (business_id, fallback) values ($1, $2) on conflict (business_id) do update set fallback = excluded.fallback`, [quien.negocio, fondo]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'entrega.sin_repartidor', 'business', $2, $3, $4::jsonb, $5::jsonb)`,
      [quien.userId, quien.negocio, b.ciudad, JSON.stringify({ fondo: b.antes ?? "wait" }), JSON.stringify({ fondo })]);
    return { ok: true as const };
  });
}

/* La búsqueda en vivo de un envío del negocio: el tramo que busca, cuántos minutos faltan (los cuenta la base con SU reloj, nunca el del teléfono) y a cuántos
   repartidores se les ofreció. NUNCA quiénes son (privacidad del repartidor: se muestra solo el conteo). Sin búsqueda abierta, null. */
export type BusquedaVivo = { tramo: string; minutosRestan: number; ofrecidos: number; rondas: number };
export async function busquedaVivo(negocio: string, numero: string): Promise<BusquedaVivo | null> {
  if (!/^E-\d{1,12}$/.test(String(numero))) return null;
  const r = (await db().query<{ tramo: string; min: number; ofrecidos: number; rondas: number }>(
    `select l.id::text as tramo, greatest(0, ceil(extract(epoch from (b.deadline_at - now())) / 60))::int as min,
            (select count(distinct t.driver_id)::int from delivery_offer_targets t where t.leg_id = l.id and t.created_at >= b.started_at) as ofrecidos,
            (select count(*)::int from delivery_offers x where x.leg_id = l.id and x.created_at >= b.started_at) as rondas
       from shipments s join operations o on o.id = s.operation_id join delivery_legs l on l.operation_id = s.operation_id
       join delivery_searches b on b.leg_id = l.id and b.ended_at is null
      where o.number = $1 and s.business_id = $2 and l.status in ('searching', 'offered') order by l.seq limit 1`, [numero, negocio])).rows[0];
  return r ? { tramo: r.tramo, minutosRestan: r.min, ofrecidos: r.ofrecidos, rondas: r.rondas } : null;
}
