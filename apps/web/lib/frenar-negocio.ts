import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { SEG_VIVAS } from "./inscripciones";
import type { Staff } from "./admin";
import { quedaDe } from "./cobro-queda";
import { db, tx } from "./db";
import { dicho, dineroCliente, saldar, seDebe } from "./devolucion-sola";
import { OPERACION_DELICADA } from "./delicado-equipo";
import { FRASE_PAGINA, MOTIVO } from "./motivo-seguridad";
import { congelarPagosEvt, previoEvento, SIN_EMPEZAR, tieneSinEmpezar } from "./frenar";
import { CIERRE } from "./partes-cierre";

/* S-46 (24 dic, decisiones IS e IY) · El equipo oculta, suspende o cierra un NEGOCIO por «Seguridad o posible estafa».
   1. frenarNegocio, en la MISMA transacción que cambia su estado y antes de cambiarlo: sus pagos al banco (payout_holds 'seguridad') y los de sus eventos quedan congelados,
      con su caso en la cola. Solo los suelta una decisión del equipo con motivo (lib/frenar.ts › soltarPagosEvt).
   2. terminarFreno, con eso guardado: cada cosa pagada o pedida y no recibida se cancela en su transacción, con los candados de su motor (partes-cierre › CIERRE), y se devuelve
      completa, cargos incluidos. El barrido (barrerFrenados) sigue lo que falte: nada depende de que esta llamada termine.
   · SIN_RECIBIR dice, por tipo, qué cuenta como no recibido. Lo empezado o entregado no se toca: queda en el caso (empezadasDe), para decidir una por una.
   · Un cobro en disputa no se devuelve: lo decide el banco. Las devoluciones van con una llave por cobro y anotarDevolucionPago nunca pasa de lo que queda.
   · Al cliente nunca se le dice por qué. Guardián frenarPorSeguridad; pruebas/e2e/s46-negocio.cjs. */
type Q = Pick<PoolClient, "query">;
const RAZON = "cierre_equipo";
export const MOTIVO_NEUTRO = "Los pagos están en pausa mientras To'Latino revisa la cuenta. Escribe a Soporte si tienes dudas.";
const EN_TIEMPO = `(o.status in ('pending', 'change_proposed') or o.scheduled_at > now())`;
const DISPUTA = `('needs_response', 'under_review', 'lost', 'accepted')`;

/* Qué no se ha recibido, por tipo (sobre o). Los que faltan tienen su camino: tickets (cancelarEvento), plan (planes.ts › cancelarPlanSeguridad) y enrollment
   (inscripciones.ts). El envío que pide el negocio y el Mandao no los vende el negocio. */
const SIN_LLEVAR = `coalesce(o.stage, 'accepted') not in ('on_the_way', 'delivered', 'picked_up') and not exists (select 1 from delivery_codes k where k.operation_id = o.id and k.recogido_at is not null)
  and not exists (select 1 from drive_deliveries d where d.operation_id = o.id and d.status not in ('cancelled', 'quote_rejected'))`;
export const SIN_RECIBIR = `o.status in ('pending', 'change_proposed', 'confirmed') and case o.kind
  when 'order' then ${SIN_LLEVAR}
  when 'market_order' then ${SIN_LLEVAR}
  when 'hold' then coalesce(o.stage, 'accepted') not in ('on_the_way', 'delivered', 'picked_up')
  when 'appointment' then (coalesce(o.status_detail, '') = '' or (o.status_detail = 'road' and coalesce(o.details->>'plan', '') = '')) and ${EN_TIEMPO}
  when 'table' then o.status_detail is distinct from 'seated' and ${EN_TIEMPO}
  when 'night' then coalesce(o.details->>'in_n', '0') = '0' and not (o.details ? 'llego') and (o.status <> 'confirmed' or coalesce(o.scheduled_at > now(), o.night_date >= (now() at time zone (select ci.timezone from cities ci where ci.id = o.city_id))::date))
  when 'party' then ${EN_TIEMPO}
  when 'private_event' then ${EN_TIEMPO}
  when 'trip' then o.status_detail is null and ${EN_TIEMPO} and not exists (select 1 from run_seats s where s.operation_id = o.id and s.status = 'boarded')
  when 'visit' then o.status_detail is null and ${EN_TIEMPO}
  when 'quote' then o.status <> 'confirmed'
  when 'rental' then exists (select 1 from rentals r where r.operation_id = o.id and r.status = 'held' and not exists (select 1 from offsession_charges q where q.kind = 'renta' and q.ref_id = r.id::text and q.status = 'pending'))
  else false end`;
/* De una persona del equipo son las citas que da ella y se pagan solas; la visita de un plan es del plan, y otra persona la puede hacer. */
export const SUYA = `o.kind = 'appointment' and coalesce(o.details->>'plan', '') = ''`;
/* Un anuncio suelto oculto por seguridad (un artículo, un servicio, una renta), con el negocio en marcha: lo pagado que es SOLO de él. Un pedido que lleva otro artículo sigue; un extra sin artículo propio no cuenta. */
const POR_SEG = `i.status = 'hidden' and i.hidden_cause = 'seguridad'`;
const DE_ANUNCIO = `o.kind not in ('tickets', 'plan', 'enrollment') and coalesce(o.details->>'plan', '') = '' and (exists (select 1 from rentals r join items i on i.id = r.item_id where r.operation_id = o.id and ${POR_SEG})
  or (exists (select 1 from operation_lines l join items i on i.id = l.item_id where l.operation_id = o.id and l.status = 'ok' and ${POR_SEG})
      and not exists (select 1 from operation_lines l join items i on i.id = l.item_id where l.operation_id = o.id and l.status = 'ok' and (${POR_SEG}) is not true)))`;
const DEL_ARTICULO = (it: string) => `(exists (select 1 from rentals r where r.operation_id = o.id and r.item_id = ${it}) or exists (select 1 from operation_lines l where l.operation_id = o.id and l.status = 'ok' and l.item_id = ${it}))`;
const FRENADO = `(exists (select 1 from businesses b where b.id = o.business_id and b.status in ('hidden', 'suspended', 'closed') and b.hidden_cause = 'seguridad')
  or (${SUYA} and exists (select 1 from business_members m where m.id = o.member_id and m.hidden_by_admin is not null and m.hidden_cause = 'seguridad'))
  or (${DE_ANUNCIO}))`;

