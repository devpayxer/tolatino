import "server-only";
import { soloCobros } from "./aviso-dinero";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import type { PoolClient } from "pg";
import { valores } from "./config";
import { montoVisto } from "./monto-visto";
import { db, tx } from "./db";
import { HORAS_LLAVE_STRIPE, llaveDe } from "./cobros";
import { SIN_RESPUESTA } from "./cobro-fuera";
import { pasarela, type Verificar } from "./pagos/pasarela";
import { COLUMNAS, CTE, DESDE, EXTRAS, FOTOS, condiciones, conFotos, type ConFotosJ, type Regla, type Resultado } from "./categoria";
import type { Punto } from "./punto";
import type { Tarjeta } from "./tarjeta";
import { llave } from "./llaves-proveedores";
import { finDePeriodo } from "./periodo-pro";
import { esSuNegocio } from "./su-persona";
import { fijarTarjeta, tarjetaParaCobrar } from "./tarjeta-viva";

/* C-002 · Patrocinados (canvas tolatino-master+, entrega/cambios.md C-002; migración 0173). Una sola caja para comprar un patrocinio, que usan
   los negocios (aquí) y los eventos (lib/patrocinio-evento.ts, C-003):
   - El servidor decide TODO: el precio sale de Configuración (patrocinio_*_cents), las fechas de la zona horaria de la ciudad, los puestos de la base
     (patrocinio_reglas los vuelve a revisar con candado al insertar). La pantalla manda qué duración, desde cuándo, qué tarjeta y una clave por
     intento; nunca un monto (guardián patrocinioDelServidor).
   - Un cobro por clave: la llave del cobro (idem) es negocio + clave del intento. Repetir el mismo «Pagar» devuelve lo mismo y no cobra dos veces;
     si la base cayó después de cobrar, el siguiente intento con la misma clave encuentra el cobro hecho y lo anota.
   - El cobro va dentro de la transacción que tiene el candado de la categoría y la ciudad: nadie más toma ese puesto mientras se cobra.
   - Lo pagado queda en sponsorship_payments (solo inserción), con la tarjeta y el PaymentIntent; la conciliación diaria lo compara con Stripe.
   - 3-D Secure al comprar (en sesión): se retiene en la plataforma con la verificación a nombre de quien paga; la pantalla abre la hoja del banco
     (useVerificacion, como «Volver a Pro») y vuelve a mandar lo MISMO con la MISMA clave: la pasarela encuentra lo verificado y se captura después de
     guardar el patrocinio (nunca se cobra dos veces; lo que nadie confirma lo suelta el barrido de verificaciones). La renovación sola (fuera de
     sesión) cobra directo: si el banco pide confirmar, termina y avisa con el enlace al panel para comprar otro (y confirmarlo ahí).
   - Devolver lo que no se usó (0175): al terminar, la base decide cuánto (patrocinio_devolucion) y lo escribe una vez en el patrocinio; después
     va a la pasarela (pasarela.devolver, una llave por patrocinio) y deja UNA fila 'devolucion' en el libro. Si la pasarela no responde, el barrido
     la reintenta (devolverPendientes). La conciliación lee las devoluciones del libro.
   - En las apps de las tiendas no se compra (como Pro): la compra es en la web (compraDigitalAqui, en las acciones). */

export type Bi = { es: string; en: string };
export type Dur = "week" | "month" | "until_event";
/* 9v · devuelto: lo que la pasarela YA devolvió (0 si no salió). devolucion + aDevolver: lo que pasó con la que no salió (en camino: el barrido la termina; fallida:
   Stripe dijo que no y la tiene el equipo de dinero). La pantalla nunca dice «te devolvemos» con lo decidido: lo dice con esto (guardián devueltoSoloSiSalio). */
export type ResPat = { ok: true; id?: string; estado?: "activo" | "reservado"; msg?: Bi; devuelto?: number; devolucion?: "en_camino" | "fallida"; aDevolver?: number } | { ok: false; msg: Bi; sinPuestos?: boolean; verificar?: Verificar };
const no = (es: string, en: string): ResPat => ({ ok: false, msg: { es, en } });
import { usd as __usd_money } from "./dinero-comun";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { puedeEmpezarNuevo, puedePagarNegocio, textoParte } from "./partes-vivas";
export const money = __usd_money;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
export const CLAVE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/* ── Lo común (negocios y eventos) ── */

/* Las fechas de un período en la zona de la ciudad: hoy = desde ahora; otra fecha = desde la medianoche de ese día. Termina a la medianoche del día
   que cumple. «hasta el evento» lo arma lib/patrocinio-evento.ts.
   - 1 semana: 7 días de calendario (de medianoche a medianoche de la ciudad; con el cambio de horario son 167 o 169 horas, la misma hora de pared).
   - 1 mes (23 nov): LA regla del período de Pro (lib/periodo-pro.ts, finDePeriodo): termina el mismo día del mes siguiente; si ese mes no lo tiene, su
     último día; el día que manda es el del ANCLA, el día en que empezó el primer mes de esta cadena. Antes se sumaba interval '1 month' al día
     anterior y el día se corría para siempre: 31 ene → 28 feb → 28 mar → 28 abr; ahora 31 ene → 28 feb → 31 mar → 30 abr → 31 may.
     La CADENA de un mes que empieza otro día (no «hoy»): el patrocinio mensual del mismo negocio (en la misma categoría, o del mismo evento) que termina
     ese día, sin cancelar ni terminar antes (vivo, o terminado al vencer), y así hacia atrás; el ancla es el día en que empezó el primero. Así lo ven
     igual la renovación sola, «Renovar otro mes» y la pantalla que muestra las fechas antes de pagar. Lo ya comprado no se recalcula: si el inicio no
     cuadra con el ancla (una cadena que ya venía corrida de antes del 23 nov), manda el inicio (finDePeriodo). */
export type Cadena = { tabla: "sponsorships"; negocio: string; categoria: string } | { tabla: "event_sponsorships"; negocio: string; evento: string };
const MESES_CADENA = 240;
export async function fechasPeriodo(c: PoolClient | null, ciudad: string, desde: "hoy" | string, dur: "week" | "month", cadena: Cadena | null = null): Promise<{ a: string; b: string; tz: string; dia: string } | null> {
  const q = (c ?? db()).query.bind(c ?? db()) as PoolClient["query"];
  const r = (await q<{ a: string; b: string | null; tz: string; dia: string; hoy: string; m0: number }>(
    `with z as (select timezone as tz, (now() at time zone timezone)::date as hoy from cities where id = $1),
          d as (select tz, hoy, case when $2::text = 'hoy' then hoy else $2::date end as dia from z)
     select to_char((case when $2::text = 'hoy' then now() else (dia::timestamp at time zone tz) end) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as a,
            case when $3 = 'week' then to_char((((dia + 7)::timestamp) at time zone tz) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end as b,
            (extract(epoch from (dia::timestamp at time zone tz)) * 1000)::float8 as m0,
            tz, dia::text as dia, hoy::text as hoy from d`, [ciudad, desde === "hoy" ? "hoy" : desde, dur])).rows[0];
  if (!r) return null;
  if (dur === "week") return { a: r.a, b: r.b!, tz: r.tz, dia: r.dia };
  let ancla: number | null = null;
  if (cadena && desde !== "hoy") {
    const ev = cadena.tabla === "event_sponsorships", T = ev ? "event_sponsorships" : "sponsorships", K = ev ? "event_id = $2::bigint" : "category_id = $2";
    const vale = (x: string) => `${x}.duration = 'month' and (${x}.status in ('activo', 'reservado') or (${x}.status = 'terminado' and ${x}.end_kind = 'vencio'))`;
    ancla = (await q<{ ancla: number | null }>(
      `with recursive r(ini, n) as (
         select s.starts_at, 1 from ${T} s where s.business_id = $1 and s.${K} and ${vale("s")} and (s.ends_at at time zone $3)::date = $4::date
         union all
         select p.starts_at, r.n + 1 from r join ${T} p on p.business_id = $1 and p.${K} and ${vale("p")}
            and (p.ends_at at time zone $3)::date = (r.ini at time zone $3)::date and p.starts_at < r.ini
         where r.n < ${MESES_CADENA})
       select (extract(epoch from (((min(ini) at time zone $3)::date)::timestamp at time zone $3)) * 1000)::float8 as ancla from r`,
      [cadena.negocio, ev ? cadena.evento : cadena.categoria, r.tz, r.dia])).rows[0]?.ancla ?? null;
  }
  return { a: r.a, b: new Date(finDePeriodo(Number(r.m0), "month", r.tz, ancla)).toISOString(), tz: r.tz, dia: r.dia };
}

/* La tarjeta guardada de quien paga (solo las suyas, vivas). */
export async function tarjetaDe(userId: string, pm: string) {
  return (await qAcceso<{ pm: string; marca: string; l4: string }>({ usuario: userId }, 
    `select stripe_pm_id as pm, brand as marca, last4 as l4 from payment_methods where user_id = $1 and stripe_pm_id = $2 and status = 'active'`, [userId, pm])).rows[0] ?? null;
}

/* `ref`: fuera de sesión, el patrocinio que se renueva (la intención del cobro es suya: offsession_charges, lib/cobro-fuera.ts).
   29 nov (0247) · periodo: fuera de sesión, el período que cobra la renovación (va en el detalle de la intención: con él, la renovación en camino guarda su
   puesto en esas fechas, patrocinio_a_la_vez). forzar: el patrocinio ya no la espera (la renovación se apagó): si espera al banco, no se sigue esperando.
   29 nov (revisión de Fable de 61f4aba) · forzar dice por qué: «apagada» (se apagó «Renovar») o «no_sigue» (el negocio o el evento dejó de estar publicado):
   cada uno con su motivo (antes los dos decían «apagaste la renovación»). */
export type Cobro = { kind: "negocio" | "evento"; negocio: string; ciudad: string; payer: string; pm: string; centavos: number; idem: string; razon: "compra" | "renovacion"; meta: Record<string, string>; enSesion?: boolean; ref?: string;
  periodo?: { desde: string; hasta: string }; forzar?: false | "apagada" | "no_sigue";
  /* 23 dic · La tarjeta se soltó porque el negocio cambió de dueño (soltarTarjetaDelAnterior): lo que Stripe cobre o haya cobrado
     nunca renueva; se devuelve. Y lo que ya salió no se vuelve a mandar. */
  sinDueno?: boolean };
/* intencion/idem/centavos: fuera de sesión, la intención anotada (quien llama la cierra con marcarHecho en su transacción y anota el pago con ESA llave y
   ESE monto). enCamino: Stripe no contestó; nada cambia (ni se termina el patrocinio ni se avisa) y el barrido la termina con la misma llave.
   29 nov (0247) · espera: el banco pide que quien pagó el patrocinio confirme la renovación (su verificación, viva): nada cambia todavía (ni termina ni «no se
   renovó»); quien llama manda el aviso con el enlace (esperaRenovacion, una vez por verificación). sinVerificar: no la confirmó (venció, su banco la rechazó o
   se apagó la renovación): no se cobró nada; quien llama termina el patrocinio con ESE motivo (msg). */
export type Cobrado = { ok: true; pi: string; marca: string | null; l4: string | null; retenido: boolean; intencion?: string; idem?: string; centavos?: number }
  | { ok: false; msg: Bi; verificar?: Verificar; enCamino?: true; espera?: { pi: string; vence: string; monto: number }; sinVerificar?: true };
/* 29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · Lo que dice «no se renovó» ({motivo} de biz_patrocinio_no_renovo / biz_patevt_no_renovo)
   cuando la renovación esperaba que quien la paga la confirmara con su banco y no se confirmó: lo que pasó, y que no se cobró nada. */
export const RENOV_VENCIDA: Bi = { es: "no se confirmó con tu banco a tiempo y no se cobró nada", en: "it was not confirmed with your bank in time and nothing was charged" };
export const RENOV_BANCO_NO: Bi = { es: "tu banco no confirmó el cobro y no se cobró nada", en: "your bank did not confirm the charge and nothing was charged" };
/* 23 dic (dinero) · El período que tocaba renovar ya pasó entero (el barrido estuvo parado): no se cobra (lib/planes.ts, lo parado no se cobra). */
export const RENOV_PASADA: Bi = { es: "las fechas que tocaba renovar ya pasaron y no se cobró nada", en: "the dates to renew had already passed and nothing was charged" };
/* 23 dic (dinero) · Más atrás que esto, la renovación sola empieza hoy y no el día en que terminó el anterior (vencerUno y vencerUnoEvt). */
export const RENOV_TARDE_MS = 86_400_000;
/* Las fechas con que se mandó una renovación en camino (las que guardan su puesto). */
export const fechasMandadas = (d: Record<string, unknown> | undefined): { a: string; b: string } | null => typeof d?.desde === "string" && typeof d.hasta === "string" ? { a: d.desde, b: d.hasta } : null;
export const RENOV_OTRO_DUENO: Bi = { es: "el negocio cambió de dueño y lo que se cobró se devuelve a esa tarjeta", en: "the business changed owners and what was charged is refunded to that card" };
export const RENOV_SIN_COBRO: Bi = { es: "quien lo pagaba ya no maneja los cobros del negocio y no se cobró nada", en: "whoever paid for it no longer handles the business’s billing and nothing was charged" };
export const RENOV_APAGADA: Bi = { es: "apagaste la renovación antes de confirmarla con tu banco y no se cobró nada", en: "you turned off the renewal before confirming it with your bank and nothing was charged" };
/* 29 nov (revisión de Fable de 61f4aba) · Cuando lo que se renovaba dejó de estar publicado mientras esperaba al banco (el patrocinio de un evento no se puede
   aplicar a un evento que no se ve: la base no lo deja). */
export const RENOV_NEG_NO_SIGUE: Bi = { es: "tu negocio dejó de estar publicado antes de que se confirmara con tu banco y no se cobró nada", en: "your business stopped being published before it was confirmed with your bank and nothing was charged" };
export const RENOV_EVT_NO_SIGUE: Bi = { es: "tu evento dejó de estar publicado antes de que se confirmara con tu banco y no se cobró nada", en: "your event stopped being published before it was confirmed with your bank and nothing was charged" };
/* Seguridad · S-48 (0605) · El precio subió y quien paga no lo aceptó: termina en su fecha, sin cobro. TOPE_RENOV: lo más que se cobra sin preguntar. */
export const RENOV_SUBIO = (cents: number): Bi => ({ es: `ahora cuesta ${money(cents)}, no lo aceptaste y no se cobró nada`, en: `it now costs ${money(cents)}, you did not accept it and nothing was charged` });
export const TOPE_RENOV = "greatest(s.price_cents, coalesce(s.renew_ok_cents, 0))";
/* 29 nov (revisión de Fable de 61f4aba (1)) · Lo que dice «no se renovó» por el motivo con que se rechazó la intención de la renovación (sin cobro). Lo usan cobrar
   (en el acto) y el vencimiento que llega después de un corte (renovRechazada). */
export const RENOV_RECHAZO = ["patrocinio_sin_verificar", "patrocinio_banco_no", "patrocinio_no_renueva", "patrocinio_no_sigue"] as const;
export const motivoRechazo = (err: string | null | undefined, kind: "negocio" | "evento"): Bi | null => err === "patrocinio_sin_verificar" ? RENOV_VENCIDA : err === "patrocinio_banco_no" ? RENOV_BANCO_NO
  : err === "patrocinio_no_renueva" ? RENOV_APAGADA : err === "patrocinio_no_sigue" ? (kind === "evento" ? RENOV_EVT_NO_SIGUE : RENOV_NEG_NO_SIGUE) : null;
/* 29 nov (revisión de Fable de 61f4aba (1)) · La última renovación de este patrocinio ya quedó rechazada sin cobro (no se confirmó con el banco, el banco no la
   confirmó, se apagó «Renovar» o dejó de estar publicado mientras esperaba): su motivo; si no, null. cobrar cierra la verificación y rechaza la intención en
   sus propias conexiones y el patrocinio termina después, en la transacción del vencimiento: si el proceso se cortaba en medio, el patrocinio seguía vivo y
   vencido sin intención en camino, y la vuelta siguiente anotaba OTRA y cobraba fuera de sesión (sin preguntar, si esta vez el banco no pedía autenticar) lo
   que el dueño dejó vencer, y el «no se renovó» no salía nunca. Ahora el vencimiento termina con ESE motivo y su aviso. Por la llave de las intenciones del
   objeto (offsession_charges_objeto_idx). */
export async function renovRechazada(c: PoolClient, kind: "negocio" | "evento", id: string): Promise<Bi | null> {
  const u = (await c.query<{ st: string; err: string | null }>(`select status as st, last_error as err from offsession_charges where kind = $1 and ref_id = $2 order by id desc limit 1`,
    [kind === "evento" ? "patrocinio_evento" : "patrocinio_negocio", id])).rows[0];
  return u?.st === "failed" ? motivoRechazo(u.err, kind) : null;
}
const RENOV_ESPERA: Bi = { es: "Tu banco pide confirmar la renovación: se le mandó el aviso con el enlace a quien pagó el patrocinio.", en: "Your bank asks to confirm the renewal: whoever paid for the sponsorship got the notice with the link." };
/* 0247 · Comprar otro en las fechas que ya cubre la renovación en camino del mismo patrocinio sería cobrar dos veces: el servidor no deja, y dice por qué. */
export const RENOV_BANCO_COMPRA: Bi = { es: "Tu patrocinio se está renovando en esas fechas y el banco espera que quien lo pagó confirme el cobro. Confírmalo con «Confirmar con mi banco», o apaga «Renovar» para que no se cobre y después compra otro.",
  en: "Your sponsorship is renewing for those dates and the bank is waiting for whoever paid for it to confirm the charge. Confirm it with «Confirm with my bank», or turn off «Renew» so it is not charged and then buy another." };
