import "server-only";
import type { PoolClient } from "pg";
import type { Staff } from "./admin";
import { db, tx } from "./db";
import { HORAS_LLAVE_STRIPE as HORAS_LLAVE, soltarSuelta } from "./cobros";
import { pasarela } from "./pagos/pasarela";
import { SIN_RESPUESTA } from "./cobro-fuera";
import { elegibles, personasDeIntenciones, type T4 } from "./dinero-alertas";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 9t6 (21 nov, 0204) · Cerrar una alerta gateway_review: la consulta a la pasarela halló algo que no se cierra solo (varios objetos para una sola intención,
   uno con otro monto, o un cobro de Pro de un período que ya estaba cobrado con otro). Antes la intención quedaba en camino y bloqueaba al objeto para
   siempre. Ahora una persona del equipo de dinero (tx:aprobar, sus ciudades, con nota) elige cuál vale, o ninguno. El servidor NO confía en la pantalla:
   (1) vuelve a preguntar a la pasarela (consultar, anotada) y decide con ESA respuesta: el elegido tiene que estar entre lo hallado, hecho y con el monto de
       la intención; nada en curso; Stripe tiene que seguir diciendo lo que pide revisión (varios, otro monto, o Pro hecho con el período ya cobrado);
   (2) en UNA transacción, una vez por intención (gateway_reviews, la base lo impone): la decisión, la devolución de cada cobro que sobra (gateway_refunds,
       anotada ANTES de ir a la pasarela, con su llave), la auditoría (solo inserción) y la nota que cierra la alerta;
   (3) la intención se cierra por el MISMO cierre de su flujo (resolverCobroPro, resolverCobroFuera, resolverTransferencia, resolverRenovacion), que lee la
       decisión en veredicto(): «vale» → hecha con ese; «ninguno» → falla 'devuelto' sin contar como un «no» del banco (el objeto vuelve a poder cobrarse,
       con otra llave). Una transferencia solo se cierra con «vale» (la que sobra se revierte); una retención, lo que sobra se suelta (no movió dinero);
   (4) las devoluciones de lo que sobra se mandan con su llave (y su dato buscable, tl_intencion); «sin respuesta» no es «rechazado»: siguen en camino y el
       barrido las termina con la misma llave mientras Stripe la recuerda; pasado eso se le pregunta a la pasarela (buscarDevolucion). Un «no» de Stripe, o
       lo que no se cierra solo, alerta extra_refund_stuck al equipo. */
type Bi = { es: string; en: string };
export type { T4 };
type Res = { ok: true; msg: string } | { ok: false; msg: string };
import { usd as money, motivoDinero } from "./dinero-comun";
import { qAcceso } from "@/lib/acceso-db";
const REF = /^(subscription_charges|offsession_charges|event_settlements|hold_renewals|refunds|event_settlement_reversals|gateway_refunds|sponsorship_refunds|leg_charge_refunds|driver_payout_reversals):(\d{1,18})$/;
/* 9t7 · Lo que se elige puede ser una devolución (re_…) o una reversión (trr_…) cuando la intención devuelve dinero. */
const STRIPE_ID = /^(pi|tr|re|trr|pyr)_[A-Za-z0-9_]{3,200}$/;
/* 9t7 · Las intenciones que DEVUELVEN dinero (una devolución de un cobro, una reversión al organizador, la devolución de lo que sobró): con varias en Stripe
   solo se elige cuál vale; lo que salió de más no se deshace con otra devolución (queda en la auditoría). La base lo impone (gateway_reviews_devolucion_solo_vale). */
/* 9t8 · Y la devolución de lo no usado de un patrocinio (sponsorship_refunds). */
const DEVUELVE = (t: T4) => t === "refunds" || t === "event_settlement_reversals" || t === "gateway_refunds" || t === "sponsorship_refunds" || t === "leg_charge_refunds" || t === "driver_payout_reversals";
/* 9w-12r1 (0310) · El dinero del repartidor que devuelve: la devolución de un tramo y la reversión de un pago fallido (decidirRepartidor). */
const DEL_REPARTIDOR = (t: T4): t is "leg_charge_refunds" | "driver_payout_reversals" => t === "leg_charge_refunds" || t === "driver_payout_reversals";

/* La intención detrás de la alerta, con lo que hace falta para decidir. Cuatro consultas fijas (nunca el nombre de la tabla en el texto). */
type Int = { t: T4; id: string; vivo: boolean; vieja: boolean; monto: number; ciudad: string | null; negocio: string | null; grupo?: string; plataforma: boolean; periodoCobrado: boolean;
  medio?: "refund" | "reversal"; objeto?: string };
