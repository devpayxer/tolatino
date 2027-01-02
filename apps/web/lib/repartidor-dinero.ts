import "server-only";
import { cerrarLlave, llaveCambiada, llaveDentro, otroMonto, NO_SALIO } from "./llave-servidor"; // Seguridad · S-65
import { DEL_BANCO, EN_DISPUTA } from "./cobro-queda";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { sinControl, usd } from "./dinero-comun";
import { SIN_RESPUESTA, VIEJO } from "./cobro-fuera";
import { pasarela } from "./pagos/pasarela";
import { pideVerificar } from "./pagos/verificacion";
import { esSuNegocio, esSuPersona } from "./su-persona";
import { hayAcceso, ponerAcceso, qAcceso, type Acceso } from "./acceso-db";
import { tarjetaParaCobrar } from "./tarjeta-viva";
import { avisarDisputasDeFraude, terminarRevisiones, cerrarRevision, mirarPago, pagoEnEspera, pagosSiguen } from "./repartidor-freno";

/* 9w-2 · El dinero del repartidor independiente (decisiones AZ y BA, 3 dic; plan repartidor-envios-mandao.md §2.5 y §3; migración 0269). Sin pantallas:
   las del repartidor (Ganancias, «Cobrar ahora») son 9w-8 y las del Super Admin (Pagos a repartidores) 9w-9; este archivo es lo que ellas llaman.
   · Cargos y transferencias SEPARADOS (como los boletos): cada tramo se cobra a la plataforma (transfer_group leg-<tramo>), se retiene al pedir, se cobra al
     «Recogí» SOLO con repartidor (sinRepartidorSinCobro) y se suelta si nadie lo tomó. Lo que se cobra y lo que gana el repartidor lo pone la base desde la
     cotización guardada (0268); el cliente nunca manda montos (salvo la propina, que es 100 % del repartidor: propinaIntegra).
   · El libro (driver_ledger) es solo inserción; el saldo es su derivado (driver_balances, lo escribe el trigger del libro; nunca baja de cero: saldoEsElLibro).
   · El pago del lunes: uno por persona y semana ISO (weekly:<persona>:<semana>; pagoRepartidorUnaVez). «Cobrar ahora»: la base calcula el cargo, cuenta las
     veces del día y no deja pedir más de lo disponible (cobrarAhoraNoSobregira). Transferencia (idem drvpay-<pago>) y payout desde la cuenta del repartidor
     (idem drvpo-<pago>); un payout que falla devuelve el dinero al saldo (asiento payout_failed, una vez) y la transferencia se revierte.
   · Todo detrás de «repartidor.dinero» (y «repartidor.cobrar_ahora»), apagados de fábrica: la base no cobra tramos ni paga a nadie mientras lo estén.
   · No toca el cobro de los pedidos que no usan independientes (payments / cobros.ts). Cómo se ata el pedido de comida con independiente es de 9w-4. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
type No = ReturnType<typeof no> & { otra?: true }; // otra: no salió nada; la hoja pide otra llave (SOP-1)
const ISO = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const ID = /^[0-9]{1,18}$/;
// Las vueltas del barrido del despacho para soltar lo retenido de un tramo sin repartidor antes de dejarlo con su alerta (como cobros › SUELTA_INTENTOS).
const SUELTA_VUELTAS = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const EN_REVISION: Bi = { es: "Revisamos tus pagos, 7 días como máximo. Lo que trabajaste se te paga siempre.", en: "We are reviewing your payouts, 7 days at most. What you worked is always paid." };
/* Lo que la base dice (sus raise) en palabras para la persona. Nunca se muestra el error crudo. */
function enPalabras(e: unknown): Bi {
  const m = String((e as Error)?.message ?? e);
  if (/está apagado|repartidor\.dinero|cobrar_ahora/.test(m)) return { es: "Esto todavía no está disponible en tu ciudad.", en: "This is not available in your city yet." };
  if (/no sobregira/.test(m)) return { es: "Eso es más de lo que tienes disponible para cobrar.", en: "That is more than you have available to cash out." };
  if (/veces hoy/.test(m)) return { es: "Ya cobraste las veces que se puede hoy. Mañana puedes otra vez, o espera el pago del lunes.", en: "You already cashed out as many times as allowed today. Try again tomorrow, or wait for Monday's payout." };
  if (/el mínimo para cobrar/.test(m)) return { es: "El monto es menor que el mínimo para cobrar ahora.", en: "The amount is below the minimum to cash out now." };
  if (/en revisión/.test(m)) return EN_REVISION;
  if (/en pausa/.test(m)) return { es: "Tus pagos están en pausa. Escríbenos desde Ayuda.", en: "Your payouts are paused. Write to us from Help." };
  if (/sin cuenta de pagos|no admite pago al momento/.test(m)) return { es: "Conecta tu cuenta de pagos (y una tarjeta de débito para cobrar al momento).", en: "Connect your payout account (and a debit card to cash out instantly)." };
  if (/venció/.test(m)) return { es: "El precio venció. Vuelve a pedirlo.", en: "The price expired. Ask for it again." };
  if (/la cancelación se cobra con el repartidor en camino/.test(m)) return { es: "Ya lo recogieron: no se puede cancelar.", en: "It was already picked up: it can't be canceled." };
  return { es: "No se pudo hacer. Intenta otra vez.", en: "It could not be done. Try again." };
}

/* ════════════════════ La cuenta Express de la persona ════════════════════ */
/* Seguridad · S-07 · Un repartidor fijo de un negocio (en un equipo activo) que no empezó el alta de independiente no tiene documentos ni cobros de
   independiente: su pago lo acuerda con su negocio. La pantalla del Repartidor, sus acciones y el 360° del equipo lo preguntan aquí (el servidor
   decide, no el menú). Guardián fijoSinDineroIndep. */
export async function soloFijo(userId: string): Promise<boolean> {
  if (!UUID.test(String(userId))) return false;
  return (await db().query<{ f: boolean }>(`select exists (select 1 from delivery_drivers d where d.user_id = $1::uuid and d.kind = 'fixed' and d.status = 'active')
      and not exists (select 1 from driver_profiles p where p.user_id = $1::uuid and p.indep_status <> 'none') as f`, [userId])).rows[0]?.f ?? false;
}
/* Seguridad · S-07 · Fijo sin alta y sin haberla empezado (sin perfil de repartidor): no se le pide verificación de antecedentes ni se le mandan papeles ni
   cuenta de pagos a la pantalla. Quien ya empezó el alta (repAltaVehiculo crea su perfil) sigue con ella. */
export async function fijoSinAlta(userId: string): Promise<boolean> {
  if (!UUID.test(String(userId))) return false;
  return (await db().query<{ f: boolean }>(`select exists (select 1 from delivery_drivers d where d.user_id = $1::uuid and d.kind = 'fixed' and d.status = 'active')
      and not exists (select 1 from driver_profiles p where p.user_id = $1::uuid) as f`, [userId])).rows[0]?.f ?? false;
}
export const SOLO_INDEP = { es: "Tu pago lo acuerdas con tu negocio: documentos y cobros son para quien reparte como independiente.", en: "Your pay is agreed with your business: documents and payouts are for independent drivers." };

/* El enlace para conectar (o seguir conectando) su cuenta de pagos. Solo la persona (la pantalla pasa su id de la sesión), con perfil de repartidor. */
export async function abrirCuentaRepartidor(userId: string): Promise<{ ok: true; enlace: string } | No> {
  if (!UUID.test(userId)) return no("No encontramos tu perfil de repartidor.", "We could not find your driver profile.");
  if (await soloFijo(userId)) return no(SOLO_INDEP.es, SOLO_INDEP.en);
  const p = (await qAcceso<{ nombre: string; on: boolean; acct: string | null }>({ usuario: userId }, 
    `select p.display_name as nombre, repartidor_dinero_on(p.user_id) as on, a.stripe_account_id as acct
       from driver_profiles p left join driver_stripe_accounts a on a.user_id = p.user_id where p.user_id = $1::uuid`, [userId])).rows[0];
  if (!p) return no("No encontramos tu perfil de repartidor.", "We could not find your driver profile.");
  if (!p.on) return no("Esto todavía no está disponible en tu ciudad.", "This is not available in your city yet.");
  let acct = p.acct;
  if (!acct) {
    const nueva = await pasarela.cuentaRepartidorCrear(userId, p.nombre);
    // Dos toques a la vez: la cuenta es la misma (idem acct-drv-<persona>) y la fila, una.
    await qAcceso({ usuario: userId }, `insert into driver_stripe_accounts (user_id, city_id, stripe_account_id, simulated) values ($1::uuid, null, $2, $3) on conflict (user_id) do nothing`,
      [userId, nueva, nueva.startsWith("acct_sim_")]);
    acct = (await qAcceso<{ a: string }>({ usuario: userId }, `select stripe_account_id as a from driver_stripe_accounts where user_id = $1::uuid`, [userId])).rows[0]!.a;
  }
  return { ok: true, enlace: await pasarela.cuentaEnlace(acct, "/repartidor?t=pagos&vuelta=1", "/repartidor?t=pagos") };
}

/* Simulador del sandbox: completar el alta de la cuenta del repartidor (la ruta /api/pagos/simulador/alta, solo esa persona). Banco y tarjeta de
   prueba: queda lista para el lunes y para cobrar al momento. Devuelve a dónde volver, o null si el enlace no es suyo. */
