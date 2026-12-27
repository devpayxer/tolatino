import "server-only";
import type { PoolClient, QueryResultRow } from "pg";
import { qAcceso } from "./acceso-db";
import { db, tx } from "./db";
import { HORAS_LLAVE_STRIPE as HORAS_LLAVE } from "./cobros";
import { pasarela, type Consulta, type Hallado } from "./pagos/pasarela";

/* 9t5 (21 nov) · Preguntarle a la pasarela (0203). Una intención de dinero (un cobro de Pro, un cobro con tarjeta guardada, una transferencia al
   organizador) que pasa HORAS_LLAVE en camino sin respuesta ya no vuelve a Stripe con su llave (podría cobrar dos veces). En vez de quedarse 'pending'
   para siempre, el servidor le PREGUNTA a la pasarela qué pasó, por el dato propio que mandó al crear (metadata tl_intencion = '<tabla>:<id>', anotado en
   la fila ANTES de la llamada: gateway_ref), y cierra con esa verdad. Nadie afirma «sí se cobró / no se cobró» de memoria.
   - consultar(): la llamada a la pasarela (FUERA de cualquier transacción) y, en una transacción, la consulta anotada (gateway_checks, solo inserción) con
     la auditoría de quien la pidió, si es una persona del equipo. Lo que no se cierra solo (varios hallados, otro monto) alerta gateway_review.
   - veredicto(): lo último que dijo la pasarela de esa intención. Lo lee el cierre de cada tabla (suscripcion.ts › terminarCobro, cobro-fuera.ts ›
     terminarCobro, evt-liquidacion.ts › pagarUna), dentro o fuera de su transacción, sin volver a llamar a la pasarela.
   - «No llegó» (no_hallado → la intención falla y el siguiente cobro del objeto vuelve a poder salir) SOLO si la intención se mandó con el dato buscable
     (gateway_ref) y la consulta se hizo cuando ya habían pasado HORAS_LLAVE + MARGEN_NO_LLEGO_H desde que se mandó por primera vez (sent_at): el último
     reintento con la llave fue, como mucho, HORAS_LLAVE después de anotarla (la fila se anota antes de mandarse), y la búsqueda de Stripe tarda en ver lo
     nuevo (~1 min, hasta una hora en un incidente). Una intención sin gateway_ref (se mandó antes de 9t5) nunca se da por «no llegó». */
export const MARGEN_NO_LLEGO_H = 1;
/* Cada cuánto el barrido vuelve a preguntar por la misma intención (la acción del Super Admin no espera). */
export const CADA_MIN = 15;
/* 9t6 (0204) · También las renovaciones de una retención (hold_renewals: lo que se busca es una retención, «requires_capture» es hecha) y la devolución de
   lo que sobró decidida desde una gateway_review (gateway_refunds: entre las devoluciones de ese cobro o las reversiones de esa transferencia). */
/* 9t7 (0206) · Y las devoluciones de un cobro (refunds: las de lib/cobros y las de boletos) y las reversiones de una transferencia al organizador
   (event_settlement_reversals): entre las devoluciones de ESE cobro o las reversiones de ESA transferencia, como gateway_refunds. */
/* 9t8 (0207) · Y la devolución de lo no usado de un patrocinio (sponsorship_refunds): entre las devoluciones de ESE cobro, como refunds. */
/* 9w-12 (0278) · Y el dinero del repartidor independiente (lib/repartidor-dinero.ts): la devolución de un tramo (leg_charge_refunds, entre las de ESE cobro),
   la reversión de la transferencia de un pago fallido (driver_payout_reversals, entre las de ESA transferencia), el pago (driver_payouts: su transferencia
   en el grupo drvpago-<pago> y su payout en la cuenta del repartidor) y la retención de un tramo que quedó sin respuesta (leg_charges, una retención). Sin
   «Elegir cuál vale»: lo que no se cierra solo lo mira una persona en Stripe (delRepartidor). */
export type Tabla = "subscription_charges" | "offsession_charges" | "event_settlements" | "hold_renewals" | "gateway_refunds" | "refunds" | "event_settlement_reversals" | "sponsorship_refunds"
  | "leg_charge_refunds" | "driver_payout_reversals" | "driver_payouts" | "leg_charges" | "driver_payout_extra_reversals"
  | "fogon_liquidaciones" | "fogon_reversas"; // F-2 (1402) · lo que se le paga a un negocio por sus ventas con fecha, y lo que se le revierte (lib/fogon-liquidacion.ts)
