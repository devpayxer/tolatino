/* EVENTOS QUE ESCUCHA (al conectar Stripe de verdad, el endpoint del webhook se suscribe a TODOS, también a los de las cuentas conectadas;
   la misma lista está en docs/ayuda/admin-conciliacion.md › «Los eventos del webhook». Guardián webhookEventosEscritos: un `case` que no esté
   aquí y en la ayuda pone rojo):
     account.updated · payment_intent.canceled · payment_intent.succeeded · payment_intent.amount_capturable_updated · charge.refunded ·
     charge.refund.updated · charge.dispute.created · charge.dispute.updated · charge.dispute.closed · payout.created · payout.updated ·
     payout.paid · payout.failed · payout.canceled
   FIN DE LA LISTA */
import "server-only";
import { db, tx } from "@/lib/db";
import { cerrarDisputa, registrarDisputa } from "@/lib/disputas";

/* Los eventos de Stripe (webhook: app/api/stripe/webhook/route.ts, que solo verifica la firma y llama aquí). Cada evento se guarda una vez y se aplica al
   libro propio: la cuenta del negocio, cobros cancelados o capturados fuera de la app, devoluciones (también la que Stripe da por fallida después:
   charge.refund.updated) y disputas. El dinero lo decide nuestro libro; Stripe solo confirma.
   3 dic (0267, LAUNCH 9t «el webhook de Stripe que falla no se vuelve a procesar») · Antes el evento se anotaba con «on conflict do nothing» y el reintento
   de Stripe de uno que había fallado (o cuyo proceso murió entre anotarlo y aplicarlo) recibía 200 «repetido» sin aplicarse NUNCA. Ahora:
   - procesarEvento: lo anota (una vez) y lo RECLAMA (reclamar: un update atómico sobre stripe_events, solo si no está procesado y nadie lo tiene, o su
     reclamo tiene más de RECLAMO_MIN minutos: un proceso que murió); sin reclamo, «repetido» si ya se procesó (200) u «ocupado» si otro lo está
     aplicando (409: Stripe lo reintenta). Si aplicar lanza, suelta el reclamo y anota el error (500: Stripe lo reintenta y esta vez SE APLICA).
   - aplicar es idempotente en cada evento (los update miran el estado; las continuaciones de una verificación leen el suyo; la devolución fallida
     vuelve a mirar su alerta).
   - barrerEventos (barrido central, tarea «stripeEventos»): los que siguen sin procesar a los ESPERA_MIN minutos se aplican con el mismo reclamo; si un
     evento pasa de TOPE_INTENTOS intentos, alerta webhook_stuck al equipo de dinero (una vez; se cierra sola al aplicarse). Stripe deja de
     reintentar a los 3 días: el barrido no.
   Guardián webhookSeReprocesa; al revés: alrevesWebhookReproceso; con la base: pruebas/e2e/webhook9t.cjs. */
/* 3 dic (revisión de Fable de e59d2ad):
   - M1 · Un evento viejo reaplicado (o que Stripe entrega fuera de orden) no pisa un estado más nuevo: los que DICEN el estado de un objeto
     (ESTADO_POR_OBJETO: la cuenta, la disputa, el payout) no se aplican si ya se procesó otro del MISMO objeto creado después (Stripe: `created`);
     quedan procesados con la nota «superado». Mientras uno de esos se mira y se aplica, el objeto queda tomado (candado de sesión por objeto): el más nuevo
     no se cuela en medio. Los demás (SIN_ORDEN) no dependen del orden: cada uno mira su estado en el libro. Todo `case` está en una de las dos listas.
   - M3 · Soltar el reclamo y marcarlo procesado solo si el reclamo sigue siendo de quien lo tomó (claimed_at devuelto).
   - M5 · El barrido espera más entre intentos (ESPERA_MIN, el doble cada vez, hasta ESPERA_MAX_MIN); el que ya llegó a TOPE_INTENTOS (con su alerta)
     no deja la tarea roja: la alerta ya lo dice, y los fallos nuevos se siguen viendo.
   - M2 · Los eventos sin procesar de antes de la 0267 quedaron apartados (parked_at) con su alerta: el barrido no los toma (una entrega de Stripe sí). */
