import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, txAcceso } from "./acceso-db";
import { tx } from "./db";
import { CAPTURA_TERMINAL_SQL } from "./deposito-comun";
import { pasarela } from "./pagos/pasarela";
import { ErrorStripe, stripe } from "./pagos/stripe";
import { PRO_CAMINO_SQL } from "./suscripcion";

/* POR-2 (23 dic, dinero) · Una tarjeta de la que depende algo vivo no se quita. Como Uber y DoorDash (no dejan quitar la única con un pago pendiente) y Amazon (al
   borrar una enseña lo que la usa y pide elegir otra ahí mismo).
     · queDependeDe: la ÚNICA lista de lo que depende de una tarjeta. Lo que se puede cambiar («cambia») y lo que no, que solo termina («espera»).
     · quitarLaTarjeta: en una transacción corta toma las tarjetas de la persona, vuelve a hacer la lista y solo sin nada la marca quitada. Después, Stripe.
     · usarEstaEnSuLugar: cada cosa cambia en SU transacción con su propia función; al final se quita si no quedó nada. No reanuda ni cobra nada.
     · soltarDeLaTarjeta: apagar la renovación de un patrocinio, terminar un «cada semana» o dejar de pagar el Pro de un negocio al que ya no se entra.
   Los que guardan una tarjeta para después la toman con tarjeta-viva › fijarTarjeta (for share): quitar y guardar nunca se cruzan. Toda columna de la base con una
   tarjeta está clasificada en el guardián tarjetaDepende. */
type Bi = { es: string; en: string };
export type TipoDep = "pro" | "plan" | "renta" | "patrocinio" | "patrocinio_evento" | "semana" | "mandao" | "retencion" | "mesa" | "comida" | "cobro";
export type Dep = { tipo: TipoDep; id: string; ref: string; nombre: Bi; detalle: Bi; href: string | null; modo: "cambia" | "espera"; soltar: Bi | null };
const PM = /^pm_[A-Za-z0-9_]{3,200}$/;
const b = (es: string, en: string): Bi => ({ es, en });
const ESPERA_BANCO = b("Hay un cobro en curso o esperando a tu banco: se podrá quitar cuando termine.", "A charge is in progress or waiting for your bank: you can remove the card once it finishes.");
const bi = (x: Bi | null, si: string): Bi => ({ es: x?.es || si, en: x?.en || x?.es || si });
/* ¿Entra a Cobros de ese negocio? Con acceso, lo gestiona en su panel; sin él, aquí mismo lo suelta. */
const ENTRA = (neg: string, uid: string) => `equipo_hoy_puede(${neg}, ${uid}::uuid, '{pay}'::text[])`;
const PIDE_BANCO = (op: string) => `exists (select 1 from payment_actions pa where pa.operation_id = ${op} and pa.status = 'pendiente' and pa.expires_at > now())`;
const EN_CAMINO = (kind: string, id: string) => `exists (select 1 from offsession_charges q where q.kind = '${kind}' and q.ref_id = ${id}::text and q.status = 'pending')`;