/* 9w-12n1 · Y la reversión de cada transferencia que sobró de un pago con varias en Stripe (driver_payout_extra_reversals, revision-pasarela ›
   revertirVarios): entre las reversiones de ESA transferencia, como driver_payout_reversals. */
export const delRepartidor = (t: Tabla) => t === "leg_charge_refunds" || t === "driver_payout_reversals" || t === "driver_payouts" || t === "leg_charges" || t === "driver_payout_extra_reversals";
export type Resultado = "hecho" | "fallido" | "en_curso" | "no_hallado" | "varios" | "monto_distinto" | "sin_respuesta";
export type Origen = { origen: "barrido" } | { origen: "equipo"; staff: string; alGuardar?: (c: PoolClient) => Promise<unknown> };
/* 9t6 · revisado: una persona del equipo cerró la gateway_review de esta intención (gateway_reviews, una vez): «vale» (resultado hecho con el que eligió,
   ya comprobado contra lo que la pasarela dijo al decidir) o «ninguno» (lo hallado se devuelve y la intención falla sin contar como un «no» del banco). */
export type Veredicto = { resultado: Resultado; stripe: string | null; centavos: number | null; at: string; noLlego: boolean; marca: string | null; l4: string | null; revisado: "vale" | "ninguno" | null };
type Bi = { es: string; en: string };
import { usd as money } from "./dinero-comun";
export const refDe = (t: Tabla, id: string) => `${t}:${id}`;

/* Lo que se le pregunta a la pasarela de una intención: su dato buscable, el monto esperado y (transferencias) el grupo; (devolución de lo que sobró) el
   medio y el objeto de Stripe al que se devolvió. */
/* 9 dic (modo por cuenta) · via: la tarjeta o la cuenta con la que salió (un cobro, una transferencia): su modo dice a qué lado se pregunta (el simulador o
   Stripe). Sin ella, el simulador primero (fuera de producción) y, si ahí no está y hay clave, Stripe (pasarela › porLados). */
export type Sujeto = { tabla: Tabla; id: string; monto: number; ciudad: string | null; negocio: string | null; grupo?: string; medio?: "refund" | "reversal" | "transfer" | "payout"; objeto?: string; via?: string | null };
/* 9t6 · Lo que la consulta halló (para la decisión del equipo: el servidor la compara con lo que se eligió) y la fila que la anotó. */
export type Detalle = { hallados: Hallado[]; check: string | null };

/* 9t6 (0205) · Lo hallado en orden de creación (el primero arriba; sin fecha, al final y en el orden en que llegó) y cuántos se guardan con su detalle. */
export const MAX_DETALLE = 20;
export function enOrden<T extends { creado?: string | null }>(H: T[]): T[] {
  return H.map((h, i) => ({ h, i })).sort((a, b) => (a.h.creado && b.h.creado ? (a.h.creado < b.h.creado ? -1 : a.h.creado > b.h.creado ? 1 : a.i - b.i) : a.h.creado ? -1 : b.h.creado ? 1 : a.i - b.i)).map((x) => x.h);
}

/* ¿Toca preguntar? El barrido, una vez cada CADA_MIN por intención (la búsqueda de Stripe tiene su tope); la acción del equipo, siempre. */
export async function tocaConsultar(t: Tabla, id: string): Promise<boolean> {
  return !(await db().query(`select 1 from gateway_checks where subject_kind = $1 and subject_id = $2::bigint and at > now() - make_interval(mins => $3::int) limit 1`, [t, id, CADA_MIN])).rowCount;
}