async function intencionDe(t: T4, id: string): Promise<Int | null> {
  // 9w-12r1 · La devolución de un tramo (viva: en camino y sin resolver a mano; el negocio, el del envío) y la reversión de un pago fallido (viva también
  // fallida: lo retenido sigue esperando; una fallida no se vuelve a mandar, así que no espera la ventana de la llave).
  if (t === "leg_charge_refunds") {
    const r = (await db().query<{ vivo: boolean; vieja: boolean; monto: number; ciudad: string | null; negocio: string | null; pi: string }>(
      `select z.status = 'pending' and z.manual_at is null as vivo, coalesce(z.key_from, z.created_at) <= now() - make_interval(hours => $2::int) as vieja, z.amount_cents as monto,
              z.city_id as ciudad, sh.business_id as negocio, c.pi from leg_charge_refunds z join leg_charges c on c.id = z.charge_id
         left join delivery_legs l on l.id = c.leg_id left join shipments sh on sh.operation_id = l.operation_id where z.id = $1::bigint`, [id, HORAS_LLAVE])).rows[0];
    return r ? { t, id, vivo: r.vivo, vieja: r.vieja, monto: r.monto, ciudad: r.ciudad, negocio: r.negocio, plataforma: true, periodoCobrado: false, medio: "refund", objeto: r.pi } : null;
  }
  if (t === "driver_payout_reversals") {
    const r = (await db().query<{ vivo: boolean; vieja: boolean; monto: number; ciudad: string | null; tr: string }>(
      `select z.status in ('pending', 'failed') and z.manual_at is null as vivo, z.status = 'failed' or coalesce(z.key_from, z.created_at) <= now() - make_interval(hours => $2::int) as vieja,
              z.amount_cents as monto, z.city_id as ciudad, z.transfer_id as tr from driver_payout_reversals z where z.id = $1::bigint`, [id, HORAS_LLAVE])).rows[0];
    return r ? { t, id, vivo: r.vivo, vieja: r.vieja, monto: r.monto, ciudad: r.ciudad, negocio: null, plataforma: true, periodoCobrado: false, medio: "reversal", objeto: r.tr } : null;
  }
  // 9t7 · Una devolución de un cobro, una reversión al organizador o la devolución de lo que sobró: viva si sigue en camino sin resolver a mano; vieja pasada
  // su llave (la que vale: key_from si volvió a valer).
  if (t === "refunds") {
    const r = (await qAcceso<{ vivo: boolean; vieja: boolean; monto: number; ciudad: string | null; negocio: string | null; pi: string }>({ sistema: "revision-pasarela" }, 
      `select z.status = 'pending' and z.manual_at is null as vivo, coalesce(z.key_from, z.created_at) <= now() - make_interval(hours => $2::int) as vieja, z.amount_cents as monto,
              p.city_id as ciudad, p.business_id as negocio, p.stripe_payment_intent as pi from refunds z join payments p on p.id = z.payment_id where z.id = $1::bigint`, [id, HORAS_LLAVE])).rows[0];
    return r ? { t, id, vivo: r.vivo, vieja: r.vieja, monto: r.monto, ciudad: r.ciudad, negocio: r.negocio, plataforma: false, periodoCobrado: false, medio: "refund", objeto: r.pi } : null;
  }
  if (t === "event_settlement_reversals") {
    const r = (await db().query<{ vivo: boolean; vieja: boolean; monto: number; ciudad: string | null; negocio: string | null; tr: string }>(
      `select z.status = 'pending' and z.manual_at is null as vivo, coalesce(z.key_from, z.created_at) <= now() - make_interval(hours => $2::int) as vieja, z.amount_cents as monto,
              z.city_id as ciudad, z.business_id as negocio, s.transfer_id as tr from event_settlement_reversals z join event_settlements s on s.id = z.settlement_id where z.id = $1::bigint`, [id, HORAS_LLAVE])).rows[0];
    return r ? { t, id, vivo: r.vivo, vieja: r.vieja, monto: r.monto, ciudad: r.ciudad, negocio: r.negocio, plataforma: true, periodoCobrado: false, medio: "reversal", objeto: r.tr } : null;
  }
  if (t === "sponsorship_refunds") {
    const r = await (await import("./patrocinio")).leerPd(id);
    return r ? { t, id, vivo: r.st === "pending" && !r.mano, vieja: r.enviada && r.vieja, monto: r.amt, ciudad: r.city, negocio: r.biz, plataforma: true, periodoCobrado: false, medio: "refund", objeto: r.pi } : null;
  }
  if (t === "gateway_refunds") {
    const g = (await db().query<Dev>(`select ${SEL_DEV} from gateway_refunds where id = $1::bigint`, [id])).rows[0];
    return g ? { t, id, vivo: g.st === "pending" && !g.mano, vieja: g.enviada && g.vieja, monto: g.monto, ciudad: g.ciudad, negocio: g.biz, plataforma: g.plataforma, periodoCobrado: false, medio: g.medio, objeto: g.stripe } : null;
  }
  if (t === "subscription_charges") {
    const r = (await db().query<{ vivo: boolean; vieja: boolean; monto: number; ciudad: string | null; negocio: string; pc: boolean }>(
      `select z.status = 'pending' as vivo, z.created_at <= now() - make_interval(hours => $2::int) as vieja, z.amount_cents as monto, z.city_id as ciudad, z.business_id as negocio,
              exists (select 1 from subscription_charges y where y.business_id = z.business_id and y.period_start = z.period_start and y.status = 'done' and y.id <> z.id) as pc
         from subscription_charges z where z.id = $1::bigint`, [id, HORAS_LLAVE])).rows[0];
    return r ? { t, id, vivo: r.vivo, vieja: r.vieja, monto: r.monto, ciudad: r.ciudad, negocio: r.negocio, plataforma: true, periodoCobrado: r.pc } : null;
  }
  if (t === "offsession_charges") {
    const r = (await db().query<{ vivo: boolean; vieja: boolean; monto: number; ciudad: string | null; negocio: string; directo: boolean }>(
      `select z.status = 'pending' as vivo, z.created_at <= now() - make_interval(hours => $2::int) as vieja, z.amount_cents as monto, z.city_id as ciudad, z.business_id as negocio, z.destination is null as directo
         from offsession_charges z where z.id = $1::bigint`, [id, HORAS_LLAVE])).rows[0];
    return r ? { t, id, vivo: r.vivo, vieja: r.vieja, monto: r.monto, ciudad: r.ciudad, negocio: r.negocio, plataforma: r.directo, periodoCobrado: false } : null;
  }
  if (t === "event_settlements") {
    const r = (await db().query<{ vivo: boolean; vieja: boolean; monto: number; ciudad: string | null; negocio: string; eid: string }>(
      `select z.status = 'paying' as vivo, coalesce(z.key_from, z.paying_at) <= now() - make_interval(hours => $2::int) as vieja, z.net_cents as monto, z.city_id as ciudad, z.business_id as negocio, z.event_id::text as eid
         from event_settlements z where z.id = $1::bigint`, [id, HORAS_LLAVE])).rows[0];
    return r ? { t, id, vivo: r.vivo && r.monto > 0, vieja: r.vieja, monto: r.monto, ciudad: r.ciudad, negocio: r.negocio, grupo: `evt-${r.eid}`, plataforma: true, periodoCobrado: false } : null;
  }
  const { HORAS_VIVE } = await import("./renovar-retencion");
  const r = (await db().query<{ vivo: boolean; vieja: boolean; monto: number; ciudad: string | null; negocio: string }>(
    `select z.status = 'pending' as vivo, z.sent_at is not null and (z.sent_at <= now() - make_interval(hours => $2::int) or z.old_held_at <= now() - make_interval(hours => $3::int)) as vieja,
            z.amount_cents as monto, z.city_id as ciudad, z.business_id as negocio from hold_renewals z where z.id = $1::bigint`, [id, HORAS_LLAVE, HORAS_VIVE])).rows[0];
  return r ? { t, id, vivo: r.vivo, vieja: r.vieja, monto: r.monto, ciudad: r.ciudad, negocio: r.negocio, plataforma: false, periodoCobrado: false } : null;
}

/* «Elegir cuál vale» (Super Admin › Planes › Ingresos · alerta gateway_review). eleccion: el id de Stripe que vale, o «ninguno».
   30 nov (0258 · cuarta revisión de Fable, M2) · Si el dinero es de su propia persona (dinero-alertas.ts › personasDeIntenciones: su cuenta, una fusionada o
   la cuenta en que terminó), lo decide otra persona del equipo: antes de preguntar a la pasarela (que deja su renglón) y de decidir nada. `E2`: el texto en su idioma (lo pone
   la acción). Guardián equipoNoActuaSobreSuPersona. */