export async function simAltaRepartidor(userId: string, cuenta: string): Promise<string | null> {
  if (pasarela.modoDe(cuenta) !== "simulador" || cuenta !== `acct_sim_drv-${userId}`) return null;
  await tx(async (c) => {
    await ponerAcceso(c, { usuario: userId }); // Seguridad · S-02 · su propia cuenta de pagos (RLS)
    const u = await c.query(`update driver_stripe_accounts set status = 'enabled', payouts_enabled = true, instant_enabled = true, requirements = '[]'::jsonb, bank_last4 = '6789'
                              where user_id = $1::uuid and stripe_account_id = $2 and simulated and status <> 'enabled' returning city_id`, [userId, cuenta]);
    if (u.rowCount) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'repartidor.cuenta_pagos', 'user', $1, $2, '{"modo":"simulador"}'::jsonb)`,
      [userId, u.rows[0]!.city_id]);
  });
  return "/repartidor?t=pagos&vuelta=1";
}

/* ════════════════════ El cobro de cada tramo ════════════════════ */
export type ClaseCobro = "leg" | "tip" | "return" | "cancel";
export type Retenido = { ok: true; cobro: string; monto: number; estado: "retenido" | "verificar"; verificar?: unknown } | No;
/* Retener lo de un tramo (o su propina, su vuelta o su cancelación). Primero la intención en el libro (leg_charges 'pending', con su llave: la misma llave
   es el mismo cobro), luego Stripe (retenerPlataforma, idem tramo-<cobro>). Montos: los pone la base desde la cotización; la propina, su monto (entero al
   repartidor). Lo llaman el pedido de comida con independiente (9w-4), Envíos y Mandao (9w-10, 9w-11). */
/* 9w-11s · `despues`: la propina de DESPUÉS de entregar (calificar con «más propina»; leg_charges.after_delivery, 0277): solo propina, solo de un tramo
   entregado (la base lo impone) y convive con la de al pedir (un cobro vivo por tramo, tipo y momento). */
/* 9w-12c · `guardar`: con la persona en la app, que Stripe deje la tarjeta lista para cobrar después sin ella (setup_future_usage); `fuera`: el cobro va
   sin la persona (off_session: el barrido del «cada semana» del Mandao, la dirección que pone la otra persona). Solo pasan a la pasarela. */
export async function retenerTramo(x: { tramo: string | number; clase: ClaseCobro; quien: string; pm: string; llave: string; cotizacion?: string | number | null;
  operacion?: string | number | null; propinaCents?: number; cliente?: string | null; despues?: boolean; guardar?: boolean; fuera?: boolean }): Promise<Retenido> {
  const tramo = String(x.tramo);
  if (!ID.test(tramo) || !UUID.test(x.quien) || !/^[A-Za-z0-9:_-]{3,120}$/.test(x.llave)) return no("Faltan datos del envío.", "Delivery details are missing.");
  if (x.clase === "tip" && !(Number.isInteger(x.propinaCents) && x.propinaCents! >= 1 && x.propinaCents! <= 20000)) return no(`La propina va de ${usd(1)} a ${usd(20000)}.`, `The tip goes from ${usd(1)} to ${usd(20000)}.`);
  if (x.clase !== "tip" && (x.cotizacion == null || !ID.test(String(x.cotizacion)))) return no("Falta el precio del envío.", "The delivery price is missing.");
  if (x.despues && x.clase !== "tip") return no("Después de entregar solo va propina.", "After delivery only a tip can be added.");
  let fila: { id: string; monto: number; estado: string; pi: string | null; ciudad: string }, nueva = false;
  const HORAS_LLAVE_TRAMO = (await import("./cobros")).HORAS_LLAVE_STRIPE;
  try {
    fila = await tx(async (c) => {
      const ins = await c.query<{ id: string; monto: number; estado: string; pi: string | null; ciudad: string }>(
        `insert into leg_charges (leg_id, kind, city_id, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, transfer_group, idem_key, simulated, after_delivery)
         values ($1::bigint, $2, null, $3::bigint, $4::uuid, $5::bigint, $6::int, $6::int, 0, null, $7, $8, $9)
         on conflict (idem_key) do nothing returning id::text, amount_cents as monto, status as estado, pi, city_id as ciudad`,
        [tramo, x.clase, x.operacion == null ? null : String(x.operacion), x.quien, x.clase === "tip" ? null : String(x.cotizacion), x.clase === "tip" ? x.propinaCents! : 1, `tramo:${x.llave}`, pasarela.modoDe(x.pm) === "simulador", !!x.despues]); // 9 dic · el de SU tarjeta
      if (ins.rows[0]) { nueva = true; return ins.rows[0]; }
      const ya = (await c.query<{ id: string; monto: number; estado: string; pi: string | null; ciudad: string; tramo: string; clase: string; quien: string; vieja: boolean }>(
        `select id::text, amount_cents as monto, status as estado, pi, city_id as ciudad, leg_id::text as tramo, kind as clase, payer_user::text as quien,
                created_at <= now() - make_interval(hours => $2::int) as vieja from leg_charges where idem_key = $1`, [`tramo:${x.llave}`, HORAS_LLAVE_TRAMO])).rows[0]!;
      // La misma llave para otro tramo, otra clase u otra persona es un error (como Stripe con Idempotency-Key).
      if (ya.tramo !== tramo || ya.clase !== x.clase || ya.quien !== x.quien) throw new Error("llave de otro cobro");
      // 9w-12 · Pendiente de hace más de HORAS_LLAVE_STRIPE: Stripe ya puede haber olvidado la llave (tramo-<cobro>) y mandarla otra vez podría retener dos
      // veces. No se manda: la consulta por su dato (resolverCobroTramo) la cierra con lo que diga Stripe.
      if (ya.estado === "pending" && ya.vieja) throw new Error("vieja");
      return ya;
    });
  } catch (e) { if ((e as Error)?.message === "vieja") return { ok: false, msg: VIEJO }; return { ok: false, msg: enPalabras(e) }; }
  if (fila.estado === "held") return { ok: true, cobro: fila.id, monto: fila.monto, estado: "retenido" };
  if (fila.estado !== "pending") return no("Ese cobro ya terminó. Vuelve a intentarlo.", "That charge already ended. Try again.");
  // 23 dic (TAR-1) · La primera vez que sale, la tarjeta sigue guardada; si no, el cobro queda rechazado como con un «no» del banco.
  const viva = nueva ? await tarjetaParaCobrar(x.quien, x.pm) : { ok: true as const };
  const r = !viva.ok ? viva : await pasarela.retenerPlataforma({ centavos: fila.monto, pm: x.pm, cliente: x.cliente ?? null, idem: `tramo-${fila.id}`, grupo: `leg-${tramo}`,
    meta: { leg_charge: fila.id, leg: tramo, kind: x.clase, tl_intencion: `leg_charges:${fila.id}` }, usuario: { id: x.quien, ciudad: fila.ciudad },
    ...(x.guardar ? { guardar: true } : {}), ...(x.fuera ? { fuera: true } : {}) });
  if (!r.ok) {
    // 4 dic (revisión de 9w-2) · Sin respuesta, no se sabe si Stripe retuvo: el cobro sigue pendiente (la base no deja otro del mismo tramo) y el reintento
    // va con la MISMA llave (tramo-<cobro>), que en Stripe es la misma retención. «failed» solo con un rechazo de verdad.
    const sinRespuesta = SIN_RESPUESTA.has(String(r.codigo));
    await db().query(`update leg_charges set status = case when $3 then status else 'failed' end, failure_code = $2 where id = $1::bigint and status = 'pending'`,
      [fila.id, String(r.codigo).slice(0, 60), sinRespuesta]);
    return { ok: false, msg: r.mensaje };
  }
  if (r.estado === "accion") {
    // El banco pide verificar: el cobro queda pendiente con su intento (nunca se suelta ni se pide otra tarjeta); la hoja lo confirma y se vuelve a llamar
    // con la MISMA llave (no cobra dos veces).
    const v = pideVerificar(r);
    await db().query(`update leg_charges set pi = $2 where id = $1::bigint and pi is null`, [fila.id, r.pi]);
    return { ok: true, cobro: fila.id, monto: fila.monto, estado: "verificar", verificar: v?.verificar };
  }
  const u = await db().query(`update leg_charges set pi = $2, status = 'held', failure_code = null where id = $1::bigint and status = 'pending'`, [fila.id, r.pi]);
  if (!u.rowCount) {
    // Revisión de 9w-12i2 · Mientras Stripe retenía, el cobro dejó de estar pendiente. Otro toque con la misma llave ya lo dejó retenido con ESTE intento:
    // es el mismo cobro. Si no (el tramo se canceló o volvió a «nadie lo tomó» en medio y sinRepartidorDetalle lo marcó fallido antes de tener intento),
    // lo recién retenido en Stripe no es de nadie: se suelta aquí por la regla de las sueltas (alerta si Stripe no la suelta) y se dice que no se cobró.
    // Antes devolvía «retenido» con la fila fallida y la retención huérfana en la tarjeta hasta que Stripe la venciera. Guardián retencionSinFilaSeSuelta.
    const ya = (await db().query<{ st: string; pi: string | null }>(`select status as st, pi from leg_charges where id = $1::bigint`, [fila.id])).rows[0];
    if (ya?.pi === r.pi && ["held", "captured", "partially_refunded", "refunded"].includes(ya.st)) return { ok: true, cobro: fila.id, monto: fila.monto, estado: "retenido" };
    if (ya?.pi !== r.pi) await (await import("./cobros")).soltarSuelta(r.pi, { que: { es: `El tramo ${tramo} (cobro ${fila.id}: dejó de estar pendiente mientras se retenía)`, en: `Leg ${tramo} (charge ${fila.id}: it stopped being pending while the hold was placed)` },
      monto: fila.monto, persona: x.quien, ciudad: fila.ciudad, luego: "nadie" });
    return no("Ese cobro ya terminó. Vuelve a intentarlo.", "That charge already ended. Try again.");
  }
  return { ok: true, cobro: fila.id, monto: fila.monto, estado: "retenido" };
}

/* Cobrar lo retenido al «Recogí»: SOLO con repartidor (la base lo impone). La propina, solo al repartidor que llevó el tramo. Idempotente. */
export async function cobrarTramo(cobro: string, repartidor: string): Promise<{ ok: true } | No> {
  if (!ID.test(cobro) || !UUID.test(repartidor)) return no("Falta el repartidor.", "The driver is missing.");
  const c = (await db().query<{ pi: string | null; monto: number; estado: string; drv: string | null; clase: string; tramo: string; fc: string | null }>(
    `select pi, amount_cents as monto, status as estado, driver_user::text as drv, kind as clase, leg_id::text as tramo, failure_code as fc from leg_charges where id = $1::bigint`, [cobro])).rows[0];
  if (!c) return no("No encontramos ese cobro.", "We could not find that charge.");
  if (["captured", "partially_refunded", "refunded"].includes(c.estado)) return c.drv === repartidor ? { ok: true } : no("Ese cobro es de otro repartidor.", "That charge belongs to another driver.");
  if (c.estado !== "held" || !c.pi) return no("Ese cobro no está retenido.", "That charge is not on hold.");
  // La propina, solo al repartidor que llevó el tramo: se mira ANTES de cobrar en Stripe (la base lo vuelve a imponer al marcarla cobrada).
  if (c.clase === "tip" && !(await db().query(`select 1 from leg_charges b where b.leg_id = $1::bigint and b.kind = 'leg' and b.driver_user = $2::uuid and b.status in ('captured', 'partially_refunded', 'refunded')`, [c.tramo, repartidor])).rowCount)
    return no("La propina es del repartidor que llevó el pedido.", "The tip belongs to the driver who delivered the order.");
  // El repartidor primero (una vez), luego Stripe, luego el estado: sin repartidor la base no deja quedar «cobrado».
  const t = await db().query(`update leg_charges set driver_user = $2::uuid where id = $1::bigint and status = 'held' and (driver_user is null or driver_user = $2::uuid)`, [cobro, repartidor]);
  if (!t.rowCount) return no("Ese cobro es de otro repartidor.", "That charge belongs to another driver.");
  const r = await pasarela.capturarPlataforma(c.pi, c.monto);
  let cobrado = r.ok ? r.cobrado : undefined;
  if (!r.ok) {
    const { capturaSinRespuesta, soltarSuelta } = await import("./cobros");
    const codigo = r.codigo;
    // 4 dic (revisión de 9w-2) · Sin respuesta, Stripe pudo haber capturado: el cobro sigue retenido (la base no deja otro del mismo tramo) y se reintenta
    // con la misma llave (cap-<intento>): el «Recogí» otra vez o el barrido (barrerPagos). Nunca «failed» a ciegas.
    // 9w-12j2 (0294; LAUNCH «Lo que la red del barrido de 9w-8 no cubre», b) · Cada «sin respuesta» cuenta (capture_tries, solo crece): al llegar a
    // CAPTURA_TOPE queda la alerta captura-tramo:<cobro> (antes se reintentaba para siempre sin alerta propia) y el barrido la reintenta solo cada
    // CAPTURA_LENTA_MIN. Guardián capturaSinRespuestaConTope.
    if (capturaSinRespuesta(r)) {
      const v = (await db().query<{ n: number; ciudad: string }>(`update leg_charges set failure_code = $2, capture_tries = least(capture_tries + 1, 10000) where id = $1::bigint and status = 'held'
                                                                  returning capture_tries as n, city_id as ciudad`, [cobro, `cobrar:${r.codigo}`.slice(0, 60)])).rows[0];
      if (v && v.n >= CAPTURA_TOPE) await alertarCapturaAtascada({ cobro, tramo: c.tramo, monto: c.monto, ciudad: v.ciudad, n: v.n, pi: c.pi, codigo: r.codigo });
      // Revisión de Fable (5 dic) · El toque y el barrido a la vez: el otro pudo cobrarlo (o soltarlo) y cerrar la alerta ANTES de que esta se anotara;
      // quedaba abierta para siempre sobre un cobro que ya no espera a Stripe (el barrido ya no lo lee). Se vuelve a mirar y, si ya no espera, se cierra.
      if (v && v.n >= CAPTURA_TOPE && !(await db().query(`select 1 from leg_charges where id = $1::bigint and status = 'held' and failure_code like 'cobrar:%'`, [cobro])).rowCount)
        await cerrarCapturaAtascada(cobro, { es: "Cerrada sola: Stripe contestó a otro intento mientras se anotaba.", en: "Closed by itself: Stripe answered another attempt while this was being recorded." });
      return no("El banco no respondió. Lo intentamos otra vez en un momento.", "The bank did not respond. We will try again in a moment.");
    }
    // Un rechazo de verdad (cancelado, vencido): se suelta la retención por la regla de las sueltas (como anularPorCobro en boletos). Soltada = 'released';
    // si Stripe ya la había cobrado, queda cobrada con lo que capturó (y su alerta); si no se suelta, sigue retenida con la alerta hold_stuck.
    const k = (await db().query<{ quien: string; ciudad: string }>(`select payer_user::text as quien, city_id as ciudad from leg_charges where id = $1::bigint`, [cobro])).rows[0];
    const s = await soltarSuelta(c.pi, { que: { es: `El tramo ${c.tramo} (cobro ${cobro}; la captura no se completó: ${codigo.slice(0, 60)})`, en: `Leg ${c.tramo} (charge ${cobro}; the capture did not complete: ${codigo.slice(0, 60)})` },
      monto: c.monto, persona: k?.quien ?? null, ciudad: k?.ciudad ?? null, luego: "nadie" });
    if (s.e !== "cobrada") {
      if (s.e === "liberada") {
        await db().query(`update leg_charges set status = 'released', failure_code = $2 where id = $1::bigint and status = 'held'`, [cobro, codigo.slice(0, 60)]);
        // 9w-12j2 · Stripe ya contestó (no se cobró y se soltó): la alerta de la captura sin respuesta, si la hubo, se cierra; el «no» deja la suya.
        if (/^cobrar:/.test(c.fc ?? "")) await cerrarCapturaAtascada(cobro, { es: `Cerrada sola: Stripe contestó que ya no se podía cobrar (${codigo.slice(0, 40)}) y se soltó.`, en: `Closed by itself: Stripe answered it could no longer be charged (${codigo.slice(0, 40)}) and it was released.` });
      }
      return no("El banco no dejó cobrar este envío.", "The bank did not allow charging this delivery.");
    }
    cobrado = s.cobrado;
  }
  const k = await db().query<{ ciudad: string }>(`update leg_charges set status = 'captured', failure_code = null where id = $1::bigint and status = 'held' returning city_id as ciudad`, [cobro]);
  // 9w-12j2 · La captura que Stripe no contestaba salió: su alerta (si llegó al tope) se cierra sola.
  if (k.rowCount && /^cobrar:/.test(c.fc ?? "")) await cerrarCapturaAtascada(cobro, { es: "Cerrada sola: Stripe contestó y el cobro quedó cobrado.", en: "Closed by itself: Stripe answered and the charge was captured." });
  // Stripe ya lo tenía capturado con otro monto (un reintento o una respuesta perdida): el equipo de dinero lo sabe, una vez por cobro.
  await (await import("./dinero-alertas")).alertarOtroMonto("leg_charges", cobro, c.monto, cobrado, { ciudad: k.rows[0]?.ciudad ?? null,
    que: { es: `El tramo ${c.tramo} (cobro ${cobro})`, en: `Leg ${c.tramo} (charge ${cobro})` } });
  return { ok: true };
}

/* 9w-12j2 (0294) · La captura de un cobro de tramo que Stripe no contesta: a los CAPTURA_TOPE intentos, la alerta de dinero captura-tramo:<cobro> (una por
   cobro; se reabre si se cerró sola y vuelve a atascarse) y, desde ahí, el barrido la reintenta cada CAPTURA_LENTA_MIN (capturasTramoAlLibro). Seguir
   intentando no cobra dos veces (Stripe captura un intento una vez y lo ya capturado vuelve con lo que se capturó); mientras, no llega al libro. Nunca
   lanza. Se cierra sola cuando Stripe contesta (cobrado, o soltado con su propia alerta). */
export const CAPTURA_TOPE = 5;
export const CAPTURA_LENTA_MIN = 30;
async function alertarCapturaAtascada(x: { cobro: string; tramo: string; monto: number; ciudad: string | null; n: number; pi: string | null; codigo: string }): Promise<void> {
  try {
    await (await import("./dinero-alertas")).alertarOReabrir("gateway_review", `captura-tramo:${x.cobro}`, { monto: x.monto, ciudad: x.ciudad, detalle: {
      es: `El cobro ${x.cobro} del tramo ${x.tramo} (${usd(x.monto)}) lleva ${x.n} intentos de cobro sin respuesta de Stripe (${x.codigo.slice(0, 40)}; intento ${x.pi ?? "—"}). El barrido lo sigue intentando cada ${CAPTURA_LENTA_MIN} minutos con la misma llave (no cobra dos veces) y, mientras, no llega al libro del repartidor. Míralo en Stripe; se cierra sola cuando Stripe conteste.`,
      en: `Charge ${x.cobro} for leg ${x.tramo} (${usd(x.monto)}) has had ${x.n} capture attempts with no answer from Stripe (${x.codigo.slice(0, 40)}; intent ${x.pi ?? "—"}). The sweep keeps trying every ${CAPTURA_LENTA_MIN} minutes with the same key (it never charges twice) and, meanwhile, it does not reach the driver's ledger. Check it in Stripe; it closes by itself when Stripe answers.` } });
  } catch (e) { console.error(`[captura] cobro ${x.cobro}: la alerta no se anotó: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}
async function cerrarCapturaAtascada(cobro: string, nota: Bi): Promise<void> {
  try { await (await import("./dinero-alertas")).cerrarAlertaSola("gateway_review", `captura-tramo:${cobro}`, nota); }
  catch (e) { console.error(`[captura] cobro ${cobro}: la alerta no se cerró: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}

/* Nadie tomó el tramo (o se canceló antes de recoger): se suelta todo lo retenido del tramo, nunca se cobra. Lo pendiente que no llegó a Stripe queda
   fallido. Se suelta por la regla de las retenciones sueltas (cobros › soltarSuelta: dice lo que pasó y alerta una vez si Stripe no la suelta o ya la había
   cobrado; sin repartidor la base no deja quedar «cobrado»). Devuelve cuántos cobros se soltaron. */
export async function sinRepartidor(tramo: string | number): Promise<number> {
  return (await soltarConCandado(tramo)).soltados;
}
/* 9w-12k1 (LAUNCH «El barrido sinRepartidorDetalle corre sin candado») · Todo lo de este archivo que suelta lo retenido de un tramo (sinRepartidor, la consulta
   que encuentra retenido un cobro de un tramo sin repartidor —resolverCobroTramo— y el barrido de pagos «cancelados») va con el candado de ESE tramo
   (repartidor-ofertas.ts › soltarTramoConCandado), con la espera del barrido: nunca dos a la vez sobre el mismo tramo (contaban dos vueltas por una y se
   pisaban las marcas «soltar:n»). Ninguno corre dentro de una transacción (el candado es de sesión, con su propia conexión, y habla con Stripe). Importación
   en el momento (repartidor-ofertas.ts importa este archivo igual). Guardián soltarConCandadoDeTramo. */
async function soltarConCandado(tramo: string | number): Promise<{ soltados: number; quedan: number; deja: boolean }> {
  return (await import("./repartidor-ofertas")).soltarTramoConCandado(tramo);
}
/* 4 dic (revisión de 9w-4, A1) · Lo mismo, diciendo lo que quedó: `quedan` (retenidos que NO se soltaron) y `deja` (alguno ya no se vuelve a intentar:
   Stripe ya lo había cobrado, o pasó sus SUELTA_INTENTOS vueltas; el equipo tiene su alerta hold_stuck). Cada vuelta queda en su failure_code
   (soltar:<n>, soltar:cobrada): el barrido del despacho la vuelve a intentar mientras SOLTAR_OTRA_VEZ_SQL, y quien avisa a la persona solo dice «se soltó»
   con quedan = 0. */
const REINTENTO_RED_MIN = 30;
export const SOLTAR_OTRA_VEZ_SQL = `coalesce(c.failure_code, '') !~ '^soltar:(cobrada|[${SUELTA_VUELTAS}-9])'`;
/* Los tramos «nadie lo tomó» con algo retenido que todavía toca volver a soltar (el barrido del despacho, revisión de 9w-4 A1; leg_charges_pendientes). */
export async function tramosPorSoltar(): Promise<string[]> {
  return (await db().query<{ leg: string }>(
    `select x.id::text as leg from delivery_legs x
      where x.status = 'no_driver' and x.id in (select c.leg_id from leg_charges c where c.status in ('held', 'pending') and c.pi is not null and ${SOLTAR_OTRA_VEZ_SQL})
      order by x.id limit 200`)).rows.map((x) => x.leg);
}
/* 9w-12h1 · Soltado en Stripe: lo retenido queda «released»; lo pendiente con intento (verificar), «failed» con failure_code «soltado» (la base no deja
   pendiente → released). Una sola forma para todo el que suelta (guardián soltarSegunEstado). */
const SUELTO_SQL = `status = case when status = 'held' then 'released' else 'failed' end, failure_code = case when status = 'held' then failure_code else 'soltado' end`;
/* 9w-12h1 (auditoría 9w-12, D2) · La vuelta (tramo 2) que se canceló sola porque la ida no se entregó (0270, delivery_legs_despues: «La ida no se
   entregó») dejaba su cobro RETENIDO hasta que Stripe lo venciera (~7 días): nadie llamaba sinRepartidorDetalle para ella. Lo suelta quien devuelve la ida
   (mandao-barrido.ts › trasDevolver) y, de red, el barrido de pagos: todo tramo «cancelled» con algo retenido (viaje, propina o vuelta) quieto más de 2
   minutos, sin un cobro de cancelación vivo (la cancelación a medias es de terminarCancelacion), con las mismas vueltas que «nadie lo tomó». Guardián
   vueltaCanceladaSeSuelta (al revés: alreves9w12h1). */
export async function canceladosPorSoltar(): Promise<string[]> {
  return (await db().query<{ leg: string }>(
    `select x.id::text as leg from delivery_legs x
      where x.status = 'cancelled' and x.status_at < now() - interval '2 minutes'
        and x.id in (select c.leg_id from leg_charges c where c.status in ('held', 'pending') and c.pi is not null and c.kind in ('leg', 'tip', 'return') and ${SOLTAR_OTRA_VEZ_SQL})
        and not exists (select 1 from leg_charges k where k.leg_id = x.id and k.kind = 'cancel' and k.status in ('pending', 'held'))
      order by x.id limit 200`)).rows.map((x) => x.leg);
}
/* 9w-12h1 · Soltar UN cobro retenido de un tramo (la vuelta que el banco pidió verificar sin la persona en la app), por la regla de las sueltas
   (soltarSuelta: dice lo que pasó y alerta si Stripe no la suelta). Nunca captura. Devuelve si quedó suelto. */
export async function soltarCobro(cobro: string): Promise<boolean> {
  if (!ID.test(cobro)) return false;
  const c = (await db().query<{ pi: string | null; monto: number; quien: string; ciudad: string; tramo: string }>(
    `select pi, amount_cents as monto, payer_user::text as quien, city_id as ciudad, leg_id::text as tramo from leg_charges where id = $1::bigint and status in ('held', 'pending')`, [cobro])).rows[0];
  if (!c) return false;
  if (!c.pi) return (await db().query(`update leg_charges set status = 'failed', failure_code = coalesce(failure_code, 'soltado') where id = $1::bigint and status = 'pending' and pi is null`, [cobro])).rowCount === 1;
  const { soltarSuelta } = await import("./cobros");
  const r = await soltarSuelta(c.pi, { que: { es: `El tramo ${c.tramo} (cobro ${cobro})`, en: `Leg ${c.tramo} (charge ${cobro})` }, monto: c.monto, persona: c.quien, ciudad: c.ciudad, luego: "deja", ultimo: true });
  if (r.e !== "liberada") return false;
  return (await db().query(`update leg_charges set ${SUELTO_SQL} where id = $1::bigint and status in ('held', 'pending')`, [cobro])).rowCount === 1;
}
/* 9w-12k1 · Nadie la llama a secas: solo soltarTramoConCandado (repartidor-ofertas.ts), con el candado del tramo; todos los demás pasan por ella (aquí,
   soltarConCandado). Guardián soltarConCandadoDeTramo. */
export async function sinRepartidorDetalle(tramo: string | number): Promise<{ soltados: number; quedan: number; deja: boolean }> {
  const t = String(tramo);
  if (!ID.test(t)) return { soltados: 0, quedan: 0, deja: false };
  // 4 dic (revisión de 9w-2) · La que quedó sin respuesta (failure_code puesto) pudo retenerse en Stripe: no se marca fallida a ciegas (sigue pendiente y la
  // consulta por tl_intencion la cierra: resolverCobroTramo, 9w-12).
  await db().query(`update leg_charges set status = 'failed', failure_code = 'sin_repartidor' where leg_id = $1::bigint and status = 'pending' and pi is null and failure_code is null`, [t]);
  const L = (await db().query<{ id: string; pi: string; monto: number; quien: string; ciudad: string; fc: string | null }>(
    `select c.id::text, c.pi, c.amount_cents as monto, c.payer_user::text as quien, c.city_id as ciudad, c.failure_code as fc from leg_charges c
      where c.leg_id = $1::bigint and c.status in ('held', 'pending') and c.pi is not null and ${SOLTAR_OTRA_VEZ_SQL} order by c.id`, [t])).rows;
  const { soltarSuelta } = await import("./cobros");
  let n = 0, deja = false;
  for (const c of L) {
    const vuelta = Number(/^soltar:(\d+)$/.exec(c.fc ?? "")?.[1] ?? 0) + 1, ultimo = vuelta >= SUELTA_VUELTAS;
    const r = await soltarSuelta(c.pi, { que: { es: `El tramo ${t} sin repartidor (cobro ${c.id})`, en: `Leg ${t} with no driver (charge ${c.id})` }, monto: c.monto, persona: c.quien, ciudad: c.ciudad,
      luego: ultimo ? "deja" : "sigue", ultimo });
    // 9w-12h1 · Lo pendiente CON intento (el banco pidió verificar y nadie lo confirmó) no pasa a «released» (la base solo deja pendiente → retenido o
    // fallido: lanzaba y quien llamaba lo callaba, y la fila quedaba pendiente con Stripe ya soltado): queda «failed» (soltado). Guardián soltarSegunEstado.
    if (r.e === "liberada") { const u = await db().query(`update leg_charges set ${SUELTO_SQL} where id = $1::bigint and status in ('held', 'pending')`, [c.id]); n += u.rowCount ?? 0; continue; }
    // «cobrada» o «retenida»: no se marca suelto (el libro no afirma lo que no pasó); la vuelta queda anotada para el barrido.
    await db().query(`update leg_charges set failure_code = $2 where id = $1::bigint and status in ('held', 'pending')`, [c.id, r.e === "cobrada" ? "soltar:cobrada" : `soltar:${vuelta}`]);
    if (r.e === "cobrada" || ultimo) deja = true;
  }
  const quedan = (await db().query<{ n: number }>(`select count(*)::int as n from leg_charges c where c.leg_id = $1::bigint and c.status in ('held', 'pending') and c.pi is not null`, [t])).rows[0]?.n ?? 0;
  return { soltados: n, quedan, deja: deja || (quedan > 0 && L.length === 0) };
}

/* Entregado: cobra la propina retenida (al mismo repartidor) y asienta en su libro lo de cada cobro capturado del tramo. Una vez por cobro (la llave
   cargo:<cobro>): repetir no paga dos veces. Devuelve cuántos asientos nuevos. */
/* 9w-12j2 (LAUNCH «Lo que la red del barrido de 9w-8 no cubre», d) · `luego`: el toque de «Entregado» / «Devuelto» (repTramoPaso) no espera a Stripe por la
   propina: asienta ya lo capturado (solo la base) y la propina se cobra y se asienta DESPUÉS de contestar (luego = after de Next). Si eso no corre o falla, la
   red del barrido la cobra (paso 1b de capturasTramoAlLibro: retenida, sin failure_code, el tramo quieto 5 minutos). Sin `luego` (el barrido, calificar con
   propina), todo en el momento, como antes. Guardián propinaEnSegundoPlano. */
export async function asentarEntrega(tramo: string | number, o: { luego?: (f: () => Promise<void>) => void } = {}): Promise<number> {
  const t = String(tramo);
  if (!ID.test(t)) return 0;
  const propinas = async () => {
    const drv = (await db().query<{ d: string }>(`select l.driver_user::text as d from leg_charges l where l.leg_id = $1::bigint and l.kind = 'leg' and l.status in ('captured', 'partially_refunded', 'refunded') order by l.id desc limit 1`, [t])).rows[0]?.d;
    if (drv) for (const p of (await db().query<{ id: string }>(`select l.id::text from leg_charges l where l.leg_id = $1::bigint and l.kind = 'tip' and l.status = 'held' order by l.id`, [t])).rows) await cobrarPropina(p.id, drv, t);
  };
  // 9w-12m1 (LAUNCH «Si el asiento del viaje lanza en el toque», 9w-12j2) · Lo de después se registra ANTES de asentar: si el asiento del viaje lanza aquí,
  // la propina igual se cobra al contestar (y lo de después vuelve a asentar el viaje, idempotente por cargo:<cobro>). Antes el after() no se registraba y la
  // propina esperaba al barrido (5 minutos). Guardián propinaEnSegundoPlano.
  if (o.luego) {
    o.luego(async () => {
      try { await propinas(); await asentarSiToca(t); }
      catch (e) { await alertarAsiento(t, `asiento-tramo:${t}`, String((e as Error)?.message ?? e), String((e as Error)?.message ?? e)); }
    });
    return asentarSiToca(t);
  }
  await propinas();
  return asentarSiToca(t);
}
/* 4 dic (revisión de Opus a 9w-8, B1) · La propina retenida de un tramo entregado, al repartidor que lo llevó. cobrarTramo NO lanza: dice ok o por qué no (antes
   ese «no» se tiraba y nadie se enteraba). Sin respuesta de Stripe (la captura pudo salir: el cobro sigue retenido con failure_code «cobrar:…») no se alerta
   todavía: el barrido la reintenta y, si sale, la asienta (capturasTramoAlLibro). Cualquier otro «no» (rechazo, de otro repartidor, ya no retenido) deja una
   alerta de dinero, una vez por cobro. Devuelve si quedó cobrada. */
async function cobrarPropina(cobro: string, drv: string, tramo: string): Promise<boolean> {
  const r = await cobrarTramo(cobro, drv);
  if (r.ok) return true;
  const e = (await db().query<{ st: string; fc: string | null; drv: string | null }>(`select status as st, failure_code as fc, driver_user::text as drv from leg_charges where id = $1::bigint`, [cobro])).rows[0];
  if (e?.st === "held" && /^cobrar:/.test(e.fc ?? "")) return false;
  // 9w-12 (revisión 4 de 9w-8) · El toque y el barrido a la vez: el otro ya la cobró a ESTE repartidor. Está cobrada; no es una alerta.
  if (e && ["captured", "partially_refunded", "refunded"].includes(e.st) && e.drv === drv) return true;
  await alertarAsiento(tramo, `cobro-tramo:${cobro}`, `la propina (cobro ${cobro}) no se cobró: ${r.msg.es}`, `the tip (charge ${cobro}) was not collected: ${r.msg.en}`);
  return false;
}
/* Lo que el repartidor ganó y NO llegó a su libro: alerta al equipo de dinero (gateway_review). Nunca lanza: si la alerta tampoco se anota, queda en el
   registro del servidor. 9w-12 (revisión 3 de 9w-8, m2) · Una por sujeto, y la que se cerró sola se REABRE si el mismo sujeto vuelve a fallar
   (alertarOReabrir: antes el segundo fallo no dejaba alerta nueva). `sujeto`: asiento-tramo:<tramo> (el asiento lanzó) o cobro-tramo:<cobro> (el cobro no salió y no es
   «sin respuesta», que reintenta el barrido). */
export async function alertarAsiento(tramo: string, sujeto: string, es: string, en: string): Promise<void> {
  try {
    await (await import("./dinero-alertas")).alertarOReabrir("gateway_review", sujeto, { monto: 0, detalle: {
      es: `Lo del repartidor en el tramo ${tramo} no llegó a su libro (${es.slice(0, 160)}). Revísalo en Stripe y con el repartidor.`,
      en: `The driver's pay for leg ${tramo} did not reach their ledger (${en.slice(0, 160)}). Check it in Stripe and with the driver.` } });
  } catch (x) { console.error(`[asiento] tramo ${tramo} (${sujeto}): la alerta no se anotó: ${String((x as Error)?.message ?? x).slice(0, 200)}`); }
}

/* Cancelación con el repartidor en camino: su propio cargo, retenido y cobrado al momento, entero al repartidor (la base pone el monto de la tarifa de
   la cotización), y su asiento. 9w-12h1 · Solo «cancel»: la vuelta al origen va como la ida, retenida al «Nadie recibe» y cobrada al «Devuelto»
   (mandao-barrido.ts › retenerVuelta, cobrarVuelta; guardián vueltaSeCobra). */
/* 9w-11s · `operacion`: la del tramo (el cargo queda en la operación, como el del viaje; sin ella, «Tus Mandaos» y los reportes por operación no lo ven). */
export async function cobrarAlRepartidor(x: { tramo: string | number; clase: "cancel"; quien: string; pm: string; llave: string; cotizacion: string | number; repartidor: string; cliente?: string | null; operacion?: string | number | null }): Promise<{ ok: true; cobro: string; monto: number } | No> {
  const r = await retenerTramo({ tramo: x.tramo, clase: x.clase, quien: x.quien, pm: x.pm, llave: x.llave, cotizacion: x.cotizacion, cliente: x.cliente, operacion: x.operacion ?? null });
  if (!r.ok) return r;
  if (r.estado !== "retenido") return no("El banco pide verificar este cobro.", "The bank asks to verify this charge.");
  const c = await cobrarTramo(r.cobro, x.repartidor);
  if (!c.ok) return c;
  // 9w-12 (revisión 3 de 9w-8, m4) · La MISMA regla que la red (asentarSiToca): se asienta el cobro de la cancelación o de la vuelta; el del viaje de un
  // tramo cancelado NO (antes asentarCobros lo asentaba también). Lo capturado del viaje de un tramo cancelado lo decide una persona: alerta del barrido.
  await asentarSiToca(String(x.tramo));
  return { ok: true, cobro: r.cobro, monto: r.monto };
}

/* 9w-12p2 · La intención de devolver (todo o parte) un cobro de tramo, DENTRO de la transacción de quien llama: «Devolver al cliente» (devolverTramo) y
   «Cancelar y devolver» del equipo (reparto-admin-vivo › cancelarEnvioEquipo, en la misma transacción que cancela). Las MISMAS reglas para las dos: el cobro
   bloqueado (for update), de una ciudad del rol, ni de su persona (quien pidió, quien lo lleva o a quien se le cobró) ni de su negocio; la fila con su llave
   (la misma llave = la misma devolución) y su auditoría (repartidor.devolver_tramo, solo inserción). `centavos: "resto"`: lo que falta por devolver lo
   decide aquí el servidor, con el cobro bloqueado (lo cobrado menos lo devuelto o en camino; una fallida no cuenta); nada que devolver = null. La base
   vuelve a imponer que nunca pase de lo cobrado (leg_charge_refunds_antes).
   9w-12r1 · Y la segunda firma (0310): si lo devuelto por el equipo del envío sin segunda firma pasa de reparto_devolucion_firma_cents, la BASE la deja
   «por aprobar» ('awaiting'; también las de esta misma transacción que todavía no salieron). Quien llama la lee después de su transacción y no la manda:
   la aprueba otra persona (decidirDevolucionFirma). Una rechazada no cuenta en lo devuelto.
   10 dic (W2; LAUNCH «Envío de un negocio que nadie tomó, en el panel», plan §3.6) · Y el negocio que pagó y cancela SU Envío desde el panel
   (devolucionDelNegocio › lib/envios-cancelar.ts): el MISMO camino (el cobro bloqueado, lo que falta lo decide el servidor, la misma llave = la misma
   devolución, la base con su tope de lo cobrado y su segunda firma de 0310, la auditoría en la transacción de quien llama), con SUS reglas en vez de las
   del equipo: solo «resto» (nunca un monto), el cobro es del viaje o de la propina (kind leg/tip; nunca el de cancelación) de un tramo YA cancelado que
   quien llama dice haber cancelado (`tramos`) de un Envío de ESE negocio, quien lo pide es persona activa del
   negocio con la parte «Entrega» del panel, y el interruptor reparto.envios de la ciudad está encendido. Guardianes cancelarDevuelveMismoCamino y
   cancelarEnvioNegocioDevuelve. */
export type DevuelveNegocio = { readonly devuelveNegocio: string; readonly id: string; readonly tramos: readonly string[] };
export async function intencionDevolucionTramo(c: PoolClient, s: Staff | DevuelveNegocio, cobro: string, centavos: number | "resto", m: string, idem: string, visto?: number): Promise<{ id: string; pi: string; estado: string; ciudad: string; monto: number } | No | null> {
  if ("devuelveNegocio" in s) { if (centavos !== "resto") return no("Lo que se devuelve lo decide el servidor.", "The server decides what is refunded."); }
  else if (!s.puede("tx", "aprobar")) return no("No tienes permiso para devolver dinero.", "You do not have permission to refund money.");
  // 11 dic (l3fix) · El cobro se toma PRIMERO, en su propia sentencia. Con «for update of c» en la misma consulta que suma lo devuelto, quien esperaba el
  // candado (otra devolución a la vez) recibía la fila nueva del cobro pero la suma con la foto de ANTES de esperar (read committed): un «resto» viejo que
  // la base rechaza (más de lo cobrado) y «Cancelar y devolver» contestaba «Lo cobrado cambió» en vez de cancelar sin nada que devolver. Ya con el candado,
  // la consulta de abajo empieza con foto nueva y ve lo que la otra confirmó.
  await c.query(`select 1 from leg_charges where id = $1::bigint for update`, [cobro]);
  const t = (await c.query<{ disputa: boolean; banco: number; ciudad: string; pide: string | null; usuario: string | null; cobra: string | null; negocio: string | null; estado: string; resto: number; servicio: string | null; paso: string | null; clase: string; tramo: string | null }>(
    `select c.city_id as ciudad, sh.requested_by::text as pide, dr.user_id::text as usuario, c.driver_user::text as cobra, sh.business_id as negocio, c.status as estado,
            c.amount_cents - coalesce((select sum(r.amount_cents) from leg_charge_refunds r where r.charge_id = c.id and r.status not in ('failed', 'rejected')), 0)::int as resto,
            tramo_en_disputa(c.id) as disputa, tramo_al_banco(c.id) as banco,
            sh.service as servicio, l.status as paso, c.kind as clase, c.leg_id::text as tramo
       from leg_charges c left join delivery_legs l on l.id = c.leg_id left join shipments sh on sh.operation_id = l.operation_id
       left join delivery_drivers dr on dr.id = l.driver_id and (dr.business_id is not null or dr.kind = 'independent')
      where c.id = $1::bigint for update of c`, [cobro])).rows[0];
  if ("devuelveNegocio" in s) {
    // El negocio que pagó: su Envío, su tramo ya cancelado (en esta misma transacción), su persona activa con «Entrega» y el interruptor de su ciudad.
    if (!t || t.negocio !== s.devuelveNegocio || t.servicio !== "envio" || t.paso !== "cancelled" || !["leg", "tip"].includes(t.clase) || !t.tramo || !s.tramos.includes(t.tramo)) return no("Ese cobro ya no está.", "That charge is no longer there.");
    const puede = (await c.query<{ ok: boolean }>(
      `select flag_en_ciudad('reparto.envios', $3) and equipo_hoy_puede($1, $2::uuid, array['dlv']) as ok`, [s.devuelveNegocio, s.id, t.ciudad])).rows[0]?.ok;
    if (!puede) return no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
  } else {
    if (!t || (s.cities.length && !s.cities.includes(t.ciudad))) return no("Ese cobro ya no está.", "That charge is no longer there.");
    if (await esSuPersona(c, s.id, t.pide, t.usuario, t.cobra)) return no("En ese viaje está tu cuenta (lo pidió o lo lleva): lo decide otra persona del equipo.", "Your account is part of that trip (it requested it or delivers it): another team member decides it.");
    if (await esSuNegocio(c, s.id, t.negocio)) return no("Ese viaje es de un negocio tuyo: lo decide otra persona del equipo.", "That trip belongs to a business of yours: another team member decides it.");
  }
  const ya = (await c.query<{ id: string; pi: string; estado: string; ciudad: string; monto: number }>(
    `select r.id::text, c.pi, r.status as estado, r.city_id as ciudad, r.amount_cents as monto from leg_charge_refunds r join leg_charges c on c.id = r.charge_id where r.idem_key = $1 and r.charge_id = $2::bigint`, [idem, cobro])).rows[0];
  // Seguridad · S-65 · la misma llave con otro monto no es la misma devolución
  if (ya?.estado === "failed" && centavos !== "resto" && centavos !== Number(ya.monto)) return { ok: false, msg: NO_SALIO, otra: true }; // SOP-1 · la rechazó Stripe: no se devolvió nada
  if (ya) return centavos !== "resto" && centavos !== Number(ya.monto) ? { ok: false, msg: otroMonto(Number(ya.monto)) } : ya;
  const lla = llaveDentro(idem), de = lla?.clase === "devolucion_tramo" ? cobro : null; // al cancelar el envío, su número lo mira cancelarEnvioEquipo
  if (!(await hayAcceso(c))) await ponerAcceso(c, { equipo: s.id }); // Seguridad · S-65 · la llave tiene RLS
  if (lla) { const cb = await llaveCambiada(c, s.id, lla.clave, lla.clase, de); if (cb) return { ok: false, msg: cb }; }
  // S-98 · Con el cobro tomado: con una disputa abierta no sale nada; lo que ya devolvió el banco no vuelve a salir (la base lo exige: leg_charge_refunds_disputa).
  if (t?.disputa) return { ok: false, msg: EN_DISPUTA };
  if (t) t.resto = Math.max(0, t.resto - t.banco);
  // Seguridad · S-65 · se compara con lo que enseña la lista: lo que queda después del banco
  if (visto !== undefined && visto !== Number(t.resto)) return { ok: false, msg: (await import("./cobros")).yaDevuelto(visto - Number(t.resto)) };
  const monto = centavos === "resto" ? Number(t.resto) : centavos;
  if (centavos === "resto" && (monto < 1 || !["captured", "partially_refunded"].includes(t.estado))) return null;
  const ins = (await c.query<{ id: string; ciudad: string }>(
    `insert into leg_charge_refunds (charge_id, city_id, amount_cents, reason, idem_key, created_by) values ($1::bigint, null, $2, $3, $4, $5::uuid)
     on conflict (idem_key) do nothing returning id::text, city_id as ciudad`, [cobro, monto, m, idem, s.id])).rows[0];
  if (ins && lla?.clase === "devolucion_tramo") await cerrarLlave(c, s.id, lla.clave, lla.clase, de, { ref: `leg_charge_refunds:${ins.id}`, monto }); // Seguridad · S-65
  // La auditoría, en la transacción de quien llama: el equipo como «staff» (auditar); el negocio como «user», con su negocio.
  if ("devuelveNegocio" in s) {
    if (ins) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('user', $1, 'repartidor.devolver_tramo', 'leg_charge', $2, $3, null, $4::jsonb, $5)`,
      [s.id, cobro, ins.ciudad, JSON.stringify({ monto: usd(monto), negocio: s.devuelveNegocio }), m]);
  } else {
    if (ins) await auditar(c, { actor: s.id, action: "repartidor.devolver_tramo", targetKind: "leg_charge", targetId: cobro, city: ins.ciudad, after: { monto: usd(monto) }, reason: m });
  }
  return (await c.query<{ id: string; pi: string; estado: string; ciudad: string; monto: number }>(
    `select r.id::text, c.pi, r.status as estado, r.city_id as ciudad, r.amount_cents as monto from leg_charge_refunds r join leg_charges c on c.id = r.charge_id where r.idem_key = $1 and r.charge_id = $2::bigint`, [idem, cobro])).rows[0] ?? null;
}

/* 10 dic (W2) · La devolución que pide el negocio que pagó, al cancelar SU Envío que nadie tomó (lib/envios-cancelar.ts › cancelarEnvioConDevolucion), DENTRO de
   su transacción y después de cancelar el tramo: todo lo que falta por devolver de ese cobro, por intencionDevolucionTramo (las mismas reglas, el mismo tope,
   la misma segunda firma y la misma llave). Quien llama la manda a Stripe después de su commit (ejecutarDevolucionTramo). */
export async function devolucionDelNegocio(c: PoolClient, quien: { userId: string; negocio: string }, cobro: string, motivo: string, idem: string, tramos: readonly string[]): Promise<{ id: string; pi: string; estado: string; ciudad: string; monto: number } | No | null> {
  const m = sinControl(String(motivo ?? "").replace(/\s+/g, " ").trim()); // 11 dic (QA6) · sin caracteres de control (guardián dineroEntradaEstricta)
  const T = (Array.isArray(tramos) ? tramos : []).map(String);
  if (m.length < 3 || m.length > 200 || !ID.test(String(cobro)) || !/^[A-Za-z0-9_-]{3,120}$/.test(String(idem)) || !T.length || !T.every((x) => ID.test(x))) return no("No se pudo devolver.", "It could not be refunded.");
  return intencionDevolucionTramo(c, { devuelveNegocio: String(quien.negocio), id: String(quien.userId), tramos: T }, String(cobro), "resto", m, String(idem));
}

/* Devolver al cliente (todo o parte) de un cobro de tramo: desde la plataforma (es un cargo separado), con su intención y su llave antes de Stripe (la
   llave de la fila, dev-<llave>, es la que va a Stripe: sin «:», como los ids que arma el simulador). Al
   repartidor no se le quita nada (To'Latino absorbe; un reclamo al repartidor es reclamarAlRepartidor, aparte). Solo el equipo con «Transacciones ›
   aprobar», con motivo y auditoría.
   5 dic (9w-12d; revisión de Opus a 9w-9b) · La ciudad del rol y «lo suyo» los mira la función POR SÍ MISMA (antes solo la acción repDevolver): con el
   cobro bloqueado (for update), el cobro tiene que ser de una ciudad del rol, y quien devuelve no puede ser quien pidió el viaje o quien lo lleva
   (esSuPersona) ni del negocio del viaje (esSuNegocio). Cualquier otra entrada que la llame queda igual de cubierta. Al revés: alreves9w12d. */
export async function devolverTramo(s: Staff, cobro: string, centavos: number, motivo: string, llave: string, visto?: number): Promise<{ ok: true; porAprobar?: boolean } | No> {
  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para devolver dinero.", "You do not have permission to refund money.");
  const m = sinControl(String(motivo ?? "").replace(/\s+/g, " ").trim()); // 11 dic (QA6) · sin caracteres de control (guardián dineroEntradaEstricta)
  if (m.length < 3 || m.length > 200) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");
  if (!ID.test(cobro) || !Number.isInteger(centavos) || centavos < 1 || !/^[A-Za-z0-9_-]{3,120}$/.test(llave)) return no("Revisa el monto.", "Check the amount.");
  let d: { id: string; pi: string; estado: string; ciudad: string; monto: number } | No;
  try {
    d = await tx(async (c) => {
      const x = await intencionDevolucionTramo(c, s, cobro, centavos, m, `dev-${llave}`, visto);
      return x ?? no("Ese cobro ya no tiene nada que devolver.", "That charge has nothing left to refund.");
    });
  } catch (e) {
    const t = String((e as Error)?.message);
    return { ok: false, msg: /devolucion_en_disputa/.test(t) ? EN_DISPUTA : /devolucion_del_banco/.test(t) ? DEL_BANCO : /más de lo cobrado/.test(t) ? { es: "No se puede devolver más de lo cobrado.", en: "You cannot refund more than was charged." }
      : /no está cobrado/.test(t) ? { es: "Ese cobro ya no tiene nada que devolver.", en: "That charge has nothing left to refund." } : enPalabras(e) };
  }
  if ("ok" in d) return d;
  if (d.estado === "done") return { ok: true };
  // 9w-12r1 · Pasa del umbral sin segunda firma: no sale; espera a otra persona del equipo (la misma llave otra vez dice lo mismo, sin otro aviso).
  if (d.estado === "awaiting") { await avisarDevolucionPorAprobar(s.id, d.ciudad, d.monto).catch(() => undefined); return { ok: true, porAprobar: true }; }
  if (d.estado === "rejected") return no("Esa devolución ya se pidió y otra persona del equipo la rechazó: no salió.", "That refund was already requested and another team member rejected it: it did not go out.");
  const e = await ejecutarDevolucionTramo(d.id);
  if (e === "done") return { ok: true };
  if (e === "awaiting") return { ok: true, porAprobar: true };
  return e === "pending" ? no("La devolución va en camino. Si Stripe no contesta, la volvemos a intentar solos.", "The refund is on its way. If Stripe does not answer, we will try again on our own.")
    : { ...no("Stripe no aceptó la devolución. El equipo de dinero ya lo sabe.", "Stripe did not accept the refund. The money team already knows."), otra: true };
}

/* La devolución de un tramo como intención (9t7, como refunds): que se manda (sent_at) y su dato buscable (gateway_ref) ANTES de la pasarela, en una
   sentencia; la llave de la fila mientras Stripe la recuerda (HORAS_LLAVE_STRIPE). done: salió (ahora o antes); pending: en camino (sin respuesta, o
   pasada la llave: alerta refund_stuck y la consulta por su dato, resolverDevolucionTramo; «Resolver a mano» desde su alerta, 9w-12); failed:
   Stripe dijo que no (alerta). Una resuelta a mano nunca se vuelve a mandar. Lo llaman devolverTramo y el barrido. */
type Dv = { id: string; st: "pending" | "done" | "failed" | "awaiting" | "rejected"; mano: boolean; amt: number; idem: string; kn: number; pi: string; vieja: boolean; n: number; city: string; tramo: string; gref: string | null };
const leerDv = async (id: string) => (await db().query<Dv>(
  `select r.id::text, r.status as st, r.manual_at is not null as mano, r.amount_cents as amt, r.idem_key as idem, r.key_n as kn, c.pi, r.attempts as n, r.city_id as city, c.leg_id::text as tramo, r.gateway_ref as gref,
          coalesce(r.key_from, r.created_at) <= now() - make_interval(hours => $2::int) as vieja
     from leg_charge_refunds r join leg_charges c on c.id = r.charge_id where r.id = $1::bigint`, [id, (await import("./cobros")).HORAS_LLAVE_STRIPE])).rows[0];
/* 9w-12r1 · Una por aprobar (o rechazada) no se manda: se contesta su estado. */
export async function ejecutarDevolucionTramo(id: string): Promise<"done" | "pending" | "failed" | "awaiting" | "rejected"> {
  const r = ID.test(id) ? await leerDv(id) : undefined;
  if (!r) return "failed";
  if (r.st !== "pending") return r.st;
  if (r.mano) return "pending";
  const A = await import("./dinero-alertas");
  if (r.vieja) {
    await A.alertar("refund_stuck", `leg_charge_refunds:${r.id}`, { monto: r.amt, ciudad: r.city, detalle: {
      es: `La devolución ${r.id} de un envío (tramo ${r.tramo}) lleva más de un día sin cerrarse. Ya no se manda con su llave: el servidor le pregunta a Stripe por su dato y la cierra con lo que diga; si Stripe no la tiene, la manda con otra llave. «Resolver a mano» si se hizo fuera de Stripe.`,
      en: `Delivery refund ${r.id} (leg ${r.tramo}) has been open for more than a day. It is no longer sent with its key: the server asks Stripe for its reference and closes it with the answer; if Stripe does not have it, it is sent with a new key. «Resolve manually» if it was done outside Stripe.` } }).catch(() => undefined);
    // 9w-12 · La consulta por su dato (tl_intencion), una vez cada CADA_MIN.
    return (await resolverDevolucionTramo(r.id, { origen: "barrido" })).st;
  }
  // S-98 · Si el banco abrió una disputa (o ya devolvió el cobro) antes de mandarla, no se manda: queda fallida y el equipo de dinero lo sabe.
  if ((await db().query(`select 1 from leg_charge_refunds r join leg_charges c on c.id = r.charge_id where r.id = $1::bigint and r.sent_at is null and (tramo_en_disputa(c.id)
      or (tramo_al_banco(c.id) > 0 and (select sum(x.amount_cents) from leg_charge_refunds x where x.charge_id = c.id and x.status not in ('failed', 'rejected')) > c.amount_cents - tramo_al_banco(c.id)))`, [r.id])).rowCount) return fallarDevolucionTramo(r, "charge_disputed", true);
  const m = (await db().query<{ gref: string | null }>(`update leg_charge_refunds set gateway_ref = case when sent_at is null then 'leg_charge_refunds:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()), last_sent_at = greatest(last_sent_at, now()) where id = $1::bigint and status = 'pending' and manual_at is null returning gateway_ref as gref`, [r.id])).rows[0];
  if (!m) return ((await leerDv(r.id))?.st ?? "failed");
  const { llaveDe } = await import("./cobros");
  // Un cargo de la plataforma (cargos y transferencias separados): sin transferencia ni comisión que revertir; al repartidor no se le quita nada.
  const g = await pasarela.devolver(r.pi, r.amt, llaveDe(r.idem, r.kn), { plataforma: true, ...(m.gref ? { meta: { tl_intencion: m.gref } } : {}) }).catch(() => ({ ok: false as const, id: undefined, codigo: "error" }));
  if (g.ok && g.id) return (await cerrarDevolucionTramo(r, g.id)) ? "done" : ((await leerDv(r.id))?.st ?? "pending");
  const codigo = String(g.codigo ?? "error").slice(0, 60);
  if (SIN_RESPUESTA.has(codigo) || g.ok) {
    await db().query(`update leg_charge_refunds set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending' and manual_at is null`, [r.id, codigo]);
    if (r.n + 1 >= 5) await A.alertar("refund_stuck", `leg_charge_refunds:${r.id}`, { monto: r.amt, ciudad: r.city, detalle: {
      es: `La devolución ${r.id} de un envío no sale (${codigo}). El barrido la sigue intentando con la misma llave.`, en: `Delivery refund ${r.id} is not going through (${codigo}). The sweep keeps trying with the same key.` } }).catch(() => undefined);
    return "pending";
  }
  return fallarDevolucionTramo(r, codigo);
}
/* Stripe dijo que no (al mandarla, o la consulta la halló fallida): fallida, con su alerta (una vez). */
async function fallarDevolucionTramo(r: Dv, codigo: string, sinMandar = false): Promise<"done" | "pending" | "failed" | "awaiting" | "rejected"> {
  const f = await db().query(`update leg_charge_refunds set status = 'failed', attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending' and manual_at is null and (not $3::boolean or sent_at is null)`, [r.id, codigo, sinMandar]); // lo que otro ya mandó no se da por fallido
  if (f.rowCount) await (await import("./dinero-alertas")).alertar("refund_failed", `leg_charge_refunds:${r.id}`, { monto: r.amt, ciudad: r.city, detalle: {
    es: codigo === "charge_disputed" ? `La devolución ${r.id} de un envío (tramo ${r.tramo}) no se mandó: el banco tiene, o ya resolvió, una disputa de ese cobro. Cuando la cierre, mira si todavía falta algo.` : `Stripe no aceptó la devolución ${r.id} de un envío (tramo ${r.tramo}): ${codigo}. Revísala en Stripe y con quien pagó.`,
    en: codigo === "charge_disputed" ? `Delivery refund ${r.id} (leg ${r.tramo}) was not sent: the bank has, or already closed, a dispute on that charge. Once it closes, check whether anything is still due.` : `Stripe did not accept delivery refund ${r.id} (leg ${r.tramo}): ${codigo}. Check it in Stripe and with the payer.` } }).catch(() => undefined);
  return f.rowCount ? "failed" : ((await leerDv(r.id))?.st ?? "pending");
}

/* El «sí» de la pasarela: UNA vez, en una transacción, la devolución hecha (la base suma lo devuelto al cobro) y su auditoría. */
async function cerrarDevolucionTramo(r: Dv, refund: string): Promise<boolean> {
  const ok = await tx(async (c) => {
    const u = await c.query(`update leg_charge_refunds set status = 'done', stripe_refund_id = $2, last_error = null where id = $1::bigint and status = 'pending' and manual_at is null`, [r.id, refund]);
    if (!u.rowCount) return false;
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'repartidor.devolucion_hecha', 'leg_charge', $1, $2, $3::jsonb)`,
      [r.tramo, r.city, JSON.stringify({ devolucion: r.id, monto: usd(r.amt), refund, intencion: `leg_charge_refunds:${r.id}` })]);
    return true;
  });
  if (ok) await (await import("./dinero-alertas")).cerrarAlertaSola("refund_stuck", `leg_charge_refunds:${r.id}`, { es: `Cerrada sola: salió (${refund}).`, en: `Closed by itself: it went out (${refund}).` }).catch(() => undefined);
  return ok;
}

/* ════════════════════ 9w-12r1 · La segunda firma de una devolución grande (0310) ════════════════════
   LAUNCH «Devolución de tramo grande sin tope con segunda firma (9w-12p2)». Lo devuelto por el equipo de un mismo envío sin segunda firma no pasa de
   Configuración › Repartidor › reparto_devolucion_firma_cents: lo que pasa nace «por aprobar» (lo decide la base al insertarla) y no se manda a Stripe hasta
   que OTRA persona del equipo la apruebe; si la rechaza (con nota), no sale. El patrón es el de los ajustes por aprobar (0292 · decidirAjuste): el pedido
   bloqueado, una vez, con nota y auditoría (repartidor.devolucion_firma); la base vuelve a exigir quién puede firmar (devolucion_firma_puede: del equipo
   activo, ni quien la pidió ni nadie del envío ni de su negocio). La cola: Super Admin › Transacciones › Devoluciones por aprobar (admin-devoluciones.ts).
   Guardián devolucionGrandeSegundaFirma. */
export async function avisarDevolucionPorAprobar(pidio: string, ciudad: string, centavos: number): Promise<void> {
  try {
    const ids = (await db().query<{ id: string }>(
      `select m.user_id::text as id from staff_members m where m.status = 'active' and m.role in ('admin', 'finanzas') and m.user_id <> $1::uuid
          and (cardinality(coalesce(m.cities, '{}'::text[])) = 0 or $2::text = any(m.cities))`, [pidio, ciudad])).rows.map((x) => x.id);
    if (ids.length) await (await import("./avisos")).avisarMuchos(ids, "din_aviso",
      { es: { que: "una devolución por aprobar", detalle: `Una devolución de ${usd(centavos)} de un envío pasa lo que se devuelve sin segunda firma: la aprueba otra persona del equipo.` },
        en: { que: "a refund to approve", detalle: `A ${usd(centavos)} delivery refund is over what can be refunded without a second signature: another team member approves it.` } },
      { href: "/admin/transacciones/devoluciones" });
  } catch (e) { console.error(`[devolucion] el aviso de la devolución por aprobar no salió: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}

export async function decidirDevolucionFirma(s: Staff, id: string, aprobar: boolean, nota: string): Promise<{ ok: true; st: string } | No> {
  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para devolver dinero.", "You do not have permission to refund money.");
  const m = sinControl(String(nota ?? "").replace(/\s+/g, " ").trim()); // 11 dic (QA6) · sin caracteres de control (guardián dineroEntradaEstricta)
  if (m.length < 3 || m.length > 300) return no("Escribe la nota (de 3 a 300 letras).", "Write the note (3 to 300 characters).");
  if (!ID.test(String(id))) return no("Esa devolución ya no está.", "That refund is no longer there.");
  let r: "ok" | "decidida" | "propia" | "ciudad" | "negocio";
  try {
    r = await tx(async (c) => {
      const d = (await c.query<{ st: string; ciudad: string; monto: number; cobro: string; tramo: string | null; pidio: string | null; pide: string | null; usuario: string | null; cobra: string | null; paga: string | null; negocio: string | null; negocioRep: string | null }>(
        `select r.status as st, r.city_id as ciudad, r.amount_cents as monto, r.charge_id::text as cobro, c.leg_id::text as tramo, r.created_by::text as pidio, sh.requested_by::text as pide,
                dr.user_id::text as usuario, c.driver_user::text as cobra, c.payer_user::text as paga, sh.business_id as negocio, dr.business_id as "negocioRep"
           from leg_charge_refunds r join leg_charges c on c.id = r.charge_id left join delivery_legs l on l.id = c.leg_id left join shipments sh on sh.operation_id = l.operation_id
           left join delivery_drivers dr on dr.id = l.driver_id and (dr.business_id is not null or dr.kind = 'independent') where r.id = $1::bigint for update of r`, [id])).rows[0];
      if (!d || (s.cities.length && !s.cities.includes(d.ciudad))) return "ciudad" as const;
      if (d.st !== "awaiting") return "decidida" as const;
      if (await esSuPersona(c, s.id, d.pidio, d.pide, d.usuario, d.cobra, d.paga)) return "propia" as const;
      // (Revisión de Sonnet de 9ffce28e) Ni el negocio del envío ni el del repartidor que lo lleva (la base lo vuelve a exigir: devolucion_firma_puede).
      if (await esSuNegocio(c, s.id, d.negocio, d.negocioRep)) return "negocio" as const;
      await c.query(`update leg_charge_refunds set status = $2, second_by = $3::uuid, second_note = $4 where id = $1::bigint and status = 'awaiting'`, [id, aprobar ? "pending" : "rejected", s.id, m]);
      await auditar(c, { actor: s.id, action: "repartidor.devolucion_firma", targetKind: "leg_charge", targetId: d.cobro, city: d.ciudad,
        before: { estado: "por aprobar", pidio: d.pidio }, after: { devolucion: id, decision: aprobar ? "aprobada" : "rechazada", monto: usd(d.monto), tramo: d.tramo }, reason: m });
      return "ok" as const;
    });
  } catch (e) {
    if (/leg_charge_refunds_firma/.test(String((e as Error)?.message))) return no("Esa devolución la aprueba otra persona del equipo (ni quien la pidió ni alguien del envío).", "Another team member approves that refund (not whoever requested it nor anyone on the delivery).");
    return { ok: false, msg: enPalabras(e) };
  }
  if (r === "ciudad") return no("Esa devolución ya no está.", "That refund is no longer there.");
  if (r === "propia") return no("Esa devolución la pediste tú, o es de un envío de tu cuenta: la aprueba otra persona del equipo.", "You requested that refund, or it belongs to a delivery of your account: another team member approves it.");
  if (r === "negocio") return no("Ese envío es de un negocio tuyo: lo decide otra persona del equipo.", "That delivery belongs to a business of yours: another team member decides it.");
  if (r === "decidida") {
    const st = (await db().query<{ st: string }>(`select status as st from leg_charge_refunds where id = $1::bigint`, [id])).rows[0]?.st;
    return no(st === "rejected" ? "Esa devolución ya la rechazó otra persona del equipo." : "Esa devolución ya la decidió otra persona del equipo.", st === "rejected" ? "Another team member already rejected that refund." : "Another team member already decided that refund.");
  }
  // Aprobada: a Stripe ahora, con su llave (la que no contesta la termina el barrido; la que Stripe rechaza deja su alerta).
  return { ok: true, st: aprobar ? await ejecutarDevolucionTramo(id).catch(() => "pending" as const) : "rejected" };
}

/* ════════════════════ El saldo y los movimientos ════════════════════ */
/* 9w-9 · El saldo y el libro de una persona solo los ve el equipo de SU ciudad (sin ciudades en el rol: todas). La ciudad de la persona es la de su perfil
   de repartidor o la de su cuenta de pagos. */
async function esDeSuCiudad(s: Staff, userId: string): Promise<boolean> {
  const C = s.cities ?? [];
  if (!C.length) return true;
  return ((await qAcceso({ equipo: s.id }, `select 1 from driver_profiles where user_id = $1::uuid and city_id = any($2::text[]) union all select 1 from driver_stripe_accounts where user_id = $1::uuid and city_id = any($2::text[])`, [userId, C])).rowCount ?? 0) > 0;
}
export type Saldo = { saldo: number; disponible: number; retenido: number; cuenta: { estado: string; pagos: boolean; instante: boolean; banco: string | null; pausada: boolean } | null; /* S-114 · hasta cuándo revisa el equipo sus pagos, y lo que ya se apartó en pagos que esperan salir */ revision: string | null; espera: number };
async function saldoDe(userId: string, quien: Acceso): Promise<Saldo> {
  const r = (await qAcceso<{ saldo: string; disp: string; ret: string; estado: string | null; pagos: boolean | null; instante: boolean | null; banco: string | null; pausada: boolean | null; revision: string | null; espera: string }>(quien, 
    `select driver_saldo($1::uuid)::text as saldo, driver_disponible($1::uuid)::text as disp, driver_retenido($1::uuid)::text as ret,
            a.status as estado, a.payouts_enabled as pagos, a.instant_enabled as instante, a.bank_last4 as banco, a.payouts_paused as pausada,
            (select to_char(min(h.review_by) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from driver_pay_holds h where h.user_id = $1::uuid and h.released_at is null) as revision,
            (select coalesce(sum(p.amount_cents), 0)::text from driver_payouts p where p.user_id = $1::uuid and p.status = 'created') as espera
       from (select 1) x left join driver_stripe_accounts a on a.user_id = $1::uuid`, [userId])).rows[0]!;
  return { saldo: Number(r.saldo), disponible: Number(r.disp), retenido: Number(r.ret), revision: r.revision, espera: Number(r.espera),
    cuenta: r.estado ? { estado: r.estado, pagos: !!r.pagos, instante: !!r.instante, banco: r.banco, pausada: !!r.pausada } : null };
}
/* El de la persona misma: `yo` es el id de la sesión y solo ve el suyo (ver el de otro = null). */
export async function miSaldo(yo: string, de: string = yo): Promise<Saldo | null> {
  if (!UUID.test(yo) || yo !== de) return null;
  return saldoDe(yo, { usuario: yo });
}
/* El del equipo (Super Admin › Pagos a repartidores, 9w-9): con «Transacciones › ver». */
export async function saldoRepartidor(s: Staff, userId: string): Promise<Saldo | null> {
  if (!s.puede("tx", "ver") || !UUID.test(userId) || !(await esDeSuCiudad(s, userId))) return null;
  // Seguridad · S-07 · De un fijo sin alta de independiente, el 360° no muestra saldo ni cuenta de pagos: no los tiene.
  if (await soloFijo(userId)) return null;
  return saldoDe(userId, { equipo: s.id });
}

export type Movimiento = { id: string; clase: string; monto: number; tramo: string | null; pago: string | null; nota: string | null; at: string };
/* Los movimientos del libro, de lo más nuevo a lo más viejo, por cursor (created_at, id). Solo los suyos (o el equipo con «Transacciones › ver»). */
export async function movimientos(quien: { yo: string } | { staff: Staff }, userId: string, cursor: string | null = null, tope = 30): Promise<{ filas: Movimiento[]; siguiente: string | null } | null> {
  if (!UUID.test(userId)) return null;
  if ("yo" in quien ? quien.yo !== userId : !quien.staff.puede("tx", "ver")) return null;
  if (!("yo" in quien) && !(await esDeSuCiudad(quien.staff, userId))) return null;
  const n = Math.min(Math.max(1, Math.floor(tope)), 100);
  const c = cursor && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z\|[0-9]{1,18}$/.test(cursor) ? cursor.split("|") : null;
  // La nota del equipo solo la ve el equipo: una consulta fija por cada quien (nunca el texto armado).
  const V = [userId, c?.[0] ?? null, c?.[1] ?? null, n + 1];
  const r = ("yo" in quien
    ? await db().query<Movimiento & { k: string }>(
      `select l.id::text, l.kind as clase, l.amount_cents as monto, l.leg_id::text as tramo, l.payout_id::text as pago, null::text as nota, ${ISO("l.created_at")} as at,
              to_char(l.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || l.id as k
         from driver_ledger l where l.user_id = $1::uuid and ($2::timestamptz is null or (l.created_at, l.id) < ($2::timestamptz, $3::bigint))
        order by l.created_at desc, l.id desc limit $4`, V)
    : await db().query<Movimiento & { k: string }>(
      `select l.id::text, l.kind as clase, l.amount_cents as monto, l.leg_id::text as tramo, l.payout_id::text as pago, l.note as nota, ${ISO("l.created_at")} as at,
              to_char(l.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || l.id as k
         from driver_ledger l where l.user_id = $1::uuid and ($2::timestamptz is null or (l.created_at, l.id) < ($2::timestamptz, $3::bigint))
        order by l.created_at desc, l.id desc limit $4`, V)).rows;
  const filas = r.slice(0, n).map(({ k: _k, ...x }) => x);
  return { filas, siguiente: r.length > n ? r[n - 1]!.k : null };
}

/* ════════════════════ Ajustes y reclamos (el equipo) ════════════════════ */
/* Un ajuste (+ o −) o un reclamo (−, de un tramo) en el libro: «Transacciones › aprobar», con nota (3 a 300) y auditoría en la misma transacción. Nunca deja
   el saldo bajo cero (la base lo impide): lo que no alcance se gestiona fuera, con nota. Idempotente por `llave`.
   9w-12i3 (B9 de la revisión de seguridad) · Los ajustes POSITIVOS de una misma persona del equipo tienen tope en 24 horas (Configuración ›
   reparto_ajuste_dia_cents). Se cuenta con el candado de esa persona tomado (el mismo que toma la base: dos ajustes a la vez no pasan el tope) y lo que lo
   pasa NO entra al libro: queda como pedido (driver_adjust_requests) que aprueba OTRA persona del equipo (aprobarAjuste), con su aviso al equipo de dinero.
   La base lo impone igual (0292 › driver_ledger_ajuste_tope). Guardián ajusteConSegundaFirma. */
export const LLAVE_AJUSTE_EQUIPO = (persona: string) => `ajuste-equipo:${persona}`;
/* Seguridad · S-65 */
async function cambioLibro(c: PoolClient, x: { repartidor: string; clase: "adjustment" | "clawback"; centavos: number; llave: string; tramo?: string | number | null; visto?: number }, nota: string): Promise<No["msg"] | null> {
  if (x.visto === undefined) return null;
  const t = (await c.query<{ mia: boolean; igual: boolean; saldo: string }>(
    `select exists (select 1 from driver_ledger l where l.idempotency_key = $6) as mia, driver_saldo($1::uuid) as saldo,
            exists (select 1 from driver_ledger l where l.user_id = $1::uuid and l.kind = $2 and l.amount_cents = $3 and l.leg_id is not distinct from $4::bigint and l.note = $5 and l.created_at > now() - interval '10 minutes')
            or ($2 = 'adjustment' and exists (select 1 from driver_adjust_requests r where r.user_id = $1::uuid and r.amount_cents = $3 and r.note = $5 and r.created_at > now() - interval '10 minutes')) as igual`,
    [x.repartidor, x.clase, x.centavos, x.tramo == null ? null : String(x.tramo), nota, `equipo:${x.llave}`])).rows[0]!;
  if (t.mia) return null;
  if (t.igual) return { es: `Ya hay uno igual de ${usd(x.centavos)}, con la misma nota, hecho hace un momento. Si de verdad es otro, escribe una nota distinta.`, en: `There is already an identical one for ${usd(x.centavos)}, with the same note, made a moment ago. If it really is another one, write a different note.` };
  return Number(t.saldo) === x.visto ? null : { es: `El saldo cambió: ahora es ${usd(Number(t.saldo))}. Revisa el libro antes de anotar otro.`, en: `The balance changed: it is now ${usd(Number(t.saldo))}. Review the ledger before adding another.` };
}
export async function asientoDelEquipo(s: Staff, x: { repartidor: string; clase: "adjustment" | "clawback"; centavos: number; nota: string; llave: string; tramo?: string | number | null; visto?: number }): Promise<{ ok: true; porAprobar?: boolean; ya?: "pending" | "approved" } | No> {
  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para mover el saldo de un repartidor.", "You do not have permission to change a driver's balance.");
  const m = sinControl(String(x.nota ?? "").replace(/\s+/g, " ").trim()); // 11 dic (QA6) · sin caracteres de control (guardián dineroEntradaEstricta)
  if (m.length < 3 || m.length > 300) return no("Escribe la nota (de 3 a 300 letras).", "Write the note (3 to 300 characters).");
  if (!UUID.test(x.repartidor) || !Number.isInteger(x.centavos) || x.centavos === 0 || Math.abs(x.centavos) > 100000 || !/^[A-Za-z0-9:_-]{3,120}$/.test(x.llave)) return no("Revisa el monto.", "Check the amount.");
  if (x.clase === "clawback" && (x.centavos > 0 || x.tramo == null || !ID.test(String(x.tramo)))) return no("Un reclamo es un monto negativo de un tramo.", "A clawback is a negative amount from a leg.");
  // 5 dic (revisión de 9w-9b) · Antes de escribir: solo un repartidor de las ciudades de su rol (el saldo de otra ciudad ni se ve: saldoRepartidor), nunca su
  // propia persona, y un reclamo solo de un tramo que ESA persona cobró y hasta lo que ganó en él menos lo ya reclamado (con un candado del tramo: dos
  // reclamos a la vez no suman de más). Un reintento con la misma llave sigue siendo el mismo asiento (on conflict) y no vuelve a contar. «reclamado» es lo
  // reclamado de ESE tramo (los asientos clawback, en positivo), no un saldo: el saldo sigue saliendo de la base (guardián saldoEsElLibro).
  if (!(await esDeSuCiudad(s, x.repartidor))) return no("Ese repartidor no es de una ciudad tuya.", "That driver isn't in one of your cities.");
  const suya = x.llave.replace(/^adm-/, ""), clase = x.clase === "clawback" ? "reclamo_rep" as const : "ajuste_rep" as const; // Seguridad · S-65 · la acción le pone «adm-» delante
  try {
    const r = await tx(async (c) => {
      if (await esSuPersona(c, s.id, x.repartidor)) return "suyo" as const;
      // Seguridad · S-65
      if (x.visto !== undefined) await c.query(`select pg_advisory_xact_lock(hashtext('asiento-equipo:' || $1::text))`, [x.repartidor]);
      if (!(await hayAcceso(c))) await ponerAcceso(c, { equipo: s.id }); // Seguridad · S-65 · la llave tiene RLS
      { const cb = await llaveCambiada(c, s.id, suya, clase, x.repartidor); if (cb) return { cambio: cb }; }
      if (x.clase === "clawback") {
        await c.query(`select pg_advisory_xact_lock(hashtext('reclamo:' || $1::text))`, [String(x.tramo)]);
        const t = (await c.query<{ ganado: number; reclamado: number; repetido: boolean }>(
          `select coalesce((select sum(g.driver_cents) from leg_charges g where g.leg_id = $1::bigint and g.driver_user = $2::uuid and g.status in ('captured', 'partially_refunded', 'refunded')), 0)::int as ganado,
                  coalesce((select sum(l.amount_cents * -1) from driver_ledger l where l.leg_id = $1::bigint and l.user_id = $2::uuid and l.kind = 'clawback'), 0)::int as reclamado,
                  exists (select 1 from driver_ledger l where l.idempotency_key = $3) as repetido`, [String(x.tramo), x.repartidor, `equipo:${x.llave}`])).rows[0]!;
        if (!t.repetido && t.ganado <= 0) return "tramo" as const;
        if (!t.repetido && -x.centavos > t.ganado - t.reclamado) return { tope: Math.max(0, t.ganado - t.reclamado) };
      }
      if (x.clase === "clawback" || x.centavos < 0) { const k = await cambioLibro(c, x, m); if (k) return { cambio: k }; }
      if (x.clase === "adjustment" && x.centavos > 0) {
        await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [LLAVE_AJUSTE_EQUIPO(s.id)]);
        // 9w-12j3 (LAUNCH «Repetir la llave de un pedido de ajuste ya cerrado») · Repetir la llave de un pedido dice lo que de verdad pasó con él: por
        // aprobar, aprobado (ya está en el libro), rechazado o vencido (un pendiente que pasó su plazo cuenta como vencido aunque el barrido no haya pasado).
        // 9w-12k1 (LAUNCH «Repetir la llave de un ajuste responde el estado del pedido») · …y SOLO si es el mismo pedido: el mismo repartidor, el mismo monto y
        // la misma persona que lo pidió. Si la llave es de otro pedido no se dice su estado (sería el de otro ajuste) ni se escribe nada.
        const t = (await c.query<{ usado: number; tope: number; repetido: boolean; pedido: "pending" | "approved" | "rejected" | "expired" | null; mismo: boolean | null }>(
          `select ajuste_equipo_usado($1::uuid)::int as usado,
                  cfg_int('reparto_ajuste_dia_cents') as tope,
                  exists (select 1 from driver_ledger l where l.idempotency_key = $2) as repetido,
                  (select case when r.status = 'pending' and ajuste_vencido(r.created_at) then 'expired' else r.status end from driver_adjust_requests r where r.idempotency_key = $2) as pedido,
                  (select r.user_id = $3::uuid and r.amount_cents = $4 and r.requested_by = $1::uuid from driver_adjust_requests r where r.idempotency_key = $2) as mismo`,
          [s.id, `equipo:${x.llave}`, x.repartidor, x.centavos])).rows[0]!;
        if (t.pedido && t.mismo !== true) return "otraLlave" as const;
        if (t.pedido) return { pedido: t.pedido };
        const k = await cambioLibro(c, x, m);
        if (k) return { cambio: k };
        if (!t.repetido && t.usado + x.centavos > t.tope) {
          const p = (await c.query<{ id: string; ciudad: string }>(
            `insert into driver_adjust_requests (user_id, city_id, amount_cents, note, idempotency_key, requested_by)
             select $1::uuid, p.city_id, $2, $3, $4, $5::uuid from driver_profiles p where p.user_id = $1::uuid returning id::text, city_id as ciudad`,
            [x.repartidor, x.centavos, m, `equipo:${x.llave}`, s.id])).rows[0];
          if (!p) return "noRep" as const;
          await auditar(c, { actor: s.id, action: "repartidor.ajuste_pedido", targetKind: "user", targetId: x.repartidor, city: p.ciudad,
            after: { monto: usd(x.centavos), pedido: p.id, tope: usd(t.tope), usado: usd(t.usado) }, reason: m });
          await cerrarLlave(c, s.id, suya, clase, x.repartidor, { monto: Math.abs(x.centavos) }); // Seguridad · S-65
          return { porAprobar: true as const, nuevo: { id: p.id, ciudad: p.ciudad } };
        }
      }
      // 9w-12k1 · Una llave que ya es de un pedido por aprobar (siempre un ajuste positivo) nunca es la de un descuento ni la de un reclamo: no se escribe.
      else if ((await c.query(`select 1 from driver_adjust_requests r where r.idempotency_key = $1`, [`equipo:${x.llave}`])).rowCount) return "otraLlave" as const;
      const ins = (await c.query<{ ciudad: string }>(
        `insert into driver_ledger (user_id, city_id, kind, amount_cents, leg_id, idempotency_key, note, created_by) values ($1::uuid, null, $2, $3, $4::bigint, $5, $6, $7::uuid)
         on conflict (idempotency_key) do nothing returning city_id as ciudad`, [x.repartidor, x.clase, x.centavos, x.tramo == null ? null : String(x.tramo), `equipo:${x.llave}`, m, s.id])).rows[0];
      if (ins) await auditar(c, { actor: s.id, action: x.clase === "clawback" ? "repartidor.reclamo" : "repartidor.ajuste", targetKind: "user", targetId: x.repartidor, city: ins.ciudad,
        after: { monto: usd(x.centavos), tramo: x.tramo ?? null }, reason: m });
      // 9w-12k1 · La llave ya estaba en el libro: es el mismo asiento solo si es del mismo repartidor, clase, monto y tramo, y lo escribió quien repite. Si no,
      // esa llave es de otro asiento: no se dice «listo» (no se escribió nada de lo que se pidió).
      else if (!(await c.query(
        `select 1 from driver_ledger l where l.idempotency_key = $1 and l.user_id = $2::uuid and l.kind = $3 and l.amount_cents = $4 and l.leg_id is not distinct from $5::bigint and l.created_by = $6::uuid`,
        [`equipo:${x.llave}`, x.repartidor, x.clase, x.centavos, x.tramo == null ? null : String(x.tramo), s.id])).rowCount) return "otraLlave" as const;
      await cerrarLlave(c, s.id, suya, clase, x.repartidor, { monto: Math.abs(x.centavos) }); // Seguridad · S-65
      return "ok" as const;
    });
    if (r === "suyo") return no("Esa cuenta es tuya, o se juntó con la tuya: lo decide otra persona del equipo.", "That account is yours, or was merged with yours: another team member decides it.");
    if (r === "tramo") return no("Ese tramo no lo cobró este repartidor: elige uno suyo.", "This driver wasn't paid for that leg: choose one of theirs.");
    if (r === "noRep") return no("No encontramos esa cuenta de repartidor.", "We could not find that driver account.");
    if (r === "otraLlave") return no("Esa llave ya se usó para otro pedido: no se escribió nada. Recarga la página e inténtalo otra vez.", "That key was already used for another request: nothing was written. Reload the page and try again.");
    if (typeof r === "object" && "cambio" in r && r.cambio) return { ok: false, msg: r.cambio };
    if (typeof r === "object" && "porAprobar" in r) {
      if (r.nuevo) await avisarAjustePorAprobar(s.id, x.repartidor, r.nuevo.ciudad, x.centavos);
      return { ok: true, porAprobar: true };
    }
    if (typeof r === "object" && "pedido" in r) {
      if (r.pedido === "pending") return { ok: true, porAprobar: true, ya: "pending" };
      if (r.pedido === "approved") return { ok: true, ya: "approved" };
      if (r.pedido === "rejected") return no("Ese ajuste ya se pidió y otra persona del equipo lo rechazó: no entró al libro.", "That adjustment was already requested and another team member rejected it: it didn't go into the ledger.");
      return no("Ese ajuste ya se pidió y venció sin que nadie lo decidiera: no entró al libro. Si hace falta, pídelo otra vez con una nota nueva.", "That adjustment was already requested and expired without a decision: it didn't go into the ledger. If needed, request it again with a new note.");
    }
    if (typeof r === "object") return no(`De ese tramo se puede reclamar hasta ${usd(r.tope)} (lo que ganó menos lo ya reclamado).`, `Up to ${usd(r.tope)} can be clawed back from that leg (what they earned minus what was already clawed back).`);
  } catch (e) {
    if (/ajuste: pasa el tope del día/.test(String((e as Error)?.message))) return no("Ese ajuste pasa tu tope del día. Inténtalo otra vez: quedará para que lo apruebe otra persona del equipo.", "That adjustment is over your daily cap. Try again: it will wait for another team member to approve it.");
    return { ok: false, msg: /balance_cents|driver_balances_balance_cents_check/.test(String((e as Error)?.message)) ? { es: "Eso dejaría el saldo bajo cero. Reclama lo que alcanza y anota el resto.", en: "That would leave the balance below zero. Claim what is available and note the rest." } : enPalabras(e) };
  }
  return { ok: true };
}

/* 9w-12i3 (B9) · El aviso al equipo de dinero (Admin y Finanzas de esa ciudad), menos a quien lo pidió: hay un ajuste por aprobar. Nunca lanza. */
async function avisarAjustePorAprobar(pidio: string, repartidor: string, ciudad: string, centavos: number): Promise<void> {
  try {
    const ids = (await db().query<{ id: string }>(
      `select m.user_id::text as id from staff_members m where m.status = 'active' and m.role in ('admin', 'finanzas') and m.user_id <> $1::uuid
          and (cardinality(coalesce(m.cities, '{}'::text[])) = 0 or $2::text = any(m.cities))`, [pidio, ciudad])).rows.map((x) => x.id);
    if (ids.length) await (await import("./avisos")).avisarMuchos(ids, "din_aviso",
      { es: { que: "un ajuste al saldo por aprobar", detalle: `Un ajuste de ${usd(centavos)} pasa el tope del día de quien lo pidió: lo aprueba otra persona del equipo.` },
        en: { que: "a balance adjustment to approve", detalle: `A ${usd(centavos)} adjustment is over the daily cap of whoever requested it: another team member approves it.` } },
      { href: `/admin/transacciones/ajustes?r=${repartidor}` });
  } catch (e) { console.error(`[ajuste] el aviso del pedido no salió: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}

/* 9w-12i3 (B9) · Los ajustes por aprobar de un repartidor (Repartidor 360°): con «Transacciones › ver» y de una ciudad suya. «mio» = lo pidió quien mira
   (no lo puede aprobar). Los más nuevos primero; tope de 20 (pendientes: pocos; el resto queda en la auditoría). */
export type AjustePorAprobar = { id: string; monto: number; nota: string; quien: string | null; at: string; vence: string; mio: boolean };
export async function ajustesPorAprobar(s: Staff, userId: string): Promise<AjustePorAprobar[]> {
  if (!s.puede("tx", "ver") || !UUID.test(userId) || !(await esDeSuCiudad(s, userId))) return [];
  return (await db().query<AjustePorAprobar>(
    `select r.id::text, r.amount_cents as monto, r.note as nota, nullif(btrim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1) || '.', '')), '') as quien,
            ${ISO("r.created_at")} as at, ${ISO("r.created_at + make_interval(days => cfg_int('reparto_ajuste_vence_dias'))")} as vence, r.requested_by = $2::uuid as mio
       from driver_adjust_requests r join users u on u.id = r.requested_by
      where r.user_id = $1::uuid and r.status = 'pending' and not ajuste_vencido(r.created_at) order by r.created_at desc, r.id desc limit 20`, [userId, s.id])).rows;
}

/* 9w-12i3 (B9) · Aprobar o rechazar un ajuste por aprobar: «Transacciones › aprobar», OTRA persona del equipo (nunca quien lo pidió, ni sobre su propia
   persona), de una ciudad suya, con nota (3 a 300). Aprobar escribe el asiento (llave aprobado:<pedido>, a nombre de quien aprueba; no cuenta en su tope)
   y ata el pedido, todo en una transacción con el pedido bloqueado: dos toques a la vez dan un solo asiento. Queda en la auditoría. */
export async function decidirAjuste(s: Staff, pedido: string, aprobar: boolean, nota: string): Promise<{ ok: true } | No> {
  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para mover el saldo de un repartidor.", "You do not have permission to change a driver's balance.");
  const m = sinControl(String(nota ?? "").replace(/\s+/g, " ").trim()); // 11 dic (QA6) · sin caracteres de control (guardián dineroEntradaEstricta)
  if (m.length < 3 || m.length > 300) return no("Escribe la nota (de 3 a 300 letras).", "Write the note (3 to 300 characters).");
  if (!ID.test(String(pedido))) return no("Ese ajuste ya no está.", "That adjustment is no longer there.");
  const p0 = (await db().query<{ u: string }>(`select user_id::text as u from driver_adjust_requests where id = $1::bigint`, [pedido])).rows[0];
  if (!p0 || !(await esDeSuCiudad(s, p0.u))) return no("Ese ajuste ya no está.", "That adjustment is no longer there.");
  let estado = "";
  try {
    const r = await tx(async (c) => {
      const p = (await c.query<{ u: string; ciudad: string; monto: number; nota: string; pidio: string; estado: string; vencido: boolean }>(
        `select user_id::text as u, city_id as ciudad, amount_cents as monto, note as nota, requested_by::text as pidio, status as estado, ajuste_vencido(created_at) as vencido
           from driver_adjust_requests where id = $1::bigint for update`, [pedido])).rows[0]!;
      estado = p.estado;
      if (p.estado !== "pending") return "decidido" as const;
      if (await esSuPersona(c, s.id, p.pidio)) return "propio" as const;
      if (await esSuPersona(c, s.id, p.u)) return "suyo" as const;
      // 9w-12j3 (LAUNCH «Los ajustes de saldo por aprobar no vencen») · Pasado su plazo (reparto_ajuste_vence_dias) ya no se aprueba ni se rechaza: queda
      // vencido aquí mismo (la base no deja decidirlo: 0295 › driver_adjust_requests_antes) y no entra al libro.
      if (p.vencido) {
        await c.query(`update driver_adjust_requests set status = 'expired' where id = $1::bigint`, [pedido]);
        await auditar(c, { actor: s.id, action: "repartidor.ajuste_vencido", targetKind: "user", targetId: p.u, city: p.ciudad, after: { monto: usd(p.monto), pedido, pidio: p.pidio }, reason: "venció sin decidirse" });
        return "vencido" as const;
      }
      await c.query(`update driver_adjust_requests set status = $2, decided_by = $3::uuid, decision_note = $4 where id = $1::bigint`, [pedido, aprobar ? "approved" : "rejected", s.id, m]);
      if (aprobar) {
        const l = (await c.query<{ id: string }>(
          `insert into driver_ledger (user_id, city_id, kind, amount_cents, idempotency_key, note, created_by) values ($1::uuid, null, 'adjustment', $2, $3, $4, $5::uuid) returning id::text`,
          [p.u, p.monto, `aprobado:${pedido}`, p.nota, s.id])).rows[0]!;
        await c.query(`update driver_adjust_requests set ledger_id = $2::bigint where id = $1::bigint`, [pedido, l.id]);
      }
      await auditar(c, { actor: s.id, action: aprobar ? "repartidor.ajuste_aprobado" : "repartidor.ajuste_rechazado", targetKind: "user", targetId: p.u, city: p.ciudad,
        after: { monto: usd(p.monto), pedido, pidio: p.pidio }, reason: m });
      return "ok" as const;
    });
    // 9w-12j3 · Ya cerrado: lo que de verdad pasó con él.
    if (r === "decidido" && estado === "approved") return no("Ese ajuste ya se aprobó: está en el libro.", "That adjustment was already approved: it's in the ledger.");
    if (r === "decidido" && estado === "rejected") return no("Ese ajuste ya se rechazó: no entró al libro.", "That adjustment was already rejected: it didn't go into the ledger.");
    if ((r === "decidido" && estado === "expired") || r === "vencido") return no("Ese ajuste venció sin decidirse: no entró al libro. Si hace falta, se pide otra vez.", "That adjustment expired without a decision: it didn't go into the ledger. If needed, request it again.");
    if (r === "decidido") return no("Ese ajuste ya se decidió.", "That adjustment was already decided.");
    if (r === "propio") return no("Ese ajuste lo pediste tú: lo aprueba otra persona del equipo.", "You requested that adjustment: another team member approves it.");
    if (r === "suyo") return no("Esa cuenta es tuya, o se juntó con la tuya: lo decide otra persona del equipo.", "That account is yours, or was merged with yours: another team member decides it.");
  } catch (e) {
    if (/ajuste: el pedido venció/.test(String((e as Error)?.message))) return no("Ese ajuste venció sin decidirse: no entró al libro. Si hace falta, se pide otra vez.", "That adjustment expired without a decision: it didn't go into the ledger. If needed, request it again.");
    return { ok: false, msg: enPalabras(e) };
  }
  return { ok: true };
}

/* 9w-12j3 (LAUNCH «Los ajustes de saldo por aprobar no vencen») · El barrido: los pendientes que pasaron reparto_ajuste_vence_dias quedan vencidos (0295 ›
   ajustes_vencer, con su renglón de auditoría del sistema). Nada se borra y nada entra al libro. */
export async function vencerAjustes(): Promise<number> {
  return (await db().query<{ n: number }>(`select ajustes_vencer() as n`)).rows[0]?.n ?? 0;
}

/* Pausar (o reanudar) los pagos de un repartidor: «Transacciones › aprobar», con motivo y auditoría. Lo que ya va en camino sigue; no sale nada nuevo.
   S-114 · Reanudar también cierra la revisión de una sanción grave (es la decisión del equipo). */
export async function pausarPagos(s: Staff, userId: string, pausar: boolean, motivo: string): Promise<{ ok: true } | No> {
  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para pausar pagos.", "You do not have permission to pause payouts.");
  const m = sinControl(String(motivo ?? "").replace(/\s+/g, " ").trim()); // 11 dic (QA6) · sin caracteres de control (guardián dineroEntradaEstricta)
  if (m.length < 3 || m.length > 200) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");
  if (!UUID.test(userId)) return no("No encontramos esa cuenta.", "We could not find that account.");
  const n = await tx(async (c) => {
    await ponerAcceso(c, { equipo: s.id }); // Seguridad · S-02 · la cuenta de pagos del repartidor tiene RLS
    // 9w-9 · Su propia cuenta (o una que se juntó con la suya) la decide otra persona del equipo; y solo las ciudades de su rol.
    if (await esSuPersona(c, s.id, userId)) return "suyo" as const;
    const u = await c.query<{ ciudad: string }>(
      `update driver_stripe_accounts set payouts_paused = $2, paused_reason = case when $2 then $3 else null end, paused_by = case when $2 then $4::uuid else null end, paused_at = case when $2 then now() else null end
        where user_id = $1::uuid and payouts_paused <> $2 and (cardinality($5::text[]) = 0 or city_id = any($5::text[])) returning city_id as ciudad`, [userId, pausar, m, s.id, s.cities]);
    // La revisión, en sus ciudades y con la misma nota.
    const rv = !pausar && (await c.query(`select 1 from driver_pay_holds where user_id = $1::uuid and released_at is null and (cardinality($2::text[]) = 0 or city_id is null or city_id = any($2::text[])) limit 1`, [userId, s.cities])).rowCount ? await cerrarRevision(c, s.id, userId, m, null, s.cities) : 0;
    if (u.rowCount) await auditar(c, { actor: s.id, action: pausar ? "repartidor.pagos_pausa" : "repartidor.pagos_reanuda", targetKind: "user", targetId: userId, city: u.rows[0]!.ciudad, reason: m });
    if (rv) return "revision" as const;
    if (u.rowCount) return 1;
    // Nada cambió: decir por qué (no es de su ciudad, no tiene cuenta de pagos, o ya estaba así), no siempre «ya estaba así».
    const a = (await c.query<{ ciudad: string }>(`select city_id as ciudad from driver_stripe_accounts where user_id = $1::uuid`, [userId])).rows[0];
    if (!a) return "sinCuenta" as const;
    if (s.cities.length && !s.cities.includes(a.ciudad)) return "otraCiudad" as const;
    return 0;
  });
  if (n === "sinCuenta") return no("Ese repartidor todavía no tiene cuenta de pagos.", "That driver doesn't have a payout account yet.");
  if (n === "otraCiudad") return no("Esa cuenta no es de una ciudad tuya.", "That account isn't in one of your cities.");
  if (n === "suyo") return no("Esa cuenta es tuya, o se juntó con la tuya: lo decide otra persona del equipo.", "That account is yours, or was merged with yours: another team member decides it.");
  if (n && !pausar) await pagosSiguen(userId);
  return n ? { ok: true } : no("Esa cuenta ya estaba así.", "That account was already like that.");
}

/* S-114 · Con sus pagos en pausa o en revisión, lo que ya se apartó y nunca se mandó vuelve a su saldo (monto y cargo: lo devuelve la base), para revisarlo entero
   o anotar un reclamo. Uno que ya se mandó a Stripe no se toca: lo cierra lo que diga Stripe. Con el pago y la cuenta tomados, en el orden de mirarPago. */
const AL_SALDO = "al_saldo";
export async function pagosAlSaldo(s: Staff, userId: string, motivo: string): Promise<{ ok: true; n: number } | No> {
  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para mover el saldo de un repartidor.", "You do not have permission to change a driver's balance.");
  const m = sinControl(String(motivo ?? "").replace(/\s+/g, " ").trim());
  if (m.length < 3 || m.length > 200) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");
  if (!UUID.test(userId)) return no("No encontramos esa cuenta.", "We could not find that account.");
  if (!(await esDeSuCiudad(s, userId))) return no("Ese repartidor no es de una ciudad tuya.", "That driver isn't in one of your cities.");
  const n = await tx(async (c) => {
    await ponerAcceso(c, { equipo: s.id });
    if (await esSuPersona(c, s.id, userId)) return "suyo" as const;
    await c.query(`select 1 from users where id = $1::uuid for key share`, [userId]); // el mismo orden que un baneo: la persona y después su cuenta de pagos
    const L = (await c.query<{ id: string }>(`select id::text from driver_payouts where user_id = $1::uuid and status = 'created' and sent_at is null and transfer_id is null order by driver_payouts.id for update`, [userId])).rows.map((x) => x.id);
    await c.query(`select 1 from driver_stripe_accounts where user_id = $1::uuid for update`, [userId]);
    if (!(await c.query(`select 1 from driver_pay_holds where user_id = $1::uuid and released_at is null union all select 1 from driver_stripe_accounts where user_id = $1::uuid and payouts_paused`, [userId])).rowCount) return "activos" as const;
    const r = await c.query<{ id: string; monto: number; ciudad: string }>(
      `update driver_payouts set status = 'failed', failure_code = $2 where id = any($1::bigint[]) and status = 'created' and sent_at is null returning id::text, amount_cents as monto, city_id as ciudad`, [L, AL_SALDO]);
    for (const x of r.rows) await auditar(c, { actor: s.id, action: "repartidor.pago_al_saldo", targetKind: "user", targetId: userId, city: x.ciudad, after: { pago: x.id, monto: usd(x.monto) }, reason: m });
    return r.rowCount ?? 0;
  });
  if (n === "suyo") return no("Esa cuenta es tuya, o se juntó con la tuya: lo decide otra persona del equipo.", "That account is yours, or was merged with yours: another team member decides it.");
  if (n === "activos") return no("Sus pagos están activos: sale solo. Páusalos primero si hay algo que revisar.", "Their payouts are active: it goes out by itself. Pause them first if there is something to review.");
  return n ? { ok: true, n } : no("Ese pago ya se mandó a Stripe: lo cierra lo que diga Stripe.", "That payout was already sent to Stripe: it closes with what Stripe says.");
}

/* ════════════════════ Los pagos ════════════════════ */
/* «Cobrar ahora»: `token` es el del toque (la pantalla lo genera una vez por intento): dos toques con el mismo token son el MISMO pago. La base calcula el
   cargo y no deja pedir más de lo disponible ni más veces de las de la tarifa; aquí solo se pide y se manda. */
export async function cobrarAhora(yo: string, centavos: number, token: string, cargoVisto?: number): Promise<{ ok: true; pago: string; monto: number; cargo: number; estado: string } | No> {
  if (!UUID.test(yo) || !/^[A-Za-z0-9_-]{8,64}$/.test(token)) return no("No se pudo hacer. Intenta otra vez.", "It could not be done. Try again.");
  if (!Number.isInteger(centavos) || centavos < 1 || centavos > 1000000) return no("Revisa el monto.", "Check the amount.");
  if (cargoVisto !== undefined && (!Number.isInteger(cargoVisto) || cargoVisto < 0 || cargoVisto > 1000000)) return no("Revisa el monto.", "Check the amount.");
  // La llave del toque: la misma en el pedido y en la lectura del que ya estaba (dos toques, un pago).
  const llave = `instant:${yo}:${token}`;
  // 9w-8 · El cargo que la persona VIO solo se compara: si la base (con la tarifa de este momento) pone otro, el pago no se escribe (la transacción se
  // revierte) y se le dice que lo mire otra vez. Un reintento del mismo toque (la fila ya estaba) no se vuelve a comparar.
  const CAMBIO = new Error("cargo-cambio");
  let p: { id: string; monto: number; cargo: number; estado: string };
  try {
    p = await tx(async (c) => {
      const nuevo = (await c.query<{ id: string; monto: number; cargo: number; estado: string }>(
        `insert into driver_payouts (user_id, city_id, kind, amount_cents, stripe_account_id, idempotency_key, requested_by) values ($1::uuid, null, 'instant', $2, null, $3, $1::uuid)
         on conflict (idempotency_key) do nothing returning id::text, amount_cents as monto, fee_cents as cargo, status as estado`, [yo, centavos, llave])).rows[0];
      if (nuevo) { if (cargoVisto !== undefined && nuevo.cargo !== cargoVisto) throw CAMBIO; return nuevo; }
      return (await c.query<{ id: string; monto: number; cargo: number; estado: string }>(
        `select id::text, amount_cents as monto, fee_cents as cargo, status as estado from driver_payouts where idempotency_key = $1 and user_id = $2::uuid`, [llave, yo])).rows[0]!;
    });
  } catch (e) {
    if (e === CAMBIO) return no("El cargo cambió. Míralo otra vez antes de cobrar.", "The fee changed. Look at it again before cashing out.");
    return { ok: false, msg: enPalabras(e) };
  }
  if (p.estado === "created") await ejecutarPago(p.id);
  const e = (await db().query<{ estado: string; volvio: boolean }>(`select status as estado, fee_waived_at is not null as volvio from driver_payouts where id = $1::bigint`, [p.id])).rows[0]!;
  return { ok: true, pago: p.id, monto: p.monto, cargo: e.volvio ? 0 : p.cargo, estado: e.estado };
}

/* La semana que paga el lunes (la anterior, ISO) y si hoy es ese día, en la hora de la ciudad de la cuenta que cobra. `z`: el SQL de esa zona. */
const SEMANA_QUE_PAGA = (z: string) => `to_char((now() at time zone ${z}) - interval '7 days', 'IYYY-"W"IW')`;
const ES_DIA_DE_PAGO = (z: string) => `extract(isodow from now() at time zone ${z})::int = coalesce(cfg_int('repartidor_pago_dia'), 1)`;
export async function semanaAPagar(ciudad: string | null = null): Promise<{ semana: string; esDia: boolean }> {
  return (await db().query<{ semana: string; esDia: boolean }>(
    `select ${SEMANA_QUE_PAGA("zona_ciudad($1::text)")} as semana, ${ES_DIA_DE_PAGO("zona_ciudad($1::text)")} as "esDia"`, [ciudad])).rows[0]!;
}
/* El pago del lunes: a cada repartidor con cuenta lista, sin pausa y con algo disponible, lo disponible. Una fila por persona y semana (la base: índice
   único y la llave weekly:<persona>:<semana>): dos barridos a la vez, o el mismo dos veces, pagan una. Devuelve cuántos pagos nuevos.
   9w-12 (0278) · El MONTO lo pone la base (driver_payouts_antes), con el saldo ya tomado: aquí va 0. Antes el servidor calculaba lo disponible antes del
   candado y un «Cobrar ahora» en medio lo hacía chocar con «no sobregira» (esa persona se quedaba sin pago esa vuelta). Guardián pagoRepartidorUnaVez. */
export async function pagarSemana(o: { semana?: string; forzar?: boolean } = {}): Promise<number> {
  // Cada repartidor, en el lunes de SU ciudad. Si en ninguna lo es, no se recorren las cuentas.
  if (!o.forzar && !(await db().query<{ si: boolean }>(`select exists (select 1 from cities ci where ${ES_DIA_DE_PAGO("ci.timezone")}) as si`)).rows[0]!.si) return 0;
  const fija = o.semana && /^\d{4}-W\d{2}$/.test(o.semana) ? o.semana : null;
  const L = (await qAcceso<{ u: string; semana: string }>({ sistema: "pagos-repartidor" },
    `select a.user_id::text as u, w.semana from driver_stripe_accounts a join driver_balances b on b.user_id = a.user_id join cities ci on ci.id = a.city_id
       cross join lateral (select coalesce($1::text, ${SEMANA_QUE_PAGA("ci.timezone")}) as semana) w
      where ($2::boolean or ${ES_DIA_DE_PAGO("ci.timezone")}) and a.status = 'enabled' and a.payouts_enabled and not a.payouts_paused and b.balance_cents > 0 and repartidor_dinero_on(a.user_id)
        and not exists (select 1 from driver_pay_holds h where h.user_id = a.user_id and h.released_at is null)
        and not exists (select 1 from driver_payouts p where p.user_id = a.user_id and p.kind = 'weekly' and p.week = w.semana)
      order by a.user_id limit 5000`, [fija, !!o.forzar])).rows;
  let n = 0;
  await (await import("./barrido-uno")).cadaUno("pagoLunes", L, (x) => x.u, async (x) => {
    const r = await db().query(
      `insert into driver_payouts (user_id, city_id, kind, week, amount_cents, stripe_account_id, idempotency_key)
       values ($1::uuid, null, 'weekly', $2, 0, null, 'weekly:' || $1 || ':' || $2) on conflict do nothing`, [x.u, x.semana]);
    n += r.rowCount ?? 0;
  });
  return n;
}

/* S-114 (1383) · Lo frenado espera. Si era un «Cobrar ahora» que ya se intentó mandar y no tiene transferencia, primero se le pregunta a Stripe por su dato (la consulta
   común, cada CADA_MIN): si la tiene, se anota y el cargo no vuelve; si no la tiene, vuelve (la base pide que haya pasado una hora desde el último intento); si no contesta o
   no se cierra sola, el cargo espera y el barrido pregunta otra vez. */
async function esperarFrenado(id: string, p: Parameters<typeof pagoEnEspera>[1], freno: Parameters<typeof pagoEnEspera>[2]): Promise<void> {
  await preguntarSiSalio(id).catch(() => undefined); // sin respuesta: la base no deja volver el cargo
  return pagoEnEspera(id, p, freno);
}
async function preguntarSiSalio(id: string): Promise<void> {
  const p = (await db().query<{ acct: string; monto: number; ciudad: string }>(
    `select stripe_account_id as acct, amount_cents as monto, city_id as ciudad from driver_payouts
      where id = $1::bigint and status = 'created' and kind = 'instant' and fee_cents > 0 and fee_waived_at is null and sent_at is not null and gateway_ref is not null and transfer_id is null`, [id])).rows[0];
  if (!p) return;
  const K = await import("./consulta-pasarela");
  if (!(await K.tocaConsultar("driver_payouts", id))) return;
  const det: import("./consulta-pasarela").Detalle = { hallados: [], check: null };
  const resultado = await K.consultar({ tabla: "driver_payouts", id, monto: p.monto, ciudad: p.ciudad, negocio: null, grupo: `drvpago-${id}`, medio: "transfer", objeto: p.acct }, { origen: "barrido" }, det);
  const v = await K.veredicto("driver_payouts", id);
  if (resultado === "hecho" && v?.stripe && (await anotarTransferencia(id, v.stripe, det)))
    await tx((c) => K.auditarCierre(c, "driver_payouts", id, p.ciudad, { quedo: "transferencia_hallada", stripe: v.stripe, resultado }));
}
/* 9w-12o2 · La transferencia que Stripe tiene, con la hora en que la creó (lo que dijo esta consulta de ESA transferencia), no la de hoy. Una vez. */
async function anotarTransferencia(id: string, stripe: string, det: import("./consulta-pasarela").Detalle): Promise<boolean> {
  const creado = det.hallados.find((h) => h.id === stripe)?.creado ?? null;
  return !!(await db().query(`update driver_payouts set transfer_id = $2, stripe_transferred_at = $3::timestamptz where id = $1::bigint and status = 'created' and transfer_id is null`, [id, stripe, creado])).rowCount;
}

/* Manda un pago creado: la transferencia a la cuenta del repartidor (idem drvpay-<pago>) y el payout desde ella (idem drvpo-<pago>). Reintentar es seguro
   (las mismas llaves) mientras Stripe las recuerda: la primera vez que se manda queda en sent_at (una vez), con su dato buscable (gateway_ref =
   tl_intencion de la metadata) y, pasadas HORAS_LLAVE_STRIPE desde que la llave vale (key_from, o sent_at), ya no se vuelve a mandar con ella (podría pagar
   dos veces): alerta transfer_stuck y la consulta por su dato (resolverPago) lo cierra con lo que diga Stripe.
   9w-12 (0278) · Lo que dice Stripe, por clase (antes todo «no» dejaba el pago «creado» para siempre):
   · sin respuesta (SIN_RESPUESTA) o la pasarela en otro modo: sigue «creado», el barrido lo vuelve a mandar con la MISMA llave; a los 5 intentos, la alerta.
   · sin saldo (balance_insufficient / insufficient_funds): Stripe guarda ese «no» con la llave; pasada una hora la llave vuelve a valer (key_n + 1: otra
     llave, la base lo permite una vez por hora) y el barrido lo intenta otra vez.
   · cualquier otro «no» (cuenta cerrada, payouts no permitidos…): definitivo. El pago queda fallido: la base devuelve monto y cargo a su saldo (asiento
     payout_failed) y, si la transferencia ya salió (el dinero quedó en su cuenta Express), anota su reversión; pagoFallido avisa y la manda. */
export async function ejecutarPago(id: string): Promise<void> {
  const { HORAS_LLAVE_STRIPE, llaveDe } = await import("./cobros");
  const p = (await db().query<{ u: string; acct: string; monto: number; kind: string; tr: string | null; ciudad: string; intentos: number; kn: number; vieja: boolean }>(
    `select user_id::text as u, stripe_account_id as acct, amount_cents as monto, kind, transfer_id as tr, city_id as ciudad, attempts as intentos, key_n as kn,
            sent_at is not null and coalesce(key_from, sent_at) <= now() - make_interval(hours => $2::int) as vieja
       from driver_payouts where id = $1::bigint and status = 'created'`, [id, HORAS_LLAVE_STRIPE])).rows[0];
  if (!p) return;
  const A = await import("./dinero-alertas");
  // 9 dic (revisión de modo por cuenta) · Antes de anotar que se manda (sent_at): si queda saldo cobrado del otro lado que su cuenta sin cubrir, no se
  // manda nada y queda «creado» como estaba (nunca entra al camino de la llave vieja ni a resolverPago).
  if (!p.vieja && !p.tr && (await saldoDelOtroLado(id, p.u, p.acct))) return frenarPorModo(id, p);
  // S-114 · Uno frenado cuya llave ya pasó también espera: sin preguntarle a Stripe ni avisar cada día de que «no sale».
  if (p.vieja) { const f = await mirarPago(id, p.u, async () => null); if (f.freno) return esperarFrenado(id, p, f.freno); }
  // S-114 · Con candado y en cada intento: en pausa o en revisión no se manda. Queda creado, como estaba, y el equipo lo ve.
  const mira = p.vieja ? null : await mirarPago(id, p.u, (c) => c.query(
    `update driver_payouts set sent_at = coalesce(sent_at, now()), gateway_ref = coalesce(gateway_ref, 'driver_payouts:' || id)
      where id = $1::bigint and status = 'created' and (sent_at is null or coalesce(key_from, sent_at) > now() - make_interval(hours => $2::int))`, [id, HORAS_LLAVE_STRIPE]));
  if (mira?.freno) return esperarFrenado(id, p, mira.freno);
  const marca = mira ? mira.r : { rowCount: 0 };
  if (!marca.rowCount) {
    await A.alertarOReabrir("transfer_stuck", `driver_payouts:${id}`, { monto: p.monto, ciudad: p.ciudad, detalle: {
      es: `El pago ${id} a un repartidor lleva más de un día sin salir. Ya no se manda con su llave: el servidor le pregunta a Stripe (transferencia drvpay-${id}, payout drvpo-${id}) y lo cierra con lo que diga; si Stripe no lo tiene, lo manda con otra llave. El dinero sigue apartado de su saldo.`,
      en: `Payout ${id} to a driver has not gone out for more than a day. It is no longer sent with its key: the server asks Stripe (transfer drvpay-${id}, payout drvpo-${id}) and closes it with the answer; if Stripe does not have it, it is sent with a new key. The money stays set aside from their balance.` } }).catch(() => undefined);
    await resolverPago(id, { origen: "barrido" });
    return;
  }
  const meta = { driver_payout: id, driver_user: p.u, tl_intencion: `driver_payouts:${id}` };
  const falla = async (codigo: string) => {
    const c = codigo.slice(0, 60);
    if (!SIN_RESPUESTA.has(c) && c !== "modo" && c !== "apagado" && !SIN_SALDO.has(c)) {
      // Definitivo: fallido (la base lo devuelve al saldo y, con transferencia, anota su reversión). Una vez (solo de «creado»).
      const f = await db().query(`update driver_payouts set status = 'failed', attempts = least(attempts + 1, 50), failure_code = $2 where id = $1::bigint and status = 'created'`, [id, c]);
      if (f.rowCount) await pagoFallido(id);
      return;
    }
    // 9 dic (modo por cuenta) · La pasarela lo rechazó por «modo» (la cuenta cambió de lado después del freno): el intento y su auditoría (sistema), juntos.
    if (c === "modo") await anotarModoPasarela(id, p);
    // Sin saldo: la llave vuelve a valer una vez por hora (la base lo comprueba: driver_payouts_antes).
    else await db().query(`update driver_payouts set attempts = least(attempts + 1, 50), failure_code = $2,
                              key_n = case when $3 and coalesce(failure_code, '') = $2 and coalesce(key_from, sent_at) <= now() - interval '1 hour' then key_n + 1 else key_n end,
                              key_from = case when $3 and coalesce(failure_code, '') = $2 and coalesce(key_from, sent_at) <= now() - interval '1 hour' then now() else key_from end
                        where id = $1::bigint and status = 'created'`, [id, c, SIN_SALDO.has(c)]);
    if (p.intentos + 1 >= 5) await A.alertar("transfer_stuck", `driver_payouts:${id}`, { monto: p.monto, ciudad: p.ciudad, detalle: c === "modo" ? {
      es: `El pago ${id} a un repartidor no sale: ${MODO_PAGO.es}. Solo pasa en el sandbox; el dinero sigue apartado de su saldo.`,
      en: `Payout ${id} to a driver is not going through: ${MODO_PAGO.en}. It only happens in the sandbox; the money stays set aside from their balance.` } : {
      es: `El pago ${id} a un repartidor no sale (${c}). El barrido lo sigue intentando; el dinero sigue apartado de su saldo.`,
      en: `Payout ${id} to a driver is not going through (${c}). The sweep keeps trying; the money stays set aside from their balance.` } }).catch(() => undefined);
  };
  let tr = p.tr;
  if (!tr) {
    const t = await pasarela.transferir({ centavos: p.monto, destino: p.acct, grupo: `drvpago-${id}`, idem: llaveDe(`drvpay-${id}`, p.kn), meta });
    if (!t.ok || !t.id) return falla(t.codigo ?? "transferencia");
    // 9w-12o2 · Con la hora de Stripe (su «created»), en la misma sentencia: la conciliación cuenta ese día (la base no la deja escribir después).
    await db().query(`update driver_payouts set transfer_id = $2, stripe_transferred_at = $3::timestamptz where id = $1::bigint and transfer_id is null`, [id, t.id, t.creado ?? null]);
    tr = t.id;
  }
  // Y otra vez antes de que salga de su cuenta al banco: lo que se frenó mientras se transfería espera ahí.
  const antes = await mirarPago(id, p.u, async () => null);
  if (antes.freno) return esperarFrenado(id, p, antes.freno);
  const po = await pasarela.pagarCuentaRepartidor({ cuenta: p.acct, centavos: p.monto, instante: p.kind === "instant", idem: llaveDe(`drvpo-${id}`, p.kn), meta, ciudad: p.ciudad });
  if (!po.ok) return falla(po.codigo);
  await adoptarPayout(id, p, { id: po.id, estado: po.estado, llega: po.llega });
  await pagosSiguen(p.u); // si esperaba, su alerta se cierra
}
/* 9 dic (revisión de modo por cuenta) · Los cobros de los tramos son de la plataforma y el pago al repartidor sale de ese saldo. En el sandbox con la clave
   de prueba conviven los dos lados: un cobro simulado no puso dinero en el saldo de prueba de Stripe, ni uno de Stripe en el simulador. «Cobrar ahora»
   saca montos parciales y el saldo se mezcla, así que no se adivina qué cobros paga ESTE pago: se frena si queda CUALQUIER cobro del otro lado que su
   cuenta sin cubrir todavía por pagos de su mismo lado (driver_sin_cubrir, 0318). Del otro lado: lo ganado con cobros de ese lado (sin los devueltos enteros, que no dejaron
   dinero) menos lo que ya sacaron los pagos hacia cuentas de ese lado (monto y cargo; los que salieron o están en camino: ni los fallidos o revertidos
   ni los «creados» sin enviar, como uno frenado). Lo más seguro: en el sandbox, un saldo mezclado queda quieto hasta que se arregle. En producción el
   simulador no existe: nunca. */
async function saldoDelOtroLado(id: string, u: string, acct: string | null): Promise<boolean> {
  if (!acct || !pasarela.haySimulador()) return false;
  const r = (await db().query<{ falta: string }>(`select driver_sin_cubrir($2::uuid, $3::boolean, $1::bigint)::text as falta`, [id, u, !acct.startsWith("acct_sim_")])).rows[0];
  return Number(r?.falta ?? 0) > 0;
}
/* 9 dic (modo por cuenta) · El «no» de la pasarela por «modo»: queda «creado» con su intento y su auditoría (sistema) en una transacción. */
async function anotarModoPasarela(id: string, p: { monto: number; ciudad: string }): Promise<void> {
  await tx(async (c) => {
    const u = await c.query(`update driver_payouts set attempts = least(attempts + 1, 50), failure_code = 'modo' where id = $1::bigint and status = 'created'`, [id]);
    if (u.rowCount) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('system', null, 'repartidor.pago_frenado', 'driver_payout', $1, $2, $3::jsonb, $4)`,
      [id, p.ciudad, JSON.stringify({ monto: usd(p.monto), codigo: "modo", origen: "la pasarela" }), `No se manda: ${MODO_PAGO.es}.`]);
  });
}
const MODO_PAGO: Bi = {
  es: "el dinero de sus viajes se cobró de un lado (simulador o Stripe de prueba) y su cuenta de pagos es del otro: no se manda desde un saldo que no recibió ese dinero",
  en: "the money for their trips was charged on one side (simulator or Stripe test) and their payout account is on the other: it is not sent from a balance that never received that money",
};
/* El pago queda «creado» sin enviar (el dinero sigue apartado de su saldo), con su intento, su auditoría (sistema) y, a los 5 intentos, la alerta en palabras. */
async function frenarPorModo(id: string, p: { u: string; monto: number; ciudad: string; intentos: number }): Promise<void> {
  const ok = await tx(async (c) => {
    // Nunca anota que se manda (sent_at): queda como estaba. Uno que ya se mandó una vez (sent_at, aún sin respuesta) tampoco se reintenta aquí: lo dice su
    // auditoría; pasada la vida de su llave, el barrido le pregunta a la pasarela si llegó (resolverPago), nunca lo manda dos veces.
    const u = await c.query<{ enviado: boolean }>(`update driver_payouts set attempts = least(attempts + 1, 50), failure_code = 'modo' where id = $1::bigint and status = 'created' returning sent_at is not null as enviado`, [id]);
    if (!u.rowCount) return false;
    const enviado = u.rows[0]!.enviado;
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('system', null, 'repartidor.pago_frenado', 'driver_payout', $1, $2, $3::jsonb, $4)`,
      [id, p.ciudad, JSON.stringify({ monto: usd(p.monto), codigo: "modo", enviado }),
       enviado ? `No se reintenta: ${MODO_PAGO.es}. Ya se había mandado una vez; pasado un día, el barrido le pregunta a la pasarela si llegó.` : `No se manda: ${MODO_PAGO.es}.`]);
    return true;
  });
  if (ok && p.intentos + 1 >= 5) await (await import("./dinero-alertas")).alertar("transfer_stuck", `driver_payouts:${id}`, { monto: p.monto, ciudad: p.ciudad, detalle: {
    es: `El pago ${id} a un repartidor no sale: ${MODO_PAGO.es}. Sigue creado y sin enviar; el dinero sigue apartado de su saldo. Pasa solo en el sandbox (con la clave de prueba de Stripe).`,
    en: `Payout ${id} to a driver is not going out: ${MODO_PAGO.en}. It stays created and unsent; the money stays set aside from their balance. It only happens in the sandbox (with the Stripe test key).` } }).catch(() => undefined);
}
/* Los «no» de Stripe que se pueden reintentar con otra llave pasada una hora (no hay saldo todavía). */
const SIN_SALDO = new Set(["balance_insufficient", "insufficient_funds"]);
/* El payout ya existe en Stripe (lo acaba de crear, o la consulta lo halló): el pago queda en camino con él, y su estado entra al libro de pagos al banco
   (0141) por el mismo camino que el webhook (la conciliación lo compara; su estado pasa al pago por trigger). Aviso a la persona, una vez. */
async function adoptarPayout(id: string, p: { u: string; acct: string; monto: number; kind: string }, po: { id: string; estado: string; llega: string | null }): Promise<boolean> {
  const banco = await tx(async (c) => {
    await ponerAcceso(c, { sistema: "pagos-repartidor" }); // Seguridad · S-02 · el pago ya decidido lee el banco de su cuenta (RLS)
    const u = await c.query<{ banco: string | null }>(`update driver_payouts d set payout_id = $2, status = 'in_transit' where d.id = $1::bigint and d.status = 'created'
                                                        returning (select a.bank_last4 from driver_stripe_accounts a where a.user_id = d.user_id) as banco`, [id, po.id]);
    await (await import("./pagos-banco")).registrarPayout(p.acct, { id: po.id, status: po.estado, amount: p.monto, arrival_date: po.llega ? Date.parse(`${po.llega}T12:00:00Z`) / 1000 : 0 }, c);
    // Lo que el libro de pagos al banco ya sabía de ese payout (un webhook que llegó antes que el pago lo conociera) pasa ahora al pago.
    if (u.rowCount) await c.query(`select driver_payout_desde_stripe($1)`, [po.id]);
    return u.rowCount ? u.rows[0]!.banco : undefined;
  });
  if (banco !== undefined) await (await import("./avisos")).avisar(p.u, "drv_pago_enviado", { monto: usd(p.monto), banco: banco ?? "····", llega: p.kind === "instant" ? "minutos" : "1 a 2 días hábiles", llega_en: p.kind === "instant" ? "in minutes" : "in 1 to 2 business days" },
    { href: "/repartidor?t=ganancias", unaVez: `drv-po:${id}` }).catch(() => undefined);
  return banco !== undefined;
}

/* ════════════════════ 9w-12 · La consulta a Stripe por su dato (9t7) ════════════════════
   Pasada la llave (HORAS_LLAVE_STRIPE) nada del dinero del repartidor se vuelve a mandar con ella: se le PREGUNTA a Stripe por el dato propio que se mandó
   (metadata tl_intencion = '<tabla>:<id>'), una vez cada CADA_MIN por intención (el barrido) o cuando el equipo lo pide («Preguntar a Stripe ahora»), y se
   cierra con esa verdad (consulta-pasarela › consultar / veredicto: la consulta queda anotada en gateway_checks). «No llegó» solo pasado el margen
   (MARGEN_NO_LLEGO_H) desde que su llave vale: entonces la llave vuelve a valer (key_n + 1) y se manda otra vez. Varios u otro monto: alerta
   gateway_review (no se cierra solo: una persona mira en Stripe). Lo llaman el barrido (vía ejecutar…) y dinero-alertas › preguntarPorAlerta. */
type Quedo = { resultado: import("./consulta-pasarela").Resultado | null; quedo: string };
/* El pago (transferencia y payout). Sin transferencia anotada se busca la transferencia (en su grupo drvpago-<pago>); con ella, el payout en la cuenta del
   repartidor. Hallada la transferencia: se anota y la siguiente consulta busca el payout. Hallado el payout: el pago queda en camino con él. */
export async function resolverPago(id: string, o: import("./consulta-pasarela").Origen): Promise<Quedo> {
  if (!ID.test(id)) return { resultado: null, quedo: "ya_no_estaba" };
  const K = await import("./consulta-pasarela");
  const p = (await db().query<{ u: string; acct: string; monto: number; kind: string; tr: string | null; ciudad: string; kn: number }>(
    `select user_id::text as u, stripe_account_id as acct, amount_cents as monto, kind, transfer_id as tr, city_id as ciudad, key_n as kn from driver_payouts
      where id = $1::bigint and status = 'created' and gateway_ref is not null and coalesce(key_from, sent_at) <= now() - make_interval(hours => $2::int)`,
    [id, (await import("./cobros")).HORAS_LLAVE_STRIPE])).rows[0];
  if (!p) return { resultado: null, quedo: "ya_no_estaba" };
  if (o.origen === "barrido" && !(await K.tocaConsultar("driver_payouts", id))) return { resultado: null, quedo: "sigue" };
  const det: import("./consulta-pasarela").Detalle = { hallados: [], check: null };
  const resultado = await K.consultar({ tabla: "driver_payouts", id, monto: p.monto, ciudad: p.ciudad, negocio: null, grupo: `drvpago-${id}`, medio: p.tr ? "payout" : "transfer", objeto: p.acct }, o, det);
  const v = await K.veredicto("driver_payouts", id);
  let quedo = "sigue";
  if (!p.tr && resultado === "hecho" && v?.stripe) {
    quedo = (await anotarTransferencia(id, v.stripe, det)) ? "transferencia_hallada" : "sigue";
  } else if (p.tr && (resultado === "hecho" || resultado === "en_curso" || resultado === "fallido") && v?.stripe) {
    // El payout existe (pagado, en camino o devuelto por el banco): el pago queda con él y su estado entra por el camino del webhook.
    const st = resultado === "hecho" ? "paid" : resultado === "fallido" ? "failed" : "in_transit";
    quedo = (await adoptarPayout(id, p, { id: v.stripe, estado: st, llega: null })) ? "payout_hallado" : "sigue";
  } else if (resultado === "no_hallado" && v?.noLlego) {
    // Nunca llegó a Stripe (con su dato y pasado el margen): la llave vuelve a valer y el barrido lo manda otra vez (la transferencia, o solo el payout).
    const u = await db().query(`update driver_payouts set key_n = key_n + 1, key_from = now() where id = $1::bigint and status = 'created' and key_n = $2`, [id, p.kn]);
    quedo = u.rowCount ? "otra_llave" : "sigue";
  }
  if (quedo === "payout_hallado") await K.cerrarAlertaSola("transfer_stuck", `driver_payouts:${id}`, { es: `Cerrada sola: Stripe tiene el payout (${v!.stripe}).`, en: `Closed by itself: Stripe has the payout (${v!.stripe}).` }).catch(() => false);
  if (quedo !== "sigue") await tx((c) => K.auditarCierre(c, "driver_payouts", id, p.ciudad, { quedo, stripe: v?.stripe ?? null, resultado }));
  return { resultado, quedo };
}

/* La devolución de un tramo pasada la llave: hecha (se cierra una vez), fallida (alerta), «no llegó» (otra llave y se manda), lo demás sigue. */
export async function resolverDevolucionTramo(id: string, o: import("./consulta-pasarela").Origen): Promise<Quedo & { st: "done" | "pending" | "failed" | "awaiting" | "rejected" }> {
  const r = ID.test(id) ? await leerDv(id) : undefined;
  if (!r || r.st !== "pending" || r.mano || !r.vieja || !r.gref) return { resultado: null, quedo: "ya_no_estaba", st: r?.st ?? "failed" };
  const K = await import("./consulta-pasarela");
  if (o.origen === "barrido" && !(await K.tocaConsultar("leg_charge_refunds", id))) return { resultado: null, quedo: "sigue", st: "pending" };
  const resultado = await K.consultar({ tabla: "leg_charge_refunds", id, monto: r.amt, ciudad: r.city, negocio: null, medio: "refund", objeto: r.pi }, o);
  const v = await K.veredicto("leg_charge_refunds", id);
  if (resultado === "hecho" && v?.stripe) return { resultado, quedo: (await cerrarDevolucionTramo(r, v.stripe)) ? "devolucion_hecha" : "sigue", st: (await leerDv(id))?.st ?? "pending" };
  if (resultado === "fallido") { const st = await fallarDevolucionTramo(r, "consulta:fallido"); return { resultado, quedo: st === "failed" ? "devolucion_fallida" : "sigue", st }; }
  if (resultado === "no_hallado" && v?.noLlego) {
    const u = await db().query(`update leg_charge_refunds set key_n = key_n + 1, key_from = now() where id = $1::bigint and status = 'pending' and manual_at is null and key_n = $2`, [id, r.kn]);
    if (u.rowCount) return { resultado, quedo: "devolucion_otra_llave", st: await ejecutarDevolucionTramo(id) };
  }
  return { resultado, quedo: "sigue", st: "pending" };
}

/* La reversión de la transferencia de un pago fallido pasada la llave: hecha (se cierra una vez), «no llegó» (otra llave y se manda), lo demás sigue. */
export async function resolverReversionRepartidor(id: string, o: import("./consulta-pasarela").Origen): Promise<Quedo & { st: "done" | "pending" | "failed" }> {
  const r = ID.test(id) ? await leerRv(id) : undefined;
  if (!r || r.st !== "pending" || r.mano || !r.vieja || !r.gref) return { resultado: null, quedo: "ya_no_estaba", st: r?.st ?? "failed" };
  const K = await import("./consulta-pasarela");
  if (o.origen === "barrido" && !(await K.tocaConsultar("driver_payout_reversals", id))) return { resultado: null, quedo: "sigue", st: "pending" };
  const resultado = await K.consultar({ tabla: "driver_payout_reversals", id, monto: r.amt, ciudad: r.city, negocio: null, medio: "reversal", objeto: r.tr }, o);
  const v = await K.veredicto("driver_payout_reversals", id);
  if (resultado === "hecho" && v?.stripe) return { resultado, quedo: (await cerrarReversionRepartidor(r, v.stripe)) ? "reversion_hecha" : "sigue", st: (await leerRv(id))?.st ?? "pending" };
  if (resultado === "no_hallado" && v?.noLlego) {
    const u = await db().query(`update driver_payout_reversals set key_n = key_n + 1, key_from = now() where id = $1::bigint and status = 'pending' and manual_at is null and key_n = $2`, [id, r.kn]);
    if (u.rowCount) { await ejecutarReversionRepartidor(id); return { resultado, quedo: "reversion_otra_llave", st: (await leerRv(id))?.st ?? "pending" }; }
  }
  return { resultado, quedo: "sigue", st: "pending" };
}

/* «Resolver a mano» desde su alerta (devolucion-consulta › antesDeAMano): lo que se le pregunta a Stripe antes de marcarla, y su cierre si Stripe dice que salió
   (una vez, por el cierre de su flujo). Solo lo que sigue en camino y sin resolver a mano. */
export async function dineroParaConsulta(t: "leg_charge_refunds" | "driver_payout_reversals", id: string): Promise<{ amt: number; city: string; obj: string } | null> {
  const r = !ID.test(id) ? undefined : t === "leg_charge_refunds" ? await leerDv(id) : await leerRv(id);
  // 9w-12o2 · La reversión de un pago que Stripe rechazó (fallida) también: el equipo la resuelve a mano desde su alerta (la base lo deja: 0305).
  if (!r || r.mano || !(r.st === "pending" || (t === "driver_payout_reversals" && r.st === "failed"))) return null;
  return { amt: r.amt, city: r.city, obj: "pi" in r ? r.pi : r.tr };
}
export async function cerrarDineroPorConsulta(t: "leg_charge_refunds" | "driver_payout_reversals", id: string, stripe: string): Promise<boolean> {
  if (!ID.test(id)) return false;
  if (t === "leg_charge_refunds") { const r = await leerDv(id); return !!r && r.st === "pending" && !r.mano && (await cerrarDevolucionTramo(r, stripe)); }
  const r = await leerRv(id);
  // 9w-12o2 · También la fallida («no» definitivo) si la consulta confirma que Stripe sí la hizo: queda hecha (la base lo deja: 0305), no retenida para siempre.
  return !!r && (r.st === "pending" || r.st === "failed") && !r.mano && (await cerrarReversionRepartidor(r, stripe));
}

/* La retención de un tramo que se quedó pendiente sin respuesta de Stripe (failure_code puesto, sin intento) y que ya no se vuelve a mandar con su llave
   (retenerTramo no la manda pasadas HORAS_LLAVE_STRIPE desde que nació): retenida en Stripe → queda retenida con su intento (si el tramo ya no tiene
   repartidor o se canceló, se suelta en el acto por su regla); fallida o «no llegó» → fallida (no se retuvo nada). Lo demás sigue. Su «no llegó» se mide
   desde que nació (la llave tramo-<cobro> nace con la fila y no rota). */
export async function resolverCobroTramo(id: string, o: import("./consulta-pasarela").Origen): Promise<Quedo> {
  if (!ID.test(id)) return { resultado: null, quedo: "ya_no_estaba" };
  const K = await import("./consulta-pasarela");
  const c = (await db().query<{ monto: number; ciudad: string; tramo: string; st: string }>(
    `select c.amount_cents as monto, c.city_id as ciudad, c.leg_id::text as tramo, l.status as st from leg_charges c join delivery_legs l on l.id = c.leg_id
      where c.id = $1::bigint and c.status = 'pending' and c.pi is null and c.failure_code is not null and c.created_at <= now() - make_interval(hours => $2::int)`,
    [id, (await import("./cobros")).HORAS_LLAVE_STRIPE])).rows[0];
  if (!c) return { resultado: null, quedo: "ya_no_estaba" };
  if (o.origen === "barrido" && !(await K.tocaConsultar("leg_charges", id))) return { resultado: null, quedo: "sigue" };
  const resultado = await K.consultar({ tabla: "leg_charges", id, monto: c.monto, ciudad: c.ciudad, negocio: null }, o);
  const v = await K.veredicto("leg_charges", id);
  let quedo = "sigue";
  if (resultado === "hecho" && v?.stripe) {
    const u = await db().query(`update leg_charges set pi = $2, status = 'held', failure_code = null where id = $1::bigint and status = 'pending' and pi is null`, [id, v.stripe]);
    quedo = u.rowCount ? "retenida" : "sigue";
    // Sin repartidor o cancelado: lo retenido no se cobra; se suelta por la regla de las retenciones sueltas (dice lo que pasó y alerta si no se suelta).
    if (u.rowCount && (c.st === "no_driver" || c.st === "cancelled")) { await soltarConCandado(c.tramo); quedo = "soltada"; }
  } else if (resultado === "fallido" || (resultado === "no_hallado" && v?.noLlego)) {
    const u = await db().query(`update leg_charges set status = 'failed', failure_code = $2 where id = $1::bigint and status = 'pending' and pi is null`, [id, resultado === "fallido" ? "consulta:fallido" : "consulta:no_llego"]);
    quedo = u.rowCount ? (resultado === "fallido" ? "fallida" : "no_llego") : "sigue";
  }
  if (quedo !== "sigue") await tx((x) => K.auditarCierre(x, "leg_charges", id, c.ciudad, { quedo, stripe: v?.stripe ?? null, resultado, tramo: c.tramo }));
  return { resultado, quedo };
}

/* Lo que pasa cuando un pago falló (lo dejó así el trigger desde payouts): la base ya devolvió monto y cargo al saldo (asiento payout_failed, una vez) y
   anotó la reversión de su transferencia (driver_payout_reversals, una por pago). Aquí: avisar a la persona (una vez) y al equipo (una alerta por pago) y
   mandar la reversión. Sin transferencia el dinero nunca salió y la base ya lo dejó «devuelto».
   9w-12 · También el que Stripe rechazó al mandarlo (de «creado») y el payout.failed que llega después de «pagado» (0278). */
export async function pagoFallido(id: string): Promise<void> {
  const p = (await db().query<{ u: string; monto: number; ciudad: string; codigo: string | null; rev: string | null }>(
    `select d.user_id::text as u, d.amount_cents as monto, d.city_id as ciudad, d.failure_code as codigo,
            (select v.id::text from driver_payout_reversals v where v.payout_id = d.id and v.status = 'pending' and v.manual_at is null) as rev
       from driver_payouts d where d.id = $1::bigint and d.status in ('failed', 'reversed') and d.failed_at is not null`, [id])).rows[0];
  if (!p) return;
  await (await import("./avisos")).avisar(p.u, "drv_pago_fallido", { monto: usd(p.monto) }, { href: "/repartidor?t=pagos", unaVez: `drv-po-falla:${id}` }).catch(() => undefined);
  await (await import("./dinero-alertas")).alertar("payout_failed", `driver_payouts:${id}`, { monto: p.monto, ciudad: p.ciudad, detalle: {
    es: `El pago ${id} a un repartidor no llegó a su banco (${p.codigo ?? "sin código"}). El dinero volvió a su saldo; revisa su cuenta de pagos.`,
    en: `Payout ${id} to a driver did not reach their bank (${p.codigo ?? "no code"}). The money went back to their balance; check their payout account.` } }).catch(() => undefined);
  if (p.rev) await ejecutarReversionRepartidor(p.rev);
}

/* La reversión de la transferencia de un pago fallido, como intención (9t7, como event_settlement_reversals): que se manda y su dato buscable ANTES de la
   pasarela, en una sentencia; la llave de la fila mientras Stripe la recuerda. Hecha: la base deja el pago «devuelto» con su id. Pasada la llave: alerta
   transfer_reversal_stuck y la consulta por su dato (resolverReversionRepartidor, 9w-12). Una resuelta a mano nunca se vuelve a mandar. */
type Rv = { id: string; st: "pending" | "done" | "failed"; mano: boolean; amt: number; idem: string; kn: number; tr: string; vieja: boolean; n: number; city: string; pago: string; gref: string | null };
const leerRv = async (id: string) => (await db().query<Rv>(
  `select v.id::text, v.status as st, v.manual_at is not null as mano, v.amount_cents as amt, v.idem_key as idem, v.key_n as kn, v.transfer_id as tr, v.attempts as n, v.city_id as city,
          v.payout_id::text as pago, v.gateway_ref as gref, coalesce(v.key_from, v.created_at) <= now() - make_interval(hours => $2::int) as vieja
     from driver_payout_reversals v where v.id = $1::bigint`, [id, (await import("./cobros")).HORAS_LLAVE_STRIPE])).rows[0];
export async function ejecutarReversionRepartidor(id: string): Promise<boolean> {
  const r = ID.test(id) ? await leerRv(id) : undefined;
  if (!r || r.st !== "pending") return r?.st === "done";
  if (r.mano) return false;
  const A = await import("./dinero-alertas");
  if (r.vieja) {
    await A.alertar("transfer_reversal_stuck", `driver_payout_reversals:${r.id}`, { monto: r.amt, ciudad: r.city, detalle: {
      es: `La reversión de la transferencia del pago ${r.pago} a un repartidor lleva más de un día sin cerrarse. Ya no se manda con su llave: el servidor le pregunta a Stripe por su dato (${r.tr}) y la cierra con lo que diga; si Stripe no la tiene, la manda con otra llave. «Resolver a mano» si el dinero volvió por fuera.`,
      en: `The reversal of the transfer of driver payout ${r.pago} has been open for more than a day. It is no longer sent with its key: the server asks Stripe for its reference (${r.tr}) and closes it with the answer; if Stripe does not have it, it is sent with a new key. «Resolve manually» if the money came back another way.` } }).catch(() => undefined);
    return (await resolverReversionRepartidor(r.id, { origen: "barrido" })).st === "done";
  }
  const m = (await db().query<{ gref: string | null }>(`update driver_payout_reversals set gateway_ref = case when sent_at is null then 'driver_payout_reversals:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()), last_sent_at = greatest(last_sent_at, now()) where id = $1::bigint and status = 'pending' and manual_at is null returning gateway_ref as gref`, [r.id])).rows[0];
  if (!m) return false;
  const { llaveDe } = await import("./cobros");
  const x: { ok: boolean; id?: string; codigo?: string; http?: number } = await pasarela.revertirTransferencia(r.tr, r.amt, llaveDe(r.idem, r.kn), m.gref ? { tl_intencion: m.gref } : undefined)
    .catch(() => ({ ok: false, id: undefined, codigo: "error", http: 0 }));
  if (!x.ok || !x.id) {
    const codigo = String(x.codigo ?? "error").slice(0, 60);
    // 9w-12o2 · Definitivo SOLO si Stripe contestó (4xx) con un rechazo conocido de la reversión (REVERSION_DEFINITIVA): fallida, no se vuelve a mandar.
    // Todo lo demás (sin respuesta, la pasarela en otro modo, falta o se rota la llave, 401/403, 5xx, un código desconocido) sigue en camino con la MISMA
    // llave (a los 5 intentos, la alerta): darla por fallida por un error nuestro o pasajero dejaría el dinero esperando a una persona sin motivo.
    const definitivo = typeof x.http === "number" && x.http >= 400 && x.http < 500 && REVERSION_DEFINITIVA.has(codigo);
    if (!definitivo) {
      await db().query(`update driver_payout_reversals set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending' and manual_at is null`, [r.id, codigo]);
      if (r.n + 1 >= 5) await A.alertar("transfer_reversal_stuck", `driver_payout_reversals:${r.id}`, { monto: r.amt, ciudad: r.city, detalle: {
        es: `La reversión de la transferencia del pago ${r.pago} a un repartidor no sale (${codigo}). El barrido la sigue intentando con la misma llave.`,
        en: `The reversal of the transfer of driver payout ${r.pago} is not going through (${codigo}). The sweep keeps trying with the same key.` } }).catch(() => undefined);
      return false;
    }
    await fallarReversionRepartidor(r, codigo);
    return false;
  }
  return cerrarReversionRepartidor(r, x.id);
}
/* 9w-12o2 · Los rechazos de Stripe a revertir una transferencia que no cambian con la misma llave (Stripe guarda la respuesta con ella): la transferencia ya
   revertida del todo o lo pedido pasa de lo que queda (amount_too_large), la cuenta conectada sin saldo para devolverla (balance_insufficient /
   insufficient_funds). Un código fuera de esta lista (también resource_missing: una llave de otro modo la daría) no es definitivo. */
const REVERSION_DEFINITIVA = new Set(["amount_too_large", "balance_insufficient", "insufficient_funds"]);
/* 9w-12o2 · El «no» definitivo de Stripe a la reversión: UNA vez, en una transacción, la reversión fallida (con el intento y el código) y su alerta
   transfer_reversal_stuck (nueva, o la que ya había con este motivo). Lo retenido NO se toca: el pago sigue fallido sin su reversión y la base lo sigue
   reteniendo (driver_retenido) hasta que el equipo decida desde la alerta («Resolver a mano» si el dinero volvió por fuera: la base lo deja sobre una fallida,
   0305). Nunca se vuelve a mandar (el barrido y pagoFallido solo toman las pendientes). */
async function fallarReversionRepartidor(r: Rv, codigo: string): Promise<boolean> {
  const A = await import("./dinero-alertas");
  const detalle = {
    es: `Stripe dijo que no (${codigo}) a revertir la transferencia ${r.tr} del pago ${r.pago} a un repartidor (${usd(r.amt)}): la reversión queda fallida y no se vuelve a mandar. Ese dinero sigue retenido de su saldo. Míralo en Stripe con la persona; si el dinero volvió por fuera, «Resolver a mano».`,
    en: `Stripe said no (${codigo}) to reversing transfer ${r.tr} of driver payout ${r.pago} (${usd(r.amt)}): the reversal is failed and will not be sent again. That money stays held from their balance. Check it in Stripe with the person; if the money came back another way, «Resolve manually».` };
  const al = await tx(async (c) => {
    const u = await c.query(`update driver_payout_reversals set status = 'failed', attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending' and manual_at is null`, [r.id, codigo]);
    if (!u.rowCount) return null;
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'repartidor.pago_reversion_fallida', 'driver_payout', $1, $2, $3::jsonb)`,
      [r.pago, r.city, JSON.stringify({ monto: usd(r.amt), transferencia: r.tr, codigo, intencion: `driver_payout_reversals:${r.id}` })]);
    return A.alertarEnTx(c, "transfer_reversal_stuck", `driver_payout_reversals:${r.id}`, { monto: r.amt, ciudad: r.city, detalle });
  });
  if (al) await A.avisarAlEquipo("transfer_reversal_stuck", { ciudad: r.city, detalle }).catch(() => undefined);
  return al !== null;
}
/* El «sí» de la pasarela: UNA vez, en una transacción, la reversión hecha (la base deja el pago «devuelto») y su auditoría. */
async function cerrarReversionRepartidor(r: Rv, trr: string): Promise<boolean> {
  const ok = await tx(async (c) => {
    // 9w-12o2 · De pendiente, o de fallida cuando la consulta confirma que Stripe la hizo (cerrarDineroPorConsulta): una vez, nunca la resuelta a mano.
    const u = await c.query(`update driver_payout_reversals set status = 'done', stripe_reversal_id = $2, last_error = null where id = $1::bigint and status in ('pending', 'failed') and manual_at is null`, [r.id, trr]);
    if (!u.rowCount) return false;
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'repartidor.pago_revertido', 'driver_payout', $1, $2, $3::jsonb)`,
      [r.pago, r.city, JSON.stringify({ monto: usd(r.amt), reversion: trr, intencion: `driver_payout_reversals:${r.id}` })]);
    return true;
  });
  if (ok) await (await import("./dinero-alertas")).cerrarAlertaSola("transfer_reversal_stuck", `driver_payout_reversals:${r.id}`, { es: `Cerrada sola: Stripe hizo la reversión (${trr}).`, en: `Closed by itself: Stripe made the reversal (${trr}).` }).catch(() => undefined);
  return ok;
}