/* La consulta: la pasarela primero (sin transacción abierta), después lo que dijo, anotado (con la auditoría de quien la pidió, en la misma transacción). */
export async function consultar(x: Sujeto, o: Origen, detalle?: Detalle): Promise<Resultado> {
  const ref = refDe(x.tabla, x.id);
  const r: Consulta = await (x.tabla === "event_settlements" || x.tabla === "fogon_liquidaciones" ? pasarela.buscarTransferencia(ref, x.grupo ?? "", x.id, x.via)
    : x.tabla === "driver_payouts" ? (x.medio === "payout" ? pasarela.buscarPayout(ref, x.objeto ?? "") : pasarela.buscarTransferencia(ref, x.grupo ?? "", x.id, x.objeto ?? x.via))
    : esDevolucion(x.tabla) || x.tabla === "leg_charge_refunds" || x.tabla === "driver_payout_reversals" || x.tabla === "driver_payout_extra_reversals" || x.tabla === "fogon_reversas"
      ? pasarela.buscarDevolucion(ref, x.medio === "reversal" || x.tabla === "event_settlement_reversals" || x.tabla === "driver_payout_reversals" || x.tabla === "driver_payout_extra_reversals" ? "reversal" : "refund", x.objeto ?? "")
    : pasarela.buscarCobro(ref, { retencion: x.tabla === "hold_renewals" || x.tabla === "leg_charges", via: x.via })).catch((): Consulta => ({ ok: false }));
  let resultado: Resultado, h: Hallado | null = null, n = 0;
  if (!r.ok) resultado = "sin_respuesta";
  else if ("varios" in r) { resultado = "varios"; n = r.varios.length; }
  else if (!r.hallado) resultado = "no_hallado";
  else { h = r.hallado; n = 1; resultado = h.centavos !== x.monto ? "monto_distinto" : h.estado; }
  // 9t6 (0205) · Lo hallado, con su detalle (estado, monto y cuándo se creó), en orden de creación y con tope: SOLO para mostrar en la hoja «Elegir cuál vale»
  // (dinero-alertas › opcionesDeAlertas). La decisión del equipo vuelve a preguntar a la pasarela y decide con ESA respuesta, nunca con esto.
  // Solo los que tienen la forma de un id de Stripe (la misma de gateway_checks_found_ok): uno del simulador con una fecha adentro no impide anotar la consulta.
  const found = !r.ok ? null : enOrden("varios" in r ? r.varios : r.hallado ? [r.hallado] : []).filter((v) => /^[a-z]{2,4}_[A-Za-z0-9_-]{3,200}$/.test(v.id)).slice(0, MAX_DETALLE).map((v) => ({ id: v.id, estado: v.estado, centavos: v.centavos, creado: v.creado ?? null }));
  const check = await tx(async (c) => {
    const g = (await c.query<{ id: string }>(`insert into gateway_checks (subject_kind, subject_id, lookup, origin, staff_id, result, stripe_id, amount_cents, found_n, city_id, found)
                   values ($1, $2::bigint, $3, $4, $5::uuid, $6, $7, $8, $9, (select id from cities where id = $10::text), $11::jsonb) returning id::text`,
      [x.tabla, x.id, ref, o.origen, o.origen === "equipo" ? o.staff : null, resultado, h?.id ?? (r.ok && "varios" in r ? r.varios.map((v) => v.id).join(",").slice(0, 200) : null), h?.centavos ?? null, n, x.ciudad,
        found ? JSON.stringify(found) : null])).rows[0]!;
    if (o.origen === "equipo") await o.alGuardar?.(c);
    return g.id;
  });
  if (detalle) { detalle.check = check; detalle.hallados = !r.ok ? [] : "varios" in r ? r.varios : r.hallado ? [r.hallado] : []; }
  // 9t6 · Lo que no se cierra solo lo cierra una persona del equipo desde la alerta («Elegir cuál vale»: lib/revision-pasarela.ts); el servidor vuelve a
  // preguntar y devuelve (o suelta, si es una retención; o revierte, si es una transferencia) lo que sobra.
  const sobra = x.tabla === "hold_renewals" ? { es: "suelta", en: "releases" } : x.tabla === "event_settlements" ? { es: "revierte", en: "reverses" } : { es: "devuelve", en: "refunds" };
  // 9t7 · Una devolución (o reversión) con varias en Stripe: se elige cuál vale; lo que salió de más NO se deshace con otra devolución (queda en la auditoría).
  // Con otro monto: no se elige; se mira en Stripe y se resuelve a mano en su alerta (el servidor vuelve a preguntar antes de dejarla marcar).
  // 9w-12 · El dinero del repartidor: sin «Elegir cuál vale» ni «Ninguno vale»; una persona lo mira en Stripe (y, una devolución o una reversión, la resuelve
  // a mano desde su alerta).
  // 9w-12n1 · Salvo el pago con VARIAS transferencias: «Revertir lo que sobra» (Repartidores › Pagos y costos; revision-pasarela › revertirVarios).
  if (resultado === "varios" && x.tabla === "driver_payouts" && x.medio === "transfer") await alertaRevisar(x, ref, {
    es: `Stripe tiene ${n} transferencias para un solo pago a un repartidor (${ref}, ${money(x.monto)}): no se cierra solo. En Repartidores › Pagos y costos, «Revertir lo que sobra»: el servidor vuelve a preguntar a Stripe, el pago sigue con la primera del monto del pago y las demás se revierten.`,
    en: `Stripe has ${n} transfers for a single driver payout (${ref}, ${money(x.monto)}): it does not close by itself. In Drivers › Payouts and costs, «Reverse the extra»: the server asks Stripe again, the payout goes on with the first one for the payout amount and the rest are reversed.` });
  // F-2 · Lo de una venta con fecha: sin «Elegir cuál vale»; una persona lo mira en Stripe.
  else if ((resultado === "varios" || resultado === "monto_distinto") && (x.tabla === "fogon_liquidaciones" || x.tabla === "fogon_reversas")) await alertaRevisar(x, ref, {
    es: `Stripe no dice lo que se esperaba de ${x.tabla === "fogon_reversas" ? "una reversión" : "un pago"} a un negocio por sus ventas con fecha (${ref}, ${money(x.monto)}; hallados: ${n}): no se cierra solo ni se manda otra vez. Míralo en Stripe.`,
    en: `Stripe does not show what was expected for ${x.tabla === "fogon_reversas" ? "a reversal" : "a payout"} to a business for its dated sales (${ref}, ${money(x.monto)}; found: ${n}): it does not close by itself and is not sent again. Check it in Stripe.` });
  else if ((resultado === "varios" || resultado === "monto_distinto") && delRepartidor(x.tabla)) await alertaRevisar(x, ref, resultado === "varios"
    // 9w-12r1 · La devolución de un tramo y la reversión de un pago: «Elegir cuál vale» en la alerta (revision-pasarela › decidirRepartidor).
    ? x.tabla === "leg_charge_refunds" || x.tabla === "driver_payout_reversals"
      ? { es: `Stripe tiene ${n} para una sola ${x.tabla === "driver_payout_reversals" ? "reversión de un pago a un repartidor" : "devolución de un envío"} (${ref}, ${money(x.monto)}): no se cierra sola. Elige en la alerta cuál vale; el servidor vuelve a preguntar a Stripe y la cierra con esa, una vez. Lo que salió de más no se deshace desde aquí: queda en la auditoría.`,
          en: `Stripe has ${n} for a single ${x.tabla === "driver_payout_reversals" ? "driver payout reversal" : "delivery refund"} (${ref}, ${money(x.monto)}): it does not close by itself. Choose in the alert which one counts; the server asks Stripe again and closes it with that one, once. What went out in excess is not undone from here: it stays in the audit log.` }
      : { es: `Stripe tiene ${n} objetos para una sola intención del dinero de un repartidor (${ref}, ${money(x.monto)}): no se cierra sola. Míralo en Stripe; lo que salió de más no se deshace desde aquí.`,
        en: `Stripe has ${n} objects for a single intent of a driver's money (${ref}, ${money(x.monto)}): it does not close by itself. Check it in Stripe; what went out in excess is not undone from here.` }
    : { es: `Stripe tiene ${h!.id} por ${money(h!.centavos)} para una intención de ${money(x.monto)} del dinero de un repartidor (${ref}): no se cierra sola. Míralo en Stripe.`,
        en: `Stripe has ${h!.id} for ${money(h!.centavos)} for an intent of ${money(x.monto)} of a driver's money (${ref}): it does not close by itself. Check it in Stripe.` });
  else if ((resultado === "varios" || resultado === "monto_distinto") && esDevolucion(x.tabla)) await alertaRevisar(x, ref, resultado === "varios"
    ? { es: `Stripe tiene ${n} para una sola ${x.tabla === "event_settlement_reversals" ? "reversión" : "devolución"} (${ref}, ${money(x.monto)}): no se cierra sola. Elige en la alerta cuál vale; la intención queda hecha con esa. Lo que salió de más no se deshace desde aquí: queda en la auditoría para verlo con la persona.`,
        en: `Stripe has ${n} for a single ${x.tabla === "event_settlement_reversals" ? "reversal" : "refund"} (${ref}, ${money(x.monto)}): it does not close by itself. Choose in the alert which one counts; the intent is done with it. What went out in excess is not undone from here: it stays in the audit log to sort out with the person.` }
    : { es: `Stripe tiene ${h!.id} por ${money(h!.centavos)} para una ${x.tabla === "event_settlement_reversals" ? "reversión" : "devolución"} de ${money(x.monto)} (${ref}): no se cierra sola. Míralo en Stripe y resuélvela a mano desde su alerta (el servidor vuelve a preguntar antes de dejarla marcar).`,
        en: `Stripe has ${h!.id} for ${money(h!.centavos)} for a ${x.tabla === "event_settlement_reversals" ? "reversal" : "refund"} of ${money(x.monto)} (${ref}): it does not close by itself. Check it in Stripe and resolve it manually from its alert (the server asks again before letting you mark it).` });
  else if (resultado === "varios" || resultado === "monto_distinto") await alertaRevisar(x, ref, resultado === "varios"
    ? { es: `Stripe tiene ${n} objetos para una sola intención (${ref}, ${money(x.monto)}): no se cierra sola. Elige en la alerta cuál vale; el servidor vuelve a preguntar a Stripe y ${sobra.es} lo que sobra.`,
        en: `Stripe has ${n} objects for a single intent (${ref}, ${money(x.monto)}): it does not close by itself. Choose in the alert which one counts; the server asks Stripe again and ${sobra.en} the rest.` }
    : { es: `Stripe tiene ${h!.id} por ${money(h!.centavos)} para una intención de ${money(x.monto)} (${ref}): no se cierra sola. ${x.tabla === "event_settlements" ? "Míralo en Stripe." : `En la alerta, «Ninguno vale» lo ${sobra.es} y la intención queda fallida.`}`,
        en: `Stripe has ${h!.id} for ${money(h!.centavos)} for an intent of ${money(x.monto)} (${ref}): it does not close by itself. ${x.tabla === "event_settlements" ? "Check it in Stripe." : `In the alert, «None counts» ${sobra.en} it and the intent fails.`}` });
  return resultado;
}
/* 9t7 · Las intenciones que devuelven dinero (no lo cobran): con varias en Stripe solo se elige cuál vale. */
export const esDevolucion = (t: Tabla) => t === "refunds" || t === "event_settlement_reversals" || t === "gateway_refunds" || t === "sponsorship_refunds";
export async function alertaRevisar(x: { monto: number; ciudad: string | null; negocio: string | null }, ref: string, detalle: Bi) {
  await (await import("./dinero-alertas")).alertar("gateway_review", ref, { monto: x.monto, negocio: x.negocio, ciudad: x.ciudad, detalle }).catch(() => undefined);
}

