import "server-only";
import { slugCat } from "./directorio";
import { qAcceso } from "./acceso-db";
import { db } from "./db";
import type { Bi } from "./partes-vivas";

/* 23 dic (Hogar H-1b, P2; decisión DE) · Lo que se le dice al cliente cuando un negocio deja de dar servicio. La regla vive en la base (negocio_se_fue); aquí solo se
   pregunta, y nunca se dice por qué. Vale para todas las categorías.
   - barrerNegociosIdos (lib/barrido.ts): manda UN aviso por persona y negocio, no uno por pedido. En Doctores y en lo reservado (consejería, oración), neutro. La renta que nadie recogió la cierra, justo antes, lib/rentas.ts.
   - franjaSeFue: si la página de algo suyo enseña la franja. negocioIdo: si la página del negocio, que ya no existe para los demás, se lo dice a quien tiene algo vivo.
   - Lo aceptado se cumple: nada de esto cancela, cobra ni devuelve. Si el negocio vuelve, la franja se quita sola.
   Guardián avisoNegocioSeFue; lo que pasa de verdad, pruebas/e2e/negocio-se-fue.cjs. */

export const RUTA: Record<string, string> = { appointment: "/cita", table: "/reserva", order: "/pedido", market_order: "/mercado", hold: "/apartado", party: "/fiesta", trip: "/viaje", night: "/noche", visit: "/vis",
  private_event: "/privado", rental: "/renta", enrollment: "/insc", tickets: "/eventos/orden", plan: "/plan", request: "/pre" };
export const NOMBRE: Record<string, Bi> = { appointment: { es: "Cita", en: "Appointment" }, table: { es: "Reservación", en: "Reservation" }, order: { es: "Pedido", en: "Order" }, market_order: { es: "Pedido del mercado", en: "Market order" },
  hold: { es: "Apartado", en: "Hold" }, party: { es: "Fiesta", en: "Party" }, trip: { es: "Viaje", en: "Trip" }, night: { es: "Tu noche", en: "Your night" }, visit: { es: "Visita", en: "Visit" }, private_event: { es: "Evento privado", en: "Private event" },
  rental: { es: "Renta", en: "Rental" }, enrollment: { es: "Inscripción", en: "Enrollment" }, tickets: { es: "Orden de boletos", en: "Ticket order" }, plan: { es: "Plan", en: "Plan" }, request: { es: "Solicitud", en: "Request" } };

/* Los tipos de operación que tienen su página (los de RUTA, sin la solicitud, que no es una operación). Escritos: así sql9u prepara estas consultas. */
const TIPOS = `'appointment', 'table', 'order', 'market_order', 'hold', 'party', 'trip', 'night', 'visit', 'private_event', 'rental', 'enrollment', 'tickets', 'plan'`;
/* Una operación viva para su cliente. Los boletos, hasta que termina la fecha. La mesa y el viaje los cierra el negocio a mano: pasada su hora (3 horas, como en
   lib/reservas.ts; un día el viaje, que puede ir en camino) ya no cuentan aunque nadie los marcara. La renta que nadie recogió no: esa se cierra sola, con su propio aviso. */
export const VIVA = `o.status in ('pending', 'change_proposed', 'confirmed') and o.kind in (${TIPOS})
  and (o.kind <> 'tickets' or exists (select 1 from event_dates d where d.id = case when o.details->>'event_date_id' ~ '^[0-9]{1,18}$' then (o.details->>'event_date_id')::bigint end and d.status = 'scheduled' and d.ends_at > now()))
  and (o.kind not in ('table', 'trip') or coalesce(o.scheduled_at, now()) > now() - case o.kind when 'table' then interval '3 hours' else interval '24 hours' end)
  and (o.kind <> 'rental' or not exists (select 1 from rentals r where r.operation_id = o.id and r.status = 'held'))`;
/* Una solicitud que ese negocio todavía tenía en sus manos (la urgencia no: dura minutos y se manda a varios). */
const ABIERTA = `r.mode <> 'em' and r.status in ('sent', 'answered') and (r.status = 'sent' or r.valid_until is null or r.valid_until > now()) and t.status in ('sent', 'rng', 'see', 'ten', 'con')`;

