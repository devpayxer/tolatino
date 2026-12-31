/* EVENTOS QUE ESCUCHA (al conectar Stripe de verdad se crean DOS endpoints con la misma dirección, cada uno con su secreto de firma; la misma lista,
   repartida igual, está en docs/ayuda/admin-conciliacion.md › «Los eventos del webhook». Guardián webhookEventosEscritos: un `case` que no esté aquí y
   en la ayuda pone rojo; guardián webhookConnectConSuSecreto: cada uno en el endpoint que le toca, DE_CONNECT y la ayuda dicen lo mismo):
   · endpoint de la cuenta (la plataforma; STRIPE_WEBHOOK_SECRET; los eventos llegan SIN `account`):
     payment_intent.canceled · payment_intent.succeeded · payment_intent.amount_capturable_updated · charge.refunded · charge.refund.updated ·
     charge.dispute.created · charge.dispute.updated · charge.dispute.closed
   · endpoint «Connected accounts» (las cuentas Connect Express; STRIPE_WEBHOOK_SECRET_CONNECT; los eventos llegan CON `account`):
     account.updated · payout.created · payout.updated · payout.paid · payout.failed · payout.canceled
   FIN DE LA LISTA */
import "server-only";
import type { PoolClient } from "pg";
import { db, tx } from "@/lib/db";
import { avisarCierreDisputa, avisarDisputa, candadoDeDisputa, cerrarDisputaEn, efectosCierreEn, registrarDisputaEn } from "@/lib/disputas";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "@/lib/acceso-db";
import { YA_NO_SE_COBRA } from "@/lib/cobro-freno";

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
// m3 (revisión de Fable de c4a281c) · «sin_aplicar»: procesado sin escribir su estado («superado» o sin nada que escribir): 200 para Stripe, pero ni cierra su
// webhook_stuck diciendo que se aplicó ni el barrido lo cuenta como aplicado.
export type Procesado = "aplicado" | "sin_aplicar" | "repetido" | "ocupado" | "error";
export const RECLAMO_MIN = 5, ESPERA_MIN = 10, TOPE_INTENTOS = 8, ESPERA_MAX_MIN = 360;
export const ESTADO_POR_OBJETO: ReadonlySet<string> = new Set(["account.updated", "charge.dispute.created", "charge.dispute.updated", "charge.dispute.closed",
  "payout.created", "payout.updated", "payout.paid", "payout.failed", "payout.canceled"]);
export const SIN_ORDEN: ReadonlySet<string> = new Set(["payment_intent.canceled", "payment_intent.succeeded", "payment_intent.amount_capturable_updated", "charge.refunded",
  "charge.refund.updated"]);
/* whconn · Los que llegan por el endpoint «Connected accounts» (DE_CONNECT) y por el de la cuenta (DE_PLATAFORMA): a qué endpoint se suscribe cada uno (la
   ayuda lo copia y «Conectar los avisos de Stripe», lib/pagos/stripe-avisos.ts, los suscribe así). La ruta exige a cada firma su forma (la de la plataforma sin `account`, la de Connect con `account`) y SUS tipos: con la de
   Connect solo se aplican los de DE_CONNECT, con la de la plataforma solo los de DE_PLATAFORMA (revisión de whconn); cualquier otro → 400 y anotado. */
export const DE_CONNECT: ReadonlySet<string> = new Set(["account.updated", "payout.created", "payout.updated", "payout.paid", "payout.failed", "payout.canceled"]);
export const DE_PLATAFORMA: ReadonlySet<string> = new Set(["payment_intent.canceled", "payment_intent.succeeded", "payment_intent.amount_capturable_updated", "charge.refunded",
  "charge.refund.updated", "charge.dispute.created", "charge.dispute.updated", "charge.dispute.closed"]);
const objetoDe = (ev: Ev) => (typeof ev.data?.object?.id === "string" ? (ev.data.object.id as string).slice(0, 200) : null);
const creadoDe = (ev: Ev) => (Number.isFinite(ev.created) ? Math.trunc(ev.created as number) : null);

export async function procesarEvento(ev: Ev, cuerpo: string): Promise<Procesado> {
  await db().query(`insert into stripe_events (id, type, account, payload, object_id, stripe_created) values ($1, $2, $3, $4::jsonb, $5, $6::bigint) on conflict (id) do nothing`,
    [ev.id, ev.type, ev.account ?? null, cuerpo, objetoDe(ev), creadoDe(ev)]);
  return reclamarYAplicar(ev);
}