/* Lo último que dijo la pasarela de una intención, y si cuenta como «no llegó» (con el dato buscable y pasado el margen desde que se mandó; en una
   transferencia, desde que su llave volvió a valer, si volvió). `c`: la transacción del cierre, si la hay (solo lee). */
export async function veredicto(t: Tabla, id: string, c?: Pick<PoolClient, "query">): Promise<Veredicto | null> {
  // La tabla y el «desde» salen de una lista cerrada escrita aquí, nunca del parámetro tal cual (Semgrep, CI 44889132454: un nombre de tabla que
  // llega de afuera no entra al texto de una consulta, aunque hoy todos los que llaman pasen un valor fijo).
  const tabla = t === "subscription_charges" ? "subscription_charges" : t === "offsession_charges" ? "offsession_charges" : t === "event_settlements" ? "event_settlements" : t === "hold_renewals" ? "hold_renewals" : t === "gateway_refunds" ? "gateway_refunds"
    : t === "refunds" ? "refunds" : t === "event_settlement_reversals" ? "event_settlement_reversals" : t === "sponsorship_refunds" ? "sponsorship_refunds"
    : t === "leg_charge_refunds" ? "leg_charge_refunds" : t === "driver_payout_reversals" ? "driver_payout_reversals" : t === "driver_payouts" ? "driver_payouts" : t === "leg_charges" ? "leg_charges"
    : t === "driver_payout_extra_reversals" ? "driver_payout_extra_reversals" : t === "fogon_liquidaciones" ? "fogon_liquidaciones" : t === "fogon_reversas" ? "fogon_reversas" : null;
  if (!tabla) throw new Error("veredicto: tabla desconocida");
  // 9t7 · Una devolución o reversión cuya llave volvió a valer (nunca llegó): desde que volvió a valer (la de antes ya se dio por no llegada).
  const desde = tabla === "event_settlements" ? "greatest(z.sent_at, coalesce(z.key_from, z.paying_at))"
    : tabla === "refunds" || tabla === "event_settlement_reversals" || tabla === "sponsorship_refunds" || tabla === "leg_charge_refunds" || tabla === "driver_payout_reversals" || tabla === "driver_payouts"
      || tabla === "driver_payout_extra_reversals" || tabla === "fogon_liquidaciones" || tabla === "fogon_reversas" ? "greatest(z.sent_at, coalesce(z.key_from, z.sent_at))" : "z.sent_at";
  // 9w-12 · La retención de un tramo no guarda sent_at ni gateway_ref: su dato (tl_intencion) va desde que nace (0269) y su llave (tramo-<cobro>) no se manda
  // pasadas HORAS_LLAVE desde que nació (repartidor-dinero › retenerTramo): su «no llegó» se mide desde created_at.
  const noLlego = tabla === "leg_charges" ? "(g.result = 'no_hallado' and g.at >= z.created_at + make_interval(hours => $3::int))"
    : `(g.result = 'no_hallado' and z.gateway_ref is not null and z.sent_at is not null and g.at >= ${desde} + make_interval(hours => $3::int))`;
  // 9t6 · La decisión del equipo (gateway_reviews, una vez) manda sobre la última consulta: ya se comprobó contra lo que la pasarela dijo al decidir.
  const rv = (await (c ?? db()).query<{ d: "vale" | "ninguno"; stripe: string | null; centavos: number; at: string }>(
    `select decision as d, stripe_id as stripe, amount_cents as centavos, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at from gateway_reviews where subject_kind = $1 and subject_id = $2::bigint`, [tabla, id])).rows[0];
  // «Ninguno» no es un «no» del banco ni un «no llegó»: un cierre que no lo conoce (revisado) lo deja en camino; los que lo conocen fallan con 'devuelto'.
  if (rv) return { resultado: rv.d === "vale" ? "hecho" : "no_hallado", stripe: rv.stripe, centavos: rv.centavos, at: rv.at, noLlego: false, marca: null, l4: null, revisado: rv.d };
  // 27 dic · Lo de las ventas con fecha tiene RLS: sin decir quién pide, la base no enseña la fila y un pago cortado no se cerraba nunca.
  const preguntaDe = <R extends QueryResultRow>(t: string, x: unknown[]) => (!c && (tabla === "fogon_liquidaciones" || tabla === "fogon_reversas") ? qAcceso<R>({ sistema: "fogon" }, t, x) : (c ?? db()).query<R>(t, x));
  const v = (await preguntaDe<Veredicto>(
    `select g.result as resultado, g.stripe_id as stripe, g.amount_cents as centavos, to_char(g.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
            ${noLlego} as "noLlego",
            null::text as marca, null::text as l4, null::text as revisado
       from gateway_checks g join ${tabla} z on z.id = g.subject_id
      where g.subject_kind = $1 and g.subject_id = $2::bigint order by g.at desc, g.id desc limit 1`, [tabla, id, HORAS_LLAVE + MARGEN_NO_LLEGO_H])).rows[0];
  return v ?? null;
}
/* 23 dic (plan cta2) · Un cobro que YA salió hacia la pasarela y cuyo pagador ya no puede pagar ese negocio: nunca se vuelve a mandar con su llave (podría cobrar ahora); solo se
   pregunta (una vez cada CADA_MIN; pasadas HORAS_LLAVE lo pregunta su barrido) y quien llama cierra con esto: «hecho» → se devuelve, nunca se aplica; «no» → fallida con ese
   motivo; «calla» → sigue en camino hasta la siguiente vuelta. El intento que quedó esperando a su banco se suelta: nadie lo va a confirmar. */