/* La franja de la página de algo suyo: el nombre del negocio, si ya se lo había aceptado y lo que de verdad hay de su dinero (con quien la pidió; a quien solo lleva un boleto, nada);
   null = no sale. Es suyo si lo pidió o si lleva uno de sus boletos. */
/* definitivo: cerrado (el título lo dice así); suspendido o con el borrado pedido puede volver. avisa: su hoja de cancelar dice qué pasa con el dinero (la baja de una membresía, no). */
export type FranjaIdo = { definitivo: boolean; avisa: boolean; negocio: string; aceptado: boolean; dinero: { cobrado: number; retenido: number; devuelto: number } | null };
export async function franjaSeFue(persona: string, numero: string): Promise<FranjaIdo | null> {
  const x = (await qAcceso<{ negocio: string; definitivo: boolean; avisa: boolean; aceptado: boolean; pidio: boolean; cobrado: number; retenido: number; devuelto: number }>({ usuario: persona },
    `select b.name as negocio, b.status in ('closed', 'merged') as definitivo, not (o.kind = 'enrollment' and o.status = 'confirmed' and coalesce(o.details->>'k', '') in ('mes', 'semana')) as avisa, o.confirmed_at is not null or o.status = 'confirmed' as aceptado, o.user_id = $2::uuid as pidio, p.cobrado, p.retenido, p.devuelto from operations o join businesses b on b.id = o.business_id
       left join lateral (select coalesce(sum(p.amount_cents - p.refunded_cents) filter (where p.status in ('captured', 'partially_refunded')), 0)::int as cobrado, coalesce(sum(p.amount_cents) filter (where p.status = 'held'), 0)::int as retenido,
         coalesce(sum(p.refunded_cents), 0)::int as devuelto from payments p where p.operation_id = o.id) p on true
      where o.number = $1 and (o.user_id = $2::uuid or (o.kind = 'tickets' and exists (select 1 from tickets k where k.operation_id = o.id and k.holder_user_id = $2::uuid)))
        and ${VIVA} and negocio_se_fue(o.business_id)`, [numero, persona])).rows[0];
  return x ? { negocio: x.negocio, definitivo: x.definitivo, avisa: x.avisa, aceptado: x.aceptado, dinero: x.pidio ? { cobrado: x.cobrado, retenido: x.retenido, devuelto: x.devuelto } : null } : null;
}

/* La página de un negocio que se fue, solo para quien tiene algo vivo con él: su nombre, lo suyo (hasta 10) y su categoría para buscar otro. null = no existe. */
export type NegocioIdo = { nombre: string; categoria: string; cosas: { href: string; l: Bi; numero: string }[] };
export async function negocioIdo(persona: string, negocio: string): Promise<NegocioIdo | null> {
  const L = (await db().query<{ nombre: string; cat: string; kind: string; numero: string }>(
    `with b as materialized (select x.id, x.name, c.name->>'es' as cat from businesses x join categories c on c.id = x.category_id where x.id = $2 and x.status <> 'merged' and negocio_se_fue(x.id))
     select b.name as nombre, b.cat, z.kind, z.numero from b, lateral (
       select o.kind, o.number as numero, coalesce(o.scheduled_at, o.ready_at, o.sent_at) as cuando from operations o where o.user_id = $1::uuid and o.business_id = b.id and ${VIVA} and o.kind in (${TIPOS})
       union all
       select 'request', r.number, r.created_at from service_requests r join request_targets t on t.request_id = r.id and t.business_id = b.id where r.user_id = $1::uuid and ${ABIERTA}) z
      order by z.cuando, z.numero limit 10`, [persona, negocio])).rows;
  if (!L.length) return null;
  return { nombre: L[0]!.nombre, categoria: slugCat(L[0]!.cat), cosas: L.map((x) => ({ href: `${RUTA[x.kind]}/${x.numero}`, l: NOMBRE[x.kind]!, numero: x.numero })) };
}