export type Ev = { id: string; type: string; account?: string; created?: number; data: { object: Record<string, unknown> } };
export type Procesado = "aplicado" | "repetido" | "ocupado" | "error";
export const RECLAMO_MIN = 5, ESPERA_MIN = 10, TOPE_INTENTOS = 8, ESPERA_MAX_MIN = 360;
export const ESTADO_POR_OBJETO: ReadonlySet<string> = new Set(["account.updated", "charge.dispute.created", "charge.dispute.updated", "charge.dispute.closed",
  "payout.created", "payout.updated", "payout.paid", "payout.failed", "payout.canceled"]);
export const SIN_ORDEN: ReadonlySet<string> = new Set(["payment_intent.canceled", "payment_intent.succeeded", "payment_intent.amount_capturable_updated", "charge.refunded",
  "charge.refund.updated"]);
const objetoDe = (ev: Ev) => (typeof ev.data?.object?.id === "string" ? (ev.data.object.id as string).slice(0, 200) : null);
const creadoDe = (ev: Ev) => (Number.isFinite(ev.created) ? Math.trunc(ev.created as number) : null);

export async function procesarEvento(ev: Ev, cuerpo: string): Promise<Procesado> {
  await db().query(`insert into stripe_events (id, type, account, payload, object_id, stripe_created) values ($1, $2, $3, $4::jsonb, $5, $6::bigint) on conflict (id) do nothing`,
    [ev.id, ev.type, ev.account ?? null, cuerpo, objetoDe(ev), creadoDe(ev)]);
  return reclamarYAplicar(ev);
}

/* El reclamo y la aplicación de un evento ya anotado (la entrega de Stripe o el barrido). */
export async function reclamarYAplicar(ev: Ev): Promise<Procesado> {
  const r = (await db().query<{ intentos: number; reclamo: string }>(
    `update stripe_events set claimed_at = clock_timestamp(), tried_at = clock_timestamp(), attempts = attempts + 1
      where id = $1 and processed_at is null and (claimed_at is null or claimed_at < now() - make_interval(mins => $2::int)) returning attempts as intentos, claimed_at::text as reclamo`, [ev.id, RECLAMO_MIN])).rows[0];
  if (!r) {
    const e = (await db().query<{ hecho: boolean }>(`select processed_at is not null as hecho from stripe_events where id = $1`, [ev.id])).rows[0];
    return e?.hecho ? "repetido" : "ocupado";
  }
  const obj = ESTADO_POR_OBJETO.has(ev.type) ? objetoDe(ev) : null;
  const k = obj ? await db().connect() : null;
  try {
    if (k) await k.query(`select pg_advisory_lock(hashtext('stripe-objeto:' || $1))`, [obj]);
    let nota: string | null = null;
    try {
      if (obj && await superado(ev, obj)) nota = "superado: ya se aplicó un evento más nuevo del mismo objeto";
      else await aplicar(ev);
    } catch (e) {
      // Suelta el reclamo (solo si sigue siendo suyo): el reintento de Stripe (o el barrido) lo vuelve a tomar sin esperar los RECLAMO_MIN minutos.
      await db().query(`update stripe_events set error = $2, claimed_at = null where id = $1 and claimed_at = $3::timestamptz and processed_at is null`,
        [ev.id, String((e as Error)?.message ?? e).slice(0, 300), r.reclamo]);
      return "error";
    }
    // Procesado solo si el reclamo sigue siendo suyo (si pasó de RECLAMO_MIN y otro lo tomó, lo marca ese; aplicar es idempotente).
    await db().query(`update stripe_events set processed_at = now(), error = $3, claimed_at = null where id = $1 and claimed_at = $2::timestamptz and processed_at is null`, [ev.id, r.reclamo, nota]);
  } finally {
    if (k) { await k.query(`select pg_advisory_unlock(hashtext('stripe-objeto:' || $1))`, [obj]).catch(() => undefined); k.release(); }
  }
  // El que llegó a alertar (webhook_stuck) se cierra solo al aplicarse (y, si esto se corta, cerrarAlertasResueltas lo cierra).
  if (r.intentos > 1) await (await import("@/lib/dinero-alertas")).cerrarAlertaSola("webhook_stuck", ev.id, CERRADA_EVENTO).catch(() => false);
  return "aplicado";
}
export const CERRADA_EVENTO = { es: "Cerrada sola: el evento de Stripe se aplicó en un reintento.", en: "Closed by itself: the Stripe event was applied on a retry." };