export async function decidirRevision(s: Staff, alerta: string, eleccion: string, nota: string, E2: (a: string, b: string) => string = (a) => a): Promise<Res> {
  // 11 dic (QA6) · La nota con la regla de lib/dinero-comun (sin control; más de 500 se rechaza, no se recorta) y cada «no» en el idioma de quien decide (E2).
  const nm = motivoDinero(nota, { min: 4, max: 500, etiqueta: "nota" });
  if (!nm.ok) return { ok: false, msg: E2(nm.msg.es, nm.msg.en) };
  const n = nm.m;
  if (!/^\d{1,18}$/.test(alerta)) return { ok: false, msg: E2("Esa alerta no existe.", "That alert doesn’t exist.") };
  if (eleccion !== "ninguno" && !STRIPE_ID.test(eleccion)) return { ok: false, msg: E2("Elige cuál vale (o ninguno).", "Choose which one is valid (or none).") };
  const a = (await db().query<{ sujeto: string; city: string | null; negocio: string | null }>(
    `select a.subject_id as sujeto, a.city_id as city, a.business_id as negocio from money_alerts a where a.id = $2::bigint and a.kind = 'gateway_review' and (cardinality($1::text[]) = 0 or a.city_id = any($1::text[]))`, [s.cities, alerta])).rows[0];
  if (!a) return { ok: false, msg: "Esa alerta no existe (o no es de tus ciudades)." };
  const m = REF.exec(a.sujeto);
  if (!m) return { ok: false, msg: "Esta alerta no se decide aquí." };
  const t = m[1] as T4, id = m[2]!;
  const quienes = (await personasDeIntenciones([{ t, id }])).get(`${t}:${id}`) ?? [];
  if (await esSuPersona(db(), s.id, ...quienes)) return { ok: false, msg: E2("Ese dinero es de tu cuenta, o de una que se juntó con la tuya: cuál vale lo decide otra persona del equipo.", "That money belongs to your account, or one merged with yours: another team member decides which one counts.") };
  const K = await import("./consulta-pasarela");
  if (await K.revisada(t, id)) return { ok: false, msg: "Ya lo decidió otra persona del equipo." };
  const x = await intencionDe(t, id);
  // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · Ni el dinero de un negocio suyo (un cobro de Pro, la liquidación de un evento, su
  // reversión, un patrocinio o un pedido): el negocio de la alerta y el de la intención, antes de preguntar a la pasarela. Guardián equipoNoActuaSobreSuNegocio.
  if (await esSuNegocio(db(), s.id, a.negocio, x?.negocio)) return { ok: false, msg: E2("Ese dinero es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "That money belongs to a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.") };
  if (!x || !x.vivo) return { ok: false, msg: "Ya no está en camino: se cerró." };
  if (!x.vieja) return { ok: false, msg: "Todavía no pasa la ventana de la llave: se cierra sola." };
  // (1) La pasarela otra vez (fuera de cualquier transacción, anotada con quien la pidió): se decide con ESTO, no con la pantalla.
  const det: import("./consulta-pasarela").Detalle = { hallados: [], check: null };
  const resultado = await K.consultar({ tabla: t, id, monto: x.monto, ciudad: x.ciudad, negocio: x.negocio, grupo: x.grupo, medio: x.medio, objeto: x.objeto }, { origen: "equipo", staff: s.id }, det);
  if (resultado === "sin_respuesta") return { ok: false, msg: "Stripe no contestó la consulta: no se cambió nada. Prueba en un momento." };
  const E = elegibles(x, resultado, det.hallados);
  if (E.enCurso) return { ok: false, msg: "Stripe todavía tiene uno en curso: espera a que termine y vuelve a intentarlo." };
  if (!E.vale.length && !E.ninguno) return { ok: false, msg: `Stripe ahora dice que ${K.RESULTADO[resultado].es}: esto no se decide aquí (se cierra sola, o míralo en Stripe).` };
  if (eleccion === "ninguno" ? !E.ninguno : !E.vale.includes(eleccion)) {
    return { ok: false, msg: eleccion === "ninguno" ? "Aquí no se puede dejar sin ninguno." : !det.hallados.some((h) => h.id === eleccion) ? "Ese no está entre lo que Stripe tiene para esta intención." : "Ese no vale: no salió, o su monto no es el de la intención." };
  }
  const elegido = eleccion === "ninguno" ? null : eleccion;
  if (DEL_REPARTIDOR(t)) return decidirRepartidor(s, { alerta, ciudad: a.city, sujeto: a.sujeto }, t, id, x, elegido!, n, resultado, det, E2);
  // Lo que sobra: lo hallado que salió y no es el elegido. De un cobro se devuelve; de una transferencia se revierte; de una retención se suelta.
  const sobra = det.hallados.filter((h) => h.estado === "hecho" && h.id !== elegido);
  // 9t7 · Una devolución (o reversión) de más no se devuelve con otra: se nombra en la auditoría y en el mensaje, y nada más.
  const medio: "refund" | "reversal" | null = t === "hold_renewals" || DEVUELVE(t) ? null : t === "event_settlements" ? "reversal" : "refund";
  const { auditar } = await import("./admin");
  // (2) Una vez, en una transacción: la intención sigue en camino (con su candado), la decisión, lo que se devuelve, la auditoría y la nota de la alerta.
  const d = await tx(async (c): Promise<{ msg: string } | { review: string; devs: { id: string; stripe: string; centavos: number }[] }> => {
    const vivo = t === "subscription_charges" ? (await c.query(`select 1 from subscription_charges where id = $1::bigint and status = 'pending' for update`, [id])).rowCount
      : t === "offsession_charges" ? (await c.query(`select 1 from offsession_charges where id = $1::bigint and status = 'pending' for update`, [id])).rowCount
      : t === "event_settlements" ? (await c.query(`select 1 from event_settlements where id = $1::bigint and status = 'paying' for update`, [id])).rowCount
      : t === "refunds" ? (await c.query(`select 1 from refunds where id = $1::bigint and status = 'pending' and manual_at is null for update`, [id])).rowCount
      : t === "event_settlement_reversals" ? (await c.query(`select 1 from event_settlement_reversals where id = $1::bigint and status = 'pending' and manual_at is null for update`, [id])).rowCount
      : t === "gateway_refunds" ? (await c.query(`select 1 from gateway_refunds where id = $1::bigint and status = 'pending' and manual_at is null for update`, [id])).rowCount
      : t === "sponsorship_refunds" ? (await c.query(`select 1 from sponsorship_refunds where id = $1::bigint and status = 'pending' and manual_at is null for update`, [id])).rowCount
      : (await c.query(`select 1 from hold_renewals where id = $1::bigint and status = 'pending' for update`, [id])).rowCount;
    // (Si la cerró la decisión de otra persona que llegó primero, se dice eso.)
    if (!vivo) return { msg: (await c.query(`select 1 from gateway_reviews where subject_kind = $1 and subject_id = $2::bigint`, [t, id])).rowCount ? "Ya lo decidió otra persona del equipo." : "Ya no está en camino: se cerró." };
    const rv = (await c.query<{ id: string }>(
      `insert into gateway_reviews (subject_kind, subject_id, alert_id, check_id, decision, stripe_id, amount_cents, staff_id, note, city_id)
       values ($1, $2::bigint, $3::bigint, $4::bigint, $5, $6, $7, $8::uuid, $9, (select id from cities where id = $10::text))
       on conflict (subject_kind, subject_id) do nothing returning id::text`,
      [t, id, alerta, det.check, elegido ? "vale" : "ninguno", elegido, x.monto, s.id, n, x.ciudad])).rows[0];
    if (!rv) return { msg: "Ya lo decidió otra persona del equipo." };
    const devs: { id: string; stripe: string; centavos: number }[] = [];
    if (medio) for (const h of sobra) {
      const g = (await c.query<{ id: string }>(
        `insert into gateway_refunds (review_id, subject_kind, subject_id, medio, plataforma, stripe_id, amount_cents, idem_key, business_id, city_id)
         values ($1::bigint, $2, $3::bigint, $4, $5, $6, $7, $8, (select id from businesses where id = $9::text), (select id from cities where id = $10::text))
         on conflict (stripe_id) where status in ('pending', 'done') do nothing returning id::text`,
        [rv.id, t, id, medio, x.plataforma, h.id, h.centavos, `gwr-${rv.id}-${h.id}`.slice(0, 200), x.negocio, x.ciudad])).rows[0];
      if (g) devs.push({ id: g.id, stripe: h.id, centavos: h.centavos });
    }
    await auditar(c, { actor: s.id, action: "dinero.alerta.decidir", targetKind: "money_alert", targetId: alerta, city: a.city, reason: n,
      after: { intencion: a.sujeto, decision: elegido ? `vale ${elegido}` : "ninguno vale", stripe_dijo: resultado, hallados: det.hallados.map((h) => `${h.id} ${money(h.centavos)} ${h.estado}`),
        [DEVUELVE(t) ? "salio_de_mas" : medio === "reversal" ? "revertir" : medio === "refund" ? "devolver" : "soltar"]: sobra.map((h) => `${h.id} ${money(h.centavos)}`), consulta: det.check } });
    await (await import("./dinero-alertas")).notaEnTx(c, alerta, s.id, n);
    return { review: rv.id, devs };
  });
  if (!("review" in d)) return { ok: false, msg: d.msg };
  // (3) La intención, por el cierre de su flujo (lee la decisión). (4) Lo que sobra: a la pasarela con su llave; una retención que sobra se suelta.
  const o: import("./consulta-pasarela").Origen = { origen: "equipo", staff: s.id };
  const q = t === "subscription_charges" ? (await (await import("./suscripcion")).resolverCobroPro(id, o)).quedo
    : t === "offsession_charges" ? (await (await import("./cobro-fuera")).resolverCobroFuera(id, o)).quedo
    : t === "event_settlements" ? (await (await import("./evt-liquidacion")).resolverTransferencia(id, o)).quedo
    : t === "refunds" ? (await (await import("./devolucion-consulta")).resolverDevolucion(id, o)).quedo
    : t === "event_settlement_reversals" ? (await (await import("./evt-liquidacion")).resolverReversion(id, o)).quedo
    : t === "gateway_refunds" ? ((await resolverDevolucionSobra(id, o)).st === "done" ? "hecha" : "sigue")
    : t === "sponsorship_refunds" ? (await (await import("./patrocinio")).resolverDevolucionPat(id, o)).quedo
    : (await (await import("./renovar-retencion")).resolverRenovacion(id, o)).quedo;
  if (DEVUELVE(t)) return { ok: true, msg: `Decidido: vale ${elegido}; ${QUEDO_DEV[q] ?? q}.${sobra.length ? ` Salió de más en Stripe: ${sobra.map((h) => `${h.id} ${money(h.centavos)}`).join(", ")} (no se deshace desde aquí; míralo con la persona).` : ""} Quedó en la auditoría.` };
  // 26 nov (LAUNCH «el dinero dice lo que pasó» (1)) · Por cobros › soltarSuelta: la que Stripe no suelta (o ya había cobrado) tiene su alerta, y aquí se dice
  // cuántas se soltaron de verdad (antes «Se soltó» sin mirar a la pasarela).
  let soltadas = 0;
  if (!medio) for (const h of sobra) if ((await soltarSuelta(h.id, { que: { es: `Revisión de ${t} ${id}: retención que sobra en Stripe (${elegido ? `vale ${elegido}` : "ninguna vale"})`, en: `Review of ${t} ${id}: extra hold in Stripe (${elegido ? `${elegido} counts` : "none counts"})` },
    monto: h.centavos, negocio: x.negocio, ciudad: x.ciudad })).e === "liberada") soltadas++;
  let salio = 0, camino = 0, no = 0;
  for (const g of d.devs) { const r = await ejecutarDevolucionSobra(g.id); if (r === "done") salio++; else if (r === "pending") camino++; else no++; }
  const QUEDO: Record<string, string> = { hecha: "la intención quedó hecha con ese", devuelto: "la intención quedó fallida (no cuenta como un rechazo del banco) y se puede volver a cobrar", fallida: "la intención quedó fallida",
    reabierta: "la transferencia vuelve a su flujo", sigue: "la intención sigue en camino: el barrido la cierra con la decisión", ya_no_estaba: "la intención ya se había cerrado", no_llego: "la intención quedó fallida" };
  const verbo = medio === "reversal" ? "revierte" : medio === "refund" ? "devuelve" : "suelta";
  const partes = [`Decidido: ${elegido ? `vale ${elegido}` : "ninguno vale"}; ${QUEDO[q] ?? q}.`];
  if (sobra.length) partes.push(medio ? `Se ${verbo}${sobra.length === 1 ? "" : "n"} ${sobra.length} (${money(sobra.reduce((s2, h) => s2 + h.centavos, 0))}): ${salio} hecha${salio === 1 ? "" : "s"}${camino ? `, ${camino} en camino (Stripe no contestó: se termina sola)` : ""}${no ? `, ${no} que Stripe rechazó (alerta aparte)` : ""}.` : soltadas === sobra.length ? `Se soltó ${sobra.length === 1 ? "la retención que sobra" : `${sobra.length} retenciones que sobran`}.` : `De ${sobra.length === 1 ? "la retención que sobra" : `${sobra.length} retenciones que sobran`} se soltaron ${soltadas}; las demás no se pudieron soltar (alerta aparte).`);
  partes.push("Quedó en la auditoría.");
  return { ok: true, msg: partes.join(" ") };
}

const QUEDO_DEV: Record<string, string> = { hecha: "quedó hecha con esa, una vez", sigue: "sigue en camino: el barrido la cierra con la decisión", ya_no_estaba: "ya se había cerrado", reabierta: "sigue en camino" };

/* ── La devolución de lo que sobró (gateway_refunds) ── */
type Dev = { id: string; st: string; mano: boolean; medio: "refund" | "reversal"; plataforma: boolean; stripe: string; monto: number; idem: string; enviada: boolean; vieja: boolean; n: number; err: string | null; biz: string | null; ciudad: string | null; review: string | null };
const SEL_DEV = `id::text, status as st, manual_at is not null as mano, medio, plataforma, stripe_id as stripe, amount_cents as monto, idem_key as idem, sent_at is not null as enviada,
                 coalesce(sent_at, created_at) <= now() - make_interval(hours => ${HORAS_LLAVE}) as vieja, attempts as n, last_error as err, business_id as biz, city_id as ciudad, review_id::text as review`;
/* 23 dic (plan cta2) · La devolución que no necesita que nadie decida: lo que Stripe cobró a quien ya no manda en el negocio (sin review_id; la regla es esa). Una por cobro (la
   base lo impone: gateway_refunds_uno_por_objeto): null si ya estaba. Se manda después de guardar (ejecutarDevolucionSobra); lo que falte, el barrido. */
export async function anotarDevolucionSinAplicar(c: PoolClient, x: { t: "subscription_charges" | "offsession_charges"; id: string; pi: string; monto: number; negocio: string | null; ciudad: string | null; conDestino?: boolean /* el cobro pasó al negocio: la devolución lo recoge de su cuenta, con la comisión */ }): Promise<string | null> {
  // Si Stripe dijo que no a una anterior (quedó fallida), la siguiente va con otra llave (-r<n>); de a una por cobro, y con otra en camino o hecha no entra ninguna.
  await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`sin-aplicar:${x.pi}`]);
  const n = Number((await c.query<{ n: number }>(`select count(*)::int as n from gateway_refunds where stripe_id = $1`, [x.pi])).rows[0]!.n);
  return (await c.query<{ id: string }>(
    `insert into gateway_refunds (review_id, subject_kind, subject_id, medio, plataforma, stripe_id, amount_cents, idem_key, business_id, city_id)
     values (null, $1, $2::bigint, 'refund', $8, $3, $4, $5, (select id from businesses where id = $6::text), (select id from cities where id = $7::text))
     on conflict (stripe_id) where status in ('pending', 'done') do nothing returning id::text`, [x.t, x.id, x.pi, x.monto, `sin-aplicar-${x.pi}`.slice(0, 190) + (n ? `-r${n}` : ""), x.negocio, x.ciudad, !x.conDestino])).rows[0]?.id ?? null;
}
/* A la pasarela con su llave (solo mientras Stripe la recuerda); el «sí» se cierra una vez; sin respuesta sigue en camino; un «no», fallida y alerta.
   9t7 · Una resuelta a mano (el dinero se devolvió fuera de Stripe) nunca se vuelve a mandar ni a preguntar. */