export async function queDependeDe(c: PoolClient, uid: string, pm: string): Promise<Dep[]> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: uid });
  const D: Dep[] = [], v = [uid, pm];
  // Pro de un negocio.
  for (const x of (await c.query<{ id: string; n: string; entra: boolean; camino: boolean }>(
    `select s.business_id as id, g.name as n, ${ENTRA("s.business_id", "$1")} as entra, ${PRO_CAMINO_SQL("s.business_id")} as camino
       from subscriptions s join businesses g on g.id = s.business_id where s.payer_user_id = $1::uuid and s.card_pm = $2 and s.status in ('trial', 'active', 'canceling', 'past_due') order by g.name`, v)).rows)
    D.push({ tipo: "pro", id: x.id, ref: x.id, nombre: b(`Pro de ${x.n}`, `${x.n} Pro`), detalle: x.camino ? ESPERA_BANCO : x.entra ? b("Se renueva con esta tarjeta.", "Renews with this card.") : b("Tú lo pagas, pero ya no entras a ese negocio.", "You pay for it, but you no longer have access to that business."),
      href: x.entra ? `/panel/${x.id}/cobros/plan` : null, modo: x.camino ? "espera" : "cambia", soltar: x.entra || x.camino ? null : b("Dejar de pagarlo", "Stop paying for it") });
  // Un plan del Hogar.
  for (const x of (await c.query<{ id: string; num: string; n: Bi; neg: string; camino: boolean }>(
    `select s.id::text, o.number as num, o.details->'svc' as n, g.name as neg, ${EN_CAMINO("plan", "s.id")} or ${PIDE_BANCO("s.operation_id")} as camino
       from plan_subscriptions s join operations o on o.id = s.operation_id join businesses g on g.id = s.business_id where s.user_id = $1::uuid and s.payment_method = $2 and s.status in ('active', 'paused') order by s.id`, v)).rows)
    D.push({ tipo: "plan", id: x.id, ref: x.num, nombre: b(`${bi(x.n, "Tu plan").es} · ${x.neg}`, `${bi(x.n, "Your plan").en} · ${x.neg}`), detalle: x.camino ? ESPERA_BANCO : b("Se cobra cada mes. Desde tu plan también lo puedes cancelar.", "Charged every month. You can also cancel it from your plan."),
      href: `/plan/${x.num}`, modo: x.camino ? "espera" : "cambia", soltar: null });
  // Una renta sin cerrar; la devuelta, mientras su depósito siga retenido.
  for (const x of (await c.query<{ id: string; num: string; n: Bi; st: string; camino: boolean }>(
    `select r.id::text, o.number as num, r.item_name as n, r.status as st, ${EN_CAMINO("renta", "r.id")} or ${PIDE_BANCO("r.operation_id")}
              or exists (select 1 from hold_renewals h join payments p on p.id = h.payment_id where p.operation_id = r.operation_id and h.status = 'pending') as camino
       from rentals r join operations o on o.id = r.operation_id
      where r.user_id = $1::uuid and r.payment_method = $2 and (r.status in ('held', 'out') or (r.status = 'back' and exists (select 1 from payments p where p.operation_id = r.operation_id and p.kind = 'security' and p.status = 'held'))) order by r.id`, v)).rows)
    D.push({ tipo: "renta", id: x.id, ref: x.num, nombre: b(`Renta · ${bi(x.n, x.num).es}`, `Rental · ${bi(x.n, x.num).en}`),
      detalle: x.camino ? ESPERA_BANCO : x.st === "back" ? b("Su depósito sigue retenido en esta tarjeta: se podrá quitar cuando termine.", "Its deposit is still held on this card: you can remove the card once it finishes.") : b("El depósito y la renta van a esta tarjeta.", "The deposit and the rent go to this card."),
      href: `/renta/${x.num}`, modo: x.camino || x.st === "back" ? "espera" : "cambia", soltar: null });
  // Un patrocinio que se renueva solo (del negocio o de un evento).
  for (const x of (await c.query<{ tipo: "patrocinio" | "patrocinio_evento"; id: string; neg: string; n: Bi; entra: boolean; camino: boolean }>(
    `select 'patrocinio' as tipo, s.id::text, s.business_id as neg, jsonb_build_object('es', g.name) as n, ${ENTRA("s.business_id", "$1")} as entra, ${EN_CAMINO("patrocinio_negocio", "s.id")} as camino
       from sponsorships s join businesses g on g.id = s.business_id where s.payer_user_id = $1::uuid and s.card_pm = $2 and s.status in ('activo', 'reservado') and s.auto_renew
     union all
     select 'patrocinio_evento', s.id::text, s.business_id, e.title, ${ENTRA("s.business_id", "$1")}, ${EN_CAMINO("patrocinio_evento", "s.id")}
       from event_sponsorships s join events e on e.id = s.event_id where s.payer_user_id = $1::uuid and s.card_pm = $2 and s.status in ('activo', 'reservado') and s.auto_renew and s.duration <> 'until_event'`, v)).rows)
    D.push({ tipo: x.tipo, id: x.id, ref: x.neg, nombre: b(`Patrocinio · ${bi(x.n, "").es}`, `Sponsorship · ${bi(x.n, "").en}`), detalle: x.camino ? ESPERA_BANCO : b("Se renueva solo con esta tarjeta.", "Renews by itself with this card."),
      href: x.entra && x.tipo === "patrocinio" ? `/panel/${x.neg}/cobros/patrocinio` : null, modo: x.camino ? "espera" : "cambia", soltar: b("Apagar la renovación", "Turn off renewal") });
  // Un Mandao que se repite cada semana.
  for (const x of (await c.query<{ id: string; n: string }>(
    `select r.id::text, s.what as n from mandao_recurrences r join mandao_orders m on m.operation_id = r.source_operation_id join shipments s on s.operation_id = r.source_operation_id
      where r.user_id = $1::uuid and coalesce(r.pm, m.pm) = $2 and r.status in ('active', 'paused') order by r.id`, v)).rows)
    D.push({ tipo: "semana", id: x.id, ref: x.id, nombre: b(`Mandao cada semana · ${x.n}`, `Weekly Mandao · ${x.n}`), detalle: b("El próximo se paga con esta tarjeta.", "The next one is paid with this card."), href: "/mandao", modo: "cambia", soltar: b("Terminar la repetición", "End the repeat") });
  // Un Mandao sin terminar, o cancelado con un tramo todavía por cobrar o soltar. La propina que se da después no cuenta.
  for (const x of (await c.query<{ id: string; num: string }>(
    `select o.id::text, o.number as num from mandao_orders m join operations o on o.id = m.operation_id
      where m.user_id = $1::uuid and m.pm = $2 and (o.status in ('pending', 'confirmed', 'change_proposed')
        or exists (select 1 from leg_charges k join delivery_legs l on l.id = k.leg_id where l.operation_id = o.id and k.status in ('pending', 'held') and not k.after_delivery)) order by o.id`, v)).rows)
    D.push({ tipo: "mandao", id: x.id, ref: x.num, nombre: b(`Mandao ${x.num}`, `Mandao ${x.num}`), detalle: b("Está en curso: se podrá quitar cuando termine.", "It is in progress: you can remove the card once it finishes."), href: "/mandao", modo: "espera", soltar: null });
  // Una retención que se vuelve a hacer con la misma tarjeta (un estimado o «algo más»: estimados › renovarRetenciones).
  for (const x of (await c.query<{ id: string; num: string; neg: string }>(
    `select distinct o.id::text, o.number as num, g.name as neg from payments p join operations o on o.id = p.operation_id join businesses g on g.id = p.business_id
      where p.user_id = $1::uuid and p.payment_method = $2 and p.status = 'held' and p.kind in ('estimate', 'extra') and p.capture_target_cents is null and o.status = 'confirmed' and coalesce(p.failure_code, '') not in ${CAPTURA_TERMINAL_SQL}
        and not exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status in ('done', 'failed'))`, v)).rows)
    D.push({ tipo: "retencion", id: x.id, ref: x.num, nombre: b(`Cita ${x.num} · ${x.neg}`, `Appointment ${x.num} · ${x.neg}`), detalle: b("Hay dinero retenido en esta tarjeta: se podrá quitar cuando termine.", "There is money held on this card: you can remove the card once it finishes."), href: `/cita/${x.num}`, modo: "espera", soltar: null });
  // C-11a · Una tarjeta en garantía de una mesa: solo se cobra si no van; hasta entonces no se puede quitar ni cambiar. Se mira por la cuenta que queda, como la mesa.
  for (const x of (await c.query<{ num: string; n: string }>(
    `select o.number as num, g.name as n from reservation_guarantees m join operations o on o.id = m.operation_id join businesses g on g.id = m.business_id
      where cuenta_que_queda(m.user_id) = cuenta_que_queda($1::uuid) and m.pm = $2 and m.status in ('active', 'due', 'disputed', 'charging') order by m.operation_id`, v)).rows)
    D.push({ tipo: "mesa", id: x.num, ref: x.num, nombre: b(`Tu mesa en ${x.n}`, `Your table at ${x.n}`), detalle: b("Esta tarjeta está en garantía: la puedes quitar cuando pase la reservación.", "This card is a guarantee: you can remove it after the reservation."), href: `/reserva/${x.num}`, modo: "espera", soltar: null });
  // C-10 · Comida por semana: se cobra en cada corte. Una semana ya tomada para cobrar va con esta tarjeta: espera.
  for (const x of (await c.query<{ id: string; n: string; camino: boolean }>(
    `select w.id::text, g.name as n, exists (select 1 from semana_cajas y where y.cliente_id = w.id and ${EN_CAMINO("semana", "y.id")}) as camino from semana_clientes w join businesses g on g.id = w.business_id
      where w.user_id = $1::uuid and w.pm = $2 and w.estado <> 'terminado' order by w.id`, v)).rows)
    D.push({ tipo: "comida", id: x.id, ref: x.id, nombre: b(`Comida por semana · ${x.n}`, `Weekly meals · ${x.n}`), detalle: x.camino ? ESPERA_BANCO : b("Se cobra cada semana con esta tarjeta.", "Charged every week to this card."), href: `/semana/p/${x.id}`, modo: x.camino ? "espera" : "cambia", soltar: x.camino ? null : b("Terminar el plan", "End the plan") });
  // C-8a · Un evento con comida (mismo grupo; su referencia es EP-…): el resto se cobra con esta tarjeta en su fecha.
  for (const x of (await c.query<{ id: string; num: string; n: string; camino: boolean }>(
    `select o.id::text, o.number as num, g.name as n, ${EN_CAMINO("catering", "o.id")} as camino from catering_eventos e join operations o on o.id = e.operation_id join businesses g on g.id = e.business_id
      where o.user_id = $1::uuid and e.pm = $2 and o.status = 'confirmed' and e.resto in ('por_cobrar', 'fallo') and not exists (select 1 from chef_semanas w where w.id = e.semana_id and w.pm = e.pm and w.estado <> 'terminado' and not ${EN_CAMINO("catering", "o.id")}) order by o.id`, v)).rows)
    D.push({ tipo: "comida", id: x.id, ref: x.num, nombre: b(`Evento con comida · ${x.n}`, `Food event · ${x.n}`), detalle: x.camino ? ESPERA_BANCO : b("Lo que falta se cobra con esta tarjeta.", "The balance is charged to this card."), href: null /* su pantalla todavía no existe */, modo: x.camino ? "espera" : "cambia", soltar: null });
  // C-8b · Un chef de cada semana (CS-…): cada visita se cobra con esta tarjeta, las que ya están en la lista incluidas.
  for (const x of (await c.query<{ id: string; n: string }>(`select w.id::text, g.name as n from chef_semanas w join businesses g on g.id = w.business_id where w.user_id = $1::uuid and w.pm = $2 and w.estado <> 'terminado' order by w.id`, v)).rows)
    D.push({ tipo: "comida", id: x.id, ref: `CS-${x.id}`, nombre: b(`Chef cada semana · ${x.n}`, `Weekly chef · ${x.n}`), detalle: b("Cada visita se cobra con esta tarjeta.", "Each visit is charged to this card."), href: null /* su pantalla todavía no existe */, modo: "cambia", soltar: null });
  // Cualquier otro cobro abierto con esta tarjeta (una vez, si nada de lo de arriba ya lo dice).
  if (!D.some((d) => d.modo === "espera") && (await c.query(
    `select 1 where exists (select 1 from offsession_charges q where q.pm = $2 and q.payer_user_id = $1::uuid and q.status = 'pending')
        or exists (select 1 from subscription_charges k where k.pm = $2 and k.payer_user_id = $1::uuid and ${PRO_CAMINO_SQL("k.business_id")} and k.status in ('pending', 'action'))
        or exists (select 1 from payment_actions pa where pa.user_id = $1::uuid and pa.pm = $2 and pa.status = 'pendiente' and pa.expires_at > now())`, v)).rowCount)
    D.push({ tipo: "cobro", id: "cobro", ref: "", nombre: b("Un cobro en curso", "A charge in progress"), detalle: ESPERA_BANCO, href: null, modo: "espera", soltar: null });
  return D;
}