/* Una devolución a un cliente que todavía no terminó: va en camino, o el banco dijo que no y nadie la ha resuelto (ni otra vez, ni por fuera, ni la disputa, ni a mano). De los intentos
   de una misma devolución cuenta solo el último, y una fallida deja de contar cuando el cobro ya volvió entero. */
const raizDev = (r: string) => `split_part(${r}.idem_key, '~fallida-', 1)`;
const SIN_RESOLVER = `r.manual_at is null and r.outside_at is null and r.chargeback_at is null and (r.status = 'pending' or (r.status = 'failed' and p.status in ('captured', 'partially_refunded') and p.refunded_cents < p.amount_cents
  and not exists (select 1 from refunds y where y.retry_of = r.id) and not exists (select 1 from refunds y where y.payment_id = r.payment_id and y.id > r.id and ${raizDev("y")} = ${raizDev("r")})))`;
/* Todo lo de esta operación que tiene que volver ya está anotado, y algo de eso no ha terminado: eso lo cuenta porDevolver. Si queda un centavo sin anotar (y sin disputa), sigue faltando. */
const CON_DEUDA = `exists (select 1 from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and ${SIN_RESOLVER}) and not exists (select 1 from payments p where p.operation_id = o.id and p.status = 'held')
  and not exists (select 1 from payments p where p.operation_id = o.id and p.status in ('captured', 'partially_refunded') and not exists (select 1 from disputes x where x.payment_id = p.id and x.status in ${DISPUTA})
    and p.amount_cents > coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and (r.status in ('pending', 'done') or r.manual_at is not null or r.outside_at is not null or r.chargeback_at is not null or (${SIN_RESOLVER}))), 0))`;
export type PorDevolver = { n: number; centavos: number; fallidas: number; clave: string };
/* Las devoluciones a clientes de este negocio que no han terminado, dentro de la transacción de quien pregunta. La clave cambia si cambia cualquiera de ellas. */
export async function porDevolver(c: PoolClient, negocio: string): Promise<PorDevolver> {
  await ponerAcceso(c, { sistema: "frenar" });
  const r = (await c.query<PorDevolver>(
    `select count(*)::int as n, coalesce(sum(r.amount_cents), 0)::int as centavos, count(*) filter (where r.status = 'failed')::int as fallidas,
            md5(coalesce(string_agg(r.id || ':' || r.status || ':' || r.amount_cents, ',' order by r.id), '')) as clave
       from refunds r join payments p on p.id = r.payment_id where (p.business_id = $1 or exists (select 1 from operations o where o.id = p.operation_id and o.business_id = $1)) and ${SIN_RESOLVER}`, [negocio])).rows[0]!;
  // Lo que se debe (lib/devolucion-sola.ts) y todavía no tiene su devolución anotada, cobro por cobro; lo que se queda el negocio sale del más viejo. Con disputa no cuenta: lo decide el banco.
  const d = (await c.query<{ n: number; centavos: number; clave: string }>(
    `with p0 as (select p.id, o.id as op, sum(d.keep_cents) as keep, greatest(0, cobro_queda(p.id) - coalesce((select sum(f.amount_cents) from refunds f where f.payment_id = p.id and f.status = 'failed' and (f.manual_at is not null or f.outside_at is not null)), 0)) as resto,
         exists (select 1 from disputes x where (x.payment_id = p.id or (x.payment_id is null and x.operation_id = o.id)) and x.status in ${DISPUTA}) or exists (select 1 from refunds r where r.payment_id = p.id and ${SIN_RESOLVER}) as aparte
         from refund_dues d join operations o on o.id = d.operation_id join payments p on p.operation_id = o.id and p.status in ('captured', 'partially_refunded') and (cardinality(d.kinds) = 0 or p.kind = any(d.kinds))
        where o.business_id = $1 and d.status <> 'done' group by p.id, o.id),
       x as (select id, aparte, resto - least(resto, greatest(0, keep - coalesce(sum(resto) over (partition by op order by id rows between unbounded preceding and 1 preceding), 0))) as falta from p0)
     select count(*)::int as n, coalesce(sum(x.falta), 0)::int as centavos, coalesce(string_agg(x.id || ':' || x.falta, ',' order by x.id), '') as clave from x where x.falta > 0 and not x.aparte`, [negocio])).rows[0]!;
  return d.n ? { n: r.n + d.n, centavos: r.centavos + d.centavos, fallidas: r.fallidas, clave: `${r.clave}:${d.clave}` } : r;
}

/* Lo que falta de un negocio con algo frenado: lo que aún no se ha cancelado, y lo cancelado que no ha terminado con su dinero y su aviso. Lo que ya tiene su devolución anotada y no ha salido lo cuenta porDevolver. Dentro de la transacción de quien
   pregunta (soltarPagosEvt). Un cobro en disputa no cuenta: lo decide el banco. */