/* Simulador: el banco del sandbox contesta un payout de repartidor (la prueba, o el barrido cuando «llega»), por el mismo camino que el webhook. */
export async function simResultadoPago(payout: string, estado: "paid" | "failed"): Promise<boolean> {
  const r = await pasarela.simPayoutResultado(payout, estado);
  if (!r) return false;
  return (await import("./pagos-banco")).registrarPayout(r.cuenta, r.objeto);
}

/* Lo capturado de los tramos que tiene que llegar al libro del repartidor (parte del barrido «pagosRepartidor»; sola, para las pruebas).
   (1) 4 dic (revisión de 9w-2) · Las capturas de tramo que Stripe no contestó: otra vez con la misma llave (cobrarTramo; ya con repartidor). 4 dic (revisión
   de Opus a 9w-8, B1) · La que sale se ASIENTA (antes quedaba cobrada al cliente y fuera del libro del repartidor, sin alerta: el hueco ya estaba desde 9w-2);
   la que dice otro «no» (no es «sin respuesta») deja su alerta, una vez por cobro.
   (2) La red: todo cobro capturado con algo para el repartidor y sin su asiento (cargo:<cobro>), de los últimos 14 días, se asienta (asentarCobros: idempotente
   por esa llave). Solo cuando ya toca: el tramo entregado o devuelto, o el cobro de una cancelación o de una vuelta (esos se asientan al cobrarse); lo de un
   tramo en camino espera a «Entregado». Lo que no se puede asentar queda fallido en la tarea (Sistema › Tareas) y con su alerta.
   (1b) 4 dic (revisión 3 de 9w-8, M1) · La propina RETENIDA de un tramo entregado o devuelto que nadie intentó cobrar (el toque de «Entregado» se cortó o lanzó
   antes de cobrarla): se cobra al repartidor que llevó el tramo (el de su cobro capturado) y se asienta. Solo sin failure_code (lo de soltar y lo «sin
   respuesta» van por su camino) y quieta más de 5 minutos (no pisa el toque en curso).
   La alerta asiento-tramo:<tramo> se cierra sola solo cuando el barrido asentó algo y al tramo ya NO le queda una propina retenida (asentarYCerrar). */