export const RENOV_CAMINO_COMPRA: Bi = { es: "Tu patrocinio se está renovando en esas fechas y el cobro va en camino: se termina solo, sin cobrar dos veces. Vuelve a intentarlo más tarde.",
  en: "Your sponsorship is renewing for those dates and the charge is on its way: it finishes by itself, never charged twice. Try again later." };
/* 0247 · RENOV_BANCO_SQL · ¿La renovación del patrocinio de la fila `t` espera al banco de quien la paga? Su intención en camino con su verificación viva
   (pendiente y sin vencer). Por la llave de la intención en camino (offsession_charges_una_en_camino) y la de la verificación (payment_actions_base_idx). */
export const RENOV_BANCO_SQL = (kind: "patrocinio_negocio" | "patrocinio_evento", t: string) => `exists (select 1 from offsession_charges q join payment_actions pa on pa.base_idem = q.idem_key || '-cobro'
   where q.kind = '${kind}' and q.ref_id = ${t}.id::text and q.status = 'pending' and pa.status = 'pendiente' and pa.expires_at > now())`;
/* La renovación en camino de un patrocinio vivo (s) que cubre [a, b) (su período, en el detalle de la intención; sin él, cualquier fecha) y si espera al banco
   (banco). Quien la usa agrega el negocio o el evento. */
export const renovEnCaminoSql = (T: "sponsorships" | "event_sponsorships", kind: "patrocinio_negocio" | "patrocinio_evento", a = "$4", b = "$5") =>
  `exists (select 1 from payment_actions pa where pa.base_idem = q.idem_key || '-cobro' and pa.status = 'pendiente' and pa.expires_at > now()) as banco
     from ${T} s join offsession_charges q on q.kind = '${kind}' and q.ref_id = s.id::text and q.status = 'pending'
    where s.status = 'activo' and (not (q.detail ? 'desde' and q.detail ? 'hasta') or ((q.detail->>'desde')::timestamptz < ${b}::timestamptz and (q.detail->>'hasta')::timestamptz > ${a}::timestamptz))`;
/* El cobro de un período (dentro de la transacción del candado). En sesión (comprar o «Renovar otra semana» desde el panel): se RETIENE en la
   plataforma con la verificación a nombre de quien paga; si el banco pide 3-D Secure, vuelve `verificar` (la hoja) y no se guarda nada; con lo
   retenido, quien llama guarda el patrocinio y lo captura (capturarCobro) antes de soltar el candado. Fuera de sesión (la renovación sola del
   barrido): cobro directo; si el banco pide verificar, se suelta ese intento y el patrocinio termina con su motivo (el aviso lleva al panel).
   21 nov (9t4) · Fuera de sesión, la INTENCIÓN se anota antes (lib/cobro-fuera.ts, en su propia transacción: queda aunque la del candado se deshaga) y
   la pasarela va con ESA llave; sin respuesta de Stripe, enCamino (antes contaba como «no»: el patrocinio terminaba aunque Stripe hubiera cobrado).
   29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · Fuera de sesión, si el banco pide autenticar, ya no termina el patrocinio: la verificación
   queda a nombre de quien lo pagó (terminarCobro con `verif`, kind 'patrocinio', VERIFICAR_FUERA_MIN: nadie está delante) y vuelve `espera`. Antes de volver a
   la pasarela, cada llegada (el barrido, la hoja, el webhook, el vencimiento) lee ESA verificación (verifCobro) y lo que dice Stripe (cobroDelBanco, espaciado
   cada MIRAR_BANCO_MIN mientras sigue viva): Stripe contestaría lo mismo con la misma llave aunque ya la hubieran confirmado. Confirmada: el cobro hecho con
   ESE intento (quien llama renueva y lo anota en el libro). Si no (venció, su banco la rechazó, o `forzar`: su intento YA cancelado en Stripe): la intención
   rechazada una vez y `sinVerificar` con lo que pasó. */
export async function cobrar(x: Cobro): Promise<Cobrado> {
  const t = (await db().query<{ marca: string; l4: string }>(`select marca, l4 from tarjeta_resumen($1)`, [x.pm])).rows[0];
  const cliente = await pasarela.cliente(x.payer, x.pm).catch(() => null);
  const meta = { ...x.meta, kind: `patrocinio_${x.kind}` };
  if (x.enSesion) {
    // 24 dic (ADM-50) · Con la tarjeta en la llave, como los demás motores: cambiar de tarjeta es otro intento (antes Stripe repetía el «no» de la primera). El libro sigue
    // con x.idem: una sola compra por clave, con la tarjeta que sea.
    const tv = await tarjetaParaCobrar(x.payer, x.pm);
    if (!tv.ok) return { ok: false, msg: tv.mensaje };
    const r = await pasarela.retenerPlataforma({ centavos: x.centavos, pm: x.pm, cliente, idem: `${x.idem}-${x.pm.slice(-24)}`, grupo: `patrocinio-${x.kind}`, meta, usuario: { id: x.payer, negocio: x.negocio, ciudad: x.ciudad } });
    if (!r.ok) return { ok: false, msg: r.mensaje };
    if (r.estado === "accion") {
      const b = await (await import("./pagos/verificacion")).bancoPide(r, { que: { es: `Patrocinio (${x.idem}; el banco pidió verificar)`, en: `Sponsorship (${x.idem}; the bank asked to verify)` }, monto: x.centavos, persona: x.payer, negocio: x.negocio, ciudad: x.ciudad });
      return { ok: false, msg: b.msg, ...(b.verificar ? { verificar: b.verificar } : {}) };
    }
    return { ok: true, pi: r.pi, marca: t?.marca ?? r.marca, l4: t?.l4 ?? r.ultimos4, retenido: true };
  }
  if (!x.ref) return { ok: false, msg: { es: "Vuelve a intentarlo.", en: "Try again." } };
  const CF = await import("./cobro-fuera");
  const a = await CF.anotarCobro({ kind: x.kind === "evento" ? "patrocinio_evento" : "patrocinio_negocio", ref: x.ref, para: "renovacion", negocio: x.negocio, ciudad: x.ciudad, payer: x.payer,
    monto: x.centavos, fee: 0, destino: null, pm: x.pm, idem: (k) => (k ? `${x.idem}-i${k}` : x.idem), detalle: { meta, ...(x.periodo ? { desde: x.periodo.desde, hasta: x.periodo.hasta } : {}) } });
  // Con la tarjeta ya soltada, o si quien paga ya no puede pagar ese negocio (perdió el permiso o dejó el equipo): nada sale a su nombre ni se aplica.
  const sinDueno = x.sinDueno || !(await puedePagarNegocio(a.negocio, a.payer));
  // 0247 · La verificación de ESTA intención (la del dueño, si el banco la pidió) antes de volver a la pasarela.
  const VC = await CF.verifCobro(a.idem);
  if (VC) {
    const q = await CF.cobroDelBanco(VC, { que: { es: `Renovación del patrocinio (${a.idem}) que no se confirmó con el banco`, en: `Sponsorship renewal (${a.idem}) not confirmed with the bank` }, monto: a.monto, persona: a.payer, negocio: a.negocio, ciudad: a.ciudad,
      cerrada: { es: "Cerrada sola: quien pagó el patrocinio confirmó la renovación con su banco en ese momento; el patrocinio se renovó con ese cobro.", en: "Closed by itself: whoever paid for the sponsorship confirmed the renewal with their bank at that moment; the sponsorship renewed with that charge." } }, !!x.forzar, true);
    if (q.e === "espera") return { ok: false, msg: RENOV_ESPERA, espera: { pi: VC.pi, vence: VC.vence, monto: a.monto } };
    if (q.e === "calla") return { ok: false, msg: CF.EN_CAMINO, enCamino: true };
    if (q.e === "hecho" && sinDueno) {
      await CF.devolverSinAplicar(a, q.pi);
      return { ok: false, sinVerificar: true, msg: RENOV_OTRO_DUENO };
    }
    await CF.cerrarVerif(VC.pi, q.e === "hecho");
    if (q.e === "no") {
      // Una vez: quien rechaza la intención (where status = 'pending'). Si otra llegada la cerró, lo que dejó: hecha (se renueva con ese cobro) o rechazada.
      await CF.rechazarSinCobro(a.id, x.forzar === "no_sigue" ? "patrocinio_no_sigue" : x.forzar ? "patrocinio_no_renueva" : VC.st === "fallo" ? "patrocinio_banco_no" : "patrocinio_sin_verificar");
      const b = await CF.intencion(a.id);
      if (b?.st === "done" && b.pi) return { ok: true, pi: b.pi, marca: t?.marca ?? null, l4: t?.l4 ?? null, retenido: false, intencion: a.id, idem: a.idem, centavos: a.monto };
      return { ok: false, sinVerificar: true, msg: motivoRechazo(b?.err, x.kind) ?? RENOV_VENCIDA };
    }
    return { ok: true, pi: q.pi, marca: q.marca ?? t?.marca ?? null, l4: q.l4 ?? t?.l4 ?? null, retenido: false, intencion: a.id, idem: a.idem, centavos: a.monto };
  }
  if (sinDueno && a.st === "pending") {
    if (!a.enviada && (await CF.rechazarSinCobro(a.id, "ya_no_paga"))) return { ok: false, sinVerificar: true, msg: RENOV_SIN_COBRO };
    const q = await CF.cerrarDelAnterior(a);
    return q ? { ok: false, sinVerificar: true, msg: q === "devuelta" ? RENOV_OTRO_DUENO : RENOV_SIN_COBRO } : { ok: false, msg: CF.EN_CAMINO, enCamino: true };
  }
  const r = await CF.terminarCobro(a, undefined, { verif: { usuario: { id: x.payer, negocio: x.negocio, ciudad: x.ciudad }, base: `${a.idem}-cobro`, kind: "patrocinio", que: "patrocinio", minutos: CF.VERIFICAR_FUERA_MIN } });
  if (!r.ok) {
    if (r.enCamino) return { ok: false, msg: r.msg, enCamino: true };
    // 0247 · El banco pide autenticar y la verificación quedó a nombre de quien pagó el patrocinio: espera (no es un «no»).
    if (r.verificar) return { ok: false, msg: RENOV_ESPERA, espera: { pi: r.verificar.pi, vence: r.verificar.vence, monto: a.monto } };
    // 28 nov (LAUNCH 9q (C)) · El intento que el banco frenó ya lo soltó cobro-fuera › terminarCobro (una vez, quien marcó la intención rechazada; antes
    // se soltaba aquí y solo en esta renovación: el plan del Hogar, «Un día más» y los días tarde lo dejaban abierto). 0247 · Solo si la verificación no se
    // pudo anotar a nombre de quien paga.
    if (r.codigo === "authentication_required" && r.pi) return { ok: false, msg: { es: "Tu banco pide confirmar cada cobro: compra otro desde tu panel y confírmalo ahí.", en: "Your bank asks to confirm each charge: buy another from your dashboard and confirm it there." } };
    return { ok: false, msg: r.msg };
  }
  return { ok: true, pi: r.pi, marca: t?.marca ?? null, l4: t?.l4 ?? null, retenido: false, intencion: a.id, idem: a.idem, centavos: a.monto };
}
/* 29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · La renovación que el banco pide confirmar: el aviso con el enlace a la hoja a quien pagó el
   patrocinio (la verificación es suya: solo esa persona la abre), UNA vez por verificación: verificacionNueva con su candado y su marca (notif_once
   «pat_verifica:<pi>» y el renglón en la auditoría del negocio), el aviso antes de la marca y con su llave (unaVez). Si el proceso se corta antes, el barrido
   de los cobros la ve sin marca y la sigue en la siguiente vuelta. */
export async function esperaRenovacion(kind: "negocio" | "evento", x: { id: string; negocio: string; ciudad: string; payer: string; evento?: string }, e: { pi: string; vence: string; monto: number; hasta: string }): Promise<void> {
  const CF = await import("./cobro-fuera");
  await CF.verificacionNueva({ pat: { negocio: x.negocio, ciudad: x.ciudad, ref: x.id, kind: kind === "evento" ? "patrocinio_evento" : "patrocinio_negocio" } }, e.pi,
    { es: `El banco pidió que quien pagó el patrocinio ${x.id} confirme la renovación de ${money(e.monto)}: se le mandó el aviso con el enlace`, en: `The bank asked whoever paid for sponsorship ${x.id} to confirm the ${money(e.monto)} renewal: the notice with the link was sent` },
    async () => {
      const d = kind === "evento"
        ? (await db().query<{ titulo: Bi; tz: string }>(`select e.title as titulo, ci.timezone as tz from events e join cities ci on ci.id = e.city_id where e.id = $1::bigint`, [x.evento ?? "0"])).rows[0]
        : (await db().query<{ negocio: string; donde: string; donde_en: string; tz: string }>(
          `select b.name as negocio, (c.name->>'es') || ' · ' || ci.name as donde, coalesce(nullif(c.name->>'en', ''), c.name->>'es') || ' · ' || ci.name as donde_en, ci.timezone as tz
             from businesses b join categories c on c.id = b.category_id join cities ci on ci.id = b.city_id where b.id = $1`, [x.negocio])).rows[0];
      // 29 nov (revisión de Fable de 61f4aba (2)) · Sin el negocio o el evento no se puede armar: no es un intento (nunca quedaría); su marca y la alerta.
      if (!d) return "sin_objeto" as const;
      const fh = (l: string) => new Intl.DateTimeFormat(l, { timeZone: d.tz, day: "numeric", month: "short" }).format(new Date(e.hasta)).replace(/\./g, "");
      const v = { monto: money(e.monto), horas: CF.horasDe(e.vence), hasta: { es: fh("es-US"), en: fh("en-US") },
        ...("titulo" in d ? { evento: d.titulo } : { negocio: d.negocio, donde: { es: d.donde, en: d.donde_en } }) };
      return (await import("./avisos")).avisar(x.payer, kind === "evento" ? "biz_patevt_verify" : "biz_patrocinio_verify", v,
        { href: `/pago/verificar?pi=${encodeURIComponent(e.pi)}`, ref: ["business", x.negocio], unaVez: `pat_verify:${e.pi}` });
    });
}
/* 29 nov (0247) · Después de la verificación de la renovación (confirmada, rechazada o vencida; desde la hoja, el webhook o el barrido): sigue por su
   vencimiento (terminarRenovacionSuelta → vencerUno / vencerUnoEvt, que lee la verificación y no la repite), una vez (el patrocinio tomado). Si su intención
   ya no espera y la verificación sigue pendiente (no pasa: el cierre la anota antes), se cierra sola mirando a Stripe (cobro-fuera › verificacionHuerfana). */
export async function trasVerificacionPat(pi: string): Promise<void> {
  const v = (await db().query<{ base: string; st: string }>(`select base_idem as base, status as st from payment_actions where pi = $1::text and kind = 'patrocinio'`, [pi])).rows[0];
  if (!v || !v.base.endsWith("-cobro")) return;
  const idem = v.base.slice(0, -"-cobro".length), CF = await import("./cobro-fuera");
  const id = (await db().query<{ id: string }>(`select id::text from offsession_charges where kind in ('patrocinio_negocio', 'patrocinio_evento') and idem_key = $1`, [idem])).rows[0]?.id;
  const a = id ? await CF.intencion(id) : null;
  if (a?.st === "pending") { await terminarRenovacionSuelta(a); return; }
  if (v.st === "pendiente") await CF.verificacionHuerfana(pi, idem, (b) => ({ que: { es: `Renovación del patrocinio (${b.idem}) que se confirmó cuando ya no se esperaba`, en: `Sponsorship renewal (${b.idem}) confirmed when it was no longer expected` },
    monto: b.monto, persona: b.payer, negocio: b.negocio, ciudad: b.ciudad, cerrada: { es: "Cerrada sola: quien pagó el patrocinio confirmó la renovación con su banco en ese momento.", en: "Closed by itself: whoever paid for the sponsorship confirmed the renewal with their bank at that moment." },
    detalle: { es: `quien pagó el patrocinio confirmó la renovación con su banco cuando ya no se esperaba (${b.st}).`, en: `whoever paid for the sponsorship confirmed the renewal with their bank when it was no longer expected (${b.st}).` } }));
}
/* 9t4 · Una renovación en camino cuyo patrocinio ya no está vivo y vencido (lo terminó el Super Admin, el negocio dejó de estar publicado): si nunca se
   mandó, se suelta; si se mandó y Stripe cobró, el equipo de dinero decide si se devuelve (offsession_unapplied). Las de un patrocinio que sigue vivo
   y vencido las termina su barrido (vencerUno / vencerUnoEvt) con la misma llave.
   29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · La de un patrocinio vivo y vencido que espera al banco de quien lo pagó (tiene su
   verificación) la sigue su vencimiento aquí mismo (renovacionConsultada / renovacionConsultadaEvt, con su aviso): el barrido de los patrocinios ya no la toma
   mientras la verificación vive (barrerCobrosFuera la mira espaciada, la hoja y el webhook la siguen al instante, el vencimiento al vencer). La de un
   patrocinio que ya terminó con una verificación del banco: se mira en Stripe (forzar: su intento se cancela, nadie la puede confirmar ya) y nunca vuelve a la
   pasarela con su llave; si Stripe ya la había cobrado, queda hecha y el equipo de dinero decide (offsession_unapplied). */