export async function sinTerminar(c: PoolClient, negocio: string): Promise<number> {
  await ponerAcceso(c, { sistema: "frenar" });
  return (await c.query<{ n: number }>(
    `with b as (select id from businesses where id = $1 and status in ('hidden', 'suspended', 'closed') and hidden_cause = 'seguridad')
     select ((select count(*) from operations o where o.business_id = $1 and o.kind not in ('tickets', 'plan', 'enrollment') and ${SIN_RECIBIR} and ${FRENADO})
           + (select count(*) from operations o where o.kind = 'enrollment' and ${SEG_VIVAS} and exists (select 1 from b))
           + (select count(*) from operations o where o.business_id = $1 and o.kind <> 'tickets' and o.cancel_reason = '${RAZON}' and not (o.details ? 'segAt') and not (${CON_DEUDA}))
           + (select count(*) from plan_subscriptions s where s.business_id = $1 and s.status <> 'cancelled' and exists (select 1 from b))
           + (select count(*) from events e where e.business_id = $1 and exists (select 1 from b) and exists (select 1 from event_dates d where d.event_id = e.id and ${SIN_EMPEZAR}))
           + (select count(*) from operations o join event_dates d on d.id = (o.details->>'event_date_id')::bigint join events e on e.id = d.event_id
               where e.business_id = $1 and d.status = 'cancelled' and (e.hidden_cause = 'seguridad' or exists (select 1 from b)) and o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed' and not (${CON_DEUDA})
                 and exists (select 1 from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status in ('valid', 'used'))
                 and not exists (select 1 from payments p join disputes x on x.payment_id = p.id where p.operation_id = o.id and x.status in ${DISPUTA})))::int as n`, [negocio])).rows[0]!.n;
}
/* Antes de confirmar: a cuántas personas y cuánto (lo cobrado que vuelve y lo retenido que se suelta), y lo empezado que queda para decidir a mano. */
export type PrevioNeg = { personas: number; devuelve: number; suelta: number; empezadas: number; eventos: number };
export async function previoNegocio(s: Staff, negocio: string, miembro: string | null = null): Promise<PrevioNeg | null> {
  const b = (await db().query(`select 1 from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))`, [negocio, s.cities])).rowCount;
  if (!b) return null;
  const x = (await qAcceso<{ uids: string[] | null; devuelve: number; suelta: number; empezadas: number }>({ sistema: "frenar" },
    `with o as (select o.id, o.user_id, o.kind, case o.kind when 'enrollment' then ${SEG_VIVAS} when 'plan' then o.status = 'confirmed' when 'tickets' then false else ${SIN_RECIBIR} end as sin
                  from operations o where o.business_id = $1 and ($2::uuid is null or (o.member_id = $2::uuid and ${SUYA})) and o.status in ('pending', 'change_proposed', 'confirmed')),
          p as (select o.id, p.status, greatest(0, p.amount_cents - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status in ('pending', 'done')), 0))::int as resto
                  from o join payments p on p.operation_id = o.id where o.sin and o.kind <> 'plan' and not exists (select 1 from disputes d where d.payment_id = p.id and d.status in ${DISPUTA}))
     select array_agg(distinct o.user_id::text) filter (where o.sin) as uids,
            coalesce((select sum(resto) from p where p.status in ('captured', 'partially_refunded')), 0)::int as devuelve, coalesce((select sum(resto) from p where p.status = 'held'), 0)::int as suelta,
            count(*) filter (where not o.sin and o.kind <> 'tickets')::int as empezadas from o`, [negocio, miembro])).rows[0]!;
  const r: PrevioNeg = { personas: new Set(x.uids ?? []).size, devuelve: x.devuelve + (miembro ? 0 : await (await import("./planes")).previoPlanesSeguridad(negocio)), suelta: x.suelta, empezadas: x.empezadas, eventos: 0 };
  if (!miembro) for (const e of await eventosDe(negocio)) {
    const v = await previoEvento(s, e);
    if (v) { r.personas += v.personas; r.devuelve += v.centavos; r.empezadas += v.empezadas; r.eventos++; }
  }
  return r;
}
async function eventosDe(negocio: string): Promise<string[]> {
  return (await db().query<{ id: string }>(`select e.id::text from events e where e.business_id = $1 and e.status in ('live', 'paused')
      and exists (select 1 from event_dates d where d.event_id = e.id and d.status = 'scheduled' and d.starts_at > now()) order by e.id limit 200`, [negocio])).rows.map((x) => x.id);
}

/* Dentro de la transacción que lo oculta, con el negocio bloqueado y ANTES de cambiar su estado. */
export async function frenarNegocio(c: PoolClient, x: { negocio: string; ciudad: string; staff: string; motivo: string }): Promise<void> {
  await ponerAcceso(c, { equipo: x.staff });
  await c.query(`insert into payout_holds (business_id, cause, reason, held_by) values ($1, 'seguridad', $2, $3::uuid) on conflict (business_id, cause) where released_at is null do nothing`, [x.negocio, MOTIVO_NEUTRO, x.staff]);
  await congelarPagosEvt(c, x);
}

/* Con el negocio ya frenado: todo lo suyo, hasta donde alcance. Lo que falte lo sigue el barrido. */
export async function terminarFreno(negocio: string): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("frenados");
  const b = (await db().query<{ por: string | null }>(`select status_by::text as por from businesses where id = $1 and status in ('hidden', 'suspended', 'closed') and hidden_cause = 'seguridad'`, [negocio])).rows[0];
  if (!b) return 0;
  let n = 0;
  await B.uno(`stripe ${negocio}`, async () => { await (await import("./pagos-banco")).aplicarPausaEnStripe(negocio); });
  for (const e of await eventosDe(negocio)) await B.uno(`evento ${e}`, async () => {
    if (!b.por || !(await tieneSinEmpezar(e))) return;
    const r = await (await import("./evt-cambios")).cancelarEvento({ tipo: "admin", userId: b.por, cities: [] }, e, "event", null, "admin", "", undefined, true);
    if (r.ok) n++;
  });
  await B.uno(`inscripciones ${negocio}`, async () => {
    const I = await import("./inscripciones");
    if (b.por) n += await tx((c) => I.cortarInscSeguridad(c, negocio, b.por!));
    await I.terminarInscSeguridad(negocio);
  });
  await B.uno(`vacantes ${negocio}`, () => tx((c) => cortarVacantes(c, negocio)).then(avisarCortadas));
  // Los códigos canjeados y sin usar: las monedas vuelven (cup_frenar) y cada persona lo sabe.
  await B.uno(`cupones ${negocio}`, async () => {
    const L = (await tx((c) => c.query<{ persona: string; codigo: string; monedas: number; nombre: string; salud: boolean }>(`select f.persona::text, f.codigo, f.monedas, b.name as nombre, b.category_id = 'NEG-SALUD' as salud from cup_frenar($1) f join businesses b on b.id = $1`, [negocio]))).rows;
    const { avisar } = await import("./avisos");
    for (const x of L) await avisar(x.persona, "seg_monedas", { negocio: x.salud ? { es: "Un negocio", en: "A business" } : x.nombre, codigo: x.codigo, n: x.monedas }, { href: "/comunidad/monedas", ref: ["coupon_expired", x.codigo], unaVez: `seg-cup:${x.codigo}` }).catch((e) => console.error(`[frenar] cupón ${x.codigo}: aviso`, e));
  });
  // Los planes primero: sus visitas que no han salido van con ellos, y lo pagado que no se dio vuelve entero.
  for (const p of (await db().query<{ id: string; numero: string }>(`select s.id::text, o.number as numero from plan_subscriptions s join operations o on o.id = s.operation_id where s.business_id = $1 and s.status <> 'cancelled' order by s.id limit 500`, [negocio])).rows)
    await B.uno(p.numero, async () => { if (await (await import("./planes")).cancelarPlanSeguridad(p.id)) n++; });
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string; numero: string }>(
    `select o.id::text, o.number as numero from operations o where o.business_id = $1 and o.kind <> 'tickets' and ${SIN_RECIBIR} and not (o.id = any($2::bigint[])) order by o.id limit 50`, [negocio, vistos])).rows, (x) => x.numero,
    async (x) => { if (await cortarUna(x.id, b.por)) n++; }, { clave: (x) => x.id, tandas: 20 });
  await B.uno(`pagos en revisión ${negocio}`, async () => (await import("./pago-en-revision")).abrirRevisiones(negocio));
  B.fin();
  return n;
}