/* whconn · Un evento con la firma buena pero con la forma de la OTRA firma (el de la plataforma con `account`, el de Connect sin `account`, o las dos
   firmas iguales): la ruta contesta 400 y aquí queda anotado, UNA vez por evento (Stripe lo reintenta), en la auditoría (solo inserción), como sistema.
   Nada se aplica. Solo llega aquí lo que trae una firma válida: nadie de afuera puede llenar la auditoría. Sistema › Salud cuenta los de 7 días. */
export type Firma = "plataforma" | "connect";
export const RECHAZO_ACCION = "stripe.webhook.rechazado";
export async function anotarRechazo(ev: Ev, firma: Firma, motivo: string): Promise<void> {
  const cuenta = typeof ev.account === "string" ? ev.account.slice(0, 200) : ev.account == null ? null : "(no es texto)";
  await db().query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, after, reason)
     select 'system', null, $1, 'stripe_event', $2, $3::jsonb, $4
      where not exists (select 1 from audit_entries where target_kind = 'stripe_event' and target_id = $2 and action = $1)`,
    [RECHAZO_ACCION, ev.id.slice(0, 200), JSON.stringify({ tipo: ev.type.slice(0, 100), firma, cuenta }), motivo]);
}

/* El reclamo y la aplicación de un evento ya anotado (la entrega de Stripe o el barrido).
   3 dic (tercera revisión de Fable, B1) · Un evento de ESTADO_POR_OBJETO se mira, se aplica y se marca en UNA transacción y en UNA conexión, con el objeto
   tomado por pg_advisory_xact_lock (se suelta solo al terminar la transacción). Antes era un candado de sesión en una conexión aparte mientras lo demás
   usaba otras del mismo pool: con 10 o más a la vez (los payout.* del martes, una tanda de account.updated) el pool quedaba vacío y todos fallaban. Lo que
   va después del commit (el aviso de la disputa) corre fuera del candado y el evento se marca después de él. */
export async function reclamarYAplicar(ev: Ev): Promise<Procesado> {
  const r = (await db().query<{ intentos: number; reclamo: string; apartado: boolean }>(
    `update stripe_events set claimed_at = clock_timestamp(), tried_at = clock_timestamp(), attempts = attempts + 1
      where id = $1 and processed_at is null and (claimed_at is null or claimed_at < now() - make_interval(mins => $2::int)) returning attempts as intentos, claimed_at::text as reclamo, parked_at is not null as apartado`, [ev.id, RECLAMO_MIN])).rows[0];
  if (!r) {
    const e = (await db().query<{ hecho: boolean }>(`select processed_at is not null as hecho from stripe_events where id = $1`, [ev.id])).rows[0];
    return e?.hecho ? "repetido" : "ocupado";
  }
  const obj = ESTADO_POR_OBJETO.has(ev.type) ? objetoDe(ev) : null;
  let quedo = true;
  try {
    if (obj) {
      const { despues, nota, aplicadoYa } = await tx(async (c) => {
        await c.query(`select pg_advisory_xact_lock(hashtext('stripe-objeto:' || $1))`, [obj]);
        let d: (() => Promise<void>) | null, n: string | null = null;
        if (await superado(c, ev, obj)) {
          // Su estado no se escribe; el aviso de la disputa (con su llave: uno por disputa) sí, por si el suyo no quedó en una entrega anterior.
          n = "superado: ya se aplicó un evento más nuevo del mismo objeto";
          d = await avisoDeEstado(c, ev);
        } else {
          const a = await aplicarEstado(c, ev);
          d = a.despues;
          // Aplicado (applied_at) en la misma transacción que su estado: es lo que mira superado (processed_at puede esperar al aviso de después).
          // 3 dic (n1) · Solo si su estado quedó en el libro: el que no escribe nada (la cuenta sin fila, el cierre con un estado desconocido, el payout
          // sin cuenta) queda procesado con su nota y NO «supera» a los más viejos del mismo objeto.
          // m4 (revisión de Fable de c4a281c) · clock_timestamp(), no now() (el comienzo de la transacción, que puede ser ANTES de tomar el objeto): el orden
          // de applied_at es el orden en que de verdad se aplicaron.
          if (a.aplicado) await c.query(`update stripe_events set applied_at = coalesce(applied_at, clock_timestamp()) where id = $1`, [ev.id]);
          else n = `sin aplicar: ${a.motivo}`;
        }
        if (!d) await marcar(c, ev.id, r.reclamo, n);
        // m3 · Aplicado si su estado quedó en el libro, en esta entrega o en una anterior que falló después (su aviso): applied_at, no la nota. Leído en
        // la transacción del objeto (quinta revisión: no después, fuera de ella, donde un fallo de esa lectura dejaba «error» un evento ya procesado).
        const ap = !!(await c.query<{ a: boolean }>(`select applied_at is not null as a from stripe_events where id = $1`, [ev.id])).rows[0]?.a;
        return { despues: d, nota: n, aplicadoYa: ap };
      });
      if (despues) { await despues(); await marcar(db(), ev.id, r.reclamo, nota); }
      quedo = aplicadoYa;
    } else if (ESTADO_POR_OBJETO.has(ev.type)) {
      // n3 · Uno de estado sin el id de su objeto: nada que tomar ni que escribir (aplicar no los corre fuera del candado).
      await marcar(db(), ev.id, r.reclamo, "sin aplicar: el evento no trae el id de su objeto");
      quedo = false;
    } else {
      await aplicar(ev);
      await marcar(db(), ev.id, r.reclamo, null);
    }
  } catch (e) {
    // Suelta el reclamo (solo si sigue siendo suyo): el reintento de Stripe (o el barrido) lo vuelve a tomar sin esperar los RECLAMO_MIN minutos.
    await db().query(`update stripe_events set error = $2, claimed_at = null where id = $1 and claimed_at = $3::timestamptz and processed_at is null`,
      [ev.id, String((e as Error)?.message ?? e).slice(0, 300), r.reclamo]);
    return "error";
  }
  // El que llegó a alertar (webhook_stuck: pasó del tope, o estaba apartado desde la 0267) se cierra solo al procesarse (y, si esto se corta,
  // cerrarAlertasResueltas lo cierra). m3 · Diciendo lo que de verdad pasó: aplicado, o procesado sin aplicar («superado» o sin nada que escribir).
  if (r.intentos > 1 || r.apartado) await (await import("@/lib/dinero-alertas")).cerrarAlertaSola("webhook_stuck", ev.id, quedo ? CERRADA_EVENTO : CERRADA_SIN_APLICAR).catch(() => false);
  return quedo ? "aplicado" : "sin_aplicar";
}
export const CERRADA_EVENTO = { es: "Cerrada sola: el evento de Stripe se aplicó en un reintento.", en: "Closed by itself: the Stripe event was applied on a retry." };
export const CERRADA_SIN_APLICAR = { es: "Cerrada sola: el evento de Stripe se procesó en un reintento SIN aplicarse (ya había uno más nuevo del mismo objeto, o no tenía nada que escribir en el libro).",
  en: "Closed by itself: the Stripe event was processed on a retry WITHOUT being applied (a newer one for the same object was already in, or it had nothing to write to the ledger)." };

/* Procesado solo si el reclamo sigue siendo suyo (si pasó de RECLAMO_MIN y otro lo tomó, lo marca ese; aplicar es idempotente). */
async function marcar(c: Pick<PoolClient, "query">, id: string, reclamo: string, nota: string | null) {
  await c.query(`update stripe_events set processed_at = now(), error = $3, claimed_at = null where id = $1 and claimed_at = $2::timestamptz and processed_at is null`, [id, reclamo, nota]);
}

/* M1 · ¿Ya se aplicó otro evento del mismo objeto (de los que dicen su estado) creado DESPUÉS que este? (applied_at: escrito en la transacción del
   objeto, aunque todavía espere su aviso para quedar procesado.) Sin `created` (un evento sin fecha), no se sabe:
   se aplica. Con la misma fecha, también (no se puede decir cuál es el último). */
async function superado(c: PoolClient, ev: Ev, obj: string): Promise<boolean> {
  const creado = creadoDe(ev);
  if (creado === null) return false;
  return !!(await c.query(`select 1 from stripe_events where object_id = $1 and applied_at is not null and stripe_created > $2::bigint and id <> $3 and type = any($4::text[]) limit 1`,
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
        and parked_at is null and (tried_at is null or tried_at < now() - make_interval(mins => least($4::float8, $1::float8 * power(2, least(greatest(attempts - 1, 0), 10)))::int))
        and ($5::text[] is null or id = any($5::text[]))
        and not (id = any($3::text[]))
      order by attempts, received_at, id limit 50`, [ESPERA_MIN, RECLAMO_MIN, vistos, ESPERA_MAX_MIN, o.solo ?? null])).rows, (x) => `evento ${x.id}`, async (x) => {
    const r = await reclamarYAplicar({ ...x.payload, id: x.id, type: x.type, ...(x.account ? { account: x.account } : {}) });
    if (r === "aplicado") { n++; return; }
    if (r === "sin_aplicar") return;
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

/* 25 dic (Seguridad · S-150) · Lo ya hecho que sigue sin cobrarse (operations como `o`, payments como `p`). HECHO_POR_COBRAR: lo que su propio barrido todavía cobra (repararPagos, repararEstimados,
   repararMercado, repararApartados, con lo que cada uno toma): se le deja, y él lo suelta si no quedaba nada que cobrar. HECHO_SIN_BARRIDO: la comida y los encargos (un pedido al por mayor no se
   cierra sin cobrarse: la base no lo deja, 0557). */
const ENCARGO_SQL = `exists (select 1 from operation_encargos en where en.operation_id = o.id)`;
// Lo pagado en línea que ya se recogió NO va aquí: suelto, lo pasa a la caja su reparación (apartados › repararApartados, P-1); retenido se quedaría sin que nadie se lo diga a la persona.
const HECHO_POR_COBRAR_SQL = `(o.status = 'done' and not ${YA_NO_SE_COBRA} and (p.kind in ('full', 'deposit') and o.kind not in ('order', 'market_order', 'hold', 'tickets')
  or p.kind in ('estimate', 'extra') and o.kind = 'appointment' and p.capture_target_cents is not null
  or p.kind in ('full', 'extra') and o.kind = 'market_order' and not o.mayoreo
  or p.kind = 'full' and o.kind = 'hold' and o.pay_mode = 'app' and o.stage = 'delivered' and not ${ENCARGO_SQL}))`;
const HECHO_SIN_BARRIDO_SQL = `(o.status = 'done' and p.kind = 'full' and (o.kind = 'order' and coalesce(o.status_detail, '') <> 'devuelto' or o.kind = 'hold' and o.pay_mode = 'app' and ${ENCARGO_SQL}))`;
/* Una renta con su cierre ya fijado y sin descontar. */
const RENTA_POR_COBRAR_SQL = `select 1 from payments p join rentals r on r.operation_id = p.operation_id where p.stripe_payment_intent = $1 and p.kind = 'security' and p.status = 'held' and r.status = 'back' and r.settle_cents > 0 and not ${YA_NO_SE_COBRA}
  and not exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status in ('done', 'failed'))`;

/* Los SIN_ORDEN (cada uno mira su estado en el libro). 3 dic (n3) · Los que dicen el estado de un objeto (ESTADO_POR_OBJETO) NO se aplican aquí: van solo
   por reclamarYAplicar (aplicarEstado en la transacción con el objeto tomado y sin aplicar si ya hay uno más nuevo). Antes aplicar los corría sin candado
   ni «superado»: quien lo llamara con uno de esos (una prueba, un script, un arreglo a mano) podía pisar el estado más nuevo con uno viejo. Ahora lanza. */
export async function aplicar(ev: Ev) {
  if (ESTADO_POR_OBJETO.has(ev.type)) throw new Error(`aplicar no corre ${ev.type}: dice el estado de un objeto y va por reclamarYAplicar (con el objeto tomado)`);
  const o = ev.data.object;
  switch (ev.type) {
    // Los que dicen el estado de un objeto: aplicarEstado (arriba ya lanzaron; el case los deja escritos y clasificados).
    case "account.updated":
    case "charge.dispute.created":
    case "charge.dispute.updated":
    case "charge.dispute.closed":
    case "payout.created":
    case "payout.updated":
    case "payout.paid":
    case "payout.failed":
    case "payout.canceled":
      throw new Error(`aplicar no corre ${ev.type}: va por reclamarYAplicar`);
    case "payment_intent.canceled":
      {
      // S-150 · Lo ya hecho que ningún barrido cobra: primero la alerta y después se suelta (si la alerta no queda, el evento falla y se repite).
      const H = (await qAcceso<{ id: string; op: string; monto: number }>({ sistema: "stripe" }, `select p.id::text, o.id::text as op, coalesce(p.held_cents, p.amount_cents) as monto from payments p join operations o on o.id = p.operation_id
          where p.stripe_payment_intent = $1 and p.status = 'held' and ${HECHO_SIN_BARRIDO_SQL} and not ${YA_NO_SE_COBRA}`, [String(o.id)])).rows[0];
      if (H) await (await import("@/lib/cobros")).alertarNoSeCobra(H.op, H.id, H.monto, "canceled");
      if (H && !(await db().query(`select 1 from money_alerts where kind = 'hold_stuck' and subject_id = $1`, [`cobrar:${H.id}`])).rowCount) throw new Error(`cobro ${H.id}: la alerta de lo que no se cobró no quedó`);
      const op = await txAcceso({ sistema: "stripe" }, async (c) => {
        // 25 dic · Si lo que se pidió sigue en pie, el dinero NO quedó «liberado» sin más: hay que decirlo y buscarle salida. Sigue retenido en el libro y el vigilante lo mira en su próxima
        // vuelta (cobro-dicho › vigilarRetenciones: la alerta, un aviso a cada parte y otra tarjeta). Quien soltó a propósito lo anota él.
        const vivo = await c.query(`update payments p set hold_checked_at = null, updated_at = now() from operations o where o.id = p.operation_id and p.stripe_payment_intent = $1 and p.status = 'held'
            and p.kind in ('full', 'deposit', 'extra', 'balance', 'visit', 'estimate') and o.kind <> 'rental' and not (o.kind = 'order' and coalesce(o.status_detail, '') = 'devuelto') and (o.status in ('pending', 'change_proposed', 'confirmed') or ${HECHO_POR_COBRAR_SQL})
            and not exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status in ('done', 'failed'))`, [String(o.id)]);
        if (vivo.rowCount) return null;
        if ((await c.query(RENTA_POR_COBRAR_SQL, [String(o.id)])).rowCount) return null; // la termina barrerRentas: con lo aprobado sin descontar, su caso le llega al equipo
        // Un pedido de comida ya entregado que quedó sin cobrar: queda dicho con su código (deposito-comun › pagoDicho) y se le avisa a cada quien (pedido-sin-cobro). El que volvió a la tienda no.
        const p = (await c.query<{ op: string | null }>(`update payments p set status = 'released', released_at = coalesce(p.released_at, now()), updated_at = now(),
              failure_code = case when exists (select 1 from operations o where o.id = p.operation_id and ${HECHO_SIN_BARRIDO_SQL}) then 'canceled' else p.failure_code end
            where p.stripe_payment_intent = $1 and p.status = 'held' returning case when p.kind <> 'tip' then p.operation_id::text end as op`, [String(o.id)])).rows[0];
        if (p?.op) await c.query(`update operations o set pay_status = 'released', details = case when ${HECHO_SIN_BARRIDO_SQL} and (o.kind <> 'order' or ${ENCARGO_SQL}) then coalesce(o.details, '{}'::jsonb) || '{"cobroPorDecir":"espera"}'::jsonb else o.details end from payments p where o.id = $1::bigint and p.stripe_payment_intent = $2`, [p.op, String(o.id)]);
        return p?.op ?? null;
      });
      if (op) await (await import("@/lib/pedido-sin-cobro")).decirSinCobro(op); // lo que no quede lo manda el barrido
      if (op) await (await import("@/lib/cobro-dicho")).decirPendiente(op).catch((e) => console.error(`[stripe] operación ${op}: el aviso no salió (el barrido lo repite): ${String((e as Error)?.message ?? e).slice(0, 200)}`));
      }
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
        // 3 dic (m5) · Si no quedó por algo que no se arregla reintentando (falta la plantilla), alerta al equipo y sigue (avisoQueNoQuedo).
        if (a?.kind === "renovacion" && (await (await import("@/lib/suscripcion")).completarRenovacion(a.biz, String(o.id))) === false)
          await avisoQueNoQuedo(ev, "pro_charged", { es: "del cobro de Pro al dueño", en: "about the Pro charge to the owner" }, a.biz);
        if (a?.kind === "renta") await (await import("@/lib/rentas")).trasVerificacionRenta(String(o.id));
        if (a?.kind === "plan") await (await import("@/lib/planes")).trasVerificacionPlan(String(o.id));
        if (a?.kind === "patrocinio") await (await import("@/lib/patrocinio")).trasVerificacionPat(String(o.id));
      }
      {
        const op = await txAcceso({ sistema: "stripe" }, async (c) => {
          const p = (await c.query<{ op: string | null }>(`update payments set status = 'captured', captured_at = coalesce(captured_at, now()), updated_at = now() where stripe_payment_intent = $1 and status = 'held' returning case when kind <> 'tip' then operation_id::text end as op`, [String(o.id)])).rows[0];
          if (p?.op) await c.query(`update operations set pay_status = 'captured' where id = $1::bigint`, [p.op]);
          return p?.op ?? null;
        });
        if (op) await (await import("@/lib/correo/recibos")).reciboPedido(op); // 25 dic · un pedido ya entregado que se cobra por aquí: su recibo sale ahora (uno por pedido)
      }
      return;
    case "charge.refunded": {
      // Una devolución hecha desde Stripe (no desde la app): el libro se pone al día con lo que dice Stripe.
      const pi = String(o.payment_intent ?? ""), dev = Number(o.amount_refunded ?? 0);
      await txAcceso({ sistema: "stripe" }, async (c) => {
        const p = (await c.query<{ op: string; st: string; id: string; kind: string }>(
          `update payments set refunded_cents = greatest(refunded_cents, $2), status = case when greatest(refunded_cents, $2) >= amount_cents then 'refunded' else 'partially_refunded' end, updated_at = now()
            where stripe_payment_intent = $1 and status in ('captured', 'partially_refunded') returning operation_id::text as op, status as st, id::text, kind`, [pi, dev])).rows[0];
        if (p && p.kind !== "tip") await c.query(`update operations set pay_status = $2 where id = $1::bigint`, [p.op, p.st]);
        if (p?.kind === "plan") await (await import("@/lib/plan-meses")).mesSegunPago(c, p.id); // KG + JP · el mes del plan que ese cobro pagaba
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

/* Los que dicen el estado de un objeto (ESTADO_POR_OBJETO), en la transacción c (B1: la misma conexión que tiene el objeto tomado). Devuelve si su
   estado quedó en el libro (aplicado; si no, por qué: motivo) y lo que va después del commit (el aviso de la disputa), o null.
   3 dic (n1) · aplicado = escribió su fila (o, el cierre de una disputa, ya estaba en ese estado: el reintento que vuelve a pedir su aviso). */
type Estado = { aplicado: boolean; motivo?: string; despues: (() => Promise<void>) | null };
export async function aplicarEstado(c: PoolClient, ev: Ev): Promise<Estado> {
  // Seguridad · S-02 · El webhook ya verificado (firma de Stripe) escribe las cuentas de cobro y de pagos (RLS): lo declara el sistema.
  await ponerAcceso(c, { sistema: "stripe" });
  const o = ev.data.object;
  switch (ev.type) {
    case "account.updated": {
      const req = (o.requirements as { currently_due?: string[] } | undefined)?.currently_due ?? [];
      const cuentaExt = (o.external_accounts as { data?: { last4?: string; available_payout_methods?: string[] }[] } | undefined)?.data?.[0];
      const ext = cuentaExt?.last4 ?? null;
      // 9w-2 · La cuenta de un repartidor: si su banco (o tarjeta) acepta el pago al momento.
      const instante = !!cuentaExt?.available_payout_methods?.includes("instant");
      const cargos = !!o.charges_enabled, pagos = !!o.payouts_enabled;
      const n = (await c.query(`update stripe_accounts set charges_enabled = $2, payouts_enabled = $3, requirements = $4::jsonb, bank_last4 = coalesce($5, bank_last4),
                               status = case when $2 and $3 and jsonb_array_length($4::jsonb) = 0 then 'enabled' when $2 or jsonb_array_length($4::jsonb) > 0 then 'restricted' else 'pending' end, updated_at = now()
                         where stripe_account_id = $1`, [String(o.id), cargos, pagos, JSON.stringify(req.slice(0, 20)), ext])).rowCount ?? 0;
      // 24 dic (1144) · La de un dueño anterior del negocio: sigue recibiendo lo suyo (sus pagos al banco y lo que se le liquide).
      const h = (await c.query(`update stripe_accounts_past set charges_enabled = $2, payouts_enabled = $3, requirements = $4::jsonb, bank_last4 = coalesce($5, bank_last4), updated_at = now()
                         where stripe_account_id = $1 and restored_at is null`, [String(o.id), cargos, pagos, JSON.stringify(req.slice(0, 20)), ext && /^[0-9]{4}$/.test(ext) ? ext : null])).rowCount ?? 0;
      // La cuenta propia de una silla rentada (3d).
      // 9w-2 · O (si no es de una silla) la cuenta de pagos de un repartidor independiente (persona): pagos, pago al momento y lo que pide Stripe. Aquí
      // mismo, como las otras dos (4 dic, tanda 9w: el import de lib/repartidor-dinero desde aquí no lo resolvían las pruebas que cargan este archivo).
      const m = (await c.query(`update member_payout_accounts set charges_enabled = $2, payouts_enabled = $3, requirements = $4::jsonb, bank_last4 = coalesce($5, bank_last4),
                               status = case when $2 and $3 and jsonb_array_length($4::jsonb) = 0 then 'enabled' when $2 or jsonb_array_length($4::jsonb) > 0 then 'restricted' else 'pending' end, updated_at = now()
                         where stripe_account_id = $1`, [String(o.id), cargos, pagos, JSON.stringify(req.slice(0, 20)), ext])).rowCount || (await c.query(`update driver_stripe_accounts set payouts_enabled = $2, instant_enabled = $3, requirements = $4::jsonb, bank_last4 = coalesce($5, bank_last4),
                               status = case when $2 and jsonb_array_length($4::jsonb) = 0 then 'enabled' when jsonb_array_length($4::jsonb) > 0 then 'restricted' else 'pending' end
                         where stripe_account_id = $1`, [String(o.id), pagos, instante, JSON.stringify(req.slice(0, 20)), ext && /^[0-9]{4}$/.test(ext) ? ext : null])).rowCount || 0;
      /* 3 dic (n1) · Una cuenta sin fila todavía (acciones-cobros y sillas crean la cuenta en Stripe ANTES de insertar su fila): no se marca aplicado (no
         «supera» a nadie) y queda procesado sin reintentar. No hace falta reintentarlo: la fila nace con el estado de una cuenta recién creada (sin cobros
         ni pagos, pendiente), que es lo que dice Stripe hasta que la persona entra al alta, y el enlace del alta se pide DESPUÉS de insertar la fila: todo
         cambio real llega en un account.updated posterior (o lo lee cobrosActualizar al volver). Reintentarlo dejaría en alerta webhook_stuck, un día
         después, cada cuenta huérfana (dos «Conectar» a la vez: on conflict do nothing deja una en Stripe sin fila) sin nada que arreglar. */
      return { aplicado: n + m + h > 0, motivo: "la cuenta no está en el libro (todavía sin fila)", despues: null };
    }
    case "charge.dispute.created":
    case "charge.dispute.updated": {
      // Disputa (2r): queda en el libro (disputes), abre el caso en la cola «Disputas con el banco» y avisa al dueño.
      const due = Number((o.evidence_details as { due_by?: number } | undefined)?.due_by ?? 0), monto = Number(o.amount ?? 0);
      const d = await registrarDisputaEn(c, { stripeId: String(o.id), pi: String(o.payment_intent ?? ""), amount: monto, reason: String(o.reason ?? "general"), dueBy: due ? new Date(due * 1000).toISOString() : null, status: String(o.status ?? "needs_response") });
      // 3 dic (M4) · El aviso al negocio va con su llave, después del commit: si no queda, el evento falla y el reintento lo manda (una vez); (m5) si no
      // quedó por algo que no se arregla reintentando (falta la plantilla), alerta al equipo y sigue.
      return { aplicado: d.escrito, despues: async () => {
        if ((await avisarDisputa(d, monto)) === false) await avisoQueNoQuedo(ev, "biz_dispute", { es: "de la disputa al negocio", en: "about the dispute to the business" }, d.biz, `disputa:${d.id}`);
      } };
    }
    case "charge.dispute.closed": {
      // 3 dic (m1) · Si la disputa todavía no está en el libro (el cierre llegó antes que ella), cerrarDisputaEn lanza: se reintenta después (no queda
      // procesado: si no, «superaría» al created y la disputa no entraría nunca). (n1) Lo mira antes que el estado; con un estado desconocido, null: sin
      // aplicar. (n2) Ya cerrada en una entrega anterior que se cortó antes del aviso: vuelve a pedirlo (con su llave).
      const d = await cerrarDisputaEn(c, String(o.id), String(o.status ?? ""));
      if (!d) return { aplicado: false, motivo: `estado desconocido de la disputa (${String(o.status ?? "").slice(0, 40)})`, despues: null };
      return { aplicado: d.cambio || d.yaEstaba, despues: avisoDeCierre(ev, d) };
    }
    // 9k · Pagos al banco de una cuenta conectada (el martes): el libro propio (payouts) se pone al día; la conciliación lo compara cada día.
    case "payout.created":
    case "payout.updated":
    case "payout.paid":
    case "payout.failed":
    case "payout.canceled":
      return { aplicado: !!ev.account && (await (await import("@/lib/pagos-banco")).registrarPayout(ev.account, o, c)), motivo: "el payout sin cuenta o sin un id válido", despues: null };
  }
  return { aplicado: false, motivo: "tipo sin estado", despues: null };
}

/* n2 · El aviso del resultado de una disputa (ganada o perdida), después del commit: con su llave (uno por disputa) y diciendo si quedó, como el de la
   disputa nueva: si no quedó, el evento falla y el reintento lo vuelve a pedir; si falta su plantilla, alerta y sigue. null si no hay resultado que avisar. */
function avisoDeCierre(ev: Ev, d: { id: string; biz: string | null; op: string | null; st: string }): (() => Promise<void>) | null {
  if (d.st !== "won" && d.st !== "lost") return null;
  return async () => {
    if ((await avisarCierreDisputa(d)) === false) await avisoQueNoQuedo(ev, "biz_dispute_end", { es: "del resultado de la disputa al negocio", en: "about the dispute result to the business" }, d.biz, `disputa-fin:${d.id}`);
  };
}

/* El aviso de un evento de estado que no se aplica por «superado»: el de la disputa (created / updated) y el de su resultado (closed), con su llave,
   leído de la disputa en el libro. */
async function avisoDeEstado(c: PoolClient, ev: Ev): Promise<(() => Promise<void>) | null> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "stripe" }); // Seguridad · S-02 (0471): lo llama aplicarEstado, que ya declara al sistema
  // n2 · El cierre «superado» (llegó otro evento de la disputa después) también vuelve a pedir el aviso de su resultado, leído del libro.
  // m1 (revisión de Fable de c4a281c) · Y los efectos del cierre de su estado real (idempotentes): si un updated más nuevo la dejó final, quedan aquí.
  if (ev.type === "charge.dispute.closed") {
    await candadoDeDisputa(c, String(ev.data.object.id)); // E2 · candado del intento → fila (disputas › candadoDeDisputa)
    const x = (await c.query<{ id: string; biz: string | null; op: string | null; st: string; city: string | null }>(`select id::text, business_id as biz, operation_id::text as op, status as st, city_id as city from disputes where stripe_dispute_id = $1 for update`, [String(ev.data.object.id)])).rows[0];
    if (!x) return null;
    await efectosCierreEn(c, { id: x.id, city: x.city, antes: x.st }, x.st);
    return avisoDeCierre(ev, x);
  }
  if (ev.type !== "charge.dispute.created" && ev.type !== "charge.dispute.updated") return null;
  const o = ev.data.object, monto = Number(o.amount ?? 0);
  const d = (await c.query<{ id: string; biz: string | null; op: string | null }>(`select id::text, business_id as biz, operation_id::text as op from disputes where stripe_dispute_id = $1`, [String(o.id)])).rows[0];
  if (!d) return null;
  return async () => {
    if ((await avisarDisputa(d, monto)) === false) await avisoQueNoQuedo(ev, "biz_dispute", { es: "de la disputa al negocio", en: "about the dispute to the business" }, d.biz, `disputa:${d.id}`);
  };
}

/* 3 dic (tercera revisión de Fable, m5) · Un aviso que sale después del commit y no quedó: si es por algo pasajero (la base, la red), el evento falla y el
   reintento lo manda (lanza); si es por algo que reintentar no arregla (falta la plantilla del aviso), reintentar no sirve: alerta al equipo de dinero
   (notice_stuck webhook:<evento>, una) y el evento queda aplicado. Si no se puede saber (la base falla), lanza. */
/* m2 (revisión de Fable de c4a281c) · sujeto: el de la alerta, cuando el aviso es de un objeto que recibe muchos eventos (la disputa: una alerta por
   disputa, no una por cada evento que vuelve a pedir su aviso); sin él, webhook:<evento>. */
async function avisoQueNoQuedo(ev: Ev, tpl: string, que: { es: string; en: string }, negocio: string | null, sujeto?: string) {
  if (!(await (await import("@/lib/avisos")).plantillaFalta(tpl))) throw new Error(`el aviso ${que.es} no quedó`);
  await (await import("@/lib/dinero-alertas")).alertar("notice_stuck", sujeto ?? `webhook:${ev.id}`, { monto: 0, negocio, detalle: {
    es: `El aviso ${que.es} (evento de Stripe ${ev.id}, ${ev.type}) no se pudo mandar: falta su plantilla (${tpl}). El evento se aplicó; avisa a mano y revisa las plantillas.`,
    en: `The notice ${que.en} (Stripe event ${ev.id}, ${ev.type}) could not be sent: its template is missing (${tpl}). The event was applied; notify by hand and check the templates.` } });
}