export async function terminarRenovacionSuelta(a: import("./cobro-fuera").Intencion): Promise<boolean> {
  const T = a.kind === "patrocinio_evento" ? "event_sponsorships" : "sponsorships";
  const ev = a.kind === "patrocinio_evento", CF = await import("./cobro-fuera");
  const s = (await db().query<{ st: string; vencido: boolean }>(`select status as st, ends_at <= now() as vencido from ${T} where id = $1::bigint`, [a.ref])).rows[0];
  if (s?.st === "activo" && s.vencido) {
    if (!(await CF.verifCobro(a.idem))) return false;
    if (ev) await (await import("./patrocinio-evento")).renovacionConsultadaEvt(a.ref); else await renovacionConsultada(a.ref);
    return (await CF.intencion(a.id))?.st === "done";
  }
  const detalle: Bi = { es: `el patrocinio ${a.ref} ya había terminado (${s?.st ?? "no existe"}).`, en: `sponsorship ${a.ref} had already ended (${s?.st ?? "missing"}).` };
  const VC = await CF.verifCobro(a.idem);
  if (VC) {
    const q = await CF.cobroDelBanco(VC, { que: { es: `Renovación del patrocinio (${a.idem}) de un patrocinio que ya terminó`, en: `Sponsorship renewal (${a.idem}) of a sponsorship that already ended` }, monto: a.monto, persona: a.payer, negocio: a.negocio, ciudad: a.ciudad,
      cerrada: { es: "Cerrada sola: quien pagó el patrocinio confirmó la renovación con su banco en ese momento; el equipo de dinero decide si se devuelve.", en: "Closed by itself: whoever paid for the sponsorship confirmed the renewal with their bank at that moment; the money team decides whether to refund it." } }, true);
    if (q.e === "calla" || q.e === "espera") return false;
    await CF.cerrarVerif(VC.pi, q.e === "hecho");
    if (q.e === "no") { await CF.rechazarSinCobro(a.id, "patrocinio_termino"); return false; }
    const r = await CF.cerrarConfirmado(a, q, async () => undefined);
    if (r.ok && !r.ya) await CF.alertaSinAplicar(a, detalle);
    return r.ok;
  }
  // La que ya salió y es de quien ya no puede pagar: se pregunta y se devuelve sola; nunca otra vez a la pasarela.
  if (a.enviada && !(await puedePagarNegocio(a.negocio, a.payer))) { await CF.cerrarDelAnterior(a); return false; }
  return CF.noAplica(a, "patrocinio_termino", detalle);
}
/* Capturar lo retenido de una compra en sesión, ya guardado el patrocinio (en la misma transacción): si no se puede, la transacción se deshace
   (SinCaptura) y lo retenido se suelta: nada queda guardado sin cobrar ni cobrado sin guardar. */
export class SinCaptura extends Error { constructor(public pi: string) { super("patrocinio_captura"); } }
/* 25 nov (revisión de 483a3af) · Devuelve lo cobrado: lo que Stripe capturó de verdad si el intento YA estaba capturado (r.cobrado: un reintento o una
   respuesta perdida), o lo pedido. Quien llama anota eso en el libro (anotarPago), como cobros › cobrarOperacion: la devolución de lo no usado nunca pasa
   de lo anotado (patrocinio_devolucion_del_libro). Lo cobrado fuera de sesión ya se anotaba con su monto. Guardián liberarMira. */
export async function capturarCobro(p: Extract<Cobrado, { ok: true }>, centavos: number): Promise<number> {
  if (!p.retenido) return centavos;
  const r = await pasarela.capturarPlataforma(p.pi, centavos);
  if (!r.ok) throw new SinCaptura(p.pi);
  return r.cobrado ?? centavos;
}
/* Si la transacción se deshizo con algo retenido (no se pudo capturar, o la base dijo que ya no cabe), lo retenido se suelta: no se cobra nada.
   26 nov (LAUNCH «el dinero dice lo que pasó» (1)) · Por cobros › soltarSuelta (ctx: de quién, cuánto y qué): nadie más sabe de ella; si Stripe no la suelta,
   o ya la había cobrado, el equipo de dinero tiene su alerta. Cobrada, nunca «No se cobró nada»: se dice que el equipo revisa el cobro. */
export async function soltarRetenido(pi: string | null, e: unknown, ctx?: import("./cobros").ContextoSuelta): Promise<ResPat | null> {
  const s = pi ? await (await import("./cobros")).soltarSuelta(pi, ctx ?? { que: { es: "Patrocinio que no se guardó", en: "Sponsorship that was not saved" }, monto: 0 }) : null;
  if (s?.e === "cobrada") return { ok: false, msg: { es: "No se pudo terminar la compra: el equipo de To'Latino revisa el cobro en tu tarjeta.", en: "The purchase could not be completed: the To'Latino team reviews the charge on your card." } };
  if (!(e instanceof SinCaptura)) return null;
  return { ok: false, msg: { es: "Tu banco no aceptó el cobro. No se cobró nada: prueba otra vez o con otra tarjeta.", en: "Your bank did not accept the charge. Nothing was charged: try again or use another card." } };
}

/* El libro: un cobro, una fila (la llave idem no se repite). */
export async function anotarPago(c: PoolClient, x: Cobro & { ref: string; pi: string; marca: string | null; l4: string | null }) {
  await c.query(
    `insert into sponsorship_payments (kind, ref_id, business_id, city_id, payer_user_id, amount_cents, pi, idem_key, card_brand, card_last4, reason)
     values ($1, $2::bigint, $3, $4, $5, $6, $7, $8, $9, $10, $11) on conflict (idem_key) do nothing`,
    [x.kind, x.ref, x.negocio, x.ciudad, x.payer, x.centavos, x.pi, x.idem, x.marca, x.l4, x.razon]);
}
export async function auditarNegocio(c: PoolClient | null, actor: string, negocio: string, ciudad: string, action: string, after: unknown, reason: string | null = null, kind: "user" | "staff" = "user") {
  await (c ?? db()).query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ($1, $2, $3, 'business', $4, $5, null, $6::jsonb, $7)`,
    [kind, actor, action, negocio, ciudad, JSON.stringify(after ?? null), reason]);
}
/* Lo que la base dice cuando no cabe (otro negocio tomó el último puesto mientras pagabas, o ya tienes uno en esas fechas). */
export function errorDePuestos(e: unknown): ResPat | null {
  const m = String((e as Error)?.message ?? "");
  if (m.includes("patrocinio_sin_puestos")) return { ok: false, sinPuestos: true, msg: { es: "Ya no quedan puestos en esas fechas. No se cobró nada.", en: "There are no slots left on those dates. Nothing was charged." } };
  if (m.includes("patrocinio_cruza")) return { ok: false, msg: { es: "Ya tienes un patrocinio en esas fechas.", en: "You already have a sponsorship on those dates." } };
  return null;
}

/* ── Devolver lo que no se usó (0175; 0194: los días comprados por el calendario de la ciudad) ── */
/* Lo que se devuelve lo decide la base al terminar (patrocinio_devolucion), en el MISMO update que termina el patrocinio, y queda escrito una vez
   (refund_cents; el trigger no deja cambiarlo). `modo` y `motivo` son expresiones SQL fijas del código (nunca de la pantalla): 'todo' (una reserva
   que no empezó), 'sin_usar' (los días enteros que faltaban), 'pausa' (lo que estuvo en pausa y no se pudo devolver alargando) o 'nada'. */
export type ModoDev = "'todo'" | "'sin_usar'" | "'pausa'" | "'nada'" | `case ${string} end`;
export const DEVOLUCION = (modo: ModoDev, motivo: string, pausa: boolean, t = "") =>
  `(refund_cents, refund_days, refund_motive) = (select nullif(d.cents, 0), case when d.cents > 0 then d.dias end, case when d.cents > 0 then ${motivo} end
     from patrocinio_devolucion(${modo}, ${t}price_cents, ${t}starts_at, ${t}ends_at, ${pausa ? `${t}extended_secs, ${t}paused_secs, ${t}paused_at` : "0, 0, null"}, now(),
                                (select ci.timezone from cities ci where ci.id = ${t}city_id)) d)`;

/* La devolución en la pasarela de lo que el patrocinio decidió al terminar: una por patrocinio, nunca más que lo cobrado (y la base lo vuelve a revisar al
   insertar en el libro). 9t8 (0207) · Es una intención como las demás devoluciones (más abajo): la anota la base en la transacción que
   termina el patrocinio; aquí se manda con su llave y su dato buscable y, con el «sí», se cierra una vez (la fila 'devolucion' del libro, la auditoría y el
   aviso). Devuelve lo devuelto (0 si sigue en camino o Stripe dijo que no: lo dice devolucionEstado). */
export async function devolverPatrocinio(kind: "negocio" | "evento", id: string): Promise<number> {
  if (!/^\d{1,18}$/.test(String(id))) return 0;
  const r = await intencionDelPatrocinio(kind, id);
  if (!r) return 0;
  const st = await ejecutarDevolucionPat(r.id).catch((e) => { console.error("[patrocinio] devolver", kind, id, e instanceof Error ? e.message : e); return "pending" as const; });
  return st === "done" ? r.amt : 0;
}
/* 9t8 · En qué quedó la devolución de un patrocinio (para el mensaje de quien lo terminó): en camino o fallida (Stripe dijo que no: alerta al equipo). */
export async function devolucionEstado(kind: "negocio" | "evento", id: string): Promise<"done" | "pending" | "failed" | null> {
  const r = await intencionDelPatrocinio(kind, id);
  return r?.st ?? null;
}
/* 9v · «Cancelar reserva» del dueño (negocio o evento): la devolución que decidió la base se manda y la respuesta dice lo que PASÓ (antes devolvía lo decidido y
   la pantalla decía «Te devolvemos $15.00 a tu tarjeta» aunque Stripe la hubiera rechazado). */
export async function devolverYDecir(kind: "negocio" | "evento", id: string, decidido: number | null): Promise<ResPat> {
  if (!decidido) return { ok: true, devuelto: 0 };
  const dev = await devolverPatrocinio(kind, id);
  if (dev) return { ok: true, devuelto: dev };
  return { ok: true, devuelto: 0, aDevolver: decidido, devolucion: (await devolucionEstado(kind, id)) === "failed" ? "fallida" : "en_camino" };
}
/* El barrido: la misma llave mientras Stripe la recuerda (HORAS_LLAVE); pasado eso, la pregunta a la pasarela (9t8, barrerDevolucionesPat). */
export async function devolverPendientes(kind: "negocio" | "evento"): Promise<number> {
  return barrerDevolucionesPat(kind);
}

/* 9t8 (21 nov, 0207) · La intención de la devolución de lo que no se usó de un patrocinio (negocios y eventos), como las demás devoluciones (9t7, lib/devolucion-consulta.ts).
   Antes era la única que no tenía intención propia: se mandaba sin dato buscable, el libro se escribía después del «sí» y, pasadas 23 h, solo quedaba una
   alerta informativa; un «no» de Stripe se reintentaba con la misma llave hasta las 23 h (Stripe guarda la respuesta: nunca cambiaba). Ahora:
   - la intención (sponsorship_refunds, una por patrocinio) la anota la BASE en la misma transacción que decide cuánto se devuelve (refund_cents);
   - ejecutarDevolucionPat anota que se manda y su dato buscable (sent_at y gateway_ref = metadata tl_intencion) en UNA sentencia antes de la pasarela, solo la
     primera vez; el «sí» cierra UNA vez: la intención hecha, la fila 'devolucion' del libro y la auditoría en una transacción, y el aviso al negocio después;
   - sin respuesta (SIN_RESPUESTA): sigue en camino y el barrido la termina con la misma llave mientras Stripe la recuerda (HORAS_LLAVE_STRIPE);
   - «fallida» (decisión 9t8, REVISION «Dinero, octava tanda»): un «no» de Stripe al mandarla, o la consulta que la halla fallida. No se reintenta sola (Stripe
     contesta lo mismo con la misma llave): queda fallida y alerta refund_stuck al equipo de dinero, que la hace por fuera y la resuelve a mano;
   - pasada la llave se le PREGUNTA a la pasarela (las devoluciones de ESE cobro, por su dato) y se cierra con su veredicto: hecha → el mismo cierre; fallida →
     lo de un «no»; nunca llegó (con el dato y pasado el margen) → la MISMA intención vuelve a valer con OTRA llave (llaveDe) y se manda: lo debido no cambia
     (la base fija el monto una vez y nada más devuelve un patrocinio); varias → gateway_review («Elegir cuál vale», solo vale); otro monto → a mano;
   - una anotada antes de 0207 (sin el dato) nunca se da por «no llegó»: no se pregunta en el barrido; su alerta dice que se mire en Stripe y se resuelva a mano;
   - la alerta es refund_stuck con sujeto 'sponsorship_refunds:<id>' (con «Preguntar a Stripe ahora» y «Resolver a mano», que también pregunta antes). */
type KindPat = "negocio" | "evento";
export type Pd = { id: string; kind: KindPat; ref: string; st: "pending" | "done" | "failed"; mano: boolean; amt: number; idem: string; kn: number; pi: string; pago: string; enviada: boolean;
  vieja: boolean; n: number; err: string | null; biz: string; city: string; gref: string | null };
export const SUJETO = /^sponsorship_refunds:(\d{1,18})$/;
export const sujetoDe = (id: string) => `sponsorship_refunds:${id}`;
const SEL = `select z.id::text, z.kind, z.ref_id::text as ref, z.status as st, z.manual_at is not null as mano, z.amount_cents as amt, z.idem_key as idem, z.key_n as kn, z.pi,
                    z.payment_id::text as pago, z.sent_at is not null as enviada, coalesce(z.key_from, z.created_at) <= now() - make_interval(hours => $2::int) as vieja,
                    z.attempts as n, z.last_error as err, z.business_id as biz, z.city_id as city, z.gateway_ref as gref
               from sponsorship_refunds z`;
export const leerPd = async (id: string) => (/^\d{1,18}$/.test(id) ? (await db().query<Pd>(`${SEL} where z.id = $1::bigint`, [id, HORAS_LLAVE_STRIPE])).rows[0] : undefined);
export const intencionDelPatrocinio = async (kind: KindPat, ref: string) => (await db().query<Pd>(`${SEL} where z.kind = $1 and z.ref_id = $3::bigint`, [kind, HORAS_LLAVE_STRIPE, ref])).rows[0];

/* A la pasarela con su llave (solo mientras Stripe la recuerda). done: salió (ahora o antes); pending: en camino (sin respuesta, o pasada la llave: la pregunta
   el barrido); failed: Stripe dijo que no (alerta al equipo). Una resuelta a mano nunca se vuelve a mandar. */
export async function ejecutarDevolucionPat(id: string): Promise<"done" | "pending" | "failed"> {
  const r = await leerPd(id);
  if (!r) return "failed";
  if (r.st !== "pending") return r.st;
  if (r.mano || r.vieja) return "pending";
  // Que se manda (sent_at) y con qué dato buscable (gateway_ref), ANTES de la llamada y en una sentencia; el dato, solo la primera vez (un reintento de una que
  // salió sin él va sin él: la misma llave con otros parámetros, Stripe la rechaza).
  const m = (await db().query<{ gref: string | null }>(`update sponsorship_refunds set gateway_ref = case when sent_at is null then 'sponsorship_refunds:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()), last_sent_at = greatest(last_sent_at, now()) where id = $1::bigint and status = 'pending' and manual_at is null returning gateway_ref as gref`, [r.id])).rows[0];
  if (!m) return ((await leerPd(r.id))?.st ?? "failed");
  // Un cobro de la plataforma (el patrocinio se cobra a To'Latino): sin transferencia ni comisión que revertir.
  const g = await pasarela.devolver(r.pi, r.amt, llaveDe(r.idem, r.kn), { plataforma: true, ...(m.gref ? { meta: { tl_intencion: m.gref } } : {}) }).catch(() => ({ ok: false as const, id: undefined, codigo: "error" }));
  if (g.ok && g.id) return (await cerrarDevolucionPat(r, g.id, false)) ? "done" : ((await leerPd(r.id))?.st ?? "pending");
  const codigo = String(g.codigo ?? "error").slice(0, 60);
  if (SIN_RESPUESTA.has(codigo) || g.ok) {
    await db().query(`update sponsorship_refunds set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending' and manual_at is null`, [r.id, codigo]);
    return "pending";
  }
  return (await fallarDevolucionPat(r, codigo, false)) ? "failed" : ((await leerPd(r.id))?.st ?? "pending");
}

/* El «sí» (al mandarla, o lo que dijo la consulta pasada la llave): UNA vez, en una transacción, la intención hecha, la fila 'devolucion' del libro (solo
   inserción; la base vuelve a revisar que es de ese cobro y nunca más de lo decidido) y la auditoría. El aviso al negocio, después. */