/* Las solicitudes de sus vacantes: las cierra lib/jobs.ts (cortarSolicitudes, en la transacción que oculta y después de ocultar; avisarSolicitud, ya guardado). Repetirlo no
   cambia nada. Con `vacante`, solo las de esa. */
type Vacantes = { cortarSolicitudes?: (c: PoolClient, negocio: string, vacante?: string) => Promise<string[]>; avisarSolicitud: (id: string, paso: string) => Promise<unknown> };
export async function cortarVacantes(c: PoolClient, negocio: string, vacante?: string): Promise<string[]> {
  const J: Vacantes = await import("./jobs");
  return J.cortarSolicitudes ? J.cortarSolicitudes(c, negocio, vacante) : [];
}
export async function avisarCortadas(ids: string[]): Promise<void> {
  const J: Vacantes = await import("./jobs");
  for (const id of ids) await J.avisarSolicitud(id, "cut").catch((e) => console.error(`[frenar] solicitud ${id}: aviso`, e));
}

/* S-46 · Una persona del equipo quitada por seguridad: en la transacción que la quita, su cuenta de cobro queda congelada y el caso se abre. El negocio sigue. */
export async function frenarPersona(c: PoolClient, x: { negocio: string; ciudad: string; miembro: string; staff: string }): Promise<void> {
  await ponerAcceso(c, { equipo: x.staff });
  await c.query(`update business_members set pay_frozen_at = now(), pay_frozen_by = $2::uuid where id = $1::uuid and pay_frozen_at is null`, [x.miembro, x.staff]);
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('evtpago', 'business', $1, $1, $2, 'alta')
                 on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [x.negocio, x.ciudad]);
}
export async function terminarFrenoPersona(miembro: string): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("frenados");
  const m = (await db().query<{ biz: string }>(`select business_id as biz from business_members where id = $1::uuid and hidden_by_admin is not null and hidden_cause = 'seguridad'`, [miembro])).rows[0];
  if (!m) return 0;
  let n = 0;
  await B.uno(`stripe ${m.biz}`, async () => { await (await import("./pagos-banco")).aplicarPausaEnStripe(m.biz); });
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string; numero: string }>(
    `select o.id::text, o.number as numero from operations o where o.business_id = $1 and o.member_id = $2::uuid and o.kind = 'appointment' and ${SUYA} and ${SIN_RECIBIR} and not (o.id = any($3::bigint[])) order by o.id limit 50`, [m.biz, miembro, vistos])).rows, (x) => x.numero,
    async (x) => { if (await cortarUna(x.id, null)) n++; }, { clave: (x) => x.id, tandas: 20 });
  await B.uno(`pagos en revisión ${m.biz}`, async () => (await import("./pago-en-revision")).abrirRevisiones(m.biz, miembro));
  B.fin();
  return n;
}
export async function despuesDeFrenarPersona(negocio: string, miembro: string): Promise<void> {
  const x = (await db().query<{ negocio: string; persona: string | null }>(`select b.name as negocio, m.display_name as persona from business_members m join businesses b on b.id = m.business_id where m.id = $1::uuid and b.id = $2`, [miembro, negocio])).rows[0];
  if (x) await (await import("./avisos")).avisarNegocio(negocio, "biz_seg_persona", { negocio: x.negocio, persona: x.persona ?? { es: "Una persona de tu equipo", en: "Someone on your team" }, motivo: punto(MOTIVO.persona) }, { href: `/panel/${negocio}/hoy`, ref: ["business", negocio] }).catch((e) => console.error(`[frenar] ${negocio}: aviso al negocio`, e));
  // Si cobra en su propia cuenta, lo sabe también esa persona.
  const y = (await qAcceso<{ uid: string; negocio: string }>({ sistema: "frenar" }, `select m.user_id::text as uid, b.name as negocio from business_members m join businesses b on b.id = m.business_id join member_payout_accounts a on a.member_id = m.id where m.id = $1::uuid and m.user_id is not null limit 1`, [miembro])).rows[0];
  if (y) await (await import("./avisos")).avisar(y.uid, "seg_persona_pagos", { negocio: y.negocio }, { href: `/cuenta/silla/${miembro}`, ref: ["business", negocio] }).catch((e) => console.error(`[frenar] ${miembro}: aviso a la persona`, e));
  await terminarFrenoPersona(miembro).catch((e) => console.error(`[frenar] ${miembro}: lo sigue el barrido`, String((e as Error)?.message ?? e).slice(0, 300)));
}
const punto = (m: { es: string; en: string }) => ({ es: `${m.es}.`, en: `${m.en}.` });