export async function ejecutarDevolucionSobra(id: string): Promise<"done" | "pending" | "failed"> {
  const g = (await db().query<Dev>(`select ${SEL_DEV} from gateway_refunds where id = $1::bigint`, [id])).rows[0];
  if (!g || g.st !== "pending") return (g?.st as "done" | "failed" | undefined) ?? "failed";
  if (g.mano) return "pending";
  if (g.enviada && g.vieja) return (await resolverDevolucionSobra(id, { origen: "barrido" })).st;
  const m = (await db().query<{ gref: string | null }>(`update gateway_refunds set gateway_ref = case when sent_at is null then 'gateway_refunds:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()), last_sent_at = greatest(last_sent_at, now()) where id = $1::bigint and status = 'pending' and manual_at is null returning gateway_ref as gref`, [id])).rows[0];
  if (!m) return "pending";
  const meta = { review: g.review ?? "sola", ...(m.gref ? { tl_intencion: m.gref } : {}) };
  const r = await (g.medio === "refund" ? pasarela.devolver(g.stripe, g.monto, g.idem, { plataforma: g.plataforma, meta }) : pasarela.revertirTransferencia(g.stripe, g.monto, g.idem, meta))
    .catch(() => ({ ok: false as const, id: undefined, codigo: "error" }));
  if (r.ok && r.id) return cerrarDevolucion(g, r.id, false);
  const codigo = String(r.codigo ?? "error").slice(0, 60);
  if (SIN_RESPUESTA.has(codigo)) {
    await db().query(`update gateway_refunds set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending'`, [id, codigo]);
    return "pending";
  }
  await db().query(`update gateway_refunds set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending'`, [id, codigo]);
  return fallar(g, codigo, false);
}
async function cerrarDevolucion(g: Dev, stripeRefund: string, porConsulta: boolean): Promise<"done"> {
  await tx(async (c) => {
    const u = await c.query(`update gateway_refunds set status = 'done', stripe_refund_id = $2, last_error = null where id = $1::bigint and status = 'pending' and manual_at is null`, [g.id, stripeRefund]);
    if (u.rowCount && porConsulta) await (await import("./consulta-pasarela")).auditarCierre(c, "gateway_refunds", g.id, g.ciudad, { estado: "hecha", devolucion: stripeRefund, de: g.stripe });
  });
  await (await import("./consulta-pasarela")).cerrarAlertaSola("extra_refund_stuck", g.id, { es: `Cerrada sola: Stripe hizo la devolución (${stripeRefund}).`, en: `Closed by itself: Stripe made the refund (${stripeRefund}).` });
  return "done";
}
async function fallar(g: Dev, codigo: string, porConsulta: boolean): Promise<"failed"> {
  const u = await tx(async (c) => {
    const x = await c.query(`update gateway_refunds set status = 'failed', last_error = left($2, 120) where id = $1::bigint and status = 'pending' and manual_at is null`, [g.id, codigo]);
    if (x.rowCount && porConsulta) await (await import("./consulta-pasarela")).auditarCierre(c, "gateway_refunds", g.id, g.ciudad, { estado: "fallida", de: g.stripe });
    return !!x.rowCount;
  });
  if (u) await alertaDev(g, { es: `Stripe dijo que no (${codigo}): no se ${g.medio === "reversal" ? "revirtió" : "devolvió"}. Hazlo desde Stripe (o por fuera) y resuélvela a mano con la nota (antes de marcarla, el servidor vuelve a preguntar).`,
    en: `Stripe said no (${codigo}): it was not ${g.medio === "reversal" ? "reversed" : "refunded"}. Do it from Stripe (or outside it) and resolve it manually with the note (the server asks again before marking it).` });
  return "failed";
}
async function alertaDev(g: Dev, porque: Bi) {
  await (await import("./dinero-alertas")).alertar("extra_refund_stuck", g.id, { monto: g.monto, negocio: g.biz, ciudad: g.ciudad, detalle: {
    es: `${g.medio === "reversal" ? "Revertir" : "Devolver"} ${money(g.monto)} que Stripe hizo de más (${g.stripe}, ${g.review ? `decidido en la revisión ${g.review}` : g.plataforma ? "cobrado a quien ya no manda en el negocio" : "cobrado sin poder crear el pedido"}): ${porque.es}`,
    en: `${g.medio === "reversal" ? "Reverse" : "Refund"} ${money(g.monto)} that Stripe made in excess (${g.stripe}, ${g.review ? `decided in review ${g.review}` : g.plataforma ? "charged to someone no longer in charge of the business" : "charged and the order could not be created"}): ${porque.en}` } }).catch(() => undefined);
}
/* Pasada la llave: se le pregunta a la pasarela (entre las devoluciones de ese cobro, o las reversiones de esa transferencia, por su dato) y se cierra con eso.
   Nunca llegó (con el dato y pasado el margen) → esta queda fallida «nunca llegó» y sale otra con otra llave, en la misma transacción (lo decidido sigue). */