/* El barrido. Los que se fueron salen de su estado (los últimos 30 días: después de irse no empieza nada nuevo, así que lo vivo ya tuvo su aviso) y de los dueños que
   piden borrar su cuenta; la base decide. Un aviso por persona y negocio: no se repite mientras lo vivo sea de antes del último. Dos pasadas a la vez piden la misma
   marca (notif_once) y sale uno. Justo antes de cada aviso se vuelve a mirar: si el negocio ya volvió, no sale. */
const TANDA = 200;
export async function barrerNegociosIdos(): Promise<{ avisados: number }> {
  const U = await import("./barrido-uno"), B = new U.Fallos("negociosIdos");
  const { avisar } = await import("./avisos");
  let avisados = 0;
  type Fila = { b: string; u: string; nombre: string; neutro: boolean; n: number; kind: string; numero: string; marca: string };
  await U.porTandas<Fila>(B, TANDA, async (vistos) => (await db().query<Fila>(
    `with ido as materialized (
       select b.id from cities c join businesses b on b.city_id = c.id and b.status in ('suspended', 'closed') where coalesce(b.status_at, b.updated_at) > now() - interval '30 days'
       union select m.business_id from users u join business_members m on m.user_id = u.id and m.kind = 'owner' where u.delete_at is not null and u.purged_at is null and u.status <> 'merged'),
     fuera as materialized (select b.id, b.name, b.category_id = 'NEG-SALUD' as neutro from ido i join businesses b on b.id = i.id where b.status <> 'merged' and negocio_se_fue(b.id)),
     cosas as (
       select o.business_id as b, o.user_id as u, o.kind, o.number as numero, o.sent_at as desde, coalesce(o.scheduled_at, o.ready_at, o.sent_at) as cuando,
              f.neutro or coalesce(o.details->>'rubro' = 'salud', false) or coalesce(o.details->>'neutro' = 'true', false) as neutro from fuera f join operations o on o.business_id = f.id where ${VIVA}
       union all
       select t.business_id, r.user_id, 'request', r.number, greatest(r.created_at, t.notified_at), r.created_at, f.neutro from fuera f join request_targets t on t.business_id = f.id join service_requests r on r.id = t.request_id where ${ABIERTA}),
     g as (select b, u, count(*)::int as n, (array_agg(kind order by cuando, numero))[1] as kind, (array_agg(numero order by cuando, numero))[1] as numero, max(desde) as ultima, bool_or(neutro) as neutro from cosas group by b, u)
     select g.b, g.u::text as u, f.name as nombre, g.neutro, g.n, g.kind, g.numero, floor(extract(epoch from g.ultima))::bigint::text as marca
       from g join fuera f on f.id = g.b join users p on p.id = g.u and p.status not in ('deleted', 'merged')
      where not exists (select 1 from business_members m where m.business_id = g.b and m.user_id = g.u and m.status = 'active')
        and not exists (select 1 from notifications a where a.user_id = g.u and a.tpl in ('negocio_se_fue', 'sal_negocio_se_fue') and a.ref_kind = 'business' and a.ref_id = g.b and a.created_at >= g.ultima)
        and not (g.b || ' ' || g.u = any($1::text[]))
      order by g.ultima, g.b, g.u limit ${TANDA}`, [vistos])).rows, (x) => `${x.b} a ${x.u}`, async (x) => {
    if ((await db().query<{ v: boolean }>(`select negocio_se_fue($1::text) as v`, [x.b])).rows[0]?.v !== true) return;
    // Una sola cosa: su página. Varias: la del negocio, que las enseña todas.
    const quedo = await avisar(x.u, x.neutro ? "sal_negocio_se_fue" : "negocio_se_fue", x.neutro ? {} : { negocio: x.nombre }, { href: x.n === 1 ? `${RUTA[x.kind]}/${x.numero}` : `/n/${x.b}`, ref: ["business", x.b], unaVez: `negocio_se_fue:${x.b}:${x.marca}` });
    if (quedo === false) throw new Error("el aviso no quedó (se reintenta en la siguiente corrida)");
    avisados++;
  }, { clave: (x) => `${x.b} ${x.u}` });
  B.fin();
  return { avisados };
}