/* Una operación: se cancela con los candados de su motor y, ya bloqueada, se vuelve a mirar (si llegó a recibirse, no se toca). Después, su dinero. */
export async function cortarUna(id: string, por: string | null): Promise<boolean> {
  const hecho = await tx(async (c) => {
    const o0 = await leer(c, id), M = o0 && CIERRE[o0.kind];
    if (!o0 || (!M && o0.kind !== "rental")) return null;
    await M?.candado?.(c, o0);
    await ponerAcceso(c, { sistema: "cobros" });
    await c.query(`select 1 from payments where operation_id = $1::bigint order by payments.id for update`, [id]);
    await c.query(`select 1 from operations where id = $1::bigint for update`, [id]);
    const o = (await c.query<{ ok: boolean }>(`select ${SIN_RECIBIR} and ${FRENADO} as ok from operations o where o.id = $1::bigint`, [id])).rows[0]?.ok ? await leer(c, id) : null;
    if (!o) return null;
    if (o.kind === "rental") {
      const r = (await c.query<{ item: string }>(`update rentals set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system', updated_at = now() where operation_id = $1::bigint and status = 'held' returning item_id::text as item`, [id])).rows[0];
      if (!r) return null;
      await c.query(`update items set stock_left = stock_left + 1, updated_at = now() where id = $1::bigint and stock_mode = 'qty'`, [r.item]);
    } else if (o.kind === "hold") await soltarApartado(c, o);
    else await M?.suelta?.(c, o);
    await c.query(`update operations set status = 'cancelled', status_detail = null, cancelled_by = 'system', cancelled_at = now(), cancel_reason = $2, respond_by = null, details = coalesce(details, '{}'::jsonb) || (select case when b.status in ('hidden', 'suspended', 'closed') and b.hidden_cause is not distinct from 'seguridad' then '{}'::jsonb when operations.kind = 'appointment' and m.id is not null then '{"segPer": true}'::jsonb else '{"segAnuncio": true}'::jsonb end from businesses b left join business_members m on m.id = operations.member_id and m.hidden_by_admin is not null and m.hidden_cause = 'seguridad' where b.id = operations.business_id), updated_at = now() where id = $1::bigint and status = $3`, [id, RAZON, o.st]);
    await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [id]);
    await c.query(`update written_totals set status = 'expired' where operation_id = $1::bigint and status = 'sent'`, [id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'cancelled', 'system', $2::jsonb)`, [id, JSON.stringify({ es: "La canceló To'Latino", en: "Cancelled by To'Latino" })]);
    await seDebe(c, deudaDe(id)); // todo lo pagado o retenido vuelve: queda escrito aquí mismo
    return o;
  });
  if (!hecho) return false;
  await cerrarDinero(id).catch((e) => console.error(`[frenar] ${hecho.numero}: su dinero lo sigue el barrido`, String((e as Error)?.message ?? e).slice(0, 200)));
  await CIERRE[hecho.kind]?.despues?.(hecho)?.catch?.((e: unknown) => console.error(`[frenar] ${hecho.numero}: después de cancelar`, e));
  return true;
}
type Op = { id: string; numero: string; kind: string; biz: string; uid: string; st: string; det: Record<string, unknown>; ymd: string | null };
const leer = async (c: Q, id: string) => (await c.query<Op>(
  `select o.id::text, o.number as numero, o.kind, o.business_id as biz, o.user_id::text as uid, o.status as st, coalesce(o.details, '{}'::jsonb) as det, (o.scheduled_at at time zone ci.timezone)::date::text as ymd
     from operations o left join cities ci on ci.id = o.city_id where o.id = $1::bigint`, [id])).rows[0] ?? null;
/* El apartado: sin aceptar, como siempre; aceptado o a plazos, las unidades vuelven al estante y el plan se cancela sin cargo. */
async function soltarApartado(c: PoolClient, o: Op): Promise<void> {
  if (o.st !== "confirmed") { await CIERRE.hold!.suelta!(c, o); return; }
  const encargo = !!(await c.query(`select 1 from operation_encargos where operation_id = $1::bigint`, [o.id])).rowCount;
  await c.query(`update layaway_plans set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', updated_at = now() where operation_id = $1::bigint and status in ('pending', 'active', 'late', 'paid')`, [o.id]);
  if (encargo) return; // un encargo no tomó existencias
  await c.query(`update item_variants vv set stock_left = least(9999, vv.stock_left + l.qty), updated_at = now() from operation_lines l where l.operation_id = $1::bigint and l.variant_id = vv.id and l.status = 'ok'`, [o.id]);
  await c.query(`update items i set stock_left = i.stock_left + l.qty, updated_at = now() from operation_lines l where l.operation_id = $1::bigint and l.item_id = i.id and l.status = 'ok' and l.variant_id is null and i.stock_mode = 'qty'`, [o.id]);
}

/* El dinero de una cancelada es una deuda (lib/devolucion-sola.ts): se escribe en la transacción que cancela; saldar suelta lo retenido, o devuelve lo que Stripe ya hubiera cobrado, y lo cobrado vuelve
   entero, salvo lo que está en disputa. Después el aviso, una vez, y solo entonces se marca terminada (segAt). Repetirlo no cambia nada: una llave por cobro, la de la deuda. */
const llaveOp = (op: string) => `seg-op-${op}`, llave = (op: string, pid: string) => `${llaveOp(op)}-p${pid}`, INTENTOS = 3, VUELTAS_AVISO = 60;
const deudaDe = (op: string) => ({ opId: op, idem: llaveOp(op), motivo: { es: "La canceló To'Latino", en: "Cancelled by To'Latino" }, por: "policy" as const, actorId: null });
const fallos = async (pid: string, k: string) => (await qAcceso<{ n: number; hace: number | null }>({ sistema: "cobros" },
  `select count(*)::int as n, (extract(epoch from now() - max(r.created_at)) / 60)::float8 as hace from refunds r where r.payment_id = $1::bigint and r.status = 'failed' and split_part(r.idem_key, '~fallida-', 1) = $2`, [pid, k])).rows[0]!;
const sinMasIntentos = async (pid: string, k: string) => { const f = await fallos(pid, k); return f.n >= INTENTOS || (f.n > 0 && (f.hace ?? 0) < 60); };
const salio = async (pid: string, k: string) => !!(await qAcceso({ sistema: "cobros" }, `select 1 from refunds r where r.payment_id = $1::bigint and r.status = 'done' and split_part(r.idem_key, '~fallida-', 1) = $2 limit 1`, [pid, k])).rowCount;
const enCaminoDev = async (pid: string) => !!(await qAcceso({ sistema: "cobros" }, `select 1 from refunds r where r.payment_id = $1::bigint and r.status = 'pending' limit 1`, [pid])).rowCount;
/* La devolución de la visita de un plan (lib/planes.ts), con la misma regla: 'espera' = va en camino o le toca otro intento más tarde; 'repite' = se pide otra vez ahora; 'fin' = salió, o ya no se insiste. */
export async function pasoDevolucion(pid: string, k: string): Promise<"espera" | "repite" | "fin"> {
  if (await enCaminoDev(pid)) return "espera";
  if (await salio(pid, k)) return "fin";
  const f = await fallos(pid, k);
  return f.n === 0 || f.n >= INTENTOS ? "fin" : (await sinMasIntentos(pid, k)) ? "espera" : "repite";
}
export async function cerrarDinero(id: string): Promise<boolean> {
  const cob = await import("./cobros"), k = (pid: string) => llave(id, pid);
  type P = { id: string; kind: string; st: string; falta: number; disputa: boolean; duda: boolean };
  const pagos = async () => (await qAcceso<P>({ sistema: "cobros" },
    `select p.id::text, p.kind, p.status as st, greatest(0, cobro_queda(p.id) - coalesce((select sum(f.amount_cents) from refunds f where f.payment_id = p.id and f.status = 'failed' and (f.manual_at is not null or f.outside_at is not null)), 0))::int as falta /* lo que el equipo resolvió por fuera ya no falta */, cobro_en_duda(p.id) is not null as duda,
            exists (select 1 from disputes d where d.payment_id = p.id and d.status in ${DISPUTA}) as disputa from payments p where p.operation_id = $1::bigint and p.amount_cents > 0 order by p.id`, [id])).rows;
  // Una cancelada antes de que existiera la deuda la escribe aquí; con la suya, no pasa nada. Lo que ya volvió o va en camino se descuenta.
  await tx(async (c) => { await ponerAcceso(c, { sistema: "cobros" }); await seDebe(c, deudaDe(id)); });
  let L = await saldar(llaveOp(id));
  // La que Stripe rechazó ya tiene su alerta para el equipo de dinero; aquí se vuelve a pedir, con la llave de su deuda, hasta tres veces y con una hora entre una y otra.
  let otra = false;
  for (const p of await pagos()) {
    if (!["captured", "partially_refunded"].includes(p.st) || p.disputa || p.duda || p.falta <= 0 || (await pasoDevolucion(p.id, k(p.id))) !== "repite") continue;
    const a = await tx(async (c) => {
      await ponerAcceso(c, { sistema: "cobros" });
      await c.query(`select 1 from payments where id = $1::bigint for update`, [p.id]);
      const q = await quedaDe(c, p.id); // con el cobro tomado: lo que queda ahora
      const fuera = (await c.query<{ n: number }>(`select coalesce(sum(f.amount_cents), 0)::int as n from refunds f where f.payment_id = $1::bigint and f.status = 'failed' and (f.manual_at is not null or f.outside_at is not null)`, [p.id])).rows[0]!.n;
      const falta = q.queda - fuera; // lo resuelto por fuera ya lo tiene
      return q.duda || falta <= 0 ? null : cob.anotarDevolucionPago(c, { paymentId: p.id, centavos: falta, por: "policy", actorId: null, motivo: "La canceló To'Latino", idem: k(p.id), nadieMira: true });
    });
    if (!a) continue;
    if (!a.ok) throw new Error(`la devolución no se pudo anotar: ${a.msg.es}`);
    otra = true;
    await cob.ejecutarDevolucionPago(a.id, { nadieMira: true }).catch((e) => console.error(`[frenar] cobro ${p.id}: la devolución la retoma el barrido`, e));
  }
  if (otra) L = await saldar(llaveOp(id));
  if ((await pagos()).some((p) => p.st === "held" && ["full", "deposit"].includes(p.kind))) throw new Error("la retención no se soltó"); // el banco no contestó: la vuelta siguiente
  const x = (await db().query<{ numero: string; kind: string; uid: string; biz: string; city: string; negocio: string; neutro: boolean; per: boolean; anuncio: boolean; vueltas: number }>(
    `select o.number as numero, o.kind, o.user_id::text as uid, o.business_id as biz, o.city_id as city, b.name as negocio, b.category_id = 'NEG-SALUD' or coalesce(o.details->>'rubro' = 'salud', false) or coalesce(o.details->>'neutro' = 'true', false) as neutro, coalesce((o.details->>'segPer')::boolean, false) as per, coalesce((o.details->>'segAnuncio')::boolean, false) as anuncio, coalesce((o.details->>'segN')::int, 0) as vueltas
       from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint and o.cancel_reason = $2`, [id, RAZON])).rows[0];
  if (!x) return false;
  const { avisar } = await import("./avisos"), { RUTA, NOMBRE } = await import("./negocio-se-fue");
  const q = await avisar(x.uid, x.neutro ? "sal_seg_cx" : x.per ? "seg_cx_persona" : x.anuncio ? "seg_cx_anuncio" : "seg_cx", x.neutro ? {} : { negocio: x.negocio, cosa: NOMBRE[x.kind] ?? { es: "Solicitud", en: "Request" }, numero: x.numero, dinero: dineroCliente(L) },
    { href: RUTA[x.kind] ? `${RUTA[x.kind]}/${x.numero}` : "/cuenta", ref: [x.kind, x.numero], unaVez: `seg:${id}` });
  if (q === false && x.vueltas < VUELTAS_AVISO) throw new Error("el aviso no quedó"); // pasado el tope (una cuenta que ya no existe), no se insiste
  await dicho(llaveOp(id));
  // Con algo todavía retenido, en camino, o con una devolución que se puede volver a intentar, no está terminada: el barrido la vuelve a mirar. Lo que quede después lo sigue la deuda, con su alerta.
  for (const p of await pagos()) {
    if (p.st === "held" || (await enCaminoDev(p.id))) return false;
    if (!["captured", "partially_refunded"].includes(p.st) || p.disputa || p.falta <= 0 || (await fallos(p.id, k(p.id))).n >= INTENTOS) continue;
    if (!(await salio(p.id, k(p.id)))) return false;
  }
  return !!(await db().query(`update operations set details = details || jsonb_build_object('segAt', now()), updated_at = now() where id = $1::bigint and not (details ? 'segAt')`, [id])).rowCount;
}

/* Un anuncio suelto oculto por seguridad (también el que se confirma como estafa en su caso de ayuda): quien pidió verlo, o habló por esa visita, lee una vez que ya no está y que
   no envíe dinero por fuera; lo pagado en la app que es solo de él se cancela y vuelve, con la regla de SIN_RECIBIR. Repetirlo no cambia nada. */
export async function terminarFrenoAnuncio(item: string): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("frenados");
  const i = (await db().query<{ biz: string; es: string; en: string }>(`select i.business_id as biz, i.name->>'es' as es, coalesce(nullif(i.name->>'en', ''), i.name->>'es') as en from items i where i.id = $1::bigint and ${POR_SEG}`, [item])).rows[0];
  if (!i) return 0;
  let n = 0;
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string; numero: string }>(
    `select o.id::text, o.number as numero from operations o where o.business_id = $1 and o.kind not in ('tickets', 'plan', 'enrollment') and o.status in ('pending', 'change_proposed', 'confirmed') and ${SIN_RECIBIR} and ${DE_ANUNCIO}
        and ${DEL_ARTICULO('$2::bigint')} and not (o.id = any($3::bigint[])) order by o.id limit 50`, [i.biz, item, vistos])).rows, (x) => x.numero,
    async (x) => { if (await cortarUna(x.id, null)) n++; }, { clave: (x) => x.id, tandas: 20 });
  // Lo pagado por él que ya había empezado no se toca: lo mira el equipo de dinero, una alerta por operación.
  await B.cada((await qAcceso<{ id: string; numero: string; city: string; negocio: string; monto: number }>({ sistema: "frenar" },
    `select o.id::text, case when ${OPERACION_DELICADA("o")} then 'cobro ' || max(p.id)::text else o.number end as numero, o.city_id as city, b.name as negocio, sum(p.amount_cents - p.refunded_cents)::int as monto from operations o join businesses b on b.id = o.business_id join payments p on p.operation_id = o.id and p.status in ('held', 'captured', 'partially_refunded')
      where o.business_id = $1 and o.kind not in ('tickets', 'plan', 'enrollment') and o.status in ('confirmed', 'change_proposed') and not coalesce((${SIN_RECIBIR}), false) and ${DEL_ARTICULO('$2::bigint')} and ${DE_ANUNCIO}
        and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'seg-anuncio-op:' || o.id) group by o.id, b.name having sum(p.amount_cents - p.refunded_cents) > 0 order by o.id limit 200`, [i.biz, item])).rows, (x) => x.numero,
    (x) => import("./dinero-alertas").then((A) => A.alertar("refund_stuck", `seg-anuncio-op:${x.id}`, { monto: x.monto, negocio: i.biz, ciudad: x.city, detalle: {
      es: `«${i.es}» de ${x.negocio} se ocultó por seguridad y ${x.numero} ya había empezado. Decide si se devuelve, en Transacciones.`, en: `“${i.en}” at ${x.negocio} was hidden for safety and ${x.numero.replace(/^cobro /, "payment ")} had already started. Decide whether to refund it, in Transactions.` } })));
  const { avisar } = await import("./avisos");
  await U.porTandas(B, 200, async (vistos) => (await db().query<{ uid: string; numero: string }>(
    `select distinct on (o.user_id) o.user_id::text as uid, o.number as numero from operations o where o.business_id = $1 and o.kind = 'visit' and entero_o_nulo(o.details->>'item_id') = $2::bigint and o.sent_at > now() - interval '180 days'
        and not (o.user_id = any($3::uuid[])) and not exists (select 1 from notif_once z where z.key = 'seg-anuncio:' || $2::text || ':' || o.user_id::text) order by o.user_id, o.id desc limit 200`, [i.biz, item, vistos])).rows, (x) => x.numero,
    async (x) => { await avisar(x.uid, "anuncio_fuera", { item: { es: i.es, en: i.en } }, { href: `/vis/${x.numero}`, ref: ["visit", x.numero], unaVez: `seg-anuncio:${item}` }); }, { clave: (x) => x.uid, tandas: 20 });
  B.fin();
  return n;
}

