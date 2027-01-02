import "server-only";
import type { Staff } from "./admin";
import { db, tx } from "./db";
import { COBRO_DE_LA_ALERTA, NUMERO_DE_LA_ALERTA, OPERACION_DE_LA_ALERTA, OPERACION_DELICADA } from "./delicado-equipo";
import { aSuNombre, esSuNegocio, esSuPersona, vendioEsosBoletos } from "./su-persona";

/* 9k · Las alertas del dinero que Stripe nunca hace (L800, L821, L357, L393; fase9-apertura.md §4 9k):
   - refund_stuck: una devolución que Stripe sigue rechazando (tarjeta cerrada, cuenta con disputa) pasado dinero_alerta_intentos;
   - transfer_reversal_stuck: revertir una transferencia al organizador que no tiene saldo, pasado el mismo número de intentos;
   - dispute_due: una disputa sin responder a disputa_alerta_dias del plazo del banco;
   - payout_failed: un pago al banco que falló;
   - recon_diff / recon_no_corrio: la conciliación del día con diferencias sin dueño, o que no corrió o falló (lib/conciliacion.ts).
   Una alerta por tipo y objeto (money_alerts, solo inserción: dos barridos no avisan dos veces) y el aviso al equipo de dinero (Admin y Finanzas). Quién se
   hizo cargo y cómo se resolvió va en money_alert_notes (solo inserción). El camino manual: una devolución o una reversión atascada se resuelve fuera de
   Stripe con su nota (refunds / event_settlement_reversals.manual_*: el barrido deja de reintentarla y sigue contando como hecha; la base lo impone). */
/* 9t2 (0198) · refund_failed: una devolución hecha que Stripe dio por fallida después (webhook charge.refund.updated); charge_unapplied: un cobro
   de Pro que salió mientras el plan cambiaba (no se pisó el cambio: el equipo de dinero decide si se devuelve). */
/* 9t3 (0199) · transfer_stuck: la transferencia al organizador lleva HORAS_LLAVE en camino sin un «sí» de Stripe (ya no se pide otra vez con la
   misma llave); charge_stuck: un cobro de Pro anotado que lleva HORAS_LLAVE sin respuesta de Stripe (no se cobra otra vez). Las dos, para mirar en Stripe. */
/* 9t4 (0202) · offsession_stuck: un cobro con tarjeta guardada (plan del Hogar, renta, renovación de un patrocinio) anotado que lleva HORAS_LLAVE sin
   respuesta de Stripe (no se cobra otra vez); offsession_unapplied: uno que salió cuando lo que pagaba ya había cambiado (no se aplicó: el equipo decide si
   se devuelve). lib/cobro-fuera.ts. */
/* 9t5 (0203) · charge_stuck, offsession_stuck y transfer_stuck ya no se quedan para siempre: el barrido (y «Preguntar a Stripe ahora») le pregunta a la
   pasarela y la intención se cierra con lo que dijo (lib/consulta-pasarela.ts); la alerta se cierra sola (nota 'resuelta_sola', sin persona) cuando la
   intención deja de estar en camino, y muestra qué dijo la última consulta y cuándo. gateway_review: la consulta encontró algo que no se cierra solo (varios
   objetos para una intención, otro monto, un cobro de Pro de un período ya cobrado). */
/* 9t6 (0204) · hold_stuck: la renovación de una retención (depósito de una renta, lo retenido de un estimado) que Stripe no contestó y la consulta no cerró
   (lib/renovar-retencion.ts): la vieja no se soltó ni se avisó a nadie. extra_refund_stuck: devolver (o revertir) lo que Stripe hizo de más, decidido al
   cerrar una gateway_review (lib/revision-pasarela.ts), que Stripe rechazó o que no se cierra sola. gateway_review se cierra con «Elegir cuál vale». */
/* 28 nov (0239, LAUNCH 9q «Las alertas de un aviso que no llegó salen como «una retención atascada»») · notice_stuck: un aviso que no llegó, con todos sus
   reintentos (aviso:<cobro>, cobros › alertarAvisoTarde; tarjeta:<intención>, rentas › alertarTarjeta). Antes eran hold_stuck y el equipo leía «retención
   atascada». La base no abre una segunda alerta del mismo aviso con ninguno de los dos tipos (una cerrada de antes de 0239 sigue siendo hold_stuck). */
/* 29 nov (0249, LAUNCH 9q «El plan del Hogar cuenta "el negocio no tiene cuenta de cobro" como un "no" del banco») · account_missing: un negocio con planes
   del Hogar y sin su cuenta de cobro conectada (planes › esperaCuenta): sus planes esperan sin visitas ni cobros. Una por negocio mientras tenga planes
   esperando (sujeto cuenta:<negocio>:<plan>:<mes> del primero); se cierra sola cuando ninguno espera (la conectó y siguieron, o se cancelaron). */
export type TipoAlerta = "refund_stuck" | "transfer_reversal_stuck" | "dispute_due" | "recon_diff" | "recon_no_corrio" | "payout_failed" | "refund_failed" | "charge_unapplied"
  | "transfer_stuck" | "charge_stuck" | "offsession_stuck" | "offsession_unapplied" | "gateway_review" | "hold_stuck" | "extra_refund_stuck" | "notice_stuck" | "account_missing"
  /* 3 dic (0267) · webhook_stuck: un evento de Stripe que no se pudo aplicar después de stripe-eventos › TOPE_INTENTOS intentos (sujeto: el id del evento);
     se cierra sola cuando se aplica (el barrido lo sigue intentando). */
  | "webhook_stuck"
  /* 4 dic (0269, 9w-2) · connect_cost: el costo estimado de Connect del mes (pagos a repartidores) pasó connect_tope_mes_cents (sujeto connect:<AAAA-MM>). */
  | "connect_cost"
  /* 4 dic (0273, 9w-6) · voz_cost: el costo estimado de las llamadas con número oculto del mes llegó al 80 % de llamada_tope_mes_cents (sujeto voz:<AAAA-MM>);
     al 100 % la base ya no deja llamar. */
  | "voz_cost"
  /* E1 (0321, LAUNCH 966) · connected_negative: una cuenta conectada quedó con saldo negativo en Stripe (lib/saldo-conectadas.ts; sujeto saldo:<cuenta>:<día>,
     uno por episodio); se cierra sola cuando el saldo vuelve a cero o más. */
  | "connected_negative"
  /* E2 (0380, LAUNCH 9t «una disputa sin cobro no frena "Devuelta por fuera"») · dispute_unlinked: una disputa que pasados DISPUTA_SIN_COBRO_MIN sigue sin
     su cobro en el libro (llegó antes que él, o es de otra cuenta): «Devuelta por fuera», «Devolver otra vez» y el martes del organizador no la ven. Sujeto
     el id de la disputa; se cierra sola cuando la base la une a su cobro (payments_une_disputas). */
  | "dispute_unlinked"
  /* 9dd-9 (0425) · drive_recon: la conciliación diaria con DoorDash encontró una diferencia (sujeto drive:<clase>:<external_delivery_id>, una por clase y
     entrega; lib/drive-conciliacion.ts). Se cierra sola cuando la corrida del día ya no la ve; si no, la explica o la cierra el equipo con su motivo. */
  | "drive_recon"
  /* P-2b (0554) · encargo_stuck: un encargo con entrega sigue «En camino» y cobrado 24 h después de su franja (sujeto encargo:<operación>, uno por encargo). Se
     cierra sola cuando el encargo termina (encargos-ciclo › avisarEnCamino). */
  | "encargo_stuck"
  /* S-89 (0864) · listo_stuck: un pedido aceptado que sigue sin estar listo, sin salir o sin que DoorDash lo recoja (sujeto listo:<operación>), o listo que nadie
     recogió y no se pudo cerrar solo (reco_:<operación>). Uno por pedido; la abre y la cierra pedido-tarde › barrerPedidosTarde. */
  | "listo_stuck"
  /* 0829 · cash_late_stuck: un cobro en efectivo que subió tarde y nadie ha decidido en tres días (sujeto cobro:<fila de delivery_late_steps>). La abre el barrido y la cierra
     la decisión (lib/cobro-tardio.ts); nunca se decide solo. */
  | "cash_late_stuck"
  /* C-11a (1284) · mesa_disputa: el cliente no está de acuerdo con el cargo de su mesa y nadie del equipo lo ha decidido (sujeto mesa:<operación>). Se abre faltando
     2 días para que se suelte sola y se cierra sola al decidirla o soltarse (mesa-garantia › barrerGarantias). */
  | "mesa_disputa"
  /* KC (0728) · visit_stuck: una cita que nadie marcó y que no se devuelve sola, porque tiene trabajo aprobado o empezado, una Ayuda o una disputa (sujeto cita:<operación>, una por
     cita). La abre y la cierra cita-silencio › pasarAlEquipo. */
  | "visit_stuck"
  /* 23 dic (1179) · served_unbilled: una mensualidad que no se cobró aunque su servicio sí se dio (el barrido estuvo parado y lo parado no se cobra): la visita de un
     plan del Hogar, o Pro encendido. Sujeto plan:<plan>:<día de cobro> o pro:<negocio>:<inicio>, una por período. Decide el equipo; no se cierra sola. */
  | "served_unbilled"
  /* 24 dic (S-88, 0838) · plan_visit_lost: una visita de un plan que no se dio y no se pudo reponer sola (sujeto visita:<operación>). Decide el equipo; no se cierra sola. */
  | "plan_visit_lost"
  /* A-1 (0561) · entrega_stuck: un pedido con envío (comida, mercado o tienda) sigue «En camino» mucho después de su plazo (sujeto entrega:<operación>, uno
     por pedido). La abre y la cierra la alarma «en camino» de A-1. */
  /* S-114 (1005) · driver_hold: los pagos de un repartidor esperan (en revisión o en pausa; sujeto repartidor:<persona>, uno por persona) o
     su revisión pasó los 7 días (repartidor-vencida:<persona>: urgente, arriba de la lista, cada día). Se cierra sola cuando sus pagos siguen (lib/repartidor-freno.ts). (1350) disputa-fraude:<disputa>:
     un cliente marcó como fraude un viaje suyo; solo avisa, no frena nada, y se marca resuelta. */
  | "driver_hold"
  | "entrega_stuck"
  /* TIE-0 · S8 (0930) · sin_recoger: algo de una tienda ya pagado que nadie recogió en los días que ella lo guarda (sujeto recoger:<operación>). La abre y la cierra lib/sin-recoger.ts. */
  | "sin_recoger";
type Bi = { es: string; en: string };
const QUE: Record<TipoAlerta, Bi> = {
  refund_stuck: { es: "una devolución atascada", en: "a stuck refund" }, transfer_reversal_stuck: { es: "una transferencia sin saldo para revertir", en: "a transfer that cannot be reversed" },
  dispute_due: { es: "una disputa por vencer", en: "a dispute about to expire" }, recon_diff: { es: "el dinero no cuadra", en: "money does not match" },
  recon_no_corrio: { es: "la conciliación no corrió", en: "reconciliation did not run" }, payout_failed: { es: "un pago al banco falló", en: "a bank payout failed" },
  refund_failed: { es: "una devolución que Stripe dio por fallida", en: "a refund Stripe marked as failed" }, charge_unapplied: { es: "un cobro de Pro sin aplicar", en: "an unapplied Pro charge" },
  transfer_stuck: { es: "una transferencia al organizador sin respuesta", en: "an organizer transfer with no answer" }, charge_stuck: { es: "un cobro de Pro sin respuesta", en: "a Pro charge with no answer" },
  offsession_stuck: { es: "un cobro con tarjeta guardada sin respuesta", en: "a saved-card charge with no answer" },
  offsession_unapplied: { es: "un cobro con tarjeta guardada sin aplicar", en: "an unapplied saved-card charge" },
  gateway_review: { es: "lo que dijo Stripe no se cierra solo", en: "what Stripe said does not close by itself" },
  // 9v (quinta tanda) · hold_stuck también es la retención que la pasarela no soltó (cobros › soltarRetencion, sujeto liberar:<cobro>), no solo la renovación.
  hold_stuck: { es: "una retención atascada (no se soltó o no se renovó)", en: "a stuck hold (not released or not renewed)" },
  extra_refund_stuck: { es: "devolver lo que Stripe hizo de más", en: "refunding what Stripe made in excess" },
  notice_stuck: { es: "un aviso que no llegó", en: "a notice that did not arrive" },
  account_missing: { es: "un negocio con planes y sin su cuenta de cobro", en: "a business with plans and no payout account" },
  webhook_stuck: { es: "un evento de Stripe que no se pudo aplicar", en: "a Stripe event that could not be applied" },
  connect_cost: { es: "el costo de Connect del mes pasó su aviso", en: "this month's Connect cost went over its alert" },
  voz_cost: { es: "las llamadas con número oculto llegaron al 80 % del tope del mes", en: "masked calls reached 80% of the monthly cap" },
  connected_negative: { es: "una cuenta de cobro quedó con saldo negativo en Stripe", en: "a payout account has a negative Stripe balance" },
  dispute_unlinked: { es: "una disputa sin su cobro en el libro", en: "a dispute without its charge in the ledger" },
  drive_recon: { es: "DoorDash no cuadra con el libro", en: "DoorDash does not match the ledger" },
  encargo_stuck: { es: "un encargo salió y nadie lo cerró", en: "a special order left and nobody closed it" },
  visit_stuck: { es: "nadie dijo cómo terminó una cita", en: "nobody said how a booking ended" },
  plan_visit_lost: { es: "una visita de un plan que no se pudo reponer", en: "a plan visit that could not be replaced" },
  served_unbilled: { es: "un mes con servicio que no se cobró", en: "a month with service that was not charged" },
  entrega_stuck: { es: "un pedido sin cerrar", en: "an order not closed" },
  sin_recoger: { es: "algo ya pagado que nadie recogió", en: "something paid was never picked up" },
  cash_late_stuck: { es: "un cobro en efectivo sigue sin aclararse", en: "a cash payment is still unresolved" },
  listo_stuck: { es: "un pedido pasó su hora y sigue abierto", en: "an order is past its time and still open" },
  mesa_disputa: { es: "una garantía de mesa por decidir", en: "a table guarantee to decide" },
  driver_hold: { es: "los pagos de un repartidor por revisar", en: "a driver's payouts to review" },
};
/* 9dd-9 · Dónde se mira cada alerta (el aviso lleva ahí). Las que no están aquí, en Planes › Ingresos (su plantilla din_alerta lo dice). */
const DONDE: Partial<Record<TipoAlerta, string>> = { drive_recon: "/admin/transacciones/doordash?tab=conciliacion", encargo_stuck: "/admin/transacciones?tab=enc", entrega_stuck: "/admin/transacciones", sin_recoger: "/admin/transacciones", listo_stuck: "/admin/transacciones", cash_late_stuck: "/admin/repartidores?tab=cobros", mesa_disputa: "/admin/transacciones", driver_hold: "/admin/repartidores", visit_stuck: "/admin/transacciones" };
/* E2 (0380) · Los minutos que una disputa puede esperar a su cobro antes de alertar (el cobro y la disputa llegan por webhooks distintos). */
export const DISPUTA_SIN_COBRO_MIN = 15;
/* E2 (revisión independiente, 3 y 4) · Solo las que guardaron su intento (las de antes de 0380 no lo tienen: no hay cómo unirlas) y de los últimos 30 días:
   el barrido no crece con el histórico (índice parcial disputes_sin_cobro_creado_idx). Una más vieja que siga sin cobro ya tuvo su alerta. */
export const DISPUTA_SIN_COBRO_DIAS = 30;
import { usd as money, motivoDinero, MOTIVO_DEVOLUCION_MAX } from "./dinero-comun";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "@/lib/acceso-db";
import type { PoolClient } from "pg";
import { CAPTURA_TERMINAL_SQL } from "./deposito-comun";

/* Anota la alerta (una vez) y, si es nueva, avisa al equipo de dinero. */
export async function alertar(kind: TipoAlerta, sujeto: string, x: { monto: number; detalle: Bi; negocio?: string | null; ciudad?: string | null }): Promise<boolean> {
  const n = (await db().query<{ id: string }>(
    `insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail)
     values ($1::text, $2::text, (select id from businesses where id = $3::text), (select id from cities where id = $4::text), $5::bigint, $6::jsonb)
     on conflict (kind, subject_id) do nothing returning id::text`, [kind, sujeto.slice(0, 200), x.negocio ?? null, x.ciudad ?? null, Math.round(x.monto), JSON.stringify(x.detalle)])).rows[0];
  if (!n) return false;
  await avisarEquipo(kind, x);
  return true;
}
async function avisarEquipo(kind: TipoAlerta, x: { detalle: Bi; ciudad?: string | null }): Promise<void> {
  const equipo = (await db().query<{ id: string; lang: string | null }>(
    `select m.user_id::text as id, u.lang from staff_members m join users u on u.id = m.user_id where m.status = 'active' and m.role in ('admin', 'finanzas')
        and ($1::text is null or cardinality(coalesce(m.cities, '{}'::text[])) = 0 or $1::text = any(m.cities))`, [x.ciudad ?? null]).catch(() => ({ rows: [] as { id: string; lang: string | null }[] }))).rows;
  const donde = DONDE[kind];
  if (equipo.length) await (await import("./avisos")).avisarMuchos(equipo.map((u) => u.id), donde ? "din_aviso" : "din_alerta",
    { es: { que: QUE[kind].es, detalle: x.detalle.es }, en: { que: QUE[kind].en, detalle: x.detalle.en } }, { href: donde ?? `/admin/planes?tab=ing` }).catch(() => undefined);
}
/* 9w-12o2 · Como alertar, DENTRO de la transacción de quien cambia el dinero (la intención queda fallida y su alerta, juntas o ninguna). Si la alerta de ese
   sujeto ya existe (p. ej. la de «no sale» a los 5 intentos), se le deja la nota 'reabierta_sola' (sin persona) con el motivo nuevo bajo su candado: vuelve
   a estar abierta con lo que pasó ahora. Una resuelta a mano no se toca. true = nueva o con su nota: quien llama avisa al equipo DESPUÉS del commit
   (avisarAlEquipo). */
