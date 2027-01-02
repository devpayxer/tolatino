import "server-only";
import type { PoolClient } from "pg";
import { db, tx } from "./db";
import { HORAS_LLAVE_STRIPE as HORAS_LLAVE, rentaDeMasDicho, soltarSuelta, SUELTA_ESPERA_MIN, type ContextoSuelta, type Suelta } from "./cobros";
import { pasarela } from "./pagos/pasarela";
import { tarjetaParaCobrar } from "./tarjeta-viva";

/* 9t4 (21 nov) · Los cobros con la tarjeta guardada que To'Latino hace sin la persona delante: el plan del Hogar cada mes (lib/planes.ts), la renta al
   recoger, «un día más» y los días tarde (lib/rentas.ts), y la renovación sola de un patrocinio (lib/patrocinio.ts, lib/patrocinio-evento.ts). Una
   sola forma de hacerlo, la del cobro de Pro (lib/suscripcion.ts, 0199), en una tabla para los tres (offsession_charges, 0202):
   (1) anotarCobro: la INTENCIÓN en una transacción (la del que decide, si la hay): su llave, el monto, la comisión, la tarjeta y a qué corresponde, fijos.
       Si ese objeto ya tiene una en camino, se devuelve ESA (nunca dos en camino; la base lo impone); si ese propósito ya se cobró, la hecha (nunca dos
       cobros por lo mismo; la base lo impone).
   (2) terminarCobro: anota que se manda (sent_at) y llama a la pasarela con ESA llave. Nunca con una llave de más de HORAS_LLAVE (lo que Stripe recuerda
       una llave): pasado eso, la alerta offsession_stuck, una vez, y ningún cobro más.
   (3) El cierre, en otra transacción, una vez ('done' where status = 'pending') con lo que el flujo hace al cobrar.
   Sin respuesta de Stripe NO es un «no» del banco: la intención sigue en camino y el estado del plan, la renta o el patrocinio no cambia por eso; la
   persona lee «quedó en camino, no lo repitas» y el barrido (barrerCobrosFuera) la termina con la misma llave. Un «no» de verdad deja la intención
   rechazada (nada salió): el siguiente intento es otra intención con otra llave.
   9t5 (21 nov, 0203) · Pasadas HORAS_LLAVE ya no se manda con su llave, pero tampoco se queda 'pending' para siempre: el barrido (o «Preguntar a Stripe
   ahora» del Super Admin) le PREGUNTA a la pasarela por el dato buscable que se mandó al crear (gateway_ref → metadata tl_intencion) y el cierre lee lo
   que contestó (lib/consulta-pasarela.ts › veredicto): salió → se cierra hecha por este mismo cierre (marcarHecho + lo del flujo, una vez); el banco dijo
   que no → rechazada (el flujo hace lo de un «no»); no está en Stripe (y se mandó con el dato y pasó el margen) → rechazada «nunca llegó» (nada salió:
   el siguiente cobro del objeto puede salir; el flujo no lo cuenta como rechazo); en curso, varios o sin respuesta → sigue en camino con su alerta. */
export type TipoCobro = "plan" | "renta" | "patrocinio_negocio" | "patrocinio_evento" | "mesa" | "semana" | "catering" | "mesa_qr"; // mesa_qr: lo que paga cada quien desde el QR de la mesa (C-11b, lib/mesa-qr-cobro.ts) · mesa: la garantía de una reservación (C-11a, lib/mesa-garantia.ts) · semana: la comida de una semana (C-10, lib/semana-cobro.ts) · catering: el resto y la propina de un evento con comida (C-8a, lib/catering-cobro.ts)
type Bi = { es: string; en: string };
export type Intencion = {
  id: string; kind: TipoCobro; ref: string; para: string; op: string | null; negocio: string; ciudad: string | null; payer: string; monto: number; fee: number;
  destino: string | null; pm: string; idem: string; detalle: Record<string, unknown>; st: "pending" | "done" | "failed"; enviada: boolean; n: number; err: string | null;
  pi: string | null; hold: string | null; vieja: boolean; nueva: boolean; gref: string | null;
};
const SEL = `id::text, kind, ref_id as ref, purpose as para, operation_id::text as op, business_id as negocio, city_id as ciudad, payer_user_id::text as payer, amount_cents as monto,
             fee_cents as fee, destination as destino, pm, idem_key as idem, detail as detalle, status as st, sent_at is not null as enviada, attempts as n, last_error as err,
             stripe_pi as pi, hold_pi as hold, created_at <= now() - make_interval(hours => ${HORAS_LLAVE}) as vieja, gateway_ref as gref`;
/* Lo que la pasarela contesta SIN decir si cobró (las mismas de Pro): la intención sigue en camino. Cualquier otro código es un «no» de verdad. */
export const SIN_RESPUESTA = new Set(["red", "api_error", "error", "rate_limit", "rate_limit_error", "lock_timeout", "idempotency_key_in_use", "idempotency_error", "processing"]);
export const EN_CAMINO: Bi = { es: "Stripe no contestó. El cobro quedó en camino y se termina solo en unos minutos: no lo repitas.", en: "Stripe did not answer. The charge is on its way and finishes by itself in a few minutes: do not repeat it." };
export const VIEJO: Bi = { es: "Hay un cobro de hace más de un día sin respuesta de Stripe: el equipo de dinero lo revisa. No lo repitas.", en: "There is a charge from over a day ago with no answer from Stripe: the money team reviews it. Do not repeat it." };
export const YA_RECHAZADO: Bi = { es: "Tu banco ya rechazó este cobro. Prueba con otra tarjeta.", en: "Your bank already declined this charge. Try another card." };
export const NO_LLEGO: Bi = { es: "Ese cobro nunca llegó a Stripe: no se cobró nada. Vuelve a intentarlo.", en: "That charge never reached Stripe: nothing was charged. Try again." };
export const DEVUELTO: Bi = { es: "Ese cobro salió de más en Stripe y se devuelve: no quedó nada cobrado. Vuelve a intentarlo.", en: "That charge went through more than once at Stripe and is being refunded: nothing stays charged. Try again." };
import { usd as money } from "./dinero-comun";
import { qAcceso } from "@/lib/acceso-db";
const QUE: Record<TipoCobro, Bi> = {
  plan: { es: "el plan", en: "the plan" }, renta: { es: "la renta", en: "the rental" },
  patrocinio_negocio: { es: "la renovación del patrocinio", en: "the sponsorship renewal" }, patrocinio_evento: { es: "la renovación del patrocinio del evento", en: "the event sponsorship renewal" },
  mesa: { es: "la garantía de una mesa", en: "a table guarantee" },
  semana: { es: "la comida de una semana", en: "a week of meals" },
  catering: { es: "un evento con comida", en: "a food event" },
  mesa_qr: { es: "una cuenta de mesa", en: "a table check" },
};

export type Anotar = {
  kind: TipoCobro; ref: string; para: string; op?: string | null; negocio: string; ciudad?: string | null; payer: string; monto: number; fee: number; destino: string | null; pm: string;
  /* La llave de Stripe de la k-ésima intención de este propósito (k = las que ya hubo: tras un «no» del banco, la siguiente es otra llave). */
  idem: (k: number) => string; detalle?: Record<string, unknown>;
};
/* Paso 1. Con el candado de los cobros de ese objeto: dos a la vez no anotan dos. `c`: la transacción del que decide (la intención entra con su decisión
   y su auditoría); sin ella, una propia. alGuardar (la auditoría de quien decide) solo con una intención nueva. */
export async function anotarCobro(x: Anotar, c?: PoolClient | null, alGuardar?: (c: PoolClient) => Promise<unknown>): Promise<Intencion> {
  const en = async (k: PoolClient): Promise<Intencion> => {
    await k.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:' || $1 || ':' || $2))`, [x.kind, x.ref]);
    const ya = (await k.query<Omit<Intencion, "nueva">>(`select ${SEL} from offsession_charges where kind = $1 and ref_id = $2 and (status = 'pending' or (status = 'done' and purpose = $3))
                                                         order by (status = 'pending') desc, id desc limit 1`, [x.kind, x.ref, x.para])).rows[0];
    if (ya) return { ...ya, nueva: false };
    const n = Number((await k.query<{ n: number }>(`select count(*)::int as n from offsession_charges where kind = $1 and ref_id = $2 and purpose = $3`, [x.kind, x.ref, x.para])).rows[0]!.n);
    // 29 nov (revisión de 21392bd, LAUNCH 9q «dos detalles del "cambia la tarjeta"») · La de una renta va con la tarjeta que la renta tiene AHORA, leída bajo
    // este candado (el cambio de tarjeta del cliente toma el mismo: rentas › rentaCliente): nunca una que el cliente ya cambió (quien llama la leyó antes y
    // sin candado; reanotar copia la de la intención vieja).
    // 29 nov (LAUNCH 9q, revisión de 0243) · La del plan del Hogar, igual: con la tarjeta que el plan tiene AHORA, leída bajo este candado (el cambio de tarjeta
    // del cliente toma el mismo: planes › planCliente › tarjeta). cobrarPeriodo la leyó antes y sin candado.
    const pm = x.kind === "renta" ? (await k.query<{ pm: string | null }>(`select payment_method as pm from rentals where id = $1::bigint`, [x.ref])).rows[0]?.pm ?? x.pm
      : x.kind === "plan" ? (await k.query<{ pm: string | null }>(`select payment_method as pm from plan_subscriptions where id = $1::bigint`, [x.ref])).rows[0]?.pm ?? x.pm : x.pm;
    const a = (await k.query<Omit<Intencion, "nueva">>(
      `insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail)
       values ($1, $2, $3, $4::bigint, $5, coalesce($6, (select city_id from businesses where id = $5)), $7::uuid, $8, $9, $10, $11, $12, $13::jsonb) returning ${SEL}`,
      [x.kind, x.ref, x.para, x.op ?? null, x.negocio, x.ciudad ?? null, x.payer, x.monto, Math.min(x.fee, x.monto), x.destino, pm, x.idem(n), JSON.stringify(x.detalle ?? {})])).rows[0]!;
    await alGuardar?.(k);
    return { ...a, nueva: true };
  };
  return c ? en(c) : tx(en);
}
/* La intención en camino de un objeto (para quien decide si la sigue o la suelta). */
export async function enCamino(kind: TipoCobro, ref: string): Promise<Intencion | null> {
  const a = (await db().query<Omit<Intencion, "nueva">>(`select ${SEL} from offsession_charges where kind = $1 and ref_id = $2 and status = 'pending'`, [kind, ref])).rows[0];
  return a ? { ...a, nueva: false } : null;
}
export async function intencion(id: string): Promise<Intencion | null> {
  const a = (await db().query<Omit<Intencion, "nueva">>(`select ${SEL} from offsession_charges where id = $1::bigint`, [id])).rows[0];
  return a ? { ...a, nueva: false } : null;
}
/* Una intención que nunca se mandó y ya no aplica (el patrocinio terminó, no quedaba puesto, el depósito no se pudo retener) se suelta: nada salió.
   Si ya se mandó, no: Stripe pudo cobrarla (la termina terminarCobro o, pasado el día, la alerta).
   28 nov (LAUNCH 9q, 0232) · tarjeta: es un «no» del banco al recoger una renta (el depósito que no se retuvo o que el cliente no confirmó): lo que se debe
   (card_ask 'owed': rentas › falloRecoger, «cambia la tarjeta») entra en la MISMA sentencia que la rechaza; si el proceso se corta después, lo aplica el
   barrido (rentas › pedirTarjeta, una vez). */