/* Cada minuto: los negocios frenados a los que les falte algo, y las canceladas que no han terminado con su dinero o su aviso. */
export async function barrerFrenados(): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("frenados");
  await B.cada((await db().query<{ id: string }>(`select b.id from businesses b where b.hidden_cause = 'seguridad' and b.status in ('hidden', 'suspended', 'closed')
      and (b.status_at > now() - interval '1 day' or exists (select 1 from operations o where o.business_id = b.id and (${SIN_RECIBIR} or (o.kind = 'enrollment' and o.status in ('pending', 'change_proposed'))))
        or exists (select 1 from plan_subscriptions s where s.business_id = b.id and s.status <> 'cancelled')
        or exists (select 1 from events e join event_dates d on d.event_id = e.id where e.business_id = b.id and e.status in ('live', 'paused') and d.status = 'scheduled' and d.starts_at > now())) order by b.id`)).rows, (x) => x.id, (x) => terminarFreno(x.id));
  await B.cada((await db().query<{ id: string }>(`select m.id::text from business_members m where m.hidden_by_admin is not null and m.hidden_cause = 'seguridad'
      and (m.hidden_by_admin > now() - interval '1 day' or exists (select 1 from operations o where o.member_id = m.id and o.business_id = m.business_id and o.kind = 'appointment' and ${SUYA} and ${SIN_RECIBIR})) order by m.id`)).rows, (x) => x.id, (x) => terminarFrenoPersona(x.id));
  await B.cada((await db().query<{ id: string }>(`select i.id::text from items i where ${POR_SEG} and (i.updated_at > now() - interval '1 day' or exists (select 1 from operations o where o.business_id = i.business_id and o.kind not in ('tickets', 'plan', 'enrollment') and ${SIN_RECIBIR} and ${DEL_ARTICULO('i.id')} and ${DE_ANUNCIO})) order by i.updated_at, i.id limit 200`)).rows, (x) => `anuncio ${x.id}`, (x) => terminarFrenoAnuncio(x.id));
  await B.uno("pagos en revisión", async () => (await import("./pago-en-revision")).seguirRevisiones());
  // Una vacante oculta por seguridad en un negocio que sigue: lo que haya entrado o faltado se cierra igual.
  await B.cada((await db().query<{ id: string; negocio: string }>(`select id::text, business_id as negocio from job_postings where hidden_cause = 'seguridad' and hidden_at > now() - interval '1 day' and status <> 'removed' order by job_postings.id limit 200`)).rows,
    (x) => `vacante ${x.id}`, (x) => tx((c) => cortarVacantes(c, x.negocio, x.id)).then(avisarCortadas));
  const L = (await db().query<{ id: string; numero: string; kind: string }>(`select id::text, number as numero, kind from operations where cancel_reason = 'cierre_equipo' and not (details ? 'segAt') and kind not in ('enrollment', 'tickets')
      order by coalesce((details->>'segN')::int, 0), operations.id limit 100`)).rows;
  await B.cada(L, (x) => x.numero, async (x) => {
    try { if (x.kind === "plan") await (await import("./planes")).terminarPlanSeguridad(x.id); else await cerrarDinero(x.id); }
    finally { await db().query(`update operations set details = details || jsonb_build_object('segN', coalesce((details->>'segN')::int, 0) + 1) where id = $1::bigint and not (details ? 'segAt')`, [x.id]); }
  });
  B.fin();
}

