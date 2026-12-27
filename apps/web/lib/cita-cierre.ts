import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { CAPTURA_TERMINAL, cobrarOperacion } from "./cobros";
import { cfgSql } from "./config";
import { txAuditada, type AlGuardar } from "./db";
import { CAPTURA_TERMINAL_SQL } from "./deposito-comun";
import { usd } from "./dinero-comun";
import { esComoPago, type ComoPago } from "./pago-local";

/* 22 dic (Citas · dinero, D4 y D5 de docs/diseno/plan/citas-dinero-salidas.md) · El cierre de una cita y cómo se pagó.
   - cerrarCita es la ÚNICA que pasa una cita de Auto, Hogar o Belleza a terminada, y en el mismo update deja su total final. Auto y Hogar: la cuenta de cita_total_final (0582, la
     misma del estimado, nunca menos que el depósito cobrado). Lo devuelto del depósito hasta ese momento queda en details.depDev. Belleza: lo reservado o, si reservó con «desde», el precio final que pone el negocio. Con el total final ya no se dice «Desde». Cerrar dos veces no hace nada.
     Profesionales cierra con su total escrito (lib/total-escrito.ts). «No había nadie» y «No llegó» no guardan total. Guardián citaCierraConTotal.
   - marcarPagoLocal anota cómo dijo el negocio que le pagaron lo que no se cobró en la app. Una vez; de «todavía no» se pasa a pagado, también una vez. No crea pagos ni comisión.
   Las dos van dentro de la transacción de quien llama, con la cita bloqueada y el acceso declarado. */
type Bi = { es: string; en: string };
type Res = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string): Res => ({ ok: false, msg: { es, en } });
/* Lo que manda el negocio al cerrar: cómo le pagaron y, en Belleza con precio «desde», el precio final. */
export type Cierre = { pago?: ComoPago | null; final?: number | null };
export const FINAL_MAX = 2_000_000;

/* D-3 (23 dic) · Una rebaja que se aplica con la cita ya cerrada (ayuda-acuerdo › aceptarTarde): el total y su impuesto vuelven a salir de la misma cuenta que al cerrar. */
export async function totalTrasRebaja(c: PoolClient, opId: string): Promise<void> {
  await c.query(`update operations o set (total_cents, tax_cents) = (t.total, t.tax), updated_at = now() from cita_total_final($1::bigint) t where o.id = $1::bigint and o.kind = 'appointment' and o.status = 'done'`, [opId]);
}
export async function cerrarCita(c: PoolClient, opId: string, final: number | null = null): Promise<boolean> {
  const r = await c.query(
    `with x as (select o.id, coalesce(o.details->>'rubro', '') in ('auto', 'hogar') as oficio, coalesce(o.details->>'rubro', '') = '' and o.details->>'desde' = 'true' and $2::int is not null as puso,
                         (select sum(p.refunded_cents)::int from payments p where p.operation_id = o.id and p.kind = 'deposit') as dev
                  from operations o where o.id = $1::bigint)
     update operations o set status = 'done', status_detail = 'done', done_at = now(), updated_at = now(),
            (total_cents, tax_cents) = (case when x.oficio then t.total when x.puso then $2::int else o.total_cents end, case when x.oficio then t.tax else o.tax_cents end),
            details = case when (x.oficio or x.puso) and o.details->>'desde' = 'true' then jsonb_set(o.details, '{desde}', 'false'::jsonb) else o.details end
                      || case when x.dev > 0 then jsonb_build_object('depDev', x.dev) else '{}'::jsonb end || case when x.puso then '{"fin": true}'::jsonb else '{}'::jsonb end
       from x cross join lateral cita_total_final(x.id) t where o.id = x.id and o.kind = 'appointment' and o.status = 'confirmed'`, [opId, final]);
  return r.rowCount === 1;
}