export type DelAnterior = { e: "hecho"; pi: string } | { e: "no"; motivo: "devuelto" | "consulta_fallido" | "nunca_llego" } | { e: "calla" };
export async function preguntarDelAnterior(t: "subscription_charges" | "offsession_charges", a: { id: string; monto: number; pm: string; payer: string; negocio: string; ciudad: string | null; vieja: boolean }): Promise<DelAnterior> {
  if (!a.vieja && !(await revisada(t, a.id)) && (await tocaConsultar(t, a.id))) await consultar({ tabla: t, id: a.id, monto: a.monto, ciudad: a.ciudad, negocio: a.negocio, via: a.pm }, { origen: "barrido" });
  const v = await veredicto(t, a.id);
  if (v?.revisado === "ninguno") return { e: "no", motivo: "devuelto" };
  if (v?.resultado === "hecho" && v.stripe) return { e: "hecho", pi: v.stripe };
  if (v?.resultado === "fallido") return { e: "no", motivo: "consulta_fallido" };
  if (v?.noLlego) return { e: "no", motivo: "nunca_llego" };
  if (v?.resultado === "en_curso" && v.stripe && (await pasarela.intento(v.stripe))?.estado === "requires_action") {
    const r = await (await import("./cobros")).soltarSuelta(v.stripe, { que: { es: "Cobro que esperaba al banco de quien ya no maneja los cobros del negocio", en: "Charge waiting on the bank of someone who no longer handles the business’s billing" },
      monto: a.monto, persona: a.payer, negocio: a.negocio, ciudad: a.ciudad, luego: "deja", ultimo: a.vieja });
    if (r.e === "liberada") return { e: "no", motivo: "consulta_fallido" };
  }
  return { e: "calla" };
}
/* 9t6 · ¿Una persona del equipo ya decidió esta intención? (Los barridos y «Preguntar a Stripe ahora» no vuelven a preguntar: cierran con la decisión.) */
export async function revisada(t: Tabla, id: string): Promise<boolean> {
  return !!(await db().query(`select 1 from gateway_reviews where subject_kind = $1 and subject_id = $2::bigint`, [t, id])).rowCount;
}