export type QuitarR = { ok: true } | { ok: false; msg: Bi; depende?: Dep[] };
const OTRA_YA_NO = b("La tarjeta que elegiste ya no está guardada: elige otra.", "The card you chose is no longer saved: choose another.");
const NO_EXISTE = b("Esa tarjeta no existe.", "That card does not exist.");
const DEPENDE = b("Esta tarjeta paga algo que sigue en pie. Elige otra en su lugar.", "This card pays for something still active. Choose another one instead.");
const SOLO_ESPERA = b("Todavía hay algo en curso con esta tarjeta. Se podrá quitar cuando termine.", "Something is still in progress with this card. You can remove it once it finishes.");

/* Lo que enseña la hoja «Quitar» al abrirse. */
export async function verLoQueDepende(uid: string, pm: string): Promise<Dep[]> {
  return PM.test(pm) ? txAcceso({ usuario: uid }, (c) => queDependeDe(c, uid, pm)) : [];
}
/* `queda`: la tarjeta elegida en su lugar. Tiene que seguir guardada en esta misma transacción: dos pestañas que cambian A por B y B por A nunca quitan las dos. */
export async function quitarLaTarjeta(uid: string, pm: string, queda: string | null = null): Promise<QuitarR> {
  if (!PM.test(pm)) return { ok: false, msg: NO_EXISTE };
  const r = await tx(async (c): Promise<QuitarR> => {
    await ponerAcceso(c, { usuario: uid });
    // Las de la persona, siempre en el mismo orden: dos pestañas que quitan A y B a la vez no se bloquean entre sí al mover la predeterminada.
    const T = (await c.query<{ id: string; pm: string; sim: boolean }>(`select m.id::text, m.stripe_pm_id as pm, m.simulated as sim from payment_methods m where m.user_id = $1::uuid and m.status = 'active' order by m.id for update`, [uid])).rows, t = T.find((x) => x.pm === pm);
    if (!t) return { ok: false, msg: NO_EXISTE };
    if (queda && !T.some((x) => x.pm === queda)) return { ok: false, msg: OTRA_YA_NO };
    const depende = await queDependeDe(c, uid, pm);
    if (depende.length) return { ok: false, msg: depende.every((d) => d.modo === "espera") ? SOLO_ESPERA : DEPENDE, depende };
    await c.query(`update payment_methods set status = 'removed', is_default = false, detach_due_at = case when $2::boolean then now() + interval '2 minutes' end, detach_tries = 0 where id = $1::bigint`, [t.id, !t.sim && pasarela.modoDe(pm) === "stripe"]);
    await c.query(`update payment_methods set is_default = true where id = (select id from payment_methods where user_id = $1::uuid and status = 'active' order by id desc limit 1)
                     and not exists (select 1 from payment_methods where user_id = $1::uuid and status = 'active' and is_default)`, [uid]);
    return { ok: true };
  });
  // Stripe, después de marcarla. Si no contesta, ya quedó anotado (detach_due_at) y lo reintenta el barrido.
  if (r.ok && pasarela.modoDe(pm) === "stripe") await desligar(pm).catch((e) => console.error("[tarjetas] desligar: lo retoma el barrido", (e as Error)?.name));
  return r;
}