/* 24 dic (cierre de Belleza) · El precio final que puso el negocio (details.fin) se corrige durante cita_final_corrige_h después de cerrar. Con alias o = operations. */
export const CORRIGE_HASTA = `(o.done_at + make_interval(hours => ${cfgSql("cita_final_corrige_h")}))`;
export const CORRIGE_SQL = `coalesce(o.kind = 'appointment' and o.status = 'done' and o.status_detail = 'done' and o.details->>'fin' = 'true' and ${CORRIGE_HASTA} > now(), false)`;
/* Con la cita bloqueada. No mueve dinero: lo que pasó por la app no cambia y nunca baja del depósito. Con una ayuda abierta o una rebaja acordada solo puede bajar: subirlo sería contestarle cobrándole más.
   `visto` es el precio que veía quien corrige: si otra persona ya lo cambió, no se pisa. */
export async function corregirFinal(c: PoolClient, opId: string, final: unknown, visto: unknown): Promise<{ ok: true; antes: number; ahora: number } | { ok: false; msg: Bi }> {
  const x = (await c.query<{ total: number; dep: number; ayuda: boolean; puede: boolean }>(
    `select o.total_cents as total, coalesce((select sum(p.amount_cents)::int from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status in ('captured', 'partially_refunded', 'refunded')), 0) - coalesce(cita_banco(o.id), 0) as dep,
            exists (select 1 from help_requests h where h.operation_id = o.id) as ayuda, ${CORRIGE_SQL} as puede from operations o where o.id = $1::bigint for update of o`, [opId])).rows[0];
  const mal = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
  if (!x?.puede) return mal("Ya no se puede corregir el precio de esta cita.", "The price of this booking can no longer be corrected.");
  if (visto !== x.total) return mal(`El precio de esta cita ya cambió: ahora dice ${usd(x.total)}. Míralo antes de corregirlo.`, `The price of this booking already changed: it now says ${usd(x.total)}. Check it before correcting.`);
  if (final == null) return mal("Escribe el precio final.", "Write the final price.");
  const m = finalMalo(final, x.dep);
  if (m) return { ok: false, msg: m };
  const ahora = final as number;
  if (ahora === x.total) return mal("Es el mismo precio.", "It is the same price.");
  if (ahora > x.total && x.ayuda) return mal("El cliente pidió ayuda con esta cita: el precio ya no puede subir. Sí puedes bajarlo.", "The client asked for help with this booking: the price can no longer go up. You can lower it.");
  await c.query(`update operations set total_cents = $2::int, updated_at = now() where id = $1::bigint`, [opId, ahora]);
  return { ok: true, antes: x.total, ahora };
}

/* 22 dic (salidas) · El depósito que sigue retenido porque su cobro falló al confirmar. Al cerrar, la cuenta solo descuenta lo cobrado: si se cierra antes de que el barrido lo cobre, el
   cliente pagaría el depósito dos veces. Por eso, antes de cerrar se intenta cobrar (fuera de la transacción) y, dentro, si todavía no se sabe, se espera. Uno que ya no se deja cobrar
   nunca (CAPTURA_TERMINAL) no detiene el cierre: no se cobró ni se va a cobrar. */