export async function capturasTramoAlLibro(fuera?: import("./barrido-uno").Fallos): Promise<void> {
  const B = fuera ?? new (await import("./barrido-uno")).Fallos("capturasTramo");
  // 9w-12j2 (0294) · Pasado CAPTURA_TOPE, la captura sin respuesta ya tiene su alerta y se reintenta cada CAPTURA_LENTA_MIN (no en cada vuelta).
  const caps = (await db().query<{ id: string; drv: string; tramo: string }>(`select c.id::text, c.driver_user::text as drv, c.leg_id::text as tramo from leg_charges c where c.status = 'held' and c.driver_user is not null
      and c.failure_code like 'cobrar:%' and c.updated_at < now() - interval '1 minute' and (c.capture_tries < $1::int or c.updated_at < now() - make_interval(mins => $2::int))
      order by c.updated_at, c.id limit 200`, [CAPTURA_TOPE, CAPTURA_LENTA_MIN])).rows;
  await B.cada(caps, (x) => `captura ${x.id}`, async (x) => {
    const r = await cobrarTramo(x.id, x.drv);
    if (r.ok) { await asentarYCerrar(x.tramo); return; }
    const e = (await db().query<{ st: string; fc: string | null }>(`select status as st, failure_code as fc from leg_charges where id = $1::bigint`, [x.id])).rows[0];
    if (!(e?.st === "held" && /^cobrar:/.test(e.fc ?? ""))) await alertarAsiento(x.tramo, `cobro-tramo:${x.id}`, `el cobro ${x.id} no se pudo cobrar: ${r.msg.es}`, `charge ${x.id} could not be collected: ${r.msg.en}`);
  });
  // 9w-12j2 · Solo las de un tramo con su viaje cobrado a un repartidor (cross join lateral): las de un tramo sin repartidor que cobrar ya no ocupan los
  // 200 de cada vuelta para siempre (antes se leían y se saltaban: con más de 200 así, las demás no se cobraban). Esas van abajo, con su alerta.
  const props = (await db().query<{ id: string; drv: string | null; tramo: string }>(`select c.id::text, c.leg_id::text as tramo, b.drv
      from leg_charges c join delivery_legs l on l.id = c.leg_id
      cross join lateral (select b.driver_user::text as drv from leg_charges b where b.leg_id = c.leg_id and b.kind = 'leg' and b.status in ('captured', 'partially_refunded', 'refunded') order by b.id desc limit 1) b
     where c.kind = 'tip' and c.status = 'held' and c.failure_code is null and c.pi is not null and l.status_at < now() - interval '5 minutes'
       and l.status in ('delivered', 'returned') order by l.status_at, c.id limit 200`)).rows;
  await B.cada(props, (x) => `propina ${x.id}`, async (x) => { if (x.drv && await cobrarPropina(x.id, x.drv, x.tramo)) await asentarYCerrar(x.tramo); });
  // 9w-12j2 (a2; decisión del fundador abierta: a quién va) · La propina retenida de un tramo entregado o devuelto SIN un viaje cobrado a un repartidor: no se
  // cobra a nadie (la base tampoco deja: la propina es del repartidor del viaje cobrado). Queda retenida y con su alerta, una vez por propina, para que
  // una persona decida (Stripe suelta sola una retención que nadie cobra a los 7 días). Guardián propinaSinViajeConAlerta.
  // Revisión de Fable (5 dic) · Solo cuando el viaje ya NO se puede cobrar: con su cobro todavía retenido o pendiente (Stripe no contestó la captura al
  // «Recogí» y el barrido la reintenta) la propina no es huérfana: se cobra en cuanto el viaje quede cobrado (paso de arriba). Antes dejaba aquí, a los
  // 5 minutos de «Entregado», una alerta falsa que nadie cerraba.
  const huerfanas = (await db().query<{ id: string; tramo: string; monto: number; ciudad: string }>(`select c.id::text, c.leg_id::text as tramo, c.amount_cents as monto, c.city_id as ciudad
      from leg_charges c join delivery_legs l on l.id = c.leg_id
     where c.kind = 'tip' and c.status = 'held' and c.failure_code is null and c.pi is not null and l.status_at < now() - interval '5 minutes'
       and l.status in ('delivered', 'returned')
       and not exists (select 1 from leg_charges b where b.leg_id = c.leg_id and b.kind = 'leg' and b.status in ('captured', 'partially_refunded', 'refunded'))
       and not exists (select 1 from leg_charges b where b.leg_id = c.leg_id and b.kind = 'leg' and b.status in ('pending', 'held'))
       and not exists (select 1 from money_alerts a where a.kind = 'gateway_review' and a.subject_id = 'propina-sin-viaje:' || c.id) order by l.status_at, c.id limit 50`)).rows;
  await B.cada(huerfanas, (x) => `propina sin viaje ${x.id}`, async (x) => {
    await (await import("./dinero-alertas")).alertar("gateway_review", `propina-sin-viaje:${x.id}`, { monto: x.monto, ciudad: x.ciudad, detalle: {
      es: `La propina ${x.id} (${usd(x.monto)}) del tramo ${x.tramo} sigue retenida: el viaje no quedó cobrado a ningún repartidor, así que no se le cobra a nadie. Decide con el cliente y el repartidor; si nadie la cobra, Stripe la suelta sola a los 7 días.`,
      en: `Tip ${x.id} (${usd(x.monto)}) for leg ${x.tramo} is still on hold: the trip was not charged to any driver, so nobody is charged for it. Decide with the customer and the driver; if nobody captures it, Stripe releases it by itself after 7 days.` } });
  });
  // 9w-12 (revisión 3 de 9w-8, m3) · Lo que falló hace menos de REINTENTO_RED_MIN no vuelve en esta vuelta (ledger_tried_at) y lo que hace más que no se intenta va
  // primero: más de 200 atascados ya no tapan a los demás.
  const red = (await db().query<{ tramo: string }>(`select c.leg_id::text as tramo from leg_charges c join delivery_legs l on l.id = c.leg_id
      where c.driver_cents > 0 and c.status in ('captured', 'partially_refunded', 'refunded') and c.captured_at >= now() - interval '14 days'
        and (c.kind in ('cancel', 'return') or l.status in ('delivered', 'returned'))
        and (c.ledger_tried_at is null or c.ledger_tried_at < now() - make_interval(mins => $1::int))
        and not exists (select 1 from driver_ledger g where g.idempotency_key = 'cargo:' || c.id)
      group by c.leg_id order by min(coalesce(c.ledger_tried_at, c.captured_at)), c.leg_id limit 200`, [REINTENTO_RED_MIN])).rows;
  await B.cada(red, (x) => `asiento ${x.tramo}`, async (x) => {
    try { await asentarYCerrar(x.tramo); } catch (e) {
      await db().query(`update leg_charges set ledger_tried_at = now() where leg_id = $1::bigint and status in ('captured', 'partially_refunded', 'refunded') and driver_cents > 0`, [x.tramo]).catch(() => undefined);
      await alertarAsiento(x.tramo, `asiento-tramo:${x.tramo}`, String((e as Error)?.message ?? e), String((e as Error)?.message ?? e)); throw e;
    }
  });
  // 9w-12j2 (c) · Lo que SALE de la ventana de la red (capturado hace más de 14 días) sin su asiento: antes solo lo veía driver_libro_cuadra, que no compara
  // cobros con el libro. Una alerta por cobro. Guardián redDelLibroSinHuecos.
  // 9w-12m1 (LAUNCH «La alerta asiento-viejo solo mira 14–16 días») · La franja ya no es fija: va desde la marca de la última vuelta que terminó
  // (reparto_barrido_marca 'asiento_viejo', 0300) o, si es más reciente, desde hace 16 días, hasta hace 14. Con el barrido parado más de 2 días, la vuelta
  // siguiente recorre todo lo que cruzó mientras tanto (antes eso cruzaba sin alerta). La consulta no crece con el historial: va por el índice
  // leg_charges_por_asentar (captured_at) entre la marca y hace 14 días; la marca avanza hasta donde llegó (o hasta el primer cobro que falló).
  // Las fechas van y vuelven en UTC con microsegundos (ISO: se comparan como texto sin perder nada).
  // Revisión de 9w-12m1 · «leida» es la marca tal como se leyó: al final solo se mueve si sigue igual (dos barridos a la vez no se la pisan; el que llega
  // segundo no salta el cobro que el otro dejó para reintentar). Guardián redDelLibroSinHuecos.
  const mv = (await db().query<{ desde: string; hasta: string; leida: string | null }>(`select to_char(least(coalesce((select m.hasta from reparto_barrido_marca m where m.k = 'asiento_viejo'), now() - interval '16 days'),
      now() - interval '16 days') at time zone 'UTC', ${ISO_US}) as desde, to_char((now() - interval '14 days') at time zone 'UTC', ${ISO_US}) as hasta,
      (select to_char(m.hasta at time zone 'UTC', ${ISO_US}) from reparto_barrido_marca m where m.k = 'asiento_viejo') as leida`)).rows[0]!;
  const viejos = (await db().query<{ id: string; tramo: string; monto: number; ciudad: string; en: string }>(`select c.id::text, c.leg_id::text as tramo, c.driver_cents as monto, c.city_id as ciudad,
            to_char(c.captured_at at time zone 'UTC', ${ISO_US}) as en
      from leg_charges c join delivery_legs l on l.id = c.leg_id
     where c.driver_cents > 0 and c.status in ('captured', 'partially_refunded', 'refunded') and c.captured_at < $2::timestamptz and c.captured_at >= $1::timestamptz
       and (c.kind in ('cancel', 'return') or l.status in ('delivered', 'returned'))
       and not exists (select 1 from driver_ledger g where g.idempotency_key = 'cargo:' || c.id)
       and not exists (select 1 from money_alerts a where a.kind = 'gateway_review' and a.subject_id = 'asiento-viejo:' || c.id) order by c.captured_at, c.id limit 50`, [mv.desde, mv.hasta])).rows;
  let marcaHasta = viejos.length < 50 ? mv.hasta : viejos[viejos.length - 1]!.en;
  await B.cada(viejos, (x) => `asiento viejo ${x.id}`, async (x) => {
    try {
      await (await import("./dinero-alertas")).alertar("gateway_review", `asiento-viejo:${x.id}`, { monto: x.monto, ciudad: x.ciudad, detalle: {
        es: `El cobro ${x.id} del tramo ${x.tramo} se cobró hace más de 14 días y lo del repartidor (${usd(x.monto)}) nunca llegó a su libro: el barrido ya no lo intenta. Revisa por qué y, si toca, ponlo con un ajuste desde su 360°.`,
        en: `Charge ${x.id} for leg ${x.tramo} was captured more than 14 days ago and the driver's share (${usd(x.monto)}) never reached their ledger: the sweep no longer tries. Check why and, if it applies, add it with an adjustment from their 360°.` } });
    } catch (e) { if (x.en < marcaHasta) marcaHasta = x.en; throw e; }
  });
  await B.uno("marca asiento viejo", async () => { await db().query(`update reparto_barrido_marca set hasta = $1::timestamptz where k = 'asiento_viejo' and hasta is not distinct from $2::timestamptz`, [marcaHasta, mv.leida]); });
  // 9w-12 (revisión 3 de 9w-8, m4) · Lo capturado del VIAJE (o la propina) de un tramo que se canceló no llega solo al libro (asentarSiToca: solo lo de un
  // tramo entregado o devuelto). ¿Se le paga al repartidor que ya recogió, o se le devuelve al cliente? Lo decide una persona: alerta, una vez por cobro.
  const cancelados = (await db().query<{ id: string; tramo: string; monto: number; ciudad: string }>(`select c.id::text, c.leg_id::text as tramo, c.amount_cents as monto, c.city_id as ciudad
      from leg_charges c join delivery_legs l on l.id = c.leg_id
     where c.kind in ('leg', 'tip') and c.status in ('captured', 'partially_refunded') and c.driver_cents > 0 and l.status = 'cancelled' and c.captured_at >= now() - interval '14 days'
       and not exists (select 1 from driver_ledger g where g.idempotency_key = 'cargo:' || c.id)
       and not exists (select 1 from money_alerts a where a.kind = 'gateway_review' and a.subject_id = 'tramo-cancelado:' || c.id) order by c.id limit 50`)).rows;
  await B.cada(cancelados, (x) => `cancelado ${x.id}`, async (x) => {
    await (await import("./dinero-alertas")).alertar("gateway_review", `tramo-cancelado:${x.id}`, { monto: x.monto, ciudad: x.ciudad, detalle: {
      es: `El tramo ${x.tramo} se canceló con su viaje ya cobrado (cobro ${x.id}, ${usd(x.monto)}). No va solo al libro del repartidor: decide si se le paga (ajuste) o se le devuelve al cliente.`,
      en: `Leg ${x.tramo} was canceled with its trip already charged (charge ${x.id}, ${usd(x.monto)}). It does not go to the driver's ledger on its own: decide whether to pay the driver (adjustment) or refund the customer.` } });
  });
  // 9w-12m1 (LAUNCH «La propina sin viaje queda `held` en la base», 9w-12j2) · La propina sin viaje cobrado (su alerta propina-sin-viaje:) que nadie decidió:
  // a los 7 días Stripe suelta sola la retención, pero la base la seguía diciendo «retenida». Pasados esos 7 días (desde held_at) se suelta por la regla de las
  // sueltas (soltarCobro: si Stripe ya la soltó, contesta que está cancelada) y queda «released»; su alerta se cierra sola diciendo que no se cobró a nadie.
  // Antes de los 7 días no se toca (a quién va es decisión del fundador: a2). Si Stripe no la suelta, queda «soltar:dejada» con su alerta hold_stuck (no
  // se reintenta en cada vuelta). Pocas filas (índice leg_charges_propinas_retenidas). Guardián propinaSinViajeSeSuelta.
  const vencidas = (await db().query<{ id: string }>(`select c.id::text from leg_charges c
     where c.kind = 'tip' and c.status = 'held' and c.failure_code is null and c.pi is not null and c.held_at < now() - make_interval(days => $1::int)
       and exists (select 1 from money_alerts a where a.kind = 'gateway_review' and a.subject_id = 'propina-sin-viaje:' || c.id) order by c.held_at, c.id limit 50`, [PROPINA_RETENIDA_DIAS])).rows;
  await B.cada(vencidas, (x) => `propina vencida ${x.id}`, async (x) => {
    if (await soltarCobro(x.id)) {
      await (await import("./dinero-alertas")).cerrarAlertaSola("gateway_review", `propina-sin-viaje:${x.id}`, {
        es: `Cerrada sola: pasaron ${PROPINA_RETENIDA_DIAS} días y la retención se soltó; la propina no se cobró a nadie. Si toca pagarle al repartidor, va con un ajuste desde su 360°.`,
        en: `Closed by itself: ${PROPINA_RETENIDA_DIAS} days went by and the hold was released; the tip was not charged to anyone. If the driver should be paid, add an adjustment from their 360°.` });
      return;
    }
    await db().query(`update leg_charges set failure_code = 'soltar:dejada' where id = $1::bigint and status = 'held' and failure_code is null`, [x.id]);
  });
  if (!fuera) B.fin();
}
/* 9w-12m1 · Lo que dura una retención de tarjeta en Stripe (la suelta sola a los 7 días). */
export const PROPINA_RETENIDA_DIAS = 7;
const ISO_US = `'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`;
/* Asienta lo que ya toca del tramo y, si asentó algo y al tramo no le queda una propina retenida, cierra sola la alerta asiento-tramo:<tramo> que dejó el
   toque de «Entregado». Con la propina todavía retenida NO se cierra: lo del repartidor aún no está completo (revisión 3 de 9w-8, M1). */