/* Desligar una quitada en Stripe, una a la vez (su fila tomada): si la persona la volvió a guardar mientras tanto, ya no está pendiente y no se toca. */
async function desligar(pm: string): Promise<boolean> {
  return txAcceso({ sistema: "tarjetas" }, async (c) => {
    const t = (await c.query<{ id: string }>(`select id::text from payment_methods where stripe_pm_id = $1 and status = 'removed' and detach_due_at is not null for update skip locked`, [pm])).rows[0];
    if (!t) return true;
    let ok = false;
    try { await stripe("POST", `/v1/payment_methods/${pm}/detach`, {}); ok = true; } catch (e) { ok = e instanceof ErrorStripe && yaDesligada(e); }
    if (ok) await c.query(`update payment_methods set detach_due_at = null where id = $1::bigint`, [t.id]);
    // Cada vez más espaciado (4, 8, 16… minutos, hasta un día).
    else await c.query(`update payment_methods set detach_tries = least(100, detach_tries + 1), detach_due_at = now() + least(interval '1 day', make_interval(mins => (2 ^ least(12, detach_tries + 2))::int)) where id = $1::bigint`, [t.id]);
    return ok;
  });
}
/* Stripe dice que ya no la tiene ningún cliente (o que no existe): eso es lo que se quería. */
const yaDesligada = (e: ErrorStripe) => /resource_missing/.test(String(e.codigo ?? "")) || /not attached to a customer/i.test(e.message);
/* El barrido: las quitadas que Stripe todavía no soltó, en su turno. */
export async function barrerDesligues(): Promise<void> {
  if (pasarela.modo() !== "stripe") return;
  const { cadaUno } = await import("./barrido-uno");
  const L = (await txAcceso({ sistema: "tarjetas" }, (c) => c.query<{ id: string; pm: string }>(`select id::text, stripe_pm_id as pm from payment_methods where detach_due_at <= now() and status = 'removed' order by detach_due_at limit 50`))).rows;
  await cadaUno("tarjetasDesligar", L, (x) => `tarjeta ${x.id}`, async (x) => { await desligar(x.pm); });
}