export async function soltarSinMandar(id: string, porque: string, tarjeta = false): Promise<boolean> {
  return !!(await db().query(`update offsession_charges set status = 'failed', last_error = left($2, 120), card_ask = case when $3::boolean then 'owed' end where id = $1::bigint and status = 'pending' and sent_at is null`, [id, porque, tarjeta])).rowCount;
}
/* Un intento que no llegó a la pasarela del cobro (el depósito de la renta no contestó): queda anotado, la intención sigue en camino. */
export async function anotarIntento(id: string, codigo: string) {
  await db().query(`update offsession_charges set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending'`, [id, codigo]);
}
export async function anotarRetencion(id: string, holdPi: string) {
  await db().query(`update offsession_charges set hold_pi = $2 where id = $1::bigint and status = 'pending' and hold_pi is null`, [id, holdPi]);
}
/* El cierre (paso 3) dentro de la transacción del flujo: 'done' una vez. false = otro (otra pestaña, el barrido) ya lo cerró: no se aplica nada.
   9t5 · Si el PaymentIntent es el que encontró la consulta a la pasarela, la auditoría lo dice (origen «consulta a la pasarela») en ESTA transacción. */
export async function marcarHecho(c: PoolClient, id: string, pi: string): Promise<boolean> {
  const u = (await c.query<{ ciudad: string | null }>(`update offsession_charges set status = 'done', stripe_pi = $2, last_error = null where id = $1::bigint and status = 'pending' returning city_id as ciudad`, [id, pi])).rows[0];
  if (!u) return false;
  if ((await c.query(`select 1 from gateway_checks where subject_kind = 'offsession_charges' and subject_id = $1::bigint and result = 'hecho' and stripe_id = $2 limit 1`, [id, pi])).rowCount)
    await (await import("./consulta-pasarela")).auditarCierre(c, "offsession_charges", id, u.ciudad, { estado: "hecho", pi });
  return true;
}

/* noLlego (9t5): la consulta dijo que ese cobro nunca llegó a Stripe; la intención quedó rechazada sin que el banco dijera que no: el flujo no lo cuenta
   como rechazo (como enCamino) y el siguiente cobro del objeto es otra intención con otra llave. */
/* 9t6 · devuelto: el equipo decidió que ninguno de los cobros que halló Stripe vale y se devuelven (gateway_review): para el flujo es como «nunca llegó». */
/* 28 nov (LAUNCH 9q) · verificar: el banco pidió autenticar el cobro y la verificación quedó a nombre de quien paga (terminarCobro con `verif`): NO es un «no»
   (la intención sigue en camino, ya mandada, hasta que se confirme o venza: quien llama la cierra con cerrarConfirmado o rechazarSinCobro). */
export type Cobrado = { ok: true; pi: string; marca: string | null; l4: string | null; ya?: true }
  | { ok: false; enCamino: true; msg: Bi; noLlego?: true; devuelto?: true } | { ok: false; enCamino?: undefined; codigo: string; msg: Bi; pi?: string; verificar?: import("./pagos/pasarela").Verificar };
/* 28 nov (LAUNCH 9q) · De quién es la verificación si el banco pide autenticar el cobro (el de la renta al recogerla): quien paga, la operación y la base
   de la verificación. Sin esto, el banco que pide autenticar es un «no» (hoy, solo la renovación sola de un patrocinio).
   29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · También «un día más» y los días tarde (kind 'renta' con `que`) y el mes del plan del
   Hogar (kind 'plan'); `minutos`: cuánto vive la verificación cuando quien paga no está delante (VERIFICAR_FUERA_MIN; sin él, verificacion_min).
   29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · Y la renovación sola de un patrocinio (kind 'patrocinio', sin operación: el cobro es
   directo a To'Latino, pasarela.cobrarDirecto con quien pagó el patrocinio). Ya no queda un cobro fuera de sesión que cuente el banco que pide autenticar
   como un «no». */
export type VerifCobro = { usuario: import("./pagos/pasarela").Quien; op?: string; base: string; kind?: "renta" | "plan" | "patrocinio"; que?: "dia" | "tarde" | "plan" | "patrocinio"; minutos?: number };
/* 28 nov (LAUNCH 9q, 0232) · Un «no» del banco a ESTA intención pide cambiar la tarjeta (rentas › falloRecoger): el cobro de una renta al recogerla. Si la
   renta ya no lo esperaba (salió, se canceló, hubo otro cobro después), pedirTarjeta lo deja «skipped» sin tocarla. */
const pideTarjeta = (a: Intencion) => a.kind === "renta" && a.detalle.que === "recoger";
/* 29 nov (LAUNCH 9q «La misma clase del corte (1) en el plan del Hogar», 0249) · Lo que un «no» deja en su flujo se debe desde el rechazo: fail_step 'owed'
   entra en la MISMA sentencia que rechaza la intención (terminarCobro, rechazarSinCobro, terminarVieja «consulta_fallido») y lo aplica UNA vez quien lo toma
   (planes › falloPlan: el fallo, el reintento o la pausa, su renglón y su aviso; rentas › falloRenta: los días tarde «sin cobrar, se arregla en el local»
   con su renglón y sus avisos, y el renglón de «un día más»), en la transacción de lo que hace el flujo. Quien la rechazó lo aplica justo después; si el
   proceso se corta en medio, el plan lo aplica antes de anotar otra intención (planes › cobrarPeriodo) y barrerCobrosFuera, pasada la gracia, lo de todos.
   Antes iban en dos pasos sin transacción común: cortado en medio, el plan anotaba OTRA intención para el mismo mes y la cobraba en el acto, sin contar el
   fallo ni avisar, y los días tarde perdían su renglón y sus avisos. La renta al recogerla va por card_ask (0232) y la renovación de un patrocinio termina
   con su motivo (patrocinio › renovRechazada). Lo que nunca llegó a Stripe, lo devuelto y lo soltado sin mandar no son un «no»: no deben nada. La base
   impone el mismo criterio (offsession_charges_fallo). Guardián falloUnaVez; al revés alrevesFalloUnaVez; din9t4 (11). */
const DEBE_FALLO_SQL = `(kind = 'plan' or (kind = 'renta' and detail->>'que' in ('tarde', 'dia')))`;
/* Las intenciones de un objeto cuyo «no» su flujo todavía no aplicó (la más vieja primero). Por la llave de las intenciones del objeto. */
export async function fallosDebidos(kind: TipoCobro, ref: string): Promise<string[]> {
  return (await db().query<{ id: string }>(`select id::text from offsession_charges where kind = $1 and ref_id = $2 and fail_step = 'owed' order by offsession_charges.id`, [kind, ref])).rows.map((x) => x.id);
}
/* 2 ene · ¿Este objeto tiene un cobro sin terminar: en camino, o con su «no» sin aplicar? Se mira con el objeto ya tomado, justo antes de anotar otro. En una sola consulta: si fueran dos, el que pasa de
   «en camino» a «no» entre una y otra no saldría en ninguna. */
export async function sinTerminar(c: PoolClient, kind: TipoCobro, ref: string): Promise<boolean> {
  return !!(await c.query(`select 1 from offsession_charges where kind = $1 and ref_id = $2 and (status = 'pending' or fail_step = 'owed') limit 1`, [kind, ref])).rowCount;
}
/* Dentro de la transacción del flujo: la intención con su «no» por aplicar, tomada (for update: quien llega segundo espera y ya no la ve). null = ya se
   aplicó o se saltó (otro llegó antes), o no debe nada. */
export async function tomarFallo(c: PoolClient, id: string): Promise<Intencion | null> {
  const a = (await c.query<Omit<Intencion, "nueva">>(`select ${SEL} from offsession_charges where id = $1::bigint and fail_step = 'owed' for update`, [id])).rows[0];
  return a ? { ...a, nueva: false } : null;
}
/* Y su cierre, en la MISMA transacción que lo que hizo el flujo (done) o sin hacer nada (skipped: lo que pagaba ya no lo esperaba). Una vez. */
export async function cerrarFallo(c: PoolClient, id: string, aplicado: boolean): Promise<void> {
  await c.query(`update offsession_charges set fail_step = $2 where id = $1::bigint and fail_step = 'owed'`, [id, aplicado ? "done" : "skipped"]);
}
/* 29 nov (revisión de Fable de 7e9b28f, 0251) · Los avisos de lo que un «no» dejó aplicado salen DESPUÉS de la transacción que lo decide (con el objeto tomado),
   nunca antes con lo leído sin candado: antes, si el cliente cambiaba la tarjeta, pausaba o cancelaba entre el aviso y la transacción, la transacción no
   contaba nada y el aviso ya había prometido un reintento o una pausa. aplicarFallo, dentro de la transacción del flujo: lo aplicado con sus avisos
   anotados (fail_step 'applied' y fail_notice, tal cual se mandan, cada uno con su llave unaVez); sin avisos, 'done'. avisarFallo, después: los manda y
   deja 'done'. Si el proceso se corta entre confirmar y avisar, barrerCobrosFuera la toma pasada la gracia (sigue 'applied') y los manda una vez (la llave
   no deja salir dos veces el que ya salió). Uno que no queda se reintenta en su turno (abajo); pasadas AVISO_FALLO_HORAS, la alerta notice_stuck fallo:<id>
   y 'done'. Guardián falloUnaVez. */
export type AvisoDebido = ({ a: "u"; v: Record<string, string | number | Bi> } | { a: "b"; v: import("./aviso-dinero").VarsNegocio }) & { quien: string; tpl: string; href?: string; ref?: [string, string]; unaVez: string };
export const AVISO_FALLO_HORAS = 24;
/* 29 nov (LAUNCH 9q «0249: lo que queda» (1), 0253) · El aviso que no queda ya no se reintenta en cada vuelta del barrido (cada minuto durante
   AVISO_FALLO_HORAS: ~1 440 intentos a la misma persona). Como el «cambia la tarjeta» de la 0236 (TARJETA_ESPERA_MIN) y el aviso de una verificación de la
   0247 (AVISO_VERIF_ESPERA_MIN): cada intento que no quedó se cuenta (fail_notice_tries; plan_subscriptions.notice_tries en los avisos de la espera del plan),
   una vez por intento (solo si nadie lo contó desde que se leyó), y en la MISMA sentencia queda su próximo turno (fail_notice_next_at / notice_next_at): la
   n.º <intentos> de esta lista desde ahora (1, 5, 15 y 30 minutos, y después cada 30), nunca más allá de AVISO_FALLO_HORAS desde que se aplicó (ese último
   turno es el de la alerta: sale a la misma hora que antes). Fuera de su turno no se manda nada, lo llame quien lo llame (el barrido, el flujo que llega
   tarde, abrir el plan). La base solo deja contar de uno en uno, con su turno, mientras hay avisos debidos (0253). Ojo (revisión de Fable de d842360):
   en un «no» aplicado ('applied') el barrido además espera 10 min desde que se aplicó (fail_step_at, para no pisar al flujo que todavía avisa), así
   que ahí el primer reintento sale a los 10 min y los turnos de 1 y 5 no se notan; en los avisos de la espera del plan (avisosPlan por TOCA_PLAN)
   valen desde el primero. */
