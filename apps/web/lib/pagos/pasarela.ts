import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db, tx } from "../db";
import { metaSinCobro } from "../encendido-pendiente";
import { ENTORNO } from "../entorno";
import { llaveYa } from "../llaves-proveedores";
import { ESPERA_BANCO, cerrarIntento, empezarIntento, sinRespuesta } from "./intento-tarjeta";
import { ErrorStripe, stripe, stripeArchivo } from "./stripe";
/* 8i · Una cuenta de revisión de Apple o Google no paga con tarjeta: cada cobro con la tarjeta de la persona lo pregunta primero (guardián revisionAcotada). */
const pagoRevision = async () => (await import("../tiendas/revision")).pagoBloqueado();
class SinSaldoSim extends Error {}
/* 28 nov · Devolver y revertir en el simulador contestan como Stripe con la misma Idempotency-Key: la misma llave con el mismo monto, lo mismo (el mismo id,
   sin mover otra vez el saldo); la misma llave con OTRO monto, idempotency_error (como transferir), nunca amount_too_large: las devoluciones toman
   amount_too_large como un «no» definitivo (sin saldo: fallida) e idempotency_error como «sin respuesta» (cobros › SIN_RESPUESTA: sigue en camino y la
   consulta lo resuelve), que es lo que pasaría en producción; las reversiones lo anotan como su último error. Antes el simulador decía «sin saldo» ahí.
   Prueba: sqldin9b-pasarela. */
const simRespuesta = (r: "ok" | "otra_llave" | "sin_saldo", id: string) => (r === "ok" ? { ok: true, id } : { ok: false, codigo: r === "otra_llave" ? "idempotency_error" : "amount_too_large" });

/* La pasarela de pagos: Stripe de verdad (con STRIPE_SECRET_KEY) o el simulador propio del sandbox (sin clave). El resto
   de la app no sabe cuál corre. CANDADO: en producción el simulador no existe; sin clave, la tarjeta queda apagada. */
export type ModoPago = "stripe" | "simulador" | "apagado";
/* El modo para lo NUEVO (una cuenta Express que se crea, el formulario de una tarjeta que se guarda, un cobro de la plataforma sin tarjeta todavía): con
   clave, Stripe (en el sandbox, las llaves de PRUEBA del llavero: cuentas Express de prueba reales); sin clave, el simulador en el sandbox y apagado en
   producción. Lo que ya tiene id NO se decide con esto: modoDe(id). */
export function modoPago(): ModoPago {
  if (llaveYa("STRIPE_SECRET_KEY")) return "stripe"; // el entorno o el llavero, sin consultar la base (lib/llaves-proveedores.ts)
  return ENTORNO === "produccion" ? "apagado" : "simulador";
}
if (ENTORNO === "produccion" && process.env.TOLATINO_PAGOS_SIMULADOR === "1") throw new Error("CANDADO: el simulador de pagos no puede existir en producción.");
/* 9 dic (modo por cuenta) · Con las llaves de PRUEBA de Stripe en el llavero del sandbox, modoPago() dice «stripe» y los negocios de ejemplo (acct_sim_)
   perdían la tarjeta. Ahora, fuera de producción, cada operación va al modo de SU id: lo simulado (acct_sim_, pi_sim_, pm_sim_, tr_sim_, re_sim_, po_sim_,
   dp_sim_, file_sim_…) al simulador aunque haya clave; lo real (acct_…, pi_…, pm_…) a Stripe. Nunca un id simulado hacia Stripe ni uno real hacia el
   simulador: el que no tiene a dónde ir queda «apagado». CANDADO: en producción el simulador no existe; un id simulado ahí queda «apagado» (nunca se
   manda a Stripe ni toca una tabla sim_). Guardián modoPorCuenta (ejecuta cada método con ids de los dos lados, con y sin clave, y en producción). */
const ID_SIM = /^(acct|pi|pm|tr|trr|re|po|dp|file|cus|seti)_sim_/;
export const esIdSim = (id: string | null | undefined): boolean => !!id && ID_SIM.test(id);
export const haySimulador = (): boolean => ENTORNO !== "produccion";
export function modoDe(id: string | null | undefined): ModoPago {
  if (!id) return modoPago();
  if (esIdSim(id)) return haySimulador() ? "simulador" : "apagado";
  return llaveYa("STRIPE_SECRET_KEY") ? "stripe" : "apagado";
}
/* Una tarjeta (pm): la simulada va al simulador; la real, a Stripe si hay clave. Sin clave en el sandbox, al simulador (que la rechaza: «no es de prueba»,
   como siempre, sin guardarla ni mandarla a ningún lado). */
const modoPm = (pm: string): ModoPago => (esIdSim(pm) || llaveYa("STRIPE_SECRET_KEY") ? modoDe(pm) : modoPago());
/* Lo que se contesta cuando el id de la tarjeta y el de la cuenta son de lados distintos (nunca se manda una tarjeta simulada a Stripe). */
const MEZCLA = { es: "Esa tarjeta no sirve para este negocio. Elige otra.", en: "That card does not work for this business. Choose another." };
/* El código de una operación que no tiene a dónde ir: «modo» (el id es del otro lado: simulado en producción, o real sin clave en el sandbox) o «apagado». */
const sinLado = (id: string): "modo" | "apagado" => (esIdSim(id) || haySimulador() ? "modo" : "apagado");
/* 9 dic (revisión de modo por cuenta) · Un cobro de la plataforma que después sale en transferencia (boletos → el organizador; tramos → el repartidor): la
   tarjeta que paga y la cuenta que recibe tienen que ser del MISMO lado, o la transferencia saldría de un saldo que nunca recibió ese dinero (un cobro
   simulado pagado con dinero de prueba de Stripe, o al revés). Los dos con un lado que existe en este entorno. */
export function mismoLado(pm: string | null | undefined, cuenta: string | null | undefined): boolean {
  if (!pm || !cuenta) return false;
  const m = modoDe(pm);
  return m !== "apagado" && m === modoDe(cuenta);
}

/* 9al-3 (BQ) · aNombreDe: la cuenta a cuyo nombre salió (on_behalf_of), solo en un cobro con alcohol; la pone la pasarela misma
   (retener, cobrarFuera) en toda respuesta «ok» de un cobro a nombre del negocio, para anotarla (registrarRetencion). Sin alcohol no viene (lo de siempre). */
export type Retencion = { ok: true; pi: string; estado: "retenido" | "accion"; secreto?: string; marca: string | null; ultimos4: string | null; huella?: string | null; verificar?: Verificar; aNombreDe?: string }
  /* 24 dic (ADM-50) · definitivo: el banco (o Stripe, antes de mover nada) dijo que no; sin él, no se sabe y el mismo intento conserva su llave. */
  | { ok: false; codigo: string; mensaje: { es: string; en: string }; definitivo?: true; otraLlave?: true; /* no se sabe si quedó retenido */ sinSaber?: true };
/* 9k · 3-D Secure: lo que la hoja necesita para completar la verificación del banco (Stripe.js handleNextAction, o confirmCardPayment con la tarjeta
   guardada en una renovación fuera de sesión; en el sandbox, la verificación simulada). El monto es solo para mostrarlo: lo decidió el servidor. */
export type Verificar = { pi: string; secreto: string; monto: number; pm: string | null; vence: string; renovacion: boolean;
  /* 27 nov (LAUNCH 9q) · El depósito de una renta al recogerla (fuera de sesión): la hoja vuelve a confirmar con la tarjeta guardada, como la renovación. */
  renta?: boolean;
  /* 28 nov (LAUNCH 9q) · Con renta: es el COBRO de la renta (captura automática), no el depósito. La hoja lo dice; se confirma igual. */
  cobro?: boolean;
  /* 29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · De qué es el cobro que el banco pidió autenticar cuando no es la renta al recoger:
     «un día más» (con renta y cobro, en sesión), los días tarde (con renta y cobro, por el aviso) o el mes del plan del Hogar (kind 'plan', por el aviso).
     La hoja lo dice y lo vuelve a confirmar con la tarjeta guardada, como la renovación.
     29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · «patrocinio»: la renovación sola de un patrocinio de negocio o de evento (kind
     'patrocinio', por el aviso a quien lo pagó), igual. */
  que?: "dia" | "tarde" | "plan" | "patrocinio" };
/* Quién paga (para guardar la verificación pendiente a su nombre: solo esa persona la completa). Sin esto, un «requires_action» sigue como antes. */
export type Quien = { id: string; negocio?: string | null; ciudad?: string | null };
export type EstadoCuenta = { cargos: boolean; pagos: boolean; pide: string[]; banco: string | null };
/* 25 nov · Lo que contesta una captura (cobrar, capturarPlataforma): cobrado viene cuando el intento YA estaba capturado (un reintento, o una captura cuya
   respuesta se perdió): es lo que Stripe capturó de verdad, y quien llama anota ese monto (puede no ser el que pidió). */
export type Captura = { ok: true; cobrado?: number } | { ok: false; codigo: string };
/* 25 nov · Lo que contesta liberar: soltada, o no (con el código), o «estaba cobrado» (cobrado: lo que Stripe capturó, en centavos). */
export type Liberacion = { ok: true } | { ok: false; codigo: string; cobrado?: number };
/* El intento ya no se podía cancelar: lo que dice su estado. Sin intento en el simulador: nada retenido (como antes). */
function liberacionDe(x: { estado: string; capturado: number } | null, sim: boolean): Liberacion {
  if (!x) return sim ? { ok: true } : { ok: false, codigo: "red" };
  if (x.estado === "canceled" || x.estado === "failed" || x.estado === "requires_payment_method") return { ok: true };
  if (x.estado === "succeeded") return { ok: false, codigo: "succeeded", cobrado: Math.max(0, Math.round(x.capturado)) };
  return { ok: false, codigo: x.estado };
}

const RECHAZO: Record<string, [string, string]> = {
  card_declined: ["Tu banco la rechazó. Prueba con otra tarjeta.", "Your bank declined it. Try another card."],
  insufficient_funds: ["Tu banco dice que no hay fondos suficientes. Prueba con otra tarjeta.", "Your bank says there are not enough funds. Try another card."],
  expired_card: ["Esa tarjeta ya venció. Prueba con otra.", "That card has expired. Try another."],
  incorrect_cvc: ["El código de seguridad no coincide. Revísalo.", "The security code does not match. Check it."],
  processing_error: ["Tu banco no respondió. Prueba de nuevo en un momento.", "Your bank did not respond. Try again in a moment."],
  // 28 nov · Un cobro fuera de sesión que el banco pide autenticar sin una verificación a nombre de quien paga (pasarela.cobrarFuera sin `usuario`).
  authentication_required: ["Tu banco pide una verificación extra. Prueba con otra tarjeta.", "Your bank asks for an extra verification. Try another card."],
};
const traducir = (codigo: string | null): { es: string; en: string } => { const x = RECHAZO[codigo ?? ""] ?? RECHAZO.card_declined!; return { es: x[0], en: x[1] }; };

/* ── Simulador (solo sandbox): tarjetas de prueba como las de Stripe. El número nunca llega al servidor: el navegador
   manda pm_sim_<marca>_<últimos4>. 0002 = rechazada · 9995 = sin fondos · 0069 = vencida · el resto, aprobada. ── */
const SIM_PM = /^pm_sim_(visa|mc|amex|disc)_(\d{4})(?:_[0-9a-f]{8})?$/;
/* C-7b · Las carteras del simulador: pm_sim_apple_visa_4242, pm_sim_google_mc_4444 (una tarjeta detrás, con sus mismos números de prueba) y pm_sim_cashapp_0000
   (sin tarjeta: siempre se aprueba en su app, como en Stripe). Solo entran en un pago que declara su cartera (retener › cartera). */
export type Cartera = "apple" | "google" | "cashapp";
const SIM_CARTERA = /^pm_sim_(?:(apple|google)_(visa|mc|amex|disc)|(cashapp))_(\d{4})$/;
const leerSim = (pm: string): { marca: string | null; l4: string | null; n: string; cartera: Cartera | null } | null => {
  const m = SIM_PM.exec(pm), w = m ? null : SIM_CARTERA.exec(pm);
  if (m) return { marca: m[1]!, l4: m[2]!, n: m[2]!, cartera: null };
  return !w ? null : w[3] ? { marca: null, l4: null, n: w[4]!, cartera: "cashapp" } : { marca: w[2]!, l4: w[4]!, n: w[4]!, cartera: w[1] as Cartera };
};
function simRechazo(l4: string) { return l4 === "0002" ? "card_declined" : l4 === "9995" ? "insufficient_funds" : l4 === "0069" ? "expired_card" : null; }
/* 9k · 4000 0027 6000 3184: el banco SIEMPRE pide 3-D Secure (como la tarjeta de prueba de Stripe). 28 nov · También en el cobro fuera de sesión con
   captura automática (cobrarFuera: el cobro de la renta al recoger, el plan del Hogar), como Stripe con esa tarjeta en todo cobro. */
const SIM_3DS = "3184";
/* 9t5 · Lo que Stripe no tiene como tarjeta de prueba y el sandbox necesita para ensayar «sin respuesta» en un cobro fuera de sesión:
   ···· 0404 = la pasarela no contesta y nada sale (cada intento, igual); ···· 0408 = el cobro SÍ sale pero la respuesta se pierde (el primer intento con
   esa llave no contesta; el siguiente con la misma llave dice «hecho», como Stripe con Idempotency-Key). 25 nov · También la captura de lo retenido con
   esas tarjetas (pasarela.cobrar): 0404 no captura; 0408 captura y no contesta. */
/* ···· 0416 = en sesión, la retención SÍ sale y su respuesta se pierde (el siguiente intento con la misma llave dice «retenido»): 0404 y 0408 retienen normal, para ensayar la captura. */
const SIM_CALLA = "0404", SIM_COBRA_Y_CALLA = "0408", SIM_RETIENE_Y_CALLA = "0416";
const SIN_RESPUESTA_SIM = { es: "Tu banco no respondió. Prueba de nuevo en un momento.", en: "Your bank did not respond. Try again in a moment." };
/* 9k · La huella simulada (card.fingerprint): la misma marca y los mismos 4 dan la misma huella en cualquier cuenta, como una tarjeta física. */
export const huellaSim = (marca: string, l4: string) => `fpsim${createHash("sha256").update(`tl-sim-card:${marca}:${l4}`).digest("hex").slice(0, 20)}`;
const huellaDePm = (pm: string) => { const m = SIM_PM.exec(pm); return m ? huellaSim(m[1]!, m[2]!) : null; };
const VOLVER = () => `${(process.env.TOLATINO_URL || "https://pruebas.tolatino.com").replace(/\/$/, "")}/cuenta`;
const secretoSim = (pi: string) => `${pi}_secret_sim`;

/* 9k · La verificación pendiente o hecha de este cobro (por la llave que manda el flujo). */
async function accionPrevia(base: string) {
  return (await db().query<{ pi: string; status: string; viva: boolean; n: number; vence: string; pm: string | null; monto: number }>(
    `select pi, status, expires_at > now() as viva, (select count(*)::int from payment_actions where base_idem = $1::text) as n, pm, amount_cents as monto,
            to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence
       from payment_actions where base_idem = $1::text order by created_at desc limit 1`, [base])).rows[0] ?? null;
}
/* 27 nov (LAUNCH 9q) · kind 'renta' (el depósito de una renta al recogerla, fuera de sesión) lleva su operación (op): al confirmarla la renta sigue sola y,
   si vence, se aplica el fallo de siempre (lib/pagos/verificacion.ts). */
/* 29 nov (LAUNCH 9q) · kind 'plan' (el mes del plan del Hogar, fuera de sesión) también lleva su operación; que: de qué es el cobro (Verificar › que).
   29 nov (0247) · kind 'patrocinio' (la renovación sola de un patrocinio): sin operación (el cobro es de To'Latino), con el negocio que paga y su tarjeta. */
async function registrarAccion(x: { pi: string; base: string; idem: string; quien: Quien; kind: "en_sesion" | "renovacion" | "renta" | "plan" | "patrocinio"; monto: number; pm: string | null; secreto: string; minutos?: number; op?: string | null; que?: Verificar["que"] }): Promise<Verificar> {
  const r = (await db().query<{ vence: string }>(
    `insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, expires_at, operation_id)
     values ($1::text, $2::text, $3::text, $4::uuid, $5::text, $6::text, $7::text, $8::int, $9::text, now() + make_interval(mins => coalesce($10::int, cfg_int('verificacion_min'))), $11::bigint)
     on conflict (pi) do update set pi = excluded.pi
     returning to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence`,
    [x.pi, x.base, x.idem, x.quien.id, x.quien.negocio ?? null, x.quien.ciudad ?? null, x.kind, x.monto, x.pm && /^pm_[A-Za-z0-9_]{3,200}$/.test(x.pm) ? x.pm : null, x.minutos ?? null, x.op ?? null])).rows[0]!;
  return { pi: x.pi, secreto: x.secreto, monto: x.monto, pm: x.pm, vence: r.vence, renovacion: x.kind === "renovacion", ...(x.kind === "renta" ? { renta: true, ...(esCobroRenta(x.base) ? { cobro: true } : {}) } : {}),
    ...(x.que ? { que: x.que } : {}) };
}
export { registrarAccion };
/* 24 dic · Una llave cuya retención se soltó o caducó: queda anotada con su intento ('soltada') y accionPrevia da otra llave (base-vN) a quien la vuelva a usar. Una por intento, repetible. */
async function anotarGastada(x: { pi: string; base: string; quien: Quien; monto: number; pm?: string | null }): Promise<void> {
  const u = await db().query(`update payment_actions set status = 'soltada' where pi = $1::text and status in ('pendiente', 'verificada')`, [x.pi]);
  if (!u.rowCount) await db().query(
    `insert into payment_actions (pi, base_idem, idem, user_id, business_id, city_id, kind, amount_cents, pm, status, expires_at, done_at)
     values ($1::text, $2::text, 'gastada-' || $1::text, $3::uuid, $4::text, $5::text, 'en_sesion', $6::int, $7::text, 'soltada', now(), now()) on conflict do nothing`,
    [x.pi, x.base, x.quien.id, x.quien.negocio ?? null, x.quien.ciudad ?? null, x.monto, x.pm && /^pm_[A-Za-z0-9_]{3,200}$/.test(x.pm) ? x.pm : null]);
}
/* 28 nov (LAUNCH 9q) · De una verificación 'renta': la del COBRO de la renta lleva la base `<llave de la intención>-cobro`; la del depósito, `<llave>-dep`. */
export const esCobroRenta = (base: string) => base.endsWith("-cobro");
const VERIFICAR_MSG = { es: "Tu banco pide confirmar que eres tú. Confírmalo para seguir.", en: "Your bank asks you to confirm it is you. Confirm it to continue." };
const simId = (p: string) => `${p}_sim_${randomBytes(9).toString("hex")}`;