async function asentarYCerrar(tramo: string): Promise<number> {
  const n = await asentarSiToca(tramo);
  if (n && !(await db().query(`select 1 from leg_charges where leg_id = $1::bigint and kind = 'tip' and status = 'held' limit 1`, [tramo])).rowCount)
    await (await import("./dinero-alertas")).cerrarAlertaSola("gateway_review", `asiento-tramo:${tramo}`,
      { es: "Cerrada sola: el barrido lo asentó en el libro del repartidor.", en: "Closed by itself: the sweep posted it to the driver's ledger." }).catch(() => undefined);
  return n;
}
/* Asienta lo capturado de un tramo SOLO si ya toca (entregado o devuelto; o los cobros de cancelación o vuelta, que se asientan al cobrarse).
   9w-12 (revisión 3 de 9w-8, m4) · La ÚNICA regla del asiento: la usan el toque de «Entregado» (asentarEntrega), el cobro de una cancelación o de una
   vuelta (cobrarAlRepartidor) y la red del barrido. Guardián asientoUnaRegla. */
async function asentarSiToca(tramo: string): Promise<number> {
  return (await db().query(
    `insert into driver_ledger (user_id, city_id, kind, amount_cents, leg_id, charge_id, idempotency_key)
     select c.driver_user, c.city_id, case c.kind when 'leg' then 'delivery_pay' when 'tip' then 'tip' when 'return' then 'return_pay' else 'cancel_pay' end,
            c.driver_cents, c.leg_id, c.id, 'cargo:' || c.id
       from leg_charges c left join delivery_legs l on l.id = c.leg_id
      where c.leg_id = $1::bigint and c.status in ('captured', 'partially_refunded', 'refunded') and c.driver_cents > 0
        and (c.kind in ('cancel', 'return') or l.status in ('delivered', 'returned')) order by c.id
     on conflict (idempotency_key) do nothing`, [tramo])).rowCount ?? 0;
}