export async function cerrarDevolucionPat(r: Pd, stripeRefund: string, porConsulta: boolean): Promise<boolean> {
  const ev = r.kind === "evento";
  const h = await tx(async (c) => {
    const u = (await c.query<{ id: string }>(`update sponsorship_refunds set status = 'done', stripe_refund_id = $2, done_at = now(), last_error = null
                                               where id = $1::bigint and status = 'pending' and manual_at is null returning id::text`, [r.id, stripeRefund])).rows[0];
    if (!u) return null;
    // Lo que el patrocinio decidió al terminar (días y motivo), de su tabla (dos consultas fijas, nunca el nombre en el texto).
    const s = (await c.query<{ dias: number; motivo: string; evento: string | null; total: number }>(ev
      ? `select s.refund_days as dias, s.refund_motive as motivo, s.event_id::text as evento,
                patrocinio_dias_comprados(s.starts_at, s.ends_at, s.extended_secs, (select ci.timezone from cities ci where ci.id = s.city_id)) as total
           from event_sponsorships s where s.id = $1::bigint`
      : `select s.refund_days as dias, s.refund_motive as motivo, null::text as evento,
                patrocinio_dias_comprados(s.starts_at, s.ends_at, 0, (select ci.timezone from cities ci where ci.id = s.city_id)) as total
           from sponsorships s where s.id = $1::bigint`, [r.ref])).rows[0]!;
    const p = (await c.query<{ payer: string; marca: string | null; l4: string | null }>(`select payer_user_id::text as payer, card_brand as marca, card_last4 as l4 from sponsorship_payments where id = $1::bigint`, [r.pago])).rows[0]!;
    await c.query(
      `insert into sponsorship_payments (kind, ref_id, business_id, city_id, payer_user_id, amount_cents, pi, idem_key, card_brand, card_last4, reason, refund_id, refund_of, refund_days, refund_motive)
       values ($1, $2::bigint, $3, $4, $5::uuid, $6, $7, $8, $9, $10, 'devolucion', $11, $12::bigint, $13, $14)`,
      [r.kind, r.ref, r.biz, r.city, p.payer, r.amt, r.pi, r.idem, p.marca, p.l4, stripeRefund, r.pago, s.dias, s.motivo]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('system', null, $1, $2, $3, $4, null, $5::jsonb, null)`,
      [ev ? "patrocinio_evento.devolver" : "patrocinio.devolver", ev ? "event" : "business", ev ? s.evento : r.biz, r.city,
        JSON.stringify({ patrocinio: r.ref, monto: money(r.amt), dias: s.dias, de: s.total, motivo: s.motivo, refund: stripeRefund, pi: r.pi, intencion: sujetoDe(r.id) })]);
    if (porConsulta) await (await import("./consulta-pasarela")).auditarCierre(c, "sponsorship_refunds", r.id, r.city, { estado: "hecha", devolucion: stripeRefund, monto: money(r.amt) });
    return { ...s, ...p };
  });
  if (!h) return false;
  const v = { monto: money(r.amt), tarjeta: h.marca && h.l4 ? `${h.marca.toUpperCase()} ·· ${h.l4}` : "", n: String(h.dias), total: String(h.total) };
  if (ev && h.evento) await (await import("./patrocinio-evento")).avisoEvt(h.evento, "biz_patevt_devuelto", v).catch(() => undefined);
  else await avisoNeg(r.biz, "biz_patrocinio_devuelto", v).catch(() => undefined);
  await (await import("./consulta-pasarela")).cerrarAlertaSola("refund_stuck", sujetoDe(r.id), { es: `Cerrada sola: la devolución quedó hecha (${stripeRefund}).`, en: `Closed by itself: the refund is done (${stripeRefund}).` }).catch(() => false);
  return true;
}

/* El «no» (al mandarla, o lo que dijo la consulta): UNA vez, fallida con su auditoría; la alerta al equipo de dinero (la hace por fuera y la resuelve a mano).
   No se reintenta sola. nunca: no aplica aquí (lo debido no cambia: «nunca llegó» siempre vuelve a valer con otra llave). */
export async function fallarDevolucionPat(r: Pd, codigo: string, porConsulta: boolean): Promise<boolean> {
  const f = await tx(async (c) => {
    const u = await c.query(`update sponsorship_refunds set status = 'failed', attempts = least(10000, attempts + $3::int), last_error = left($2, 120) where id = $1::bigint and status = 'pending' and manual_at is null`,
      [r.id, codigo, porConsulta ? 0 : 1]);
    if (!u.rowCount) return false;
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('system', null, $1, 'business', $2, $3, null, $4::jsonb, null)`,
      [r.kind === "evento" ? "patrocinio_evento.devolucion_fallida" : "patrocinio.devolucion_fallida", r.biz, r.city, JSON.stringify({ patrocinio: r.ref, monto: money(r.amt), codigo, intencion: sujetoDe(r.id) })]);
    if (porConsulta) await (await import("./consulta-pasarela")).auditarCierre(c, "sponsorship_refunds", r.id, r.city, { estado: "fallida", monto: money(r.amt) });
    return true;
  });
  if (f) await alertaPat(r, porConsulta
    ? { es: `Stripe la tiene como fallida (lo dijo la consulta, pasado un día sin respuesta). Quedó fallida: no se reintenta sola. Devuélvela desde Stripe (o por fuera) y resuélvela a mano con la nota (antes de marcarla, el servidor vuelve a preguntar).`,
        en: `Stripe has it as failed (the query said so, after a day with no answer). It is now failed: it is not retried by itself. Refund it from Stripe (or outside it) and resolve it manually with the note (the server asks again before marking it).` }
    : { es: `Stripe dijo que no (${codigo}). Quedó fallida: no se reintenta sola (Stripe contesta lo mismo con la misma llave). Devuélvela desde Stripe (o por fuera) y resuélvela a mano con la nota (antes de marcarla, el servidor vuelve a preguntar).`,
        en: `Stripe said no (${codigo}). It is now failed: it is not retried by itself (Stripe answers the same with the same key). Refund it from Stripe (or outside it) and resolve it manually with the note (the server asks again before marking it).` });
  return f;
}

/* La alerta de la intención (una por devolución): refund_stuck con sujeto 'sponsorship_refunds:<id>'. */
async function alertaPat(r: Pd, porque: Bi) {
  await (await import("./dinero-alertas")).alertar("refund_stuck", sujetoDe(r.id), { monto: r.amt, negocio: r.biz, ciudad: r.city, detalle: {
    es: `Devolución de ${money(r.amt)} de lo no usado de un patrocinio ${r.kind === "evento" ? "de evento " : ""}(${r.ref}): ${porque.es}`,
    en: `Refund of ${money(r.amt)} for the unused part of ${r.kind === "evento" ? "an event " : "a "}sponsorship (${r.ref}): ${porque.en}` } }).catch(() => undefined);
}

export type QuedoPat = "hecha" | "fallida" | "reabierta" | "sigue" | "ya_no_estaba";
/* Pasada la llave: la consulta (fuera de transacción, anotada) y el cierre con su veredicto. El barrido, «Preguntar a Stripe ahora» y «Elegir cuál vale». */
export async function resolverDevolucionPat(id: string, o: import("./consulta-pasarela").Origen): Promise<{ resultado: import("./consulta-pasarela").Resultado | null; quedo: QuedoPat }> {
  const K = await import("./consulta-pasarela");
  const r = await leerPd(id);
  if (!r || r.st !== "pending" || r.mano || !r.enviada || !r.vieja) return { resultado: null, quedo: "ya_no_estaba" };
  if (o.origen === "barrido" && !(await K.tocaConsultar("sponsorship_refunds", id))) return { resultado: null, quedo: "sigue" };
  // Ya decidida por el equipo (gateway_review: cuál de las halladas vale): no se vuelve a preguntar; se cierra con la decisión.
  const resultado = (await K.revisada("sponsorship_refunds", id)) ? (await K.veredicto("sponsorship_refunds", id))!.resultado
    : await K.consultar({ tabla: "sponsorship_refunds", id, monto: r.amt, ciudad: r.city, negocio: r.biz, medio: "refund", objeto: r.pi }, o);
  const quedo = await cerrarConVeredictoPat(r);
  if (quedo === "sigue") await alertaPat(r, r.gref
    ? { es: `sin respuesta de Stripe en ${HORAS_LLAVE_STRIPE} h (${r.n} intentos, ${r.err ?? "sin motivo"}): ya no se manda con esa llave. El servidor le pregunta a Stripe y la cierra con lo que diga.`,
        en: `no answer from Stripe in ${HORAS_LLAVE_STRIPE} h (${r.n} attempts, ${r.err ?? "no reason"}): it is not sent with that key again. The server asks Stripe and closes it with the answer.` }
    : SIN_DATO);
  return { resultado, quedo };
}
const SIN_DATO: Bi = { es: `sin respuesta de Stripe en ${HORAS_LLAVE_STRIPE} h: se anotó sin el dato para buscarla en Stripe. Mira en Stripe si salió y resuélvela a mano (antes de marcarla, el servidor vuelve a preguntar).`,
  en: `no answer from Stripe in ${HORAS_LLAVE_STRIPE} h: it was recorded without the data to find it in Stripe. Check in Stripe whether it went out and resolve it by hand (the server asks again before marking it).` };
async function cerrarConVeredictoPat(r: Pd): Promise<QuedoPat> {
  const K = await import("./consulta-pasarela");
  const v = await K.veredicto("sponsorship_refunds", r.id);
  if (v?.resultado === "hecho" && v.stripe) return (await cerrarDevolucionPat(r, v.stripe, true)) ? "hecha" : "sigue";
  if (v?.resultado === "fallido") return (await fallarDevolucionPat(r, "consulta_fallido", true)) ? "fallida" : "sigue";
  if (v?.noLlego) {
    // La MISMA devolución vuelve a valer desde ahora con OTRA llave (key_n), una vez (la base pide que la anterior ya haya pasado HORAS_LLAVE_STRIPE), con su auditoría.
    const u = await tx(async (c) => {
      const x = await c.query(`update sponsorship_refunds set key_from = now(), key_n = key_n + 1, last_error = 'nunca_llego' where id = $1::bigint and status = 'pending' and manual_at is null
                                 and coalesce(key_from, created_at) <= now() - make_interval(hours => $2::int)`, [r.id, HORAS_LLAVE_STRIPE]);
      if (x.rowCount) await K.auditarCierre(c, "sponsorship_refunds", r.id, r.city, { estado: "nunca llegó a Stripe: se manda otra vez con otra llave", monto: money(r.amt) });
      return !!x.rowCount;
    });
    if (!u) return "sigue";
    const st = await ejecutarDevolucionPat(r.id);
    return st === "done" ? "hecha" : st === "failed" ? "fallida" : "reabierta";
  }
  return "sigue";
}

/* El barrido (de negocios o de eventos): dentro de la ventana, con su llave; pasada, las mandadas con su dato se preguntan (una vez cada CADA_MIN, las que hace
   más que no se preguntan primero); las anotadas sin el dato (antes de 0207), la alerta, una vez. */
async function barrerDevolucionesPat(kind: KindPat): Promise<number> {
  const K = await import("./consulta-pasarela");
  // 9t9 · Cada devolución por su cuenta (lib/barrido-uno.ts): antes el error de una se tragaba sin rastro; ahora queda en el registro y la tarea sale fallida.
  // Las de la ventana de la llave van por tandas sin repetir en la corrida (una que Stripe no contesta no tapa a las de detrás).
  const U = await import("./barrido-uno"), B = new U.Fallos(`devolucionesPat ${kind}`);
  let n = 0;
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string }>(
    `select z.id::text from sponsorship_refunds z where z.kind = $1 and z.status = 'pending' and z.manual_at is null and coalesce(z.key_from, z.created_at) > now() - make_interval(hours => $2::int)
        and not (z.id = any($3::bigint[])) order by z.created_at, z.id limit 50`, [kind, HORAS_LLAVE_STRIPE, vistos])).rows, (r) => `devolucion ${r.id}`, async (r) => {
    if ((await ejecutarDevolucionPat(r.id)) === "done") n++;
  }, { clave: (r) => r.id });
  const Q = (await db().query<{ id: string }>(
    `select z.id::text from sponsorship_refunds z left join lateral (select max(y.at) as ult from gateway_checks y where y.subject_kind = 'sponsorship_refunds' and y.subject_id = z.id) g on true
      where z.kind = $1 and z.status = 'pending' and z.manual_at is null and z.gateway_ref is not null and coalesce(z.key_from, z.created_at) <= now() - make_interval(hours => $2::int)
        and (g.ult is null or g.ult <= now() - make_interval(mins => $3::int))
      order by g.ult nulls first, z.created_at limit 20`, [kind, HORAS_LLAVE_STRIPE, K.CADA_MIN])).rows;
  await B.cada(Q, (r) => `consulta ${r.id}`, async (r) => { if ((await resolverDevolucionPat(r.id, { origen: "barrido" })).quedo === "hecha") n++; });
  const V = (await db().query<{ id: string }>(
    `select z.id::text from sponsorship_refunds z where z.kind = $1 and z.status = 'pending' and z.manual_at is null and z.gateway_ref is null
        and coalesce(z.key_from, z.created_at) <= now() - make_interval(hours => $2::int)
        and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'sponsorship_refunds:' || z.id::text) order by z.created_at limit 50`, [kind, HORAS_LLAVE_STRIPE])).rows;
  await B.cada(V, (x) => `alerta ${x.id}`, async (x) => { const r = await leerPd(x.id); if (r) await alertaPat(r, SIN_DATO); });
  B.fin();
  return n;
}

/* ── «Resolver a mano» (lib/devolucion-consulta.ts › antesDeAMano): la que sigue sin resolver (en camino o rechazada por Stripe; nunca una hecha), lo que se le
   pregunta a la pasarela y su cierre si Stripe dice que salió (el mismo cierre, una vez, solo si sigue en camino). ── */
export async function patParaConsulta(id: string): Promise<Pd | null> {
  const r = await leerPd(id);
  return r && r.st !== "done" && !r.mano ? r : null;
}
export async function cerrarPatPorConsulta(id: string, stripeRefund: string): Promise<boolean> {
  const r = await leerPd(id);
  if (!r || r.st !== "pending" || r.mano) return false;
  return cerrarDevolucionPat(r, stripeRefund, true);
}


/* ── Negocios ── */

export type PrecioPat = { week: number; month: number; puestos: number; diasAdelante: number };
export async function preciosNegocio(): Promise<PrecioPat> {
  const v = await valores("patrocinio_semana_cents", "patrocinio_mes_cents", "patrocinio_puestos", "patrocinio_dias_adelante");
  return { week: v.patrocinio_semana_cents, month: v.patrocinio_mes_cents, puestos: v.patrocinio_puestos, diasAdelante: v.patrocinio_dias_adelante };
}

/* Puestos libres de una categoría y ciudad para un período, y si no hay, cuándo se libera uno (el primer fin de un patrocinio desde el que cabe
   uno más durante el período). 29 nov (0247) · También el fin de una renovación en camino (guarda su puesto hasta ahí: patrocinio_a_la_vez). */
export async function puestosLibres(ciudad: string, cat: string, a: string, b: string, puestos: number, dur: "week" | "month"): Promise<{ libres: number; libre: string | null }> {
  const r = (await db().query<{ n: number; libre: string | null }>(
    `select patrocinio_a_la_vez($1, $2, $3::timestamptz, $4::timestamptz, null) as n,
            (select to_char(min(x.t) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from (select distinct s.ends_at as t from sponsorships s
               where s.city_id = $1 and s.category_id = $2 and s.status in ('reservado', 'activo') and s.ends_at > $3::timestamptz
               union select (q.detail->>'hasta')::timestamptz from sponsorships s join offsession_charges q on q.kind = 'patrocinio_negocio' and q.ref_id = s.id::text and q.status = 'pending'
               where s.city_id = $1 and s.category_id = $2 and s.status = 'activo' and q.detail ? 'hasta' and (q.detail->>'hasta')::timestamptz > $3::timestamptz) x
              where patrocinio_a_la_vez($1, $2, x.t, x.t + case when $6 = 'week' then interval '7 days' else interval '1 month' end, null) < $5) as libre`,
    [ciudad, cat, a, b, puestos, dur])).rows[0]!;
  return { libres: Math.max(0, puestos - r.n), libre: r.n >= puestos ? r.libre : null };
}

/* Para la pantalla de elegir: con esa duración y desde ese día (hoy u otro, hasta patrocinio_dias_adelante), qué fechas quedan y cuántos puestos
   libres hay; sin puestos, desde qué día se libera uno. Solo lectura: al pagar se vuelve a revisar todo con candado. */
export type Consulta = { desde: string; hasta: string; a: string; b: string; libres: number; puestos: number; libre: string | null; max: string } | null;
export async function consultarPuestos(negocio: string, dur: "week" | "month", desde: string): Promise<Consulta> {
  if (desde !== "hoy" && !FECHA.test(desde)) return null;
  const n = await negocioPat(null, negocio);
  if (!n) return null;
  const P = await preciosNegocio();
  const d = (await db().query<{ hoy: string; max: string }>(`select (now() at time zone $1)::date::text as hoy, ((now() at time zone $1)::date + $2::int)::text as max`, [n.tz, P.diasAdelante])).rows[0]!;
  if (desde !== "hoy" && (desde < d.hoy || desde > d.max)) return null;
  const f = await fechasPeriodo(null, n.city_id, desde === d.hoy ? "hoy" : desde, dur, { tabla: "sponsorships", negocio, categoria: n.category_id });
  if (!f) return null;
  const l = await puestosLibres(n.city_id, n.category_id, f.a, f.b, P.puestos, dur);
  const fin = (await db().query<{ hasta: string; libre: string | null }>(`select ($1::timestamptz at time zone $2)::date::text as hasta, ($3::timestamptz at time zone $2)::date::text as libre`, [f.b, n.tz, l.libre])).rows[0]!;
  return { desde: f.dia, hasta: fin.hasta, a: f.a, b: f.b, libres: l.libres, puestos: P.puestos, libre: fin.libre, max: d.max };
}