/* M1 · ¿Ya se procesó otro evento del mismo objeto (de los que dicen su estado) creado DESPUÉS que este? Sin `created` (un evento sin fecha), no se sabe:
   se aplica. Con la misma fecha, también (no se puede decir cuál es el último). */
async function superado(ev: Ev, obj: string): Promise<boolean> {
  const creado = creadoDe(ev);
  if (creado === null) return false;
  return !!(await db().query(`select 1 from stripe_events where object_id = $1 and processed_at is not null and stripe_created > $2::bigint and id <> $3 and type = any($4::text[]) limit 1`,
    [obj, creado, ev.id, [...ESTADO_POR_OBJETO]])).rowCount;
}

/* El barrido de los eventos que siguen sin aplicar (una entrega que falló y Stripe todavía no reintentó, o que ya no reintenta; un proceso que murió entre
   anotarlo y aplicarlo): cada uno por su cuenta (barrido-uno), con el mismo reclamo; los que pasan de TOPE_INTENTOS, alerta al equipo de dinero. Los de
   menos intentos primero y por tandas sin repetir (porTandas): los que fallan siempre no le quitan el turno a los nuevos. M5 · Cada uno espera más entre
   intentos (ESPERA_MIN, el doble cada vez, hasta ESPERA_MAX_MIN) y el que ya tiene su alerta no deja la tarea roja. M2 · Los apartados (parked_at) no.
   solo: los ids de los eventos a mirar (las pruebas, que no deben tocar los de las demás). */
export async function barrerEventos(o: { solo?: string[] } = {}): Promise<number> {
  type Pend = { id: string; type: string; account: string | null; payload: Ev; intentos: number; error: string | null };
  let n = 0;
  const U = await import("./barrido-uno"), B = new U.Fallos("stripeEventos");
  await U.porTandas(B, 50, async (vistos) => (await db().query<Pend>(
    `select id, type, account, payload, attempts as intentos, error from stripe_events
      where processed_at is null and received_at < now() - make_interval(mins => $1::int) and (claimed_at is null or claimed_at < now() - make_interval(mins => $2::int))
        and parked_at is null and (tried_at is null or tried_at < now() - make_interval(mins => least($4::float8, $1::float8 * power(2, greatest(attempts - 1, 0)))::int))
        and ($5::text[] is null or id = any($5::text[]))
        and not (id = any($3::text[]))
      order by attempts, received_at, id limit 50`, [ESPERA_MIN, RECLAMO_MIN, vistos, ESPERA_MAX_MIN, o.solo ?? null])).rows, (x) => `evento ${x.id}`, async (x) => {
    const r = await reclamarYAplicar({ ...x.payload, id: x.id, type: x.type, ...(x.account ? { account: x.account } : {}) });
    if (r === "aplicado") { n++; return; }
    if (r !== "error") return;
    const e = (await db().query<{ intentos: number; error: string | null }>(`select attempts as intentos, error from stripe_events where id = $1`, [x.id])).rows[0];
    if ((e?.intentos ?? 0) >= TOPE_INTENTOS) {
      await (await import("@/lib/dinero-alertas")).alertar("webhook_stuck", x.id, { monto: 0, detalle: {
        es: `El evento de Stripe ${x.id} (${x.type}) no se pudo aplicar después de ${e!.intentos} intentos (último error: ${(e!.error ?? "sin detalle").slice(0, 160)}). El libro no lo tiene: míralo en Stripe; el barrido lo sigue intentando, cada vez más espaciado.`,
        en: `Stripe event ${x.id} (${x.type}) could not be applied after ${e!.intentos} attempts (last error: ${(e!.error ?? "no detail").slice(0, 160)}). Our ledger does not have it: check it in Stripe; the sweep keeps trying, further apart each time.` } });
      // Con su alerta abierta (el equipo ya lo sabe), no deja la tarea roja: la tarea dice los fallos nuevos.
      console.error(`[barrido] stripeEventos · evento ${x.id}: sigue sin aplicarse (alerta webhook_stuck)`);
      return;
    }
    throw new Error(`no se aplicó (${(e?.error ?? "error").slice(0, 120)})`);
  }, { clave: (x) => x.id });
  B.fin();
  return n;
}