export async function resolverDevolucionSobra(id: string, o: import("./consulta-pasarela").Origen): Promise<{ resultado: import("./consulta-pasarela").Resultado | null; st: "done" | "pending" | "failed" }> {
  const K = await import("./consulta-pasarela");
  const g = (await db().query<Dev>(`select ${SEL_DEV} from gateway_refunds where id = $1::bigint`, [id])).rows[0];
  if (!g || g.st !== "pending" || g.mano || !g.enviada || !g.vieja) return { resultado: null, st: (g?.st as "done" | "pending" | "failed" | undefined) ?? "failed" };
  if (o.origen === "barrido" && !(await K.tocaConsultar("gateway_refunds", id))) return { resultado: null, st: "pending" };
  // 9t7 · Ya decidida por el equipo (varias en Stripe: cuál vale): no se vuelve a preguntar; se cierra con la decisión.
  const resultado = (await K.revisada("gateway_refunds", id)) ? (await K.veredicto("gateway_refunds", id))!.resultado
    : await K.consultar({ tabla: "gateway_refunds", id, monto: g.monto, ciudad: g.ciudad, negocio: g.biz, medio: g.medio, objeto: g.stripe }, o);
  const v = await K.veredicto("gateway_refunds", id);
  if (v?.resultado === "hecho" && v.stripe) return { resultado, st: await cerrarDevolucion(g, v.stripe, true) };
  if (v?.resultado === "fallido") return { resultado, st: await fallar(g, "consulta_fallido", true) };
  if (v?.noLlego) {
    const nueva = await tx(async (c) => {
      const u = await c.query(`update gateway_refunds set status = 'failed', last_error = 'nunca_llego' where id = $1::bigint and status = 'pending' and manual_at is null`, [id]);
      if (!u.rowCount) return null;
      await K.auditarCierre(c, "gateway_refunds", id, g.ciudad, { estado: "nunca llegó a Stripe: sale otra con otra llave", de: g.stripe });
      const k = Number((await c.query<{ n: number }>(`select count(*)::int as n from gateway_refunds where review_id is not distinct from $1::bigint and stripe_id = $2`, [g.review, g.stripe])).rows[0]!.n);
      return (await c.query<{ id: string }>(
        `insert into gateway_refunds (review_id, subject_kind, subject_id, medio, plataforma, stripe_id, amount_cents, idem_key, business_id, city_id)
         select review_id, subject_kind, subject_id, medio, plataforma, stripe_id, amount_cents, left(regexp_replace(idem_key, '-r[0-9]+$', ''), 190) || '-r' || $2::text, business_id, city_id
           from gateway_refunds where id = $1::bigint returning id::text`, [id, k])).rows[0]!.id;
    });
    await K.cerrarAlertaSola("extra_refund_stuck", id, { es: "Cerrada sola: nunca llegó a Stripe; salió otra con otra llave.", en: "Closed by itself: it never reached Stripe; another one went out with another key." });
    return { resultado, st: nueva ? await ejecutarDevolucionSobra(nueva) : "pending" };
  }
  await alertaDev(g, { es: `Stripe no contestó (${g.n} intentos, ${g.err ?? "sin motivo"}) y la consulta dijo que ${K.RESULTADO[resultado].es}: no se pide otra vez con la misma llave; se sigue preguntando.`,
    en: `Stripe did not answer (${g.n} attempts, ${g.err ?? "no reason"}) and the query said ${K.RESULTADO[resultado].en}: it is not requested again with the same key; it keeps being asked.` });
  return { resultado, st: "pending" };
}
/* El barrido: las de lo que sobró en camino, con su llave dentro de HORAS_LLAVE; las más viejas, preguntando (una vez cada CADA_MIN). */
export async function barrerDevolucionesSobra(): Promise<number> {
  // Las que todavía se mandan con su llave primero; las viejas (que solo se preguntan) después: unas no tapan a las otras.
  const L = (await db().query<{ id: string }>(
    `select id::text from gateway_refunds where status = 'pending' and manual_at is null and created_at < now() - interval '2 minutes'
      order by (sent_at is not null and sent_at <= now() - make_interval(hours => $1::int)), created_at limit 50`, [HORAS_LLAVE])).rows;
  let n = 0;
  // 9t9 · Cada devolución por su cuenta (lib/barrido-uno.ts): antes el error de una se tragaba sin rastro; ahora queda en el registro y la tarea sale fallida.
  await (await import("./barrido-uno")).cadaUno("devolucionesSobra", L, (g) => `devolucion ${g.id}`, async (g) => { if ((await ejecutarDevolucionSobra(g.id)) === "done") n++; });
  return n;
}
/* 9t7 · Para «Resolver a mano» (lib/devolucion-consulta.ts › antesDeAMano): la devolución de lo que sobró que sigue sin resolver (en camino o rechazada por
   Stripe; nunca una hecha), lo que se le pregunta a la pasarela y su cierre si Stripe dice que salió (el mismo cierre, una vez, solo si sigue en camino). */
export async function sobraParaConsulta(id: string): Promise<{ st: string; monto: number; ciudad: string | null; biz: string | null; medio: "refund" | "reversal"; stripe: string } | null> {
  const g = (await db().query<Dev>(`select ${SEL_DEV} from gateway_refunds where id = $1::bigint`, [id])).rows[0];
  return g && g.st !== "done" && !g.mano ? { st: g.st, monto: g.monto, ciudad: g.ciudad, biz: g.biz, medio: g.medio, stripe: g.stripe } : null;
}
export async function cerrarSobraPorConsulta(id: string, stripeRefund: string): Promise<boolean> {
  const g = (await db().query<Dev>(`select ${SEL_DEV} from gateway_refunds where id = $1::bigint`, [id])).rows[0];
  if (!g || g.st !== "pending" || g.mano) return false;
  await cerrarDevolucion(g, stripeRefund, true);
  return (await db().query(`select 1 from gateway_refunds where id = $1::bigint and status = 'done'`, [id])).rowCount === 1;
}

/* ════════════════════ 9w-12n1 · El pago a un repartidor con VARIAS transferencias en Stripe («Revertir lo que sobra») ════════════════════
   LAUNCH «Restos de "Resolver a mano" y de la corrida (9w-12j2)». La consulta por su dato (drvpago-<pago>) contestó «varios»: la transferencia salió más
   de una vez (p. ej. la llave volvió a valer porque Stripe tardó en enseñar la primera) y el pago quedaba «creado» para siempre, con el dinero de más en la
   cuenta del repartidor. Una persona del equipo de dinero (tx:aprobar, sus ciudades, con nota; nunca sobre su propia persona) lo pide; el SERVIDOR decide:
   (1) vuelve a preguntar a la pasarela (consultar, anotada con quien lo pidió) y decide con ESA respuesta: tiene que seguir siendo «varios», todas hechas;
       vale la PRIMERA en orden de creación con el monto del pago (la que Stripe creó primero: la de la llave original); ninguna con el monto → no se toca
       (se mira en Stripe);
   (2) en UNA transacción, con el pago tomado (sigue «creado» y sin transferencia: una sola decisión aunque dos personas pulsen a la vez): el pago queda con
       la que vale (la base la escribe una vez y sigue hacia su payout por su camino de siempre), una reversión por cada una que sobra
       (driver_payout_extra_reversals, una por transferencia: la base no deja revertir dos veces la misma) anotada ANTES de ir a Stripe, la auditoría (solo
       inserción) y la nota que cierra la alerta gateway_review;
   (3) cada reversión, a Stripe con su llave (drvrevx-<id>) y su dato buscable: hecha solo con el trr_ que contesta Stripe; «sin respuesta» sigue en camino
       y el barrido la vuelve a mandar con la MISMA llave; pasada la llave se le pregunta a Stripe (resolverReversionVarios); un «no» de Stripe la deja
       fallida con su alerta (transfer_reversal_stuck: se mira en Stripe). Nada se cobra dos veces: la misma llave, la misma reversión.
   El libro del repartidor no cambia: el pago ya le descontó su monto una vez; lo que sobró era dinero de la plataforma que vuelve.
   Guardián pagoVariosSeRevierte; al revés: alreves9w12n1; de punta a punta: din9w12n1. */