/* Cómo lo dice la alerta del Super Admin (y el mensaje de la acción). */
export const RESULTADO: Record<Resultado, Bi> = {
  hecho: { es: "sí salió", en: "it went through" }, fallido: { es: "el banco dijo que no o se canceló", en: "the bank declined it or it was canceled" },
  en_curso: { es: "sigue en curso en Stripe (p. ej. el banco pide verificar)", en: "still in progress at Stripe (e.g. the bank asks to verify)" },
  no_hallado: { es: "no está en Stripe", en: "it is not in Stripe" }, varios: { es: "hay más de uno en Stripe: lo decide una persona", en: "there is more than one in Stripe: a person decides" },
  monto_distinto: { es: "está en Stripe con otro monto: lo decide una persona", en: "it is in Stripe with another amount: a person decides" },
  sin_respuesta: { es: "Stripe no contestó la consulta", en: "Stripe did not answer the query" },
};

/* La alerta «sin respuesta» de una intención se cierra sola cuando deja de estar en camino (las alertas las escribe solo lib/dinero-alertas.ts). */
export async function cerrarAlertaSola(kind: import("./dinero-alertas").KindSola, sujeto: string, nota: Bi): Promise<boolean> {
  return (await import("./dinero-alertas")).cerrarAlertaSola(kind, sujeto, nota);
}

/* La auditoría del cierre por la consulta (el sistema cerró con lo que dijo Stripe), en la transacción del cierre. */
export async function auditarCierre(c: Pick<PoolClient, "query">, t: Tabla, id: string, ciudad: string | null, after: Record<string, unknown>) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'dinero.consulta.cerrar', $1, $2, (select id from cities where id = $3::text), $4::jsonb)`,
    [t, id, ciudad, JSON.stringify({ origen: "consulta a la pasarela", ...after })]);
}