/* Para el caso de la cola, si se frenó el negocio entero: cuántas se cancelaron y cómo va su dinero, y lo pagado que ya había empezado o se entregó hace poco, para decidir una por una. */
export type EmpezadaNeg = { numero: string; ref: string | null; kind: string; monto: number };
export type CasoNegocio = { personas: number; canceladas: number; faltan: number; fallidas: number; empezadas: EmpezadaNeg[]; revisar: Array<import("./pago-en-revision").PagoRev>; todo: boolean; gente: string[] };
export async function casoNegocio(negocio: string): Promise<CasoNegocio | null> {
  const h = (await qAcceso<{ desde: string | null; todo: boolean; gente: string[] | null; nombres: string[] | null }>({ sistema: "frenar" },
    `with h as (select min(held_at) as at from payout_holds where business_id = $1 and cause = 'seguridad' and released_at is null), m as (select min(pay_frozen_at) as at, array_agg(id::text) as ids, array_agg(coalesce(display_name, '—')) as nombres from business_members where business_id = $1 and pay_frozen_at is not null)
     select least(h.at, m.at)::text as desde, h.at is not null as todo, m.ids as gente, m.nombres from h, m`, [negocio])).rows[0]!;
  if (!h.desde) return null;
  const E = (await qAcceso<Omit<EmpezadaNeg, "ref"> & { op: string; pago: string | null; resv: boolean }>({ sistema: "frenar" },
    `select o.id::text as op, max(p.id)::text as pago, ${OPERACION_DELICADA("o")} as resv, o.number as numero, o.kind, coalesce(sum(p.amount_cents - p.refunded_cents), 0)::int as monto from operations o left join payments p on p.operation_id = o.id and p.status in ('held', 'captured', 'partially_refunded')
      where o.business_id = $1 and o.kind not in ('tickets', 'plan') and ($3::boolean or o.member_id = any($4::uuid[])) and (o.status in ('confirmed', 'change_proposed') or o.status = 'done' and o.done_at > $2::timestamptz - interval '14 days')
      group by o.id having sum(p.amount_cents - p.refunded_cents) > 0 or (o.kind = 'appointment' and o.status <> 'done' and coalesce(o.details->>'plan', '') <> '') order by o.id desc limit 200`, [negocio, h.desde, h.todo, h.gente ?? []])).rows;
  const T = (await qAcceso<Omit<CasoNegocio, "empezadas" | "revisar" | "todo" | "gente">>({ sistema: "frenar" },
    `select count(distinct o.user_id)::int as personas, count(*)::int as canceladas, count(*) filter (where not (o.details ? 'segAt'))::int as faltan,
            count(*) filter (where exists (select 1 from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.status = 'failed' and p.status in ('captured', 'partially_refunded') and p.refunded_cents < p.amount_cents))::int as fallidas
       from operations o where o.business_id = $1 and o.kind <> 'tickets' and o.cancel_reason = 'cierre_equipo' and o.cancelled_at >= $2::timestamptz`, [negocio, h.desde])).rows[0]!;
  const R = await import("./pago-en-revision"), revisar = await R.revisionesDe(negocio);
  return { ...T, empezadas: E.map(R.sinSuNumero).filter((e) => !revisar.some((r) => (r.ref ? r.ref === e.ref : r.numero === e.numero))), revisar, todo: h.todo, gente: h.nombres ?? [] };
}

/* Con el negocio ya guardado como frenado: el aviso a su equipo y todo lo demás, sin que un fallo tape la decisión (lo que falte lo sigue el barrido). */
export async function despuesDeFrenar(negocio: string, nombre: string): Promise<void> {
  await (await import("./avisos")).avisarNegocio(negocio, "biz_seg_frenado", { negocio: nombre, motivo: punto(FRASE_PAGINA) }, { href: `/panel/${negocio}/hoy`, ref: ["business", negocio] }).catch((e) => console.error(`[frenar] ${negocio}: aviso al negocio`, e));
  await terminarFreno(negocio).catch((e) => console.error(`[frenar] ${negocio}: lo sigue el barrido`, String((e as Error)?.message ?? e).slice(0, 300)));
}