/* «Usar esta en su lugar». */
export async function usarEstaEnSuLugar(uid: string, de: string, a: string): Promise<QuitarR> {
  if (!PM.test(de) || !PM.test(a) || de === a) return { ok: false, msg: b("Elige otra de tus tarjetas.", "Choose another of your cards.") };
  const deps = await txAcceso({ usuario: uid }, async (c): Promise<Dep[] | null> => {
    const T = (await c.query<{ pm: string; sim: boolean }>(`select stripe_pm_id as pm, simulated as sim from payment_methods where user_id = $1::uuid and stripe_pm_id = any($2::text[]) and status = 'active'`, [uid, [de, a]])).rows;
    // Una simulada nunca paga lo de una cuenta real, ni al revés.
    return T.length === 2 && T[0]!.sim === T[1]!.sim ? queDependeDe(c, uid, de) : null;
  });
  if (!deps) return { ok: false, msg: b("Elige otra de tus tarjetas guardadas.", "Choose another of your saved cards.") };
  let fallo: Bi | null = null;
  for (const d of deps) {
    if (d.modo === "espera") continue;
    const r = await cambiarUna(uid, d, de, a);
    if (!r.ok) fallo ??= r.msg;
  }
  const r = await quitarLaTarjeta(uid, de, a);
  return r.ok || !r.depende ? r : { ...r, msg: fallo ?? (r.depende.every((d) => d.modo === "espera") && deps.some((d) => d.modo === "cambia")
    ? b("Listo: lo demás ya va con la otra tarjeta. Esta se podrá quitar cuando termine lo que sigue en curso.", "Done: everything else now uses the other card. You can remove this one once what is in progress finishes.") : r.msg) };
}
async function cambiarUna(uid: string, d: Dep, de: string, a: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  switch (d.tipo) {
    case "pro": return (await import("./suscripcion")).cambiarTarjetaPro(d.id, uid, de, a);
    case "plan": return (await import("./planes")).planCliente(uid, d.ref, "tarjeta", a, true);
    case "renta": return (await import("./rentas")).rentaCliente(uid, d.ref, "tarjeta", a);
    case "patrocinio": return (await import("./patrocinio")).cambiarTarjetaPatrocinio("negocio", uid, d.id, de, a);
    case "patrocinio_evento": return (await import("./patrocinio")).cambiarTarjetaPatrocinio("evento", uid, d.id, de, a);
    case "semana": return (await import("./mandao-cliente")).cambiarTarjetaSemana(uid, d.id, de, a);
    case "comida": return d.ref.startsWith("CS-") ? (await import("./chef-semana")).tarjetaSemanaChef(uid, d.id, a, de) : d.ref.startsWith("EP-") ? (await import("./catering-cobro")).cambiarTarjetaCatering(uid, d.ref, a, de) : (await import("./semana")).cambiarTarjeta(uid, d.id, a, de);
    default: return { ok: false, msg: SOLO_ESPERA };
  }
}