export async function cobrarAntesDeCerrar(q: string | { negocio: string; numero: string } | { userId: string; numero: string }): Promise<void> {
  const [id, num, biz, uid] = typeof q === "string" ? [q, null, null, null] : [null, q.numero, "negocio" in q ? q.negocio : null, "userId" in q ? q.userId : null];
  const o = (await qAcceso<{ id: string }>({ sistema: "cobros" },
    `select o.id::text from operations o where ($1::bigint is null or o.id = $1::bigint) and ($1::bigint is not null or (o.number = $2 and ($3::text is not null or $4::uuid is not null)))
        and ($3::text is null or o.business_id = $3) and ($4::uuid is null or o.user_id = $4) and o.kind = 'appointment' and o.status = 'confirmed'
        and exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status = 'held')`, [id, num, biz, uid])).rows[0];
  if (o) await cobrarOperacion(o.id).catch((e) => console.error(`[cierre] operación ${o.id}: el depósito no se cobró: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
}
export async function depositoPendiente(c: PoolClient, opId: string): Promise<Bi | null> {
  const p = (await c.query<{ codigo: string | null }>(`select failure_code as codigo from payments where operation_id = $1::bigint and kind = 'deposit' and status = 'held'`, [opId])).rows[0];
  return !p || CAPTURA_TERMINAL.has(p.codigo ?? "") ? null : { es: "El depósito todavía se está cobrando. Vuelve a intentarlo en un minuto.", en: "The deposit is still being charged. Try again in a minute." };
}

/* El precio final de Belleza: entero en centavos y nunca menos que el depósito que ya se cobró. */
export function finalMalo(final: unknown, dep: number): Bi | null {
  if (final == null) return null;
  if (!Number.isInteger(final) || (final as number) < 0 || (final as number) > FINAL_MAX) return { es: "Revisa el precio final.", en: "Check the final price." };
  if ((final as number) < dep) return { es: `El precio final no puede ser menos que el depósito (${usd(dep)}).`, en: `The final price cannot be less than the deposit (${usd(dep)}).` };
  return null;
}

const NOTA: Record<ComoPago, Bi> = {
  cash: { es: "Le pagaron en efectivo", en: "Paid in cash" }, card: { es: "Le pagaron con tarjeta en el local", en: "Paid by card in person" },
  other: { es: "Le pagaron de otra forma", en: "Paid another way" }, unpaid: { es: "Todavía no le pagan", en: "Not paid yet" },
};
/* 25 dic · Qué le pagaron de lo que falta: todo, solo lo que siempre fue en persona, o solo lo que la tarjeta no dejó cobrar. Lo que falta de cada una sale del servidor. */
export const PARTES = ["todo", "persona", "tarjeta"] as const;
export type ParteLocal = (typeof PARTES)[number];
export async function marcarPagoLocal(c: PoolClient, opId: string, como: ComoPago, actorId: string, parte: ParteLocal = "todo", vio?: number): Promise<Res> {
  if (!esComoPago(como)) return no("Elige cómo te pagó.", "Choose how they paid.");
  if (!PARTES.includes(parte)) return no("Elige qué te pagó.", "Choose what they paid.");
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "cobros" });
  // Primero se mira (con la cita bloqueada) y después se escribe: un «no» nunca deja nada a medias en la transacción de quien llama.
  const u = await c.query<{ falta: number }>(
    `select cita_por_pagar(o.id) as falta from operations o
      where o.id = $1::bigint and o.kind = 'appointment' and o.status = 'done' and o.status_detail = 'done' and coalesce(o.details->>'rubro', '') in ('', 'auto', 'hogar')
        and (o.local_paid is null or (o.local_paid = 'unpaid' and $2 <> 'unpaid')) and cita_en_persona(o.id) > 0 for update of o`, [opId, como]);
  if (!u.rows[0] || u.rows[0].falta <= 0) return no("Esta cita no tiene nada por anotar, o ya se anotó cómo pagó.", "There is nothing to note on this booking, or it was already noted.");
  const falta = u.rows[0].falta;
  // Con la cita ya bloqueada: lo que la tarjeta no dejó cobrar y nadie anotó todavía, y si queda algo en la tarjeta por resolverse (se puede cobrar, o caerse después).
  const T = (await c.query<{ suelto: number; viva: boolean }>(`select greatest(0, coalesce(sum(p.capture_target_cents) filter (where p.status in ('released', 'failed')), 0) - max(coalesce((o.details->>'ptj')::int, 0)))::int as suelto, coalesce(bool_or(p.status = 'held' and p.capture_target_cents > 0), false) as viva
    from operations o left join payments p on p.operation_id = o.id and p.kind in ('estimate', 'extra') where o.id = $1::bigint`, [opId])).rows[0]!;
  const tarj = Math.min(falta, T.suelto), monto = como === "unpaid" || parte === "todo" ? falta : parte === "tarjeta" ? tarj : falta - tarj;
  if (monto <= 0) return no("Esa parte ya está anotada.", "That part is already noted.");
  if (vio !== undefined && vio !== monto) return no(`El monto cambió: ahora son ${usd(monto)}. Revísalo y vuelve a tocar.`, `The amount changed: it is now ${usd(monto)}. Check it and tap again.`);
  // «Pagado» en local_paid dice que no falta nada. Si se anotó solo una parte, o la tarjeta todavía puede caerse, se guarda con su monto (counter_cents, como lo anotado antes de cerrar):
  // lo que falte después sale solo de la cuenta y el recibo nunca dice que se pagó lo que no.
  const conMonto = como !== "unpaid" && (T.viva || monto < falta);
  if (conMonto) await c.query(`update operations set counter_cents = counter_cents + $2::int, counter_how = $3, local_paid = case when $4 then null else local_paid end, local_paid_at = case when $4 then null else local_paid_at end,
      details = case when $5::int > 0 then coalesce(details, '{}'::jsonb) || jsonb_build_object('ptj', coalesce((details->>'ptj')::int, 0) + $5::int) else details end, updated_at = now() where id = $1::bigint`, [opId, monto, como, monto === falta, parte === "persona" ? 0 : Math.min(monto, tarj)]);
  else await c.query(`update operations set local_paid = $2, local_paid_at = now(), updated_at = now() where id = $1::bigint`, [opId, como]);
  const n = NOTA[como], m = usd(monto);
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'local_paid', 'member', $2, $3::jsonb)`, [opId, actorId, JSON.stringify({ es: `${n.es} · ${m}`, en: `${n.en} · ${m}` })]);
  // Lo que la tarjeta no dejó cobrar ya se pagó en persona y no falta nada: el equipo no tiene nada que resolver.
  if (como !== "unpaid" && monto === falta) {
    const { cerrarAlertaSola } = await import("./dinero-alertas");
    for (const p of (await c.query<{ id: string }>(`select id::text from payments where operation_id = $1::bigint and kind in ('estimate', 'extra') and status = 'released' and capture_target_cents > 0 and failure_code in ${CAPTURA_TERMINAL_SQL} order by payments.id`, [opId])).rows)
      await cerrarAlertaSola("hold_stuck", `cobrar:${p.id}`, { es: "Cerrada sola: el negocio anotó que se lo pagaron en persona.", en: "Closed by itself: the business noted that it was paid in person." }, c);
  }
  return { ok: true };
}

/* 24 dic (S-108) · Lo que el negocio anotó que ya le pagaron en persona antes de cerrar (counter_cents). Al cerrar se queda ahí: local_paid sigue diciendo solo lo del resto, y lo que falta sale de
   cita_por_pagar (si después la tarjeta no deja cobrar, vuelve a faltar). Con algo anotado, el negocio no cancela ni marca «No había nadie»: lo quita antes, o termina la cita. */
export async function mostradorPuesto(c: Pick<PoolClient, "query">, opId: string): Promise<{ ok: false; msg: Bi } | null> {
  const n = (await c.query<{ n: number }>(`select counter_cents as n from operations where id = $1::bigint`, [opId])).rows[0]?.n ?? 0;
  return n > 0 ? { ok: false, msg: { es: `Anotaste que ya te pagó ${usd(n)} en persona. Si no se hizo el trabajo, devuélveselo y quítalo de la cita; si se hizo, termina la cita.`, en: `You noted that they already paid you ${usd(n)} in person. If the work was not done, give it back and remove it from the booking; if it was, finish the booking.` } } : null;
}

/* Desde el panel, con la cita ya cerrada (la cerró el cliente, o quedó en «todavía no me pagó»). */
export async function citaPagoLocal(negocio: string, numero: string, como: ComoPago, actorId: string, alGuardar?: AlGuardar, parte: ParteLocal = "todo", vio?: number): Promise<Res> {
  if (!/^C-\d{1,10}$/.test(numero)) return no("Esa cita no existe.", "That booking does not exist.");
  return txAuditada(alGuardar, async (c): Promise<Res> => {
    await ponerAcceso(c, { negocio });
    const o = (await c.query<{ id: string }>(`select id::text from operations where business_id = $1 and number = $2 and kind = 'appointment' for update`, [negocio, numero])).rows[0];
    return o ? marcarPagoLocal(c, o.id, como, actorId, parte, vio) : no("Esa cita no existe.", "That booking does not exist.");
  });
}