/* «Renovar otra semana / otro mes» (24 nov): la pantalla de pagar enseña las fechas del período que SE VA A COBRAR, calculadas igual que en
   comprarPatrocinio con renovarDe: el patrocinio vivo o reservado de este negocio, el día en que termina (zona de la ciudad) y fechasPeriodo con la
   misma cadena del mes. Sin el tope de patrocinio_dias_adelante, como al pagar una renovación (consultarPuestos lo exige y con un fin a más de 60
   días no devolvía nada: la pantalla no enseñaba las fechas aunque el cobro sí se hacía). Solo lectura: no cambia qué se cobra ni cuándo; al
   pagar se vuelve a calcular todo (guardián patrocinioRenovarFechas). */
export async function consultarRenovacion(negocio: string, renovarDe: string, dur: "week" | "month"): Promise<Consulta> {
  if (!/^\d{1,18}$/.test(renovarDe)) return null;
  const n = await negocioPat(null, negocio);
  if (!n || n.status !== "active" || !n.ciudad_on) return null;
  const v = (await db().query<{ dia: string }>(
    `select (s.ends_at at time zone $3)::date::text as dia from sponsorships s
      where s.id = $1::bigint and s.business_id = $2 and s.status in ('activo', 'reservado')`, [renovarDe, negocio, n.tz])).rows[0];
  if (!v) return null;
  const P = await preciosNegocio();
  const f = await fechasPeriodo(null, n.city_id, v.dia, dur, { tabla: "sponsorships", negocio, categoria: n.category_id });
  if (!f) return null;
  const l = await puestosLibres(n.city_id, n.category_id, f.a, f.b, P.puestos, dur);
  const fin = (await db().query<{ hasta: string; libre: string | null; max: string; hoy: string }>(
    `select ($1::timestamptz at time zone $2)::date::text as hasta, ($3::timestamptz at time zone $2)::date::text as libre, ((now() at time zone $2)::date + $4::int)::text as max,
            (now() at time zone $2)::date::text as hoy`,
    [f.b, n.tz, l.libre, P.diasAdelante])).rows[0]!;
  // Lo mismo que rechaza el cobro de una renovación (comprarPatrocinio): un período que empieza antes de hoy no se paga.
  if (f.dia < fin.hoy) return null;
  return { desde: f.dia, hasta: fin.hasta, a: f.a, b: f.b, libres: l.libres, puestos: P.puestos, libre: fin.libre, max: fin.max };
}

type NegPat = { id: string; name: string; city_id: string; category_id: string; status: string; ciudad_on: boolean; tz: string };
async function negocioPat(c: PoolClient | null, id: string) {
  return (await (c ?? db()).query<NegPat>(
    `select b.id, b.name, b.city_id, b.category_id, b.status, ci.status = 'on' as ciudad_on, ci.timezone as tz from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [id])).rows[0] ?? null;
}

/* S-48 · El precio bajó entre que se enseñó y se pagó: se cobró el menor y se dice. */
export const BAJO = (cents: number): Bi => ({ es: `El precio bajó: pagaste ${money(cents)}.`, en: `The price went down: you paid ${money(cents)}.` });
export type CompraIn = { dur: "week" | "month"; desde: "hoy" | string; pm: string; renovar: boolean; clave: string; renovarDe?: string | null; /* S-48 · lo que enseñó la pantalla (Montos): solo se compara */ visto?: unknown };
/* Comprar (o reservar, o «Renovar otra semana»): ver arriba. `quien` = la persona del panel con permiso de Cobros (lo revisa la acción). */
export async function comprarPatrocinio(negocio: string, quien: string, x: CompraIn): Promise<ResPat> {
  if (x.dur !== "week" && x.dur !== "month") return no("Elige 1 semana o 1 mes.", "Choose 1 week or 1 month.");
  if (!CLAVE.test(String(x.clave ?? ""))) return no("Vuelve a intentarlo.", "Try again.");
  if (x.desde !== "hoy" && !FECHA.test(String(x.desde ?? ""))) return no("Elige cuándo empieza.", "Choose when it starts.");
  const tv = await tarjetaParaCobrar(quien, String(x.pm ?? ""));
  if (!tv.ok) return { ok: false, msg: tv.mensaje };
  const card = await tarjetaDe(quien, String(x.pm ?? ""));
  if (!card) return no("Elige una tarjeta guardada.", "Choose a saved card.");
  const n = await negocioPat(null, negocio);
  if (!n || n.status !== "active") return no("Tu página tiene que estar publicada para patrocinar.", "Your page has to be live to sponsor.");
  const pn = await puedeEmpezarNuevo({ negocio, persona: quien }); // Decisión DE · comprar es algo nuevo
  if (!pn.ok) return { ok: false, msg: textoParte(pn.parte, pn.parte === "negocio" ? "negocio" : "cliente") };
  if (!n.ciudad_on) return no("Tu ciudad todavía no abre: el patrocinio se compra cuando abra.", "Your city is not open yet: sponsorships can be bought once it opens.");
  const P = await preciosNegocio();
  // «Renovar otra semana / otro mes»: empieza cuando termina el que tienes.
  let desde = x.desde, renovarDe: string | null = null;
  if (x.renovarDe) {
    if (!/^\d{1,18}$/.test(String(x.renovarDe))) return no("Ese patrocinio ya terminó.", "That sponsorship already ended.");
    const v = (await db().query<{ fin: string; dia: string }>(
      `select to_char(s.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as fin, (s.ends_at at time zone $3)::date::text as dia from sponsorships s
        where s.id = $1::bigint and s.business_id = $2 and s.status in ('activo', 'reservado')`, [x.renovarDe, negocio, n.tz])).rows[0];
    if (!v) return no("Ese patrocinio ya terminó.", "That sponsorship already ended.");
    desde = v.dia; renovarDe = String(x.renovarDe);
  }
  const f = await fechasPeriodo(null, n.city_id, desde, x.dur, { tabla: "sponsorships", negocio, categoria: n.category_id });
  if (!f) return no("Vuelve a intentarlo.", "Try again.");
  const hoy = (await db().query<{ hoy: string; max: string }>(`select (now() at time zone $1)::date::text as hoy, ((now() at time zone $1)::date + $2::int)::text as max`, [n.tz, P.diasAdelante])).rows[0]!;
  if (f.dia < hoy.hoy) return no("Elige hoy o un día que viene.", "Choose today or an upcoming day.");
  if (f.dia > hoy.max && !renovarDe) return no(`Se reserva hasta ${P.diasAdelante} días adelante.`, `You can book up to ${P.diasAdelante} days ahead.`);
  const centavos = x.dur === "week" ? P.week : P.month, idem = `pat-negocio-${negocio}-${x.clave}`;
  // Ya se hizo con esta clave (doble toque, o la red se cortó después de cobrar): lo mismo otra vez.
  const ya = (await db().query<{ id: string }>(`select ref_id::text as id from sponsorship_payments where idem_key = $1`, [idem])).rows[0];
  if (ya) return { ok: true, id: ya.id };
  // Seguridad · S-48 · Lo que enseñó la pantalla contra el precio de ahora: si subió no se cobra nada y se dice; si bajó, se cobra el menor.
  const v = montoVisto(x.visto, { total: centavos });
  if (!v.vale) return { ok: false, msg: v.msg };
  const empiezaHoy = f.dia === hoy.hoy || (!!renovarDe && Date.parse(f.a) <= Date.now());
  let retenido: string | null = null, otroMonto: { id: string; cobrado: number } | null = null;
  try {
    const r = await tx(async (c): Promise<ResPat & { aviso?: { hasta: string } }> => {
      await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`pat:${n.city_id}:${n.category_id}`]);
      // Seguridad · S-65
      const hecha = (await c.query<{ id: string }>(`select ref_id::text as id from sponsorship_payments where idem_key = $1`, [idem])).rows[0];
      if (hecha) return { ok: true, id: hecha.id };
      if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: quien }); // Seguridad · S-65 · la llave tiene RLS
      { const cb = await llaveCambiada(c, quien, x.clave, "patrocinio", negocio); if (cb) return no(cb.es, cb.en); }
      const cruza = (await c.query(`select 1 from sponsorships where business_id = $1 and category_id = $2 and city_id = $3 and status in ('reservado', 'activo') and starts_at < $5::timestamptz and ends_at > $4::timestamptz`,
        [negocio, n.category_id, n.city_id, f.a, f.b])).rowCount;
      if (cruza) return no("Ya tienes un patrocinio en esas fechas.", "You already have a sponsorship on those dates.");
      // 0247 · Su propia renovación en camino (esperando al banco de quien la paga, o a que Stripe conteste) cubre esas fechas: otro sería cobrar dos veces.
      const ren = (await c.query<{ banco: boolean }>(`select ${renovEnCaminoSql("sponsorships", "patrocinio_negocio")} and s.business_id = $1 and s.category_id = $2 and s.city_id = $3 limit 1`,
        [negocio, n.category_id, n.city_id, f.a, f.b])).rows[0];
      if (ren) return ren.banco ? no(RENOV_BANCO_COMPRA.es, RENOV_BANCO_COMPRA.en) : no(RENOV_CAMINO_COMPRA.es, RENOV_CAMINO_COMPRA.en);
      const vivos = (await c.query<{ n: number }>(`select patrocinio_a_la_vez($1, $2, $3::timestamptz, $4::timestamptz, null) as n`, [n.city_id, n.category_id, f.a, f.b])).rows[0]!.n;
      if (vivos >= P.puestos) return { ok: false, sinPuestos: true, msg: { es: "Ya no quedan puestos en esas fechas. No se cobró nada.", en: "There are no slots left on those dates. Nothing was charged." } };
      // POR-2 · La tarjeta queda tomada hasta guardar el patrocinio (el último candado).
      const fj = await fijarTarjeta(c, quien, card.pm);
      if (!fj.ok) return { ok: false, msg: fj.mensaje };
      const cobro: Cobro = { kind: "negocio", negocio, ciudad: n.city_id, payer: quien, pm: card.pm, centavos, idem, razon: renovarDe ? "renovacion" : "compra", meta: { business_id: negocio, category_id: n.category_id }, enSesion: true };
      const p = await cobrar(cobro);
      // 3-D Secure: la hoja del banco (verificar) y la pantalla vuelve a mandar lo mismo con la misma clave; no se guardó nada.
      if (!p.ok) return { ok: false, msg: p.msg, ...(p.verificar ? { verificar: p.verificar } : {}) };
      if (p.retenido) retenido = p.pi;
      const id = (await c.query<{ id: string }>(
        `insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew, renewed_from)
         values ($1, $2, $3, $4::timestamptz, $5::timestamptz, $6, $7, $8, $9, $10, $11, $12::bigint) returning id::text`,
        [negocio, n.category_id, n.city_id, f.a, f.b, x.dur, empiezaHoy ? "activo" : "reservado", centavos, quien, card.pm, !!x.renovar, renovarDe])).rows[0]!.id;
      const cobrado = await capturarCobro(p, centavos);
      await anotarPago(c, { ...cobro, centavos: cobrado, ref: id, pi: p.pi, marca: p.marca, l4: p.l4 });
      otroMonto = { id, cobrado };
      await cerrarLlave(c, quien, x.clave, "patrocinio", negocio, {}); // Seguridad · S-65
      await c.query(`update sponsorship_waits set status = 'compro' where kind = 'negocio' and business_id = $1 and status = 'espera'`, [negocio]);
      await auditarNegocio(c, quien, negocio, n.city_id, renovarDe ? "patrocinio.renovar" : "patrocinio.comprar",
        { patrocinio: id, duracion: x.dur, desde: f.a, hasta: f.b, monto: money(centavos), renovar_solo: !!x.renovar, estado: empiezaHoy ? "activo" : "reservado" });
      return { ok: true, id, estado: empiezaHoy ? "activo" : "reservado", ...(v.bajo ? { msg: BAJO(centavos) } : {}), aviso: { hasta: f.b } };
    });
    if (r.ok && r.estado === "activo" && r.aviso) await avisoNeg(negocio, "biz_patrocinio_activo", { hasta: r.aviso.hasta, monto: money(centavos) }).catch(() => undefined);
    // 25 nov (revisión de 621f214) · Stripe capturó otro monto que el pedido: el equipo de dinero lo sabe (fuera de la transacción, ya guardada).
    const om = otroMonto as { id: string; cobrado: number } | null;
    if (r.ok && om) await (await import("./dinero-alertas")).alertarOtroMonto("sponsorships", om.id, centavos, om.cobrado, { negocio, ciudad: n.city_id, que: { es: `Patrocinio ${om.id}`, en: `Sponsorship ${om.id}` } });
    return r;
  } catch (e) {
    const sc = await soltarRetenido(retenido, e, { que: { es: `Patrocinio del negocio (${idem}; la compra no se guardó)`, en: `Business sponsorship (${idem}; the purchase was not saved)` }, monto: centavos, persona: quien, negocio, ciudad: n.city_id });
    if (sc) return sc;
    const d = errorDePuestos(e);
    if (d) return d;
    throw e;
  }
}

/* «Avísame si se libera antes». */
export async function avisameLibre(negocio: string, quien: string): Promise<ResPat> {
  const n = await negocioPat(null, negocio);
  if (!n) return no("Ese negocio no existe.", "That business does not exist.");
  await db().query(`insert into sponsorship_waits (kind, business_id, category_id, city_id, user_id) values ('negocio', $1, $2, $3, $4) on conflict do nothing`, [negocio, n.category_id, n.city_id, quien]);
  return { ok: true };
}

/* POR-2 · «Usar esta en su lugar»: la renovación sola de un patrocinio (de un negocio o de un evento) pasa a otra tarjeta de quien lo paga. Con su renovación en
   camino o esperando a su banco, no cambia (ese cobro va con la de su intención). El patrocinio, después el candado de sus cobros y al final la tarjeta. */
export async function cambiarTarjetaPatrocinio(kind: "negocio" | "evento", quien: string, id: string, de: string, a: string): Promise<ResPat> {
  if (!/^\d{1,18}$/.test(String(id))) return no("Ese patrocinio no existe.", "That sponsorship does not exist.");
  const T = kind === "evento" ? "event_sponsorships" : "sponsorships", K = kind === "evento" ? "patrocinio_evento" : "patrocinio_negocio";
  return tx(async (c): Promise<ResPat> => {
    const s = (await c.query<{ ref: string; ciudad: string }>(`select ${kind === "evento" ? "event_id::text as ref, city_id as ciudad from event_sponsorships" : "business_id as ref, city_id as ciudad from sponsorships"}
       where id = $1::bigint and payer_user_id = $2::uuid and card_pm = $3 and status in ('activo', 'reservado') for update`, [id, quien, de])).rows[0];
    if (!s) return no("Ese patrocinio ya cambió.", "That sponsorship already changed.");
    await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:' || $1 || ':' || $2))`, [K, id]);
    if ((await c.query(`select 1 from offsession_charges where kind = $1 and ref_id = $2 and status = 'pending'`, [K, id])).rowCount) return no("Su renovación va en camino o espera a tu banco.", "Its renewal is on its way or waiting for your bank.");
    const fj = await fijarTarjeta(c, quien, a);
    if (!fj.ok) return { ok: false, msg: fj.mensaje };
    await c.query(`update ${T} set card_pm = $2 where id = $1::bigint`, [id, a]);
    if (kind === "evento") await (await import("./patrocinio-evento")).auditarEvento(c, quien, s.ref, s.ciudad, "patrocinio_evento.tarjeta", { patrocinio: id });
    else await auditarNegocio(c, quien, s.ref, s.ciudad, "patrocinio.tarjeta", { patrocinio: id });
    return { ok: true, id };
  });
}

/* Renovación sola (encendida o apagada) del patrocinio vivo. La tarjeta es la del pago. */
export async function renovarSolo(negocio: string, quien: string, id: string, on: boolean): Promise<ResPat> {
  if (!/^\d{1,18}$/.test(String(id))) return no("Ese patrocinio no existe.", "That sponsorship does not exist.");
  // 9n · El cambio y su auditoría, en la misma transacción (guardián auditoriaEnLaTransaccion).
  const r = await tx(async (c) => {
    const r = await c.query<{ city_id: string }>(`update sponsorships set auto_renew = $3 where id = $1::bigint and business_id = $2 and status in ('activo', 'reservado') and card_pm is not null returning city_id`, [id, negocio, !!on]);
    if (r.rowCount) await auditarNegocio(c, quien, negocio, r.rows[0]!.city_id, on ? "patrocinio.renovar_solo_on" : "patrocinio.renovar_solo_off", { patrocinio: id });
    return r;
  });
  if (!r.rowCount) return no("Ese patrocinio ya terminó.", "That sponsorship already ended.");
  // 0247 · Apagarla mientras la renovación espera al banco de quien la paga es «no la voy a confirmar»: se cierra en el acto (su intento se cancela en Stripe)
  // y la pantalla dice lo que pasó.
  if (!on) return { ok: true, ...(await renovEnEsperaDice(await cerrarRenovEnEspera("negocio", id))) };
  return { ok: true };
}
/* Seguridad · S-48 (0605) · «Aceptar el precio nuevo» para la próxima renovación. Solo quien lo paga (se cobra a su tarjeta), con el precio que está viendo: si volvió a
   subir, no se acepta y se enseña el nuevo. No cobra nada ahora. */