/* Lo que se puede soltar desde la misma hoja. El servidor vuelve a leer la lista: solo lo que de verdad depende de ESA tarjeta suya. */
export async function soltarDeLaTarjeta(uid: string, pm: string, tipo: string, id: string): Promise<{ ok: true; msg?: Bi } | { ok: false; msg: Bi }> {
  const d = (await verLoQueDepende(uid, pm)).find((x) => x.tipo === tipo && x.id === id && x.soltar);
  if (!d) return { ok: false, msg: b("Eso ya cambió. Vuelve a abrir la hoja.", "That already changed. Open the sheet again.") };
  if (d.tipo === "pro") return (await import("./suscripcion")).soltarPagadorPro(d.id, uid, pm);
  if (d.tipo === "patrocinio") return (await import("./patrocinio")).renovarSolo(d.ref, uid, d.id, false);
  if (d.tipo === "semana") return (await import("./reparto-envios")).cambiarRepeticion(uid, d.id, "ended");
  if (d.tipo === "comida") return (await import("./semana")).terminarPlan(uid, d.id);
  const ev = (await tx((c) => c.query<{ e: string }>(`select event_id::text as e from event_sponsorships where id = $1::bigint and payer_user_id = $2::uuid`, [d.id, uid]))).rows[0]?.e;
  return ev ? (await import("./patrocinio-evento")).renovarSoloEvento(d.ref, ev, uid, d.id, false) : { ok: false, msg: NO_EXISTE };
}