// fuera: la persona no está en la app (renovar una retención de más de 7 días con su tarjeta guardada).
// verif: de qué es la verificación si el banco la pide (27 nov, LAUNCH 9q: el depósito de una renta al recogerla, con su operación); sin él, 'en_sesion'.
/* 9al-3 (BQ, plan alcohol §5) · aNombreDe: con alcohol, el cobro sale a nombre del negocio (on_behalf_of) además del destino y la comisión de siempre. Stripe
   pide que sea la MISMA cuenta que transfer_data.destination en un cobro con tarjeta: con otra cuenta no sale nada (código «a_nombre_de»). Un vendedor es
   otro cobro: lleva su propia llave (`<idem>-a-<cuenta>`), así un intento (o una verificación del banco) de un vendedor nunca se reusa para otro. Sin él,
   nada cambia: ni un parámetro ni un byte de lo que se manda a Stripe; en el simulador, la misma fila con on_behalf_of null. Quién lo decide:
   lib/cobros.ts › retenerPedido (y lo heredan el extra por peso y la renovación); la base lo exige en payments (0441, payments_alcohol_obo). */
type InRetener = { centavos: number; comision: number; destino: string; pm: string; cliente?: string | null; idem: string; pago?: string; meta: Record<string, string>; fuera?: boolean; usuario?: Quien; verif?: { kind: "renta"; op: string }; cartera?: Cartera | null /* C-7b · la que ya comprobó carteras › carteraVale */; aNombreDe?: string | null };
const ACCT = /^acct_[A-Za-z0-9_-]{1,200}$/;
/* 9al-3 · El vendedor pedido: null (lo de siempre), la cuenta (= el destino), o «malo» (otra cuenta o un id que no es de cuenta: no se manda nada). */
const vendedor = (aNombreDe: string | null | undefined, destino: string): string | null | "malo" => (aNombreDe == null ? null : ACCT.test(aNombreDe) && aNombreDe === destino ? aNombreDe : "malo");
const A_NOMBRE_DE_MAL = { es: "No pudimos preparar el cobro de este negocio. Prueba de nuevo en un momento.", en: "We could not prepare this business's charge. Try again in a moment." };
/* 9al-3 · La llave de un cobro a nombre de un vendedor (la de siempre sin él). cobros › retenerPedido busca con la misma forma la verificación de antes. */
const llaveDeVendedor = (idem: string, obo: string | null) => (obo ? `${idem}-a-${obo}` : idem);
/* La evidencia de una disputa con los nombres de campo de Stripe (la prueba de contrato los compara con el objeto disputa
   de la especificación: stripe-mock no valida los campos dentro de «evidence»). */
export type ArchivosEvidencia = { recibo?: string; conversacion?: string; entrega?: string; otro?: string };
export function evidenciaStripe(e: { texto: string; producto: string; cliente: string; fecha: string; envio?: string | null; cita?: boolean /* un servicio dado, no un envío */; archivos?: ArchivosEvidencia }) {
  const a = e.archivos ?? {};
  // 9k · Los archivos subidos por la API de archivos (file_…): recibo, conversación con el cliente y la constancia de entrega.
  return { uncategorized_text: e.texto.slice(0, 20000), product_description: e.producto.slice(0, 20000), customer_name: e.cliente, service_date: e.fecha, ...(e.envio ? { shipping_address: e.envio.slice(0, 500) } : {}),
    ...(a.recibo ? { receipt: a.recibo } : {}), ...(a.conversacion ? { customer_communication: a.conversacion } : {}), ...(a.entrega ? (e.cita ? { service_documentation: a.entrega } : { shipping_documentation: a.entrega }) : {}), ...(a.otro ? { uncategorized_file: a.otro } : {}) };
}
/* E1 · El calendario de los pagos al banco de una cuenta conectada (de un negocio o de una silla): semanal los martes (decisión del fundador; Configuración ›
   Dinero «pagos_banco_dia», fija), o manual mientras el Super Admin los pausa; y siempre debit_negative_balances (LAUNCH 966: un saldo negativo se recupera
   de su banco). Lo fijan cuentaCrear y cuentaPagos; las cuentas que ya existían lo reciben por el barrido de las pausas (0321 las marca; pagos-banco ›
   sincronizarPausas). Guardián calendarioDeCuentas.
   LAUNCH 877 · delay_days «minimum» (la especificación de Stripe: «the number of days CHARGE funds are held before being paid out… default is minimum»):
   lo de los cobros con destino nunca espera más de lo mínimo del país. La transferencia del lunes al organizador sale del saldo DISPONIBLE de la plataforma
   (sin source_transaction: la especificación dice que solo con source_transaction lo transferido espera a que el cobro esté disponible), así que llega
   disponible y entra en el pago del martes. modo-prueba.cjs lo comprueba en Stripe (transferencia → saldo disponible de la cuenta). */
export const CALENDARIO = (pausar: boolean) => ({ schedule: pausar ? { interval: "manual" } : { interval: "weekly", weekly_anchor: "tuesday", delay_days: "minimum" }, debit_negative_balances: true });
/* E1 (LAUNCH 875) · El costo de la tarjeta en el simulador: la tarifa estándar de Stripe en EE. UU. (2.9 % + 30 ¢). El mismo número es el estimado del
   libro cuando Stripe todavía no lo dijo (lib/costo-tarjeta.ts › estimado). */
export const costoSim = (capturado: number) => (capturado > 0 ? Math.round(capturado * 0.029) + 30 : 0);
type BalanceTx = { fee?: number; fee_details?: { type?: string; amount?: number }[] };
/* Lo que Stripe se quedó de un cargo, de su balance_transaction expandido: la suma de «stripe_fee» (sin la comisión de To'Latino ni impuestos de terceros);
   sin desglose, `fee`. null = todavía no hay balance_transaction (o no vino expandido); undefined = vino con una forma que no se entiende. */
function feeDe(bt: BalanceTx | string | null | undefined): number | null | undefined {
  if (!bt || typeof bt !== "object") return null;
  // Con desglose, solo lo de Stripe; un desglose sin «stripe_fee» no se entiende (undefined: «no contestó»), nunca bt.fee (traería la comisión de To'Latino).
  const conDesglose = Array.isArray(bt.fee_details) && bt.fee_details.length > 0;
  const det = conDesglose ? bt.fee_details!.filter((d) => d && d.type === "stripe_fee") : null;
  if (det && !det.length) return undefined;
  const f = det ? det.reduce((s, d) => s + Number(d.amount), 0) : Number(bt.fee);
  return Number.isFinite(f) && f >= 0 ? Math.round(f) : undefined;
}
/* 24 dic (ADM-50) · Un «no» definitivo: el banco rechazó la tarjeta, o Stripe no aceptó lo pedido. Nunca un corte ni una llave de acceso mala (401, 403). Un 5xx o una llave repetida con
   otros datos no dicen qué pasó, y Stripe repetiría lo mismo a esa llave: el siguiente toque pregunta primero y estrena otra (otraLlave). */
const noDefinitivo = (e: ErrorStripe | null): { definitivo?: true; otraLlave?: true } => (e && (e.tipo === "idempotency_error" || e.estado >= 500) ? { otraLlave: true }
  : e && (e.tipo === "card_error" || e.tipo === "invalid_request_error") && ![401, 403, 409, 429].includes(e.estado) ? { definitivo: true } : {});
/* Soltar lo de un intento anterior, por la regla de siempre (cobros › soltarVerificacion: cancela también la verificación del banco; alerta si no se suelta): nunca lo que ya respalda una compra guardada. */
const QUE_SUELTA = { es: "Un intento anterior de pagar (la persona volvió a intentarlo)", en: "An earlier attempt to pay (the person tried again)" };
async function soltarIntento(pi: string, x: { monto: number; persona: string }): Promise<boolean> {
  const { qAcceso } = await import("../acceso-db");
  if ((await qAcceso({ sistema: "cobros" }, `select 1 from payments where stripe_payment_intent = $1::text union all select 1 from sponsorship_payments where pi = $1::text limit 1`, [pi])).rowCount) return false;
  const C = await import("../cobros"), k = { que: QUE_SUELTA, monto: x.monto, persona: x.persona };
  return (await C.soltarVerificacion(pi, k)).e === "liberada";
}
/* La verificación del banco por otro monto (cambió lo que reserva con la misma clave) no paga este: se suelta y es otro intento. Falso: no se pudo soltar todavía. */
async function soltarPrevioDeOtroMonto(base: string, centavos: number, persona: string): Promise<boolean> {
  const a = await accionPrevia(base);
  if (!a || a.monto === centavos || (a.status !== "pendiente" && a.status !== "verificada")) return true;
  return soltarIntento(a.pi, { monto: a.monto, persona });
}
/* 24 dic (1144) · Una verificación del banco que nació para la cuenta de un dueño anterior no paga al de hoy: se suelta y es otro intento. */
async function soltarOtraCuenta(base: string, destino: string, persona: string): Promise<boolean> {
  const a = await accionPrevia(base);
  if (!a || (a.status !== "pendiente" && a.status !== "verificada")) return true;
  const d = (await db().query<{ d: string | null }>(`select destination as d from card_attempts where payment_intent = $1 order by card_attempts.id desc limit 1`, [a.pi])).rows[0]?.d;
  return !d || d === destino || soltarIntento(a.pi, { monto: a.monto, persona });
}
/* 24 dic (S-100) · Las otras verificaciones del banco del MISMO pago que siguen vivas (con otra tarjeta, por otro monto, o de otra pregunta de «Algo más»): se sueltan antes de retener,
   para que nunca queden dos retenciones. `pago` es el principio de la llave que comparten; si quien llama no lo dice, lo que va antes de la tarjeta. Falso: alguna no se pudo soltar todavía. */