export const SOLO_QUIEN_PAGA = no("El precio nuevo lo acepta quien pagó el patrocinio: se cobra a su tarjeta.", "Whoever paid for the sponsorship accepts the new price: it is charged to their card.");
export async function aceptarPrecioRenov(negocio: string, quien: string, id: string, visto: unknown): Promise<ResPat> {
  if (!/^\d{1,18}$/.test(String(id))) return no("Ese patrocinio no existe.", "That sponsorship does not exist.");
  return tx(async (c): Promise<ResPat> => {
    const s = (await c.query<{ city_id: string; duration: "week" | "month"; payer: string }>(`select city_id, duration, payer_user_id::text as payer from sponsorships
      where id = $1::bigint and business_id = $2 and status in ('activo', 'reservado') and auto_renew and card_pm is not null for update`, [id, negocio])).rows[0];
    if (!s) return no("Ese patrocinio ya terminó.", "That sponsorship already ended.");
    if (s.payer !== quien) return SOLO_QUIEN_PAGA;
    const P = await preciosNegocio(), cents = s.duration === "week" ? P.week : P.month, v = montoVisto(visto, { total: cents });
    if (!v.vale) return { ok: false, msg: v.msg };
    await c.query(`update sponsorships set renew_ok_cents = $2 where id = $1::bigint`, [id, cents]);
    await auditarNegocio(c, quien, negocio, s.city_id, "patrocinio.precio_aceptado", { patrocinio: id, monto: money(cents) });
    return { ok: true, id };
  });
}
/* 29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · Lo que se decide sobre un patrocinio cuya renovación espera al banco de quien la paga (se
   apagó «Renovar», lo terminó el dueño o To'Latino): se cierra en el acto, no a la siguiente mirada espaciada del barrido (si no, todavía la podría confirmar):
   terminarRenovacionSuelta (con el patrocinio vivo, su vencimiento con forzar; terminado, la cierra mirando a Stripe). Lo que pasó: «renovado» (ya la había
   confirmado: se renovó con ese cobro), «cerrada» (su intento cancelado, no se cobró nada) o null (no esperaba al banco, o Stripe no contestó: lo cierra el
   barrido). */
export async function cerrarRenovEnEspera(kind: "negocio" | "evento", id: string): Promise<"renovado" | "cerrada" | null> {
  const CF = await import("./cobro-fuera");
  const a = await CF.enCamino(kind === "evento" ? "patrocinio_evento" : "patrocinio_negocio", id);
  const V = a ? await CF.verifCobro(a.idem) : null;
  if (!a || !V || V.st !== "pendiente") return null;
  await terminarRenovacionSuelta(a).catch((e) => console.error("[patrocinio] cerrar la renovación en espera", kind, id, e instanceof Error ? e.message : e));
  const b = await CF.intencion(a.id);
  return b?.st === "done" ? "renovado" : b?.st === "failed" ? "cerrada" : null;
}
/* 29 nov (0247) · Las renovaciones que esperan al banco de un patrocinio que ya no está vivo porque lo terminó un camino por tandas (el negocio dejó de estar
   publicado; el evento se canceló o ya pasó): las cierra el barrido de los patrocinios en la misma vuelta (terminarRenovacionSuelta: su intento cancelado; si
   ya estaba cobrada, el equipo de dinero decide), no a la siguiente mirada espaciada. Por la llave de las intenciones en camino; casi siempre ninguna. */
export async function renovSueltasEnEspera(kind: "patrocinio_negocio" | "patrocinio_evento"): Promise<{ id: string }[]> {
  const T = kind === "patrocinio_evento" ? "event_sponsorships" : "sponsorships";
  return (await db().query<{ id: string }>(
    `select q.id::text from offsession_charges q join ${T} s on s.id = q.ref_id::bigint
      where q.kind = $1 and q.status = 'pending' and q.ref_id ~ '^[0-9]{1,18}$' and s.status <> 'activo'
        and exists (select 1 from payment_actions pa where pa.base_idem = q.idem_key || '-cobro' and pa.status = 'pendiente' and pa.expires_at > now())
      order by q.id limit 100`, [kind])).rows;
}
/* 23 dic (plan cta2) · Después de cambiar el dueño: las renovaciones de sus patrocinios que esperaban al banco de quien pagaba antes se cierran en el acto (cerrarRenovEnEspera ›
   el vencimiento con sinDueno: el intento se cancela en Stripe; si ya estaba cobrado, se devuelve). La que no conteste la sigue el barrido por el mismo camino. */
export async function soltarRenovDelAnterior(negocio: string): Promise<void> {
  const L = (await db().query<{ id: string; ev: boolean }>(
    `select s.id::text, false as ev from sponsorships s where s.business_id = $1 and s.status = 'activo' and s.card_pm is null and ${RENOV_BANCO_SQL("patrocinio_negocio", "s")}
     union all select s.id::text, true from event_sponsorships s where s.business_id = $1 and s.status = 'activo' and s.card_pm is null and ${RENOV_BANCO_SQL("patrocinio_evento", "s")}`, [negocio])).rows;
  for (const x of L) await cerrarRenovEnEspera(x.ev ? "evento" : "negocio", x.id);
}
/* Lo que dice la pantalla de eso (msg), con lo que pasó de verdad. */
export const renovEnEsperaDice = async (q: "renovado" | "cerrada" | null): Promise<{ msg?: Bi }> => q === "renovado"
  ? { msg: { es: "Tu banco ya había confirmado la renovación: el patrocinio se renovó con ese cobro y ya no se renueva solo.", en: "Your bank had already confirmed the renewal: the sponsorship renewed with that charge and will not renew by itself again." } }
  : q === "cerrada" ? { msg: { es: "Renovación apagada: no se cobró nada y el patrocinio no se renueva.", en: "Renewal off: nothing was charged and the sponsorship does not renew." } } : {};

/* «Terminar antes» (el dueño): deja de salir ya; lo pagado no se devuelve (lo dice la pantalla antes de confirmar). «Cancelar reserva» (no
   empezó): se devuelve todo (lo decide la base, 'todo'). */
export async function terminarPorDueno(negocio: string, quien: string, id: string): Promise<ResPat> {
  if (!/^\d{1,18}$/.test(String(id))) return no("Ese patrocinio no existe.", "That sponsorship does not exist.");
  const r = await tx(async (c) => {
    const r = await c.query<{ city_id: string; status: string; refund_cents: number | null }>(
    `update sponsorships set status = case when status = 'reservado' then 'cancelado' else 'terminado' end, end_kind = 'dueno', ended_at = now(), ended_by = $3, auto_renew = false,
            ${DEVOLUCION("case when status = 'reservado' then 'todo' else 'nada' end", "'reserva_cancelada'", false)}
      where id = $1::bigint and business_id = $2 and status in ('activo', 'reservado') returning city_id, status, refund_cents`, [id, negocio, quien]);
    const x = r.rows[0];
    if (x) await auditarNegocio(c, quien, negocio, x.city_id, "patrocinio.terminar", { patrocinio: id, estado: x.status, devolver: x.refund_cents ? money(x.refund_cents) : null });
    return r;
  });
  if (!r.rowCount) return no("Ese patrocinio ya terminó.", "That sponsorship already ended.");
  // 0247 · Su renovación que esperaba al banco se cierra en el acto (nadie la puede confirmar ya).
  await cerrarRenovEnEspera("negocio", id);
  return devolverYDecir("negocio", id, r.rows[0]!.refund_cents);
}

/* ── La vitrina de la página de categoría ── */
/* Los patrocinios activos de la categoría en la ciudad, con lo que pide la página (país, antojo, filtros) y en el radio de la lista: el negocio
   también sigue en su lugar normal de la lista. Rotan cada hora (nadie sale siempre primero). Una consulta; las tarjetas las arma armarTarjetas. */
export async function vitrinaCategoria(p: Punto, cat: string, sub: Regla | null, filtros: string[]): Promise<(Resultado & { sid: string })[]> {
  const params: unknown[] = [p.ciudad, cat];
  const extra = condiciones({ sub, filtros }, params);
  const r = await db().query<Resultado & ConFotosJ & { sid: string; rn?: number }>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — condiciones() solo pone $n; CTE validado
    `${CTE(p)},
          sp as (select id, business_id from sponsorships where city_id = $1 and category_id = $2 and status = 'activo' and starts_at <= now() and ends_at > now()),
          base as (select ${COLUMNAS}, (select sp.id from sp where sp.business_id = b.id order by sp.id limit 1) as sn ${DESDE} and b.category_id = $2 and b.id in (select business_id from sp)${extra}),
          r as (select *, sn::text as sid, (row_number() over (order by sn) - 1)::int as rk, count(*) over ()::int as nn from base)
     select r.*, ${FOTOS("r")}, ${EXTRAS("r")} from r order by mod(rk + (extract(epoch from now()) / 3600)::bigint, greatest(nn, 1)) limit ${cfgPuestos}`,
    params);
  return r.rows.map(({ rn: _rn, ...x }) => (void _rn, conFotos(x)));
}
const cfgPuestos = "(select cfg_int('patrocinio_puestos'))";

/* Vistas (la vitrina se mostró a alguien): las cuenta la base (cifras derivadas), una vez por persona (o dispositivo) y día. Nunca rompen la página.
   «Entraron» (tocaron la tarjeta) va por lib/patrocinio-entrada.ts › entroPatrocinado (28 nov: la vieja contarEntrada de aquí ya no la llamaba nadie). */
export async function contarVistas(kind: "negocio" | "evento", ids: string[], quien: string | null, dev: string | null) {
  const L = ids.filter((x) => /^\d{1,18}$/.test(x));
  if (!L.length || (!quien && !dev)) return;
  await db().query(`select patrocinio_vistas($1, $2::bigint[], $3::uuid, $4::uuid)`, [kind, L, quien, dev]).catch((e) => console.error("[patrocinio] vistas", e instanceof Error ? e.message : e));
}