export type PagoVarios = { pago: string; monto: number; ciudad: string; n: number; hallados: { id: string; centavos: number; creado: string | null }[]; consulta: string; suya: boolean };
export type RevVarios = { id: string; pago: string; tr: string; monto: number; st: "pending" | "failed"; err: string | null; ciudad: string; at: string };
/* Lo que la pantalla enseña (Repartidores › Pagos y costos): los pagos en camino sin transferencia cuya última consulta dijo «varios», y las reversiones de lo
   que sobró que no han cerrado (en camino o rechazadas). Solo para mostrar: al pulsar, el servidor vuelve a preguntar. Sus ciudades; 20 de cada uno. */
export async function pagosConVarios(s: Staff): Promise<{ pagos: PagoVarios[]; reversiones: RevVarios[] }> {
  const C = s.cities.length ? s.cities : null;
  const [p, r] = await Promise.all([
    db().query<PagoVarios & { found: { id: string; centavos: number; creado: string | null }[] | null }>(
      `select p.id::text as pago, p.amount_cents as monto, p.city_id as ciudad, g.found_n as n, g.found, to_char(g.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as consulta,
              (cuenta_que_queda(p.user_id) = cuenta_que_queda($2::uuid)) is true as suya
         from driver_payouts p
         cross join lateral (select k.result, k.found_n, k.found, k.at from gateway_checks k where k.subject_kind = 'driver_payouts' and k.subject_id = p.id order by k.at desc, k.id desc limit 1) g
        where p.status = 'created' and p.transfer_id is null and p.sent_at is not null and g.result = 'varios' and ($1::text[] is null or p.city_id = any($1::text[]))
        order by p.created_at, p.id limit 20`, [C, s.id]),
    db().query<RevVarios>(
      `select v.id::text, v.payout_id::text as pago, v.transfer_id as tr, v.amount_cents as monto, v.status as st, v.last_error as err, v.city_id as ciudad,
              to_char(v.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at
         from driver_payout_extra_reversals v
        where (v.status = 'failed' or (v.status = 'pending' and v.created_at < now() - interval '2 minutes')) and ($1::text[] is null or v.city_id = any($1::text[]))
        order by v.created_at desc, v.id desc limit 20`, [C]),
  ]);
  return { pagos: p.rows.map(({ found, ...x }) => ({ ...x, hallados: (found ?? []).map((h) => ({ id: h.id, centavos: h.centavos, creado: h.creado ?? null })) })), reversiones: r.rows };
}

export async function revertirVarios(s: Staff, pago: string, nota: string, E2: (a: string, b: string) => string = (a) => a): Promise<Res> {
  // 11 dic (QA6) · La nota con la regla de lib/dinero-comun (sin caracteres de control; más de 500 se rechaza, no se recorta). Guardián dineroEntradaEstricta.
  const nm = motivoDinero(nota, { min: 4, max: 500, etiqueta: "nota" });
  if (!nm.ok) return { ok: false, msg: E2(nm.msg.es, nm.msg.en) };
  const n = nm.m;
  if (!/^\d{1,18}$/.test(pago)) return { ok: false, msg: E2("Ese pago no existe.", "That payout does not exist.") };
  const { HORAS_LLAVE_STRIPE } = await import("./cobros");
  const p = (await db().query<{ u: string; acct: string; monto: number; ciudad: string; st: string; tr: string | null; gref: string | null; vieja: boolean }>(
    `select user_id::text as u, stripe_account_id as acct, amount_cents as monto, city_id as ciudad, status as st, transfer_id as tr, gateway_ref as gref,
            sent_at is not null and coalesce(key_from, sent_at) <= now() - make_interval(hours => $3::int) as vieja
       from driver_payouts where id = $1::bigint and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))`, [pago, s.cities, HORAS_LLAVE_STRIPE])).rows[0];
  if (!p) return { ok: false, msg: E2("Ese pago no existe (o no es de tus ciudades).", "That payout does not exist (or is not in your cities).") };
  if (await esSuPersona(db(), s.id, p.u)) return { ok: false, msg: E2("Ese pago es de tu cuenta, o de una que se juntó con la tuya: lo decide otra persona del equipo.", "That payout belongs to your account, or one merged with yours: another team member decides it.") };
  if (p.st !== "created" || p.tr) return { ok: false, msg: E2("Ese pago ya quedó con su transferencia: no hay nada que revertir desde aquí.", "That payout already has its transfer: there is nothing to reverse from here.") };
  if (!p.gref || !p.vieja) return { ok: false, msg: E2("Todavía se manda con su llave: se cierra solo.", "It is still sent with its key: it closes by itself.") };
  // (1) La pasarela otra vez (fuera de cualquier transacción, anotada con quien la pidió): se decide con ESTO, no con la pantalla.
  const K = await import("./consulta-pasarela");
  const det: import("./consulta-pasarela").Detalle = { hallados: [], check: null };
  const resultado = await K.consultar({ tabla: "driver_payouts", id: pago, monto: p.monto, ciudad: p.ciudad, negocio: null, grupo: `drvpago-${pago}`, medio: "transfer", objeto: p.acct }, { origen: "equipo", staff: s.id }, det);
  if (resultado === "sin_respuesta") return { ok: false, msg: E2("Stripe no contestó la consulta: no se cambió nada. Prueba en un momento.", "Stripe did not answer the query: nothing changed. Try again in a moment.") };
  if (resultado !== "varios") return { ok: false, msg: E2(`Stripe ahora dice que ${K.RESULTADO[resultado].es}: no hay varias que revertir (el pago sigue por su camino).`, `Stripe now says ${K.RESULTADO[resultado].en}: there are not several to reverse (the payout goes on its way).`) };
  // El simulador y Stripe traen hasta MAX_DETALLE en orden; con más, la lista podría venir a medias: no se decide con ella.
  if (det.hallados.length > K.MAX_DETALLE) return { ok: false, msg: E2("Stripe tiene demasiadas para decidir desde aquí: míralo en Stripe.", "Stripe has too many to decide from here: check it in Stripe.") };
  const H = K.enOrden(det.hallados);
  if (H.some((h) => h.estado !== "hecho" || !/^tr_[A-Za-z0-9_-]{3,250}$/.test(h.id))) return { ok: false, msg: E2("Stripe tiene una que no es una transferencia hecha: míralo en Stripe.", "Stripe has one that is not a completed transfer: check it in Stripe.") };
  const vale = H.find((h) => h.centavos === p.monto);
  if (!vale) return { ok: false, msg: E2(`Ninguna tiene el monto del pago (${money(p.monto)}): no se toca. Míralo en Stripe.`, `None has the payout amount (${money(p.monto)}): nothing is touched. Check it in Stripe.`) };
  const sobra = H.filter((h) => h.id !== vale.id);
  const { auditar } = await import("./admin");
  // (2) Una vez, en una transacción, con el pago tomado.
  const d = await tx(async (c): Promise<{ msg: Bi } | { revs: string[] }> => {
    const u = await c.query(`select 1 from driver_payouts where id = $1::bigint and status = 'created' and transfer_id is null for update`, [pago]);
    if (!u.rowCount) return { msg: { es: "Ya lo decidió otra persona del equipo (o el pago ya siguió su camino).", en: "Another team member already decided it (or the payout already went on its way)." } };
    // 9w-12o2 · Con la hora en que Stripe creó la que vale (lo que dijo ESTA consulta): la conciliación la cuenta ese día.
    await c.query(`update driver_payouts set transfer_id = $2, stripe_transferred_at = $3::timestamptz where id = $1::bigint and status = 'created' and transfer_id is null`, [pago, vale.id, vale.creado ?? null]);
    const revs: string[] = [];
    for (const h of sobra) {
      const g = (await c.query<{ id: string }>(
        `insert into driver_payout_extra_reversals (payout_id, city_id, kept_transfer_id, transfer_id, amount_cents, stripe_created_at, idem_key, check_id, staff_id, note)
         values ($1::bigint, $2, $3, $4, $5, $9::timestamptz, 'drvrevx-0', $6::bigint, $7::uuid, $8) on conflict (transfer_id) do nothing returning id::text`,
        [pago, p.ciudad, vale.id, h.id, h.centavos, det.check, s.id, n, h.creado ?? null])).rows[0];
      if (g) revs.push(g.id);
    }
    await auditar(c, { actor: s.id, action: "repartidor.pago.revertir_varios", targetKind: "driver_payout", targetId: pago, city: p.ciudad, reason: n,
      after: { stripe_dijo: resultado, consulta: det.check, vale: `${vale.id} ${money(vale.centavos)}`, revertir: sobra.map((h) => `${h.id} ${money(h.centavos)}`), reversiones: revs } });
    const al = (await c.query<{ id: string }>(`select id::text from money_alerts where kind = 'gateway_review' and subject_id = $1`, [`driver_payouts:${pago}`])).rows[0];
    if (al) await (await import("./dinero-alertas")).notaEnTx(c, al.id, s.id, n);
    return { revs };
  });
  if (!("revs" in d)) return { ok: false, msg: E2(d.msg.es, d.msg.en) };
  // (3) Cada reversión a Stripe con su llave.
  let salio = 0, camino = 0, no = 0;
  for (const id of d.revs) { const r = await ejecutarReversionVarios(id); if (r === "done") salio++; else if (r === "pending") camino++; else no++; }
  const total = money(sobra.reduce((a, h) => a + h.centavos, 0));
  return { ok: true, msg: E2(
    `Decidido: el pago sigue con ${vale.id} hacia su banco. Se revierten ${sobra.length} (${total}): ${salio} hecha${salio === 1 ? "" : "s"}${camino ? `, ${camino} en camino (Stripe no contestó: el barrido la termina con la misma llave)` : ""}${no ? `, ${no} que Stripe rechazó (alerta aparte: míralo en Stripe)` : ""}. Quedó en la auditoría.`,
    `Decided: the payout goes on to their bank with ${vale.id}. ${sobra.length} reversed (${total}): ${salio} done${camino ? `, ${camino} on the way (Stripe did not answer: the sweep finishes it with the same key)` : ""}${no ? `, ${no} that Stripe declined (separate alert: check it in Stripe)` : ""}. It's in the audit log.`) };
}