async function soltarOtrasDelPago(x: { idem: string; pm: string; centavos: number; pago?: string }, persona: string): Promise<boolean> {
  const n = x.idem.indexOf(x.pm.slice(-24)), pago = x.pago ?? (n > 0 ? x.idem.slice(0, n) : "");
  if (pago.length < 8 || !x.idem.startsWith(pago)) return true;
  const { qAcceso } = await import("../acceso-db");
  const L = (await qAcceso<{ pi: string; monto: number }>({ sistema: "cobros" },
    `select a.pi, a.amount_cents as monto from payment_actions a
      where a.user_id = $1::uuid and a.kind = 'en_sesion' and a.status in ('pendiente', 'verificada') and left(a.base_idem, char_length($2::text)) = $2::text and (a.base_idem <> $3::text or a.amount_cents <> $4::int)
        and not exists (select 1 from payments p where p.stripe_payment_intent = a.pi) and not exists (select 1 from sponsorship_payments s where s.pi = a.pi)
      order by a.created_at limit 20`, [persona, pago, x.idem, x.centavos])).rows;
  for (const a of L) if (!(await soltarIntento(a.pi, { monto: a.monto, persona }))) return false;
  return true;
}
/* 24 dic (S-100) · Lo que el banco autorizó no es lo que se pide ahora: no se da por retenido. Si es una retención recién hecha, el siguiente toque pregunta qué fue y estrena llave (otraLlave); si es una verificación de antes, la suelta el barrido al vencer. */
const OTRO_MONTO = { ok: false as const, codigo: "otro_monto", otraLlave: true as const, mensaje: { es: "El monto de este pago cambió. Vuelve a tocar para pagar el de ahora.", en: "The amount of this payment changed. Tap again to pay the current one." } };
/* S-100 · Stripe no captura más de lo autorizado (docs.stripe.com/api/payment_intents/capture: un monto no válido es un error); el simulador tampoco. */
const CAPTURA_DE_MAS = { ok: false as const, codigo: "amount_too_large" };
const mirarIntento = {
  intento: (pi: string) => pasarela.intento(pi), soltar: (pi: string, x: { monto: number; persona: string }) => soltarIntento(pi, x), simulada: (pm: string) => modoPm(pm) === "simulador",
  buscar: (ref: string, pm: string) => pasarela.buscarCobro(ref, { retencion: true, via: pm }),
};
/* 25 dic · El barrido: los intentos que el banco no contestó y nadie volvió a tocar (intento-tarjeta › sinRespuesta). */
export const barrerSinRespuesta = (): Promise<number> => sinRespuesta(mirarIntento);
export const pasarela = {
  modo: modoPago,
  /* 9 dic (modo por cuenta) · El modo de algo que ya tiene id (una cuenta, un cobro, una tarjeta), y si el simulador existe (fuera de producción). */
  modoDe,
  haySimulador,
  /* Una cuenta de cobro que sí puede cobrar en este entorno (la simulada fuera de producción; la real, con clave); si no, null. */
  cuentaUsable: (a: string | null | undefined): string | null => (a && modoDe(a) !== "apagado" ? a : null),
  /* La tarjeta y la cuenta que recibe, del mismo lado (mismoLado), y lo que se contesta si no (código «modo»). */
  mismoLado,
  mezcla: MEZCLA,
  /* Qué cuentas pueden cobrar en este entorno, para una consulta SQL que no puede llamar a modoDe por fila: las simuladas, las reales, ambas o ninguna. */
  lados: (): "ambos" | "simulador" | "stripe" | "apagado" => {
    const k = !!llaveYa("STRIPE_SECRET_KEY");
    return haySimulador() ? (k ? "ambos" : "simulador") : k ? "stripe" : "apagado";
  },

  async retener(x: InRetener): Promise<Retencion> {
    { const rv = await pagoRevision(); if (rv) return { ok: false, codigo: "revision", mensaje: rv }; }
    if (metaSinCobro(x.meta)) return { ok: false, codigo: "apagado", mensaje: { es: "El pago con tarjeta no está disponible. Paga en el lugar.", en: "Card payment is not available. Pay on site." } };
    const obo = vendedor(x.aNombreDe, x.destino);
    if (obo === "malo") return { ok: false, codigo: "a_nombre_de", mensaje: A_NOMBRE_DE_MAL };
    const pedido = x;
    if (obo) x = { ...x, idem: llaveDeVendedor(x.idem, obo) };
    // 24 dic · La llave trajo una retención que ya no está (se soltó o caducó): se anota gastada y se retiene de nuevo con la llave que sigue. Sin quien paga no hay a nombre de quién
    // anotarla: se dice que no, nunca «retenido».
    const otraVez = async (pi: string): Promise<Retencion> => {
      if (!x.usuario) return { ok: false, codigo: "canceled", mensaje: traducir("processing_error") };
      await anotarGastada({ pi, base: x.idem, quien: x.usuario, monto: x.centavos, pm: x.pm });
      return this.retener(pedido);
    };
    // 9al-3 · Toda respuesta «ok» dice a nombre de quién salió (aNombreDe): Stripe, el simulador y la verificación previa del mismo cobro (su llave ya
    // lleva al vendedor). Quien la anota (cobros › registrarRetencion, el extra por peso) la toma de aquí. Sin alcohol, la misma respuesta de siempre.
    const r = await (async (): Promise<Retencion> => {
    // 9k · 3-D Secure: si este mismo cobro ya pidió verificar, se sigue donde quedó (pendiente → la hoja otra vez; verificada → retenido, sin cobrar
    // otra vez); si venció o falló, es un intento nuevo con otra llave.
    if (x.usuario && !x.fuera && !(await soltarPrevioDeOtroMonto(x.idem, x.centavos, x.usuario.id))) return { ok: false, codigo: "sin_respuesta", mensaje: ESPERA_BANCO };
    if (x.usuario && !x.fuera && !(await soltarOtraCuenta(x.idem, x.destino, x.usuario.id))) return { ok: false, codigo: "sin_respuesta", mensaje: ESPERA_BANCO };
    if (x.usuario && !x.fuera && !(await soltarOtrasDelPago(x, x.usuario.id))) return { ok: false, codigo: "sin_respuesta", mensaje: ESPERA_BANCO };
    const v = await this.verificacionPrevia(x.idem, !!x.usuario, x.centavos);
    if (v && "r" in v) return v.r;
    const I = await empezarIntento(x, v?.idem ?? x.idem, mirarIntento);
    if (!I.ok) return I;
    const idem = I.i.idem; x = { ...x, meta: I.i.meta };
    return cerrarIntento(I.i, await (async (): Promise<Retencion> => {
    // 9 dic (modo por cuenta) · El modo es el de la cuenta del negocio (destino): acct_sim_ al simulador aunque haya clave; una real, a Stripe.
    const modo = modoDe(x.destino);
    if (modo === "simulador") {
      const m = leerSim(x.pm);
      if (!m || m.cartera !== (x.cartera ?? null)) return { ok: false, codigo: "card_declined", mensaje: { es: "Esa tarjeta no es de prueba. En el sandbox usa 4242 4242 4242 4242.", en: "That is not a test card. In the sandbox use 4242 4242 4242 4242." }, definitivo: true };
      const id = `pi_sim_${idem}`, h = m.marca && m.l4 ? huellaSim(m.marca, m.l4) : null, ve = { marca: m.marca, ultimos4: m.l4, huella: h };
      const ya = (await db().query<{ id: string; status: string; monto: number }>(`select id, status, amount_cents as monto from sim_intents where id = $1`, [id])).rows[0];
      if (ya && ya.monto !== x.centavos) return { ok: false, codigo: "idempotency_error", mensaje: traducir(null), otraLlave: true }; // S-100 · como Stripe: la misma llave con otro monto es un error
      if (ya?.status === "canceled") return otraVez(ya.id);
      if (ya && ya.status !== "requires_action") return ya.status === "failed" ? { ok: false, codigo: "card_declined", mensaje: traducir("card_declined"), definitivo: true } : { ok: true, pi: ya.id, estado: "retenido", ...ve };
      // 9t6 · La renovación fuera de sesión (fuera) ensaya «sin respuesta» como los cobros: ···· 0404 nada sale; ···· 0408 la retención sale y la respuesta
      // se pierde (el siguiente intento con la misma llave dice «retenido», como Stripe con Idempotency-Key).
      if (x.fuera && m.n === SIM_CALLA) return { ok: false, codigo: "red", mensaje: SIN_RESPUESTA_SIM };
      const r = simRechazo(m.n), pide = m.n === SIM_3DS || m.cartera === "cashapp";
      // 9al-3 · Con el vendedor como Stripe (on_behalf_of; null sin alcohol).
      if (!ya) await db().query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, card, on_behalf_of, metadata) values ($1, $2, $3, $4, $5, $6, $8, $7::jsonb) on conflict (id) do nothing`,
        [id, x.centavos, x.comision, x.destino, r ? "failed" : pide ? "requires_action" : "requires_capture", x.pm, JSON.stringify(x.meta), obo]);
      if (x.fuera && m.n === SIM_COBRA_Y_CALLA) return { ok: false, codigo: "red", mensaje: SIN_RESPUESTA_SIM };
      if (!x.fuera && !ya && m.n === SIM_RETIENE_Y_CALLA) return { ok: false, codigo: "red", mensaje: SIN_RESPUESTA_SIM }; // S-144
      if (r) return { ok: false, codigo: r, mensaje: traducir(r), definitivo: true };
      if (pide) return { ok: true, pi: id, estado: "accion", secreto: secretoSim(id), ...ve,
        verificar: x.usuario ? await registrarAccion({ pi: id, base: x.idem, idem, quien: x.usuario, kind: x.verif?.kind ?? "en_sesion", op: x.verif?.op, monto: x.centavos, pm: x.pm, secreto: secretoSim(id) }) : undefined };
      return { ok: true, pi: id, estado: "retenido", ...ve };
    }
    if (modo === "apagado") return { ok: false, codigo: "apagado", mensaje: { es: "El pago con tarjeta no está disponible. Paga en el local.", en: "Card payment is not available. Pay at the store." } };
    if (modoPm(x.pm) !== "stripe") return { ok: false, codigo: "modo", mensaje: MEZCLA }; // nunca una tarjeta simulada hacia Stripe
    try {
      const eco: { repetida?: boolean } = {};
      const pi = await stripe<{ id: string; status: string; amount?: number; client_secret: string; payment_method?: { card?: { brand?: string; last4?: string; fingerprint?: string } } }>("POST", "/v1/payment_intents", {
        amount: x.centavos, currency: "usd", capture_method: "manual", confirm: true, payment_method: x.pm, customer: x.cliente ?? undefined, off_session: x.fuera ? true : undefined,
        // Tarjeta y billeteras, sin salir de la app. El dinero va al negocio (destino) y To'Latino cobra su comisión.
        // C-7b · Cash App se aprueba en su app: Stripe la saca de «allow_redirects: never» y pide a dónde volver.
        ...(x.cartera === "cashapp" ? { payment_method_types: ["cashapp"], return_url: VOLVER() } : { automatic_payment_methods: { enabled: true, allow_redirects: "never" } }),
        application_fee_amount: x.comision, transfer_data: { destination: x.destino },
        // 9al-3 · Con alcohol, a nombre del negocio (la misma cuenta que el destino); sin alcohol, undefined: el formulario no lo manda (lo de siempre).
        on_behalf_of: obo ?? undefined, metadata: x.meta, expand: ["payment_method"],
      }, { idem: `ret-${idem}`, eco });
      if (eco.repetida && pi.status === "requires_capture" && (await this.intento(pi.id))?.estado === "canceled") return await otraVez(pi.id);
      const card = pi.payment_method?.card;
      if (pi.amount !== undefined && pi.amount !== x.centavos) return OTRO_MONTO;
      if (pi.status === "requires_capture") return { ok: true, pi: pi.id, estado: "retenido", marca: card?.brand ?? null, ultimos4: card?.last4 ?? null, huella: card?.fingerprint ?? null };
      if (pi.status === "requires_action") return { ok: true, pi: pi.id, estado: "accion", secreto: pi.client_secret, marca: card?.brand ?? null, ultimos4: card?.last4 ?? null, huella: card?.fingerprint ?? null,
        verificar: x.usuario ? await registrarAccion({ pi: pi.id, base: x.idem, idem, quien: x.usuario, kind: x.verif?.kind ?? "en_sesion", op: x.verif?.op, monto: x.centavos, pm: x.pm, secreto: pi.client_secret }) : undefined };
      return { ok: false, codigo: pi.status, mensaje: traducir(null), ...(pi.status === "requires_payment_method" || pi.status === "canceled" ? { definitivo: true as const } : {}) };
    } catch (e) {
      const err = e instanceof ErrorStripe ? e : null;
      // 27 nov (LAUNCH 9q) · Fuera de sesión, el banco que pide autenticar contesta «authentication_required» con el PaymentIntent (como cobrarDirecto): con
      // quien paga, la verificación queda a su nombre y la hoja la vuelve a confirmar con la tarjeta guardada (nunca se da por un «no» del banco).
      if (x.fuera && x.usuario && err?.codigo === "authentication_required" && err.intento?.id) {
        const sec = err.intento.client_secret ?? "";
        return { ok: true, pi: err.intento.id, estado: "accion", secreto: sec, marca: null, ultimos4: null, huella: null,
          verificar: await registrarAccion({ pi: err.intento.id, base: x.idem, idem, quien: x.usuario, kind: x.verif?.kind ?? "en_sesion", op: x.verif?.op, monto: x.centavos, pm: x.pm, secreto: sec }) };
      }
      return { ok: false, codigo: err?.rechazo ?? err?.codigo ?? "error", mensaje: err?.tipo === "red" ? traducir("processing_error") : traducir(err?.rechazo ?? err?.codigo ?? null), ...noDefinitivo(err) };
    }
    })());
    })();
    return r.ok && obo ? { ...r, aNombreDe: obo } : r;
  },

  /* 6c · Boletos: el cobro queda en la plataforma (sin destino ni comisión en el cargo) con `transfer_group` = el evento; al
     organizador se le transfiere después de la fecha, neto de comisión (6e). Así cancelar siempre devuelve el 100 % (fase6 §3, §6 #2).
     Retener (captura manual) y luego capturar, como el resto de la app; idempotente por `idem` (el apartado y la tarjeta). */
  /* 9w-12c · `guardar` (con la persona en la app): la tarjeta queda lista en su cliente para cobrar después sin ella (setup_future_usage «off_session»;
     solo con cliente). `fuera`: el cobro va sin la persona (off_session), con una tarjeta ya guardada. En el simulador quedan en la metadata del intento
     (tl_guardar, tl_fuera) para que las pruebas lo vean. */
  async retenerPlataforma(x: { centavos: number; pm: string; cliente?: string | null; idem: string; grupo: string; meta: Record<string, string>; usuario?: Quien; guardar?: boolean; fuera?: boolean }): Promise<Retencion> {
    { const rv = await pagoRevision(); if (rv) return { ok: false, codigo: "revision", mensaje: rv }; }
    if (x.usuario && !x.fuera && !(await soltarPrevioDeOtroMonto(x.idem, x.centavos, x.usuario.id))) return { ok: false, codigo: "sin_respuesta", mensaje: ESPERA_BANCO };
    if (x.usuario && !x.fuera && !(await soltarOtrasDelPago(x, x.usuario.id))) return { ok: false, codigo: "sin_respuesta", mensaje: ESPERA_BANCO };
    const v = await this.verificacionPrevia(x.idem, !!x.usuario, x.centavos);
    if (v && "r" in v) return v.r;
    const I = await empezarIntento(x, v?.idem ?? x.idem, mirarIntento);
    if (!I.ok) return I;
    const idem = I.i.idem; x = { ...x, meta: I.i.meta };
    return cerrarIntento(I.i, await (async (): Promise<Retencion> => {
    // 9 dic (modo por cuenta) · Un cobro de la plataforma (sin cuenta de destino): el modo es el de la tarjeta (pm_sim_ al simulador; una real, a Stripe).
    const modo = modoPm(x.pm);
    if (modo === "simulador") {
      const m = SIM_PM.exec(x.pm);
      if (!m) return { ok: false, codigo: "card_declined", mensaje: { es: "Esa tarjeta no es de prueba. En el sandbox usa 4242 4242 4242 4242.", en: "That is not a test card. In the sandbox use 4242 4242 4242 4242." }, definitivo: true };
      const id = `pi_sim_${idem}`, h = huellaSim(m[1]!, m[2]!);
      const ya = (await db().query<{ status: string; monto: number }>(`select status, amount_cents as monto from sim_intents where id = $1`, [id])).rows[0];
      if (ya && ya.monto !== x.centavos) return { ok: false, codigo: "idempotency_error", mensaje: traducir(null), otraLlave: true }; // S-100 · como Stripe: la misma llave con otro monto es un error
      if (ya && ya.status !== "requires_action") return ya.status === "failed" ? { ok: false, codigo: "card_declined", mensaje: traducir("card_declined"), definitivo: true } : { ok: true, pi: id, estado: "retenido", marca: m[1]!, ultimos4: m[2]!, huella: h };
      // 4 dic (9w-2) · «Sin respuesta» como los demás cobros (9t5): ···· 0404 nada sale; ···· 0408 la retención sale y la respuesta se pierde (el siguiente
      // intento con la misma llave dice «retenido», como Stripe con Idempotency-Key).
      if (m[2] === SIM_CALLA) return { ok: false, codigo: "red", mensaje: SIN_RESPUESTA_SIM };
      const r = simRechazo(m[2]!), pide = m[2] === SIM_3DS;
      // 9w-2 · Con su metadata (como Stripe): el cobro de un tramo se busca por su tl_intencion igual que los demás.
      if (!ya) await db().query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, card, metadata) values ($1, $2, 0, 'tolatino', $3, $4, $5::jsonb) on conflict (id) do nothing`,
        [id, x.centavos, r ? "failed" : pide ? "requires_action" : "requires_capture", x.pm, JSON.stringify({ ...x.meta, ...(x.guardar ? { tl_guardar: "1" } : {}), ...(x.fuera ? { tl_fuera: "1" } : {}) })]);
      if (!ya && m[2] === SIM_COBRA_Y_CALLA) return { ok: false, codigo: "red", mensaje: SIN_RESPUESTA_SIM };
      if (r) return { ok: false, codigo: r, mensaje: traducir(r), definitivo: true };
      if (pide) return { ok: true, pi: id, estado: "accion", secreto: secretoSim(id), marca: m[1]!, ultimos4: m[2]!, huella: h,
        verificar: x.usuario ? await registrarAccion({ pi: id, base: x.idem, idem, quien: x.usuario, kind: "en_sesion", monto: x.centavos, pm: x.pm, secreto: secretoSim(id) }) : undefined };
      return { ok: true, pi: id, estado: "retenido", marca: m[1]!, ultimos4: m[2]!, huella: h };
    }
    if (modo === "apagado") return { ok: false, codigo: "apagado", mensaje: { es: "El pago con tarjeta no está disponible.", en: "Card payment is not available." } };
    try {
      const pi = await stripe<{ id: string; status: string; amount?: number; client_secret: string; payment_method?: { card?: { brand?: string; last4?: string; fingerprint?: string } } }>("POST", "/v1/payment_intents", {
        amount: x.centavos, currency: "usd", capture_method: "manual", confirm: true, payment_method: x.pm, customer: x.cliente ?? undefined,
        setup_future_usage: x.guardar && x.cliente && !x.fuera ? "off_session" : undefined, off_session: x.fuera ? true : undefined,
        automatic_payment_methods: { enabled: true, allow_redirects: "never" }, transfer_group: x.grupo, metadata: x.meta, expand: ["payment_method"],
      }, { idem: `bol-${idem}` });
      const card = pi.payment_method?.card;
      if (pi.amount !== undefined && pi.amount !== x.centavos) return OTRO_MONTO;
      if (pi.status === "requires_capture") return { ok: true, pi: pi.id, estado: "retenido", marca: card?.brand ?? null, ultimos4: card?.last4 ?? null, huella: card?.fingerprint ?? null };
      if (pi.status === "requires_action") return { ok: true, pi: pi.id, estado: "accion", secreto: pi.client_secret, marca: card?.brand ?? null, ultimos4: card?.last4 ?? null, huella: card?.fingerprint ?? null,
        verificar: x.usuario ? await registrarAccion({ pi: pi.id, base: x.idem, idem, quien: x.usuario, kind: "en_sesion", monto: x.centavos, pm: x.pm, secreto: pi.client_secret }) : undefined };
      return { ok: false, codigo: pi.status, mensaje: traducir(null), ...(pi.status === "requires_payment_method" || pi.status === "canceled" ? { definitivo: true as const } : {}) };
    } catch (e) {
      const err = e instanceof ErrorStripe ? e : null;
      return { ok: false, codigo: err?.rechazo ?? err?.codigo ?? "error", mensaje: err?.tipo === "red" ? traducir("processing_error") : traducir(err?.rechazo ?? err?.codigo ?? null), ...noDefinitivo(err) };
    }
    })());
  },
  /* Capturar lo retenido de un cobro de la plataforma (sin comisión en la captura: no hay destino). Idempotente. */
  async capturarPlataforma(pi: string, centavos: number): Promise<Captura> {
    if (modoDe(pi) === "apagado") return { ok: false, codigo: sinLado(pi) };
    if (pi.startsWith("pi_sim_")) {
      // 25 nov · Lo ya capturado no se vuelve a escribir (como Stripe): vuelve con lo que se capturó de verdad.
      // 4 dic (9w-2) · ···· 0404 no captura y no contesta; ···· 0408 captura y la respuesta se pierde (como pasarela.cobrar).
      const de = (await db().query<{ card: string | null; monto: number; status: string }>(`select card, amount_cents as monto, status from sim_intents where id = $1`, [pi])).rows[0], l4 = SIM_PM.exec(de?.card ?? "")?.[2];
      if (l4 === SIM_CALLA) return { ok: false, codigo: "red" };
      if (de?.status === "requires_capture" && centavos > de.monto) return CAPTURA_DE_MAS;
      const r = await db().query(`update sim_intents set status = 'succeeded', captured_cents = $2 where id = $1 and status = 'requires_capture'`, [pi, centavos]);
      if (r.rowCount) return l4 === SIM_COBRA_Y_CALLA ? { ok: false, codigo: "red" } : { ok: true };
      const s = (await db().query<{ status: string; captured_cents: number }>(`select status, captured_cents from sim_intents where id = $1`, [pi])).rows[0];
      return s?.status === "succeeded" ? { ok: true, cobrado: s.captured_cents } : { ok: false, codigo: s?.status ?? "no_existe" };
    }
    try { await stripe("POST", `/v1/payment_intents/${encodeURIComponent(pi)}/capture`, { amount_to_capture: centavos }, { idem: `cap-${pi}` }); return { ok: true }; }
    catch (e) {
      // Ya capturado (repetido) = bien; cancelado o vencido = no se cobró (se mira el estado, nunca se supone).
      if (e instanceof ErrorStripe && e.codigo === "payment_intent_unexpected_state") {
        const x = await stripe<{ status: string; amount_received: number }>("GET", `/v1/payment_intents/${encodeURIComponent(pi)}`).catch(() => null);
        return x?.status === "succeeded" ? { ok: true, cobrado: x.amount_received } : { ok: false, codigo: x?.status ?? "unexpected_state" };
      }
      return { ok: false, codigo: e instanceof ErrorStripe ? e.codigo ?? e.tipo : "error" };
    }
  },

  /* 6e · La liquidación del martes: transferir lo del organizador desde el saldo de la plataforma a su cuenta conectada (Stripe Transfers),
     con el `transfer_group` del evento. Idempotente por `idem` (la llave de la liquidación de esa fecha: una sola transferencia por fecha,
     también en el simulador). El monto lo decide la base (event_settlements); aquí solo se manda. */
  /* 9w-12o2 · Con `creado`: cuándo la creó Stripe (su «created»; en el simulador, la fila de sim_transfers), para fechar lo transferido con la hora de Stripe. */
  async transferir(x: { centavos: number; destino: string; grupo: string; idem: string; meta: Record<string, string> }): Promise<{ ok: boolean; id?: string; codigo?: string; creado?: string | null }> {
    // Una cuenta simulada solo recibe del simulador, y el simulador solo paga a cuentas simuladas (9 dic: el modo es el de la cuenta de destino).
    const modo = modoDe(x.destino);
    if (modo === "apagado") return { ok: false, codigo: sinLado(x.destino) };
    if (modo === "simulador") {
      // 9w-12 · El «no» de Stripe a la transferencia de un pago a un repartidor, en el sandbox: TOLATINO_SIM_PAGO_REPARTIDOR=rechazado (definitivo, cuenta no
      // válida) o sin_saldo (la plataforma sin saldo: se reintenta con otra llave pasada una hora). Nada sale.
      const sim = x.meta.driver_payout ? process.env.TOLATINO_SIM_PAGO_REPARTIDOR : undefined;
      if (sim === "rechazado") return { ok: false, codigo: "account_invalid" };
      if (sim === "sin_saldo") return { ok: false, codigo: "balance_insufficient" };
      const id = `tr_sim_${x.idem}`.slice(0, 200);
      await db().query(`insert into sim_transfers (id, destination, amount_cents, transfer_group, metadata) values ($1, $2, $3, $4, $5::jsonb) on conflict (id) do nothing`, [id, x.destino, x.centavos, x.grupo, JSON.stringify(x.meta)]);
      const t = (await db().query<{ amount_cents: number; destination: string; creado: string | null }>(
        `select amount_cents, destination, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creado from sim_transfers where id = $1`, [id])).rows[0];
      // La misma llave con otro monto o destino es un error (como Stripe con Idempotency-Key).
      return t && t.amount_cents === x.centavos && t.destination === x.destino ? { ok: true, id, creado: t.creado } : { ok: false, codigo: "idempotency_error" };
    }
    try {
      const t = await stripe<{ id: string; created?: number }>("POST", "/v1/transfers", { amount: x.centavos, currency: "usd", destination: x.destino, transfer_group: x.grupo, metadata: x.meta }, { idem: x.idem });
      return { ok: true, id: t.id, creado: creadoDe(t.created) };
    } catch (e) { return { ok: false, codigo: e instanceof ErrorStripe ? e.codigo ?? e.tipo : "error" }; }
  },
  /* 6e · Revertir (parte de) una transferencia: un ajuste después de pagar que no tiene liquidación siguiente donde descontarse. */
  /* 9w-12o2 · Con `http`: el estado HTTP de la respuesta de Stripe a un «no» (4xx = Stripe contestó que no; 0 = no hubo respuesta o falta la llave). Quien
     decide si un «no» es definitivo lo mira junto con el código (repartidor-dinero › REVERSION_DEFINITIVA). El simulador contesta 400 a sus rechazos. */
  async revertirTransferencia(transfer: string, centavos: number, idem: string, meta?: Record<string, string>): Promise<{ ok: boolean; id?: string; codigo?: string; http?: number }> {
    if (modoDe(transfer) === "apagado") return { ok: false, codigo: sinLado(transfer), http: 0 };
    if (transfer.startsWith("tr_sim_")) {
      const id = `trr_sim_${idem}`.slice(0, 200);
      if (meta?.tl_intencion && process.env.TOLATINO_SIM_DEVOLVER === "caida") return { ok: false, codigo: "red" };
      const r = await tx(async (c) => {
        const nueva = (await c.query(`insert into sim_transfer_reversals (id, transfer_id, amount_cents, metadata) values ($1, $2, $3, $4::jsonb) on conflict (id) do nothing returning id`, [id, transfer, centavos, JSON.stringify(meta ?? {})])).rowCount;
        if (!nueva) return (await c.query<{ amount_cents: number }>(`select amount_cents from sim_transfer_reversals where id = $1`, [id])).rows[0]?.amount_cents === centavos ? "ok" : "otra_llave";
        const u = await c.query(`update sim_transfers set reversed_cents = reversed_cents + $2 where id = $1 and reversed_cents + $2 <= amount_cents`, [transfer, centavos]);
        if (!u.rowCount) throw new SinSaldoSim();
        return "ok";
      }).catch((e) => { if (e instanceof SinSaldoSim) return "sin_saldo" as const; throw e; });
      return { ...simRespuesta(r, id), ...(r === "ok" ? {} : { http: 400 }) };
    }
    try {
      const r = await stripe<{ id: string }>("POST", `/v1/transfers/${encodeURIComponent(transfer)}/reversals`, { amount: centavos, ...(meta ? { metadata: meta } : {}) }, { idem });
      return { ok: true, id: r.id };
    } catch (e) { return { ok: false, codigo: e instanceof ErrorStripe ? e.codigo ?? e.tipo : "error", http: e instanceof ErrorStripe ? e.estado : 0 }; }
  },

  /* 9dd-2 (§4.5, guardián driveRecobroUnCamino) · El recobro de DoorDash Drive al negocio: revertir (parte de) la transferencia que el COBRO DESTINO del
     pedido le hizo (Stripe: la transferencia del cargo, latest_charge.transfer, y su reversal). Es el ÚNICO camino del recobro: lo llama solo
     lib/drive-dinero.ts. Idempotente por `idem` (la misma llave con el mismo monto, lo mismo; con otro, idempotency_error). Nunca más de lo que queda de la
     transferencia: Stripe lo rechaza y el simulador también (lo transferido menos lo que ya se llevaron las devoluciones estándar y los reversos). */
  async revertirCobro(pi: string, centavos: number, idem: string, meta?: Record<string, string>): Promise<{ ok: boolean; id?: string; codigo?: string; http?: number }> {
    if (modoDe(pi) === "apagado") return { ok: false, codigo: sinLado(pi), http: 0 };
    if (pi.startsWith("pi_sim_")) {
      const id = `ctr_sim_${idem}`.slice(0, 200);
      const r = await tx(async (c) => {
        const nueva = (await c.query(`insert into sim_charge_transfer_reversals (id, payment_intent, amount_cents, metadata) values ($1, $2, $3, $4::jsonb) on conflict (id) do nothing returning id`, [id, pi, centavos, JSON.stringify(meta ?? {})])).rowCount;
        if (!nueva) return (await c.query<{ amount_cents: number }>(`select amount_cents from sim_charge_transfer_reversals where id = $1`, [id])).rows[0]?.amount_cents === centavos ? "ok" : "otra_llave";
        const u = await c.query(
          `update sim_intents set transfer_reversed_cents = transfer_reversed_cents + $2
            where id = $1 and status = 'succeeded' and captured_cents > 0
              and transfer_reversed_cents + $2 <= (captured_cents - fee_cents) - ((refunded_cents - platform_refunded_cents)::bigint * (captured_cents - fee_cents) / captured_cents)`, [pi, centavos]);
        if (!u.rowCount) throw new SinSaldoSim();
        return "ok";
      }).catch((e) => { if (e instanceof SinSaldoSim) return "sin_saldo" as const; throw e; });
      return { ...simRespuesta(r, id), ...(r === "ok" ? {} : { http: 400 }) };
    }
    try {
      const x = await stripe<{ latest_charge?: { transfer?: string | { id?: string } | null } | string | null }>("GET", `/v1/payment_intents/${encodeURIComponent(pi)}`, { expand: ["latest_charge"] });
      const lc = x.latest_charge && typeof x.latest_charge === "object" ? x.latest_charge.transfer : null;
      const tr = typeof lc === "string" ? lc : lc?.id ?? null;
      if (!tr) return { ok: false, codigo: "sin_transferencia", http: 400 };
      const r = await stripe<{ id: string }>("POST", `/v1/transfers/${encodeURIComponent(tr)}/reversals`, { amount: centavos, ...(meta ? { metadata: meta } : {}) }, { idem });
      return { ok: true, id: r.id };
    } catch (e) { return { ok: false, codigo: e instanceof ErrorStripe ? e.codigo ?? e.tipo : "error", http: e instanceof ErrorStripe ? e.estado : 0 }; }
  },

  /* Cobro directo a To'Latino (suscripción Pro): sin negocio de destino, con la tarjeta guardada del que paga, fuera de
     sesión. Idempotente por `idem` (un cobro por período).
     29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · Con quien paga y de qué es (`usuario` y `verif`: la renovación sola de un patrocinio,
     kind 'patrocinio'), el banco que pide autenticar deja la verificación a su nombre (payment_actions, base `verif.base`, la que vive `verif.minutos`) y
     vuelve en `verificar`, como cobrarFuera: la hoja la vuelve a confirmar con la tarjeta guardada. Sin ellos (Pro registra la suya), como siempre. */
  async cobrarDirecto(x: { centavos: number; pm: string; cliente?: string | null; idem: string; meta: Record<string, string>; usuario?: Quien; verif?: { kind: "patrocinio"; base: string; que?: Verificar["que"]; minutos?: number } }): Promise<{ ok: true; id: string } | { ok: false; codigo: string; mensaje: { es: string; en: string }; pi?: string; secreto?: string; verificar?: Verificar }> {
    { const rv = await pagoRevision(); if (rv) return { ok: false, codigo: "revision", mensaje: rv }; }
    // El banco pidió autenticar (fuera de sesión): con quien paga y de qué es, su verificación (ya con ella, la misma: registrarAccion por su intento).
    const pideBanco = async (pi: string, secreto: string) => {
      const verificar = x.usuario && x.verif ? await registrarAccion({ pi, base: x.verif.base, idem: x.idem, quien: x.usuario, kind: x.verif.kind, op: null, monto: x.centavos, pm: x.pm, secreto, que: x.verif.que, minutos: x.verif.minutos }) : undefined;
      return { ok: false as const, codigo: "authentication_required", mensaje: VERIFICAR_MSG, pi, secreto, ...(verificar ? { verificar } : {}) };
    };
    // 9 dic (modo por cuenta) · Un cobro de la plataforma: el modo es el de la tarjeta.
    const modo = modoPm(x.pm);
    if (modo === "simulador") {
      const m = SIM_PM.exec(x.pm);
      if (!m) return { ok: false, codigo: "card_declined", mensaje: traducir("card_declined") };
      const id = `pi_sim_${x.idem}`, ya = (await db().query<{ status: string; monto: number }>(`select status, amount_cents as monto from sim_intents where id = $1`, [id])).rows[0];
      if (ya && ya.monto !== x.centavos) return { ok: false, codigo: "idempotency_error", mensaje: traducir(null) }; // S-100 · como Stripe
      if (ya) return ya.status === "succeeded" ? { ok: true, id } : ya.status === "requires_action" ? pideBanco(id, secretoSim(id)) : { ok: false, codigo: "card_declined", mensaje: traducir("card_declined") };
      // 9t5 · «Sin respuesta» del sandbox: nada sale (0404) o sale y la respuesta se pierde (0408).
      if (m[2] === SIM_CALLA) return { ok: false, codigo: "red", mensaje: SIN_RESPUESTA_SIM };
      // 9k · Fuera de sesión con 3-D Secure: el banco pide al dueño confirmar (la renovación lo avisa con un enlace a la hoja).
      const r = simRechazo(m[2]!), pide = m[2] === SIM_3DS;
      await db().query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card, capture_method, metadata) values ($1, $2, 0, 'tolatino', $3, $4, $5, 'automatic', $6::jsonb) on conflict (id) do nothing`,
        [id, x.centavos, r ? "failed" : pide ? "requires_action" : "succeeded", r || pide ? 0 : x.centavos, x.pm, JSON.stringify(x.meta)]);
      if (m[2] === SIM_COBRA_Y_CALLA) return { ok: false, codigo: "red", mensaje: SIN_RESPUESTA_SIM };
      return r ? { ok: false, codigo: r, mensaje: traducir(r) } : pide ? pideBanco(id, secretoSim(id)) : { ok: true, id };
    }
    if (modo === "apagado") return { ok: false, codigo: "apagado", mensaje: { es: "El cobro con tarjeta no está disponible.", en: "Card charging is not available." } };
    try {
      const pi = await stripe<{ id: string; status: string; client_secret?: string }>("POST", "/v1/payment_intents", {
        amount: x.centavos, currency: "usd", customer: x.cliente ?? undefined, payment_method: x.pm, off_session: true, confirm: true, metadata: x.meta,
      }, { idem: `dir-${x.idem}` });
      if (pi.status === "requires_action") return pideBanco(pi.id, pi.client_secret ?? "");
      return pi.status === "succeeded" ? { ok: true, id: pi.id } : { ok: false, codigo: pi.status, mensaje: traducir(null) };
    } catch (e) {
      const err = e instanceof ErrorStripe ? e : null;
      // Fuera de sesión, el banco que pide autenticar responde «authentication_required» con el PaymentIntent: el dueño lo confirma con su tarjeta.
      if (err?.codigo === "authentication_required" && err.intento?.id) return pideBanco(err.intento.id, err.intento.client_secret ?? "");
      return { ok: false, codigo: err?.rechazo ?? err?.codigo ?? "error", mensaje: traducir(err?.rechazo ?? err?.codigo ?? null) };
    }
  },

  /* Cobro fuera de sesión para un negocio (el plan de cada mes): captura automática con la tarjeta guardada, la comisión
     de To'Latino y el resto al negocio. Idempotente por `idem` (un cobro por período).
     28 nov (LAUNCH 9q «3-D Secure en el cobro de la RENTA al recoger») · El banco que pide autenticar este cobro (Stripe: «authentication_required» con su
     PaymentIntent, o «requires_action») contesta `authentication_required` con su intento (`pi`), nunca un «no» a secas. Con quien paga y de qué es (`usuario`
     y `verif`: el cobro de la renta al recogerla, con su operación), la verificación queda a su nombre (payment_actions kind 'renta', base `verif.base`) y
     vuelve en `verificar`: la hoja la vuelve a confirmar con la tarjeta guardada. Sin ellos (la renovación sola de un patrocinio) sigue siendo un «no» del
     banco para quien llama. En el sandbox, ···· 3184 pide 3-D Secure también aquí, como la tarjeta de prueba de Stripe (en todo cobro).
     29 nov (LAUNCH 9q «3-D Secure en los demás cobros fuera de sesión») · También «un día más» y los días tarde (kind 'renta', `que`) y el mes del plan del
     Hogar (kind 'plan'); `minutos`: lo que vive la verificación cuando quien paga no está (el aviso con el enlace: cobro-fuera › VERIFICAR_FUERA_MIN). */
  /* 9al-3 · aNombreDe: como en retener (con alcohol, on_behalf_of = la cuenta del destino y su propia llave; sin él, lo de siempre, byte a byte). */
  async cobrarFuera(x: { centavos: number; comision: number; destino: string; pm: string; cliente?: string | null; idem: string; meta: Record<string, string>; usuario?: Quien; verif?: { kind: "renta" | "plan"; op: string; base: string; que?: Verificar["que"]; minutos?: number }; aNombreDe?: string | null }): Promise<{ ok: true; id: string; marca: string | null; ultimos4: string | null; aNombreDe?: string } | { ok: false; codigo: string; mensaje: { es: string; en: string }; pi?: string; verificar?: Verificar }> {
    { const rv = await pagoRevision(); if (rv) return { ok: false, codigo: "revision", mensaje: rv }; }
    const obo = vendedor(x.aNombreDe, x.destino);
    if (obo === "malo") return { ok: false, codigo: "a_nombre_de", mensaje: A_NOMBRE_DE_MAL };
    if (obo) x = { ...x, idem: llaveDeVendedor(x.idem, obo) };
    // 9al-3 · Como en retener: el «ok» dice a nombre de quién salió (aNombreDe); sin alcohol, la respuesta de siempre.
    type Fuera = { ok: true; id: string; marca: string | null; ultimos4: string | null } | { ok: false; codigo: string; mensaje: { es: string; en: string }; pi?: string; verificar?: Verificar };
    const r = await (async (): Promise<Fuera> => {
    // El banco pidió autenticar (fuera de sesión): con quien paga, su verificación; sin él, un «no» que dice por qué.
    const pideBanco = async (pi: string, secreto: string) => {
      const verificar = x.usuario && x.verif ? await registrarAccion({ pi, base: x.verif.base, idem: x.idem, quien: x.usuario, kind: x.verif.kind, op: x.verif.op, monto: x.centavos, pm: x.pm, secreto, que: x.verif.que, minutos: x.verif.minutos }) : undefined;
      return { ok: false as const, codigo: "authentication_required", mensaje: verificar ? VERIFICAR_MSG : traducir("authentication_required"), pi, ...(verificar ? { verificar } : {}) };
    };
    // 9 dic (modo por cuenta) · El modo es el de la cuenta del negocio (destino); la tarjeta tiene que ser del mismo lado.
    const modo = modoDe(x.destino);
    if (modo === "simulador") {
      const m = SIM_PM.exec(x.pm);
      if (!m) return { ok: false, codigo: "card_declined", mensaje: traducir("card_declined") };
      const id = `pi_sim_${x.idem}`, ya = (await db().query<{ status: string; monto: number }>(`select status, amount_cents as monto from sim_intents where id = $1`, [id])).rows[0];
      if (ya && ya.monto !== x.centavos) return { ok: false, codigo: "idempotency_error", mensaje: traducir(null) }; // S-100 · como Stripe
      // Con la misma llave, lo mismo que la primera vez (como Stripe con Idempotency-Key): cobrado, esperando al banco, o un «no».
      if (ya) return ya.status === "succeeded" ? { ok: true, id, marca: m[1]!, ultimos4: m[2]! } : ya.status === "requires_action" ? pideBanco(id, secretoSim(id)) : { ok: false, codigo: "card_declined", mensaje: traducir("card_declined") };
      if (m[2] === SIM_CALLA) return { ok: false, codigo: "red", mensaje: SIN_RESPUESTA_SIM };
      const r = simRechazo(m[2]!), pide = !r && m[2] === SIM_3DS;
      await db().query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card, capture_method, on_behalf_of, metadata) values ($1, $2, $3, $4, $5, $6, $7, 'automatic', $9, $8::jsonb) on conflict (id) do nothing`,
        [id, x.centavos, x.comision, x.destino, r ? "failed" : pide ? "requires_action" : "succeeded", r || pide ? 0 : x.centavos, x.pm, JSON.stringify(x.meta), obo]);
      if (m[2] === SIM_COBRA_Y_CALLA) return { ok: false, codigo: "red", mensaje: SIN_RESPUESTA_SIM };
      if (pide) return pideBanco(id, secretoSim(id));
      return r ? { ok: false, codigo: r, mensaje: traducir(r) } : { ok: true, id, marca: m[1]!, ultimos4: m[2]! };
    }
    if (modo === "apagado") return { ok: false, codigo: "apagado", mensaje: { es: "El cobro con tarjeta no está disponible.", en: "Card charging is not available." } };
    if (modoPm(x.pm) !== "stripe") return { ok: false, codigo: "modo", mensaje: MEZCLA }; // nunca una tarjeta simulada hacia Stripe
    try {
      const pi = await stripe<{ id: string; status: string; client_secret?: string; payment_method?: { card?: { brand?: string; last4?: string } } }>("POST", "/v1/payment_intents", {
        amount: x.centavos, currency: "usd", customer: x.cliente ?? undefined, payment_method: x.pm, off_session: true, confirm: true,
        application_fee_amount: x.comision, transfer_data: { destination: x.destino }, on_behalf_of: obo ?? undefined, metadata: x.meta, expand: ["payment_method"],
      }, { idem: `fue-${x.idem}` });
      const card = pi.payment_method?.card;
      if (pi.status === "requires_action") return pideBanco(pi.id, pi.client_secret ?? "");
      return pi.status === "succeeded" ? { ok: true, id: pi.id, marca: card?.brand ?? null, ultimos4: card?.last4 ?? null } : { ok: false, codigo: pi.status, mensaje: traducir(null) };
    } catch (e) {
      const err = e instanceof ErrorStripe ? e : null;
      // Fuera de sesión, el banco que pide autenticar responde «authentication_required» con el PaymentIntent (queda en requires_payment_method hasta que
      // quien paga lo vuelve a confirmar en la hoja con su tarjeta guardada): no es un «no» del banco.
      if ((err?.codigo === "authentication_required" || err?.rechazo === "authentication_required") && err.intento?.id) return pideBanco(err.intento.id, err.intento.client_secret ?? "");
      return { ok: false, codigo: err?.rechazo ?? err?.codigo ?? "error", mensaje: traducir(err?.rechazo ?? err?.codigo ?? null) };
    }
    })();
    return r.ok && obo ? { ...r, aNombreDe: obo } : r;
  },

  /* Cobrar lo retenido (el negocio aceptó). Idempotente: si ya se cobró, no vuelve a cobrar.
     25 nov (regla 13) · «payment_intent_unexpected_state» ya no es «cobrado» a ciegas: se mira el intento (cancelado o vencido = no se cobró; el
     libro decía «cobrado» sin dinero). En el sandbox, ···· 0404 y ···· 0408 ensayan la captura sin respuesta como los cobros fuera de sesión (9t5):
     0404 no captura y no contesta; 0408 captura y la respuesta se pierde (el siguiente intento ya la encuentra cobrada). Guardián liberarMira. */
  async cobrar(pi: string, centavos: number, comision: number): Promise<Captura> {
    if (modoDe(pi) === "apagado") return { ok: false, codigo: sinLado(pi) };
    if (pi.startsWith("pi_sim_")) {
      const s = (await db().query<{ status: string; card: string | null; captured_cents: number; monto: number }>(`select status, card, captured_cents, amount_cents as monto from sim_intents where id = $1`, [pi])).rows[0];
      // 25 nov · Ya capturado (como Stripe ante «unexpected_state»): no se reescribe lo capturado ni la comisión; vuelve con lo que se capturó de verdad.
      if (s?.status === "succeeded") return { ok: true, cobrado: s.captured_cents };
      const l4 = SIM_PM.exec(s?.card ?? "")?.[2];
      if (s?.status === "requires_capture" && l4 === SIM_CALLA) return { ok: false, codigo: "red" };
      if (s?.status === "requires_capture" && centavos > s.monto) return CAPTURA_DE_MAS;
      const r = await db().query(`update sim_intents set status = 'succeeded', captured_cents = $2, fee_cents = $3 where id = $1 and status = 'requires_capture'`, [pi, centavos, comision]);
      if (r.rowCount && l4 === SIM_COBRA_Y_CALLA) return { ok: false, codigo: "red" };
      return r.rowCount ? { ok: true } : { ok: false, codigo: s?.status ?? "no_existe" };
    }
    try { await stripe("POST", `/v1/payment_intents/${encodeURIComponent(pi)}/capture`, { amount_to_capture: centavos, application_fee_amount: comision }, { idem: `cob-${pi}` }); return { ok: true }; }
    catch (e) {
      // Ya capturado (repetido) = bien; cancelado o vencido = no se cobró. Se mira el estado, nunca se supone (como capturarPlataforma).
      if (e instanceof ErrorStripe && e.codigo === "payment_intent_unexpected_state") {
        const x = await stripe<{ status: string; amount_received: number }>("GET", `/v1/payment_intents/${encodeURIComponent(pi)}`).catch(() => null);
        return x?.status === "succeeded" ? { ok: true, cobrado: x.amount_received } : { ok: false, codigo: x?.status ?? "red" };
      }
      return { ok: false, codigo: e instanceof ErrorStripe ? e.codigo ?? e.tipo : "error" };
    }
  },

  /* Liberar lo retenido sin cobrar (no se dio el pedido).
     25 nov (regla 13, LAUNCH «el dinero dice lo que pasó» g) · «payment_intent_unexpected_state» ya no es «soltada» a ciegas: se mira el intento. Cancelado
     (o rechazado: nada retenido) = soltada; COBRADO (la captura salió en Stripe y la base no lo supo: una captura sin respuesta, o la base que falló después
     del «sí») = { ok: false, cobrado }: quien llama lo anota cobrado con su monto real y alerta al equipo de dinero (cobros › liberarOperacion /
     soltarRetencion), nunca «liberada» con el dinero cobrado. Si la consulta no contesta, { ok: false } (sigue retenida para el libro; el barrido vuelve a
     intentar). El simulador igual, con sim_intents. Guardián liberarMira. */
  async liberar(pi: string): Promise<Liberacion> {
    if (modoDe(pi) === "apagado") return { ok: false, codigo: sinLado(pi) };
    if (pi.startsWith("pi_sim_")) {
      const r = await db().query(`update sim_intents set status = 'canceled' where id = $1 and status in ('requires_capture', 'requires_action')`, [pi]);
      if (r.rowCount) return { ok: true };
      const s = (await db().query<{ status: string; captured_cents: number }>(`select status, captured_cents from sim_intents where id = $1`, [pi])).rows[0];
      return liberacionDe(s ? { estado: s.status, capturado: s.captured_cents } : null, true);
    }
    try { await stripe("POST", `/v1/payment_intents/${encodeURIComponent(pi)}/cancel`, {}, { idem: `lib-${pi}` }); return { ok: true }; }
    catch (e) {
      if (!(e instanceof ErrorStripe && e.codigo === "payment_intent_unexpected_state")) return { ok: false, codigo: e instanceof ErrorStripe ? e.codigo ?? e.tipo : "error" };
      const x = await stripe<{ status: string; amount_received: number }>("GET", `/v1/payment_intents/${encodeURIComponent(pi)}`).catch(() => null);
      return x ? liberacionDe({ estado: x.status, capturado: x.amount_received }, false) : { ok: false, codigo: "red" };
    }
  },

  /* Devolver (total o parcial) lo cobrado. La transferencia al negocio se revierte en proporción y la comisión también. */
  /* 6d · `plataforma`: un cobro que quedó en To'Latino (boletos, transfer_group): no hay transferencia ni comisión de destino que revertir.
     El simulador devuelve una sola vez por llave (sim_refunds), como Stripe con la misma Idempotency-Key: reintentar no devuelve dos veces. */
  /* A-1 · sinComision: en ese cobro ya no queda comisión que devolver (devolverComision la devolvió entera, o se cobró con $0): no se pide. */
  /* 9t6 · meta: lo que se manda con la devolución (la de lo que sobró lleva su dato buscable, tl_intencion, para la consulta de buscarDevolucion). */
  async devolver(pi: string, centavos: number, idem: string, o: { plataforma?: boolean; sinComision?: boolean; meta?: Record<string, string> } = {}): Promise<{ ok: boolean; id?: string; codigo?: string }> {
    if (modoDe(pi) === "apagado") return { ok: false, codigo: sinLado(pi) };
    if (pi.startsWith("pi_sim_")) {
      const id = `re_sim_${idem}`.slice(0, 200);
      // 9t6 · «Sin respuesta» del sandbox para la devolución de lo que sobró: TOLATINO_SIM_DEVOLVER=caida no devuelve ni contesta.
      if (o.meta?.tl_intencion && process.env.TOLATINO_SIM_DEVOLVER === "caida") return { ok: false, codigo: "red" };
      // Primero la llave (on conflict: la segunda vez, o dos a la vez, no devuelve otra vez); luego el saldo, con su tope.
      const r = await tx(async (c) => {
        const nueva = (await c.query(`insert into sim_refunds (id, payment_intent, amount_cents, metadata) values ($1, $2, $3, $4::jsonb) on conflict (id) do nothing returning id`, [id, pi, centavos, JSON.stringify(o.meta ?? {})])).rowCount;
        if (!nueva) return (await c.query<{ amount_cents: number }>(`select amount_cents from sim_refunds where id = $1`, [id])).rows[0]?.amount_cents === centavos ? "ok" : "otra_llave";
        // 9dd-2 · La de la plataforma (sin reverse_transfer) la paga To'Latino: no toca lo del negocio (platform_refunded_cents, fuera de su saldo).
        // 9dd-6 (revisión, B) · La estándar (reverse_transfer) revierte la transferencia en proporción, y como Stripe, no más de lo que le queda: si un
        // recobro de Drive ya revirtió parte (transfer_reversed_cents), la que no cabe se rechaza (la misma cuenta que revertirCobro, del otro lado).
        const u = await c.query(`update sim_intents set refunded_cents = refunded_cents + $2, platform_refunded_cents = platform_refunded_cents + case when $3::boolean then $2 else 0 end where id = $1 and status = 'succeeded' and refunded_cents + $2 <= captured_cents
                                    and ($3::boolean or transfer_reversed_cents + ((refunded_cents - platform_refunded_cents + $2)::bigint * (captured_cents - fee_cents) / captured_cents) <= captured_cents - fee_cents)`, [pi, centavos, !!o.plataforma]);
        if (!u.rowCount) throw new SinSaldoSim();
        return "ok";
      }).catch((e) => { if (e instanceof SinSaldoSim) return "sin_saldo" as const; throw e; });
      return simRespuesta(r, id);
    }
    try {
      const m = o.meta ? { metadata: o.meta } : {};
      const r = await stripe<{ id: string }>("POST", "/v1/refunds", o.plataforma ? { payment_intent: pi, amount: centavos, ...m } : { payment_intent: pi, amount: centavos, reverse_transfer: true, ...(o.sinComision ? {} : { refund_application_fee: true }), ...m }, { idem: `dev-${idem}` });
      return { ok: true, id: r.id };
    } catch (e) { return { ok: false, codigo: e instanceof ErrorStripe ? e.codigo ?? e.tipo : "error" }; }
  },

  /* A-1 · Devolverle al negocio lo que quede de la comisión de un cobro, sin tocar al cliente (nadie abrió: se queda solo el viaje, sin comisión). Repetirlo no
     devuelve dos veces: se lee lo que falta y la llave lleva ese monto. */
  async devolverComision(pi: string): Promise<{ ok: boolean; codigo?: string }> {
    if (modoDe(pi) === "apagado") return { ok: false, codigo: sinLado(pi) };
    if (pi.startsWith("pi_sim_")) {
      const u = await db().query(`update sim_intents set fee_cents = 0 where id = $1 and status = 'succeeded'`, [pi]);
      return u.rowCount ? { ok: true } : { ok: false, codigo: "no_existe" };
    }
    try {
      const x = await stripe<{ latest_charge?: { application_fee?: string | { id: string } | null } | string | null }>("GET", `/v1/payment_intents/${encodeURIComponent(pi)}`, { expand: ["latest_charge"] });
      const af = x.latest_charge && typeof x.latest_charge === "object" ? x.latest_charge.application_fee : null, id = typeof af === "string" ? af : af?.id ?? null;
      if (!id) return { ok: true };
      const f = await stripe<{ amount: number; amount_refunded: number }>("GET", `/v1/application_fees/${encodeURIComponent(id)}`, {});
      const falta = f.amount - f.amount_refunded;
      if (falta > 0) await stripe("POST", `/v1/application_fees/${encodeURIComponent(id)}/refunds`, { amount: falta }, { idem: `com-${pi}-${falta}` });
      return { ok: true };
    } catch (e) { return { ok: false, codigo: e instanceof ErrorStripe ? e.codigo ?? e.tipo : "error" }; }
  },

  /* ── Cuentas de cobro (Connect Express) ── */
  /* `clave` = el negocio (su cuenta) o «m-<miembro>» (la cuenta propia de una silla rentada, 3d). */
  async cuentaCrear(clave: string, nombre: string, o: { mcc?: string; meta?: Record<string, string>; idem?: string } = {}): Promise<string> {
    if (modoPago() === "simulador") return `acct_sim_${clave}`;
    const a = await stripe<{ id: string }>("POST", "/v1/accounts", {
      type: "express", country: "US", capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      business_type: "individual", business_profile: { name: nombre, mcc: o.mcc ?? "5812" }, metadata: o.meta ?? { business_id: clave },
      // 9k · Los pagos al banco, fijos los martes (decisión del fundador; Configuración › Dinero «pagos_banco_dia»).
      // E1 (LAUNCH 966) · Y si su saldo queda negativo (una devolución o una disputa se llevó más de lo que tenía), Stripe lo recupera de su banco
      // (debit_negative_balances): con cobros con destino, lo que no se recupere lo pone To'Latino. Lo mismo en cuentaPagos (CALENDARIO).
      settings: { payouts: CALENDARIO(false) },
    }, { idem: `acct-${o.idem ?? clave}` });
    return a.id;
  },
  /* 9 dic (modo por cuenta) · Las de una cuenta que ya existe van al modo de SU id (una simulada en producción no tiene a dónde ir: se rechaza). */
  async cuentaEnlace(cuenta: string, volver: string, otraVez: string): Promise<string> {
    if (modoDe(cuenta) === "apagado") throw new Error("CANDADO: esa cuenta de cobro no es de este entorno.");
    if (cuenta.startsWith("acct_sim_")) return `/api/pagos/simulador/alta?cuenta=${encodeURIComponent(cuenta)}&volver=${encodeURIComponent(volver)}`;
    const l = await stripe<{ url: string }>("POST", "/v1/account_links", { account: cuenta, type: "account_onboarding", return_url: volver, refresh_url: otraVez });
    return l.url;
  },
  async cuentaPanel(cuenta: string): Promise<string | null> {
    if (cuenta.startsWith("acct_sim_") || modoDe(cuenta) !== "stripe") return null;
    const l = await stripe<{ url: string }>("POST", `/v1/accounts/${encodeURIComponent(cuenta)}/login_links`, {});
    return l.url;
  },
  /* Disputas (contracargos). Responder: la evidencia va en un solo envío (submit). Aceptar: se cierra y el banco devuelve.
     En el simulador (dp_sim_…) no hay banco: la app guarda el estado. */
  async disputaResponder(id: string, e: { texto: string; producto: string; cliente: string; fecha: string; envio?: string | null; cita?: boolean /* un servicio dado, no un envío */; archivos?: ArchivosEvidencia }): Promise<boolean> {
    if (esIdSim(id) && !haySimulador()) return false; // CANDADO: una disputa simulada en producción no va a ningún lado
    if (id.startsWith("dp_sim_") || modoPago() === "simulador") {
      // 9k · El «banco» del sandbox recibe lo mismo que Stripe (campos y archivos) y pasa a revisar.
      if (!id.startsWith("dp_sim_")) return true;
      await db().query(`insert into sim_dispute_submissions (dispute_id, evidence) values ($1, $2::jsonb)`, [id, JSON.stringify(evidenciaStripe(e))]);
      await db().query(`update sim_disputes set status = 'under_review' where id = $1 and status = 'needs_response'`, [id]);
      return true;
    }
    try {
      await stripe("POST", `/v1/disputes/${encodeURIComponent(id)}`, { evidence: evidenciaStripe(e), submit: true }, { idem: `dpr-${id}` });
      return true;
    } catch { return false; }
  },
  /* 24 dic · El estado de una disputa como lo tiene el banco. null: no contestó (se pregunta otra vez). «no_existe»: Stripe no la conoce. */
  async disputaEstado(id: string): Promise<string | null> {
    if (esIdSim(id)) return haySimulador() ? (await db().query<{ s: string }>(`select status as s from sim_disputes where id = $1`, [id])).rows[0]?.s ?? "no_existe" : null;
    if (!llaveYa("STRIPE_SECRET_KEY")) return null;
    try { return (await stripe<{ status: string }>("GET", `/v1/disputes/${encodeURIComponent(id)}`)).status || null; }
    catch (e) { return e instanceof ErrorStripe && e.codigo === "resource_missing" ? "no_existe" : null; }
  },
  async disputaAceptar(id: string): Promise<boolean> {
    if (esIdSim(id) && !haySimulador()) return false; // CANDADO: una disputa simulada en producción no va a ningún lado
    if (id.startsWith("dp_sim_") || modoPago() === "simulador") { if (id.startsWith("dp_sim_")) await db().query(`update sim_disputes set status = 'lost' where id = $1 and status in ('needs_response', 'under_review')`, [id]); return true; }
    try { await stripe("POST", `/v1/disputes/${encodeURIComponent(id)}/close`, {}, { idem: `dpc-${id}` }); return true; }
    catch (e) { return e instanceof ErrorStripe && /closed|already/i.test(e.message); }
  },
  /* Pausar o reanudar los pagos al banco (Super Admin). Con Stripe el calendario pasa a manual y vuelve a semanal (martes);
     en el simulador basta la marca en stripe_accounts. */
  async cuentaPagos(cuenta: string, pausar: boolean): Promise<boolean> {
    if (modoDe(cuenta) === "apagado") return false;
    if (cuenta.startsWith("acct_sim_")) return true;
    try {
      await stripe("POST", `/v1/accounts/${encodeURIComponent(cuenta)}`, { settings: { payouts: CALENDARIO(pausar) } });
      return true;
    } catch { return false; }
  },
  /* E1 (LAUNCH 966) · El saldo de una cuenta conectada (lo disponible y lo pendiente, en dólares): con cobros con destino, una devolución o una disputa
     se lleva el dinero de SU saldo y puede dejarlo negativo (lib/saldo-conectadas.ts lo vigila). Con Stripe, GET /v1/balance con su Stripe-Account; en el
     simulador, la misma cuenta que paga los martes (simPagarAlBanco: lo cobrado neto de devoluciones y comisión (9dd-2: sin las que pagó la plataforma y menos lo que revirtió el recobro de Drive), más lo transferido, menos lo pagado al
     banco), que sí puede quedar negativa. Solo lectura. { ok: false } = no contestó (nunca se concluye «está bien» sin respuesta). */
  async saldoCuenta(cuenta: string): Promise<{ ok: true; disponible: number; pendiente: number } | { ok: false }> {
    const m = modoDe(cuenta);
    if (m === "apagado") return { ok: false };
    if (m === "simulador") {
      const r = (await db().query<{ saldo: string }>(
        `select (coalesce((select sum((i.captured_cents - (i.refunded_cents - i.platform_refunded_cents)) - (i.fee_cents::bigint * (i.captured_cents - (i.refunded_cents - i.platform_refunded_cents)) / nullif(i.captured_cents, 0)) - i.transfer_reversed_cents)
                             from sim_intents i where i.destination = $1 and i.status = 'succeeded' and i.captured_cents > 0), 0)
                 + coalesce((select sum(t.amount_cents - t.reversed_cents) from sim_transfers t where t.destination = $1), 0)
                 - coalesce((select sum(p.amount_cents) from sim_payouts p where p.destination = $1 and p.status <> 'failed'), 0))::text as saldo`, [cuenta])).rows[0];
      return { ok: true, disponible: Number(r?.saldo ?? 0), pendiente: 0 };
    }
    try {
      const b = await stripe<{ available?: { amount?: number; currency?: string }[]; pending?: { amount?: number; currency?: string }[] }>("GET", "/v1/balance", undefined, { cuenta });
      const usd = (l?: { amount?: number; currency?: string }[]) => (l ?? []).filter((x) => x.currency === "usd").reduce((s, x) => s + (Number.isFinite(x.amount) ? Math.round(Number(x.amount)) : 0), 0);
      if (!Array.isArray(b.available)) return { ok: false };
      return { ok: true, disponible: usd(b.available), pendiente: usd(b.pending) };
    } catch { return { ok: false }; }
  },
  /* E1 (LAUNCH 875) · El costo REAL de la tarjeta de un cobro: lo que Stripe se quedó de él (la parte «stripe_fee» del balance_transaction de su cargo; la
     comisión de To'Latino no es costo). Stripe no devuelve ese costo al devolver el cobro: es lo que To'Latino absorbe cuando devuelve todo. centavos null =
     todavía no se sabe (sin cargo capturado o sin su balance_transaction): se vuelve a preguntar. En el simulador, la tarifa estándar de Stripe en EE. UU.
     (2.9 % + 30 ¢ de lo capturado). Solo lectura; nunca dentro de una transacción abierta. */
  async costoTarjeta(pi: string): Promise<{ ok: true; centavos: number | null } | { ok: false }> {
    const m = modoDe(pi);
    if (m === "apagado") return { ok: false };
    if (m === "simulador") {
      const r = (await db().query<{ c: number; st: string }>(`select captured_cents as c, status as st from sim_intents where id = $1`, [pi])).rows[0];
      return { ok: true, centavos: r && r.st === "succeeded" && r.c > 0 ? costoSim(r.c) : null };
    }
    try {
      const x = await stripe<{ latest_charge?: { balance_transaction?: BalanceTx | string | null } | string | null }>("GET", `/v1/payment_intents/${encodeURIComponent(pi)}`, { expand: ["latest_charge.balance_transaction"] });
      const c = typeof x.latest_charge === "object" && x.latest_charge ? feeDe(x.latest_charge.balance_transaction) : null;
      return c === undefined ? { ok: false } : { ok: true, centavos: c };
    } catch { return { ok: false }; }
  },
  async cuentaLeer(cuenta: string): Promise<EstadoCuenta | null> {
    if (cuenta.startsWith("acct_sim_") || modoDe(cuenta) !== "stripe") return null; // el simulador escribe el estado al completar el alta
    const a = await stripe<{ charges_enabled: boolean; payouts_enabled: boolean; requirements?: { currently_due?: string[] }; external_accounts?: { data?: { last4?: string }[] } }>(
      "GET", `/v1/accounts/${encodeURIComponent(cuenta)}`);
    return { cargos: a.charges_enabled, pagos: a.payouts_enabled, pide: a.requirements?.currently_due ?? [], banco: a.external_accounts?.data?.[0]?.last4 ?? null };
  },

  /* ── 9w-2 · El repartidor independiente: su cuenta Express de PERSONA (solo recibe transferencias de To'Latino; sin cobros con tarjeta) con pagos
     MANUALES: To'Latino manda el pago del lunes (standard, gratis) y el «Cobrar ahora» (instant). El dinero de los tramos queda en la plataforma
     (cargos separados, transfer_group leg-<tramo>) hasta el pago. ── */
  async cuentaRepartidorCrear(usuario: string, nombre: string): Promise<string> {
    if (modoPago() === "simulador") return `acct_sim_drv-${usuario}`;
    const a = await stripe<{ id: string }>("POST", "/v1/accounts", {
      type: "express", country: "US", capabilities: { transfers: { requested: true } }, business_type: "individual",
      business_profile: { name: nombre, mcc: "4215", product_description: "Entregas a domicilio en To'Latino · Deliveries on To'Latino" }, metadata: { driver_user: usuario },
      settings: { payouts: { schedule: { interval: "manual" } } },
    }, { idem: `acct-drv-${usuario}` });
    return a.id;
  },
  async cuentaRepartidorLeer(cuenta: string): Promise<(EstadoCuenta & { instante: boolean }) | null> {
    if (cuenta.startsWith("acct_sim_") || modoDe(cuenta) !== "stripe") return null; // el simulador escribe el estado al completar el alta
    const a = await stripe<{ charges_enabled: boolean; payouts_enabled: boolean; requirements?: { currently_due?: string[] }; external_accounts?: { data?: { last4?: string; available_payout_methods?: string[] }[] } }>(
      "GET", `/v1/accounts/${encodeURIComponent(cuenta)}`);
    const ext = a.external_accounts?.data?.[0];
    return { cargos: a.charges_enabled, pagos: a.payouts_enabled, pide: a.requirements?.currently_due ?? [], banco: ext?.last4 ?? null, instante: !!ext?.available_payout_methods?.includes("instant") };
  },
  /* El pago al banco desde la cuenta del repartidor (Stripe-Account), del saldo que se le acaba de transferir. Idempotente por `idem` (uno por pago del
     libro, driver_payouts). En el simulador nace «pending» en sim_payouts: llega cuando simPayoutResultado lo dice (la prueba, o el barrido el día que
     llega); como Stripe, la misma llave con otro monto o destino es un error. `ciudad`: la del repartidor, para el día en que llega (solo el simulador). */
  async pagarCuentaRepartidor(x: { cuenta: string; centavos: number; instante: boolean; idem: string; meta: Record<string, string>; ciudad?: string }): Promise<{ ok: true; id: string; estado: string; llega: string | null } | { ok: false; codigo: string }> {
    // 9 dic (modo por cuenta) · El modo es el de la cuenta del repartidor.
    const modo = modoDe(x.cuenta);
    if (modo === "apagado") return { ok: false, codigo: sinLado(x.cuenta) };
    if (modo === "simulador") {
      // 9w-12 · El banco del repartidor que Stripe no acepta (cuenta cerrada) con la transferencia ya hecha: TOLATINO_SIM_PAGO_REPARTIDOR=payout_rechazado.
      if (x.meta.driver_payout && process.env.TOLATINO_SIM_PAGO_REPARTIDOR === "payout_rechazado") return { ok: false, codigo: "account_closed" };
      const id = `po_sim_${x.idem}`.slice(0, 200);
      await db().query(`insert into sim_payouts (id, destination, amount_cents, status, arrival_date) values ($1, $2, $3, 'pending', hoy_en_ciudad($5::text) + $4::int) on conflict (id) do nothing`,
        [id, x.cuenta, x.centavos, x.instante ? 0 : 2, x.ciudad ?? null]);
      const p = (await db().query<{ amount_cents: number; destination: string; status: string; llega: string }>(
        `select amount_cents, destination, status, to_char(arrival_date, 'YYYY-MM-DD') as llega from sim_payouts where id = $1`, [id])).rows[0];
      return p && p.amount_cents === x.centavos && p.destination === x.cuenta ? { ok: true, id, estado: p.status, llega: p.llega } : { ok: false, codigo: "idempotency_error" };
    }
    try {
      const p = await stripe<{ id: string; status: string; arrival_date?: number }>("POST", "/v1/payouts",
        { amount: x.centavos, currency: "usd", method: x.instante ? "instant" : "standard", metadata: x.meta }, { idem: x.idem, cuenta: x.cuenta });
      return { ok: true, id: p.id, estado: p.status, llega: p.arrival_date ? new Date(p.arrival_date * 1000).toISOString().slice(0, 10) : null };
    } catch (e) { return { ok: false, codigo: e instanceof ErrorStripe ? e.codigo ?? e.tipo : "error" }; }
  },
  /* Simulador: el banco contesta el payout de un repartidor (llegó o lo devolvió). Solo sandbox; una vez (de «pending»; 9w-12: y de «paid» a «failed», el
     banco que lo devuelve días después). Devuelve el objeto como lo
     mandaría el webhook (payout.paid / payout.failed) para que el libro lo registre por el mismo camino. */
  async simPayoutResultado(id: string, estado: "paid" | "failed"): Promise<{ id: string; cuenta: string; objeto: Record<string, unknown> } | null> {
    if (modoDe(id) !== "simulador" || !id.startsWith("po_sim_")) return null;
    const p = (await db().query<{ destination: string; amount_cents: number; status: string; llega: string }>(
      `update sim_payouts set status = $2 where id = $1 and (status = 'pending' or (status = 'paid' and $2 = 'failed')) returning destination, amount_cents, status, extract(epoch from arrival_date::timestamp)::bigint::text as llega`, [id, estado])).rows[0]
      ?? (await db().query<{ destination: string; amount_cents: number; status: string; llega: string }>(
        `select destination, amount_cents, status, extract(epoch from arrival_date::timestamp)::bigint::text as llega from sim_payouts where id = $1`, [id])).rows[0];
    if (!p) return null;
    return { id, cuenta: p.destination, objeto: { id, status: p.status, amount: p.amount_cents, arrival_date: Number(p.llega), failure_code: p.status === "failed" ? "account_closed" : null } };
  },
  /* Simulador: los payouts de repartidores que ya «llegaron» (pendientes con su día de llegada cumplido). Solo lectura; el barrido los da por pagados. */
  async simPayoutsRepartidorQueLlegan(tope: number): Promise<string[]> {
    if (!haySimulador()) return [];
    return (await db().query<{ id: string }>(`select p.id from sim_payouts p left join driver_payouts d on d.payout_id = p.id left join cities ci on ci.id = d.city_id
        where p.status = 'pending' and p.destination like 'acct\_sim\_drv-%' and p.arrival_date <= (now() at time zone coalesce(ci.timezone, 'America/New_York'))::date order by p.created_at, p.id limit $1`,
      [Math.min(Math.max(1, tope), 500)])).rows.map((x) => x.id);
  },

  /* Cliente de Stripe de la persona (para guardar tarjetas). 9 dic (modo por cuenta) · `para`: la tarjeta (o la cuenta) del cobro que lo va a usar; si
     ese cobro va al simulador, no hay cliente (y no se llama a Stripe). Sin `para` (guardar una tarjeta nueva), el modo de lo nuevo. */
  async cliente(userId: string, para?: string | null): Promise<string | null> {
    if ((para ? modoDe(para) : modoPago()) !== "stripe") return null;
    const ya = (await db().query<{ c: string | null }>(`select stripe_customer_id as c from users where id = $1`, [userId])).rows[0]?.c;
    if (ya) return ya;
    const c = await stripe<{ id: string }>("POST", "/v1/customers", { metadata: { user_id: userId } }, { idem: `cus-${userId}` });
    await db().query(`update users set stripe_customer_id = $2 where id = $1 and stripe_customer_id is null`, [userId, c.id]);
    return c.id;
  },
  simId,

  /* 24 dic · Quien suelta una retención que no se guardó gasta su llave antes (cobros › soltarSuelta). */
  gastarLlave: (x: { pi: string; base: string; quien: Quien; monto: number }) => anotarGastada(x),

  /* ── 9k · 3-D Secure ── */
  /* La verificación previa del mismo cobro (por la llave del flujo). `r`: lo que se contesta sin volver a cobrar; `idem`: la llave nueva si la
     anterior venció o falló. Sin quien paga (un flujo que todavía no completa la verificación), nada cambia. */
  async verificacionPrevia(base: string, conQuien: boolean, centavos: number): Promise<{ r: Retencion } | { idem: string } | null> {
    if (!conQuien || modoPago() === "apagado") return null;
    const a = await accionPrevia(base);
    if (!a) return null;
    if (a.status === "pendiente" || a.status === "verificada") {
      const s = await this.intento(a.pi);
      // S-100 · Se compara con lo que dice el banco, no con lo anotado.
      if (s && s.monto !== centavos && (s.estado === "requires_capture" || s.estado === "requires_action")) return { r: OTRO_MONTO };
      if (s?.estado === "requires_capture") return { r: { ok: true, pi: a.pi, estado: "retenido", marca: s.marca, ultimos4: s.ultimos4, huella: s.huella } };
      // 9n-4 · Solo «requires_action» es verificar: «requires_payment_method» (la autenticación falló o el banco la rechazó) es otro intento con otra llave.
      if (a.status === "pendiente" && a.viva && s?.estado === "requires_action") {
        const secreto = s.secreto ?? secretoSim(a.pi);
        return { r: { ok: true, pi: a.pi, estado: "accion", secreto, marca: s.marca, ultimos4: s.ultimos4, huella: s.huella, verificar: { pi: a.pi, secreto, monto: a.monto, pm: a.pm, vence: a.vence, renovacion: false } } };
      }
      // La verificación que el banco ya no aceptó queda en «fallo» (la hoja nunca se abre otra vez para ella).
      if (a.status === "pendiente" && (s?.estado === "requires_payment_method" || s?.estado === "failed")) await db().query(`update payment_actions set status = 'fallo' where pi = $1::text and status = 'pendiente'`, [a.pi]);
    }
    return { idem: `${base}-v${a.n}` };
  },
  /* El estado de un PaymentIntent (después de la verificación, o para conciliar uno suelto). Se mira; nunca se supone. */
  async intento(pi: string): Promise<{ estado: string; monto: number; capturado: number; secreto: string | null; marca: string | null; ultimos4: string | null; huella: string | null } | null> {
    if (modoDe(pi) === "apagado") return null;
    if (pi.startsWith("pi_sim_")) {
      const s = (await db().query<{ status: string; amount_cents: number; captured_cents: number; card: string }>(`select status, amount_cents, captured_cents, card from sim_intents where id = $1`, [pi])).rows[0];
      if (!s) return null;
      const m = leerSim(s.card);
      return { estado: s.status, monto: s.amount_cents, capturado: s.captured_cents, secreto: secretoSim(pi), marca: m?.marca ?? null, ultimos4: m?.l4 ?? null, huella: m?.marca && m.l4 ? huellaSim(m.marca, m.l4) : null };
    }
    try {
      const x = await stripe<{ status: string; amount: number; amount_received: number; client_secret: string; payment_method?: { card?: { brand?: string; last4?: string; fingerprint?: string } } }>(
        "GET", `/v1/payment_intents/${encodeURIComponent(pi)}`, { expand: ["payment_method"] });
      const c = x.payment_method?.card;
      return { estado: x.status, monto: x.amount, capturado: x.amount_received, secreto: x.client_secret, marca: c?.brand ?? null, ultimos4: c?.last4 ?? null, huella: c?.fingerprint ?? null };
    } catch { return null; }
  },
  /* C-7b · Con qué cartera se hizo este método de pago, según la pasarela (nunca la pantalla). Nula: una tarjeta escrita. */
  async carteraDe(pm: string): Promise<Cartera | null | "sin_respuesta"> {
    if (modoPm(pm) === "simulador") return leerSim(pm)?.cartera ?? null;
    if (modoPm(pm) !== "stripe") return null;
    try {
      const x = await stripe<{ type?: string; card?: { wallet?: { type?: string } | null } }>("GET", `/v1/payment_methods/${encodeURIComponent(pm)}`);
      const w = x.card?.wallet?.type;
      return x.type === "cashapp" ? "cashapp" : w === "apple_pay" ? "apple" : w === "google_pay" ? "google" : null;
    } catch (e) { return e instanceof ErrorStripe && e.estado >= 400 && e.estado < 500 && e.estado !== 429 ? null : "sin_respuesta"; }
  },
  /* Sandbox: el «banco» del simulador contesta la verificación (la hoja la muestra como la de un banco). Solo pasa de requires_action a retenido
     (o cobrado, si era un cobro automático) o a rechazado; nunca en producción ni con Stripe de verdad. */
  async simBanco(pi: string, aprobar: boolean): Promise<boolean> {
    if (modoDe(pi) !== "simulador" || !pi.startsWith("pi_sim_")) return false;
    const r = await db().query(
      `update sim_intents set status = case when not $2::boolean then 'failed' when capture_method = 'automatic' then 'succeeded' else 'requires_capture' end,
              captured_cents = case when $2::boolean and capture_method = 'automatic' then amount_cents else captured_cents end
        where id = $1::text and status = 'requires_action'`, [pi, aprobar]);
    return !!r.rowCount;
  },

  /* ── 9k · La huella de la tarjeta (card.fingerprint) ── */
  async huella(pm: string): Promise<string | null> {
    if (modoDe(pm) === "apagado") return null;
    const s = huellaDePm(pm);
    if (s) return s;
    if (modoDe(pm) !== "stripe" || !/^pm_[A-Za-z0-9]{6,60}$/.test(pm)) return null;
    try { return (await stripe<{ card?: { fingerprint?: string } }>("GET", `/v1/payment_methods/${encodeURIComponent(pm)}`)).card?.fingerprint ?? null; }
    catch { return null; }
  },

  /* ── 9k · Disputas: archivos de evidencia (API de archivos, purpose dispute_evidence) y el «banco» del sandbox ── */
  async subirEvidencia(x: { cuerpo: Buffer; nombre: string; tipo: string; idem: string; sim: boolean }): Promise<{ ok: true; id: string } | { ok: false }> {
    const sha = createHash("sha256").update(x.cuerpo).digest("hex");
    // 9 dic (modo por cuenta) · La evidencia de una disputa simulada va al simulador aunque haya clave; la de una real, a Stripe.
    if (x.sim || modoPago() === "simulador") {
      if (!haySimulador()) return { ok: false };
      const id = `file_sim_${sha.slice(0, 24)}`;
      await db().query(`insert into sim_files (id, purpose, bytes, sha256) values ($1, 'dispute_evidence', $2, $3) on conflict (id) do nothing`, [id, x.cuerpo.length, sha]);
      return { ok: true, id };
    }
    try { return { ok: true, id: (await stripeArchivo({ cuerpo: x.cuerpo, nombre: x.nombre, tipo: x.tipo, idem: x.idem })).id }; }
    catch { return { ok: false }; }
  },
  async simDisputa(id: string, pi: string, centavos: number, estado: "needs_response" | "won" | "lost"): Promise<void> {
    if (modoDe(id) !== "simulador" || !id.startsWith("dp_sim_")) return;
    await db().query(`insert into sim_disputes (id, payment_intent, amount_cents, status) values ($1, $2, $3, $4) on conflict (id) do update set status = excluded.status`, [id, pi, centavos, estado]);
  },

  /* ── 9k · Pagos al banco del sandbox: el martes, cada cuenta simulada (no pausada) cobra su saldo (lo capturado neto de comisión y devoluciones,
     más lo transferido neto de reversiones, menos lo ya pagado). Una vez por cuenta y fecha, como Stripe con su calendario. ── */
  async simPagarAlBanco(cuentas0: string[], dia: string): Promise<{ id: string; destino: string; centavos: number; nuevo: boolean }[]> {
    const cuentas = cuentas0.filter((x) => esIdSim(x)); // 9 dic (modo por cuenta) · solo las simuladas: una real nunca entra al simulador
    if (!haySimulador() || !cuentas.length || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return [];
    const r = await db().query<{ id: string; destino: string; centavos: number; nuevo: boolean }>(
      `with c as (select unnest($1::text[]) as a),
            s as (select c.a,
                         coalesce((select sum((i.captured_cents - (i.refunded_cents - i.platform_refunded_cents)) - (i.fee_cents::bigint * (i.captured_cents - (i.refunded_cents - i.platform_refunded_cents)) / nullif(i.captured_cents, 0)) - i.transfer_reversed_cents)
                                     from sim_intents i where i.destination = c.a and i.status = 'succeeded' and i.captured_cents > 0), 0)
                         + coalesce((select sum(t.amount_cents - t.reversed_cents) from sim_transfers t where t.destination = c.a), 0)
                         - coalesce((select sum(p.amount_cents) from sim_payouts p where p.destination = c.a and p.status <> 'failed'), 0) as saldo
                    from c where c.a ~ '^acct_sim_'),
            n as (insert into sim_payouts (id, destination, amount_cents, arrival_date)
                  select 'po_sim_' || substr(md5(s.a), 1, 16) || '_' || replace($2::text, '-', ''), s.a, s.saldo::int, $2::date + 2 from s where s.saldo > 0
                  on conflict (id) do nothing returning id, destination, amount_cents)
       select id, destination as destino, amount_cents as centavos, true as nuevo from n
       union all
       select p.id, p.destination, p.amount_cents, false from sim_payouts p
        where p.id in (select 'po_sim_' || substr(md5(a), 1, 16) || '_' || replace($2::text, '-', '') from c) and p.id not in (select id from n)`,
      [cuentas, dia]);
    return r.rows;
  },

  /* ── 9t5 · Preguntarle a la pasarela qué pasó con una intención que quedó «sin respuesta» pasadas HORAS_LLAVE (lib/consulta-pasarela.ts). No depende de
     la llave de idempotencia (Stripe la olvida a las 24 h): busca por el dato propio que se mandó al crear (metadata tl_intencion = '<tabla>:<id>').
     Solo lectura; nunca dentro de una transacción abierta. Tres respuestas, nunca un booleano: { ok: false } = la pasarela no contestó la consulta;
     { ok: true, hallado: null } = no hay nada con ese dato; { ok: true, hallado } = uno; { ok: true, varios } = más de uno (no se cierra solo).
     · Cobros (Pro con cobrarDirecto; planes, rentas y patrocinios con cobrarFuera o cobrarDirecto): TODOS son PaymentIntents de la PLATAFORMA (el directo
       sin destino; el de un negocio es un «destination charge»: transfer_data.destination, pero el PaymentIntent vive en la cuenta de To'Latino). Se buscan
       en la cuenta de la plataforma, SIN la cabecera Stripe-Account, con la Search API (eventual: lo nuevo tarda hasta ~1 min en verse y hasta una hora en
       un incidente de Stripe; el margen para «no llegó» está en lib/consulta-pasarela.ts).
     · Transferencias al organizador: salen del saldo de la plataforma (/v1/transfers) con su transfer_group (evt-<evento>): se listan por ese grupo (no es
       búsqueda eventual) y se filtra por la metadata (tl_intencion, o la que ya llevaban desde 6e: settlement = <liquidación>). ── */
  /* 9t6 · retencion: lo que se busca es una RETENCIÓN (la renovación de un depósito o de lo retenido de un estimado): «requires_capture» es que está hecha
     (retenida), no «en curso». */
  /* 9 dic (modo por cuenta) · `via`: la tarjeta o la cuenta con la que salió la intención (su modo dice a qué lado se pregunta); sin él, ladosConsulta. */
  async buscarCobro(ref: string, o: { retencion?: boolean; via?: string | null } = {}): Promise<Consulta> {
    if (!REF_OK.test(ref) && !REF_INTENTO.test(ref) && !REF_FOG.test(ref)) return { ok: false };
    const est = o.retencion ? estadoRetencion : estadoCobro;
    return porLados(o.via, async (modo) => {
    if (modo === "simulador") {
      if (process.env.TOLATINO_SIM_CONSULTA === "caida") return { ok: false };
      try {
        const L = (await db().query<{ id: string; status: string; amount_cents: number; card: string; creado: string | null }>(
          `select id, status, amount_cents, card, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creado from sim_intents where metadata->>'tl_intencion' = $1 order by created_at limit 11`, [ref])).rows;
        const H = L.map((x): Hallado => { const m = SIM_PM.exec(x.card); return { id: x.id, estado: est(x.status), centavos: x.amount_cents, marca: m?.[1] ?? null, ultimos4: m?.[2] ?? null, creado: x.creado }; });
        return H.length > 1 ? { ok: true, varios: H } : { ok: true, hallado: H[0] ?? null };
      } catch { return { ok: false }; }
    }
    try {
      const r = await stripe<{ data: { id: string; status: string; amount: number; created?: number; payment_method?: { card?: { brand?: string; last4?: string } } | string | null }[]; has_more: boolean }>(
        "GET", "/v1/payment_intents/search", { query: `metadata['tl_intencion']:'${ref}'`, limit: 10, expand: ["data.payment_method"] });
      const H = r.data.map((x): Hallado => { const c = typeof x.payment_method === "object" && x.payment_method ? x.payment_method.card : undefined;
        return { id: x.id, estado: est(x.status), centavos: x.amount, marca: c?.brand ?? null, ultimos4: c?.last4 ?? null, creado: creadoDe(x.created) }; });
      return H.length > 1 || r.has_more ? { ok: true, varios: H } : { ok: true, hallado: H[0] ?? null };
    } catch { return { ok: false }; }
    });
  },
  /* 9 dic (modo por cuenta) · `via`: la cuenta de destino de la transferencia (la del organizador o la del repartidor); sin ella, ladosConsulta. */
  async buscarTransferencia(ref: string, grupo: string, liquidacion: string, via?: string | null): Promise<Consulta> {
    if (!(REF_OK.test(ref) || REF_FOG.test(ref)) || !/^[a-z0-9-]{1,80}$/.test(grupo) || !/^\d{1,18}$/.test(liquidacion)) return { ok: false };
    return porLados(via, async (modo) => {
    if (modo === "simulador") {
      if (process.env.TOLATINO_SIM_CONSULTA === "caida") return { ok: false };
      try {
        const L = (await db().query<{ id: string; amount_cents: number; creado: string | null }>(
          `select id, amount_cents, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creado from sim_transfers where metadata->>'tl_intencion' = $1 or (transfer_group = $2 and metadata->>'settlement' = $3) order by created_at limit 11`, [ref, grupo, liquidacion])).rows;
        const H = L.map((x): Hallado => ({ id: x.id, estado: "hecho", centavos: x.amount_cents, creado: x.creado }));
        return H.length > 1 ? { ok: true, varios: H } : { ok: true, hallado: H[0] ?? null };
      } catch { return { ok: false }; }
    }
    try {
      const H: Hallado[] = [];
      let tras: string | undefined;
      for (let i = 0; i < 20; i++) {
        const p = await stripe<{ data: { id: string; amount: number; created?: number; metadata?: Record<string, string> }[]; has_more: boolean }>(
          "GET", "/v1/transfers", { transfer_group: grupo, limit: 100, ...(tras ? { starting_after: tras } : {}) });
        // Una transferencia de Stripe existe o no (no tiene estado intermedio): si está, salió.
        for (const t of p.data) if (t.metadata?.tl_intencion === ref || t.metadata?.settlement === liquidacion) H.push({ id: t.id, estado: "hecho", centavos: t.amount, creado: creadoDe(t.created) });
        if (!p.has_more || !p.data.length) break;
        tras = p.data[p.data.length - 1]!.id;
        if (i === 19) return { ok: false }; // más de 2000 transferencias en un grupo: no se decide con una lista a medias
      }
      return H.length > 1 ? { ok: true, varios: H } : { ok: true, hallado: H[0] ?? null };
    } catch { return { ok: false }; }
    });
  },

  /* ── 9w-12 · El payout de un pago a un repartidor (driver_payouts:<id>), en SU cuenta (cabecera Stripe-Account): se listan sus payouts y se filtra por la
     metadata (tl_intencion, que va desde 0269). Lista, no búsqueda eventual. estado: hecho (paid) · fallido (failed, canceled) · en_curso (pending,
     in_transit). El simulador no guarda metadata de un payout: su id lleva la llave (po_sim_drvpo-<pago>, o -r<n> si la llave volvió a valer). ── */
  async buscarPayout(ref: string, cuenta: string): Promise<Consulta> {
    const m = /^driver_payouts:(\d{1,18})$/.exec(ref);
    // 9 dic (modo por cuenta) · El modo es el de la cuenta del repartidor.
    const modo = modoDe(cuenta);
    if (!m || !/^acct_[A-Za-z0-9_-]{3,200}$/.test(cuenta) || modo === "apagado") return { ok: false };
    const est = (st: string): Hallado["estado"] => (st === "paid" ? "hecho" : st === "failed" || st === "canceled" ? "fallido" : "en_curso");
    if (modo === "simulador") {
      if (process.env.TOLATINO_SIM_CONSULTA === "caida") return { ok: false };
      try {
        const base = `po_sim_drvpo-${m[1]}`;
        const L = (await db().query<{ id: string; amount_cents: number; status: string; creado: string | null }>(
          `select id, amount_cents, status, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creado from sim_payouts
            where destination = $1 and (id = $2 or (left(id, length($2) + 2) = $2 || '-r' and substr(id, length($2) + 3) ~ '^[0-9]{1,3}$')) order by created_at limit 11`, [cuenta, base])).rows;
        const H = L.map((x): Hallado => ({ id: x.id, estado: est(x.status), centavos: x.amount_cents, creado: x.creado }));
        return H.length > 1 ? { ok: true, varios: H } : { ok: true, hallado: H[0] ?? null };
      } catch { return { ok: false }; }
    }
    try {
      const H: Hallado[] = [];
      let tras: string | undefined;
      for (let i = 0; i < 20; i++) {
        const p = await stripe<{ data: { id: string; amount: number; status: string; created?: number; metadata?: Record<string, string> }[]; has_more: boolean }>(
          "GET", "/v1/payouts", { limit: 100, ...(tras ? { starting_after: tras } : {}) }, { cuenta });
        for (const x of p.data) if (x.metadata?.tl_intencion === ref) H.push({ id: x.id, estado: est(x.status), centavos: x.amount, creado: creadoDe(x.created) });
        if (!p.has_more || !p.data.length) break;
        tras = p.data[p.data.length - 1]!.id;
        if (i === 19) return { ok: false }; // más de 2000 payouts en la cuenta: no se decide con una lista a medias
      }
      return H.length > 1 ? { ok: true, varios: H } : { ok: true, hallado: H[0] ?? null };
    } catch { return { ok: false }; }
  },

  /* ── 9t6 · La devolución (o la reversión) de lo que sobró, decidida desde una gateway_review (lib/revision-pasarela.ts): pasada la llave se le pregunta a la
     pasarela por su dato propio (metadata tl_intencion = 'gateway_refunds:<id>'), entre las devoluciones de ESE cobro (/v1/refunds?payment_intent=) o las
     reversiones de ESA transferencia (/v1/transfers/<tr>/reversals). Listas, no búsqueda eventual. Solo lectura; tres respuestas, nunca un booleano.
     estado: hecho (succeeded; una reversión que existe) · fallido (failed, canceled) · en_curso (pending, requires_action). ── */
  async buscarDevolucion(ref: string, medio: "refund" | "reversal", objeto: string): Promise<Consulta> {
    // 9t7 · También las devoluciones de un cobro (refunds:<id>: las de lib/cobros y las de boletos) y las reversiones al organizador
    // (event_settlement_reversals:<id>): la misma búsqueda por su dato, entre las de ESE cobro o ESA transferencia.
    // 9v · Los ids que hace el simulador llevan su llave, con guiones (pi_sim_<apartado>-…-0 de los boletos, tr_sim_evt-liq-<fecha>): en el sandbox la consulta
    // los acepta (antes contestaba «sin respuesta» siempre para una devolución de boletos); con Stripe, solo los suyos.
    // 9 dic (modo por cuenta) · El modo es el del cobro (pi_sim_ / pi_) o el de la transferencia (tr_sim_ / tr_) de la que se devolvió.
    const modo = modoDe(objeto);
    if (!(REF_DEV.test(ref) || REF_FOG.test(ref)) || modo === "apagado" || !(/^(pi|tr)_[A-Za-z0-9_]{3,200}$/.test(objeto) || (modo === "simulador" && /^(pi|tr)_sim_[A-Za-z0-9_-]{3,200}$/.test(objeto))) || (medio === "refund") !== objeto.startsWith("pi_")) return { ok: false };
    if (modo === "simulador") {
      if (process.env.TOLATINO_SIM_CONSULTA === "caida") return { ok: false };
      try {
        const L = medio === "refund"
          ? (await db().query<{ id: string; amount_cents: number; creado: string | null }>(`select id, amount_cents, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creado from sim_refunds where payment_intent = $1 and metadata->>'tl_intencion' = $2 order by created_at limit 11`, [objeto, ref])).rows
          : (await db().query<{ id: string; amount_cents: number; creado: string | null }>(`select id, amount_cents, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creado from sim_transfer_reversals where transfer_id = $1 and metadata->>'tl_intencion' = $2 order by created_at limit 11`, [objeto, ref])).rows;
        const H = L.map((x): Hallado => ({ id: x.id, estado: "hecho", centavos: x.amount_cents, creado: x.creado }));
        return H.length > 1 ? { ok: true, varios: H } : { ok: true, hallado: H[0] ?? null };
      } catch { return { ok: false }; }
    }
    try {
      const H: Hallado[] = [];
      let tras: string | undefined;
      for (let i = 0; i < 20; i++) {
        const p = medio === "refund"
          ? await stripe<{ data: { id: string; amount: number; status?: string; created?: number; metadata?: Record<string, string> }[]; has_more: boolean }>("GET", "/v1/refunds", { payment_intent: objeto, limit: 100, ...(tras ? { starting_after: tras } : {}) })
          : await stripe<{ data: { id: string; amount: number; status?: string; created?: number; metadata?: Record<string, string> }[]; has_more: boolean }>("GET", `/v1/transfers/${encodeURIComponent(objeto)}/reversals`, { limit: 100, ...(tras ? { starting_after: tras } : {}) });
        // Una reversión de Stripe existe o no (no tiene estado intermedio): si está, se hizo.
        for (const x of p.data) if (x.metadata?.tl_intencion === ref) H.push({ id: x.id, estado: medio === "reversal" ? "hecho" : estadoDevolucion(x.status ?? ""), centavos: x.amount, creado: creadoDe(x.created) });
        if (!p.has_more || !p.data.length) break;
        tras = p.data[p.data.length - 1]!.id;
        if (i === 19) return { ok: false }; // más de 2000: no se decide con una lista a medias
      }
      return H.length > 1 ? { ok: true, varios: H } : { ok: true, hallado: H[0] ?? null };
    } catch { return { ok: false }; }
  },

  /* ── 9dd-2 (M1) · El recobro de DoorDash Drive que quedó sin respuesta pasadas las horas de la llave (Stripe la olvida a las 24 h; lib/drive-dinero.ts ›
     ejecutarRecobrosDrive): se busca por su dato propio (metadata tl_drive = drive_recoveries.idem_key) entre las reversiones de la transferencia del cargo
     destino del pedido (el reverso; la transferencia sale de latest_charge) o entre las transferencias del grupo del pedido (la devolución al negocio,
     drive-op-<pedido>). Listas, no búsqueda eventual. Solo lectura; tres respuestas, nunca un booleano. El modo es el del cobro o el de la cuenta. ── */
  async buscarRecobroDrive(ref: string, x: { pi: string } | { grupo: string; cuenta: string }): Promise<Consulta> {
    const rev = "pi" in x, modo = modoDe(rev ? x.pi : x.cuenta);
    if (!/^drive-[A-Za-z0-9-]{3,180}$/.test(ref) || modo === "apagado" || (!rev && !/^drive-op-\d{1,18}$/.test(x.grupo))) return { ok: false };
    if (modo === "simulador") {
      if (process.env.TOLATINO_SIM_CONSULTA === "caida") return { ok: false };
      try {
        const L = "pi" in x
          ? (await db().query<{ id: string; amount_cents: number; creado: string | null }>(`select id, amount_cents, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creado from sim_charge_transfer_reversals where payment_intent = $1 and metadata->>'tl_drive' = $2 order by created_at limit 11`, [x.pi, ref])).rows
          : (await db().query<{ id: string; amount_cents: number; creado: string | null }>(`select id, amount_cents, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as creado from sim_transfers where transfer_group = $1 and destination = $2 and metadata->>'tl_drive' = $3 order by created_at limit 11`, [x.grupo, x.cuenta, ref])).rows;
        const H = L.map((y): Hallado => ({ id: y.id, estado: "hecho", centavos: y.amount_cents, creado: y.creado }));
        return H.length > 1 ? { ok: true, varios: H } : { ok: true, hallado: H[0] ?? null };
      } catch { return { ok: false }; }
    }
    try {
      let ruta = "/v1/transfers", filtro: Record<string, string> = {};
      if ("pi" in x) {
        const p = await stripe<{ latest_charge?: { transfer?: string | { id?: string } | null } | string | null }>("GET", `/v1/payment_intents/${encodeURIComponent(x.pi)}`, { expand: ["latest_charge"] });
        const lc = p.latest_charge && typeof p.latest_charge === "object" ? p.latest_charge.transfer : null;
        const tr = typeof lc === "string" ? lc : lc?.id ?? null;
        if (!tr) return { ok: true, hallado: null };   // sin transferencia no hubo reverso
        ruta = `/v1/transfers/${encodeURIComponent(tr)}/reversals`;
      } else filtro = { transfer_group: x.grupo };
      const H: Hallado[] = [];
      let tras: string | undefined;
      for (let i = 0; i < 20; i++) {
        const p = await stripe<{ data: { id: string; amount: number; created?: number; metadata?: Record<string, string> }[]; has_more: boolean }>("GET", ruta, { ...filtro, limit: 100, ...(tras ? { starting_after: tras } : {}) });
        // Una reversión o una transferencia de Stripe existe o no (no tiene estado intermedio): si está, se hizo.
        for (const y of p.data) if (y.metadata?.tl_drive === ref) H.push({ id: y.id, estado: "hecho", centavos: y.amount, creado: creadoDe(y.created) });
        if (!p.has_more || !p.data.length) break;
        tras = p.data[p.data.length - 1]!.id;
        if (i === 19) return { ok: false }; // más de 2000: no se decide con una lista a medias
      }
      return H.length > 1 ? { ok: true, varios: H } : { ok: true, hallado: H[0] ?? null };
    } catch { return { ok: false }; }
  },

  /* ── 9k · Conciliación: lo que dice «Stripe» de un día (UTC). Con Stripe de verdad, la API (paginada de 100 en 100; los payouts, por cuenta
     conectada con su cabecera); en el sandbox, el simulador. Solo lectura. ── */
  /* 9 dic (modo por cuenta) · Fuera de producción con clave, los DOS lados juntos (cada fila del libro se compara con el lado de su id): el simulador (lo
     de las cuentas acct_sim_ y las tarjetas pm_sim_) y Stripe (lo real). Sin clave, solo el simulador; en producción, solo Stripe. */
  async delDia(desde: Date, hasta: Date, cuentas: string[]): Promise<LadoStripe> {
    const sim = haySimulador() ? await simDelDia(desde, hasta) : null;
    if (!llaveYa("STRIPE_SECRET_KEY")) return sim ?? { intents: [], refunds: [], transfers: [], reversals: [], payouts: [], disputes: [] };
    const real = await stripeDelDia(desde, hasta, cuentas.filter((x) => !esIdSim(x)));
    if (!sim) return real;
    return { intents: [...sim.intents, ...real.intents], refunds: [...sim.refunds, ...real.refunds], transfers: [...sim.transfers, ...real.transfers], reversals: [...sim.reversals, ...real.reversals],
      payouts: [...sim.payouts, ...real.payouts], disputes: [...sim.disputes, ...real.disputes] };
  },
};
/* El lado del simulador de un día (solo fuera de producción: lo llama delDia con haySimulador()). */
async function simDelDia(desde: Date, hasta: Date): Promise<LadoStripe> {
    {
      // nosemgrep: tolatino-sql-con-texto-interpolado — q() solo se llama con consultas fijas del simulador
      const q = <T extends Record<string, unknown>>(s: string) => db().query<T>(s, [desde.toISOString(), hasta.toISOString()]).then((r) => r.rows);
      const [I, R, T, V, P, D] = await Promise.all([
        q<{ id: string; monto: number; capturado: number; devuelto: number; estado: string }>(`select id, amount_cents as monto, captured_cents as capturado, refunded_cents as devuelto, status as estado from sim_intents where created_at >= $1::timestamptz and created_at < $2::timestamptz`),
        q<{ id: string; pi: string; monto: number }>(`select id, payment_intent as pi, amount_cents as monto from sim_refunds where created_at >= $1::timestamptz and created_at < $2::timestamptz`),
        q<{ id: string; destino: string; monto: number; revertido: number }>(`select id, destination as destino, amount_cents as monto, reversed_cents as revertido from sim_transfers where created_at >= $1::timestamptz and created_at < $2::timestamptz`),
        q<{ id: string; transfer: string; monto: number }>(`select id, transfer_id as transfer, amount_cents as monto from sim_transfer_reversals where created_at >= $1::timestamptz and created_at < $2::timestamptz`),
        q<{ id: string; cuenta: string; monto: number; estado: string }>(`select id, destination as cuenta, amount_cents as monto, status as estado from sim_payouts where created_at >= $1::timestamptz and created_at < $2::timestamptz`),
        q<{ id: string; pi: string; monto: number; estado: string }>(`select id, payment_intent as pi, amount_cents as monto, status as estado from sim_disputes where created_at >= $1::timestamptz and created_at < $2::timestamptz`),
      ]);
      return { intents: I.map((x) => ({ ...x, costo: x.estado === "succeeded" && x.capturado > 0 ? costoSim(x.capturado) : null })), refunds: R, transfers: T, reversals: V, payouts: P, disputes: D };
    }
}
/* El lado de Stripe de un día (solo con clave: lo llama delDia). */
async function stripeDelDia(desde: Date, hasta: Date, cuentas: string[]): Promise<LadoStripe> {
    const rango = { gte: Math.floor(desde.getTime() / 1000), lt: Math.floor(hasta.getTime() / 1000) };
    const todo = async <T extends { id: string }>(ruta: string, extra: Record<string, unknown> = {}, cuenta?: string): Promise<T[]> => {
      const out: T[] = [];
      let tras: string | undefined;
      for (let i = 0; i < 1000; i++) {
        const p = await stripe<{ data: T[]; has_more: boolean }>("GET", ruta, { limit: 100, created: rango, ...(tras ? { starting_after: tras } : {}), ...extra }, cuenta ? { cuenta } : {});
        out.push(...p.data);
        if (!p.has_more || !p.data.length) break;
        tras = p.data[p.data.length - 1]!.id;
      }
      return out;
    };
    const [I, R, T, D] = await Promise.all([
      todo<{ id: string; amount: number; amount_received: number; status: string; latest_charge?: { amount_refunded?: number; balance_transaction?: BalanceTx | string | null } | string | null }>("/v1/payment_intents", { expand: ["data.latest_charge.balance_transaction"] }),
      todo<{ id: string; payment_intent: string | null; amount: number; status: string }>("/v1/refunds"),
      todo<{ id: string; destination: string; amount: number; amount_reversed: number; reversals?: { data?: { id: string; amount: number; created: number }[] } }>("/v1/transfers"),
      todo<{ id: string; payment_intent: string | null; amount: number; status: string }>("/v1/disputes"),
    ]);
    const P: LadoStripe["payouts"] = [];
    for (const a of cuentas.filter((x) => /^acct_[A-Za-z0-9]+$/.test(x))) for (const p of await todo<{ id: string; amount: number; status: string }>("/v1/payouts", {}, a)) P.push({ id: p.id, cuenta: a, monto: p.amount, estado: p.status });
    return {
      intents: I.map((x) => ({ id: x.id, monto: x.amount, capturado: x.amount_received, devuelto: typeof x.latest_charge === "object" && x.latest_charge ? x.latest_charge.amount_refunded ?? 0 : 0, estado: x.status,
        costo: typeof x.latest_charge === "object" && x.latest_charge ? feeDe(x.latest_charge.balance_transaction) ?? null : null })),
      refunds: R.filter((x) => x.status !== "failed" && x.status !== "canceled").map((x) => ({ id: x.id, pi: x.payment_intent ?? "", monto: x.amount })),
      transfers: T.map((x) => ({ id: x.id, destino: x.destination, monto: x.amount, revertido: x.amount_reversed })),
      reversals: T.flatMap((x) => (x.reversals?.data ?? []).filter((v) => v.created >= rango.gte && v.created < rango.lt).map((v) => ({ id: v.id, transfer: x.id, monto: v.amount }))),
      payouts: P,
      disputes: D.map((x) => ({ id: x.id, pi: x.payment_intent ?? "", monto: x.amount, estado: x.status })),
    };
}
/* 9 dic (modo por cuenta) · De qué lado se pregunta por una intención que solo tiene su dato (tl_intencion): con `via` (la tarjeta o la cuenta con la que
   salió), el de su id; sin él, el simulador primero (fuera de producción) y, si ahí no está y hay clave, Stripe. Un lado que no contesta es «sin respuesta»
   (nunca se concluye «no llegó» sin haber preguntado a todos los lados posibles). */