export const AVISO_FALLO_ESPERA_MIN = [1, 5, 15, 30];
/* Los minutos hasta el siguiente intento cuando el intento n.º n + 1 no quedó (n: los que ya se contaron). Pasada la lista, el último. */
export const esperaAviso = (n: number) => AVISO_FALLO_ESPERA_MIN[Math.min(Math.max(0, n), AVISO_FALLO_ESPERA_MIN.length - 1)]!;
/* ¿Le toca? Nunca intentado (o con avisos nuevos), o pasado su turno. El barrido lo mira en su selección y avisarFallo antes de mandar. */
const FALLO_TURNO_SQL = `(fail_notice_next_at is null or fail_notice_next_at <= now())`;
export async function aplicarFallo(c: PoolClient, id: string, avisos: AvisoDebido[]): Promise<void> {
  if (!avisos.length) { await cerrarFallo(c, id, true); return; }
  await c.query(`update offsession_charges set fail_step = 'applied', fail_notice = $2::jsonb where id = $1::bigint and fail_step = 'owed'`, [id, JSON.stringify(avisos)]);
}
/* Cada aviso con su llave unaVez: true si todos quedaron (o la persona ya los tenía). */
export async function mandarAvisos(L: AvisoDebido[]): Promise<boolean> {
  const av = await import("./avisos");
  let ok = true;
  for (const n of L) {
    const o = { href: n.href, ref: n.ref, unaVez: n.unaVez };
    const r = n.a === "u" ? await av.avisar(n.quien, n.tpl, n.v, o) : await av.avisarNegocio(n.quien, n.tpl, n.v, o);
    if (r === false) ok = false;
  }
  return ok;
}
export async function avisarFallo(id: string): Promise<boolean> {
  const x = (await db().query<{ avisos: AvisoDebido[]; n: number; viejo: boolean; monto: number; negocio: string | null; ciudad: string | null }>(
    `select fail_notice as avisos, fail_notice_tries::int as n, fail_step_at < now() - make_interval(hours => $2::int) as viejo, amount_cents as monto, business_id as negocio, city_id as ciudad
       from offsession_charges where id = $1::bigint and fail_step = 'applied' and ${FALLO_TURNO_SQL}`, [id, AVISO_FALLO_HORAS])).rows[0];
  if (!x) return false;
  const ok = await mandarAvisos(x.avisos ?? []);
  // 0253 · Este intento no quedó: se cuenta (una vez: solo si nadie lo contó desde que se leyó) con su próximo turno, y nada más hasta entonces.
  if (!ok && !x.viejo) {
    await db().query(`update offsession_charges set fail_notice_tries = fail_notice_tries + 1,
                             fail_notice_next_at = least(now() + make_interval(mins => $3::int), fail_step_at + make_interval(hours => $4::int))
                       where id = $1::bigint and fail_step = 'applied' and fail_notice_tries = $2::int`, [id, x.n, esperaAviso(x.n), AVISO_FALLO_HORAS]);
    return false;
  }
  if (!ok) await (await import("./dinero-alertas")).alertar("notice_stuck", `fallo:${id}`, { monto: x.monto, negocio: x.negocio, ciudad: x.ciudad, detalle: {
    es: `Un cobro de ${money(x.monto)} que no pasó (${x.avisos.map((n) => n.tpl).join(", ")}): su aviso no le llegó a quien lo esperaba después de ${AVISO_FALLO_HORAS} h de reintentos y el barrido ya no lo manda. Díselo tú.`,
    en: `A ${money(x.monto)} charge that did not go through (${x.avisos.map((n) => n.tpl).join(", ")}): its notice did not reach the person after ${AVISO_FALLO_HORAS} h of retries and the sweep no longer sends it. Tell them yourself.` } });
  await db().query(`update offsession_charges set fail_step = 'done' where id = $1::bigint and fail_step = 'applied'`, [id]);
  return ok;
}
/* Pasos 2 y 3 (también desde el barrido). `cerrar`: lo que el flujo hace con el cobro hecho, en la MISMA transacción que lo marca 'done' (una vez); sin
   él, quien llama cierra en su propia transacción con marcarHecho. */
export async function terminarCobro(a: Intencion, cerrar?: (c: PoolClient, r: { pi: string; marca: string | null; l4: string | null }) => Promise<unknown>, o: { verif?: VerifCobro } = {}): Promise<Cobrado> {
  if (a.st === "done") return { ok: true, pi: a.pi ?? "", marca: null, l4: null, ya: true };
  if (a.st === "failed") return { ok: false, codigo: "ya_rechazado", msg: YA_RECHAZADO };
  // 9t5 · Pasadas HORAS_LLAVE nunca va a la pasarela con su llave: se cierra con lo que contestó la consulta (o sigue en camino con su alerta).
  if (a.vieja) return terminarVieja(a, cerrar);
  // 23 dic (TAR-1) · La primera vez que sale, la tarjeta sigue guardada; si no, es un «no» como el del banco (la conducta de cada flujo). Va
  // ANTES de anotar que se manda: si esta pregunta se cae, la intención no queda como mandada sin haber salido.
  const viva = a.enviada ? { ok: true as const } : await tarjetaParaCobrar(a.payer, a.pm);
  // Se anota que se manda ANTES de la llamada (en su propia sentencia): si el proceso muere después, nadie la suelta como «nunca mandada». 9t5 · Con el dato
  // buscable (gateway_ref) en la MISMA sentencia, solo la primera vez: un reintento de una intención que salió sin él va sin él (la misma llave con otros
  // parámetros, Stripe la rechaza), y esa nunca se da por «no llegó».
  const m = (await db().query<{ gref: string | null }>(`update offsession_charges set gateway_ref = case when sent_at is null then 'offsession_charges:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()) where id = $1::bigint and status = 'pending' returning gateway_ref as gref`, [a.id])).rows[0];
  if (!m) {
    const b = await intencion(a.id);
    return b?.st === "done" ? { ok: true, pi: b.pi ?? "", marca: null, l4: null, ya: true } : { ok: false, codigo: "ya_rechazado", msg: YA_RECHAZADO };
  }
  const cliente = await pasarela.cliente(a.payer, a.pm).catch(() => null);
  const meta = { ...((a.detalle.meta as Record<string, string> | undefined) ?? {}), cobro: a.id, ...(m.gref ? { tl_intencion: m.gref } : {}) };
  type R = { ok: true; id: string; marca?: string | null; ultimos4?: string | null } | { ok: false; codigo: string; mensaje: Bi; pi?: string; verificar?: import("./pagos/pasarela").Verificar };
  const caida = { ok: false as const, codigo: "error", mensaje: EN_CAMINO };
  // 29 nov (0247) · La renovación sola de un patrocinio (cobro directo, sin destino) también ofrece verificar: con quien la paga y su base («-cobro»).
  const vk = o.verif?.kind ?? "renta";
  const r: R = !viva.ok ? viva : a.destino
    ? await pasarela.cobrarFuera({ centavos: a.monto, comision: a.fee, destino: a.destino, pm: a.pm, cliente, idem: a.idem, meta,
        ...(o.verif && vk !== "patrocinio" ? { usuario: o.verif.usuario, verif: { kind: vk, op: o.verif.op!, base: o.verif.base, que: o.verif.que, minutos: o.verif.minutos } } : {}) }).catch(() => caida)
    : await pasarela.cobrarDirecto({ centavos: a.monto, pm: a.pm, cliente, idem: a.idem, meta,
        ...(o.verif && vk === "patrocinio" ? { usuario: o.verif.usuario, verif: { kind: vk, base: o.verif.base, que: o.verif.que, minutos: o.verif.minutos } } : {}) }).catch(() => caida);
  if (!r.ok) {
    const codigo = String(r.codigo ?? "error").slice(0, 60);
    if (SIN_RESPUESTA.has(codigo)) {
      await db().query(`update offsession_charges set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending'`, [a.id, codigo]);
      return { ok: false, enCamino: true, msg: EN_CAMINO };
    }
    // 28 nov (LAUNCH 9q) · El banco pide autenticar y la verificación quedó a nombre de quien paga: no es un «no». La intención sigue en camino (ya mandada)
    // con su intento anotado; nadie vuelve a la pasarela con esta llave (Stripe contestaría lo mismo): quien llama la cierra al confirmarse o vencer.
    if ("verificar" in r && r.verificar && r.pi) {
      await db().query(`update offsession_charges set attempts = least(10000, attempts + 1), last_error = 'authentication_required' where id = $1::bigint and status = 'pending'`, [a.id]);
      return { ok: false, codigo, msg: r.mensaje, pi: r.pi, verificar: r.verificar };
    }
    // Un «no» de verdad (también el banco que pide 3-D Secure fuera de sesión sin una verificación a nombre de quien paga: no se cobró): nada salió; la
    // intención queda rechazada. 28 nov (LAUNCH 9q, 0232) · Si es el cobro de una renta al recogerla, con lo que se debe (card_ask 'owed', pideTarjeta) en
    // la MISMA sentencia: «cambia la tarjeta» lo aplica quien llama (rentas › falloRecoger) o, si el proceso se corta, el barrido; una vez.
    // 29 nov (0249) · Y lo que el «no» deja en su flujo (fail_step 'owed', DEBE_FALLO_SQL), en la misma sentencia.
    const u = await db().query(`update offsession_charges set status = 'failed', attempts = least(10000, attempts + 1), last_error = left($2, 120), card_ask = case when $3::boolean then 'owed' end,
                                       fail_step = case when ${DEBE_FALLO_SQL} then 'owed' end where id = $1::bigint and status = 'pending'`, [a.id, codigo, pideTarjeta(a)]);
    // 28 nov (LAUNCH 9q «Rentas 3-D Secure: dos detalles» (C)) · El banco pidió autenticar un cobro que no ofrece verificar (29 nov: ningún flujo de hoy; el
    // plan del Hogar, «Un día más», los días tarde y, desde 0247, la renovación sola de un patrocinio ofrecen verificar; queda para un cobro sin quien paga o
    // cuya verificación no se pudo anotar): es un «no», pero su intento quedaba abierto en Stripe esperando una confirmación que nadie puede dar. Se suelta
    // aquí, por cobros › soltarSuelta (si Stripe no lo suelta, el equipo de dinero tiene su alerta), UNA vez: solo quien lo marcó rechazado.
    if (u.rowCount && codigo === "authentication_required" && r.pi) await soltarSuelta(r.pi, { que: { es: `Cobro ${a.idem} (${QUE[a.kind].es}): el banco pidió autenticarlo fuera de sesión y nadie lo puede confirmar`,
      en: `Charge ${a.idem} (${QUE[a.kind].en}): the bank asked to authenticate it off-session and nobody can confirm it` }, monto: a.monto, persona: a.payer, negocio: a.negocio, ciudad: a.ciudad });
    return { ok: false, codigo, msg: r.mensaje, ...(r.pi ? { pi: r.pi } : {}) };
  }
  return cerrarHecho(a, { pi: r.id, marca: r.marca ?? null, l4: r.ultimos4 ?? null }, cerrar);
}
type Cerrar = (c: PoolClient, r: { pi: string; marca: string | null; l4: string | null }) => Promise<unknown>;
/* 28 nov (LAUNCH 9q) · El cobro que el banco pidió autenticar y quien paga confirmó (Stripe dice cobrado: se mira, nunca se supone): se cierra por el MISMO
   cierre que un cobro contestado ('done' una vez, con lo del flujo en su transacción). Quien llega segundo (la hoja, el webhook, el barrido) lee `ya`. */