/* La reversión de una transferencia que sobró: a Stripe con su llave mientras la recuerda; el «sí» se cierra una vez; sin respuesta sigue en camino (a los 5
   intentos, alerta); un «no» de Stripe, fallida con su alerta; pasada la llave, se le pregunta a Stripe. */
type Rx = { id: string; st: "pending" | "done" | "failed"; amt: number; idem: string; kn: number; tr: string; vieja: boolean; n: number; city: string; pago: string; gref: string | null; err: string | null };
const leerRx = async (id: string) => (await db().query<Rx>(
  `select v.id::text, v.status as st, v.amount_cents as amt, v.idem_key as idem, v.key_n as kn, v.transfer_id as tr, v.attempts as n, v.city_id as city, v.payout_id::text as pago,
          v.gateway_ref as gref, v.last_error as err, v.sent_at is not null and coalesce(v.key_from, v.sent_at) <= now() - make_interval(hours => $2::int) as vieja
     from driver_payout_extra_reversals v where v.id = $1::bigint`, [id, HORAS_LLAVE])).rows[0];
const alertaRx = (r: Rx, d: Bi) => import("./dinero-alertas").then((A) => A.alertar("transfer_reversal_stuck", `driver_payout_extra_reversals:${r.id}`, { monto: r.amt, ciudad: r.city, detalle: d })).catch(() => false);
export async function ejecutarReversionVarios(id: string): Promise<"done" | "pending" | "failed"> {
  const r = /^\d{1,18}$/.test(id) ? await leerRx(id) : undefined;
  if (!r || r.st !== "pending") return r?.st ?? "failed";
  if (r.vieja) return (await resolverReversionVarios(r.id, { origen: "barrido" })).st;
  const m = (await db().query<{ gref: string | null }>(
    `update driver_payout_extra_reversals set gateway_ref = case when sent_at is null then 'driver_payout_extra_reversals:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()), last_sent_at = greatest(last_sent_at, now()) where id = $1::bigint and status = 'pending' and (sent_at is null or coalesce(key_from, sent_at) > now() - make_interval(hours => $2::int)) returning gateway_ref as gref`, [r.id, HORAS_LLAVE])).rows[0];
  if (!m) return "pending";
  const { llaveDe } = await import("./cobros");
  const x = await pasarela.revertirTransferencia(r.tr, r.amt, llaveDe(r.idem, r.kn), { tl_intencion: m.gref ?? `driver_payout_extra_reversals:${r.id}`, driver_payout: r.pago })
    .catch(() => ({ ok: false as const, id: undefined, codigo: "error" }));
  if (x.ok && x.id) return (await cerrarReversionVarios(r, x.id, false)) ? "done" : (await leerRx(r.id))?.st ?? "pending";
  const codigo = String(x.codigo ?? "error").slice(0, 60);
  await db().query(`update driver_payout_extra_reversals set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending'`, [r.id, codigo]);
  if (SIN_RESPUESTA.has(codigo) || codigo === "modo" || codigo === "apagado") {
    if (r.n + 1 >= 5) await alertaRx(r, { es: `La reversión de ${money(r.amt)} que sobró del pago ${r.pago} a un repartidor (${r.tr}) no sale (${codigo}). El barrido la sigue intentando con la misma llave.`,
      en: `The reversal of ${money(r.amt)} left over from driver payout ${r.pago} (${r.tr}) is not going through (${codigo}). The sweep keeps trying with the same key.` });
    return "pending";
  }
  return fallarRx(r, codigo, false);
}
async function cerrarReversionVarios(r: Rx, trr: string, porConsulta: boolean): Promise<boolean> {
  const ok = await tx(async (c) => {
    const u = await c.query(`update driver_payout_extra_reversals set status = 'done', stripe_reversal_id = $2, last_error = null where id = $1::bigint and status = 'pending'`, [r.id, trr]);
    if (!u.rowCount) return false;
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'repartidor.pago.sobra_revertida', 'driver_payout', $1, $2, $3::jsonb)`,
      [r.pago, r.city, JSON.stringify({ monto: money(r.amt), transferencia: r.tr, reversion: trr, intencion: `driver_payout_extra_reversals:${r.id}`, ...(porConsulta ? { origen: "consulta a la pasarela" } : {}) })]);
    return true;
  });
  if (ok) await (await import("./consulta-pasarela")).cerrarAlertaSola("transfer_reversal_stuck", `driver_payout_extra_reversals:${r.id}`, { es: `Cerrada sola: Stripe hizo la reversión (${trr}).`, en: `Closed by itself: Stripe made the reversal (${trr}).` }).catch(() => false);
  return ok;
}
async function fallarRx(r: Rx, codigo: string, porConsulta: boolean): Promise<"failed" | "pending"> {
  const u = await tx(async (c) => {
    const x = await c.query(`update driver_payout_extra_reversals set status = 'failed', last_error = left($2, 120) where id = $1::bigint and status = 'pending'`, [r.id, codigo]);
    if (x.rowCount && porConsulta) await (await import("./consulta-pasarela")).auditarCierre(c, "driver_payout_extra_reversals", r.id, r.city, { estado: "fallida", de: r.tr });
    return !!x.rowCount;
  });
  if (!u) return (await leerRx(r.id))?.st === "failed" ? "failed" : "pending";
  await alertaRx(r, { es: `Stripe dijo que no (${codigo}) a revertir ${money(r.amt)} que sobró del pago ${r.pago} a un repartidor (${r.tr}): el dinero sigue en su cuenta de Stripe. Míralo en Stripe con la persona.`,
    en: `Stripe said no (${codigo}) to reversing ${money(r.amt)} left over from driver payout ${r.pago} (${r.tr}): the money is still in their Stripe account. Check it in Stripe with the person.` });
  return "failed";
}
/* Pasada la llave: se le pregunta a Stripe entre las reversiones de ESA transferencia, por su dato, y se cierra con eso. «No llegó» (con su dato y pasado el
   margen): la llave vuelve a valer (key_n + 1, la base lo deja una vez por ventana) y se manda otra vez. Lo demás sigue en camino. */
export async function resolverReversionVarios(id: string, o: import("./consulta-pasarela").Origen): Promise<{ resultado: import("./consulta-pasarela").Resultado | null; st: "done" | "pending" | "failed" }> {
  const r = /^\d{1,18}$/.test(id) ? await leerRx(id) : undefined;
  if (!r || r.st !== "pending" || !r.vieja || !r.gref) return { resultado: null, st: r?.st ?? "failed" };
  const K = await import("./consulta-pasarela");
  if (o.origen === "barrido" && !(await K.tocaConsultar("driver_payout_extra_reversals", id))) return { resultado: null, st: "pending" };
  const resultado = await K.consultar({ tabla: "driver_payout_extra_reversals", id, monto: r.amt, ciudad: r.city, negocio: null, medio: "reversal", objeto: r.tr }, o);
  const v = await K.veredicto("driver_payout_extra_reversals", id);
  if (resultado === "hecho" && v?.stripe) return { resultado, st: (await cerrarReversionVarios(r, v.stripe, true)) ? "done" : (await leerRx(id))?.st ?? "pending" };
  if (resultado === "fallido") return { resultado, st: await fallarRx(r, "consulta:fallido", true) };
  if (resultado === "no_hallado" && v?.noLlego) {
    const u = await db().query(`update driver_payout_extra_reversals set key_n = key_n + 1, key_from = now() where id = $1::bigint and status = 'pending' and key_n = $2`, [id, r.kn]);
    if (u.rowCount) return { resultado, st: await ejecutarReversionVarios(id) };
  }
  return { resultado, st: "pending" };
}
/* El barrido (parte de «pagosRepartidor»): las que siguen en camino, las más viejas primero; cada una por su cuenta (un error no tapa a las demás). */
export async function barrerReversionesVarios(): Promise<number> {
  const L = (await db().query<{ id: string }>(
    `select v.id::text from driver_payout_extra_reversals v where v.status = 'pending' and v.created_at < now() - interval '2 minutes' order by coalesce(v.key_from, v.created_at), v.id limit 100`)).rows;
  let n = 0;
  await (await import("./barrido-uno")).cadaUno("reversionesVarios", L, (x) => `reversion ${x.id}`, async (x) => { if ((await ejecutarReversionVarios(x.id)) === "done") n++; });
  return n;
}

/* ════════════════════ 9w-12r1 · «Elegir cuál vale» del dinero del repartidor (0310) ════════════════════
   LAUNCH «Con "varias" en Stripe y una ya hecha, la reversión o devolución del dinero del repartidor queda retenida sin salida (9w-12p2)». La devolución de un
   tramo o la reversión de un pago fallido con VARIAS en Stripe y una hecha no se resuelven a mano (el dinero se contaría dos veces: 0307) ni se cerraban solas.
   Aquí, con lo que Stripe dijo en la consulta que el SERVIDOR acaba de hacer (decidirRevision, nunca lo que mande la pantalla), una persona del equipo elige
   cuál vale (solo «vale»: devuelven dinero; lo que salió de más no se deshace con otra, queda en la auditoría para verlo con la persona). En UNA transacción,
   con la intención bloqueada: la decisión (gateway_reviews, una vez por intención: la base lo impone), la intención hecha con ESE id (la devolución suma al
   cobro; la reversión ata el pago y suelta lo retenido del repartidor, una sola vez: la misma sentencia solo pasa de pendiente o fallida a hecha), la
   auditoría y la nota que cierra la alerta. La base no deja cerrarla con otro id mientras la última consulta diga «varios» (dinero_varios_solo_con_revision).
   Dos personas a la vez: la segunda espera el candado y encuentra la intención cerrada («Ya lo decidió otra persona»). Guardián variasRepartidorEligeCualVale. */
async function decidirRepartidor(s: Staff, a: { alerta: string; ciudad: string | null; sujeto: string }, t: "leg_charge_refunds" | "driver_payout_reversals", id: string, x: Int, elegido: string, n: string,
  resultado: string, det: import("./consulta-pasarela").Detalle, E2: (a: string, b: string) => string): Promise<Res> {
  const sobra = det.hallados.filter((h) => h.estado === "hecho" && h.id !== elegido);
  const { auditar } = await import("./admin");
  let d: { msg: string } | { ok: true };
  try {
    d = await tx(async (c): Promise<{ msg: string } | { ok: true }> => {
      const r = t === "leg_charge_refunds"
        ? (await c.query<{ tramo: string | null }>(`select k.leg_id::text as tramo from leg_charge_refunds z join leg_charges k on k.id = z.charge_id where z.id = $1::bigint and z.status = 'pending' and z.manual_at is null for update of z`, [id])).rows[0]
        : (await c.query<{ pago: string }>(`select payout_id::text as pago from driver_payout_reversals where id = $1::bigint and status in ('pending', 'failed') and manual_at is null for update`, [id])).rows[0];
      if (!r) return { msg: (await c.query(`select 1 from gateway_reviews where subject_kind = $1 and subject_id = $2::bigint`, [t, id])).rowCount ? "Ya lo decidió otra persona del equipo." : "Ya no está en camino: se cerró." };
      const rv = (await c.query<{ id: string }>(
        `insert into gateway_reviews (subject_kind, subject_id, alert_id, check_id, decision, stripe_id, amount_cents, staff_id, note, city_id)
         values ($1, $2::bigint, $3::bigint, $4::bigint, 'vale', $5, $6, $7::uuid, $8, (select id from cities where id = $9::text))
         on conflict (subject_kind, subject_id) do nothing returning id::text`, [t, id, a.alerta, det.check, elegido, x.monto, s.id, n, x.ciudad])).rows[0];
      if (!rv) return { msg: "Ya lo decidió otra persona del equipo." };
      if (t === "leg_charge_refunds") {
        await c.query(`update leg_charge_refunds set status = 'done', stripe_refund_id = $2, last_error = null where id = $1::bigint and status = 'pending' and manual_at is null`, [id, elegido]);
        await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'repartidor.devolucion_hecha', 'leg_charge', $1, $2, $3::jsonb)`,
          [(r as { tramo: string | null }).tramo, x.ciudad, JSON.stringify({ devolucion: id, monto: money(x.monto), refund: elegido, intencion: `leg_charge_refunds:${id}`, revision: rv.id })]);
      } else {
        await c.query(`update driver_payout_reversals set status = 'done', stripe_reversal_id = $2, last_error = null where id = $1::bigint and status in ('pending', 'failed') and manual_at is null`, [id, elegido]);
        await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'repartidor.pago_revertido', 'driver_payout', $1, $2, $3::jsonb)`,
          [(r as { pago: string }).pago, x.ciudad, JSON.stringify({ monto: money(x.monto), reversion: elegido, intencion: `driver_payout_reversals:${id}`, revision: rv.id })]);
      }
      await auditar(c, { actor: s.id, action: "dinero.alerta.decidir", targetKind: "money_alert", targetId: a.alerta, city: a.ciudad, reason: n,
        after: { intencion: a.sujeto, decision: `vale ${elegido}`, stripe_dijo: resultado, hallados: det.hallados.map((h) => `${h.id} ${money(h.centavos)} ${h.estado}`),
          salio_de_mas: sobra.map((h) => `${h.id} ${money(h.centavos)}`), consulta: det.check } });
      await (await import("./dinero-alertas")).notaEnTx(c, a.alerta, s.id, n);
      return { ok: true };
    });
  } catch (e) {
    if (/unique|duplicate/i.test(String((e as Error)?.message))) return { ok: false, msg: E2("Ese id de Stripe ya cerró otra intención: míralo en Stripe.", "That Stripe id already closed another intent: check it in Stripe.") };
    throw e;
  }
  if (!("ok" in d)) return { ok: false, msg: d.msg };
  // La alerta hermana («sin respuesta») se cierra sola: la intención ya está hecha.
  const K = await import("./consulta-pasarela");
  await K.cerrarAlertaSola(t === "leg_charge_refunds" ? "refund_stuck" : "transfer_reversal_stuck", `${t}:${id}`, { es: `Cerrada sola: el equipo eligió cuál vale (${elegido}).`, en: `Closed by itself: the team chose which one counts (${elegido}).` }).catch(() => false);
  const de = sobra.length ? E2(` Salió de más en Stripe: ${sobra.map((h) => `${h.id} ${money(h.centavos)}`).join(", ")} (no se deshace desde aquí; míralo con ${t === "leg_charge_refunds" ? "quien pagó" : "el repartidor"}).`,
    ` Stripe has extra: ${sobra.map((h) => `${h.id} ${money(h.centavos)}`).join(", ")} (not undone from here; sort it out with ${t === "leg_charge_refunds" ? "the payer" : "the driver"}).`) : "";
  return { ok: true, msg: (t === "leg_charge_refunds"
    ? E2(`Decidido: vale ${elegido}; la devolución quedó hecha con esa, una vez.`, `Decided: ${elegido} counts; the refund is done with it, once.`)
    : E2(`Decidido: vale ${elegido}; la reversión quedó hecha con esa y lo retenido del repartidor se soltó, una vez.`, `Decided: ${elegido} counts; the reversal is done with it and the driver’s held money was released, once.`)) + de + E2(" Quedó en la auditoría.", " It’s in the audit log.") };
}