async function porLados(via: string | null | undefined, pregunta: (modo: "simulador" | "stripe") => Promise<Consulta>): Promise<Consulta> {
  const lados: ("simulador" | "stripe")[] = [];
  if (via) { const m = modoDe(via); if (m !== "apagado") lados.push(m); }
  else { if (haySimulador()) lados.push("simulador"); if (llaveYa("STRIPE_SECRET_KEY")) lados.push("stripe"); }
  if (!lados.length) return { ok: false };
  for (const [i, m] of lados.entries()) {
    const r = await pregunta(m);
    if (!r.ok || "varios" in r || r.hallado || i === lados.length - 1) return r;
  }
  return { ok: false };
}
/* 9t5 · Lo que contesta una consulta (buscarCobro / buscarTransferencia). estado: hecho (succeeded; una transferencia que existe) · fallido (canceled, o
   requires_payment_method: el banco dijo que no y nadie la vuelve a confirmar) · en_curso (processing, requires_action: el banco pide verificar, etc.).
   9t6 · creado: cuándo se creó el objeto en Stripe (ISO en UTC; `created` de Stripe, `created_at` del simulador). Solo para mostrar (la hoja «Elegir cuál
   vale» del Super Admin): nada de dinero se decide con él. */
export type Hallado = { id: string; estado: "hecho" | "fallido" | "en_curso"; centavos: number; marca?: string | null; ultimos4?: string | null; creado?: string | null };
const creadoDe = (s?: number) => (typeof s === "number" && Number.isFinite(s) && s > 0 ? new Date(s * 1000).toISOString().slice(0, 19) + "Z" : null);
export type Consulta = { ok: false } | { ok: true; hallado: Hallado | null } | { ok: true; varios: Hallado[] };
// 9w-12 · Y el dinero del repartidor: la retención de un tramo y la transferencia de un pago (REF_OK); la devolución de un tramo y la reversión de un pago
// fallido (REF_DEV). El payout de un pago, buscarPayout.
const REF_INTENTO = /^card_attempts:\d{1,18}$/; // 24 dic (ADM-50) · un intento con la persona en la app (lib/pagos/intento-tarjeta.ts)
const REF_OK = /^(subscription_charges|offsession_charges|event_settlements|hold_renewals|leg_charges|driver_payouts):\d{1,18}$/;
// 9w-12n1 · Y la reversión de una transferencia que sobró de un pago a un repartidor con varias en Stripe (driver_payout_extra_reversals).
const REF_DEV = /^(gateway_refunds|refunds|event_settlement_reversals|sponsorship_refunds|leg_charge_refunds|driver_payout_reversals|driver_payout_extra_reversals):\d{1,18}$/;
const REF_FOG = /^(fogon_liquidaciones|fogon_reversas):\d{1,18}$/; // F-2 · lo que se le revierte a un negocio de sus ventas con fecha
function estadoCobro(st: string): Hallado["estado"] {
  if (st === "succeeded") return "hecho";
  if (st === "canceled" || st === "failed" || st === "requires_payment_method") return "fallido";
  return "en_curso";
}
/* 9t6 · Una retención: retenida (requires_capture) es hecha; capturada (succeeded), también (existe y vale); cancelada o rechazada, fallida. */
function estadoRetencion(st: string): Hallado["estado"] {
  if (st === "requires_capture" || st === "succeeded") return "hecho";
  return estadoCobro(st);
}
function estadoDevolucion(st: string): Hallado["estado"] {
  if (st === "succeeded") return "hecho";
  if (st === "failed" || st === "canceled") return "fallido";
  return "en_curso";
}
/* Lo que dice «Stripe» de un día, para la conciliación (lib/conciliacion.ts compara cada objeto con el libro propio). */
export type LadoStripe = {
  /* E1 (LAUNCH 875) · costo: lo que Stripe se quedó del cargo (balance_transaction.fee, solo «stripe_fee»), null si todavía no se sabe. La conciliación lo
     guarda en payments.stripe_fee_cents (sin llamadas de más: viene en la misma lista, expandida). */
  intents: { id: string; monto: number; capturado: number; devuelto: number; estado: string; costo?: number | null }[];
  refunds: { id: string; pi: string; monto: number }[];
  transfers: { id: string; destino: string; monto: number; revertido: number }[];
  reversals: { id: string; transfer: string; monto: number }[];
  payouts: { id: string; cuenta: string; monto: number; estado: string }[];
  disputes: { id: string; pi: string; monto: number; estado: string }[];
};