export const cerrarConfirmado = (a: Intencion, hecho: { pi: string; marca: string | null; l4: string | null }, cerrar: Cerrar) => cerrarHecho(a, hecho, cerrar);
/* 28 nov (LAUNCH 9q) · El cobro que el banco pidió autenticar y nadie confirmó: su intento ya se canceló en Stripe (nada salió ni puede salir). La intención,
   ya mandada, queda rechazada UNA vez: true solo para quien la cierra (y suelta lo que se retuvo para ella); el siguiente intento es otra llave.
   28 nov (LAUNCH 9q, 0232) · tarjeta: el cliente no confirmó el cobro de la renta al recogerla: lo que se debe (card_ask 'owed': rentas › falloRecoger) entra
   en la MISMA sentencia que la rechaza (si el proceso se corta después, lo aplica el barrido, una vez). */
export async function rechazarSinCobro(id: string, porque: string, tarjeta = false): Promise<boolean> {
  return !!(await db().query(`update offsession_charges set status = 'failed', last_error = left($2, 120), card_ask = case when $3::boolean then 'owed' end,
                                     fail_step = case when ${DEBE_FALLO_SQL} then 'owed' end where id = $1::bigint and status = 'pending'`, [id, porque, tarjeta])).rowCount;
}
/* 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · Lo que el cobro de la renta al recogerla ya hacía con la verificación de su cobro
   (rentas, 28 nov), aquí para todos los cobros fuera de sesión que la ofrecen: la renta al recoger, «un día más», los días tarde y el mes del plan del
   Hogar. Cada flujo, antes de volver a la pasarela con la llave de su intención, lee ESA verificación (verifCobro) y lo que dice Stripe (cobroDelBanco):
   Stripe contestaría lo mismo con la misma llave aunque quien paga ya la hubiera confirmado.
   VERIFICAR_FUERA_MIN · Cuánto vive la verificación cuando quien paga no está delante y se le manda el aviso con el enlace (los días tarde, el plan del
   Hogar): horas, no los minutos de verificacion_min (hecha para quien está en la tienda o en la app). Menos que HORAS_LLAVE: una intención en camino de
   más de HORAS_LLAVE va a la consulta a la pasarela y alerta al equipo (offsession_stuck) como si Stripe no contestara; la verificación vence antes y el
   flujo la cierra con lo que dice Stripe. Guardián tresDSecureEnTodos. */
export const VERIFICAR_FUERA_MIN = 12 * 60;
/* 29 nov (LAUNCH 9q «Cobros fuera de sesión 0243: lo que dejó la revisión de Fable» (1), escala) · MIRAR_BANCO_MIN · Cada cuánto le preguntan los barridos a
   Stripe por una verificación de quien no está (las de VERIFICAR_FUERA_MIN: los días tarde y el mes del plan del Hogar) mientras sigue pendiente y viva. Antes,
   en cada vuelta de cada barrido (barrerCobrosFuera y, el plan, también barrerPlanes): ~720 consultas por verificación de días tarde y el doble por una de
   plan, en serie, y unos cientos esperando atrasaban la vuelta. Ahora una vez cada MIRAR_BANCO_MIN (como consulta-pasarela › CADA_MIN): la marca es
   payment_actions.stripe_checked_at (0245; sin ella, cuando nació). Lo que confirma o vence al instante no pasa por aquí: la hoja (confirmarVerificacion) y el
   webhook payment_intent.succeeded la pasan a verificada antes de seguir el flujo, y vencerVerificaciones la toma al vencer (ya no está viva). Las de la renta
   al recogerla y «un día más» (minutos, con quien paga delante) se siguen mirando en cada vuelta. Guardián tresDSecureEnTodos; medida:
   scripts/carga/verificaciones-barrido.mjs. */
export const MIRAR_BANCO_MIN = 15;
/* Cuántas de esas miradas hace barrerCobrosFuera por vuelta, como mucho (dos tandas de 50; las que llevan más sin mirar primero): muchas verificaciones que
   nacen en el mismo minuto (el día de cobro de los planes) no alargan una sola vuelta, se reparten en las siguientes. La hoja, el webhook y el vencimiento
   no cuentan aquí. */
export const MIRAR_BANCO_TANDAS = 2;
/* ESPERA_LARGA_SQL · Las intenciones cuya verificación es de quien no está (se miran espaciadas): el mes del plan y los días tarde de una renta, sobre la
   intención `c`, para lo que eligen los barridos. En los flujos, quien pide espaciar es el mismo: terminarCobroPlan y los días tarde de rentas.
   29 nov (0247) · También la renovación sola de un patrocinio (de negocio o de evento): la pide espaciar patrocinio › cobrar. */
const ESPERA_LARGA_SQL = `(c.kind = 'plan' or (c.kind = 'renta' and c.detail->>'que' = 'tarde') or c.kind in ('patrocinio_negocio', 'patrocinio_evento'))`;
/* 29 nov (LAUNCH 9q «Cobros 0245: lo que dejó la revisión de Fable» (2)) · AVISADA_SQL · ¿Ya salió el aviso con el enlace de la verificación viva `v.pi` de la
   intención `c`? Su marca: el evento verify_requested en la operación (el plan, los días tarde) o, en la renovación de un patrocinio (sin operación), la de
   notif_once «pat_verifica:<pi>» (verificacionNueva las pone después del aviso). Sin ella, el proceso se cortó entre crear la verificación y mandar el aviso:
   barrerCobrosFuera la toma en la siguiente vuelta, sin esperar MIRAR_BANCO_MIN. */
const AVISADA_SQL = `(case when c.kind in ('patrocinio_negocio', 'patrocinio_evento') then exists (select 1 from notif_once o where o.key = 'pat_verifica:' || v.pi)
                          else exists (select 1 from operation_events e where e.operation_id = c.operation_id and e.kind = 'verify_requested' and e.note->>'pi' = v.pi) end)`;
/* mirada: un barrido le preguntó a Stripe hace menos de MIRAR_BANCO_MIN (o nació hace menos) y seguía esperando al banco. */
export type VerifC = { pi: string; st: string; viva: boolean; vence: string; ultimo: boolean; mirada: boolean };
/* La verificación del cobro de ESTA intención (base: su llave + «-cobro»; el cobro va siempre con la llave de la intención, así que hay una sola).
   ultimo: venció hace más de la gracia de soltarSuelta (su alerta, si Stripe no cancela el intento). */
export const verifCobro = async (idem: string): Promise<VerifC | null> => (await db().query<VerifC>(
  `select pi, status as st, expires_at > now() as viva, to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence, expires_at < now() - make_interval(mins => $2::int) as ultimo,
          coalesce(stripe_checked_at, created_at) > now() - make_interval(mins => $3::int) as mirada
     from payment_actions where base_idem = $1::text and kind in ('renta', 'plan', 'patrocinio') order by created_at desc limit 1`, [`${idem}-cobro`, SUELTA_ESPERA_MIN, MIRAR_BANCO_MIN])).rows[0] ?? null;
/* 29 nov (LAUNCH 9q, revisión de 0243 (3)) · ¿La intención tiene una verificación del banco viva (pendiente y sin vencer: la de su cobro, «-cobro», o la de su
   depósito, «-dep»)? Mientras la tiene, quien paga puede confirmarla y ningún camino vuelve a la pasarela con su llave (cada flujo lee ESA verificación
   antes): no es «Stripe no contesta» aunque la intención pase de HORAS_LLAVE (una verificación de 12 h que nace tarde vive más allá de las 23 h de su
   intención). La consulta a la pasarela no la toma y nadie abre offsession_stuck por ella; al vencer, vencerVerificaciones la cierra por su flujo. */
const VERIF_VIVA_SQL = `exists (select 1 from payment_actions pa where pa.base_idem in (c.idem_key || '-cobro', c.idem_key || '-dep') and pa.status = 'pendiente' and pa.expires_at > now())`;
const verifViva = async (id: string): Promise<boolean> => !!(await db().query(`select 1 from offsession_charges c where c.id = $1::bigint and ${VERIF_VIVA_SQL}`, [id])).rowCount;
/* Qué pasó con el cobro que el banco pidió autenticar, MIRADO en Stripe (nunca supuesto por la verificación ni la pantalla): «hecho» (quien paga lo confirmó,
   en la hoja, fuera de ella o a última hora: Stripe lo cobró) · «espera» (su verificación sigue viva y el intento espera al banco; real:
   requires_payment_method hasta que la hoja lo vuelve a confirmar; con el secreto, para volver a abrir la hoja en sesión) · «calla» (Stripe no contestó, el
   intento sigue en proceso o no se dejó cancelar: no se decide nada, el siguiente toque o el barrido vuelven a mirar) · «no» (rechazada o vencida, y su
   intento YA cancelado en Stripe: después de decirlo, nadie lo puede confirmar). Si al cancelarlo Stripe dice que ya estaba cobrado (lo confirmó en ese
   instante), es «hecho» y la alerta que abrió soltarSuelta se cierra sola con `cerrada`. forzar: el objeto ya no lo espera (no se queda esperando). */
export type CobroBanco = { e: "hecho"; pi: string; marca: string | null; l4: string | null } | { e: "espera"; secreto: string | null } | { e: "calla" } | { e: "no" };
const ESPERA_BANCO = new Set(["requires_action", "requires_payment_method", "requires_confirmation"]);
export type DelBanco = { que: Bi; monto: number; persona?: string | null; negocio?: string | null; ciudad?: string | null; cerrada: Bi };
/* 29 nov (LAUNCH 9q, revisión de 0243 (1)) · espaciar: la verificación es de quien no está (ESPERA_LARGA_SQL). Pendiente, viva y mirada hace menos de
   MIRAR_BANCO_MIN: sigue esperando sin preguntarle a Stripe otra vez (el secreto solo hace falta para abrir la hoja en sesión, y estas no la abren aquí).
   Cada vez que se le pregunta, conteste lo que conteste (también si no contesta: el siguiente intento, en MIRAR_BANCO_MIN), deja su marca
   (stripe_checked_at): una que Stripe no contesta no vuelve en cada vuelta delante de las demás. Con forzar, o ya confirmada, rechazada o vencida, siempre se
   mira. */
export async function cobroDelBanco(V: VerifC, x: DelBanco, forzar = false, espaciar = false): Promise<CobroBanco> {
  const espaciada = espaciar && !forzar && V.st === "pendiente" && V.viva;
  if (espaciada && V.mirada) return { e: "espera", secreto: null };
  const s = await pasarela.intento(V.pi);
  if (espaciada) await db().query(`update payment_actions set stripe_checked_at = now() where pi = $1::text and status = 'pendiente'`, [V.pi]);
  if (!s || s.estado === "processing") return { e: "calla" };
  if (s.estado === "succeeded") return { e: "hecho", pi: V.pi, marca: s.marca, l4: s.ultimos4 };
  if (!forzar && V.st === "pendiente" && V.viva && ESPERA_BANCO.has(s.estado)) return { e: "espera", secreto: s.secreto };
  if (s.estado !== "canceled") {
    const sd = await soltarSuelta(V.pi, { que: x.que, monto: x.monto, persona: x.persona, negocio: x.negocio, ciudad: x.ciudad, luego: "deja", ultimo: V.ultimo });
    if (sd.e === "cobrada") {
      await (await import("./dinero-alertas")).cerrarAlertaSola("hold_stuck", `suelta:${V.pi}`, x.cerrada).catch(() => undefined);
      return { e: "hecho", pi: V.pi, marca: s.marca, l4: s.ultimos4 };
    }
    if (sd.e !== "liberada") return { e: "calla" };
  }
  return { e: "no" };
}
/* La verificación que se cierra ANTES que su intención (si algo se corta en medio, el barrido vuelve a leerla y termina igual). */
export const cerrarVerif = async (pi: string, confirmada: boolean) => db().query(confirmada ? `update payment_actions set status = 'verificada' where pi = $1::text and status = 'pendiente'`
  : `update payment_actions set status = case when expires_at < now() then 'vencida' else 'fallo' end where pi = $1::text and status = 'pendiente'`, [pi]);