export async function alertarEnTx(c: Pick<import("pg").PoolClient, "query">, kind: TipoAlerta, sujeto: string, x: { monto: number; detalle: Bi; negocio?: string | null; ciudad?: string | null }): Promise<boolean> {
  const n = (await c.query<{ id: string }>(
    `insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail)
     values ($1::text, $2::text, (select id from businesses where id = $3::text), (select id from cities where id = $4::text), $5::bigint, $6::jsonb)
     on conflict (kind, subject_id) do nothing returning id::text`, [kind, sujeto.slice(0, 200), x.negocio ?? null, x.ciudad ?? null, Math.round(x.monto), JSON.stringify(x.detalle)])).rows[0];
  if (n) return true;
  const a = (await c.query<{ id: string }>(`select a.id::text from money_alerts a where a.kind = $1 and a.subject_id = $2 for update`, [kind, sujeto.slice(0, 200)])).rows[0];
  if (!a) return false;
  const ult = (await c.query<{ ult: string | null }>(`select (select n.action from money_alert_notes n where n.alert_id = $1::bigint order by n.at desc, n.id desc limit 1) as ult`, [a.id])).rows[0]?.ult;
  if (ult === "resuelta_a_mano") return false;
  await c.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'reabierta_sola', null, $2)`, [a.id, `${x.detalle.es} · ${x.detalle.en}`.slice(0, 500)]);
  return true;
}
/* E2 (LAUNCH 9q «0249: lo que queda» (6)) · Como alertarEnTx, sin reabrir: anota la alerta de ese sujeto si no existe y dice si es nueva; si ya existe
   (abierta o cerrada) no la toca. Para quien decide «¿hay una abierta?» bajo su propio candado en la misma transacción (planes › avisosPlan, una
   account_missing por negocio). El aviso al equipo, con avisarAlEquipo, después del commit. */
export async function anotarNuevaEnTx(c: Pick<import("pg").PoolClient, "query">, kind: TipoAlerta, sujeto: string, x: { monto: number; detalle: Bi; negocio?: string | null; ciudad?: string | null }): Promise<boolean> {
  return !!(await c.query(
    `insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail)
     values ($1::text, $2::text, (select id from businesses where id = $3::text), (select id from cities where id = $4::text), $5::bigint, $6::jsonb)
     on conflict (kind, subject_id) do nothing`, [kind, sujeto.slice(0, 200), x.negocio ?? null, x.ciudad ?? null, Math.round(x.monto), JSON.stringify(x.detalle)])).rowCount;
}
/* El aviso al equipo de dinero de una alerta anotada con alertarEnTx (después del commit). */
export async function avisarAlEquipo(kind: TipoAlerta, x: { detalle: Bi; ciudad?: string | null }): Promise<void> { await avisarEquipo(kind, x); }

/* 9w-12 (revisión 3 de 9w-8, m2) · Como alertar, y si la alerta de ese sujeto ya existe y se cerró SOLA (su última nota es 'resuelta_sola'), se REABRE: una
   nota 'reabierta_sola' (sin persona, 0278) bajo el candado de la alerta y el aviso al equipo otra vez. Lo que el equipo resolvió (resuelta, a mano) no se
   reabre desde aquí. Para lo que puede volver a fallar después de cerrarse solo (el asiento de un tramo, un pago que vuelve a atascarse). */
export async function alertarOReabrir(kind: TipoAlerta, sujeto: string, x: { monto: number; detalle: Bi; negocio?: string | null; ciudad?: string | null }): Promise<boolean> {
  if (await alertar(kind, sujeto, x)) return true;
  const re = await tx(async (c) => {
    const a = (await c.query<{ id: string }>(`select a.id::text from money_alerts a where a.kind = $1 and a.subject_id = $2 for update`, [kind, sujeto.slice(0, 200)])).rows[0];
    if (!a) return false;
    const ult = (await c.query<{ ult: string | null }>(`select (select n.action from money_alert_notes n where n.alert_id = $1::bigint order by n.at desc, n.id desc limit 1) as ult`, [a.id])).rows[0]?.ult;
    if (ult !== "resuelta_sola") return false;
    await c.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'reabierta_sola', null, $2)`, [a.id, `${x.detalle.es} · ${x.detalle.en}`.slice(0, 500)]);
    return true;
  });
  if (re) await avisarEquipo(kind, x);
  return re;
}