export async function aplicar(ev: Ev) {
  const o = ev.data.object;
  switch (ev.type) {
    case "account.updated": {
      const req = (o.requirements as { currently_due?: string[] } | undefined)?.currently_due ?? [];
      const ext = (o.external_accounts as { data?: { last4?: string }[] } | undefined)?.data?.[0]?.last4 ?? null;
      const cargos = !!o.charges_enabled, pagos = !!o.payouts_enabled;
      await db().query(`update stripe_accounts set charges_enabled = $2, payouts_enabled = $3, requirements = $4::jsonb, bank_last4 = coalesce($5, bank_last4),
                               status = case when $2 and $3 and jsonb_array_length($4::jsonb) = 0 then 'enabled' when $2 or jsonb_array_length($4::jsonb) > 0 then 'restricted' else 'pending' end, updated_at = now()
                         where stripe_account_id = $1`, [String(o.id), cargos, pagos, JSON.stringify(req.slice(0, 20)), ext]);
      // La cuenta propia de una silla rentada (3d).
      await db().query(`update member_payout_accounts set charges_enabled = $2, payouts_enabled = $3, requirements = $4::jsonb, bank_last4 = coalesce($5, bank_last4),
                               status = case when $2 and $3 and jsonb_array_length($4::jsonb) = 0 then 'enabled' when $2 or jsonb_array_length($4::jsonb) > 0 then 'restricted' else 'pending' end, updated_at = now()
                         where stripe_account_id = $1`, [String(o.id), cargos, pagos, JSON.stringify(req.slice(0, 20)), ext]);
      return;
    }
    case "payment_intent.canceled":
      await tx(async (c) => {
        const p = (await c.query<{ op: string }>(`update payments set status = 'released', released_at = coalesce(released_at, now()), updated_at = now() where stripe_payment_intent = $1 and status = 'held' returning operation_id::text as op`, [String(o.id)])).rows[0];
        if (p) await c.query(`update operations set pay_status = 'released' where id = $1::bigint`, [p.op]);
      });
      return;
    case "payment_intent.succeeded":
      {
        // 28 nov (LAUNCH 9q) · También el COBRO de una renta al recogerla que el banco pidió autenticar (captura automática): la renta sigue sola con ese
        // cobro (una vez: solo quien la pasa a verificada; la hoja que llega después, otro evento o el barrido la encuentran hecha).
        // 29 nov (LAUNCH 9q) · «Un día más» y los días tarde (kind 'renta', base «-cobro») siguen por el mismo camino; el mes del plan del Hogar (kind 'plan'),
        // por el suyo (planes › trasVerificacionPlan), una vez.
        // 29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · Y la renovación sola de un patrocinio (kind 'patrocinio'): se renueva con ese cobro por
        // su vencimiento (patrocinio › trasVerificacionPat), una vez.
        // 3 dic (0267, webhook que se reprocesa) · Una entrega que pasó la verificación a 'verificada' y se cortó antes de su continuación (o cuya continuación
        // lanzó) se reprocesa: la que ya está 'verificada' sigue igual. Cada continuación lee su estado y no repite (la renovación por la llave de su
        // evento; renta, plan y patrocinio por su intención, que encuentran cerrada si otro ya la siguió). Guardián webhookSeReprocesa.
        const a = (await db().query<{ biz: string; kind: string }>(
          `with u as (update payment_actions set status = 'verificada' where pi = $1::text and status = 'pendiente' and kind in ('renovacion', 'renta', 'plan', 'patrocinio') returning business_id as biz, kind)
           select biz, kind from u union all
           select business_id, kind from payment_actions where pi = $1::text and status = 'verificada' and kind in ('renovacion', 'renta', 'plan', 'patrocinio') limit 1`, [String(o.id)])).rows[0];
        // 3 dic (M4) · Si el aviso al dueño no queda, el evento falla y el reintento lo manda (completarRenovacion lo vuelve a pedir con su llave).
        if (a?.kind === "renovacion" && (await (await import("@/lib/suscripcion")).completarRenovacion(a.biz, String(o.id))) === false) throw new Error("el aviso del cobro de Pro no quedó");
        if (a?.kind === "renta") await (await import("@/lib/rentas")).trasVerificacionRenta(String(o.id));
        if (a?.kind === "plan") await (await import("@/lib/planes")).trasVerificacionPlan(String(o.id));
        if (a?.kind === "patrocinio") await (await import("@/lib/patrocinio")).trasVerificacionPat(String(o.id));
      }
      await tx(async (c) => {
        const p = (await c.query<{ op: string }>(`update payments set status = 'captured', captured_at = coalesce(captured_at, now()), updated_at = now() where stripe_payment_intent = $1 and status = 'held' returning operation_id::text as op`, [String(o.id)])).rows[0];
        if (p) await c.query(`update operations set pay_status = 'captured' where id = $1::bigint`, [p.op]);
      });
      return;
    case "charge.refunded": {
      // Una devolución hecha desde Stripe (no desde la app): el libro se pone al día con lo que dice Stripe.
      const pi = String(o.payment_intent ?? ""), dev = Number(o.amount_refunded ?? 0);
      await tx(async (c) => {
        const p = (await c.query<{ op: string; st: string }>(
          `update payments set refunded_cents = greatest(refunded_cents, $2), status = case when greatest(refunded_cents, $2) >= amount_cents then 'refunded' else 'partially_refunded' end, updated_at = now()
            where stripe_payment_intent = $1 and status in ('captured', 'partially_refunded') returning operation_id::text as op, status as st`, [pi, dev])).rows[0];
        if (p) await c.query(`update operations set pay_status = $2 where id = $1::bigint`, [p.op, p.st]);
      });
      return;
    }
    // 9t2 · Una devolución que Stripe da por fallida días después (la tarjeta se cerró, el banco la rechazó): la fila 'failed', el saldo vuelve al
    // cobro (lo devuelto sale del libro) y alerta al equipo de dinero (lib/cobros: devolucionFallidaEnStripe). Lo demás de una devolución no cambia nada.
    case "charge.refund.updated": {
      if (String(o.status ?? "") !== "failed" || typeof o.id !== "string") return;
      await (await import("@/lib/cobros")).devolucionFallidaEnStripe(o.id, String(o.failure_reason ?? "failed"), Number(o.amount ?? 0));
      return;
    }
    case "charge.dispute.created":
    case "charge.dispute.updated": {
      // Disputa (2r): queda en el libro (disputes), abre el caso en la cola «Disputas con el banco» y avisa al dueño.
      const due = Number((o.evidence_details as { due_by?: number } | undefined)?.due_by ?? 0);
      // 3 dic (M4) · El aviso al negocio va con su llave: si no queda, el evento falla y el reintento lo manda (una vez).
      const d = await registrarDisputa({ stripeId: String(o.id), pi: String(o.payment_intent ?? ""), amount: Number(o.amount ?? 0), reason: String(o.reason ?? "general"), dueBy: due ? new Date(due * 1000).toISOString() : null, status: String(o.status ?? "needs_response") });
      if (d.avisado === false) throw new Error("el aviso de la disputa al negocio no quedó");
      return;
    }
    case "charge.dispute.closed":
      await cerrarDisputa(String(o.id), String(o.status ?? ""));
      return;
    // 9k · Pagos al banco de una cuenta conectada (el martes): el libro propio (payouts) se pone al día; la conciliación lo compara cada día.
    case "payout.created":
    case "payout.updated":
    case "payout.paid":
    case "payout.failed":
    case "payout.canceled":
      if (ev.account) await (await import("@/lib/pagos-banco")).registrarPayout(ev.account, o);
      return;
    // 9k · 3-D Secure: el banco confirmó una verificación (la persona pudo cerrar la app antes de volver): queda verificada; si era la renovación
    // de Pro, el período se completa (una sola vez por cobro).
    // 27 nov (LAUNCH 9q) · También el depósito de una renta al recogerla: la renta sigue sola (una vez: solo quien la pasa a verificada; la hoja que llega
    // después, u otro evento del mismo intento, la encuentra hecha).
    case "payment_intent.amount_capturable_updated": {
      // 3 dic (0267) · La que ya está 'verificada' (una entrega anterior que se cortó antes de seguir la renta) sigue igual: trasVerificacionRenta no repite.
      const a = (await db().query<{ kind: string }>(
        `with u as (update payment_actions set status = 'verificada' where pi = $1::text and status = 'pendiente' and kind in ('en_sesion', 'renta') returning kind)
         select kind from u union all select kind from payment_actions where pi = $1::text and status = 'verificada' and kind in ('en_sesion', 'renta') limit 1`, [String(o.id)])).rows[0];
      if (a?.kind === "renta") await (await import("@/lib/rentas")).trasVerificacionRenta(String(o.id));
      return;
    }
    default: return;
  }
}
