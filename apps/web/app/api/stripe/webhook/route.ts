/* EVENTOS QUE ESCUCHA (al conectar Stripe de verdad, el endpoint del webhook se suscribe a TODOS, también a los de las cuentas conectadas;
   la misma lista está en docs/ayuda/admin-conciliacion.md › «Los eventos del webhook». Guardián webhookEventosEscritos: un `case` que no esté
   aquí y en la ayuda pone rojo):
     account.updated · payment_intent.canceled · payment_intent.succeeded · payment_intent.amount_capturable_updated · charge.refunded ·
     charge.refund.updated · charge.dispute.created · charge.dispute.updated · charge.dispute.closed · payout.created · payout.updated ·
     payout.paid · payout.failed · payout.canceled
   FIN DE LA LISTA */
import { NextResponse, type NextRequest } from "next/server";
import { db, tx } from "@/lib/db";
import { cerrarDisputa, registrarDisputa } from "@/lib/disputas";
import { llave } from "@/lib/llaves-proveedores";
import { firmaValida } from "@/lib/pagos/stripe";

/* Webhook de Stripe. Solo acepta eventos firmados con STRIPE_WEBHOOK_SECRET (y frescos); cada evento se guarda una vez
   (idempotente) y se aplica al libro propio: la cuenta del negocio, cobros cancelados o capturados fuera de la app,
   devoluciones (también la que Stripe da por fallida después: charge.refund.updated) y disputas. El dinero lo decide nuestro libro; Stripe solo confirma. */
export const dynamic = "force-dynamic";
type Ev = { id: string; type: string; account?: string; data: { object: Record<string, unknown> } };

export async function POST(req: NextRequest) {
  const secreto = await llave("STRIPE_WEBHOOK_SECRET"); // el entorno o el llavero (lib/llaves-proveedores.ts)
  const cuerpo = await req.text();
  if (!secreto || !firmaValida(cuerpo, req.headers.get("stripe-signature"), secreto)) return new NextResponse("firma", { status: 400 });
  let ev: Ev;
  try { ev = JSON.parse(cuerpo) as Ev; } catch { return new NextResponse("json", { status: 400 }); }
  if (typeof ev?.id !== "string" || typeof ev.type !== "string") return new NextResponse("evento", { status: 400 });
  const nuevo = await db().query(`insert into stripe_events (id, type, account, payload) values ($1, $2, $3, $4::jsonb) on conflict (id) do nothing returning id`, [ev.id, ev.type, ev.account ?? null, cuerpo]);
  if (!nuevo.rowCount) return NextResponse.json({ ok: true, repetido: true });
  try {
    await aplicar(ev);
    await db().query(`update stripe_events set processed_at = now() where id = $1`, [ev.id]);
  } catch (e) {
    await db().query(`update stripe_events set error = $2 where id = $1`, [ev.id, String((e as Error).message ?? e).slice(0, 300)]);
    return new NextResponse("error", { status: 500 }); // Stripe lo reintenta
  }
  return NextResponse.json({ ok: true });
}

async function aplicar(ev: Ev) {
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
        const a = (await db().query<{ biz: string; kind: string }>(`update payment_actions set status = 'verificada' where pi = $1::text and status = 'pendiente' and kind in ('renovacion', 'renta', 'plan', 'patrocinio') returning business_id as biz, kind`, [String(o.id)])).rows[0];
        if (a?.kind === "renovacion") await (await import("@/lib/suscripcion")).completarRenovacion(a.biz, String(o.id));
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
      await registrarDisputa({ stripeId: String(o.id), pi: String(o.payment_intent ?? ""), amount: Number(o.amount ?? 0), reason: String(o.reason ?? "general"), dueBy: due ? new Date(due * 1000).toISOString() : null, status: String(o.status ?? "needs_response") });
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
      const a = (await db().query<{ kind: string }>(`update payment_actions set status = 'verificada' where pi = $1::text and status = 'pendiente' and kind in ('en_sesion', 'renta') returning kind`, [String(o.id)])).rows[0];
      if (a?.kind === "renta") await (await import("@/lib/rentas")).trasVerificacionRenta(String(o.id));
      return;
    }
    default: return;
  }
}