/* La tarjeta del propio negocio, tal como sale en Patrocinados (la vista previa del panel): desde el centro de su ciudad. */
export async function tarjetaPropia(negocio: string, lang: "es" | "en"): Promise<Tarjeta | null> {
  const ci = (await db().query<{ ciudad: string; lat: number; lng: number }>(
    `select b.city_id as ciudad, st_y(ci.center::geometry) as lat, st_x(ci.center::geometry) as lng from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [negocio])).rows[0];
  if (!ci) return null;
  const p: Punto = { ciudad: ci.ciudad, lat: ci.lat, lng: ci.lng, rad: 100 };
  const r = await db().query<Resultado & ConFotosJ>(`${CTE(p)} select ${COLUMNAS}, ${FOTOS("b")} from businesses b join business_stats_cache s on s.business_id = b.id, c, t where b.id = $2`, [ci.ciudad, negocio]);
  if (!r.rows[0]) return null;
  const { armarTarjetas } = await import("./tarjetas");
  return (await armarTarjetas(ci.ciudad, r.rows.map((x) => conFotos(x)), lang, null))[0] ?? null;
}

/* ── El panel (Cobros y plan › Patrocinio) ── */
export type FilaPat = { id: string; estado: "reservado" | "activo" | "terminado" | "cancelado"; dur: Dur; desde: string; hasta: string; precio: number; renovar: boolean; tarjeta: string | null;
  fin: string | null; finKind: string | null; finMotivo: string | null; vistas: number; entraron: number; pedidos: number; dias: number; dia: number; devuelto: number } & RenovPanel & RenovOk;
/* S-48 (0605) · Lo más que aceptó para renovar (vacío: lo que pagó) y si la persona del panel es quien lo paga (solo esa persona acepta un precio mayor). */
export type RenovOk = { renovOk: number | null; paga: boolean };
/* 29 nov (LAUNCH 9q «La renovación sola de un patrocinio», 0247) · Lo que el panel dice de la renovación de un patrocinio: banco = espera que quien la paga la
   confirme con su banco (su verificación viva: el enlace, cuánto, hasta cuándo puede, el período que cobra y si es la persona del panel); renovNo = no se
   renovó porque no se confirmó («vencida»: a tiempo; «banco_no»: su banco no la confirmó; «apagada»: se apagó «Renovar» mientras esperaba). Lo mismo en el
   Super Admin (RENOV_ADMIN_SQL). */
/* 29 nov (revisión de Fable de 61f4aba) · Y «no_sigue»: dejó de estar publicado mientras esperaba al banco. */
export type RenovPanel = { banco: { pi: string; monto: number; vence: string; hasta: string | null; mio: boolean } | null; renovNo: "vencida" | "banco_no" | "apagada" | "no_sigue" | null };
const RENOV_NO_SQL = (kind: "patrocinio_negocio" | "patrocinio_evento") => `(select case q.last_error when 'patrocinio_sin_verificar' then 'vencida' when 'patrocinio_banco_no' then 'banco_no' when 'patrocinio_no_renueva' then 'apagada'
                                                                                                    when 'patrocinio_no_sigue' then 'no_sigue' end
     from offsession_charges q where q.payer_user_id = s.payer_user_id and q.kind = '${kind}' and q.ref_id = s.id::text and q.status = 'failed'
      and q.last_error in ('patrocinio_sin_verificar', 'patrocinio_banco_no', 'patrocinio_no_renueva', 'patrocinio_no_sigue') order by q.id desc limit 1)`;
export const RENOV_PANEL_SQL = (kind: "patrocinio_negocio" | "patrocinio_evento", uid: string) => `(select json_build_object('pi', pa.pi, 'monto', pa.amount_cents,
      'vence', to_char(pa.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'hasta', q.detail->>'hasta', 'mio', pa.user_id = ${uid})
     from offsession_charges q join payment_actions pa on pa.base_idem = q.idem_key || '-cobro'
    where q.kind = '${kind}' and q.ref_id = s.id::text and q.status = 'pending' and pa.status = 'pendiente' and pa.expires_at > now() order by pa.created_at desc limit 1) as banco,
  ${RENOV_NO_SQL(kind)} as "renovNo"`;
export const RENOV_ADMIN_SQL = (kind: "patrocinio_negocio" | "patrocinio_evento") => `coalesce(case when ${RENOV_BANCO_SQL(kind, "s")} then 'pendiente' end, ${RENOV_NO_SQL(kind)}) as banco`;
export type PatPanel = {
  negocio: { id: string; nombre: string; cat: string; catL: Bi; ciudad: string; ciudadN: string; pro: boolean; tz: string };
  precios: PrecioPat; libres: { week: Consulta; month: Consulta }; hoy: string; previa: Tarjeta | null;
  vivo: FilaPat | null; siguiente: FilaPat | null; pasados: FilaPat[]; recibos: Recibo[];
  espera: boolean; tarjetas: { pm: string; marca: string; ultimos4: string; vence: string; def: boolean }[]; modo: "stripe" | "simulador" | "apagado"; pk: string | null;
};
/* Un recibo del libro: un cobro (compra o renovación) o una devolución (con sus días). */
export type Recibo = { at: string; monto: number; tarjeta: string; razon: string; dias: number | null };
const FILA = `s.id::text, s.status as estado, s.duration as dur, to_char(s.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde,
  to_char(s.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hasta, s.price_cents as precio, s.auto_renew as renovar, s.renew_ok_cents as "renovOk", s.payer_user_id = $2::uuid as paga,
  (select upper(t.marca) || ' ·· ' || t.l4 from tarjeta_resumen(s.card_pm) t) as tarjeta,
  to_char(s.ended_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as fin, s.end_kind as "finKind", s.end_reason as "finMotivo",
  coalesce(st.views, 0)::int as vistas, coalesce(st.entries, 0)::int as entraron, coalesce(st.orders, 0)::int as pedidos,
  greatest(1, ceil(extract(epoch from s.ends_at - s.starts_at) / 86400))::int as dias, least(greatest(1, ceil(extract(epoch from now() - s.starts_at) / 86400))::int, greatest(1, ceil(extract(epoch from s.ends_at - s.starts_at) / 86400))::int) as dia,
  coalesce((select r.amount_cents from sponsorship_payments r where r.kind = 'negocio' and r.ref_id = s.id and r.reason = 'devolucion'), 0)::int as devuelto,
  ${RENOV_PANEL_SQL("patrocinio_negocio", "$2::uuid")}`;

export async function patPanel(negocio: string, userId: string, lang: "es" | "en"): Promise<PatPanel | null> {
  const n = (await db().query<PatPanel["negocio"] & { status: string }>(
    `select b.id, b.name as nombre, b.category_id as cat, c.name as "catL", b.city_id as ciudad, ci.name as "ciudadN", coalesce(st.plan = 'pro', false) as pro, ci.timezone as tz, b.status
       from businesses b join categories c on c.id = b.category_id join cities ci on ci.id = b.city_id left join business_stats_cache st on st.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  if (!n) return null;
  const P = await preciosNegocio();
  const [lw, lm, filas, rec, esp, tj, hoy, previa] = await Promise.all([
    consultarPuestos(negocio, "week", "hoy"), consultarPuestos(negocio, "month", "hoy"),
    // Cada pedazo con su propia consulta (el vivo, el siguiente, los 10 últimos que ya pasaron): una lista con tope dejaba fuera al activo si había 20 o más a futuro.
    db().query<FilaPat>(`(select ${FILA} from sponsorships s left join sponsorship_stats st on st.kind = 'negocio' and st.ref_id = s.id where s.business_id = $1 and s.status = 'activo' order by s.starts_at desc, s.id desc limit 1)
      union all (select ${FILA} from sponsorships s left join sponsorship_stats st on st.kind = 'negocio' and st.ref_id = s.id where s.business_id = $1 and s.status = 'reservado' order by s.starts_at, s.id limit 1)
      union all (select ${FILA} from sponsorships s left join sponsorship_stats st on st.kind = 'negocio' and st.ref_id = s.id where s.business_id = $1 and s.status in ('terminado', 'cancelado') order by s.starts_at desc, s.id desc limit 10)`, [negocio, userId]),
    db().query<Recibo>(
      `select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, amount_cents as monto, coalesce(upper(card_brand) || ' ·· ' || card_last4, '—') as tarjeta, reason as razon, refund_days as dias
         from sponsorship_payments where kind = 'negocio' and business_id = $1 order by created_at desc limit 24`, [negocio]),
    db().query(`select 1 from sponsorship_waits where kind = 'negocio' and business_id = $1 and status = 'espera'`, [negocio]),
    (await import("./cobros")).misTarjetas(userId),
    db().query<{ hoy: string }>(`select (now() at time zone $1)::date::text as hoy`, [n.tz]),
    tarjetaPropia(negocio, lang),
  ]);
  const vivo = filas.rows.find((x) => x.estado === "activo") ?? null;
  const siguiente = filas.rows.filter((x) => x.estado === "reservado").sort((a, b) => a.desde.localeCompare(b.desde))[0] ?? null;
  const { status: _s, ...neg } = n;
  return { negocio: neg, precios: P, libres: { week: lw, month: lm }, hoy: hoy.rows[0]!.hoy, previa, vivo, siguiente,
    pasados: filas.rows.filter((x) => x.estado === "terminado" || x.estado === "cancelado").slice(0, 10), recibos: rec.rows, espera: !!esp.rowCount, tarjetas: tj,
    modo: pasarela.modo(), pk: await llave("STRIPE_PUBLISHABLE_KEY") };
}
/* Lo poco que pide «Tu página» del panel: si hay uno vivo y hasta cuándo. */
/* 29 nov (0247) · banco: su renovación espera la confirmación del banco de quien la paga (la fila lo dice en vez de «Activo hasta» un día que ya pasó). */
export async function patResumen(negocio: string): Promise<{ hasta: string; estado: string; banco: boolean } | null> {
  return (await db().query<{ hasta: string; estado: string; banco: boolean }>(
    `select to_char(ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hasta, status as estado, status = 'activo' and ${RENOV_BANCO_SQL("patrocinio_negocio", "sponsorships")} as banco
       from sponsorships where business_id = $1 and status in ('activo', 'reservado') order by starts_at limit 1`, [negocio])).rows[0] ?? null;
}

/* ── Avisos ── */
/* `solo`: a esa persona (quien lo paga) en vez de a los dueños, una vez por llave. false = no quedó guardado. */
export async function avisoNeg(negocio: string, tpl: string, v: { hasta?: string; monto?: string; tarjeta?: string; motivo?: string | Bi; n?: string; total?: string }, solo?: { uid: string; unaVez: string }): Promise<boolean> {
  const x = (await db().query<{ negocio: string; donde: string; donde_en: string; tz: string }>(
    `select b.name as negocio, (c.name->>'es') || ' · ' || ci.name as donde, coalesce(nullif(c.name->>'en', ''), c.name->>'es') || ' · ' || ci.name as donde_en, ci.timezone as tz from businesses b join categories c on c.id = b.category_id join cities ci on ci.id = b.city_id where b.id = $1`, [negocio])).rows[0];
  if (!x) return false;
  const fh = (l: string) => new Intl.DateTimeFormat(l, { timeZone: x.tz, day: "numeric", month: "short" }).format(new Date(v.hasta!)).replace(/\./g, "");
  const hasta: string | Bi = v.hasta ? { es: fh("es-US"), en: fh("en-US") } : "";
  const A = await import("./avisos"), todo = { negocio: x.negocio, donde: { es: x.donde, en: x.donde_en }, hasta, monto: v.monto ?? "", tarjeta: v.tarjeta ?? "", motivo: v.motivo ?? "", n: v.n ?? "", total: v.total ?? "" }, href = `/panel/${negocio}/cobros/patrocinio`;
  if (solo) return !!(await A.avisar(solo.uid, tpl, todo, { href, ref: ["business", negocio], unaVez: solo.unaVez }));
  await A.avisarNegocio(negocio, tpl, { ...todo, monto: soloCobros(todo.monto), tarjeta: soloCobros(todo.tarjeta) }, { href });
  return true;
}

/* ── El barrido (cada minuto, lib/barrido.ts) ── */
/* Empiezan los reservados que ya tocan, vencen los que terminaron (renovando los que lo piden, si cobra y si hay puesto), se termina el de un negocio
   que ya no está publicado, se avisa a quien pidió «Avísame» cuando hay puesto y se ponen al día los pedidos que llegaron por el patrocinio. */
export async function barrerPatrocinios(): Promise<{ empezaron: number; vencieron: number; renovados: number }> {
  let empezaron = 0, vencieron = 0, renovados = 0;
  // Negocio que dejó de estar publicado: su patrocinio termina (no sale en la vitrina igual; así deja libre el puesto).
  await db().query(`update sponsorships s set status = case when s.status = 'reservado' then 'cancelado' else 'terminado' end, end_kind = 'sin_negocio', ended_at = now(), auto_renew = false
                     from businesses b where b.id = s.business_id and s.status in ('activo', 'reservado') and b.status <> 'active'`);
  const emp = await db().query<{ id: string; negocio: string; hasta: string; precio: number }>(
    `update sponsorships set status = 'activo' where status = 'reservado' and starts_at <= now() and ends_at > now()
     returning id::text, business_id as negocio, to_char(ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hasta, price_cents as precio`);
  for (const x of emp.rows) { empezaron++; await avisoNeg(x.negocio, "biz_patrocinio_activo", { hasta: x.hasta, monto: money(x.precio) }).catch(() => undefined); }
  // Un reservado que nunca empezó y ya pasó (el barrido no corrió a tiempo en todo el período): termina.
  await db().query(`update sponsorships set status = 'terminado', end_kind = 'vencio', ended_at = now(), auto_renew = false where status = 'reservado' and ends_at <= now()`);
  // 9t9 · Cada patrocinio por su cuenta (lib/barrido-uno.ts): antes el error de uno se tragaba (solo el registro) y la tarea salía bien; ahora los demás
  // siguen igual y la tarea sale fallida diciendo cuál. Un vencido que no se cerró sigue tocando: por tandas sin repetirlo en la corrida.
  const U = await import("./barrido-uno"), B = new U.Fallos("patrocinios");
  // 29 nov (0247) · La renovación que esperaba al banco de un patrocinio que acaba de terminar (arriba: el negocio ya no está publicado) se cierra ya.
  { const CF = await import("./cobro-fuera");
    await B.cada(await renovSueltasEnEspera("patrocinio_negocio"), (x) => `renovación ${x.id}`, async (x) => { const a = await CF.intencion(x.id); if (a?.st === "pending") await terminarRenovacionSuelta(a); }); }
  // 29 nov (0247) · Sin los que esperan al banco de quien los pagó (su renovación en camino con la verificación viva): los mira barrerCobrosFuera una vez cada
  // MIRAR_BANCO_MIN (y manda el aviso que no salió), los siguen la hoja y el webhook al instante y su vencimiento al vencer. Antes entraban en cada vuelta
  // (lo más atrasado, delante de todo) y le preguntaban a Stripe cada minuto. RENOV_BANCO_SQL.
  await U.porTandas(B, 200, async (vistos) => (await db().query<{ id: string }>(
    `select id::text from sponsorships where status = 'activo' and ends_at <= now() and not (id = any($1::bigint[])) and not ${RENOV_BANCO_SQL("patrocinio_negocio", "sponsorships")}
      order by ends_at, sponsorships.id limit 200`, [vistos])).rows, (x) => `patrocinio ${x.id}`, async ({ id }) => {
    const r = await vencerUno(id);
    if (!r) return;
    if (r.r === "renovado") renovados++; else vencieron++;
    if (!r.callar) await avisoNeg(r.negocio, r.tpl, r.v).catch(() => undefined);
  }, { clave: (x) => x.id });
  // Seguridad · S-48 (0605) · El precio subió y está por renovarse solo: se avisa antes, una vez por precio. Sin su OK termina en su fecha, sin cobro (vencerUno).
  const SUB = (await db().query<{ id: string; negocio: string; payer: string; hasta: string; precio: number; pago: number }>(
    `select s.id::text, s.business_id as negocio, s.payer_user_id::text as payer, to_char(s.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hasta, p.cents as precio, s.price_cents as pago
       from sponsorships s cross join lateral (select cfg_int(case when s.duration = 'week' then 'patrocinio_semana_cents' else 'patrocinio_mes_cents' end) as cents) p
      where s.status = 'activo' and s.auto_renew and s.card_pm is not null and s.ends_at > now() and s.ends_at <= now() + make_interval(days => cfg_int('patrocinio_aviso_subida_dias'))
        and p.cents > ${TOPE_RENOV} and s.renew_avisado_cents is distinct from p.cents and not exists (select 1 from sponsorships z where z.renewed_from = s.id)
        and not negocio_se_fue(s.business_id) and persona_recibe(s.payer_user_id) and exists (select 1 from businesses b where b.id = s.business_id and b.status = 'active')
      order by s.ends_at, s.id limit 200`)).rows;
  await B.cada(SUB, (x) => `precio ${x.id}`, async (x) => {
    // A quien lo paga (solo esa persona puede aceptarlo). Se anota después de guardarse; si se corta en medio, la llave no deja que salga dos veces.
    if (await avisoNeg(x.negocio, "biz_patrocinio_subio", { hasta: x.hasta, monto: money(x.precio), total: money(x.pago) }, { uid: x.payer, unaVez: `pat_subio:${x.id}:${x.precio}` }))
      await db().query(`update sponsorships set renew_avisado_cents = $2 where id = $1::bigint and status = 'activo' and renew_avisado_cents is distinct from $2::int`, [x.id, x.precio]);
  });
  // «Avísame si se libera antes»: hay un puesto libre esta semana en su categoría.
  const W = (await db().query<{ id: string; negocio: string }>(
    `select w.id::text, w.business_id as negocio from sponsorship_waits w where w.kind = 'negocio' and w.status = 'espera'
        and patrocinio_a_la_vez(w.city_id, w.category_id, now(), now() + interval '7 days', null) < cfg_int('patrocinio_puestos') order by w.id limit 200`)).rows;
  await B.cada(W, (w) => `espera ${w.id}`, async (w) => {
    const u = await db().query(`update sponsorship_waits set status = 'avisado', notified_at = now() where id = $1::bigint and status = 'espera'`, [w.id]);
    if (u.rowCount) await avisoNeg(w.negocio, "biz_patrocinio_libre", {}).catch(() => undefined);
  });
  // Lo que se decidió devolver y la pasarela todavía no hizo (no respondió): otra vez, con la misma llave.
  await devolverPendientes("negocio");
  await db().query(`select patrocinio_cifras_al_dia()`);
  // Las filas de «ya se le contó la vista hoy» solo sirven el día: se van a los 2 días (técnicas, no un historial).
  await db().query(`delete from sponsorship_views where day < (now() at time zone 'America/New_York')::date - 2`);
  B.fin();
  return { empezaron, vencieron, renovados };
}

/* 9t5 · Uno solo, sin esperar al siguiente barrido: la renovación en camino que la consulta a la pasarela ya resolvió (lib/cobro-fuera.ts ›
   resolverCobroFuera) se cierra por el mismo vencimiento (vencerUno), con su aviso. */
export async function renovacionConsultada(id: string): Promise<void> {
  const r = await vencerUno(id);
  if (r && !r.callar) await avisoNeg(r.negocio, r.tpl, r.v).catch(() => undefined);
}
/* Un patrocinio que llegó a su fin: con «renovar» encendido, se cobra el siguiente período (misma duración, el precio de hoy) con la tarjeta del
   pago, si hay puesto; si no cobra o no hay puesto, termina y se avisa por qué. Una sola vez: la llave del cobro es la del período que termina. */
const YA_COBRADA: Bi = { es: "la renovación ya estaba cobrada y no se aplicó: la revisa To'Latino", en: "the renewal was already charged and was not applied: To'Latino reviews it" };
/* 0247 · El motivo cuando ya tenía otro en esas fechas (no se cobró nada). Lo comparte el patrocinio de un evento. */
export const YA_TIENE: Bi = { es: "ya tenías otro patrocinio en esas fechas y no se cobró nada", en: "you already had another sponsorship on those dates and nothing was charged" };
/* 0247 · La base no dejó la renovación: no cabe, se cruza con otro del mismo, o ya hay una renovación de este (sponsorships_una_renovacion): el cobro ya salió y
   no se aplica (lo decide el equipo de dinero), nunca un error en cada vuelta. */
/* 29 nov (revisión de Fable de 61f4aba (3)) · También el evento que ya no está publicado (patrocinio_evt_evento: la base no deja un patrocinio de evento sobre un
   evento que no se ve): la renovación confirmada mientras el evento estaba oculto no se aplica; antes el error volvía en cada vuelta con el cobro hecho. */
export const noCabe = (e: unknown) => !!errorDePuestos(e) || /_una_renovacion|patrocinio_evt_evento/.test(String((e as Error)?.message ?? ""));
export const EVT_NO_APLICA: Bi = { es: "tu evento dejó de estar publicado y lo cobrado no se aplicó: lo revisa To'Latino", en: "your event stopped being published and what was charged was not applied: To'Latino reviews it" };
type Vencido = { r: "renovado" | "termino"; negocio: string; tpl: string; v: { hasta?: string; monto?: string; tarjeta?: string; motivo?: string | Bi }; /* 0247 · sin aviso (su renovación ya estaba comprada) */ callar?: true };
async function vencerUno(id: string): Promise<Vencido | null> {
  return tx(async (c) => {
    const s = (await c.query<{ id: string; business_id: string; category_id: string; city_id: string; duration: "week" | "month"; auto_renew: boolean; card_pm: string | null; payer_user_id: string; tope: number; tz: string; fin: string; b_on: boolean }>(
      `select s.id::text, s.business_id, s.category_id, s.city_id, s.duration, s.auto_renew, s.card_pm, s.payer_user_id, ${TOPE_RENOV} as tope, ci.timezone as tz,
              ((s.ends_at at time zone ci.timezone)::date)::text as fin, b.status = 'active' and not negocio_se_fue(b.id) and persona_recibe(s.payer_user_id) as b_on
         from sponsorships s join cities ci on ci.id = s.city_id join businesses b on b.id = s.business_id where s.id = $1::bigint and s.status = 'activo' and s.ends_at <= now() for update of s`, [id])).rows[0];
    if (!s) return null;
    const terminar = async (motivo: Bi | null) => {
      await c.query(`update sponsorships set status = 'terminado', end_kind = 'vencio', ended_at = now(), renew_note = $2 where id = $1::bigint`, [id, motivo?.es ?? null]);
      return motivo;
    };
    // 9t4 · Una renovación ya mandada a Stripe que no contestó (offsession_charges en camino): se termina con SU llave y SU monto, sin volver a mirar el
    // puesto ni la tarjeta (Stripe pudo cobrarla); una anotada que nunca salió se suelta si ya no aplica.
    const CF = await import("./cobro-fuera");
    const camino = await CF.enCamino("patrocinio_negocio", id), mandada = !!camino?.enviada;
    const sinSuOk = async (cents: number) => {
      const m = RENOV_SUBIO(cents);
      if (camino) await CF.soltarSinMandar(camino.id, "price_went_up");
      await terminar(m);
      return { r: "termino" as const, negocio: s.business_id, tpl: "biz_patrocinio_no_renovo", v: { motivo: m } };
    };
    // 29 nov (revisión de Fable de 61f4aba (1)) · Su renovación ya se rechazó sin cobro y el proceso se cortó antes de terminarlo: termina con ESE motivo y su
    // aviso; nunca otra intención (sería cobrar sin preguntar lo que el dueño dejó vencer).
    const rechazo = camino ? null : await renovRechazada(c, "negocio", id);
    if (rechazo) { await terminar(rechazo); return { r: "termino", negocio: s.business_id, tpl: "biz_patrocinio_no_renovo", v: { motivo: rechazo } }; }
    if (!s.auto_renew || !s.card_pm || !s.b_on) {
      if (!mandada) {
        if (camino) await CF.soltarSinMandar(camino.id, "no_renueva");
        await terminar(null); return { r: "termino", negocio: s.business_id, tpl: "biz_patrocinio_termino", v: {} };
      }
    }
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`pat:${s.city_id}:${s.category_id}`]);
    const P = await preciosNegocio();
    let f = (await fechasPeriodo(c, s.city_id, s.fin, s.duration, { tabla: "sponsorships", negocio: s.business_id, categoria: s.category_id }))!;
    // 23 dic (dinero) · El barrido estuvo parado y el inicio quedó más de un día atrás, con el período sin terminar: la renovación empieza HOY, entera (los
    // días que no salió no se cobran). Una ya mandada sigue con las fechas con que se mandó.
    const tarde = !mandada && Date.parse(f.b) > Date.now() && Date.now() - Date.parse(f.a) > RENOV_TARDE_MS;
    if (tarde) f = (await fechasPeriodo(c, s.city_id, "hoy", s.duration, { tabla: "sponsorships", negocio: s.business_id, categoria: s.category_id }))!;
    if (mandada) f = { ...f, ...fechasMandadas(camino!.detalle) };
    const vivos = (await c.query<{ n: number }>(`select patrocinio_a_la_vez($1, $2, $3::timestamptz, $4::timestamptz, $5::bigint) as n`, [s.city_id, s.category_id, f.a, f.b, id])).rows[0]!.n;
    const tarjeta = mandada ? { pm: camino!.pm } : s.card_pm ? await tarjetaDe(s.payer_user_id, s.card_pm) : null;
    let motivo: Bi | null = null;
    // 29 nov (0247) · El mismo negocio ya tiene otro en esas fechas («Renovar otra semana», u otro que compró): renovar sola sería cobrar algo que no se puede
    // aplicar (la base no deja dos que se crucen ni dos renovaciones del mismo). Antes se cobraba y después no cabía (y con «Renovar otra semana», el cierre
    // fallaba en cada vuelta con el cobro hecho). Ahora no se cobra, con el candado de los puestos tomado: si es SU renovación («Renovar otra semana»), termina
    // sin aviso (el siguiente avisa al empezar); si es otro, termina con su motivo.
    const otro = mandada ? null : (await c.query<{ n: number; suyo: boolean }>(`select count(*)::int as n, coalesce(bool_or(renewed_from = $4::bigint), false) as suyo from sponsorships
      where business_id = $1 and category_id = $2 and city_id = $3 and (status = 'reservado' or (status = 'activo' and ends_at > now())) and id <> $4::bigint
        and starts_at < $6::timestamptz and ends_at > $5::timestamptz`,
    [s.business_id, s.category_id, s.city_id, id, f.a, f.b])).rows[0];
    if (otro?.suyo) {
      if (camino) await CF.soltarSinMandar(camino.id, "ya_renovado");
      await terminar(null); return { r: "termino", negocio: s.business_id, tpl: "biz_patrocinio_termino", v: {}, callar: true };
    }
    if (otro?.n) motivo = YA_TIENE;
    else if (!mandada && vivos >= P.puestos) motivo = { es: "no quedaba puesto", en: "there was no slot left" };
    else if (!tarjeta) motivo = { es: "la tarjeta ya no está guardada", en: "the card is no longer saved" };
    // 23 dic (dinero) · Un período que ya pasó entero no se cobra: termina con su motivo. Una renovación ya mandada sigue por su camino.
    if (!mandada && Date.parse(f.b) <= Date.now()) motivo = RENOV_PASADA;
    if (motivo && camino && !mandada) await CF.soltarSinMandar(camino.id, motivo.en.replace(/\W+/g, "_").slice(0, 60));
    if (!motivo) {
      const centavos = s.duration === "week" ? P.week : P.month, idem = `pat-negocio-renov-${id}`;
      // Una renovación ya anotada se cobra con SU monto (el de Configuración el día que se anotó), nunca con otro.
      const aCobrar = camino?.monto ?? centavos;
      // Seguridad · S-48 · Fuera de sesión nunca se cobra más de lo que aceptó quien paga (lo que pagó, o el precio nuevo que aceptó en el panel). Si subió, termina en
      // su fecha sin cobro. Una renovación ya mandada a Stripe se termina con su monto.
      const v = montoVisto({ total: mandada ? aCobrar : s.tope }, { total: aCobrar });
      if (!v.vale) return await sinSuOk(aCobrar);
      const cobro: Cobro = { sinDueno: !s.card_pm, kind: "negocio", negocio: s.business_id, ciudad: s.city_id, payer: s.payer_user_id, pm: tarjeta!.pm, centavos: aCobrar, idem, razon: "renovacion", meta: { business_id: s.business_id, category_id: s.category_id }, ref: id };
      // 0247 · Con su período (la renovación en camino guarda su puesto) y, si la renovación se apagó o el negocio ya no está publicado mientras esperaba al
      // banco, sin seguir esperando (forzar: su intento se cancela; si ya la habían confirmado, se renueva con ese cobro).
      // 23 dic · Una anotada que nunca salió lleva las fechas viejas (la intención no se cambia): se suelta y se anota otra, con su llave, desde hoy.
      if (tarde && camino && !(await CF.soltarSinMandar(camino.id, "empieza_hoy"))) return null;
      const p = await cobrar({ ...cobro, periodo: { desde: f.a, hasta: f.b }, forzar: !s.auto_renew ? "apagada" : !s.b_on ? "no_sigue" : false });
      // Stripe no contestó: nada cambia (el patrocinio no termina ni se avisa); el próximo paso del barrido la termina con la misma llave.
      if (!p.ok && p.enCamino) return null;
      // 0247 · El banco pide que quien pagó el patrocinio confirme la renovación: nada cambia todavía (ni termina ni «no se renovó»: no cuenta como fallo y la
      // renovación guarda su puesto); el aviso con el enlace, una vez por verificación. La siguen la hoja, el webhook, el barrido de los cobros (espaciado) y
      // su vencimiento.
      if (!p.ok && p.espera) { await esperaRenovacion("negocio", { id, negocio: s.business_id, ciudad: s.city_id, payer: s.payer_user_id }, { ...p.espera, hasta: f.b }); return null; }
      if (p.ok) {
        // El cierre de la intención va en ESTA transacción (con el patrocinio nuevo y el libro): una vez.
        // 9t5 · marcarHecho no pudo: si la intención ya estaba HECHA con el patrocinio todavía vivo (un arreglo a mano, un fallo: en el flujo normal el
        // cierre y la renovación van en la misma transacción), no se queda mudo en cada barrido: termina con su motivo y el equipo de dinero decide
        // (offsession_unapplied, una vez). Nunca se cobra otra vez.
        if (!(await CF.marcarHecho(c, p.intencion!, p.pi))) {
          const ia = await CF.intencion(p.intencion!);
          if (ia?.st !== "done") return null;
          await terminar(YA_COBRADA);
          await CF.alertaSinAplicar(ia, { es: `el patrocinio ${id} seguía vivo con su renovación ya cobrada.`, en: `sponsorship ${id} was still live with its renewal already charged.` });
          return { r: "termino", negocio: s.business_id, tpl: "biz_patrocinio_no_renovo", v: { motivo: YA_COBRADA } };
        }
        const monto = p.centavos ?? aCobrar;
        await c.query(`update sponsorships set status = 'terminado', end_kind = 'vencio', ended_at = now() where id = $1::bigint`, [id]);
        await c.query("savepoint renueva");
        let nid: string | null = null;
        try {
          nid = (await c.query<{ id: string }>(
            `insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, auto_renew, renewed_from)
             values ($1, $2, $3, $4::timestamptz, $5::timestamptz, $6, 'activo', $7, $8, $9, $11, $10::bigint) returning id::text`,
            // 0247 · Renueva con lo último que eligió el dueño (si apagó «Renovar» mientras su banco esperaba y la confirmó igual, el nuevo no se renueva solo).
            [s.business_id, s.category_id, s.city_id, f.a, f.b, s.duration, monto, s.payer_user_id, tarjeta!.pm, id, s.auto_renew])).rows[0]!.id;
        } catch (e) {
          // Ya mandada y sin puesto (otro negocio lo tomó mientras Stripe no contestaba): el cobro salió y no se aplica; lo decide el equipo de dinero.
          if (!noCabe(e)) throw e;
          await c.query("rollback to savepoint renueva");
          await c.query(`update sponsorships set renew_note = $2 where id = $1::bigint`, [id, "no quedaba puesto"]);
          const ia = await CF.intencion(p.intencion!);
          if (ia) await CF.alertaSinAplicar(ia, { es: `al renovar el patrocinio ${id} ya no quedaba puesto.`, en: `when renewing sponsorship ${id} there was no slot left.` });
          return { r: "termino", negocio: s.business_id, tpl: "biz_patrocinio_no_renovo", v: { motivo: { es: "no quedaba puesto", en: "there was no slot left" } } };
        }
        await anotarPago(c, { ...cobro, centavos: monto, idem: p.idem ?? idem, ref: nid!, pi: p.pi, marca: p.marca, l4: p.l4 });
        await auditarNegocio(c, s.payer_user_id, s.business_id, s.city_id, "patrocinio.renovado_solo", { patrocinio: nid, de: id, monto: money(monto), hasta: f.b });
        const tj = p.marca && p.l4 ? `${p.marca.toUpperCase()} ·· ${p.l4}` : "";
        return { r: "renovado", negocio: s.business_id, tpl: "biz_patrocinio_renovado", v: { hasta: f.b, monto: money(monto), tarjeta: tj } };
      }
      motivo = { es: p.msg.es.replace(/\.$/, "").toLowerCase(), en: p.msg.en.replace(/\.$/, "").toLowerCase() };
    }
    await terminar(motivo);
    return { r: "termino", negocio: s.business_id, tpl: "biz_patrocinio_no_renovo", v: { motivo: motivo! } };
  });
}

/* ── Super Admin › Crecimiento › Patrocinios ── */
export type PatAdm = { id: string; kind: "negocio" | "evento"; negocio: string; nombre: string; evento: string | null; donde: string; ciudad: string; tz: string; estado: string; desde: string; hasta: string;
  precio: number; pagado: number; renovar: boolean; finKind: string | null; finMotivo: string | null; vistas: number; entraron: number; pedidos: number;
  /* 0175 · Lo devuelto (del libro), lo que se devolvería si se termina ahora (lo calcula la base) y si está en pausa (solo eventos). */
  devuelto: number; aDevolver: number; pausado: boolean;
  /* 0247 · Su renovación y el banco de quien la paga (RENOV_ADMIN_SQL): «pendiente» (espera que la confirme), «vencida», «banco_no» o «apagada» (no se
     renovó porque no se confirmó; no se cobró nada). */
  banco: "pendiente" | "vencida" | "banco_no" | "apagada" | "no_sigue" | null;
  /* 30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (1)) · En un patrocinio de evento, el negocio del evento (negEvento; el que lo pagó es «negocio»): los dos
     los mira terminarPorAdminEvento. «suyo»: alguno es un negocio suyo (lo pone la página con susNegocios): sin «Terminar» y lo dice. Guardián
     equipoNoActuaSobreSuNegocio. */
  negEvento?: string | null; suyo?: boolean };
export async function patrociniosAdmin(ciudades: string[], ciudad: string | null, lang: "es" | "en", desde: string | null, estado: "vivos" | "terminados" | "todos" = "vivos"): Promise<{ filas: PatAdm[]; mas: string | null; activos: number; reservados: number }> {
  const cur = desde && /^\d{1,18}$/.test(desde) ? desde : null;
  const v: unknown[] = [ciudades, ciudad, lang];
  const w = `(cardinality($1::text[]) = 0 or s.city_id = any($1::text[])) and ($2::text is null or s.city_id = $2)`;
  const est = estado === "vivos" ? `and s.status in ('activo', 'reservado')` : estado === "terminados" ? `and s.status in ('terminado', 'cancelado')` : "";
  // Cursor por id (sin offset): lo nuevo primero. Una consulta para la página y su suma de lo pagado (sin N+1).
  const r = await db().query<PatAdm>(
    `select s.id::text, 'negocio' as kind, s.business_id as negocio, b.name as nombre, null as evento, (c.name->>$3) || ' · ' || ci.name as donde, s.city_id as ciudad, ci.timezone as tz, s.status as estado,
            to_char(s.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde, to_char(s.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as hasta,
            s.price_cents as precio, coalesce(pg.n, 0)::int as pagado, coalesce(pg.dev, 0)::int as devuelto, s.auto_renew as renovar,
            s.end_kind as "finKind", s.end_reason as "finMotivo", coalesce(st.views, 0)::int as vistas, coalesce(st.entries, 0)::int as entraron, coalesce(st.orders, 0)::int as pedidos,
            case when s.status in ('activo', 'reservado') then (select d.cents from patrocinio_devolucion('sin_usar', s.price_cents, s.starts_at, s.ends_at, 0, 0, null, now(), ci.timezone) d) else 0 end as "aDevolver", false as pausado,
            ${RENOV_ADMIN_SQL("patrocinio_negocio")}
       from sponsorships s join businesses b on b.id = s.business_id join categories c on c.id = s.category_id join cities ci on ci.id = s.city_id
       left join sponsorship_stats st on st.kind = 'negocio' and st.ref_id = s.id
       left join lateral (select sum(p.amount_cents) filter (where p.reason <> 'devolucion') as n, sum(p.amount_cents) filter (where p.reason = 'devolucion') as dev
                            from sponsorship_payments p where p.kind = 'negocio' and p.ref_id = s.id) pg on true
      where ${w} ${est} ${cur ? `and s.id < $4::bigint` : ""}
      order by s.id desc limit 41`, cur ? [...v, cur] : v);
  const filas = r.rows.slice(0, 40);
  const k = (await db().query<{ a: number; r: number }>(`select count(*) filter (where s.status = 'activo')::int as a, count(*) filter (where s.status = 'reservado')::int as r from sponsorships s where s.status in ('activo', 'reservado') and ${w}`, [ciudades, ciudad])).rows[0]!;
  return { filas, mas: r.rows.length > 40 ? filas.at(-1)!.id : null, activos: k.a, reservados: k.r };
}
/* Terminar (Super Admin, mkt:editar): con motivo, auditado y avisado al dueño. Con «Devolver lo que no se usó» (encendido de entrada), la base
   decide cuánto ('sin_usar': una reserva que no empezó, todo; uno activo, los días enteros que faltaban) y va a la pasarela. La pantalla solo dice
   sí o no: nunca un monto. */
export async function terminarPorAdmin(staffId: string, ciudades: string[], id: string, motivo: string, devolver: boolean): Promise<ResPat> {
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!/^\d{1,18}$/.test(String(id))) return no("Ese patrocinio no existe.", "That sponsorship does not exist.");
  if (m.length < 3) return no("Escribe el motivo.", "Write the reason.");
  const r = await tx(async (c) => {
    const s = (await c.query<{ negocio: string; ciudad: string; estado: string }>(`select business_id as negocio, city_id as ciudad, status as estado from sponsorships where id = $1::bigint for update`, [id])).rows[0];
    if (!s) return no("Ese patrocinio no existe.", "That sponsorship does not exist.");
    if (ciudades.length && !ciudades.includes(s.ciudad)) return no("Esa ciudad no es tuya.", "That city is not yours.");
    // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · Ni terminar el patrocinio de su propio negocio (con «devolver», lo no usado le
    // volvía a su tarjeta). Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, staffId, s.negocio)) return no("Este patrocinio es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo termina otra persona del equipo.", "This sponsorship is for a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member ends it.");
    if (s.estado !== "activo" && s.estado !== "reservado") return no("Ya terminó.", "It is already over.");
    const d = (await c.query<{ cents: number | null }>(
      `update sponsorships set status = case when status = 'reservado' then 'cancelado' else 'terminado' end, end_kind = 'admin', end_reason = $2, ended_at = now(), ended_by = $3, auto_renew = false,
              ${DEVOLUCION("case when $4::boolean then 'sin_usar' else 'nada' end", "'admin'", false)}
        where id = $1::bigint returning refund_cents as cents`, [id, m, staffId, devolver === true])).rows[0]!;
    await auditarNegocio(c, staffId, s.negocio, s.ciudad, "mkt.patrocinio.terminar", { patrocinio: id, antes: s.estado, despues: s.estado === "reservado" ? "cancelado" : "terminado", devolver: d.cents ? money(d.cents) : null }, m, "staff");
    return { ok: true, negocio: s.negocio, devolver: d.cents ?? 0 } as ResPat & { negocio: string; devolver: number };
  });
  if (!r.ok || !("negocio" in r)) return r;
  await avisoNeg(String(r.negocio), "biz_patrocinio_admin", { motivo: m }).catch(() => undefined);
  // 0247 · Su renovación que esperaba al banco se cierra en el acto (nadie la puede confirmar ya).
  await cerrarRenovEnEspera("negocio", id);
  const quiere = (r as { devolver?: number }).devolver ?? 0, dev = quiere ? await devolverPatrocinio("negocio", id) : 0;
  return { ok: true, devuelto: dev, msg: quiere
    ? (dev ? { es: `Patrocinio terminado. Se devolvieron ${money(dev)} a su tarjeta. Quedó en la auditoría.`, en: `Sponsorship ended. ${money(dev)} was refunded to the card. It is in the audit log.` }
      // 9t8 · Stripe dijo que no: no se reintenta sola (alerta al equipo de dinero); sin respuesta, el barrido la termina con la misma llave.
      : (await devolucionEstado("negocio", id)) === "failed"
        ? { es: "Patrocinio terminado. Stripe no aceptó la devolución: el equipo de dinero tiene la alerta para hacerla por fuera. Quedó en la auditoría.", en: "Sponsorship ended. Stripe did not accept the refund: the money team has the alert to make it outside Stripe. It is in the audit log." }
        : { es: "Patrocinio terminado. La devolución sigue pendiente: el barrido la reintenta. Quedó en la auditoría.", en: "Sponsorship ended. The refund is still pending: the sweep retries it. It is in the audit log." })
    : { es: "Patrocinio terminado sin devolver. Quedó en la auditoría.", en: "Sponsorship ended with no refund. It is in the audit log." } };
}

/* 23 dic (plan cta2, T14) · El negocio cambió de dueño (lib/negocio-cambios.ts › ponerDueno, en su transacción): los patrocinios vivos del negocio, los haya pagado quien los haya pagado, se cumplen
   hasta su fecha y no se renuevan; la tarjeta sale de la fila. */
export async function soltarTarjetaDelAnterior(c: PoolClient, negocio: string): Promise<void> {
  await c.query(`update sponsorships set auto_renew = false, card_pm = null, updated_at = now() where business_id = $1 and status in ('activo', 'reservado')`, [negocio]);
}