/* La primera vez que se ve esta verificación: su evento verify_requested en la operación, con el candado por intento (el mismo de la renta al recoger:
   rentas › esperaBanco), una vez; true = es la primera (toca mandar el aviso con el enlace). El barrido que llega después (el proceso se cortó antes del
   aviso) lo vuelve a intentar: el candado y el evento lo dejan en uno.
   29 nov (LAUNCH 9q «Cobros 0245: lo que dejó la revisión de Fable» (2)) · El aviso va DENTRO, antes de la marca (`avisar`, siempre con su llave unaVez): si
   el proceso se cortaba entre la marca y el aviso, la marca decía «ya salió» y el aviso no salía nunca. Ahora sin aviso no hay marca: barrerCobrosFuera ve la
   verificación viva sin su marca (AVISADA_SQL) y la toma en la siguiente vuelta (sin esperar MIRAR_BANCO_MIN); el candado y la llave unaVez del aviso lo
   dejan en uno aunque se corte después de mandarlo. Un aviso que no quedó (avisar dice false) tampoco deja la marca: se vuelve a pedir.
   29 nov (0247) · `m`: la operación (el plan, los días tarde) o, en la renovación sola de un patrocinio (sin operación), el patrocinio: su marca es
   notif_once «pat_verifica:<pi>» (búsqueda por llave) y su renglón en la auditoría del negocio («patrocinio.verificacion_pedida»), en la misma transacción.
   29 nov (revisión de Fable de 61f4aba (2)) · El aviso que no queda ya no vuelve en cada vuelta, delante de todo, las 12 h que vive la verificación: cada
   intento que no quedó se cuenta en la verificación (payment_actions.notice_tries, de uno en uno; su hora la pone la base, 0247) y el siguiente espera su
   turno (AVISO_VERIF_ESPERA_MIN, cada vez más, como el «cambia la tarjeta» de la 0236); el que no queda con todos los reintentos gastados deja la
   verificación en «ya no se manda» (notice_unsent_at) con UNA alerta del dinero (notice_stuck verifica:<pi>; ANTES de anotarlo: si se corta en medio, el
   siguiente no abre otra) y ya nadie lo vuelve a intentar. Lo que no se puede armar (`avisar` dice "sin_objeto": lo que se paga ya no existe) no es un
   intento: deja su marca (con su nota, sin decir que se mandó) y la misma alerta, una vez. */