/* El barrido (lib/barrido.ts «pagosRepartidor»): el lunes, el pago de la semana; luego lo creado se manda, lo fallido se revierte, las devoluciones de
   tramos pendientes se mandan y, en el sandbox, los payouts que ya «llegaron» se dan por pagados. Cada elemento por su cuenta (barrido-uno). */
export async function barrerPagos(): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("pagosRepartidor");
  await B.uno("lunes", () => pagarSemana());
  const creados = (await db().query<{ id: string }>(`select p.id::text from driver_payouts p where p.status = 'created' order by exists (select 1 from driver_pay_holds h where h.user_id = p.user_id and h.released_at is null), p.created_at, p.id limit 500`)).rows;
  await B.cada(creados, (x) => `pago ${x.id}`, (x) => ejecutarPago(x.id));
  await terminarRevisiones(B);
  await B.uno("disputas de fraude", () => avisarDisputasDeFraude(B));
  // Los fallidos de los últimos dos días a los que todavía les falta su aviso a la persona (la marca de avisos › unaVez) o su alerta al equipo (el aviso y la
  // alerta son una vez; la reversión pendiente se manda), y las reversiones que quedaron en camino.
  // 11 dic (REP) · Solo lo que FALTA: antes tomaba los 500 más viejos de la ventana, ya avisados o no; con más de 500 fallidos en dos días (un lote del lunes
  // que el banco devuelve) el barrido repasaba siempre los mismos y los nuevos nunca recibían «Tu pago no llegó al banco» ni su alerta. Guardián
  // barridoSoloLoQueFalta; de punta a punta en pruebas/e2e/rep9w2.cjs (4).
  const fallidos = (await db().query<{ id: string }>(
    `select d.id::text from driver_payouts d
      where d.failed_at >= now() - interval '2 days' and d.status in ('failed', 'reversed')
        and (not exists (select 1 from notif_once o where o.key = 'drv-po-falla:' || d.id || ':' || d.user_id)
             or not exists (select 1 from money_alerts a where a.kind = 'payout_failed' and a.subject_id = 'driver_payouts:' || d.id))
        and d.failure_code is distinct from '${AL_SALDO}' -- el que el equipo devolvió a su saldo no es un pago que falló
      order by d.failed_at, d.id limit 500`)).rows;
  await B.cada(fallidos, (x) => `fallido ${x.id}`, (x) => pagoFallido(x.id));
  const revs = (await db().query<{ id: string }>(`select v.id::text from driver_payout_reversals v where v.status = 'pending' and v.manual_at is null order by coalesce(v.key_from, v.created_at), v.id limit 500`)).rows;
  await B.cada(revs, (x) => `reversión ${x.id}`, (x) => ejecutarReversionRepartidor(x.id));
  await capturasTramoAlLibro(B);
  // 9w-12h1 · Lo retenido de un tramo cancelado (la vuelta que se canceló sola al devolver la ida): se suelta (vueltaCanceladaSeSuelta).
  const canc = (await B.uno("cancelados", () => canceladosPorSoltar())) ?? [];
  await B.cada(canc, (x) => `cancelado ${x}`, (x) => soltarConCandado(x));
  const devs =(await db().query<{ id: string }>(`select r.id::text from leg_charge_refunds r where r.status = 'pending' and r.manual_at is null order by coalesce(r.key_from, r.created_at), r.id limit 500`)).rows;
  await B.cada(devs, (x) => `devolución ${x.id}`, (x) => ejecutarDevolucionTramo(x.id));
  // 9w-12 · Las retenciones de tramo que se quedaron pendientes sin respuesta de Stripe y ya no se mandan con su llave: se le pregunta a Stripe.
  const sinResp = (await db().query<{ id: string }>(`select c.id::text from leg_charges c where c.status = 'pending' and c.pi is null and c.failure_code is not null
      and c.created_at <= now() - make_interval(hours => $1::int) order by c.updated_at, c.id limit 50`, [(await import("./cobros")).HORAS_LLAVE_STRIPE])).rows;
  await B.cada(sinResp, (x) => `retención ${x.id}`, (x) => resolverCobroTramo(x.id, { origen: "barrido" }));
  if (pasarela.haySimulador()) for (const po of await pasarela.simPayoutsRepartidorQueLlegan(500)) await B.uno(`llega ${po}`, () => simResultadoPago(po, "paid"));
  // El saldo guardado es la suma del libro: si no, alerta (no se corrige solo: el libro manda y una persona mira por qué).
  await B.uno("cuadra", async () => {
    const m = (await db().query<{ u: string; saldo: string; libro: string }>(`select user_id::text as u, saldo::text, libro::text from driver_libro_cuadra() order by user_id limit 20`)).rows;
    for (const x of m) await (await import("./dinero-alertas")).alertar("gateway_review", `saldo-repartidor:${x.u}`, { monto: Number(x.libro) - Number(x.saldo), detalle: {
      es: `El saldo guardado de un repartidor (${usd(Number(x.saldo))}) no es la suma de su libro (${usd(Number(x.libro))}).`, en: `A driver's stored balance (${usd(Number(x.saldo))}) is not the sum of their ledger (${usd(Number(x.libro))}).` } });
  });
  B.fin();
}