/* S-114 · Lo que tiene fecha y ya pasó se vuelve a avisar al equipo una vez al día mientras siga abierto: con su nota, bajo el candado de la alerta. */
export async function recordarCadaDia(kind: TipoAlerta, sujeto: string, x: { monto: number; detalle: Bi; ciudad?: string | null }): Promise<boolean> {
  if (await alertarOReabrir(kind, sujeto, x)) return true;
  const re = await tx(async (c) => {
    const a = (await c.query<{ id: string }>(`select a.id::text from money_alerts a where a.kind = $1 and a.subject_id = $2 for update`, [kind, sujeto])).rows[0];
    if (!a || (await c.query(`select 1 from money_alerts m where m.id = $1::bigint and greatest(m.at, (select max(n.at) from money_alert_notes n where n.alert_id = m.id and n.action = 'reabierta_sola')) > now() - interval '1 day'`, [a.id])).rowCount) return false;
    await c.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'reabierta_sola', null, $2)`, [a.id, `${x.detalle.es} · ${x.detalle.en}`.slice(0, 500)]);
    return true;
  });
  if (re) await avisarEquipo(kind, x);
  return re;
}

/* 25 nov (revisión de 621f214) · Stripe capturó OTRO monto que el pedido: el intento ya estaba capturado (un reintento o una respuesta perdida) y la pasarela
   devuelve lo capturado (cobrado). El libro anota lo capturado; el equipo de dinero lo sabe, una vez por cobro: gateway_review («lo que dijo Stripe no se
   cierra solo») con sujeto capturado:<tabla>:<id>, que no se cierra sola (no tiene «Elegir cuál vale»: alguien mira en Stripe y con la persona si cuadra y
   la marca resuelta). Sin cobrado o con el mismo monto, nada. Nunca tira: lo que falla queda en el registro. Sin migración (gateway_review ya existe).
   Guardián liberarMira. */
export async function alertarOtroMonto(tabla: "payments" | "sponsorships" | "event_sponsorships" | "leg_charges", id: string, pedido: number, cobrado: number | null | undefined,
  x: { que: Bi; negocio?: string | null; ciudad?: string | null }): Promise<void> {
  if (cobrado == null || cobrado === pedido) return;
  try {
    await alertar("gateway_review", `capturado:${tabla}:${id}`, { monto: cobrado, negocio: x.negocio ?? null, ciudad: x.ciudad ?? null, detalle: {
      es: `${x.que.es}: se pidió cobrar ${money(pedido)} y Stripe capturó ${money(cobrado)} (el intento ya estaba capturado). El libro anota lo capturado. Revisa en Stripe y con la persona si cuadra.`,
      en: `${x.que.en}: ${money(pedido)} was requested and Stripe captured ${money(cobrado)} (the intent was already captured). The books record what was captured. Check in Stripe and with the person whether it matches.` } });
  } catch (e) { console.error(`[otro monto] ${tabla} ${id}: la alerta no se anotó: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}
/* El de un cobro de una operación (payments): el número, el negocio y la ciudad salen del cobro. */
export async function alertarOtroMontoPago(pid: string, pedido: number, cobrado: number | null | undefined): Promise<void> {
  if (cobrado == null || cobrado === pedido) return;
  try {
    if (await (await import("./pasar-a-recoger")).loExplicaRecoger(pid, cobrado)) return; // 1517 · lo de más ya vuelve solo
    const p = (await qAcceso<{ num: string | null; biz: string | null; city: string | null }>({ sistema: "dinero-alertas" }, 
      `select o.number as num, p.business_id as biz, p.city_id as city from payments p left join operations o on o.id = p.operation_id where p.id = $1::bigint`, [pid])).rows[0];
    await alertarOtroMonto("payments", pid, pedido, cobrado, { negocio: p?.biz ?? null, ciudad: p?.city ?? null,
      que: { es: `${p?.num ?? "Cobro"} (cobro ${pid})`, en: `${p?.num ?? "Charge"} (charge ${pid})` } });
  } catch (e) { console.error(`[otro monto] cobro ${pid}: la alerta no se anotó: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}

/* Barrido: las alertas que nadie más hace. Cada una se anota una sola vez. */
export async function barrerAlertasDinero(): Promise<number> {
  let n = 0;
  // 9t9 · Cada alerta por su cuenta (lib/barrido-uno.ts): una que no se anota no deja a las demás sin anotar; la tarea sale fallida diciendo cuál. Cada
  // selección con su orden (la más vieja primero; antes sin orden).
  const B = new (await import("./barrido-uno")).Fallos("alertasDinero");
  const R = (await qAcceso<{ id: string; amt: number; biz: string | null; city: string | null; n: number; err: string | null }>({ sistema: "dinero-alertas" }, 
    `select r.id::text, r.amount_cents as amt, p.business_id as biz, p.city_id as city, r.attempts as n, r.last_error as err from refunds r join payments p on p.id = r.payment_id
      where r.status = 'pending' and r.manual_at is null and r.attempts >= cfg_int('dinero_alerta_intentos')
        and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = r.id::text) order by r.created_at, r.id limit 100`)).rows;
  await B.cada(R, (r) => `devolucion ${r.id}`, async (r) => { if (await alertar("refund_stuck", r.id, { monto: r.amt, negocio: r.biz, ciudad: r.city, detalle: { es: `Devolución de ${money(r.amt)}: Stripe la rechazó ${r.n} veces (${r.err ?? "sin motivo"})`, en: `Refund of ${money(r.amt)}: Stripe rejected it ${r.n} times (${r.err ?? "no reason"})` } })) n++; });
  const V = (await db().query<{ id: string; amt: number; biz: string; city: string; n: number; err: string | null }>(
    `select r.id::text, r.amount_cents as amt, r.business_id as biz, r.city_id as city, r.attempts as n, r.last_error as err from event_settlement_reversals r
      where r.status = 'pending' and r.manual_at is null and r.attempts >= cfg_int('dinero_alerta_intentos')
        and not exists (select 1 from money_alerts a where a.kind = 'transfer_reversal_stuck' and a.subject_id = r.id::text) order by r.created_at, r.id limit 100`)).rows;
  await B.cada(V, (r) => `reversion ${r.id}`, async (r) => { if (await alertar("transfer_reversal_stuck", r.id, { monto: r.amt, negocio: r.biz, ciudad: r.city, detalle: { es: `Revertir ${money(r.amt)} al organizador: Stripe lo rechazó ${r.n} veces (${r.err ?? "sin saldo"})`, en: `Reverse ${money(r.amt)} from the organizer: Stripe rejected it ${r.n} times (${r.err ?? "no balance"})` } })) n++; });
  // Disputas sin responder cerca del plazo del banco (una vez por disputa).
  const D = (await db().query<{ id: string; amt: number; biz: string | null; city: string | null; due: string; num: string | null; ref: string | null }>(
    `update disputes d set due_alert_at = now() where d.status = 'needs_response' and d.due_alert_at is null and d.evidence_due_by is not null
        and d.evidence_due_by < now() + make_interval(days => cfg_int('disputa_alerta_dias'))
     returning d.id::text, d.amount_cents as amt, d.business_id as biz, d.city_id as city, to_char(d.evidence_due_by at time zone zona_ciudad(d.city_id), 'YYYY-MM-DD HH24:MI') as due,
               (select case when not ${OPERACION_DELICADA("o")} then o.number end from operations o where o.id = d.operation_id) as num, d.payment_id::text as ref`)).rows;
  await B.cada(D, (d) => `disputa ${d.id}`, async (d) => { if (await alertar("dispute_due", d.id, { monto: d.amt, negocio: d.biz, ciudad: d.city, detalle: { es: `Disputa ${d.num ? `del pedido ${d.num}` : d.ref ? `del cobro ${d.ref}` : d.id} (${money(d.amt)}) sin responder: el banco cierra el ${d.due}`, en: `Dispute ${d.num ? `for order ${d.num}` : d.ref ? `for payment ${d.ref}` : d.id} (${money(d.amt)}) unanswered: the bank closes on ${d.due}` } })) n++; });
  // E2 (0380) · La disputa que sigue sin su cobro (una vez por disputa; se cierra sola al unirse) y la que la base unió tarde: el aviso al negocio que no
  // pudo salir al registrarla (no se sabía de quién era), con su llave (unaVez: si ya salió, no sale otra vez). Las dos por su índice parcial.
  const SC = (await db().query<{ id: string; amt: number; city: string | null; pi: string | null; st: string }>(
    `select d.id::text, d.amount_cents as amt, d.city_id as city, d.payment_intent as pi, d.status as st from disputes d
      where d.payment_id is null and d.leg_charge_id is null and d.payment_intent is not null
        and d.created_at < now() - make_interval(mins => $1::int) and d.created_at > now() - make_interval(days => $2::int)
        and not exists (select 1 from money_alerts a where a.kind = 'dispute_unlinked' and a.subject_id = d.id::text) order by d.created_at, d.id limit 100`, [DISPUTA_SIN_COBRO_MIN, DISPUTA_SIN_COBRO_DIAS])).rows;
  await B.cada(SC, (d) => `disputa sin cobro ${d.id}`, async (d) => { if (await alertar("dispute_unlinked", d.id, { monto: d.amt, ciudad: d.city, detalle: {
    es: `Disputa ${d.id} de ${money(d.amt)} sin su cobro en el libro (intento ${d.pi ?? "sin anotar"}): «Devuelta por fuera», «Devolver otra vez» y el pago del organizador no la ven. Búscala en Stripe; si es de un cobro nuestro, se une sola cuando el cobro llegue.`,
    en: `Dispute ${d.id} of ${money(d.amt)} without its charge in the ledger (intent ${d.pi ?? "not recorded"}): "Refunded outside", "Refund again" and the organizer payout do not see it. Look it up in Stripe; if it is one of our charges, it links by itself when the charge arrives.` } })) n++; });
  const UT = (await db().query<{ id: string; biz: string | null; op: string | null; amt: number }>(
    `select d.id::text, d.business_id as biz, d.operation_id::text as op, d.amount_cents as amt from disputes d
      where d.linked_at > now() - interval '1 day' and d.business_id is not null and d.operation_id is not null
        and exists (select 1 from business_members m where m.business_id = d.business_id and m.status = 'active' and m.kind = 'owner'
                      and not exists (select 1 from notif_once o where o.key = 'disputa-' || d.id || ':' || m.user_id))
      order by d.linked_at, d.id limit 50`)).rows;
  // 11 dic (REP) · Solo las que a algún dueño todavía le falta el aviso (la marca de avisos › unaVez, «disputa-<id>:<dueño>»): antes tomaba las 50 más viejas
  // del día, avisadas o no, y con más de 50 unidas en un día las nuevas nunca recibían «biz_dispute». Guardián barridoSoloLoQueFalta; din9e2 (9).
  await B.cada(UT, (d) => `disputa unida tarde ${d.id}`, async (d) => { await (await import("./disputas")).avisarDisputa(d, d.amt); });
  const P = (await db().query<{ id: string; amt: number; biz: string | null; city: string | null; code: string | null }>(
    `select p.stripe_payout_id as id, p.amount_cents as amt, p.business_id as biz, p.city_id as city, p.failure_code as code from payouts p
      where p.status = 'failed' and not exists (select 1 from money_alerts a where a.kind = 'payout_failed' and a.subject_id = p.stripe_payout_id) order by p.created_at, p.id limit 100`)).rows;
  await B.cada(P, (p) => `pago ${p.id}`, async (p) => { if (await alertar("payout_failed", p.id, { monto: p.amt, negocio: p.biz, ciudad: p.city, detalle: { es: `El pago al banco de ${money(p.amt)} falló (${p.code ?? "sin código"})`, en: `The ${money(p.amt)} bank payout failed (${p.code ?? "no code"})` } })) n++; });
  // 9t5 · Las alertas «sin respuesta» cuya intención ya no está en camino (la cerró la consulta a la pasarela o su flujo) se cierran solas.
  await cerrarAlertasResueltas();
  B.fin();
  return n;
}

/* S-114 (1350) · La revisión de unos pagos que pasó sus 7 días y sigue abierta: primero. */
const URGENTE = `(a.kind = 'driver_hold' and a.subject_id like 'repartidor-vencida:%' and coalesce(x.action, 'reabierta') not in ('resuelta', 'resuelta_a_mano', 'resuelta_sola'))`;

/* ── Super Admin › Planes › Ingresos · Alertas del dinero ── */
export type FilaAlerta = { id: string; kind: TipoAlerta; sujeto: string; negocio: string | null; nombre: string | null; ciudad: string | null; monto: number; detalle: Bi; at: string;
  estado: "abierta" | "con_dueno" | "resuelta"; nota: { accion: string; quien: string; nota: string; at: string } | null; aMano: boolean;
  /* 9t5 · Lo que dijo la última consulta a la pasarela de esa intención (y cuándo), y si todavía se le puede preguntar (sigue en camino): lo decide el servidor. */
  consulta: { resultado: string; at: string; stripe: string | null; origen: string } | null; preguntar: boolean;
  /* 9t6 · gateway_review abierta que una persona puede cerrar: qué puede elegir según la última consulta (solo para mostrar: al guardar, el servidor vuelve a
     preguntar a la pasarela y decide con eso). */
  revisar: Revisar | null;
  /* 30 nov (0258 · cuarta revisión de Fable, M2) · El dinero de la alerta es de su propia persona («Elegir cuál vale», «Devolver otra vez»): la pantalla no lo
     ofrece y lo dice; decidirRevision y devolverOtraVez lo exigen. */
  suya: boolean;
  suyoNeg: boolean;
  /* S-114 (1350) · La revisión de unos pagos que pasó sus 7 días: va primero en la lista y se marca. */
  urgente: boolean;
  /* (Revisión de Fable de 33cd4d9, P1) La tiene «con dueño» a su nombre (la última nota es su «Me hago cargo»): en lo de su negocio, la pantalla solo le ofrece
     «Reabrir» para soltarla (notaAlerta lo deja; aSuNombre). */
  miCargo: boolean;
  /* 22 nov (0209) · «Devolver otra vez» unos boletos desde su refund_failed: cuánto devolvería (lo de la fallida) si el servidor lo ofrece (fallida, sin resolver a
     mano, sin otra vez, sin disputa y con saldo en el cobro). La base lo vuelve a imponer al anotarla (refunds_otra_vez, refunds_tope). */
  otraVez: number | null;
  /* 2 dic (0266) · «Devuelta por fuera» (refund_failed de boletos): el monto de la fallida si se puede marcar (fallida, sin resolver a mano ni por fuera, la
     última de su cadena —sin devolución de otra vez— y de boletos). La base lo vuelve a imponer (refunds_por_fuera). */
  porFuera: number | null;
  /* (Revisión de Fable de 4481db6, 1) Una refund_failed de boletos SIN RESOLVER (evt_liq_fallida_abierta, LA regla del martes): mientras lo esté, se cierra
     con «Devolver otra vez» o «Devuelta por fuera», nunca con «Resuelta» a secas (dejaría el martes del organizador retenido para siempre). */
  sinResolver: boolean;
  /* (Revisión de Fable de d46aac2, M1) Sin resolver, pero «Devuelta por fuera» espera: el cobro tiene una disputa abierta con el banco. */
  porFueraEspera: boolean;
  /* (Revisión de Fable de 4481db6, 3) El martes del organizador que retiene (hold 'devolucion'): desde hace cuántos días, y si ya pasa de
     evt_devolucion_alerta_dias (Configuración › Eventos; lo pasa quien llama). */
  retiene: { dias: number; vieja: boolean } | null;
  /* 22 nov (0209) · La devolución de un patrocinio que Stripe dio por fallida DESPUÉS de su alerta «sin respuesta» (money_alerts es de una vez): cuándo y con
     qué código, para que la fila diga lo último que dijo Stripe. */
  fallo: { at: string; codigo: string | null } | null };
/* 22 nov (0209) · Los minutos después de un envío en los que la base no deja resolver a mano una intención que sigue en camino (dinero_envio_reciente; el
   guardián manoTrasEnvioReciente los compara con la migración). */
export const MINUTOS_ENVIO_MANO = 10;
const CIUD = "(cardinality($1::text[]) = 0 or a.city_id = any($1::text[]))";
/* 9t5 · La intención de una alerta «sin respuesta» (para la consulta a la pasarela): su tabla, su id y si sigue en camino.
   9t6 · También la renovación de una retención (hold_stuck) y la devolución de lo que sobró (extra_refund_stuck), por su id.
   9t8 · Y la devolución de lo no usado de un patrocinio (refund_stuck con sujeto 'sponsorship_refunds:<id>'). */
const INTENCION_DE_LA_ALERTA = `select 'subscription_charges'::text as sk, z.id as sid, z.status = 'pending' as vivo from subscription_charges z where a.kind = 'charge_stuck' and z.idem_key = a.subject_id
                          union all select 'offsession_charges', z.id, z.status = 'pending' from offsession_charges z where a.kind = 'offsession_stuck' and z.idem_key = a.subject_id
                          union all select 'event_settlements', z.id, z.status = 'paying' from event_settlements z where a.kind = 'transfer_stuck' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint
                          union all select 'hold_renewals', z.id, z.status = 'pending' from hold_renewals z where a.kind = 'hold_stuck' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint
                          union all select 'gateway_refunds', z.id, z.status = 'pending' and z.manual_at is null from gateway_refunds z where a.kind = 'extra_refund_stuck' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint
                          union all select 'refunds', z.id, z.status = 'pending' and z.manual_at is null from refunds z where a.kind = 'refund_stuck' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint
                          union all select 'event_settlement_reversals', z.id, z.status = 'pending' and z.manual_at is null from event_settlement_reversals z where a.kind = 'transfer_reversal_stuck' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint
                          union all select 'sponsorship_refunds', z.id, z.status = 'pending' and z.manual_at is null from sponsorship_refunds z where a.kind = 'refund_stuck' and a.subject_id ~ '^sponsorship_refunds:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                          -- 9w-12 · El dinero del repartidor: la devolución de un tramo, la reversión de un pago fallido y el pago que no sale.
                          union all select 'leg_charge_refunds', z.id, z.status = 'pending' and z.manual_at is null from leg_charge_refunds z where a.kind = 'refund_stuck' and a.subject_id ~ '^leg_charge_refunds:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                          union all select 'driver_payout_reversals', z.id, z.status = 'pending' and z.manual_at is null from driver_payout_reversals z where a.kind = 'transfer_reversal_stuck' and a.subject_id ~ '^driver_payout_reversals:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                          union all select 'driver_payouts', z.id, z.status = 'created' from driver_payouts z where a.kind = 'transfer_stuck' and a.subject_id ~ '^driver_payouts:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint`;
// 30 nov (0260 · revisión de Fable, M3) · El negocio del dinero detrás de una alerta (alias «a»), además del de la alerta: el pago de una devolución, la
// liquidación de una reversión, lo que sobró, el patrocinio. notaAlerta lo exige al resolver y alertasDinero no ofrece «Resuelta» ni «Resolver a mano»
// sobre lo de un negocio suyo. Guardián equipoNoActuaSobreSuNegocio.
const NEGOCIO_DEL_DINERO = `case when a.subject_id ~ '^sponsorship_refunds:[0-9]{1,18}$' then (select z.business_id from sponsorship_refunds z where z.id = split_part(a.subject_id, ':', 2)::bigint)
   when a.subject_id !~ '^[0-9]{1,18}$' then null
   when a.kind in ('refund_stuck', 'refund_failed') then (select p.business_id from refunds z join payments p on p.id = z.payment_id where z.id = a.subject_id::bigint)
   when a.kind = 'transfer_reversal_stuck' then (select z.business_id from event_settlement_reversals z where z.id = a.subject_id::bigint)
   when a.kind = 'extra_refund_stuck' then (select z.business_id from gateway_refunds z where z.id = a.subject_id::bigint)
   else null end`;
/* Seguridad · S-99 · De una alerta sobre algo reservado: el número que no se dice y la referencia de su cobro, que va en su lugar (también en las que ya estaban escritas). */
export const RESERVADA_DE_LA_ALERTA = `select z.number as num, (select max(p.id)::text from payments p where p.operation_id = z.id) as ref from operations z where ${OPERACION_DELICADA("z")} and z.id in (${OPERACION_DE_LA_ALERTA("a")}, (select p.operation_id from payments p where p.id = ${COBRO_DE_LA_ALERTA("a")}),
    case when a.subject_id ~ '^seg-plazo:[0-9]{1,18}$' then (select v.operation_id from payment_reviews v where v.id = split_part(a.subject_id, ':', 2)::bigint) end, ${NUMERO_DE_LA_ALERTA("a")})
    order by position(z.number in coalesce(a.detail->>'es', '')) > 0 desc, z.id limit 1`;
const sinElNumero = <T,>(detalle: T, num: string | null, ref: string | null): T => {
  if (!num || !detalle || typeof detalle !== "object") return detalle;
  const d = detalle as unknown as { es?: string; en?: string }, q = (t: string | undefined, c: string) => t?.split(num).join(ref ? `${c} ${ref}` : c);
  return { ...detalle, es: q(d.es, "cobro"), en: q(d.en, "payment") };
};
// S-72 · Las órdenes de boletos detrás de una alerta: la de la devolución, o las de la fecha y el dueño de la liquidación que se revierte.
const ORDENES_DE_LA_ALERTA = `case when a.subject_id !~ '^[0-9]{1,18}$' then null
   when a.kind in ('refund_stuck', 'refund_failed') then (select array_agg(p.operation_id::text) from refunds z join payments p on p.id = z.payment_id where z.id = a.subject_id::bigint)
   when a.kind = 'transfer_reversal_stuck' then (select array_agg(o.id::text) from event_settlement_reversals z join event_settlements s on s.id = z.settlement_id join operations o on o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = s.event_date_id and evt_tramo(o.business_id, o.sent_at) = s.tramo where z.id = a.subject_id::bigint)
   else null end`;
/* 9w-12j2 · `solo: "repartidor"`: solo lo del dinero del repartidor que espera a Stripe (Repartidores › Pagos y costos, con sus mismas acciones): la devolución
   de un tramo, la reversión de un pago fallido, el pago que no sale y la captura de un tramo sin respuesta. Lo decide la misma consulta (SOLO_REPARTIDOR). */
/* 9w-12m1 (LAUNCH «Restos de "Resolver a mano"…») · La expresión va TAL CUAL en la consulta (no tras un «$6 is false or»): así el plan sale del índice parcial
   money_alerts_del_repartidor_12n2 (0303), que tiene esta misma expresión (incluye la gateway_review de un pago al repartidor), en vez de recorrer todas las alertas con la regex. Guardián alertasDelRepartidorPorIndice. */
export const SOLO_REPARTIDOR = `(a.subject_id ~ '^(leg_charge_refunds|driver_payout_reversals|captura-tramo):[0-9]{1,18}$' or (a.kind in ('transfer_stuck', 'gateway_review') and a.subject_id ~ '^driver_payouts:[0-9]{1,18}$'))`;
export async function alertasDinero(s: Staff, abiertas: boolean, antes: string | null = null, n = 30, diasVieja = 14, solo: "todo" | "repartidor" = "todo"): Promise<{ filas: FilaAlerta[]; sigue: string | null }> {
  // 9t2 · «Resolver a mano» solo cuando la devolución (o la reversión) SIGUE pendiente y la base lo deja (Stripe ya la intentó): una que quedó
  // fallida o hecha muestra la alerta como informativa (antes ofrecía el botón y contestaba «Ya no está pendiente»). Lo decide el servidor.
  // 9t3 (0199) · La base también lo deja cuando lleva 23 h (HORAS_LLAVE) anotada sin un solo intento (nadie la va a mandar ya): la misma regla aquí.
  // 9t5 · La intención de una alerta «sin respuesta» (su tabla, su id y si sigue en camino) y lo último que dijo la consulta a la pasarela.
  // S-114 (1350) · Las urgentes van aparte y primero (solo en la primera página, sin contar para el cursor): lo demás sigue en el orden de su índice.
  const leer = (urgentes: boolean) => txAcceso({ equipo: s.id }, (c) => c.query<Omit<FilaAlerta, "estado" | "aMano" | "preguntar" | "revisar" | "retiene"> & { dias: number | null; rsNum: string | null; rsRef: string | null; monto: string; ult: string | null; mano: boolean; vivo: boolean | null; reciente: boolean; negocio_dinero: string | null }>(
    `select a.id::text, a.kind, a.subject_id as sujeto, case
              -- 9t8 · La devolución de lo no usado de un patrocinio: en camino (con la regla de la base: sponsorship_refunds_reglas) o rechazada por Stripe; nunca hecha.
              when a.kind = 'refund_stuck' and a.subject_id ~ '^sponsorship_refunds:[0-9]{1,18}$' then exists (select 1 from sponsorship_refunds z where z.id = split_part(a.subject_id, ':', 2)::bigint and z.manual_at is null
                                                          and (z.status = 'failed' or (z.status = 'pending' and (z.attempts >= 1 or coalesce(z.sent_at, z.created_at) <= now() - interval '23 hours'))))
              -- 9w-12 · La devolución de un tramo y la reversión de un pago fallido de un repartidor: en camino, con la regla de la base (driver_dinero_a_mano).
              when a.kind = 'refund_stuck' and a.subject_id ~ '^leg_charge_refunds:[0-9]{1,18}$' then exists (select 1 from leg_charge_refunds z where z.id = split_part(a.subject_id, ':', 2)::bigint and z.manual_at is null
                                                          and z.status = 'pending' and (z.attempts >= 1 or coalesce(z.sent_at, z.created_at) <= now() - interval '23 hours'))
              -- 9w-12o2 · La reversión de un pago de repartidor que Stripe rechazó (fallida) también: lo retenido espera esa decisión (0305).
              -- 9w-12p2 · Y su gateway_review (Stripe con varias para esa reversión): misma regla; sin «Elegir cuál vale» para el dinero del repartidor, es su salida.
              when a.kind in ('transfer_reversal_stuck', 'gateway_review') and a.subject_id ~ '^driver_payout_reversals:[0-9]{1,18}$' then exists (select 1 from driver_payout_reversals z where z.id = split_part(a.subject_id, ':', 2)::bigint and z.manual_at is null
                                                          and (z.status = 'failed' or (z.status = 'pending' and (z.attempts >= 1 or coalesce(z.sent_at, z.created_at) <= now() - interval '23 hours'))))
              when a.kind = 'refund_stuck' then exists (select 1 from refunds r where r.id = case when a.subject_id ~ '^[0-9]{1,18}$' then a.subject_id::bigint end
                                                          and r.status = 'pending' and r.manual_at is null and (r.attempts >= 1 or r.created_at <= now() - interval '23 hours'))
              when a.kind = 'transfer_reversal_stuck' then exists (select 1 from event_settlement_reversals r where r.id = case when a.subject_id ~ '^[0-9]{1,18}$' then a.subject_id::bigint end
                                                          and r.status = 'pending' and r.manual_at is null and (r.attempts >= 1 or r.created_at <= now() - interval '23 hours'))
              -- 9t7 · La devolución de lo que sobró: en camino (con la misma regla de la base: gateway_refunds_a_mano) o rechazada por Stripe; nunca hecha.
              when a.kind = 'extra_refund_stuck' then exists (select 1 from gateway_refunds g where g.id = case when a.subject_id ~ '^[0-9]{1,18}$' then a.subject_id::bigint end and g.manual_at is null
                                                          and (g.status = 'failed' or (g.status = 'pending' and (g.attempts >= 1 or coalesce(g.sent_at, g.created_at) <= now() - interval '23 hours'))))
              else false end as mano,
            -- 0209 · Mandada a Stripe hace menos de MINUTOS_ENVIO_MANO y todavía en camino: la base no deja resolverla a mano (puede no verse aún en Stripe).
            case when a.kind = 'refund_stuck' and a.subject_id ~ '^sponsorship_refunds:[0-9]{1,18}$' then exists (select 1 from sponsorship_refunds z where z.id = split_part(a.subject_id, ':', 2)::bigint and z.status = 'pending' and z.last_sent_at > now() - interval '10 minutes')
                 when a.kind = 'refund_stuck' and a.subject_id ~ '^leg_charge_refunds:[0-9]{1,18}$' then exists (select 1 from leg_charge_refunds z where z.id = split_part(a.subject_id, ':', 2)::bigint and z.status = 'pending' and z.last_sent_at > now() - interval '10 minutes')
                 when a.kind in ('transfer_reversal_stuck', 'gateway_review') and a.subject_id ~ '^driver_payout_reversals:[0-9]{1,18}$' then exists (select 1 from driver_payout_reversals z where z.id = split_part(a.subject_id, ':', 2)::bigint and z.status in ('pending', 'failed') and z.last_sent_at > now() - interval '10 minutes')
                 when a.subject_id !~ '^[0-9]{1,18}$' then false
                 when a.kind = 'refund_stuck' then exists (select 1 from refunds z where z.id = a.subject_id::bigint and z.status = 'pending' and z.last_sent_at > now() - interval '10 minutes')
                 when a.kind = 'transfer_reversal_stuck' then exists (select 1 from event_settlement_reversals z where z.id = a.subject_id::bigint and z.status = 'pending' and z.last_sent_at > now() - interval '10 minutes')
                 when a.kind = 'extra_refund_stuck' then exists (select 1 from gateway_refunds z where z.id = a.subject_id::bigint and z.status = 'pending' and z.last_sent_at > now() - interval '10 minutes')
                 else false end as reciente,
            -- 0209 · «Devolver otra vez» (refund_failed de boletos): el monto de la fallida, solo si se puede (la misma regla que refunds_otra_vez y refunds_tope).
            case when a.kind = 'refund_failed' and a.subject_id ~ '^[0-9]{1,18}$' then (
              select f.amount_cents from refunds f join payments p on p.id = f.payment_id
               where f.id = a.subject_id::bigint and f.status = 'failed' and evt_liq_fallida_abierta(f.id)
                 and p.status in ('captured', 'partially_refunded')
                 and not exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('needs_response', 'under_review', 'lost', 'accepted'))
                 and (select coalesce(sum(x.amount_cents), 0) from refunds x where x.payment_id = p.id and x.status in ('pending', 'done')) + f.amount_cents <= p.amount_cents) end as "otraVez",
            -- 0266 · «Devuelta por fuera» (refund_failed de boletos): la misma regla que refunds_por_fuera.
            -- S-123 · Y si el banco ya dio una parte, por fuera no se paga más de lo que falta (la misma regla que refunds_por_fuera).
            case when a.kind = 'refund_failed' and a.subject_id ~ '^[0-9]{1,18}$'
                  and not exists (select 1 from refunds z where z.id = case when a.subject_id ~ '^[0-9]{1,18}$' then a.subject_id::bigint end and (exists (select 1 from refunds h where h.id = coalesce(z.lines_of, z.id) and h.initiated_by in ('event_cancelled', 'event_moved')) or cobro_sin_boletos(z.payment_id)) and z.amount_cents > cobro_tras_banco(z.payment_id)
                                    and exists (select 1 from disputes d where d.payment_id = z.payment_id and d.status in ('lost', 'accepted'))) then (
              select f.amount_cents from refunds f where f.id = a.subject_id::bigint and f.status = 'failed' and evt_liq_fallida_abierta(f.id)
                 and not exists (select 1 from disputes d where d.payment_id = f.payment_id and d.status in ('needs_response', 'under_review'))) end as "porFuera",
            -- (Revisión de Fable de d46aac2, M1) «Devuelta por fuera» espera mientras el cobro tenga una disputa abierta (la base también).
            case when a.kind = 'refund_failed' and a.subject_id ~ '^[0-9]{1,18}$' then exists (
              select 1 from refunds f join disputes d on d.payment_id = f.payment_id and d.status in ('needs_response', 'under_review')
               where f.id = a.subject_id::bigint and f.status = 'failed' and evt_liq_fallida_abierta(f.id)) else false end as "porFueraEspera",
            -- (Revisión de Fable de 4481db6) Sin resolver (LA regla del martes) y, si retiene el martes de su fecha, desde hace cuántos días.
            -- 9w-12p2 (0307) · Y la que todavía retiene dinero (dinero_alerta_retiene: la reversión de un pago de repartidor pendiente o fallida): se cierra sola por
            -- la consulta o con «Resolver a mano», nunca con «Resuelta» a secas (la base tampoco lo deja).
            dinero_alerta_retiene(a.kind, a.subject_id)
              or coalesce(a.kind = 'refund_failed' and a.subject_id ~ '^[0-9]{1,18}$' and evt_liq_fallida_abierta(case when a.subject_id ~ '^[0-9]{1,18}$' then a.subject_id::bigint end), false) as "sinResolver",
            case when a.kind = 'refund_failed' and a.subject_id ~ '^[0-9]{1,18}$' then (
              select floor(extract(epoch from now() - min(z.held_at)) / 86400)::int from refunds f join payments p on p.id = f.payment_id join operations o on o.id = p.operation_id
                join event_settlements z on z.event_date_id = (o.details->>'event_date_id')::bigint and z.status = 'held' and z.hold_kind = 'devolucion'
               where f.id = a.subject_id::bigint and o.kind = 'tickets' and evt_liq_fallida_abierta(f.id)) end as dias,
            -- 0209 · (d) La devolución de un patrocinio que Stripe dio por fallida (sin resolver a mano): cuándo y con qué código.
            case when a.kind = 'refund_stuck' and a.subject_id ~ '^sponsorship_refunds:[0-9]{1,18}$' then (
              select json_build_object('at', to_char(z.failed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'codigo', case when z.last_error in ('consulta_fallido', 'nunca_llego') then null else z.last_error end)
                from sponsorship_refunds z where z.id = split_part(a.subject_id, ':', 2)::bigint and z.status = 'failed' and z.manual_at is null and z.failed_at is not null) end as fallo,
            a.business_id as negocio, ${NEGOCIO_DEL_DINERO} as negocio_dinero, b.name as nombre, a.city_id as ciudad, coalesce(a.amount_cents, 0)::text as monto, a.detail as detalle, rz.num as "rsNum", rz.ref as "rsRef",
            to_char(a.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, x.action as ult, coalesce(x.action = 'me_hago_cargo' and x.staff_id = $5::uuid, false) as "miCargo",
            case when x.action is null then null else json_build_object('accion', x.action, 'quien', x.quien, 'nota', x.note, 'at', to_char(x.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) end as nota,
            ${URGENTE} as urgente, o.vivo, case when g.result is null then null else json_build_object('resultado', g.result, 'at', to_char(g.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'stripe', g.stripe_id, 'origen', g.origin) end as consulta
       from money_alerts a left join businesses b on b.id = a.business_id
       left join lateral (select n.action, n.note, n.at, n.staff_id, case when n.staff_id is null then 'To''Latino' else coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), 'Equipo') end as quien
                            from money_alert_notes n left join users u on u.id = n.staff_id where n.alert_id = a.id order by n.at desc, n.id desc limit 1) x on true
       left join lateral (${INTENCION_DE_LA_ALERTA}) o on true
       left join lateral (${RESERVADA_DE_LA_ALERTA}) rz on true
       left join lateral (select y.result, y.at, y.stripe_id, y.origin from gateway_checks y where y.subject_kind = o.sk and y.subject_id = o.sid order by y.at desc, y.id desc limit 1) g on true
      where ${CIUD} and ($2::boolean is false or coalesce(x.action, 'reabierta') not in ('resuelta', 'resuelta_a_mano', 'resuelta_sola')) and ($3::bigint is null or a.id < $3::bigint)
        ${solo === "repartidor" ? `and ${SOLO_REPARTIDOR}` : ""}${solo === "todo" ? `and ${urgentes ? "" : "not "}${URGENTE}` : ""}
      order by a.id desc limit $4::int`, [s.cities, abiertas, antes, urgentes ? 1000 : n + 1, s.id]));
  const r = await leer(false);
  if (solo === "todo" && !antes) { const u = (await leer(true)).rows; r.rows.unshift(...u); n += u.length; }
  // 9t6 · Las gateway_review abiertas: qué se puede elegir (una consulta para todas; el servidor vuelve a decidir al guardar).
  const abiertasRev = r.rows.slice(0, n).filter((x) => x.kind === "gateway_review" && !["resuelta", "resuelta_a_mano", "resuelta_sola"].includes(x.ult ?? ""));
  const rev = abiertasRev.length ? await opcionesDeAlertas(abiertasRev.map((x) => ({ id: x.id, sujeto: x.sujeto }))) : new Map<string, Revisar>();
  // 30 nov (0258 · cuarta revisión de Fable, M2) · «suya»: de quién es el dinero de cada alerta que se decide (una consulta para todas) y las cuentas de la
  // persona de quien mira (otra): la pantalla no ofrece «Elegir cuál vale» ni «Devolver otra vez» sobre lo suyo.
  const pares = r.rows.slice(0, n).flatMap((x) => { const m = REF_REV.exec(x.sujeto); return x.kind === "gateway_review" && m ? [{ a: x.id, t: m[1] as T4, id: m[2]! }]
    : x.kind === "refund_failed" && /^\d{1,18}$/.test(x.sujeto) ? [{ a: x.id, t: "refunds" as T4, id: x.sujeto }] : []; });
  const deQuien = pares.length ? await personasDeIntenciones(pares) : new Map<string, string[]>();
  const mias = pares.length ? new Set((await db().query<{ c: string[] }>(`select sus_cuentas(cuenta_que_queda($1::uuid)) as c`, [s.id])).rows[0]?.c ?? []) : new Set<string>();
  const suyas = new Set(pares.filter((p) => (deQuien.get(`${p.t}:${p.id}`) ?? []).some((u) => mias.has(u))).map((p) => p.a));
  // 9w-12k2 · El dinero de un repartidor (la devolución de un tramo y la reversión de un pago fallido) también puede ser de la persona de quien mira: notaAlerta lo rechaza
  // (esSuPersona), así que la lista no ofrece «Resolver a mano» sobre eso. Una consulta para todas; los dos lados del tramo (quien pagó y el repartidor).
  const drvLeg = r.rows.slice(0, n).filter((x) => x.kind === "refund_stuck" && /^leg_charge_refunds:\d{1,18}$/.test(x.sujeto)), drvRev = r.rows.slice(0, n).filter((x) => x.kind === "transfer_reversal_stuck" && /^driver_payout_reversals:\d{1,18}$/.test(x.sujeto));
  const suyoDrv = new Set<string>();
  if (!pares.length && (drvLeg.length || drvRev.length)) for (const c of (await db().query<{ c: string[] }>(`select sus_cuentas(cuenta_que_queda($1::uuid)) as c`, [s.id])).rows[0]?.c ?? []) mias.add(c);
  if (drvLeg.length) for (const f of (await db().query<{ id: string; p: string | null; d: string | null }>(
    `select a.id::text as id, c.payer_user::text as p, c.driver_user::text as d from unnest($1::text[], $2::bigint[]) a(id, rid) join leg_charge_refunds r on r.id = a.rid join leg_charges c on c.id = r.charge_id`,
    [drvLeg.map((x) => x.id), drvLeg.map((x) => x.sujeto.split(":")[1])])).rows) if ([f.p, f.d].some((u) => !!u && mias.has(u))) suyoDrv.add(f.id);
  if (drvRev.length) for (const f of (await db().query<{ id: string; p: string | null }>(
    `select a.id::text as id, d.user_id::text as p from unnest($1::text[], $2::bigint[]) a(id, rid) join driver_payout_reversals v on v.id = a.rid join driver_payouts d on d.id = v.payout_id`,
    [drvRev.map((x) => x.id), drvRev.map((x) => x.sujeto.split(":")[1])])).rows) if (f.p && mias.has(f.p)) suyoDrv.add(f.id);
  for (const x of r.rows) if (suyoDrv.has(x.id)) { suyas.add(x.id); x.mano = false; }   // lo propio: sin «Resolver a mano» y con su candado
  // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · «suyoNeg»: la alerta es de un negocio suyo (una consulta para todas): sin «Elegir cuál
  // vale» ni «Devolver otra vez» (revisar y otraVez en null) y lo dice (decidirRevision y devolverOtraVez lo exigen). Guardián equipoNoActuaSobreSuNegocio.
  const negs = [...new Set(r.rows.slice(0, n).flatMap((x) => [x.negocio, x.negocio_dinero]).filter((x): x is string => !!x))];
  const negSuyos = new Set(negs.length ? (await db().query<{ c: string[] }>(`select array(select x from unnest($2::text[]) x where es_su_negocio($1::uuid, array[x])) as c`, [s.id, negs])).rows[0]?.c ?? [] : []);
  const deSuNeg = new Set(r.rows.slice(0, n).filter((x) => negSuyos.has(x.negocio ?? "") || negSuyos.has(x.negocio_dinero ?? "")).map((x) => x.id));
  const filas = r.rows.slice(0, n).map(({ ult, mano, vivo, reciente, negocio_dinero: _nd, dias, rsNum, rsRef, ...x }) => ({ ...x, detalle: sinElNumero(x.detalle, rsNum, rsRef), monto: Number(x.monto), estado: (ult === "resuelta" || ult === "resuelta_a_mano" || ult === "resuelta_sola" ? "resuelta" : ult === "me_hago_cargo" ? "con_dueno" : "abierta") as FilaAlerta["estado"],
    aMano: mano && ult !== "resuelta_a_mano" && !reciente && !deSuNeg.has(x.id), otraVez: x.otraVez == null || (ult === "resuelta" && !x.sinResolver) || ult === "resuelta_sola" || deSuNeg.has(x.id) ? null : Number(x.otraVez),
    porFuera: x.porFuera == null || deSuNeg.has(x.id) ? null : Number(x.porFuera), sinResolver: !!x.sinResolver, porFueraEspera: !!x.porFueraEspera && !deSuNeg.has(x.id),
    retiene: dias == null ? null : { dias: Number(dias), vieja: Number(dias) >= diasVieja }, preguntar: vivo === true, revisar: deSuNeg.has(x.id) ? null : rev.get(x.id) ?? null, suya: suyas.has(x.id), suyoNeg: deSuNeg.has(x.id) }));
  return { filas, sigue: r.rows.length > n ? filas[filas.length - 1]!.id : null };
}
/* 9t5 · «Preguntar a Stripe ahora» (Super Admin, tx:aprobar, tus ciudades, con nota): la MISMA función del barrido (resolverCobroPro, resolverCobroFuera,
   resolverTransferencia), sin esperar su turno. La consulta y la auditoría de quien la pidió van en una transacción; la llamada a la pasarela, fuera.
   El servidor decide con lo que contesta Stripe; aquí no entra ningún «sí se cobró». */
export async function preguntarPorAlerta(s: Staff, id: string, nota: string, E2: (a: string, b: string) => string = (a) => a): Promise<{ ok: true; msg: string } | { ok: false; msg: string }> {
  const n = nota.trim().slice(0, 500);
  if (n.length < 4) return { ok: false, msg: E2("Escribe la nota (mínimo 4 letras).", "Write the note (at least 4 letters).") };
  if (!/^\d{1,18}$/.test(id)) return { ok: false, msg: E2("Esa alerta no existe.", "That alert doesn’t exist.") };
  const a = (await db().query<{ kind: TipoAlerta; sk: string | null; sid: string | null; vivo: boolean | null; city: string | null }>(
    `select a.kind, o.sk, o.sid::text as sid, o.vivo, a.city_id as city from money_alerts a left join lateral (${INTENCION_DE_LA_ALERTA}) o on true
      where a.id = $2::bigint and ${CIUD}`, [s.cities, id])).rows[0];
  if (!a) return { ok: false, msg: E2("Esa alerta no existe (o no es de tus ciudades).", "That alert doesn’t exist (or isn’t in your cities).") };
  if (!a.sk || !a.sid) return { ok: false, msg: E2("A esta alerta no se le pregunta a Stripe.", "Stripe isn’t asked about this alert.") };
  if (!a.vivo) return { ok: false, msg: E2("Ya no está en camino: se cerró.", "It’s no longer on its way: it was closed.") };
  const { auditar } = await import("./admin");
  const K = await import("./consulta-pasarela");
  const o: import("./consulta-pasarela").Origen = { origen: "equipo", staff: s.id, alGuardar: (c) => auditar(c, { actor: s.id, action: "dinero.alerta.preguntar", targetKind: "money_alert", targetId: id, city: a.city,
    after: { alerta: QUE[a.kind].es, intencion: `${a.sk}:${a.sid}` }, reason: n }) };
  // 9t6 · También la renovación de una retención (resolverRenovacion) y la devolución de lo que sobró (resolverDevolucionSobra): la misma función del barrido.
  const r: { resultado: import("./consulta-pasarela").Resultado | null; quedo: string } = a.sk === "subscription_charges" ? await (await import("./suscripcion")).resolverCobroPro(a.sid, o)
    : a.sk === "offsession_charges" ? await (await import("./cobro-fuera")).resolverCobroFuera(a.sid, o)
    : a.sk === "hold_renewals" ? await (await import("./renovar-retencion")).resolverRenovacion(a.sid, o)
    : a.sk === "gateway_refunds" ? await (await import("./revision-pasarela")).resolverDevolucionSobra(a.sid, o).then((x) => ({ resultado: x.resultado, quedo: x.st === "done" ? "devolucion_hecha" : x.st === "failed" ? "devolucion_fallida" : "sigue" }))
    // 9t7 · Una devolución de un cobro (o de boletos) y una reversión al organizador: la misma función del barrido.
    : a.sk === "refunds" ? await (await import("./devolucion-consulta")).resolverDevolucion(a.sid, o).then((x) => ({ resultado: x.resultado, quedo: x.quedo === "hecha" ? "devolucion_hecha" : x.quedo === "fallida" ? "devolucion_no" : x.quedo === "reabierta" ? "devolucion_otra_llave" : x.quedo === "no_llego" ? "devolucion_no_llego" : x.quedo }))
    // 9t8 · La devolución de lo no usado de un patrocinio: la misma función del barrido.
    : a.sk === "sponsorship_refunds" ? await (await import("./patrocinio")).resolverDevolucionPat(a.sid, o).then((x) => ({ resultado: x.resultado, quedo: x.quedo === "hecha" ? "devolucion_hecha" : x.quedo === "fallida" ? "devolucion_pat_no" : x.quedo === "reabierta" ? "devolucion_otra_llave" : x.quedo }))
    : a.sk === "event_settlement_reversals" ? await (await import("./evt-liquidacion")).resolverReversion(a.sid, o).then((x) => ({ resultado: x.resultado, quedo: x.quedo === "hecha" ? "reversion_hecha" : x.quedo === "reabierta" ? "reversion_otra_llave" : x.quedo }))
    // 9w-12 · El dinero del repartidor: la misma función del barrido.
    : a.sk === "leg_charge_refunds" ? await (await import("./repartidor-dinero")).resolverDevolucionTramo(a.sid, o)
    : a.sk === "driver_payout_reversals" ? await (await import("./repartidor-dinero")).resolverReversionRepartidor(a.sid, o)
    : a.sk === "driver_payouts" ? await (await import("./repartidor-dinero")).resolverPago(a.sid, o)
    : await (await import("./evt-liquidacion")).resolverTransferencia(a.sid, o);
  if (!r.resultado) return { ok: false, msg: E2("Todavía no pasa la ventana de la llave (o ya no está en camino): no se le pregunta a Stripe.", "The key’s window hasn’t passed yet (or it’s no longer on its way): Stripe isn’t asked.") };
  const QUEDO: Record<string, [string, string]> = { hecha: ["quedó hecha, una vez, y la alerta se cerró", "it went through, once, and the alert was closed"], fallida: ["quedó fallida: no se cobró y sigue el flujo normal", "it failed: nothing was charged and the normal flow continues"], no_llego: ["nunca llegó a Stripe: quedó fallida y el siguiente cobro puede salir", "it never reached Stripe: it failed and the next charge can go out"],
    devolucion_no: ["Stripe la tiene como fallida: quedó fallida y su saldo libre (alerta aparte: si todavía se debe, devuélvela otra vez)", "Stripe has it as failed: it failed and its balance is free (separate alert: if it is still owed, refund it again)"],
    devolucion_otra_llave: ["nunca llegó a Stripe: se mandó otra vez con otra llave y sigue en camino", "it never reached Stripe: it was sent again with another key and is on its way"], devolucion_no_llego: ["nunca llegó a Stripe y el cobro cambió: quedó fallida (alerta aparte)", "it never reached Stripe and the charge changed: it failed (separate alert)"],
    reversion_hecha: ["la reversión quedó hecha y la alerta se cerró", "the reversal went through and the alert was closed"], reversion_otra_llave: ["nunca llegó a Stripe: se mandó otra vez con otra llave y sigue en camino", "it never reached Stripe: it was sent again with another key and is on its way"],
    reabierta: ["nunca llegó a Stripe: se manda otra vez con la misma llave", "it never reached Stripe: it is sent again with the same key"], sigue: ["sigue en camino; la alerta sigue abierta", "it is still on its way; the alert stays open"], ya_no_estaba: ["ya no estaba en camino", "it was no longer on its way"],
    devuelto: ["el equipo decidió que ninguno vale: quedó fallida y se devuelve lo cobrado", "the team decided none counts: it failed and what was charged is returned"], soltada: ["la retención nueva ya no hacía falta: se soltó", "the new hold was no longer needed: it was released"],
    devolucion_hecha: ["la devolución quedó hecha y la alerta se cerró", "the refund went through and the alert was closed"], transferencia_hallada: ["la transferencia está en Stripe: quedó anotada y la siguiente consulta busca el payout", "the transfer is in Stripe: it was noted and the next check looks for the payout"],
    payout_hallado: ["el payout está en Stripe: el pago quedó en camino con él y la alerta se cerró", "the payout is in Stripe: the payment is on its way with it and the alert was closed"], otra_llave: ["nunca llegó a Stripe: se manda otra vez con otra llave", "it never reached Stripe: it is sent again with another key"],
    devolucion_pat_no: ["Stripe la tiene como fallida: quedó fallida (hazla desde Stripe o por fuera y resuélvela a mano)", "Stripe has it as failed: it failed (do it from Stripe or outside and resolve it by hand)"], devolucion_fallida: ["Stripe dijo que no: quedó fallida (hazla desde Stripe o por fuera)", "Stripe said no: it failed (do it from Stripe or outside)"] };
  const Q = QUEDO[r.quedo];
  return { ok: true, msg: E2(`Stripe dijo que ${K.RESULTADO[r.resultado].es}: ${Q ? Q[0] : r.quedo}. Quedó en la auditoría.`, `Stripe said ${K.RESULTADO[r.resultado].en}: ${Q ? Q[1] : r.quedo}. It’s in the audit log.`) };
}

/* «Me hago cargo», «Resuelta», «Reabrir» o «Resolver a mano» (la devolución o la reversión se hizo fuera de Stripe: con nota, una vez, y el barrido
   deja de reintentarla). Solo inserción + la auditoría; lo llama la acción con permiso (tx:aprobar). Ninguna sobre el dinero de un negocio suyo (0260, N3). */
export async function notaAlerta(s: Staff, id: string, accion: "me_hago_cargo" | "resuelta" | "reabierta" | "resuelta_a_mano", nota: string, E2: (a: string, b: string) => string = (a) => a): Promise<{ ok: true; msg?: string } | { ok: false; msg: string }> {
  const n = nota.trim().slice(0, 500);
  if (n.length < 4) return { ok: false, msg: E2("Escribe la nota (mínimo 4 letras).", "Write the note (at least 4 letters).") };
  if (!/^\d{1,18}$/.test(id)) return { ok: false, msg: E2("Esa alerta no existe.", "That alert doesn’t exist.") };
  // 30 nov (0260 · revisión de Fable, M3) · El negocio de la alerta y el del dinero detrás (el pago de una devolución, la liquidación de una reversión, lo
  // que sobró, el patrocinio): lo de su propio negocio lo decide otra persona del equipo. (N3, 30 nov) Con TODA acción: también «Me hago cargo» (la dejaría
  // «con dueño» a su nombre y el resto del equipo dejaría de mirarla, como no se «toma» un caso suyo en Colas) y «Reabrir». Guardián equipoNoActuaSobreSuNegocio.
  const a = (await txAcceso({ equipo: s.id }, (c) => c.query<{ kind: TipoAlerta; sujeto: string; city: string | null; negocio: string | null; negocio_dinero: string | null; ops: string[] | null }>(
    `select a.kind, ${ORDENES_DE_LA_ALERTA} as ops, a.subject_id as sujeto, a.city_id as city, a.business_id as negocio, ${NEGOCIO_DEL_DINERO} as negocio_dinero
       from money_alerts a where a.id = $2::bigint and ${CIUD}`, [s.cities, id]))).rows[0];
  if (!a) return { ok: false, msg: E2("Esa alerta no existe (o no es de tus ciudades).", "That alert doesn’t exist (or isn’t in your cities).") };
  // (Revisión de Fable de 33cd4d9, P1) La única salida sobre lo suyo: si la tiene «con dueño» a su nombre (la última nota es su «Me hago cargo»), la suelta
  // con «Reabrir» (como «Soltar» en Colas); nada más. Guardián equipoNoActuaSobreSuNegocio.
  if (accion !== "reabierta" || !(await aSuNombre(db(), "alerta", id, s.id))) {
    if (await esSuNegocio(db(), s.id, a.negocio, a.negocio_dinero)) return { ok: false, msg: E2("Ese dinero es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "That money belongs to a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.") };
    if (await vendioEsosBoletos(db(), s.id, ...(a.ops ?? []))) return { ok: false, msg: E2("Son boletos que vendiste cuando el negocio era tuyo: lo decide otra persona del equipo.", "You sold these tickets while the business was yours: another team member decides it.") };
  }
  // 9t8 · La devolución de lo no usado de un patrocinio: refund_stuck con sujeto 'sponsorship_refunds:<id>'.
  const pat = a.kind === "refund_stuck" ? /^sponsorship_refunds:(\d{1,18})$/.exec(a.sujeto) : null;
  // 9w-12 · La devolución de un tramo (refund_stuck 'leg_charge_refunds:<id>') y la reversión de un pago fallido de un repartidor (transfer_reversal_stuck
  // 'driver_payout_reversals:<id>'): con su regla de la base (driver_dinero_a_mano, 0278). Ninguna sobre el dinero de su propia persona (esSuPersona).
  // 9w-12p2 · También la gateway_review de esa reversión (Stripe con varias para ella): el dinero del repartidor no tiene «Elegir cuál vale», así que se
  // resuelve a mano desde cualquiera de las dos, con las mismas reglas (su persona, la base: driver_dinero_a_mano). Guardián resueltaNoSueltaLoRetenido.
  const drv = (a.kind === "refund_stuck" ? /^leg_charge_refunds:(\d{1,18})$/ : a.kind === "transfer_reversal_stuck" || a.kind === "gateway_review" ? /^driver_payout_reversals:(\d{1,18})$/ : null)?.exec(a.sujeto) ?? null;
  const sid = pat ? pat[1]! : drv ? drv[1]! : a.sujeto;
  if (drv) {
    const q = a.kind === "refund_stuck" ? `select c.payer_user::text as p, c.driver_user::text as d from leg_charge_refunds r join leg_charges c on c.id = r.charge_id where r.id = $1::bigint`
      : `select d.user_id::text as p, null::text as d from driver_payout_reversals v join driver_payouts d on d.id = v.payout_id where v.id = $1::bigint`;
    const u = (await db().query<{ p: string | null; d: string | null }>(q, [sid])).rows[0];
    if (!u) return { ok: false, msg: E2("Esa alerta ya no tiene su dinero.", "That alert no longer has its money.") };
    if (await esSuPersona(db(), s.id, u.p, u.d)) return { ok: false, msg: E2("Ese dinero es tuyo (o de una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "That money is yours (or belongs to an account merged with yours): another team member decides it.") };
  }
  if (accion === "resuelta_a_mano" && ((a.kind !== "refund_stuck" && a.kind !== "transfer_reversal_stuck" && !(a.kind === "gateway_review" && drv) && a.kind !== "extra_refund_stuck") || !/^\d{1,18}$/.test(sid))) return { ok: false, msg: E2("Esta alerta no tiene camino manual.", "This alert has no manual path.") };
  // 9t7 · «Resolver a mano» le pregunta ANTES a la pasarela (fuera de la transacción, anotada con quien la pidió): si Stripe dice que salió, se cierra como
  // hecha y no se marca a mano; si no contesta (o la tiene en curso, o tiene varias), no cambia nada. Lo decide el servidor, nunca la pantalla.
  if (accion === "resuelta_a_mano") {
    const pre = await (await import("./devolucion-consulta")).antesDeAMano(s, id, a.kind, a.sujeto, n, E2);
    if (!pre.sigue) return pre.ok ? { ok: true, msg: pre.msg } : { ok: false, msg: pre.msg };
  }
  // 9t6 · Una gateway_review que todavía se puede decidir no se marca «resuelta» sin decidir: la intención seguiría en camino y bloqueando al objeto.
  if (accion === "resuelta" && a.kind === "gateway_review" && (await opcionesDeAlertas([{ id, sujeto: a.sujeto }])).has(id))
    return { ok: false, msg: E2("Esta alerta se cierra con «Elegir cuál vale»: si solo se marca resuelta, la intención sigue en camino.", "This alert closes with “Choose which one counts”: if it’s only marked resolved, the intent stays in flight.") };
  // (Revisión de Fable de 4481db6, 1) Como gateway_review: una refund_failed de boletos sin resolver no se marca «resuelta» a secas (el martes del
  // organizador seguiría retenido para siempre y sin botones): se cierra con «Devolver otra vez» o «Devuelta por fuera». Guardián martesMiraFallidas.
  if (accion === "resuelta" && a.kind === "refund_failed" && /^\d{1,18}$/.test(a.sujeto)
      && (await db().query<{ x: boolean }>(`select evt_liq_fallida_abierta($1::bigint) as x`, [a.sujeto])).rows[0]?.x)
    return { ok: false, msg: E2("Esta alerta se cierra con «Devolver otra vez» o «Devuelta por fuera»: si solo se marca resuelta, el pago del organizador sigue retenido.", "This alert closes with “Refund again” or “Refunded outside”: if it’s only marked resolved, the organizer’s payout stays held.") };
  // S-114 (1005) · La de los pagos de un repartidor en espera se decide en su ficha.
  if (accion === "resuelta" && a.kind === "driver_hold" && (await db().query<{ x: boolean }>(`select dinero_alerta_retiene($1, $2) as x`, [a.kind, a.sujeto])).rows[0]?.x)
    return { ok: false, msg: E2("Se decide en la ficha del repartidor, con «Reanudar pagos» o, pasados los 7 días, también «Seguir revisando» con tu motivo. La alerta se cierra sola cuando sus pagos siguen.", "Decide it on the driver’s page, with “Resume payouts” or, after the 7 days, also “Keep reviewing” with your reason. The alert closes by itself when their payouts are back on.") };
  // 9w-12p2 (0307) · Una alerta que todavía retiene dinero (la reversión de un pago de repartidor pendiente o fallida) no se marca «resuelta» a secas: el dinero
  // del repartidor quedaría retenido para siempre y nadie la vería. Se cierra sola por la consulta o con «Resolver a mano». La base lo vuelve a imponer
  // (money_alert_notes_resuelta_retiene). Guardián resueltaNoSueltaLoRetenido.
  if (accion === "resuelta" && (await db().query<{ x: boolean }>(`select dinero_alerta_retiene($1, $2) as x`, [a.kind, a.sujeto])).rows[0]?.x)
    return { ok: false, msg: RETIENE(E2) };
  const { auditar } = await import("./admin");
  // 0209 · La base no deja marcarla a mano en los MINUTOS_ENVIO_MANO siguientes a un envío (Stripe puede no mostrarla todavía): se dice, sin cambiar nada.
  const r = await tx(async (c) => {
    if (accion === "resuelta_a_mano") {
      // La tabla sale de una lista cerrada escrita aquí (Semgrep). La devolución de lo que sobró también se resuelve a mano rechazada por Stripe (9t7).
      // 9t8 · La de un patrocinio también rechazada por Stripe (como la de lo que sobró).
      const t = pat ? "sponsorship_refunds" : drv ? (a.kind === "refund_stuck" ? "leg_charge_refunds" : "driver_payout_reversals") : a.kind === "refund_stuck" ? "refunds" : a.kind === "transfer_reversal_stuck" ? "event_settlement_reversals" : "gateway_refunds";
      // 9w-12o2 · Y la reversión de un pago de repartidor que Stripe rechazó (0305: la base lo deja).
      const est = t === "gateway_refunds" || t === "sponsorship_refunds" ? "status in ('pending', 'failed')" : t === "driver_payout_reversals" ? "status in ('pending', 'failed')" : "status = 'pending'";
      const u = await c.query(`update ${t} set manual_at = now(), manual_by = $2::uuid, manual_note = $3::text where id = $1::bigint and ${est} and manual_at is null`, [sid, s.id, n]);
      if (!u.rowCount) return E2("Ya no está pendiente: Stripe la hizo o ya se resolvió a mano.", "It’s no longer pending: Stripe did it or it was already resolved by hand.");
    }
    await c.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, $2::text, $3::uuid, $4::text)`, [id, accion, s.id, n]);
    await auditar(c, { actor: s.id, action: `dinero.alerta.${accion}`, targetKind: "money_alert", targetId: id, city: a.city,
      after: { alerta: QUE[a.kind].es, estado: ({ me_hago_cargo: "con dueño", resuelta: "resuelta", reabierta: "abierta", resuelta_a_mano: "resuelta fuera de Stripe" } as Record<string, string>)[accion]! }, reason: n });
    return "ok";
  }).catch((e: unknown) => {
    // 0209 · Ya se devolvió otra vez (o ya no está pendiente): la base no deja marcarla a mano; se dice, sin cambiar nada.
    if (/otra_vez_a_mano|dinero_a_mano: solo lo que sigue pendiente/.test(String((e as Error)?.message ?? ""))) return E2("Ya no está pendiente: se devolvió otra vez desde su alerta o Stripe la cerró. No se cambió nada.", "It’s no longer pending: it was refunded again from its alert or Stripe closed it. Nothing was changed.");
    // 24 dic (0822) · Stripe dice que volvió más de lo cerrado y puede ser esta: marcarla a mano la contaría dos veces.
    if (/dinero_a_mano_en_duda/.test(String((e as Error)?.message ?? ""))) return E2("Stripe dice que a esta compra ya le volvió más dinero del que tenemos cerrado, y puede ser esta devolución. Pregúntale a Stripe desde la alerta: si la hizo, se cierra sola. No se cambió nada.", "Stripe says more money has already gone back on this purchase than we have closed, and it may be this refund. Ask Stripe from the alert: if it made it, it closes by itself. Nothing was changed.");
    if (/dinero_a_mano_reciente/.test(String((e as Error)?.message ?? ""))) return E2(`Se mandó a Stripe hace menos de ${MINUTOS_ENVIO_MANO} minutos y puede no verse todavía: espera y vuelve a intentarlo. No se cambió nada.`, `It was sent to Stripe less than ${MINUTOS_ENVIO_MANO} minutes ago and may not show yet: wait and try again. Nothing was changed.`);
    // 9w-12p2 (0307) · Entre la pregunta de arriba y la nota, la reversión volvió a quedar pendiente o fallida: la base no deja la nota.
    if (/dinero_alerta_retiene/.test(String((e as Error)?.message ?? ""))) return RETIENE(E2);
    // 9w-12p2 (0307, revisión de Sonnet de 81856180) · Stripe tiene varias y alguna salió o va en curso: no se resuelve a mano.
    if (/dinero_a_mano_stripe/.test(String((e as Error)?.message ?? ""))) return E2("Stripe tiene varias para esta intención y una salió o va en curso: míralo en Stripe. No se marca a mano (el dinero se contaría dos veces).", "Stripe has several for this intent and one went through or is in progress: check it in Stripe. It is not marked by hand (the money would be counted twice).");
    throw e;
  });
  return r === "ok" ? { ok: true } : { ok: false, msg: r };
}

/* 9w-12p2 · Por qué una alerta que retiene dinero no se marca «resuelta» a secas (notaAlerta y la base, 0307). */
const RETIENE = (E2: (a: string, b: string) => string) => E2("Esta alerta todavía retiene el dinero del repartidor (la reversión sigue pendiente o fallida): se cierra sola cuando Stripe la confirma, o con «Resolver a mano» si el dinero volvió fuera de Stripe. No se cambió nada.",
  "This alert still holds the driver’s money (the reversal is still pending or failed): it closes by itself when Stripe confirms it, or with “Resolve manually” if the money came back outside Stripe. Nothing was changed.");
/* 9t6 · La nota «resuelta» de quien decidió una gateway_review, en la transacción de su decisión (lib/revision-pasarela.ts): la alerta se cierra con ella. */
export async function notaEnTx(c: Pick<import("pg").PoolClient, "query">, alerta: string, staff: string, nota: string) {
  await c.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', $2::uuid, $3::text)`, [alerta, staff, nota.slice(0, 500)]);
}

/* 9dd-9 (0425) · La alerta de una diferencia de la conciliación de DoorDash sigue a la diferencia, en la transacción de quien la cierra o la reabre
   (lib/drive-conciliacion.ts › notaDriveDif): cerrada → «resuelta», reabierta → «reabierta», con la persona y su motivo. Sin alerta (nunca se abrió), nada. */
export async function notaDriveReconEnTx(c: Pick<import("pg").PoolClient, "query">, sujeto: string, accion: "resuelta" | "reabierta", staff: string, nota: string): Promise<void> {
  const a = (await c.query<{ id: string }>(`select id::text from money_alerts where kind = 'drive_recon' and subject_id = $1 for update`, [sujeto])).rows[0];
  if (a) await c.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, $2, $3::uuid, $4::text)`, [a.id, accion, staff, (nota.length >= 4 ? nota : `${nota} ·`).slice(0, 500)]);
}

/* 9dd-9 (revisión de Fable, A1 y M4) · La alerta de una diferencia de la conciliación de DoorDash, DENTRO de la transacción de la corrida (la corrida y sus
   alertas, juntas o ninguna): si no existe, se anota; si existe y está cerrada (resuelta, sola o por el equipo) y la diferencia vuelve a estar abierta
   (volvió o cambió de monto), se reabre con una nota «reabierta_sola» (sin persona) con lo que pasó ahora. Una resuelta a mano no se toca. Devuelve si la
   anotó o la reabrió: quien llama avisa al equipo UNA vez por corrida, después del commit (avisarAlEquipo). */
export async function driveReconAbiertaEnTx(c: Pick<import("pg").PoolClient, "query">, sujeto: string, x: { monto: number; detalle: Bi; negocio?: string | null; ciudad?: string | null }): Promise<"nueva" | "reabierta" | null> {
  const n = (await c.query<{ id: string }>(
    `insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail)
     values ('drive_recon', $1::text, (select id from businesses where id = $2::text), (select id from cities where id = $3::text), $4::bigint, $5::jsonb)
     on conflict (kind, subject_id) do nothing returning id::text`, [sujeto.slice(0, 200), x.negocio ?? null, x.ciudad ?? null, Math.round(x.monto), JSON.stringify(x.detalle)])).rows[0];
  if (n) return "nueva";
  const a = (await c.query<{ id: string }>(`select a.id::text from money_alerts a where a.kind = 'drive_recon' and a.subject_id = $1 for update`, [sujeto.slice(0, 200)])).rows[0];
  if (!a) return null;
  const ult = (await c.query<{ ult: string | null }>(`select (select n.action from money_alert_notes n where n.alert_id = $1::bigint order by n.at desc, n.id desc limit 1) as ult`, [a.id])).rows[0]?.ult;
  if (ult !== "resuelta_sola" && ult !== "resuelta") return null;
  await c.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'reabierta_sola', null, $2)`, [a.id, `${x.detalle.es} · ${x.detalle.en}`.slice(0, 500)]);
  return "reabierta";
}
/* Y la que la corrida ya no ve, cerrada sola en la misma transacción (nunca detrás de lo que el equipo ya resolvió). */
export async function driveReconSolaEnTx(c: Pick<import("pg").PoolClient, "query">, sujeto: string, nota: Bi): Promise<boolean> {
  const a = (await c.query<{ id: string }>(`select a.id::text from money_alerts a where a.kind = 'drive_recon' and a.subject_id = $1 for update`, [sujeto])).rows[0];
  if (!a) return false;
  const ult = (await c.query<{ ult: string | null }>(`select (select n.action from money_alert_notes n where n.alert_id = $1::bigint order by n.at desc, n.id desc limit 1) as ult`, [a.id])).rows[0]?.ult;
  if (ult && ["resuelta_sola", "resuelta", "resuelta_a_mano"].includes(ult)) return false;
  await c.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta_sola', null, $2)`, [a.id, `${nota.es} · ${nota.en}`.slice(0, 500)]);
  return true;
}

/* ── 9t5 · Las alertas «sin respuesta» que se cierran solas (lib/consulta-pasarela.ts) ── */
/* La alerta «sin respuesta» de una intención se cierra sola cuando deja de estar en camino: una nota 'resuelta_sola' (sin persona), una vez. */
/* 9t7 · También refund_stuck y transfer_reversal_stuck (la consulta a la pasarela las cierra). */
/* 0239 · Y notice_stuck (el aviso que no llegó: tarjeta:<intención> y aviso:<cobro>).
   28 nov (revisión de Fable de 80b2682) · Lo que el equipo ya resolvió (resuelta, resuelta_a_mano) tampoco se pisa: se mira BAJO el candado de la alerta, en
   la misma transacción que anotaría. Antes lo miraba quien llamaba, antes del candado: si el equipo la resolvía en esos milisegundos, quedaba una nota
   «resuelta_sola» detrás de la suya. */
export type KindSola = "charge_stuck" | "offsession_stuck" | "transfer_stuck" | "hold_stuck" | "extra_refund_stuck" | "gateway_review" | "refund_stuck" | "transfer_reversal_stuck" | "refund_failed"
  | "notice_stuck" | "account_missing" | "connected_negative" | "dispute_unlinked" | "drive_recon" | "encargo_stuck" | "entrega_stuck" | "sin_recoger" | "listo_stuck" | "mesa_disputa" | "cash_late_stuck" | "driver_hold" | "visit_stuck" | "served_unbilled" | "webhook_stuck";
/* con: en la transacción de quien llama (mercado › deberMercado: la deuda se escribe y su alerta se cierra a la vez). */
export async function cerrarAlertaSola(kind: KindSola, sujeto: string, nota: Bi, con?: Pick<PoolClient, "query">): Promise<boolean> {
  const cierra = async (c: Pick<PoolClient, "query">) => {
    // El candado de la alerta primero; la última nota, después, en otra sentencia (ve lo que otro cerró mientras esperaba): una sola vez, y nunca detrás de
    // lo que el equipo ya resolvió.
    const a = (await c.query<{ id: string }>(`select a.id::text from money_alerts a where a.kind = $1 and a.subject_id = $2 for update`, [kind, sujeto])).rows[0];
    if (!a) return false;
    const ult = (await c.query<{ ult: string | null }>(`select (select n.action from money_alert_notes n where n.alert_id = $1::bigint order by n.at desc, n.id desc limit 1) as ult`, [a.id])).rows[0]?.ult;
    if (ult === "resuelta_sola" || ult === "resuelta" || ult === "resuelta_a_mano") return false;
    await c.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta_sola', null, $2)`, [a.id, `${nota.es} · ${nota.en}`.slice(0, 500)]);
    return true;
  };
  return con ? cierra(con) : tx(cierra);
}
/* El barrido: las alertas «sin respuesta» abiertas cuya intención ya no está en camino (la cerró la consulta o el flujo) se cierran solas. */
/* 9t6 · También: hold_stuck (la renovación dejó de estar en camino), gateway_review (la intención se cerró: por la decisión del equipo o por su flujo) y
   extra_refund_stuck SOLO cuando la devolución quedó hecha (una que Stripe rechazó sigue abierta: alguien tiene que devolver ese dinero). */
/* 9t7 · Y refund_stuck / transfer_reversal_stuck SOLO cuando la devolución o la reversión quedó hecha (una fallida sigue abierta: si todavía se debe, alguien
   tiene que devolverla otra vez; una resuelta a mano ya tiene su nota). */
export async function cerrarAlertasResueltas(): Promise<number> {
  const L = (await qAcceso<{ kind: KindSola; sujeto: string; st: string }>({ sistema: "dinero-alertas" }, 
    `select a.kind, a.subject_id as sujeto, o.st from money_alerts a
       join lateral (select z.status as st from subscription_charges z where a.kind = 'charge_stuck' and z.idem_key = a.subject_id
                     union all select z.status from offsession_charges z where a.kind = 'offsession_stuck' and z.idem_key = a.subject_id
                     union all select z.status from event_settlements z where a.kind = 'transfer_stuck' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint
                     union all select z.status from hold_renewals z where a.kind = 'hold_stuck' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint
                     -- 9v · La retención que no se soltó al cancelar (cobros › devolverAlCancelar, sujeto 'liberar:<cobro>'): se cierra sola cuando el cobro deja de estar retenido.
                     -- 25 nov (revisión de 483a3af) · Y lo aceptado que Stripe ya no dejaba cobrar (cobros › cobrarOperacion, sujeto 'cobrar:<cobro>'): igual, cuando el cobro
                     -- deja de estar retenido (se soltó o se cobró). Las demás de hold_stuck con sujeto no: alguien mira en Stripe.
                     -- S-130 · Lo aprobado de una cita que venció sin cobrarse (soltado con su monto por cobrar) no la cierra: ese dinero lo resuelve el equipo.
                     -- 25 dic · Ni la cuota de un apartado que el banco no dejó cobrar: se suelta para poder pagarla de otra forma, y la alerta sigue mientras se deba. S-150 · Ni lo ya hecho que quedó suelto sin cobrarse.
                      -- S-150 · Ni lo pagado en línea y ya recogido que se soltó sin cobrarse (con o sin su código: apartados › repararApartados, pasada una hora).
                     union all select case when z.status = 'held' or (z.status = 'released' and z.kind in ('estimate', 'extra') and z.capture_target_cents > 0)
                         or (z.status = 'released' and z.kind = 'balance' and z.failure_code in ${CAPTURA_TERMINAL_SQL} and a.subject_id like 'cobrar:%' and exists (select 1 from layaway_plans lp join layaway_payments y on y.plan_id = lp.id and y.seq = z.seq where lp.operation_id = z.operation_id and lp.status in ('active', 'late') and y.status in ('due', 'late')))
                         or (z.status = 'released' and z.kind = 'full' and a.subject_id like 'cobrar:%' and exists (select 1 from operations y where y.id = z.operation_id and y.kind = 'hold' and y.status = 'done' and y.stage = 'picked_up' and y.pay_mode = 'app' and y.details->>'como' = 'pagado' and coalesce(y.status_detail, '') not in ('devuelto', 'nadie_dijo')))
                         or (z.status = 'released' and z.kind in ('full', 'deposit', 'extra') and z.failure_code in ${CAPTURA_TERMINAL_SQL} and a.subject_id like 'cobrar:%' and exists (select 1 from operations y where y.id = z.operation_id and y.status = 'done' and y.pay_mode = 'app' and coalesce(y.status_detail, '') not in ('devuelto', 'nadie_dijo') and coalesce(y.details->>'a_favor', '') <> 'cliente')) then 'pending' else 'released' end from payments z where a.kind = 'hold_stuck' and a.subject_id ~ '^(liberar|cobrar):[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     -- S-128 · Lo aprobado que no se cobró por una disputa abierta (estimados › cobrarLiquidacion, sujeto 'disputa:<operación>', una por cita): cuando no queda
                     -- nada de eso sin cobrar. La retención que venció (soltada con su monto por cobrar) la deja abierta: ese dinero lo resuelve el equipo.
                     union all select case when exists (select 1 from payments z where z.operation_id = y.id and z.kind in ('estimate', 'extra') and z.status in ('held', 'released') and z.capture_target_cents > 0) then 'pending' else 'released' end
                       from operations y where a.kind = 'hold_stuck' and a.subject_id ~ '^disputa:[0-9]{1,18}$' and y.id = split_part(a.subject_id, ':', 2)::bigint
                     union all select case when z.status = 'done' then 'refund_done' else 'pending' end from gateway_refunds z where a.kind = 'extra_refund_stuck' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint
                     union all select z.status from subscription_charges z where a.kind = 'gateway_review' and a.subject_id ~ '^subscription_charges:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     union all select z.status from offsession_charges z where a.kind = 'gateway_review' and a.subject_id ~ '^offsession_charges:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     union all select z.status from event_settlements z where a.kind = 'gateway_review' and a.subject_id ~ '^event_settlements:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     union all select z.status from hold_renewals z where a.kind = 'gateway_review' and a.subject_id ~ '^hold_renewals:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     union all select case when z.status = 'done' then 'refund_done' else 'pending' end from refunds z where a.kind = 'refund_stuck' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint
                     union all select case when z.status = 'done' then 'reversal_done' else 'pending' end from event_settlement_reversals z where a.kind = 'transfer_reversal_stuck' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint
                     union all select case when z.manual_at is not null then 'manual' else z.status end from refunds z where a.kind = 'gateway_review' and a.subject_id ~ '^refunds:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     union all select case when z.manual_at is not null then 'manual' else z.status end from event_settlement_reversals z where a.kind = 'gateway_review' and a.subject_id ~ '^event_settlement_reversals:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     union all select case when z.manual_at is not null then 'manual' else z.status end from gateway_refunds z where a.kind = 'gateway_review' and a.subject_id ~ '^gateway_refunds:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     -- 9w-12 · El dinero del repartidor: la devolución de un tramo y la reversión de un pago fallido, solo hechas (una resuelta a mano ya tiene su nota; 9w-12p2: la reversión resuelta a mano desde su gateway_review cierra también su transfer_reversal_stuck, «manual»);
                     -- el pago que no salía, cuando dejó de estar «creado» (salió, o quedó fallido y volvió al saldo).
                     -- S-46 (1002) · El pago en revisión que nadie decidió a tiempo: cuando se decide.
                     union all select case when z.decided_at is null then 'pending' else 'pago_decidido' end from payment_reviews z where a.kind = 'refund_stuck' and a.subject_id ~ '^seg-plazo:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     union all select case when z.status = 'done' then 'refund_done' else 'pending' end from leg_charge_refunds z where a.kind = 'refund_stuck' and a.subject_id ~ '^leg_charge_refunds:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     union all select case when z.manual_at is not null then 'manual' when z.status = 'done' then 'reversal_done' else 'pending' end from driver_payout_reversals z where a.kind = 'transfer_reversal_stuck' and a.subject_id ~ '^driver_payout_reversals:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     -- 9w-12p2 (0307) · La gateway_review de esa reversión, cuando deja de retener: hecha (la consulta) o resuelta a mano desde su alerta. Fallida sigue abierta.
                     union all select case when z.manual_at is not null then 'manual' when z.status = 'done' then 'reversal_done' else 'pending' end from driver_payout_reversals z where a.kind = 'gateway_review' and a.subject_id ~ '^driver_payout_reversals:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     union all select case when z.status = 'created' then 'pending' when z.status in ('in_transit', 'paid') then 'drv_salio' else 'drv_fallido' end from driver_payouts z where a.kind = 'transfer_stuck' and a.subject_id ~ '^driver_payouts:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     -- 9t8 · La devolución de lo no usado de un patrocinio: su refund_stuck solo cuando quedó hecha (una fallida sigue abierta); su gateway_review como las demás.
                     union all select case when z.status = 'done' then 'refund_done' else 'pending' end from sponsorship_refunds z where a.kind = 'refund_stuck' and a.subject_id ~ '^sponsorship_refunds:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     union all select case when z.manual_at is not null then 'manual' else z.status end from sponsorship_refunds z where a.kind = 'gateway_review' and a.subject_id ~ '^sponsorship_refunds:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     -- 0209 · La refund_failed de unos boletos que se devolvieron otra vez: solo cuando la de otra vez quedó hecha (si falla, tiene su propia alerta).
                     union all select case when z.status = 'done' then 'refund_done' else 'pending' end from refunds z where a.kind = 'refund_failed' and a.subject_id ~ '^[0-9]{1,18}$' and z.retry_of = a.subject_id::bigint
                     -- (Revisión de Fable de 4481db6, 3) La que el banco ya le devolvió a la persona (disputa perdida o aceptada, 0266): se cierra sola, diciendo eso.
                     union all select 'banco' from refunds z where a.kind = 'refund_failed' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint and z.chargeback_at is not null
                     -- E2 (0380) · La disputa sin su cobro (dispute_unlinked): cuando la base la unió a él (payments_une_disputas).
                     union all select case when z.payment_id is not null or z.leg_charge_id is not null then 'disputa_unida' else 'pending' end from disputes z where a.kind = 'dispute_unlinked' and a.subject_id ~ '^[0-9]{1,18}$' and z.id = a.subject_id::bigint
                     -- 26 nov (revisión de efe56b9, d) · La cancelación tarde que el barrido ya no repara (reparar:<cobro>) o no pudo completar (completar:<cobro>,
                     -- cobros › barrerCobradasTarde): solo cuando ya está todo lo que piden, hecho por la app: la regla aplicada (reglaCobradaAt; viaje: lo que
                     -- queda cobrado no pasa de la mitad del total; evento privado: perdio), su alerta cobrada:<cobro> y el aviso a quien pagó y al negocio
                     -- (avisoCobro sin avisoCobroFalta). Lo hecho a mano no deja ese estado: se marca resuelta a mano.
                     union all select case when y.details ? 'reglaCobradaAt' and coalesce((y.details->>'avisoCobro')::boolean, false) and not (y.details ? 'avisoCobroFalta')
                                             and exists (select 1 from money_alerts c where c.kind = 'hold_stuck' and c.subject_id = 'cobrada:' || z.id::text)
                                             and z.status in ('captured', 'partially_refunded', 'refunded')
                                             and case when y.kind = 'trip' then z.amount_cents - z.refunded_cents <= y.total_cents / 2 else coalesce((y.details->>'perdio')::boolean, false) end
                                        then 'tarde_hecha' else 'pending' end
                       from payments z join operations y on y.id = z.operation_id where a.kind = 'hold_stuck' and a.subject_id ~ '^(reparar|completar):[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     -- Y el aviso que no llegó (aviso:<cobro>): cuando un reintento lo mandó después (avisoCobro sin avisoCobroFalta). Agotado, se marca a mano.
                     -- 0239 · Su tipo es notice_stuck (una de antes que se reabrió sigue hold_stuck: la misma regla).
                     union all select case when coalesce((y.details->>'avisoCobro')::boolean, false) and not (y.details ? 'avisoCobroFalta') then 'aviso_hecho' else 'pending' end
                       from payments z join operations y on y.id = z.operation_id where a.kind in ('notice_stuck', 'hold_stuck') and a.subject_id ~ '^aviso:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint
                     -- 28 nov (0239, revisión de Fable de 80b2682) · El «cambia la tarjeta» de una renta que no quedó (tarjeta:<intención>): cuando un reintento lo
                     -- mandó después (la intención quedó 'done'; rentas › cerrarTarjeta la cierra en el acto y, si eso falla, aquí). La que quedó 'unsent' no: el
                     -- barrido ya no lo manda; quien se lo dijo la marca resuelta.
                     union all select case when z.card_ask = 'done' then 'tarjeta_hecha' else 'pending' end
                       from offsession_charges z where a.kind in ('notice_stuck', 'hold_stuck') and a.subject_id ~ '^tarjeta:[0-9]{1,18}$' and z.id = split_part(a.subject_id, ':', 2)::bigint and z.kind = 'renta'
                     -- 29 nov (revisión de Fable de 61f4aba (2)) · El aviso con el enlace de una verificación que no llegó (verifica:<pi>, cobro-fuera › alertaAviso): cuando
                     -- la verificación se cierra (confirmada, rechazada o vencida), ya no hay nada que decirle a quien paga. Por la llave de la verificación (pi).
                     union all select case when z.status = 'pendiente' and z.expires_at > now() then 'pending' else 'verif_cerrada' end
                       from payment_actions z where a.kind = 'notice_stuck' and left(a.subject_id, 9) = 'verifica:' and z.pi = substr(a.subject_id, 10)
                     -- 29 nov (0249) · El negocio con planes y sin su cuenta de cobro (account_missing): cuando ya ninguno de sus planes la espera (la conectó y
                     -- siguieron, o se cancelaron). Por el índice de los que esperan (plan_subs_espera_cuenta_idx).
                     union all select case when exists (select 1 from plan_subscriptions z where z.business_id = a.business_id and z.status = 'paused' and z.account_wait_at is not null)
                                           then 'pending' else 'cuenta_lista' end where a.kind = 'account_missing'
                     -- 3 dic (0267) · El evento de Stripe que no se podía aplicar (webhook_stuck): cuando ya se aplicó (stripe-eventos lo cierra en el acto; si eso se
                     -- corta, aquí). m3 (revisión de Fable de c4a281c) · Procesado con su nota («superado», «sin aplicar»): sin decir que se aplicó. Quinta revisión
                     -- (m2) · La misma regla que el cierre en el acto: aplicado si escribió su estado (applied_at, también en una entrega anterior que quedó
                     -- «superada» al reintentarse) o si no tiene nota.
                     union all select case when e.processed_at is not null and (e.applied_at is not null or e.error is null) then 'evento_aplicado' when e.processed_at is not null then 'evento_sin_aplicar' else 'pending' end from stripe_events e where a.kind = 'webhook_stuck' and e.id = a.subject_id) o on true
      where a.kind in ('dispute_unlinked', 'charge_stuck', 'offsession_stuck', 'transfer_stuck', 'hold_stuck', 'extra_refund_stuck', 'gateway_review', 'refund_stuck', 'transfer_reversal_stuck', 'refund_failed', 'webhook_stuck', 'notice_stuck', 'account_missing')
        and o.st not in ('pending', 'paying')
        and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta_sola', 'resuelta', 'resuelta_a_mano')
      order by a.id limit 100`)).rows;
  let n = 0;
  for (const x of L) if (await cerrarAlertaSola(x.kind, x.sujeto, CERRADA[x.st] ?? CERRADA.failed!)) n++;
  return n;
}
/* 0209 · La devolución de otra vez falló (al mandarla, por la consulta o por el webhook): la alerta de la fallida de antes se reabre (nota 'reabierta' a nombre
   de quien pidió devolver otra vez: la base pide persona en toda nota que no sea 'resuelta_sola'), una vez, y dice dónde sigue. La nueva fallida trae su
   propia refund_failed, desde la que se puede devolver otra vez. */
export async function reabrirOtraVez(retryOf: string, nueva: string): Promise<boolean> {
  return tx(async (c) => {
    const quien = (await c.query<{ actor: string | null }>(`select actor_id::text as actor from refunds where id = $1::bigint and retry_of = $2::bigint`, [nueva, retryOf])).rows[0]?.actor;
    if (!quien) return false;
    const a = (await c.query<{ id: string }>(`select a.id::text from money_alerts a where a.kind = 'refund_failed' and a.subject_id = $1 for update`, [retryOf])).rows[0];
    if (!a) return false;
    const ult = (await c.query<{ ult: string | null }>(`select (select n.action from money_alert_notes n where n.alert_id = $1::bigint order by n.at desc, n.id desc limit 1) as ult`, [a.id])).rows[0]?.ult;
    if (ult === "reabierta" || ult === "resuelta") return false;
    await c.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'reabierta', $3::uuid, $2)`,
      [a.id, `La devolución de otra vez (${nueva}) también falló: sigue en su propia alerta. · The refund made again (${nueva}) also failed: it continues in its own alert.`.slice(0, 500), quien]);
    return true;
  });
}

/* ── 0209 · «Devolver otra vez» unos boletos desde su alerta refund_failed (Super Admin, tx:aprobar —el permiso de Transacciones › Devolver—, tus ciudades,
   con nota). La devolución fallida no se toca; la nueva es otra fila de refunds con retry_of (la base: una sola por fallida, del mismo cobro y monto, con
   boletos, sin disputa y nunca más de lo cobrado menos lo devuelto o en camino). La llave sale de la fallida (bol-otra-<id>): el mismo toque dos veces, o
   dos personas a la vez, es la misma devolución. Va por el camino de las devoluciones de un cobro (lib/cobros: anotar → Stripe → cerrar o fallar; sin
   respuesta, el barrido y la consulta). La auditoría de quien la pide entra en la transacción que la anota. ── */
/* 30 nov (0258 · LAUNCH 9b «Fusión 0258: lo que queda», segunda revisión de Fable, I2) · Nadie del equipo se devuelve dinero, sin excepción: los boletos de su
   propia persona (la cuenta que pagó, una fusionada o la cuenta en que terminó) los devuelve otra vez otra persona del equipo (DECISIÓN TOMADA en REVISION).
   `E2`: el texto en el idioma de quien usa el Super Admin (lo pone la acción). Guardián equipoNoActuaSobreSuPersona. */
export async function devolverOtraVez(s: Staff, id: string, nota: string, E2: (a: string, b: string) => string = (a) => a): Promise<{ ok: true; msg: string } | { ok: false; msg: string }> {
  // 11 dic (QA6) · La nota (la lee la persona como motivo): la regla de lib/dinero-comun, sin caracteres de control y sin recortar en silencio. Guardián dineroEntradaEstricta.
  const nm = motivoDinero(nota, { min: 4, max: MOTIVO_DEVOLUCION_MAX, etiqueta: "nota" });
  if (!nm.ok) return { ok: false, msg: E2(nm.msg.es, nm.msg.en) };
  const n = nm.m;
  if (!/^\d{1,18}$/.test(id)) return { ok: false, msg: E2("Esa alerta no existe.", "That alert doesn’t exist.") };
  const a = (await qAcceso<{ sujeto: string; city: string | null; op: string | null; num: string | null; pid: string | null; amt: number | null; raiz: string | null; quien: string | null; cliente: string | null; negocio: string | null; negocio_pago: string | null }>({ equipo: s.id }, 
    `select a.subject_id as sujeto, a.city_id as city, p.operation_id::text as op, o.number as num, f.payment_id::text as pid, f.amount_cents as amt, p.user_id::text as quien, o.user_id::text as cliente, a.business_id as negocio, p.business_id as negocio_pago,
            (select split_part(x.idem_key, '~fallida-', 1) from refunds x where x.id = coalesce(f.lines_of, f.id)) as raiz
       from money_alerts a left join refunds f on a.subject_id ~ '^[0-9]{1,18}$' and f.id = a.subject_id::bigint left join payments p on p.id = f.payment_id left join operations o on o.id = p.operation_id
      where a.id = $2::bigint and a.kind = 'refund_failed' and ${CIUD}`, [s.cities, id])).rows[0];
  if (!a) return { ok: false, msg: E2("Esa alerta no existe (o no es de tus ciudades).", "That alert doesn’t exist (or isn’t in your cities).") };
  if (!a.pid || !a.amt || !a.op) return { ok: false, msg: E2("Esta alerta no es de unos boletos que se puedan devolver otra vez.", "This alert isn’t for tickets that can be refunded again.") };
  if (await esSuPersona(db(), s.id, a.quien, a.cliente)) return { ok: false, msg: E2("Ese dinero es para tu cuenta, o para una que se juntó con la tuya: la devolución la hace otra persona del equipo.", "That money goes to your account, or one merged with yours: another team member makes the refund.") };
  // 30 nov (0260) · Ni devolver otra vez los boletos de un evento de su propio negocio (el dinero sale de su negocio). Guardián equipoNoActuaSobreSuNegocio.
  if (await esSuNegocio(db(), s.id, a.negocio, a.negocio_pago)) return { ok: false, msg: E2("Ese dinero es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "That money belongs to a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.") };
  if (await vendioEsosBoletos(db(), s.id, a.op)) return { ok: false, msg: E2("Son boletos que vendiste cuando el negocio era tuyo: lo decide otra persona del equipo.", "You sold these tickets while the business was yours: another team member decides it.") };
  const { anotarDevolucionPago, ejecutarDevolucionPago } = await import("./cobros");
  const { auditar } = await import("./admin");
  const usd = money(a.amt);
  let rid: string, estado: string, nueva = false;
  try {
    const x = await tx(async (c) => {
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { equipo: s.id }); // Seguridad · S-02 (0471)
      const r = await anotarDevolucionPago(c, { paymentId: a.pid!, centavos: a.amt!, por: "admin", actorId: s.id, motivo: n, idem: `bol-otra-${a.sujeto}`, otraVezDe: a.sujeto },
        async (c2, h) => {
          nueva = true;
          await auditar(c2, { actor: s.id, action: "dinero.alerta.devolver_otra_vez", targetKind: "money_alert", targetId: id, city: a.city,
            after: { alerta: QUE.refund_failed.es, orden: a.num, devolucion_fallida: a.sujeto, monto: money(h.centavos), pago: h.pago }, reason: n });
          await c2.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'me_hago_cargo', $2::uuid, $3::text)`, [id, s.id, `Devolver otra vez ${usd}: ${n}`.slice(0, 500)]);
          // Lo que la cancelación del evento cuenta como devuelto vuelve a contar (la fallida lo había restado; si esta falla, lo resta otra vez).
          const cx = /^evtcx-(\d{1,18})-\d{1,18}$/.exec(a.raiz ?? "");
          if (cx) await c2.query(`update event_cancellations set refunded_cents = refunded_cents + $2 where id = $1::bigint`, [cx[1], h.centavos]);
        });
      return r;
    });
    if (!x.ok) return { ok: false, msg: E2(x.msg.es, x.msg.en) };
    rid = x.id; estado = x.estado;
  } catch (e) {
    const m = String((e as Error)?.message ?? "");
    if (/devolucion_de_mas/.test(m)) return { ok: false, msg: E2(`El cobro ya no tiene saldo para devolver ${usd}: lo demás ya se devolvió. Resuélvelo con la persona.`, `The charge has no balance left to refund ${usd}: the rest was already refunded. Sort it out with the person.`) };
    if (/otra_vez: el cobro tiene una disputa/.test(m)) return { ok: false, msg: E2("El cobro tiene una disputa con el banco: el dinero va por el banco, no se devuelve desde aquí.", "The charge has a dispute with the bank: the money goes through the bank, it isn’t refunded from here.") };
    if (/otra_vez:|refunds_otra_vez_uq|idem_key/.test(m)) return { ok: false, msg: E2("Ya se devolvió otra vez (o ya no está fallida). Actualiza la pantalla.", "It was already refunded again (or it’s no longer failed). Refresh the screen.") };
    // 0266 · Ya se pagó por fuera (refunds_por_fuera): no se devuelve otra vez.
    if (/por_banco:/.test(m)) return { ok: false, msg: E2("El banco ya le devolvió ese dinero a la persona (disputa sobre el cobro): no se devuelve otra vez ni se marca por fuera.", "The bank already returned that money to the person (a dispute on the charge): it isn’t refunded again or marked outside.") };
    if (/por_fuera:/.test(m)) return { ok: false, msg: E2("Ya se marcó devuelta por fuera: no se devuelve otra vez.", "It was already marked refunded outside: it isn’t refunded again.") };
    throw e;
  }
  // La misma llave otra vez (el mismo toque, u otra persona a la vez): es la misma devolución; no se manda otra vez desde aquí (si sigue en camino, la termina
  // quien la anotó o el barrido, con la misma llave).
  if (!nueva) return { ok: true, msg: estado === "done" ? E2(`Ya se había devuelto otra vez ${usd}: es la misma devolución.`, `${usd} was already refunded again: it’s the same refund.`) : E2(`Ya se pidió devolver otra vez ${usd} (es la misma devolución) y va en camino: se termina sola.`, `A new refund of ${usd} was already requested (it’s the same refund) and is on its way: it finishes by itself.`) };
  const d = await ejecutarDevolucionPago(rid);
  if (d.ok) return { ok: true, msg: E2(`Devueltos otra vez ${usd}. La persona ya lo sabe y la alerta se cerró. Quedó en la auditoría.`, `${usd} refunded again. The person knows and the alert was closed. It’s in the audit log.`) };
  if (d.enCamino) return { ok: true, msg: E2(`${d.msg.es} Quedó en la auditoría.`, `${d.msg.en} It’s in the audit log.`) };
  return { ok: false, msg: E2("Stripe dijo que no otra vez: quedó fallida y tiene su propia alerta. Quedó en la auditoría.", "Stripe said no again: it failed and has its own alert. It’s in the audit log.") };
}