export type MarcaVerif = string | { pat: { negocio: string; ciudad: string | null; ref: string; kind: "patrocinio_negocio" | "patrocinio_evento" } };
export type Avisado = boolean | undefined | "sin_objeto";
export const AVISO_VERIF_ESPERA_MIN = [1, 5, 15, 30];
export async function verificacionNueva(m: MarcaVerif, pi: string, nota: Bi, avisar?: () => Promise<Avisado>): Promise<boolean> {
  return tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('renta-verifica:' || $1))`, [pi]);
    const op = typeof m === "string" ? m : null, marca = `pat_verifica:${pi}`;
    if (op ? (await c.query(`select 1 from operation_events where operation_id = $1::bigint and kind = 'verify_requested' and note->>'pi' = $2::text`, [op, pi])).rowCount
      : (await c.query(`select 1 from notif_once where key = $1::text`, [marca])).rowCount) return false;
    // Su turno: ni «ya no se manda» ni dentro de la espera del intento anterior que no quedó (la n.º <intentos> de AVISO_VERIF_ESPERA_MIN).
    const t = (await c.query<AvisoVerif>(
      `select notice_tries as n, notice_unsent_at is not null as fin, notice_try_at is null or notice_try_at < now() - make_interval(mins => coalesce(($2::int[])[notice_tries], 0)) as turno,
              kind, amount_cents as monto, business_id as negocio, city_id as ciudad, to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence
         from payment_actions where pi = $1::text`, [pi, AVISO_VERIF_ESPERA_MIN])).rows[0];
    if (t && (t.fin || !t.turno)) return false;
    const r: Avisado = avisar ? await avisar() : true;
    if (r === false) {
      if (!t) return false;
      const ultimo = t.n >= AVISO_VERIF_ESPERA_MIN.length;
      if (ultimo) await alertaAviso(pi, t, false);
      await c.query(`update payment_actions set notice_tries = notice_tries + 1${ultimo ? ", notice_unsent_at = now()" : ""} where pi = $1::text and notice_unsent_at is null`, [pi]);
      return false;
    }
    const sinObjeto = r === "sin_objeto";
    if (sinObjeto && t) await alertaAviso(pi, t, true);
    const dice: Bi = sinObjeto ? { es: `El banco pidió confirmar el cobro de ${money(t?.monto ?? 0)} y el aviso con el enlace no se pudo armar (lo que se paga ya no existe): el equipo de dinero tiene su alerta`,
      en: `The bank asked to confirm the ${money(t?.monto ?? 0)} charge and the notice with the link could not be built (what is being paid for no longer exists): the money team has its alert` } : nota;
    if (op) await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'verify_requested', 'system', null, $2::jsonb)`, [op, JSON.stringify({ ...dice, pi })]);
    else if (typeof m !== "string") {
      await c.query(`insert into notif_once (key) values ($1::text) on conflict do nothing`, [marca]);
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('system', null, 'patrocinio.verificacion_pedida', 'business', $1, $2, null, $3::jsonb, null)`,
        [m.pat.negocio, m.pat.ciudad, JSON.stringify({ ...dice, pi, patrocinio: m.pat.ref, de: m.pat.kind === "patrocinio_evento" ? "evento" : "negocio", ...(sinObjeto ? { sin_aviso: true } : {}) })]);
    }
    return !sinObjeto;
  });
}
/* 29 nov (revisión de Fable de 61f4aba (2)) · La alerta del aviso con el enlace de una verificación que no llegó (verifica:<pi>, notice_stuck, una vez: la base no
   deja dos con el mismo sujeto): con todos sus reintentos gastados, o que no se pudo armar. Quien paga no sabe que su banco espera; si no lo confirma antes de
   que venza, no se cobra nada. Se cierra sola cuando la verificación se cierra (dinero-alertas › cerrarAlertasResueltas). Si no se anota, lanza: el intento no
   se cuenta y el siguiente vuelve a probar (y a abrirla). */
type AvisoVerif = { n: number; fin: boolean; turno: boolean; kind: string; monto: number; negocio: string | null; ciudad: string | null; vence: string };
const QUE_VERIF: Record<string, Bi> = { plan: { es: "el mes de un plan del Hogar", en: "a Home plan month" }, renta: { es: "una renta", en: "a rental" },
  patrocinio: { es: "la renovación de un patrocinio", en: "a sponsorship renewal" } };
async function alertaAviso(pi: string, t: AvisoVerif, sinObjeto: boolean) {
  const q = QUE_VERIF[t.kind] ?? { es: "un cobro", en: "a charge" }, h = horasDe(t.vence);
  await (await import("./dinero-alertas")).alertar("notice_stuck", `verifica:${pi}`, { monto: t.monto, negocio: t.negocio, ciudad: t.ciudad, detalle: sinObjeto ? {
    es: `Cobro de ${money(t.monto)} (${q.es}): el banco pidió que quien paga lo confirme y el aviso con el enlace no se pudo armar (lo que se paga ya no existe). Si no lo confirma antes de que venza (en ${h} h), no se cobra nada: mira qué pasó.`,
    en: `Charge of ${money(t.monto)} (${q.en}): the bank asked the payer to confirm it and the notice with the link could not be built (what is being paid for no longer exists). If it is not confirmed before it expires (in ${h} h), nothing is charged: check what happened.` } : {
    es: `Cobro de ${money(t.monto)} (${q.es}): el banco pidió que quien paga lo confirme y el aviso con el enlace no le llegó después de ${t.n + 1} intentos; el barrido ya no lo manda. Si no lo confirma antes de que venza (en ${h} h), no se cobra nada: díselo tú.`,
    en: `Charge of ${money(t.monto)} (${q.en}): the bank asked the payer to confirm it and the notice with the link did not reach them after ${t.n + 1} attempts; the sweep no longer sends it. If it is not confirmed before it expires (in ${h} h), nothing is charged: tell them yourself.` } });
}
/* Las horas que le quedan a una verificación (para el aviso con el enlace: «en las próximas {horas} horas»), al menos 1. */
export const horasDe = (vence: string) => String(Math.max(1, Math.round((new Date(vence).getTime() - Date.now()) / 3600000)));
/* Una verificación de cobro pendiente cuya intención ya no espera (otra la cerró): no debería pasar (el cierre la anota antes). Se cierra mirando a Stripe:
   si no se cobró, el intento se cancela (nadie lo puede confirmar ya); si se cobró y su intención no quedó hecha con ESE intento, el equipo de dinero
   decide (offsession_unapplied, una vez). */
export async function verificacionHuerfana(pi: string, idem: string, ctx: (a: Intencion) => DelBanco & { detalle: Bi }): Promise<void> {
  const id = (await db().query<{ id: string }>(`select id::text from offsession_charges where idem_key = $1`, [idem])).rows[0]?.id;
  const a = id ? await intencion(id) : null;
  const V = await verifCobro(idem);
  if (!a || !V || V.pi !== pi) return;
  const x = ctx(a), q = await cobroDelBanco(V, x, true);
  if (q.e === "calla" || q.e === "espera") return;
  await cerrarVerif(pi, q.e === "hecho");
  if (q.e === "hecho" && !(a.st === "done" && a.pi === pi)) await alertaSinAplicar(a, x.detalle);
}
/* El cierre de un cobro hecho, el mismo para la respuesta de la pasarela y para lo que encontró la consulta: 'done' una vez y lo del flujo en la MISMA
   transacción. Sin `cerrar`, quien llama cierra en su propia transacción con marcarHecho. */
async function cerrarHecho(a: Intencion, hecho: { pi: string; marca: string | null; l4: string | null }, cerrar?: Cerrar): Promise<Cobrado> {
  if (!cerrar) return { ok: true, ...hecho };
  const nuevo = await tx(async (c) => {
    if (!(await marcarHecho(c, a.id, hecho.pi))) return false;
    await cerrar(c, hecho);
    return true;
  });
  return nuevo ? { ok: true, ...hecho } : { ok: true, ...hecho, ya: true };
}
/* 26 nov (LAUNCH «el dinero dice lo que pasó» (1)) · El depósito que se retuvo para esta intención (hold_pi) se suelta por cobros › soltarSuelta: nadie más lo
   va a soltar, así que si Stripe no lo suelta (o ya lo había cobrado) el equipo de dinero tiene su alerta (hold_stuck suelta:<pi>). Antes se tiraba lo que
   contestaba la pasarela. Guardián liberarSoloPorLaRegla. */
export async function soltarDeposito(a: Intencion, por: Bi) {
  if (!a.hold) return;
  await soltarDepositoDe(a.id, a.hold, depositoDe(a, por));
}
const depositoDe = (a: Intencion, por: Bi): ContextoSuelta => {
  const dep = typeof a.detalle.dep === "number" ? a.detalle.dep : 0, q = QUE[a.kind];
  return { que: { es: `Depósito de ${q.es} (cobro ${a.idem}; ${por.es})`, en: `Deposit for ${q.en} (charge ${a.idem}; ${por.en})` }, monto: dep, persona: a.payer, negocio: a.negocio, ciudad: a.ciudad };
};
/* 28 nov (LAUNCH 9q «Rentas 3-D Secure: dos detalles» (B)) · El depósito retenido para ESTA intención (hold_pi, el de la renta al recogerla) lo soltaba quien
   la cerraba, DESPUÉS de cerrarla: si el proceso se cortaba entre los dos pasos, la retención quedaba en la tarjeta sin alerta (Stripe la suelta sola a los
   ~7 días). Ahora lo suelta UNA vez quien lo toma primero (hold_claim_at, 0231): el flujo que la cerró, justo después, o el barrido si el proceso se cortó
   antes (depositoSinSoltar, pasada GRACIA_DEPOSITO_MIN). Quien llega segundo no lo suelta otra vez (null). Lo que pasó queda en hold_end: «released» (Stripe
   lo soltó) o «alert» (no se soltó o ya estaba cobrado: el equipo de dinero tiene su alerta hold_stuck suelta:<pi>); si no se soltó y no hay alerta, el
   barrido lo vuelve a tomar pasada la gracia. Una retención que la intención no tiene anotada (nadie más sabe de ella) se suelta sin tomarla, como siempre.
   Revisión (28 nov) · Lo que está en el libro de la renta (payments: la renta salió con ESE depósito) nunca se suelta por aquí, venga de quien venga (p. ej.
   otro terminarCobroRenta con la intención vieja que lee la renta ya fuera y sigue por noAplica): la sentencia que lo toma lo mira y, si está en el libro,
   no lo toma, queda «booked» (una vez) y vuelve null. cierreRecoger ya lo anota «booked» en su transacción; esto cubre lo que la app anterior dejó sin anotar. */
export const GRACIA_DEPOSITO_MIN = 10;
/* 28 nov (LAUNCH 9q «"Cambia la tarjeta" (0232): un aviso que falla siempre deja la tarea en rojo sin tope», 0236) · Cuánto espera el barrido antes de cada
   reintento de los avisos de «cambia la tarjeta» que no quedaron (minutos desde el intento anterior, cada vez más: el que no quedó en un minuto no queda por
   insistir cada minuto; como cobros › AVISO_TARDE_ESPERA_MIN) y, por su largo, cuántos reintentos hay. El intento que no queda con todos gastados (el quinto,
   a una hora del rechazo como poco) deja la intención en 'unsent' con la alerta tarjeta:<intención> (notice_stuck desde 0239) y el barrido ya no la toma
   (rentas › pedirTarjeta). */
export const TARJETA_ESPERA_MIN = [1, 5, 15, 30];
export async function soltarDepositoDe(id: string, pi: string, x: ContextoSuelta): Promise<Suelta | null> {
  const tomado = !!(await qAcceso({ sistema: "cobro-fuera" }, `update offsession_charges c set hold_claim_at = now() where c.id = $1::bigint and c.hold_pi = $2::text and c.hold_end is null and c.hold_claim_at is null
                                        and not exists (select 1 from payments p where p.stripe_payment_intent = c.hold_pi)`, [id, pi])).rowCount;
  if (!tomado) {
    if ((await qAcceso({ sistema: "cobro-fuera" }, `select 1 from payments where stripe_payment_intent = $1::text`, [pi])).rowCount) {
      await db().query(`update offsession_charges set hold_end = 'booked' where id = $1::bigint and hold_pi = $2::text and hold_end is null`, [id, pi]);
      return null;
    }
    if ((await db().query(`select 1 from offsession_charges where id = $1::bigint and hold_pi = $2::text`, [id, pi])).rowCount) return null;
  }
  const s = await soltarSuelta(pi, x);
  if (tomado) await finDeposito(id, s);
  return s;
}
/* Lo que pasó con el depósito, una vez: soltado, o con su alerta suelta:<pi> (la abre soltarSuelta). Sin una ni otra queda sin anotar: el barrido lo retoma. */
async function finDeposito(id: string, s: Suelta) {
  if (s.e === "cobrada" && s.falta) return; // S-82 · se devuelve solo y su devolución no quedó anotada: sin cerrar, el barrido la retoma pasada la gracia.
  if (s.e === "liberada") await db().query(`update offsession_charges set hold_end = 'released' where id = $1::bigint and hold_end is null`, [id]);
  else await db().query(`update offsession_charges c set hold_end = 'alert' where c.id = $1::bigint and c.hold_end is null
                           and exists (select 1 from money_alerts m where m.kind = 'hold_stuck' and m.subject_id = 'suelta:' || c.hold_pi)`, [id]);
}
/* 28 nov (LAUNCH 9q (B)) · El barrido: el depósito de una intención cerrada hace más de GRACIA_DEPOSITO_MIN que nadie soltó (el proceso se cortó entre cerrarla
   y soltarlo, o quien lo tomó se cortó antes de anotarlo). Se toma (una vez: la misma sentencia mira que nadie lo tenga) y:
   - si está en el libro (la renta salió con ESE depósito: payments), es de la renta y lo suelta o lo cobra su cierre (liquidarDeposito): nunca se toca aquí;
     queda «booked». (El flujo de hoy lo anota «booked» en la transacción de cierreRecoger; aquí llegan los que la app anterior, durante un despliegue o
     una vuelta atrás, dejó sin anotar.)
   - si no, se suelta por cobros › soltarSuelta («deja»: pasada la gracia de SUELTA_ESPERA_MIN, si Stripe no lo suelta, la alerta suelta:<pi>; antes, el
     siguiente barrido lo vuelve a tomar pasada la gracia), con su renglón en la línea de tiempo de la operación. Si la intención quedó HECHA (la renta se
     cobró cuando ya no estaba apartada), el equipo de dinero tiene además su offsession_unapplied (alertar no la repite si el flujo ya la abrió).
   true = Stripe lo soltó. */
async function depositoSinSoltar(id: string): Promise<boolean> {
  const t = (await qAcceso<{ hold: string; libro: boolean; ultimo: boolean }>({ sistema: "cobro-fuera" }, 
    `update offsession_charges c set hold_claim_at = now()
      where c.id = $1::bigint and c.hold_pi is not null and c.hold_end is null and c.closed_at < now() - make_interval(mins => $2::int)
        and (c.hold_claim_at is null or c.hold_claim_at < now() - make_interval(mins => $2::int))
      returning c.hold_pi as hold, exists (select 1 from payments p where p.stripe_payment_intent = c.hold_pi) as libro, c.closed_at < now() - make_interval(mins => $3::int) as ultimo`,
    [id, GRACIA_DEPOSITO_MIN, GRACIA_DEPOSITO_MIN + SUELTA_ESPERA_MIN])).rows[0];
  if (!t) return false;
  if (t.libro) { await db().query(`update offsession_charges set hold_end = 'booked' where id = $1::bigint and hold_end is null`, [id]); return false; }
  const a = await intencion(id);
  if (!a) return false;
  const por: Bi = a.st === "done" ? { es: "el cobro se hizo cuando ya no aplicaba y el proceso se cortó antes de soltarlo", en: "the charge went through when it no longer applied and the process stopped before releasing it" }
    : { es: "el cobro no se hizo y el proceso se cortó antes de soltarlo", en: "the charge did not go through and the process stopped before releasing it" };
  const s = await soltarSuelta(t.hold, { ...depositoDe(a, por), luego: "deja", ultimo: t.ultimo });
  await finDeposito(id, s);
  if (s.e === "liberada" && a.op) await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'payment_released', 'system', $2::jsonb)`, [a.op, JSON.stringify(
    { es: `Se soltó el depósito de ${money(depositoDe(a, por).monto)} que quedó retenido (${por.es})`, en: `The ${money(depositoDe(a, por).monto)} deposit that stayed held was released (${por.en})` })]);
  if (a.st === "done") await alertaSinAplicar(a, { es: "lo que pagaba ya no lo esperaba (el proceso se cortó antes de avisar; el depósito se suelta aparte).", en: "what it paid for no longer expected it (the process stopped before notifying; the deposit is released separately)." });
  return s.e === "liberada";
}
/* 9t5 · Una intención de más de HORAS_LLAVE: NUNCA a la pasarela con su llave. Se cierra con el último veredicto de la consulta (lib/consulta-pasarela.ts),
   cada cambio una vez (where status = 'pending'); sin un veredicto que cierre, sigue en camino y alerta (offsession_stuck, una vez). */
async function terminarVieja(a: Intencion, cerrar?: Cerrar): Promise<Cobrado> {
  const v = await (await import("./consulta-pasarela")).veredicto("offsession_charges", a.id);
  // 9t6 · El equipo cerró su gateway_review con «ninguno vale» (lo hallado se devuelve: lib/revision-pasarela.ts): nada quedó cobrado. Falla 'devuelto', sin
  // contar como un «no» del banco (como «nunca llegó»): el siguiente cobro del objeto es otra intención con otra llave.
  if (v?.revisado === "ninguno") {
    if (!(await db().query(`update offsession_charges set status = 'failed', last_error = 'devuelto' where id = $1::bigint and status = 'pending'`, [a.id])).rowCount) {
      const b = await intencion(a.id);
      return b?.st === "done" ? { ok: true, pi: b.pi ?? "", marca: null, l4: null, ya: true } : { ok: false, codigo: "ya_rechazado", msg: YA_RECHAZADO };
    }
    await soltarDeposito(a, { es: "ninguno de los cobros que halló Stripe valía (se devuelve)", en: "none of the charges Stripe found was valid (it is refunded)" });
    return { ok: false, enCamino: true, noLlego: true, devuelto: true, msg: DEVUELTO };
  }
  if (v?.resultado === "hecho" && v.stripe) return cerrarHecho(a, { pi: v.stripe, marca: null, l4: null }, cerrar);
  if (v?.resultado === "fallido" || v?.noLlego) {
    const motivo = v.resultado === "fallido" ? "consulta_fallido" : "nunca_llego";
    // 28 nov (LAUNCH 9q, 0232) · «fallido» es un «no» del banco: en la renta al recogerla, con lo que se debe (card_ask 'owed') en la misma sentencia.
    // 29 nov (0249) · Y lo que deja en su flujo (fail_step 'owed'), solo si es un «no» (nunca llegó: nada que aplicar).
    if (!(await db().query(`update offsession_charges set status = 'failed', last_error = $2, card_ask = case when $3::boolean then 'owed' end,
                                   fail_step = case when $4::boolean and ${DEBE_FALLO_SQL} then 'owed' end where id = $1::bigint and status = 'pending'`,
      [a.id, motivo, motivo === "consulta_fallido" && pideTarjeta(a), motivo === "consulta_fallido"])).rowCount) {
      const b = await intencion(a.id);
      return b?.st === "done" ? { ok: true, pi: b.pi ?? "", marca: null, l4: null, ya: true } : { ok: false, codigo: "ya_rechazado", msg: YA_RECHAZADO };
    }
    if (motivo === "consulta_fallido") return { ok: false, codigo: motivo, msg: YA_RECHAZADO };
    // Nunca llegó: nada salió. El depósito que se retuvo para esta renta se suelta (el siguiente toque retiene con su propia llave).
    await soltarDeposito(a, { es: "el cobro nunca llegó a Stripe", en: "the charge never reached Stripe" });
    return { ok: false, enCamino: true, noLlego: true, msg: NO_LLEGO };
  }
  await alertaVieja(a);
  return { ok: false, enCamino: true, msg: VIEJO };
}
/* 9t5 · Otra intención igual a una que nunca llegó a Stripe (los días tarde de una renta: nadie más la vuelve a anotar). Otra llave (-r<n>). */
export async function reanotar(a: Intencion): Promise<Intencion> {
  const base = a.idem.replace(/-r\d+$/, "");
  return anotarCobro({ kind: a.kind, ref: a.ref, para: a.para, op: a.op, negocio: a.negocio, ciudad: a.ciudad, payer: a.payer, monto: a.monto, fee: a.fee, destino: a.destino, pm: a.pm,
    idem: (k) => `${base}-r${k}`, detalle: a.detalle });
}