/* ════════════════════ Costos › Connect ════════════════════ */
/* Lo estimado del mes (connect_costo_mes, 0269) y, si pasa del aviso de Configuración, la alerta al equipo de dinero (una vez al mes). */
export async function costoConnect(): Promise<{ cuentas: number; pagos: number; instante: number; costo: number; tope: number }> {
  const r = (await db().query<{ cuentas: number; pagos: number; instante: string; costo: string; tope: number; mes: string }>(
    `select c.cuentas, c.pagos, c.instante_cents::text as instante, c.costo_cents::text as costo, coalesce(cfg_int('connect_tope_mes_cents'), 20000) as tope,
            to_char(now() at time zone 'America/New_York', 'YYYY-MM') as mes from connect_costo_mes() c`)).rows[0]!;
  const x = { cuentas: r.cuentas, pagos: r.pagos, instante: Number(r.instante), costo: Number(r.costo), tope: r.tope };
  if (x.tope > 0 && x.costo > x.tope) await (await import("./dinero-alertas")).alertar("connect_cost", `connect:${r.mes}`, { monto: x.costo, detalle: {
    es: `El costo estimado de Connect del mes (${usd(x.costo)}: ${x.cuentas} cuentas, ${x.pagos} pagos) pasó el aviso de ${usd(x.tope)}.`,
    en: `This month's estimated Connect cost (${usd(x.costo)}: ${x.cuentas} accounts, ${x.pagos} payouts) went over the ${usd(x.tope)} alert.` } });
  return x;
}