/* ── 2 dic (0266) · «Devuelta por fuera» una devolución de boletos que Stripe dio por fallida (Super Admin, tx:aprobar —como «Devolver otra vez»—, tus
   ciudades, con nota): el equipo le pagó a la persona por otro medio. La fallida se queda 'failed' y anota cuándo, quién y por qué (la base: una vez, solo la
   última de su cadena, nunca con una devolución de otra vez, y nunca cambia: refunds_por_fuera). Cuenta en el libro del organizador como devuelta
   (evt_liq_calc): su martes deja de esperar y, si ya se pagó, la debe (evt_liq_deuda → revertirDeudas). Auditoría y nota de la alerta en la misma
   transacción. Nadie del equipo lo hace sobre lo suyo (su persona o su negocio). Guardián martesMiraFallidas. ── */
export async function devueltaPorFuera(s: Staff, id: string, nota: string, E2: (a: string, b: string) => string = (a) => a): Promise<{ ok: true; msg: string } | { ok: false; msg: string }> {
  // 11 dic (QA6) · La nota (la lee la persona como motivo): la regla de lib/dinero-comun, sin caracteres de control y sin recortar en silencio. Guardián dineroEntradaEstricta.
  const nm = motivoDinero(nota, { min: 4, max: MOTIVO_DEVOLUCION_MAX, etiqueta: "nota" });
  if (!nm.ok) return { ok: false, msg: E2(nm.msg.es, nm.msg.en) };
  const n = nm.m;
  if (!/^\d{1,18}$/.test(id)) return { ok: false, msg: E2("Esa alerta no existe.", "That alert doesn’t exist.") };
  const a = (await qAcceso<{ sujeto: string; city: string | null; op: string | null; num: string | null; amt: number | null; raiz: string | null; quien: string | null; cliente: string | null; negocio: string | null; negocio_pago: string | null }>({ equipo: s.id }, 
    `select a.subject_id as sujeto, a.city_id as city, p.operation_id::text as op, o.number as num, f.amount_cents as amt, p.user_id::text as quien, o.user_id::text as cliente, a.business_id as negocio, p.business_id as negocio_pago,
            (select split_part(x.idem_key, '~fallida-', 1) from refunds x where x.id = coalesce(f.lines_of, f.id)) as raiz
       from money_alerts a left join refunds f on a.subject_id ~ '^[0-9]{1,18}$' and f.id = a.subject_id::bigint left join payments p on p.id = f.payment_id left join operations o on o.id = p.operation_id
      where a.id = $2::bigint and a.kind = 'refund_failed' and ${CIUD}`, [s.cities, id])).rows[0];
  if (!a) return { ok: false, msg: E2("Esa alerta no existe (o no es de tus ciudades).", "That alert doesn’t exist (or isn’t in your cities).") };
  if (!a.amt) return { ok: false, msg: E2("Esta alerta no es de unos boletos que se puedan marcar devueltos por fuera.", "This alert isn’t for tickets that can be marked refunded outside.") };
  if (await esSuPersona(db(), s.id, a.quien, a.cliente)) return { ok: false, msg: E2("Ese dinero es para tu cuenta, o para una que se juntó con la tuya: lo marca otra persona del equipo.", "That money goes to your account, or one merged with yours: another team member marks it.") };
  if (await esSuNegocio(db(), s.id, a.negocio, a.negocio_pago)) return { ok: false, msg: E2("Ese dinero es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "That money belongs to a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.") };
  if (await vendioEsosBoletos(db(), s.id, a.op)) return { ok: false, msg: E2("Son boletos que vendiste cuando el negocio era tuyo: lo decide otra persona del equipo.", "You sold these tickets while the business was yours: another team member decides it.") };
  const { auditar } = await import("./admin");
  const usd = money(a.amt);
  try {
    const hecho = await tx(async (c) => {
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { equipo: s.id }); // Seguridad · S-02 (0471)
      // (Revisión de Fable de c6b39c6, a) El cobro PRIMERO. Depende de que disputes.payment_id tenga su FK a payments (0042): el alta de una disputa toma
      // FOR KEY SHARE sobre el cobro y choca con este FOR UPDATE. Así una disputa que se anota a la vez espera a que esta marca termine, o esta marca la ve
      // (refunds_por_fuera, en la sentencia siguiente) y se rechaza. Sin esa FK esto no bastaría. El mismo orden que refunds_al_banco (cobro, devolución).
      // Guardián martesMiraFallidas.
      await c.query(`select 1 from payments p where p.id = (select f.payment_id from refunds f where f.id = $1::bigint) for update`, [a.sujeto]);
      const u = await c.query(`update refunds set outside_by = $2::uuid, outside_note = $3 where id = $1::bigint and status = 'failed' and outside_at is null`, [a.sujeto, s.id, n]);
      if (!u.rowCount) return false;
      await auditar(c, { actor: s.id, action: "dinero.alerta.devuelta_por_fuera", targetKind: "money_alert", targetId: id, city: a.city,
        after: { alerta: QUE.refund_failed.es, orden: a.num, devolucion_fallida: a.sujeto, monto: usd }, reason: n });
      await c.query(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta', $2::uuid, $3::text)`, [id, s.id, `Devuelta por fuera ${usd}: ${n}`.slice(0, 500)]);
      // Lo que la cancelación del evento cuenta como devuelto vuelve a contar (la fallida lo había restado), como con «Devolver otra vez».
      const cx = /^evtcx-(\d{1,18})-\d{1,18}$/.exec(a.raiz ?? "");
      if (cx) await c.query(`update event_cancellations set refunded_cents = refunded_cents + $2 where id = $1::bigint`, [cx[1], a.amt]);
      return true;
    });
    if (!hecho) return { ok: false, msg: E2("Ya no está fallida o ya se marcó. Actualiza la pantalla.", "It’s no longer failed or was already marked. Refresh the screen.") };
  } catch (e) {
    const m = String((e as Error)?.message ?? "");
    if (/por_banco:/.test(m)) return { ok: false, msg: E2("El banco ya le devolvió ese dinero a la persona (disputa sobre el cobro): no se devuelve otra vez ni se marca por fuera.", "The bank already returned that money to the person (a dispute on the charge): it isn’t refunded again or marked outside.") };
    if (/por_fuera: el cobro tiene una disputa abierta/.test(m)) return { ok: false, msg: E2("El cobro tiene una disputa abierta con el banco: si se pierde, el banco ya le devuelve a la persona. Espera a que se cierre.", "The charge has an open dispute with the bank: if it’s lost, the bank already refunds the person. Wait until it closes.") };
    if (/por_fuera: el banco ya devolvió una parte/.test(m)) return { ok: false, msg: E2("El banco ya le devolvió una parte a la persona: por fuera se pagaría de más. Lo que falta lo dice la hoja de devolver de esa orden.", "The bank already returned part of it to the person: paying outside would be too much. What is left is shown in that order’s refund sheet.") };
    if (/por_fuera: ya se devolvió otra vez/.test(m)) return { ok: false, msg: E2("Ya se devolvió otra vez desde esta alerta: resuelve la de la última devolución.", "It was already refunded again from this alert: resolve the latest refund’s alert.") };
    if (/por_fuera:/.test(m)) return { ok: false, msg: E2("Esta devolución ya no se puede marcar devuelta por fuera. Actualiza la pantalla.", "This refund can no longer be marked refunded outside. Refresh the screen.") };
    throw e;
  }
  return { ok: true, msg: E2(`Marcada devuelta por fuera (${usd}). El pago del organizador deja de esperarla. Quedó en la auditoría.`, `Marked refunded outside (${usd}). The organizer’s payout no longer waits for it. It’s in the audit log.`) };
}

/* 0236 (revisión de 6efa1e5) · La alerta tarjeta:<intención> cuyo aviso «cambia la tarjeta» sí salió en un reintento (el que la abrió se cortó antes de
   «unsent»). La pone rentas › cerrarTarjeta en el acto y, si eso falla, el barrido (cerrarAlertasResueltas): la misma nota, una vez. */
export const CERRADA_TARJETA: Bi = {
  es: "Cerrada sola: un reintento del barrido mandó después el aviso «cambia la tarjeta» (el proceso se había cortado justo después de abrir esta alerta).",
  en: "Closed by itself: a sweep retry sent the «change your card» notice afterwards (the process had stopped right after opening this alert)." };
const CERRADA: Record<string, Bi> = {
  done: { es: "Cerrada sola: el cobro quedó hecho.", en: "Closed by itself: the charge is done." },
  // 3 dic (0267) · webhook_stuck.
  evento_aplicado: { es: "Cerrada sola: el evento de Stripe se aplicó en un reintento.", en: "Closed by itself: the Stripe event was applied on a retry." },
  evento_sin_aplicar: { es: "Cerrada sola: el evento de Stripe se procesó en un reintento SIN aplicarse (ya había uno más nuevo del mismo objeto, o no tenía nada que escribir en el libro).",
    en: "Closed by itself: the Stripe event was processed on a retry WITHOUT being applied (a newer one for the same object was already in, or it had nothing to write to the ledger)." },
  // 29 nov (0249) · account_missing.
  // E2 (0380) · dispute_unlinked.
  disputa_unida: { es: "Cerrada sola: la disputa ya está unida a su cobro (llegó el cobro de su intento). «Devuelta por fuera» y el pago del organizador ya la ven.",
    en: "Closed by itself: the dispute is now linked to its charge (the charge for its intent arrived). \"Refunded outside\" and the organizer payout now see it." },
  cuenta_lista: { es: "Cerrada sola: ningún plan del negocio espera ya su cuenta de cobro (la conectó y siguieron, o se cancelaron).", en: "Closed by itself: none of the business's plans is waiting for its payout account anymore (it connected it and they continued, or they were cancelled)." },
  pago_decidido: { es: "Cerrada sola: el equipo ya decidió ese pago.", en: "Closed by itself: the team already decided that payment." },
  failed: { es: "Cerrada sola: la intención quedó fallida (no se cobró).", en: "Closed by itself: the intent failed (nothing was charged)." },
  action: { es: "Cerrada sola: el banco pidió confirmar y el cobro siguió por la verificación.", en: "Closed by itself: the bank asked to confirm and the charge went on through verification." },
  paid: { es: "Cerrada sola: la transferencia quedó hecha.", en: "Closed by itself: the transfer is done." },
  reversed: { es: "Cerrada sola: la transferencia quedó hecha (y después se revirtió).", en: "Closed by itself: the transfer is done (and was reversed later)." },
  dropped: { es: "Cerrada sola: la retención nueva ya no hacía falta y se soltó.", en: "Closed by itself: the new hold was no longer needed and was released." },
  released: { es: "Cerrada sola: la retención ya no está en la tarjeta (se soltó o se cobró).", en: "Closed by itself: the hold is no longer on the card (released or charged)." },
  refund_done: { es: "Cerrada sola: la devolución quedó hecha.", en: "Closed by itself: the refund is done." },
  reversal_done: { es: "Cerrada sola: la reversión quedó hecha.", en: "Closed by itself: the reversal is done." },
  // 9w-12 · El pago a un repartidor que no salía.
  drv_salio: { es: "Cerrada sola: el pago al repartidor salió (está en camino a su banco o ya llegó).", en: "Closed by itself: the payout to the driver went out (on its way to their bank or arrived)." },
  drv_fallido: { es: "Cerrada sola: el pago al repartidor quedó fallido y el dinero volvió a su saldo (tiene su alerta de pago fallido).", en: "Closed by itself: the payout to the driver failed and the money went back to their balance (it has its failed-payout alert)." },
  manual: { es: "Cerrada sola: se resolvió a mano desde su alerta.", en: "Closed by itself: it was resolved manually from its alert." },
  // (Revisión de Fable de 4481db6, 3) · La refund_failed de boletos que el banco ya devolvió (0266: refunds.chargeback_at).
  banco: { es: "Cerrada sola: el banco ya le devolvió el dinero a la persona por una disputa sobre ese cobro (perdida o aceptada). El pago del organizador deja de esperarla.",
    en: "Closed by itself: the bank already returned the money to the person through a dispute on that charge (lost or accepted). The organizer's payout stops waiting for it." },
  // 26 nov (revisión de efe56b9, d) · reparar:, completar: y aviso: de una cancelación tarde (cobros › barrerCobradasTarde).
  tarde_hecha: { es: "Cerrada sola: la regla de la cancelación tarde quedó aplicada (lo que se queda y lo devuelto), con su alerta cobrada: y el aviso a quien pagó y al negocio.",
    en: "Closed by itself: the late cancellation rule is applied (what is kept and what was refunded), with its cobrada: alert and the notice to the payer and the business." },
  aviso_hecho: { es: "Cerrada sola: el aviso con lo aplicado ya les llegó a quien pagó y al negocio (lo mandó un reintento del barrido).",
    en: "Closed by itself: the notice with what was applied reached the payer and the business (a sweep retry sent it)." },
  // 0239 · tarjeta: de una renta: la misma nota que pone rentas › cerrarTarjeta en el acto.
  tarjeta_hecha: CERRADA_TARJETA,
  // 29 nov (revisión de Fable de 61f4aba (2)) · verifica:<pi>.
  verif_cerrada: { es: "Cerrada sola: la verificación del banco ya se cerró (confirmada, rechazada o vencida); el cobro siguió por su flujo.",
    en: "Closed by itself: the bank verification is already closed (confirmed, declined or expired); the charge went on through its flow." },
};

/* ── 9t6 · gateway_review: lo que se puede elegir. lib/revision-pasarela.ts decide con esta regla y con la pasarela OTRA VEZ; la pantalla la usa solo para
   mostrar, con la última consulta anotada. Vive aquí para que la lista de alertas no dependa de otro módulo. ── */
/* 9t7 · También las intenciones que DEVUELVEN dinero: una devolución de un cobro (refunds), una reversión al organizador (event_settlement_reversals) y la
   devolución de lo que sobró (gateway_refunds). Con varias en Stripe se elige cuál vale (solo «vale»: lo que salió de más no se deshace con otra devolución);
   con otro monto no se elige (se mira en Stripe y se resuelve a mano en su alerta; el servidor vuelve a preguntar antes). */
/* 9t8 · Y la devolución de lo no usado de un patrocinio (sponsorship_refunds). */
/* 9w-12r1 (0310) · Y el dinero del repartidor que DEVUELVE: la devolución de un tramo (leg_charge_refunds) y la reversión de un pago fallido
   (driver_payout_reversals). Con varias en Stripe y una hecha no tenían salida (no se resuelven a mano: 0307 › dinero_a_mano_mira_stripe): ahora se elige cuál
   vale (solo «vale») y lo retenido se suelta una vez. */
export type T4 = "subscription_charges" | "offsession_charges" | "event_settlements" | "hold_renewals" | "refunds" | "event_settlement_reversals" | "gateway_refunds" | "sponsorship_refunds"
  | "leg_charge_refunds" | "driver_payout_reversals";
const REF_REV = /^(subscription_charges|offsession_charges|event_settlements|hold_renewals|refunds|event_settlement_reversals|gateway_refunds|sponsorship_refunds|leg_charge_refunds|driver_payout_reversals):(\d{1,18})$/;
const STRIPE_ID = /^(pi|tr|re|trr|pyr)_[A-Za-z0-9_]{3,200}$/;
const DEVUELVE = (t: T4) => t === "refunds" || t === "event_settlement_reversals" || t === "gateway_refunds" || t === "sponsorship_refunds" || t === "leg_charge_refunds" || t === "driver_payout_reversals";
/* Lo que se puede elegir con lo que contestó la pasarela: vale solo lo hallado, hecho y con el monto de la intención; nada en curso; y solo si Stripe sigue
   diciendo lo que pide revisión (varios, otro monto, o un cobro de Pro hecho de un período que ya estaba cobrado). */
export function elegibles(x: { t: T4; monto: number; periodoCobrado: boolean }, resultado: string, H: { id: string; estado: string; centavos: number }[]): { vale: string[]; ninguno: boolean; enCurso: boolean } {
  const enCurso = H.some((h) => h.estado === "en_curso");
  if (DEVUELVE(x.t)) return resultado !== "varios" || enCurso ? { vale: [], ninguno: false, enCurso } : { vale: H.filter((h) => h.centavos === x.monto && h.estado === "hecho").map((h) => h.id), ninguno: false, enCurso };
  const pide = resultado === "varios" || resultado === "monto_distinto" || (x.t === "subscription_charges" && resultado === "hecho" && x.periodoCobrado);
  if (!pide || enCurso) return { vale: [], ninguno: false, enCurso };
  // Un período de Pro ya cobrado con otro cobro: este no puede valer (sería cobrar dos veces el mismo período); solo se devuelve.
  const vale = x.t === "subscription_charges" && x.periodoCobrado ? [] : H.filter((h) => h.estado === "hecho" && h.centavos === x.monto).map((h) => h.id);
  // Una transferencia que sobra se revierte; «ninguna vale» no: la llave de la transferencia ya se usó y el organizador espera su pago.
  return { vale, ninguno: x.t !== "event_settlements", enCurso };
}
/* 9t6 (0205) · Cada cosa que Stripe tiene para la intención, como la ve la hoja «Elegir cuál vale»: su id, su monto, cuándo se creó y si se puede elegir
   (si no, por qué: otro monto, no salió, sigue en curso, o el período de Pro ya estaba cobrado). Solo para mostrar: al decidir, el servidor vuelve a
   preguntar a la pasarela (revision-pasarela.ts › decidirRevision) y decide con ESA respuesta. centavos y creado son null en una consulta anterior a 0205
   (sin detalle guardado): entonces se ofrecen los ids como antes. */
export type PorQueNo = "otro_monto" | "no_salio" | "en_curso" | "periodo_cobrado";
export type OpcionRevision = { id: string; centavos: number | null; creado: string | null; vale: boolean; por: PorQueNo | null };
/* tz: la zona de la ciudad de la alerta (null: sin ciudad; la pantalla usa la del sandbox, como el resto del Super Admin). mas: cuántos halló la consulta
   que no se guardaron con su detalle (tope de 0205). */
/* 9t7 · devuelve: la intención devuelve dinero (lo que salió de más no se devuelve: la hoja lo dice). */
export type Revisar = { vale: string[]; ninguno: boolean; hallados: OpcionRevision[]; tz: string | null; mas: number; devuelve: boolean };
type Guardado = { id: string; estado: string; centavos: number; creado?: string | null };
/* El primero arriba: por cuándo se creó; lo que no trae fecha, al final y en el orden en que llegó. */
function porCreacion<T extends { creado?: string | null }>(H: T[]): T[] {
  return H.map((h, i) => ({ h, i })).sort((a, b) => (a.h.creado && b.h.creado ? (a.h.creado < b.h.creado ? -1 : a.h.creado > b.h.creado ? 1 : a.i - b.i) : a.h.creado ? -1 : b.h.creado ? 1 : a.i - b.i)).map((x) => x.h);
}
/* Para la pantalla (solo mostrar; el servidor decide al guardar): qué se puede elegir en cada alerta gateway_review abierta, según la ÚLTIMA consulta
   anotada (una consulta solo se hace pasada la ventana de la llave). Una sentencia para todas (sin N+1). */
/* 30 nov (0258 · cuarta revisión de Fable, M2) · De quién es el dinero de cada intención (las cuentas de su persona), en UNA consulta para todas: la
   devolución de un cobro, quien pagó y el dueño del pedido; un cobro fuera de sesión, quien paga y el dueño del pedido; una retención renovada, quien pagó la
   de antes y el dueño del pedido; lo que sobró (gateway_refunds), lo de la intención de la que sobró. Un cobro de Pro, la liquidación de un evento, su
   reversión o lo de un patrocinio son de un NEGOCIO («lo de su negocio», LAUNCH): ninguna cuenta. La llave del mapa es «<tabla>:<id>». La usan
   decidirRevision (revision-pasarela.ts) y la lista de alertas. */
export async function personasDeIntenciones(P: { t: T4; id: string }[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>(), L = P.filter((x) => /^\d{1,18}$/.test(x.id));
  if (!L.length) return out;
  const r = await qAcceso<{ k: string; u: Array<string | null> | null }>({ sistema: "dinero-alertas" },
    `with x as (select * from unnest($1::text[], $2::bigint[]) as x(t, id))
     select x.t || ':' || x.id as k, case x.t
         when 'refunds' then (select array[p.user_id::text, o.user_id::text, z.actor_id::text] from refunds z join payments p on p.id = z.payment_id left join operations o on o.id = p.operation_id where z.id = x.id)
         when 'offsession_charges' then (select array[z.payer_user_id::text, o.user_id::text] from offsession_charges z left join operations o on o.id = z.operation_id where z.id = x.id)
         when 'hold_renewals' then (select array[p.user_id::text, o.user_id::text] from hold_renewals z join payments p on p.id = z.payment_id left join operations o on o.id = z.operation_id where z.id = x.id)
         when 'gateway_refunds' then (select coalesce(
             (select array[y.payer_user_id::text, o.user_id::text] from offsession_charges y left join operations o on o.id = y.operation_id where g.subject_kind = 'offsession_charges' and y.id = g.subject_id),
             (select array[p.user_id::text, o.user_id::text] from hold_renewals y join payments p on p.id = y.payment_id left join operations o on o.id = y.operation_id where g.subject_kind = 'hold_renewals' and y.id = g.subject_id))
           from gateway_refunds g where g.id = x.id)
         -- 9w-12r1 · El dinero del repartidor: la devolución de un tramo (quien pagó, el repartidor al que se le cobró, quien pidió el envío, quien lo lleva y
         -- quien pidió la devolución) y la reversión de un pago (el repartidor del pago). (Revisión de Sonnet de 9ffce28e) Quien pidió una devolución no elige
         -- cuál vale de la suya; igual en refunds (actor_id: quien la mandó). Las demás intenciones las crea el sistema (sin persona que las pida).
         when 'leg_charge_refunds' then (select array[c.payer_user::text, c.driver_user::text, sh.requested_by::text, d.user_id::text, z.created_by::text] from leg_charge_refunds z join leg_charges c on c.id = z.charge_id
             left join delivery_legs l on l.id = c.leg_id left join shipments sh on sh.operation_id = l.operation_id left join delivery_drivers d on d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent') where z.id = x.id)
         when 'driver_payout_reversals' then (select array[p.user_id::text] from driver_payout_reversals z join driver_payouts p on p.id = z.payout_id where z.id = x.id)
       end as u from x`, [L.map((x) => x.t), L.map((x) => x.id)]);
  for (const x of r.rows) out.set(x.k, (x.u ?? []).filter((v): v is string => !!v));
  return out;
}
export async function opcionesDeAlertas(L: { id: string; sujeto: string }[]): Promise<Map<string, Revisar>> {
  const out = new Map<string, Revisar>();
  const P = L.map((a) => ({ a: a.id, m: REF_REV.exec(a.sujeto) })).filter((x): x is { a: string; m: RegExpExecArray } => !!x.m);
  if (!P.length) return out;
  const R = (await db().query<{ a: string; t: T4; vivo: boolean; monto: number; pc: boolean; res: string | null; ids: string | null; cents: number | null; found: Guardado[] | null; n: number; tz: string | null; rev: boolean }>(
    `with s as (select * from unnest($1::text[], $2::text[], $3::bigint[]) as s(a, t, id))
     select s.a, s.t, coalesce(z.vivo, false) as vivo, coalesce(z.monto, 0) as monto, coalesce(z.pc, false) as pc, g.result as res, g.stripe_id as ids, g.amount_cents as cents,
            g.found, coalesce(g.found_n, 0)::int as n, ci.timezone as tz,
            exists (select 1 from gateway_reviews r where r.subject_kind = s.t and r.subject_id = s.id) as rev
       from s
       left join money_alerts al on al.id = s.a::bigint
       left join cities ci on ci.id = al.city_id
       left join lateral (
         select y.status = 'pending' as vivo, y.amount_cents as monto,
                exists (select 1 from subscription_charges w where w.business_id = y.business_id and w.period_start = y.period_start and w.status = 'done' and w.id <> y.id) as pc
           from subscription_charges y where s.t = 'subscription_charges' and y.id = s.id
         union all select y.status = 'pending', y.amount_cents, false from offsession_charges y where s.t = 'offsession_charges' and y.id = s.id
         union all select y.status = 'paying' and y.net_cents > 0, y.net_cents, false from event_settlements y where s.t = 'event_settlements' and y.id = s.id
         union all select y.status = 'pending', y.amount_cents, false from hold_renewals y where s.t = 'hold_renewals' and y.id = s.id
         union all select y.status = 'pending' and y.manual_at is null, y.amount_cents, false from refunds y where s.t = 'refunds' and y.id = s.id
         union all select y.status = 'pending' and y.manual_at is null, y.amount_cents, false from event_settlement_reversals y where s.t = 'event_settlement_reversals' and y.id = s.id
         union all select y.status = 'pending' and y.manual_at is null, y.amount_cents, false from gateway_refunds y where s.t = 'gateway_refunds' and y.id = s.id
         union all select y.status = 'pending' and y.manual_at is null, y.amount_cents, false from sponsorship_refunds y where s.t = 'sponsorship_refunds' and y.id = s.id
         union all select y.status = 'pending' and y.manual_at is null, y.amount_cents, false from leg_charge_refunds y where s.t = 'leg_charge_refunds' and y.id = s.id
         union all select y.status in ('pending', 'failed') and y.manual_at is null, y.amount_cents, false from driver_payout_reversals y where s.t = 'driver_payout_reversals' and y.id = s.id
       ) z on true
       -- La última consulta que CONTESTÓ (una que no contestó no cambia lo que hay que decidir).
       left join lateral (select x.result, x.stripe_id, x.amount_cents, x.found, x.found_n from gateway_checks x where x.subject_kind = s.t and x.subject_id = s.id and x.result <> 'sin_respuesta' order by x.at desc, x.id desc limit 1) g on true`,
    [P.map((x) => x.a), P.map((x) => x.m[1]!), P.map((x) => x.m[2]!)])).rows;
  for (const r of R) {
    if (!r.vivo || r.rev || !r.res) continue;
    // Con detalle (0205): cada hallado con su estado, su monto y cuándo se creó, el primero arriba.
    const det = Array.isArray(r.found) ? porCreacion(r.found.filter((h) => STRIPE_ID.test(h.id))) : null;
    // Sin detalle (una consulta anterior a 0205): «varios» guardó solo los ids (sin montos: se ofrecen y el servidor comprueba el monto al decidir); uno
    // solo, con su monto.
    const ids = (r.ids ?? "").split(",").filter((x) => STRIPE_ID.test(x));
    const H = det ?? (r.res === "varios" ? ids.map((x) => ({ id: x, estado: "hecho", centavos: r.monto })) : ids.map((x) => ({ id: x, estado: r.res === "hecho" || r.res === "monto_distinto" ? "hecho" : "en_curso", centavos: r.cents ?? 0 })));
    // Uno que sigue en curso se muestra (con su porqué) y no se puede elegir; lo demás se ofrece igual: la alerta sigue decidiéndose desde aquí (no se
    // marca «Resuelta» sin decidir) y, al decidir, el servidor vuelve a preguntar y espera si todavía hay algo en curso.
    const e = elegibles({ t: r.t, monto: r.monto, periodoCobrado: r.pc }, r.res, H.filter((h) => h.estado !== "en_curso"));
    if (!e.vale.length && !e.ninguno) continue;
    const hallados = H.map((h): OpcionRevision => {
      const vale = e.vale.includes(h.id);
      const por: PorQueNo | null = vale ? null : h.estado === "en_curso" ? "en_curso" : h.estado !== "hecho" ? "no_salio" : r.t === "subscription_charges" && r.pc ? "periodo_cobrado" : h.centavos !== r.monto ? "otro_monto" : null;
      return { id: h.id, centavos: det || r.res !== "varios" ? h.centavos : null, creado: det ? ((h as Guardado).creado ?? null) : null, vale, por };
    });
    out.set(r.a, { vale: e.vale, ninguno: e.ninguno, hallados, tz: r.tz, mas: det ? Math.max(0, r.n - det.length) : 0, devuelve: DEVUELVE(r.t) });
  }
  return out;
}