/* Lo que ya no aplica (el plan se canceló, la renta cambió, el patrocinio terminó): si nunca se mandó, se suelta; si se mandó, se le pregunta a Stripe con
   su llave y, si cobró, queda hecha con la alerta offsession_unapplied (el equipo decide si se devuelve). */
export async function noAplica(a: Intencion, porque: string, detalle: Bi, alHacer?: (c: PoolClient, r: { pi: string }) => Promise<unknown>, decidido?: () => boolean): Promise<boolean> {
  if (a.st !== "pending") return false;
  if (!a.enviada && (await soltarSinMandar(a.id, porque))) return true;
  const r = await terminarCobro(a, async (c, h) => { await alHacer?.(c, h); });
  if (r.ok && !r.ya && !decidido?.()) await alertaSinAplicar(a, detalle); // decidido: quien lo anotó ya resolvió qué pasa con ese dinero
  return r.ok;
}
/* S-82 (24 dic) · Lo de una renta que el cliente no debía se le devuelve solo (cobros › anotarRentaDeMas, en la transacción que lo puso en el libro): la alerta
   queda como rastro y lo dice; lo demás lo decide el equipo. */
export async function alertaSinAplicar(a: Intencion, detalle: Bi) {
  const solo = a.kind === "renta" ? await rentaDeMasDicho(a.id).catch(() => null) : null;
  await (await import("./dinero-alertas")).alertar("offsession_unapplied", a.idem, { monto: a.monto, negocio: a.negocio, ciudad: a.ciudad, detalle: {
    es: `Se cobró ${QUE[a.kind].es} (${money(a.monto)}) cuando ya no aplicaba: ${detalle.es} No se aplicó. ${solo?.es ?? "Decide si se devuelve."}`,
    en: `${QUE[a.kind].en[0]!.toUpperCase()}${QUE[a.kind].en.slice(1)} was charged (${money(a.monto)}) when it no longer applied: ${detalle.en} It was not applied. ${solo?.en ?? "Decide whether to refund it."}` } }).catch(() => undefined);
}
/* 23 dic (plan cta2) · Lo que Stripe cobró con la verificación de quien ya no manda en el negocio: no se aplica y se devuelve solo. Primero la devolución anotada (una por
   cobro), después la intención y la verificación cerradas, y al final la pasarela: cortado donde sea, la siguiente vuelta llega a lo mismo. El equipo de dinero lo sabe. */
export async function devolverSinAplicar(a: Intencion, pi: string, porque: Bi = { es: "a quien pagaba antes de cambiar el dueño", en: "to whoever paid before the owner changed" }): Promise<void> {
  const RS = await import("./revision-pasarela");
  const dev = await tx((c) => RS.anotarDevolucionSinAplicar(c, { t: "offsession_charges", id: a.id, pi, monto: a.monto, negocio: a.negocio, ciudad: a.ciudad ?? null, conDestino: !!a.destino }));
  await rechazarSinCobro(a.id, "devuelto");
  await cerrarVerif(pi, true);
  await (await import("./dinero-alertas")).alertar("offsession_unapplied", a.idem, { monto: a.monto, negocio: a.negocio, ciudad: a.ciudad, detalle: {
    es: `Se cobró ${QUE[a.kind].es} (${money(a.monto)}, ${pi}) ${porque.es}: no se aplicó y su devolución sale sola. Mira en Stripe que haya salido.`,
    en: `${QUE[a.kind].en[0]!.toUpperCase()}${QUE[a.kind].en.slice(1)} was charged (${money(a.monto)}, ${pi}) ${porque.en}: it was not applied and its refund goes out by itself. Check in Stripe that it went out.` } }).catch(() => undefined);
  if (dev) await RS.ejecutarDevolucionSobra(dev);
}
/* 23 dic (plan cta2) · La renovación que ya salió hacia Stripe y es de quien ya no puede pagar: no se vuelve a mandar; se pregunta (consulta-pasarela › preguntarDelAnterior) y, si
   se cobró, se devuelve; si no, queda fallida; sin respuesta, false: sigue en camino hasta la siguiente vuelta. Nunca se aplica. */
export async function cerrarDelAnterior(a: Intencion): Promise<"devuelta" | "sin_cobro" | false> {
  const q = await (await import("./consulta-pasarela")).preguntarDelAnterior("offsession_charges", a);
  if (q.e === "calla") { if (a.vieja) await alertaVieja(a); return false; }
  if (q.e === "hecho") { await devolverSinAplicar(a, q.pi); return "devuelta"; }
  await rechazarSinCobro(a.id, q.motivo);
  return "sin_cobro";
}
/* 29 nov (LAUNCH 9q, revisión de 0243 (3)) · Con una verificación del banco viva no hay alerta: quien paga todavía puede confirmarla (no es «Stripe no
   contesta»); al vencer, su flujo la cierra y, si algo queda en camino, la consulta vuelve a mirarla y alerta entonces. */
async function alertaVieja(a: Intencion) {
  if (await verifViva(a.id)) return;
  await (await import("./dinero-alertas")).alertar("offsession_stuck", a.idem, { monto: a.monto, negocio: a.negocio, ciudad: a.ciudad, detalle: {
    es: `Cobro de ${QUE[a.kind].es} de ${money(a.monto)} sin respuesta de Stripe en ${HORAS_LLAVE} h (${a.n} intentos, ${a.err ?? "sin motivo"}): no se cobra otra vez. Mira en Stripe si se cobró.${a.hold ? ` El depósito sigue retenido (${a.hold}).` : ""}`,
    en: `Charge for ${QUE[a.kind].en} of ${money(a.monto)} with no answer from Stripe in ${HORAS_LLAVE} h (${a.n} attempts, ${a.err ?? "no reason"}): it is not charged again. Check in Stripe whether it was charged.${a.hold ? ` The deposit is still held (${a.hold}).` : ""}` } }).catch(() => undefined);
}

/* El barrido: las intenciones que quedaron en camino (Stripe no contestó, o el proceso murió entre la intención y el cierre) las termina cada flujo con su
   llave, dentro de HORAS_LLAVE; las más viejas, la alerta (una vez). Los patrocinios vencidos que siguen vivos los termina su propio barrido (vencerUno). */
export async function barrerCobrosFuera(): Promise<number> {
  // 9t9 · Cada intención por su cuenta (lib/barrido-uno.ts): antes el error de una se tragaba (solo el registro); ahora la tarea sale fallida diciendo cuál.
  // Las que Stripe no contesta siguen en camino (y tocando): por tandas sin repetirlas en la corrida, para que no tapen a las de detrás.
  const U = await import("./barrido-uno"), B = new U.Fallos("cobrosFuera");
  let n = 0;
  const uno = async (x: { id: string; kind: TipoCobro }) => {
    const a = await intencion(x.id);
    if (!a || a.st !== "pending") return;
    if (await terminarIntencion(a, true)) n++;
  };
  // 29 nov (LAUNCH 9q, revisión de 0243 (1)) · Primero lo de verdad (Stripe no contestó, el proceso se cortó, la verificación con quien paga delante o ya
  // vencida): las que esperan a quien no está con su verificación viva (ESPERA_LARGA_SQL) no entran aquí, ni ocupan las tandas de las demás.
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string; kind: TipoCobro }>(
    `select c.id::text, c.kind from offsession_charges c where c.status = 'pending' and c.created_at < now() - interval '2 minutes'
        and c.created_at > now() - make_interval(hours => $1::int) and not (c.id = any($2::bigint[]))
        and not (${ESPERA_LARGA_SQL} and exists (select 1 from payment_actions pa where pa.base_idem = c.idem_key || '-cobro' and pa.status = 'pendiente' and pa.expires_at > now()))
      order by c.created_at, c.id limit 50`, [HORAS_LLAVE, vistos])).rows,
  (x) => `${x.kind} ${x.id}`, uno, { clave: (x) => x.id });
  // 29 nov (LAUNCH 9q, revisión de 0243 (1)) · Después, las que esperan a quien no está (también las del plan: barrerPlanes ya no las toma): solo las que nadie
  // miró en Stripe en MIRAR_BANCO_MIN, la que lleva más sin mirar primero, hasta MIRAR_BANCO_TANDAS tandas por vuelta. Sin el tope de HORAS_LLAVE: su flujo
  // lee la verificación y nunca vuelve a la pasarela con la llave (revisión (3)).
  // 29 nov (LAUNCH 9q «Cobros 0245: lo que dejó la revisión de Fable» (2)) · Y, sin esperar MIRAR_BANCO_MIN, las que siguen sin su aviso con el enlace (sin la
  // marca de verificacionNueva: AVISADA_SQL): el proceso se cortó entre crear la verificación y mandar el aviso, que antes tardaba hasta MIRAR_BANCO_MIN en salir.
  // Su flujo no le pregunta a Stripe por eso (la verificación nació o se miró hace menos de MIRAR_BANCO_MIN: cobroDelBanco sigue esperando) y manda el aviso
  // una vez (el candado «renta-verifica:<pi>», la marca y la llave unaVez del aviso).
  // 29 nov (revisión de Fable de 61f4aba (2)) · Aparte, solo en su turno y con tope: el aviso que no quedó espera AVISO_VERIF_ESPERA_MIN desde el intento
  // anterior y, gastados los reintentos («ya no se manda», con su alerta), ya no entra; una tanda por vuelta como mucho, que cuenta dentro de las
  // MIRAR_BANCO_TANDAS (su flujo también le puede preguntar a Stripe). Antes iban en la misma pasada que las que tocan por tiempo y delante de ellas, sin
  // límite: un aviso que no quedaba nunca volvía en cada vuelta, delante de todo, durante las 12 h de su verificación.
  let avisadas = 0;
  await U.porTandas(B, 50, async (vistos) => {
    const L = (await db().query<{ id: string; kind: TipoCobro }>(
      `select c.id::text, c.kind from offsession_charges c
         join lateral (select pa.pi, pa.notice_tries, pa.notice_try_at, pa.notice_unsent_at from payment_actions pa
                        where pa.base_idem = c.idem_key || '-cobro' and pa.status = 'pendiente' and pa.expires_at > now() order by pa.created_at desc limit 1) v on true
        where c.status = 'pending' and ${ESPERA_LARGA_SQL} and c.created_at < now() - interval '2 minutes' and not (c.id = any($1::bigint[]))
          and v.notice_unsent_at is null and (v.notice_try_at is null or v.notice_try_at < now() - make_interval(mins => coalesce(($2::int[])[v.notice_tries], 0)))
          and not ${AVISADA_SQL}
        order by v.notice_try_at nulls first, c.id limit 50`, [vistos, AVISO_VERIF_ESPERA_MIN])).rows;
    avisadas += L.length;
    return L;
  }, (x) => `aviso ${x.kind} ${x.id}`, uno, { clave: (x) => x.id, tandas: 1 });
  // Las que tocan por tiempo (MIRAR_BANCO_MIN sin mirar), la que lleva más sin mirar primero, con lo que queda del tope de la vuelta (al menos la mitad):
  // las que esperan su aviso no se les ponen delante.
  const restan = MIRAR_BANCO_TANDAS * 50 - avisadas;
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string; kind: TipoCobro }>(
    `select c.id::text, c.kind from offsession_charges c
       join lateral (select coalesce(pa.stripe_checked_at, pa.created_at) as ult from payment_actions pa
                      where pa.base_idem = c.idem_key || '-cobro' and pa.status = 'pendiente' and pa.expires_at > now() order by pa.created_at desc limit 1) v on true
      where c.status = 'pending' and ${ESPERA_LARGA_SQL} and c.created_at < now() - interval '2 minutes' and not (c.id = any($1::bigint[]))
        and v.ult <= now() - make_interval(mins => $2::int)
      order by v.ult, c.id limit $3::int`, [vistos, MIRAR_BANCO_MIN, Math.max(0, Math.min(50, restan - vistos.length))])).rows,
  (x) => `banco ${x.kind} ${x.id}`, uno, { clave: (x) => x.id, tandas: MIRAR_BANCO_TANDAS });
  // 9t5 · Las de más de HORAS_LLAVE: se le pregunta a la pasarela (una vez cada CADA_MIN por intención) y el flujo cierra con lo que dijo; si no cierra,
  // sigue en camino con su alerta offsession_stuck (una vez). Nunca otra vez a la pasarela con su llave.
  // 29 nov (LAUNCH 9q, revisión de 0243 (3)) · Salvo la que tiene una verificación del banco viva (verifViva): no es «Stripe no contesta» y la cierra su flujo.
  const V = (await db().query<{ id: string }>(
    `select c.id::text from offsession_charges c left join lateral (select max(y.at) as ult from gateway_checks y where y.subject_kind = 'offsession_charges' and y.subject_id = c.id) g on true
      where c.status = 'pending' and c.created_at <= now() - make_interval(hours => $1::int)
        and (g.ult is null or g.ult <= now() - make_interval(mins => $2::int)) and not ${VERIF_VIVA_SQL}
      order by g.ult nulls first, c.created_at limit 20`, [HORAS_LLAVE, (await import("./consulta-pasarela")).CADA_MIN])).rows;
  await B.cada(V, (x) => `consulta ${x.id}`, async (x) => { if ((await resolverCobroFuera(x.id, { origen: "barrido" })).quedo === "hecha") n++; });
  // 28 nov (LAUNCH 9q (B)) · Los depósitos de las intenciones ya cerradas que nadie soltó (depositoSinSoltar), lo más viejo primero, por tandas.
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string }>(
    `select id::text from offsession_charges where hold_pi is not null and hold_end is null and closed_at < now() - make_interval(mins => $1::int)
        and (hold_claim_at is null or hold_claim_at < now() - make_interval(mins => $1::int)) and not (id = any($2::bigint[])) order by closed_at, offsession_charges.id limit 50`, [GRACIA_DEPOSITO_MIN, vistos])).rows,
  (x) => `deposito ${x.id}`, (x) => depositoSinSoltar(x.id), { clave: (x) => x.id });
  // 28 nov (LAUNCH 9q, 0232) · El «cambia la tarjeta» que se debe (card_ask) de las intenciones rechazadas hace más de la gracia (la misma del depósito): quien
  // la rechazó se cortó antes de aplicarlo o antes de que sus avisos quedaran. rentas › pedirTarjeta, una vez; si un aviso no queda, la tarea sale fallida.
  // 28 nov (0236) · La que ya tuvo un intento que no quedó, solo pasada su espera (la n.º <intentos> de TARJETA_ESPERA_MIN, desde el último); gastados los reintentos
  // queda 'unsent' con su alerta y ya no entra aquí (ni en el índice). Una espera que ya no está en la lista (la lista se acortó) cuenta como 0: el siguiente
  // intento la cierra.
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string }>(
    `select id::text from offsession_charges where card_ask in ('owed', 'marked') and closed_at < now() - make_interval(mins => $1::int) and not (id = any($2::bigint[]))
        and (card_ask_try_at is null or card_ask_try_at < now() - make_interval(mins => coalesce(($3::int[])[card_ask_tries], 0)))
      order by closed_at, offsession_charges.id limit 50`, [GRACIA_DEPOSITO_MIN, vistos, TARJETA_ESPERA_MIN])).rows,
  (x) => `tarjeta ${x.id}`, async (x) => (await import("./rentas")).pedirTarjeta(x.id, true), { clave: (x) => x.id });
  // 29 nov (LAUNCH 9q «La misma clase del corte (1) en el plan del Hogar», 0249) · El «no» que su flujo no llegó a aplicar (fail_step 'owed') de las
  // intenciones rechazadas hace más de la gracia: quien la rechazó se cortó antes. El del plan lo aplica también el propio plan antes de anotar otra (al
  // minuto); aquí, el de las rentas y el del plan que ya no toca (pausado, cancelado). Una vez (planes › falloPlan, rentas › falloRenta).
  // 29 nov (revisión de Fable de 7e9b28f, 0251) · Y lo aplicado cuyos avisos no salieron ('applied': se cortó entre confirmar y avisar, o un aviso no quedó),
  // pasada la gracia desde que se aplicó: avisarFallo, una vez cada aviso (su llave).
  // 29 nov (LAUNCH 9q «0249: lo que queda» (1), 0253) · Lo aplicado cuyo aviso ya no quedó, solo en su turno (FALLO_TURNO_SQL: 1, 5, 15 y 30 minutos desde el
  // intento anterior, después cada 30, hasta AVISO_FALLO_HORAS): antes volvía en cada vuelta, cada minuto, durante 24 h.
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string; kind: TipoCobro; paso: string }>(
    `select id::text, kind, fail_step as paso from offsession_charges where fail_step in ('owed', 'applied') and closed_at < now() - make_interval(mins => $1::int)
        and (fail_step = 'owed' or (fail_step_at < now() - make_interval(mins => $1::int) and ${FALLO_TURNO_SQL})) and not (id = any($2::bigint[]))
      order by closed_at, offsession_charges.id limit 50`, [GRACIA_DEPOSITO_MIN, vistos])).rows,
  (x) => `fallo ${x.kind} ${x.id}`, async (x) => {
    if (x.paso === "applied") await avisarFallo(x.id);
    else if (x.kind === "plan") await (await import("./planes")).falloPlan(x.id); else if (x.kind === "renta") await (await import("./rentas")).falloRenta(x.id, true);
  }, { clave: (x) => x.id });
  B.fin();
  return n;
}
/* Pasos 2 y 3 de una intención, por el flujo que la anotó (también con lo que contestó la consulta). true = quedó hecha. 9t9 · El barrido (lanzar) deja que
   el error llegue a su ayudante (la tarea sale fallida); la consulta lo anota y sigue, como siempre. */
async function terminarIntencion(a: Intencion, lanzar = false): Promise<boolean> {
  const f = async (): Promise<boolean> => a.kind === "plan" ? (await import("./planes")).terminarCobroPlan(a)
    : a.kind === "renta" ? (await (await import("./rentas")).terminarCobroRenta(a, true)).ok
    : a.kind === "mesa" ? (await import("./mesa-garantia")).terminarCobroMesa(a)
    : a.kind === "semana" ? (await import("./semana-cobro")).terminarCobroSemana(a)
    : a.kind === "catering" ? (await import("./catering-cobro")).terminarCobroCatering(a)
    : a.kind === "mesa_qr" ? (await import("./mesa-qr-cobro")).terminarCobroMesa(a)
    : (await import("./patrocinio")).terminarRenovacionSuelta(a);
  if (lanzar) return f();
  return f().catch((e) => { console.error("[cobro-fuera]", a.kind, a.id, e instanceof Error ? e.message : e); return false; });
}
/* 9t5 · Preguntarle a la pasarela por una intención de más de HORAS_LLAVE y cerrarla con eso, por su flujo: el barrido, o «Preguntar a Stripe ahora» del
   Super Admin (con su auditoría en la transacción que anota la consulta). La consulta va FUERA de cualquier transacción; el cierre, por el flujo, una vez.
   La renovación de un patrocinio vivo y vencido la cierra su propio vencimiento (renovacionConsultada), con el mismo veredicto. */
export type Quedo = "hecha" | "fallida" | "no_llego" | "devuelto" | "sigue" | "ya_no_estaba";
export async function resolverCobroFuera(id: string, o: import("./consulta-pasarela").Origen): Promise<{ resultado: import("./consulta-pasarela").Resultado | null; quedo: Quedo }> {
  const K = await import("./consulta-pasarela");
  const a = await intencion(id);
  if (!a || a.st !== "pending" || !a.vieja) return { resultado: null, quedo: "ya_no_estaba" };
  // 9t6 · Ya decidida por el equipo (gateway_review): no se vuelve a preguntar; se cierra con la decisión (veredicto la lee).
  const rev = await K.revisada("offsession_charges", a.id);
  const resultado = rev ? (await K.veredicto("offsession_charges", a.id))!.resultado : await K.consultar({ tabla: "offsession_charges", id: a.id, monto: a.monto, ciudad: a.ciudad, negocio: a.negocio, via: a.destino ?? a.pm }, o);
  if (resultado === "hecho" || resultado === "fallido" || resultado === "no_hallado") {
    if (a.kind === "patrocinio_negocio") await (await import("./patrocinio")).renovacionConsultada(a.ref).catch(() => undefined);
    if (a.kind === "patrocinio_evento") await (await import("./patrocinio-evento")).renovacionConsultadaEvt(a.ref).catch(() => undefined);
    const b = await intencion(id);
    if (b?.st === "pending") await terminarIntencion(b);
  }
  const b = await intencion(id);
  const quedo: Quedo = b?.st === "done" ? "hecha" : b?.st === "failed" ? (b.err === "nunca_llego" ? "no_llego" : b.err === "devuelto" ? "devuelto" : "fallida") : "sigue";
  if (quedo !== "sigue") await K.cerrarAlertaSola("offsession_stuck", a.idem, rev ? { es: "Cerrada sola: el equipo decidió qué cobro vale (gateway_review).", en: "Closed by itself: the team decided which charge counts (gateway_review)." }
    : { es: `Cerrada sola: la consulta a Stripe dijo que ${K.RESULTADO[resultado].es}.`, en: `Closed by itself: the Stripe query said ${K.RESULTADO[resultado].en}.` });
  else await alertaVieja(a);
  return { resultado, quedo };
}
