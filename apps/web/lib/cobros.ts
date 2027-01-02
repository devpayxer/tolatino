import "server-only";
import { soloCobros } from "./aviso-dinero";
import { CAPTURA_TERMINAL, pagoDicho } from "./deposito-comun";
import { cerrarLlave, llaveCambiada, llaveDentro, llaveHecha, otroMonto, NO_SALIO } from "./llave-servidor"; // Seguridad · S-65
import type { PoolClient } from "pg";
import { db, tx, type AlGuardar } from "./db";
import { pasarela, type Liberacion, type ModoPago, type Retencion, type Cartera } from "./pagos/pasarela";
import { soloLectura } from "./vista-equipo";
import { OPERACION_DELICADA } from "./operacion-delicada";
import { tarjetaParaCobrar } from "./tarjeta-viva";

/* Cobros con tarjeta de un pedido (Payment). Reglas (Super Admin › Planes › Comisiones, dash2-pay.js):
   - Se RETIENE el total al enviar; se COBRA cuando el negocio acepta (o al instante si acepta solo); se LIBERA completo si
     no se da (no lo acepta en 10 min, lo rechaza o el cliente cancela antes); se DEVUELVE total o parcial después.
   - Comisión de To'Latino: pedidos 10 % del subtotal (envío y propina van íntegros al negocio); el cargo de la tarjeta sale
     de la comisión. La regla vigente vive en fee_rules (nunca en el código del cliente).
   - El servidor decide los montos; cada movimiento es idempotente; si una llamada a la pasarela falla, `repararPagos` lo
     vuelve a intentar la próxima vez que alguien mira ese negocio (y el guardián del dinero lo reporta). */
type Q = PoolClient | ReturnType<typeof db>;

export async function comision(c: Q, kind: "ped" | "cita" | "bol" | "apt" | "rsv" | "plan" | "renta" | "merc" | "fiesta" | "viaje" | "noche" | "insc" | "evp" | "fog", subtotal: number, n = 1): Promise<number> {
  const r = (await c.query<{ rate_bp: number; fixed_cents: number }>(
    `select rate_bp, fixed_cents from fee_rules where kind = $1 and effective_from <= now() and voided_at is null order by effective_from desc, id desc limit 1`, [kind])).rows[0];
  if (!r) return 0;
  return Math.max(0, Math.round((subtotal * r.rate_bp) / 10000) + r.fixed_cents * n);
}

/* BO (11 dic) · La comisión al negocio de un pedido (comida o mercado) con la regla de Márgenes que el pedido congeló (operations.margin_rule_id); sin
   regla de la ciudad, la de fee_rules por tipo (comision, lo de siempre). Leer la regla no la cambia: la escribe solo lib/margenes.ts. */
const ID_REGLA = /^\d{1,18}$/;
export async function comisionDeRegla(c: Q, kind: "ped" | "merc", subtotal: number, reglaId: string | null): Promise<number> {
  if (reglaId && ID_REGLA.test(reglaId)) {
    const r = (await c.query<{ bp: number }>(`select commission_bp as bp from margin_rules where id = $1::bigint`, [reglaId])).rows[0];
    if (r) return Math.max(0, Math.floor((Math.round(subtotal) * r.bp + 5000) / 10000));
  }
  return comision(c, kind, subtotal);
}

/* ¿Este negocio cobra con tarjeta ahora? Cuenta de cobro habilitada + interruptor del panel + pasarela disponible. */
export async function tarjetaDe(negocio: string): Promise<{ on: boolean; cuenta: string | null; modo: ModoPago }> {
  const r = (await db().query<{ acct: string; on: boolean }>(
    `select a.cuenta as acct, (a.cobra and coalesce(d.pay_card, false)) as on from negocio_cuenta_cobro($1) a left join delivery_settings d on d.business_id = $1`, [negocio])).rows[0];
  // Una cuenta simulada solo cobra fuera de producción (aunque haya clave de Stripe: 9 dic, modo por cuenta); una real, solo con la clave. `modo`: el de
  // ESA cuenta (el formulario de la tarjeta que la pantalla muestra: el del simulador o el de Stripe).
  if (!r || !pasarela.cuentaUsable(r.acct)) return { on: false, cuenta: null, modo: "apagado" };
  return { on: r.on, cuenta: r.acct, modo: pasarela.modoDe(r.acct) };
}

/* 9 dic (modo por cuenta) · El modo del cobro de una pantalla: el de la cuenta de cobro del negocio (una simulada va al simulador aunque haya clave de
   Stripe; una real, a Stripe). Decide qué formulario de tarjeta se muestra y qué tarjetas guardadas sirven. Sin cuenta, el de lo nuevo. */
export async function modoDeNegocio(negocio: string | null | undefined): Promise<ModoPago> {
  if (!negocio) return pasarela.modo();
  const a = (await db().query<{ acct: string }>(`select cuenta as acct from negocio_cuenta_cobro($1)`, [negocio])).rows[0]?.acct;
  return a ? pasarela.modoDe(a) : pasarela.modo();
}
/* El de una operación (su número: pedido, cita, renta, plan, viaje…): el de la cuenta de su negocio. */
export async function modoDeOperacion(numero: string): Promise<ModoPago> {
  return modoDeNegocio((await db().query<{ b: string }>(`select business_id as b from operations where number = $1`, [numero])).rows[0]?.b);
}

/* Dentro de la transacción del pedido: retiene el total en la tarjeta. Idempotente por la clave del pedido. */
/* BO (11 dic) · Pedidos (comida y mercado): la comisión sale de la regla de márgenes que el pedido congela (comisionDeRegla, aquí arriba; sin regla de
   la ciudad, fee_rules como siempre) y el application_fee lleva ADEMÁS el cargo de servicio + pedido pequeño del cliente (`cargos`, ya calculado y
   congelado por el servidor): va entero a To'Latino. `servicio` = esa parte (payments.service_cents), para que nadie la cuente como comisión del negocio. */
/* 9al-3 (BQ, plan alcohol §5.2) · alcohol: el pedido lleva alguna línea con alcohol (lo calcula el servidor de las líneas que va a guardar: 9al-5 lo conecta
   en pedir.ts y mercado.ts). Entonces el cobro sale A NOMBRE DEL NEGOCIO: on_behalf_of = su cuenta de cobro, que se lee AQUÍ de stripe_accounts (el llamador
   no elige la cuenta; si no es la misma que `cuenta`, o no puede cobrar, no se retiene nada). La retención va antes de guardar el pedido (si el banco dice
   que no, no hay pedido), así que la operación todavía no existe para leer operations.alcohol: la base lo cierra al confirmar (0441, payments_alcohol_obo:
   un pedido con alcohol cuyo cobro no salió a nombre del negocio, o uno sin alcohol que sí, no se guarda). La comisión y el cargo de servicio son los de
   siempre (F4, 13 dic: iguales mientras contesta el abogado; el valor separado lo trae 0444). Sin alcohol, lo de siempre byte a byte. */
export async function retenerPedido(x: { negocio: string; cuenta: string; clave: string; total: number; subtotal: number; pm: string; userId: string; numero: string; tipo?: "ped" | "merc" | "apt"; regla?: string | null; cargos?: number; alcohol?: boolean; bp?: number /* P-3 · la comisión de mayoreo, congelada en su pedido */; cartera?: Cartera | null /* C-7b · ya comprobada (carteras › carteraVale) */ }, c: Q): Promise<Retencion & { comision: number; servicio: number; llave?: string /* con la que se retuvo: quien la suelte la da (ContextoSuelta) */ }> {
  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "cobros" }); // Seguridad · S-02 (0471): el motor de cobros; respeta lo ya declarado
  // 23 dic (TAR-1) · La tarjeta sigue guardada y es de quien paga: comida, mercado, tienda (apartado, envío, encargo) y las cuotas del plan pasan por aquí.
  const tv = await tarjetaParaCobrar(x.userId, x.pm);
  if (!tv.ok) return { ...tv, comision: 0, servicio: 0 };
  const tipo = x.tipo ?? "ped", cargos = Math.max(0, Math.round(x.cargos ?? 0));
  const com = x.bp != null ? Math.max(0, Math.floor((Math.round(x.subtotal) * x.bp + 5000) / 10000)) : tipo === "apt" ? await comision(c, tipo, x.subtotal) : await comisionDeRegla(c, tipo, x.subtotal, x.regla ?? null);
  const fee = Math.min(com + cargos, x.total), servicio = Math.min(cargos, fee);
  const aNombreDe = x.alcohol === true ? await vendedorDelNegocio(c, x.negocio) : null;
  if (x.alcohol === true && aNombreDe !== x.cuenta) return { ok: false, codigo: "a_nombre_de", mensaje: { es: "Este negocio no puede cobrar este pedido ahora. Prueba más tarde o elige otro.", en: "This business cannot charge this order right now. Try later or choose another." }, comision: fee, servicio };
  // 9dd-10 · La misma clave con OTRO monto (una pantalla que no cambió su clave al cambiar el total): la verificación del banco de antes (3-D Secure) no se
  // reusa, porque sería dar por retenido un monto que la persona ya no ve; se suelta y queda anotada ('soltada') y la pasarela hace un intento nuevo con
  // otra llave (verificacionPrevia: la última ya no está viva). Si Stripe no la suelta, no se sigue. Guardián claveNuevaConOtroMonto.
  // 9al-3 · Con alcohol, la llave lleva el vendedor (pasarela › llaveDeVendedor): la verificación de antes se busca con esa misma llave.
  const llana = `ord-${x.clave}-${x.pm.slice(-24)}`, base = llaveDeVendedor(llana, aNombreDe);
  const vieja = (await c.query<{ pi: string; amt: number }>(
    `select a.pi, a.amount_cents as amt from payment_actions a where a.base_idem = $1::text and a.user_id = $2::uuid and a.kind = 'en_sesion' and a.status in ('pendiente', 'verificada')
        and a.amount_cents <> $3::int and not exists (select 1 from payments p where p.stripe_payment_intent = a.pi) order by a.created_at desc limit 1`, [base, x.userId, x.total])).rows[0];
  if (vieja && (await soltarVerificacion(vieja.pi, { que: { es: `Verificación del banco de ${x.numero} con otro monto (${money(vieja.amt)}; ahora ${money(x.total)})`, en: `Bank verification of ${x.numero} for another amount (${money(vieja.amt)}; now ${money(x.total)})` },
    monto: vieja.amt, persona: x.userId, negocio: x.negocio, luego: "sigue", ultimo: false })).e !== "liberada")
    return { ok: false, codigo: "red", mensaje: { es: "Tu banco no respondió. Prueba de nuevo en un momento.", en: "Your bank did not respond. Try again in a moment." }, comision: fee, servicio };
  // 9al-3 · La misma clave con OTRO vendedor (el carrito ganó o perdió el alcohol): la verificación viva de la otra forma de la llave (con o sin el
  // vendedor, con cualquier monto) tampoco se reusa: se suelta igual (anotada 'soltada') y, si no se suelta, no se sigue.
  const otraLlave = aNombreDe ? llana : llaveDeVendedor(llana, x.cuenta);
  const deOtroVendedor = (await c.query<{ pi: string; amt: number }>(
    `select a.pi, a.amount_cents as amt from payment_actions a where a.base_idem = $1::text and a.user_id = $2::uuid and a.kind = 'en_sesion' and a.status in ('pendiente', 'verificada')
        and not exists (select 1 from payments p where p.stripe_payment_intent = a.pi) order by a.created_at desc limit 1`, [otraLlave, x.userId])).rows[0];
  if (deOtroVendedor) {
    const suelta = await soltarVerificacion(deOtroVendedor.pi, { que: { es: `Verificación del banco de ${x.numero} a nombre de otro vendedor (${money(deOtroVendedor.amt)})`, en: `Bank verification of ${x.numero} under another seller (${money(deOtroVendedor.amt)})` },
      monto: deOtroVendedor.amt, persona: x.userId, negocio: x.negocio, luego: "sigue", ultimo: false });
    if (suelta.e !== "liberada") return { ok: false, codigo: "red", mensaje: { es: "Tu banco no respondió. Prueba de nuevo en un momento.", en: "Your bank did not respond. Try again in a moment." }, comision: fee, servicio };
  }
  const cliente = await pasarela.cliente(x.userId, x.pm).catch(() => null);
  // 9k · Con quien paga: si el banco pide 3-D Secure, la verificación queda a su nombre y la pantalla la completa en la hoja (lib/pagos/verificacion.ts).
  const r = await pasarela.retener({ centavos: x.total, comision: fee, destino: x.cuenta, pm: x.pm, cliente, idem: `ord-${x.clave}-${x.pm.slice(-24)}` /* = base: otra tarjeta = otro intento; la misma = idempotente */, meta: { order: x.numero, business_id: x.negocio },
    ...(x.cartera ? { cartera: x.cartera } : {}),
    ...(aNombreDe ? { aNombreDe } : {}), usuario: { id: x.userId, negocio: x.negocio } });
  // 9al-3 · La pasarela misma contesta a nombre de quién salió (aNombreDe, solo con alcohol): se anota con el resultado (registrarRetencion).
  return { ...r, comision: fee, servicio, llave: base };
}
/* 9al-3 · La llave de un cobro a nombre de un vendedor: LA MISMA forma que pasarela › llaveDeVendedor (guardián alcoholDinero; aquí sin importarla, para
   que las pruebas que cambian la pasarela por un doble sigan cargando cobros.ts igual). */
const llaveDeVendedor = (idem: string, obo: string | null) => (obo ? `${idem}-a-${obo}` : idem);
/* 9al-3 · La cuenta de cobro del negocio que puede cobrar ahora (la del vendedor de registro de un pedido con alcohol); null si no tiene o no cobra. */
async function vendedorDelNegocio(c: Q, negocio: string): Promise<string | null> {
  const a = (await c.query<{ acct: string }>(`select cuenta as acct from negocio_cuenta_cobro($1) where cobra`, [negocio])).rows[0]?.acct ?? null;
  return pasarela.cuentaUsable(a);
}
/* 9al-3 · El vendedor de registro de una operación: el on_behalf_of de su PRIMER cobro (null = To'Latino, lo de siempre). Toda retención posterior del
   mismo pedido (el extra por peso del mercado: 9al-5; un cobro fuera de sesión) lo hereda con `aNombreDe`: un pedido no cambia de vendedor a mitad (la base
   lo exige: 0441). */
export async function vendedorDeOperacion(c: Q, opId: string): Promise<string | null> {
  return (await c.query<{ obo: string | null }>(`select stripe_on_behalf_of as obo from payments where operation_id = $1::bigint order by id limit 1`, [opId])).rows[0]?.obo ?? null;
}
/* DF · La persona aceptó menos antes del cobro: lo que se va a cobrar, la comisión y la parte del cargo de servicio bajan juntos en lo retenido. */
export async function bajarLoRetenido(c: Q, opId: string, total: number, comision: number, servicio: number): Promise<void> {
  await c.query(`update payments set amount_cents = $2, fee_cents = least($3::int, $2::int), service_cents = least($4::int, $3::int, $2::int), updated_at = now()
    where operation_id = $1::bigint and kind = 'full' and status = 'held'`, [opId, total, comision, servicio]);
}
export async function registrarRetencion(c: Q, x: { /* C-7b */ cartera?: Cartera | null; opId: string; userId: string; negocio: string; city: string | null; total: number; comision: number; r: Extract<Retencion, { ok: true }>; pm?: string; kind?: "full" | "deposit" | "extra"; servicio?: number; /* MER-0a · el número de esta retención entre las de su tipo */ seq?: number; /* F-2 · el cobro se queda en la plataforma con el grupo de su venta */ grupo?: string }) {
  // Seguridad · S-02 (0471) · El cobro y la tarjeta son de quien paga (RLS): ANTES de anotarlo, si la transacción aún no declara a nadie, declara a esa
  // persona (nunca cambia otra). Después del insert no servía: sin declaración, la base no deja escribir el cobro.
  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { usuario: x.userId });
  await c.query(
    `insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method, seq, service_cents, stripe_on_behalf_of, card_fingerprint)
     values ($1::bigint, $2, $3, $4, $11, 'card', $5, $6, $6, $7, 'held', $8, $9, now(), $10, $12, $16, $14, $15, $13)`,
    [x.opId, x.userId, x.negocio, x.city, x.r.pi, x.total, x.comision, x.r.marca, x.r.ultimos4, x.r.pi.startsWith("pi_sim_"), x.kind ?? "full", x.pm && /^pm_[A-Za-z0-9_]{3,200}$/.test(x.pm) ? x.pm : null,
     x.r.huella && /^[A-Za-z0-9_]{6,64}$/.test(x.r.huella) ? x.r.huella : null, Math.max(0, Math.min(x.servicio ?? 0, x.comision)),
     // 9al-3 · A nombre de quién salió (lo que contestó la pasarela: solo con alcohol); la base comprueba al confirmar que es el del pedido (0441).
     x.r.aNombreDe ?? null, x.seq ?? 1]);
  if (x.cartera) await c.query(`update payments set cartera = $2 where stripe_payment_intent = $1 and operation_id = $3::bigint and status = 'held'`, [x.r.pi, x.cartera, x.opId]); // C-7b
  if (x.grupo) await c.query(`update payments set transfer_group = $2 where stripe_payment_intent = $1 and operation_id = $3::bigint and status = 'held'`, [x.r.pi, x.grupo, x.opId]);
  await c.query(`update operations set pay_status = 'held' where id = $1::bigint`, [x.opId]);
  // La última tarjeta guardada que pagó queda como predeterminada (la que se rechazó deja de serlo).
  if (!x.pm) return;
  // Seguridad · S-02 (0466) · La tarjeta es de quien paga (RLS): si la transacción ya declaró a otra identidad (un negocio), la base no deja tocarla y el
  // update daría 0 filas sin avisar. Se nota en el log de errores (el cobro ya quedó anotado; solo la predeterminada no cambia).
  const quien = (await c.query<{ ok: boolean }>(`select coalesce(acceso_ve_todo() or acceso_usuario() = $1::uuid, false) as ok`, [x.userId])).rows[0];
  if (!quien?.ok) { console.error(`[cobro] operación ${x.opId}: la tarjeta de la persona no se marcó como predeterminada (la transacción declara a otra identidad)`); return; }
  await dejarPredeterminada(c, x.userId, x.pm);
}
/* C-10 · Un cobro con la tarjeta guardada que ya pasó, del pedido que nace con él (la comida por semana): entra cobrado, con su comisión y su cargo de servicio. */
export async function anotarCobrado(c: PoolClient, x: { op: string; uid: string; negocio: string; ciudad: string | null; pi: string; monto: number; fee: number; servicio: number; marca: string | null; l4: string | null; pm: string }): Promise<void> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: x.uid });
  await c.query(
    `insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, service_cents, status, card_brand, card_last4, captured_at, simulated, payment_method)
     select $1::bigint, $2, $3, $4, 'full', 'card', $5, $6, $6, $7, $8, 'captured', coalesce($9, t.marca), coalesce($10, t.l4), now(), $11, $12 from (select 1) z left join tarjeta_resumen($12) t on true`,
    [x.op, x.uid, x.negocio, x.ciudad, x.pi, x.monto, x.fee, Math.max(0, Math.min(x.fee, x.servicio)), x.marca, x.l4, x.pi.startsWith("pi_sim_"), x.pm]);
}
/* LA regla de la predeterminada (una sola copia): la tarjeta guardada que pagó queda como predeterminada y las demás dejan de serlo. La usan registrarRetencion y los
   boletos (lib/boletos.ts, que anotan su cobro aparte). La transacción ya declara a la persona (o al sistema). Guardián boletosDineroJusto. */
export async function dejarPredeterminada(c: Q, userId: string, pm: string) {
  await c.query(`update payment_methods set is_default = (stripe_pm_id = $2) where user_id = $1 and status = 'active' and exists (select 1 from payment_methods where user_id = $1 and stripe_pm_id = $2 and status = 'active')`, [userId, pm]);
}

/* COM-24 · Una tarjeta guardada que el banco rechazó y nunca ha pagado nada no queda elegida para la próxima: sigue en la lista, y pasa a serlo la última que sí pagó (si hay). */
export async function tarjetaRechazada(userId: string, pm: string): Promise<void> {
  await qAcceso({ usuario: userId }, `with mala as (select user_id from payment_methods m where m.user_id = $1::uuid and m.stripe_pm_id = $2 and m.status = 'active' and m.is_default
        and not exists (select 1 from payments p where p.user_id = m.user_id and p.payment_method = m.stripe_pm_id and p.status <> 'failed')),
      buena as (select m.id from payment_methods m where m.user_id = $1::uuid and m.stripe_pm_id <> $2 and m.status = 'active'
        and exists (select 1 from payments p where p.user_id = m.user_id and p.payment_method = m.stripe_pm_id and p.status <> 'failed') order by m.id desc limit 1)
    update payment_methods m set is_default = coalesce(m.id = (select id from buena), false) where m.user_id = $1::uuid and m.status = 'active' and exists (select 1 from mala)`, [userId, pm])
    .catch((e) => console.error(`[cobro] la tarjeta rechazada sigue como predeterminada: ${String((e as Error)?.message ?? e).slice(0, 160)}`));
}

async function evento(c: Q, opId: string, kind: string, note: { es: string; en: string }) {
  await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, $2, 'system', $3::jsonb)`, [opId, kind, JSON.stringify(note)]);
}
import { usd as money } from "./dinero-comun";
import { parteDelNegocio } from "./drive-dinero-calculo";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { PAGO_DE_SILLA, SILLA_VISTA, type SillaVista } from "./dinero-silla";
import { DEL_BANCO, EN_DISPUTA, msgDuda, quedaDe, type Duda } from "./cobro-queda";
/* Cómo se nombra y a dónde lleva una operación en los avisos de dinero: pedido #1051 o cita C-4801. */
/* S-82 · Con su deuda sin decir (lib/devolucion-sola.ts), lo del dinero lo dice el aviso de la operación: uno solo, nunca «liberamos» o «te devolvimos» aparte. */
const sinDecir = async (op: string) => !!(await db().query(`select 1 from refund_dues where operation_id = $1::bigint and told_at is null limit 1`, [op])).rowCount;
export const refDe = (kind: string, num: string) => kind === "appointment"
  ? { num, href: `/cita/${num}`, ref: ["appointment", num] as [string, string] }
  : kind === "market_order" ? { num, href: `/mercado/${num}`, ref: ["order", num] as [string, string] }
  : kind === "hold" ? { num, href: `/apartado/${num}`, ref: ["apartado", num] as [string, string] }
  : kind === "party" ? { num, href: `/fiesta/${num}`, ref: ["party", num] as [string, string] }
  : kind === "trip" ? { num, href: `/viaje/${num}`, ref: ["trip", num] as [string, string] }
  : kind === "night" ? { num, href: `/noche/${num}`, ref: ["night", num] as [string, string] }
  : kind === "tickets" ? { num, href: `/eventos/orden/${num}`, ref: ["tickets", num] as [string, string] }
  : kind === "private_event" ? { num, href: `/privado/${num}`, ref: ["private_event", num] as [string, string] }
  : kind === "enrollment" ? { num, href: `/insc/${num}`, ref: ["enrollment", num] as [string, string] }
  : kind === "rental" ? { num, href: `/renta/${num}`, ref: ["renta", num] as [string, string] }
  : kind === "plan" ? { num, href: `/plan/${num}`, ref: ["plan", num] as [string, string] }
  : { num: `#${num}`, href: `/pedido/${num}`, ref: ["order", num] as [string, string] };

/* Cobrar lo retenido de una operación (el negocio aceptó).
   25 nov (regla 13) · Devuelve lo que contestó la pasarela (null: no había nada retenido), para quien tiene que decir algo si la captura no tuvo
   respuesta (la cancelación tarde del viaje y del evento privado: alertarCapturaTarde). Quien no lo mira sigue igual: el barrido la vuelve a intentar. */
export async function cobrarOperacion(opId: string): Promise<{ ok: true } | { ok: false; codigo: string } | null> {
  const p = (await qAcceso<{ id: string; pi: string; amount: number; fee: number; plataforma: boolean }>({ sistema: "cobros" }, 
    `select id::text, stripe_payment_intent as pi, amount_cents as amount, fee_cents as fee, transfer_group is not null as plataforma from payments where operation_id = $1::bigint and kind in ('full', 'deposit') and status = 'held'`, [opId])).rows[0];
  if (!p) return null;
  // F-2 · Un cobro que se queda en la plataforma (transfer_group) se captura siempre por su camino: sin destino ni comisión en la captura.
  const r = p.plataforma ? await pasarela.capturarPlataforma(p.pi, p.amount) : await pasarela.cobrar(p.pi, p.amount, p.fee);
  if (!r.ok) {
    const codigo = r.codigo ?? "error";
    const anotado = await qAcceso({ sistema: "cobros" }, `update payments set failure_code = $2, updated_at = now() where id = $1 and status = 'held' and stripe_payment_intent = $3`, [p.id, codigo, p.pi]);
    if (!anotado.rowCount) return { ok: false, codigo: "cambio" }; // 25 dic · mientras se preguntaba, la persona puso otra tarjeta (o ya se soltó): ese «no» era de la de antes
    // 25 nov · Un intento que Stripe ya no deja cobrar (cancelado, vencido): no se cobró ni se va a poder; el barrido ya no lo reintenta (repararPagos) y
    // el equipo de dinero lo sabe, una vez por cobro (hold_stuck cobrar:<cobro>; se cierra sola cuando el cobro deja de estar retenido).
    // 25 nov (revisión de 483a3af) · Solo de lo aceptado (alertarNoSeCobra mira la operación): la captura tarde de una cancelación (viaje, evento privado)
    // que ya no se deja cobrar no es un problema, la retención se suelta acto seguido. Y el barrido lo deja de reintentar solo con su alerta anotada.
    if (CAPTURA_TERMINAL.has(codigo)) await alertarNoSeCobra(opId, p.id, p.amount, codigo);
    if (CAPTURA_TERMINAL.has(codigo)) await (await import("./pedido-sin-cobro")).decirSinCobro(opId); // 25 dic · y en un pedido, quien pidió y el negocio, una vez
    return { ok: false, codigo };
  }
  // 25 nov · Ya estaba capturado (un reintento o una respuesta perdida): se anota lo que Stripe capturó de verdad (r.cobrado), no lo que se pidió.
  const real = r.cobrado ?? p.amount;
  const tocada = await tx(async (c) => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "cobros" }); // Seguridad · S-02 (0471)
    const u = await c.query(`update payments set status = 'captured', amount_cents = $2, fee_cents = least(fee_cents, $2), captured_at = now(), failure_code = null, updated_at = now() where id = $1 and status = 'held'`, [p.id, real]);
    if (!u.rowCount) return false;
    await c.query(`update operations set pay_status = 'captured' where id = $1::bigint`, [opId]);
    await evento(c, opId, "payment_captured", { es: `Se cobraron ${money(real)} en la tarjeta`, en: `${money(real)} charged to the card` });
    return true;
  });
  // 25 nov (revisión de 621f214) · Otro monto que el pedido (Stripe ya lo había capturado): el equipo de dinero lo sabe (dinero-alertas › alertarOtroMonto).
  if (tocada) await (await import("./dinero-alertas")).alertarOtroMontoPago(p.id, p.amount, r.cobrado);
  // 1 ene 2027 · Pasó a recoger mientras se cobraba el total de antes: el envío y la propina vuelven (lib/pasar-a-recoger.ts); si aquí no sale, el barrido lo repite.
  if (tocada) await (await import("./pasar-a-recoger")).devolverLoDeRecoger(opId).catch((e) => console.error(`[recoger] pedido ${opId}: espera al barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  // 25 dic · Un pedido ya entregado que se cobra después (el reintento): su recibo sale ahora, cuando se cobró (al entregar no salió). Uno por pedido.
  if (tocada) await (await import("./correo/recibos")).reciboPedido(opId).catch(() => undefined);
  return { ok: true };
}
/* 25 nov · Lo que Stripe contesta a una captura cuando el intento ya no se deja cobrar (nunca más: cancelado, sin tarjeta, la autorización venció). */
export { CAPTURA_TERMINAL };
/* 25 nov (revisión de 483a3af) · Solo si la operación sigue aceptada (confirmed o done): la captura tarde de una cancelación pasa por aquí con la operación
   ya cancelada, y su retención se suelta acto seguido (decir «resuélvelo» de eso confundía). Si la alerta no se anota, queda en el registro (nunca se traga)
   y repararPagos (y repararApartados, P-1) lo sigue reintentando: lo excluye solo con la alerta cobrar:<cobro> anotada. Guardián liberarMira. */
export async function alertarNoSeCobra(opId: string, pid: string, amt: number, codigo: string) {
  try {
    const o = (await db().query<{ num: string; st: string; biz: string | null; city: string | null }>(`select o.number as num, o.status as st, o.business_id as biz, o.city_id as city from operations o where o.id = $1::bigint`, [opId])).rows[0];
    if (!o || !["confirmed", "done"].includes(o.st)) return;
    await (await import("./dinero-alertas")).alertarOReabrir("hold_stuck", `cobrar:${pid}`, { monto: amt, negocio: o.biz, ciudad: o.city, detalle: {
      es: `${o.num}: lo retenido (${money(amt)}) ya no se deja cobrar (Stripe: ${codigo}). No se cobró nada y el barrido ya no lo reintenta: resuélvelo con el negocio y la persona.`,
      en: `${o.num}: the hold (${money(amt)}) can no longer be charged (Stripe: ${codigo}). Nothing was charged and the sweep no longer retries it: sort it out with the business and the person.` } });
  } catch (e) { console.error(`[cobrar] operación ${opId}: la alerta cobrar:${pid} no se anotó (el barrido lo reintenta): ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}
/* 25 nov · Lo que la pasarela contesta a una captura SIN decir si salió (sin respuesta, error de Stripe, en curso): no se sabe si se cobró. Cualquier
   otro código es un «no» claro (cancelado, vencido, sin clave): no se cobró. */
const CAPTURA_SIN_RESPUESTA = new Set(["red", "api_error", "error", "rate_limit", "rate_limit_error", "lock_timeout", "idempotency_key_in_use", "idempotency_error", "processing"]);
export const capturaSinRespuesta = (r: { ok: true } | { ok: false; codigo: string } | null): r is { ok: false; codigo: string } => !!r && !r.ok && CAPTURA_SIN_RESPUESTA.has(r.codigo);

/* Liberar lo retenido (el pedido no se dio). Avisa a la persona.
   25 nov (9v, cuarta tanda) · Dice qué pasó: «liberada» (se soltó, aquí o ya lo había hecho otro), «nada» (no había nada retenido) o «fallo» (la pasarela
   no la soltó: sigue retenida; el barrido, repararPagos, la vuelve a soltar). Quien tiene que decirle algo a la persona lo mira (devolverAlCancelar).
   25 nov (regla 13, LAUNCH g) · O «cobrada»: Stripe ya la había cobrado y la base no lo sabía (pasarela.liberar mira el intento). El cobro queda
   'captured' con lo que Stripe capturó de verdad, nunca 'released' con el dinero cobrado; la alerta al equipo la pone soltarRetencion. */
export async function liberarOperacion(opId: string): Promise<"liberada" | "nada" | "fallo" | "cobrada"> {
  const p = (await qAcceso<{ id: string; pi: string; amount: number; uid: string; num: string; kind: string }>({ sistema: "cobros" }, 
    `select p.id::text, p.stripe_payment_intent as pi, p.amount_cents as amount, p.user_id::text as uid, o.number as num, o.kind from payments p join operations o on o.id = p.operation_id
      where p.operation_id = $1::bigint and p.kind in ('full', 'deposit') and p.status = 'held'`, [opId])).rows[0];
  if (!p) return "nada";
  const r = await pasarela.liberar(p.pi).catch((): Liberacion => ({ ok: false, codigo: "error" }));
  if (!r.ok && r.cobrado !== undefined) {
    const cobrado = r.cobrado;
    const tocada = await tx(async (c) => {
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "cobros" }); // Seguridad · S-02 (0471)
      const u = await c.query(`update payments set status = 'captured', amount_cents = $2, fee_cents = least(fee_cents, $2), captured_at = coalesce(captured_at, now()), failure_code = null, updated_at = now()
                                where id = $1 and status = 'held'`, [p.id, cobrado]);
      if (!u.rowCount) return false;
      await c.query(`update operations set pay_status = 'captured' where id = $1::bigint`, [opId]);
      await evento(c, opId, "payment_captured", { es: `No se pudo soltar la retención: Stripe ya había cobrado ${money(cobrado)} en la tarjeta`, en: `The hold could not be released: Stripe had already charged ${money(cobrado)} to the card` });
      return true;
    });
    if (tocada) return "cobrada";
    // Otro la cambió mientras tanto: se dice lo que dice la base ahora, nunca lo supuesto.
    const st = (await qAcceso<{ st: string }>({ sistema: "cobros" }, `select status as st from payments where id = $1::bigint`, [p.id])).rows[0]?.st;
    return st === "captured" || st === "partially_refunded" || st === "refunded" ? "cobrada" : st === "released" ? "liberada" : "fallo";
  }
  if (!r.ok) return "fallo";
  const hecho = await tx(async (c) => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "cobros" }); // Seguridad · S-02 (0471)
    const u = await c.query(`update payments set status = 'released', released_at = now(), updated_at = now() where id = $1 and status = 'held'`, [p.id]);
    if (!u.rowCount) return false;
    await c.query(`update operations set pay_status = 'released' where id = $1::bigint`, [opId]);
    await evento(c, opId, "payment_released", { es: `Se liberaron ${money(p.amount)} retenidos`, en: `${money(p.amount)} held was released` });
    return true;
  });
  const R = refDe(p.kind, p.num);
  if (hecho && !(await sinDecir(opId))) await (await import("./avisos")).avisar(p.uid, "pay_released", { monto: money(p.amount), num: R.num }, { href: R.href, ref: R.ref });
  return "liberada";
}

/* 25 nov (9v, quinta tanda) · Soltar lo retenido y decir qué pasó, para TODO el que suelta (vence, «No hay mesa», «No me sirve», el mercado no acepta, el
   apartado se cancela, el barrido): «liberada» (se soltó, aquí o ya lo había hecho otro), «nada» (no había nada retenido) o «retenida» (la pasarela no la
   soltó: sigue en la tarjeta; el barrido, repararPagos, la vuelve a soltar). Si quedó retenida, UNA alerta hold_stuck al equipo de dinero por cobro (sujeto
   liberar:<cobro>; se cierra sola cuando el cobro deja de estar retenido: dinero-alertas › cerrarAlertasResueltas). Antes cada uno tiraba lo que contestaba
   liberarOperacion y el aviso decía «Se liberó tu depósito» aunque Stripe no la hubiera soltado. Quien avisa lo mira (lib/devolucion-cancelar.ts ›
   sinSoltarCliente / sinSoltarNegocio). Guardián devueltoSoloSiSalio (11). */
/* 25 nov (revisión de 00ac9b7) · La regla de la cancelación TARDE de quien pagó, cuando lo retenido resultó cobrado en Stripe (la captura tarde sí salió
   aunque no contestó, o la base falló después del «sí»): viaje → se queda la mitad (cobroMitad) y se pide la devolución del resto con la llave de la
   cancelación (vcx-<número>: la misma devolución aunque la pida otro); evento privado → el depósito se queda con el restaurante (perdio). Lo llama
   soltarRetencion, la suelte quien la suelte (la cancelación misma o el barrido). Cualquier otra cosa: null (la alerta pide revisarlo). */
/* 25 nov (revisión de 621f214) · Si la cancelación y el barrido la encuentran cobrada los dos, el segundo llega con la devolución vcx- del primero ya hecha:
   la mitad es lo que de verdad queda cobrado, hasta la mitad del total: min(floor(tot / 2), amt − ref), como reglaTardeLeida (revisión de efe56b9: contar
   la de la llave como no hecha decía «se quedó la mitad» aunque se hubiera devuelto de más), y devolverAlCancelar, sin nada más que devolver, dice lo que pasó con la de la llave
   (hecha · en camino · fallida), nunca «nada»: el aviso diría «Se cobró la mitad» sin «te devolvimos». Guardián liberarMira. */
async function reglaTardeConLoCobrado(opId: string): Promise<import("./devolucion-cancelar").ReglaTarde | null> {
  const o = (await qAcceso<{ kind: string; num: string; st: string; cr: string | null; by: string | null; tot: number; uid: string; pid: string; amt: number; ref: number; pst: string }>({ sistema: "cobros" }, 
    `select o.kind, o.number as num, o.status as st, o.cancel_reason as cr, o.cancelled_by as by, o.total_cents as tot, o.user_id::text as uid,
            p.id::text as pid, p.amount_cents as amt, p.refunded_cents as ref, p.status as pst
       from operations o join payments p on p.operation_id = o.id and p.kind in ('full', 'deposit') where o.id = $1::bigint order by p.id desc limit 1`, [opId])).rows[0];
  if (!o || o.st !== "cancelled" || o.by !== "user" || o.cr !== "tarde" || !["captured", "partially_refunded"].includes(o.pst)) return null;
  if (o.kind === "trip") {
    const mitad = Math.min(Math.floor(o.tot / 2), Math.max(0, o.amt - o.ref));
    // 25 nov (revisión de ae940a7) · reglaCobradaAt: la marca de que la regla se empezó a aplicar por lo cobrado, ANTES de mover dinero: si el proceso muere
    // después (sin aviso ni alerta cobrada:), barrerCobradasTarde la encuentra por ella y la completa.
    await db().query(`update operations set details = details || jsonb_build_object('cobroMitad', $2::int, 'reglaCobradaAt', coalesce(details->'reglaCobradaAt', to_jsonb(now()))) where id = $1::bigint`, [opId, mitad]);
    // 25 nov (revisión de 90170a1) · Si la devolución de la llave ya se pidió, no se vuelve a pedir: la que FALLÓ se renombra «vcx-<número>~fallida-<id>»
    // (devolverPago no la reconocería y mandaría otra), la resuelta a mano conserva su llave (manual_at en su misma fila: devDeLaLlave la dice hecha), la
    // hecha ya está en lo devuelto y la que va en camino la termina su barrido. La que ni se pudo anotar (refund_stuck cancelacion:vcx-<número>) la tiene el equipo de dinero en su alerta y la puede
    // devolver a mano: pedirla otra vez la devolvería dos veces. Se dice como está, sin mover dinero. Guardián liberarMira.
    // 25 nov (revisión de 51a794d) · Lo que «no salió» se dice según lo que de verdad falta devolver (segunLoDevuelto): si el equipo ya la devolvió a mano,
    // «hecha», nunca «no salió» ni «$0.00».
    const previa = await devDeLaLlave(o.pid, `vcx-${o.num}`);
    if (previa) return { queda: mitad, dev: segunLoDevuelto(previa, o.amt - o.ref - mitad, o.ref) };
    // 26 nov (revisión de 5255ce2, M1) · Sin fila, lo que se pidió es el monto de su refund_stuck (devolverAlCancelar la anota con lo que faltaba devolver).
    const atascada = (await db().query<{ pedido: number }>(`select amount_cents::int as pedido from money_alerts where kind = 'refund_stuck' and subject_id = $1`, [`cancelacion:vcx-${o.num}`])).rows[0];
    if (atascada) return { queda: mitad, dev: segunLoDevuelto({ e: "fallida", monto: Math.max(0, atascada.pedido) }, o.amt - o.ref - mitad, o.ref) };
    const dev = await devolverAlCancelar({ id: opId, pay: o.pst, pid: o.pid, amount: o.amt, refunded: o.ref },
      { actorId: o.uid, motivo: "Cancelación tarde: se cobra la mitad", idem: `vcx-${o.num}`, por: "policy", seQueda: mitad });
    return { queda: mitad, dev };
  }
  if (o.kind === "private_event") {
    await db().query(`update operations set details = details || jsonb_build_object('perdio', true, 'reglaCobradaAt', coalesce(details->'reglaCobradaAt', to_jsonb(now()))) where id = $1::bigint`, [opId]);
    return { queda: Math.max(0, o.amt - o.ref), dev: null };
  }
  return null;
}
/* 25 nov (revisión de 51a794d) · La devolución de la llave que «no salió» (su fila fallida, o sin fila con su refund_stuck) dicha según lo que de verdad
   falta devolver del cobro (falta = amt − ref − lo que se queda): si ya no falta nada (el equipo la devolvió a mano, fuera de su fila), «hecha» con lo devuelto
   del cobro (sin nada devuelto, «nada»), nunca «la devolución de $X no salió» ni «$0.00»; si falta, «fallida» con lo que de verdad falta (hasta lo que se
   pidió). Lo demás (hecha, en camino) tal cual. La usan la regla y su relectura. Guardián liberarMira.
   26 nov (revisión de 5255ce2, M1) · «hecha» dice lo que tocaba devolver por ESTA cancelación: min(lo devuelto, lo pedido) (dev.monto: la fila fallida o su
   refund_stuck); refunded_cents es del cobro entero e incluye lo devuelto antes por otro motivo. Si no se sabe lo pedido (monto 0), «nada» con la marca
   cuadrar: a quien pagó no se le dice una cifra, y la alerta dice «ya no falta nada por devolver: revisa que cuadre». */
type DevCuadrar = import("./devolucion-cancelar").DevCancelar & { cuadrar?: true };
function segunLoDevuelto(dev: import("./devolucion-cancelar").DevCancelar, falta: number, ref: number): import("./devolucion-cancelar").DevCancelar {
  if (dev.e !== "fallida") return dev;
  if (falta <= 0) { const r: DevCuadrar = ref <= 0 ? { e: "nada", monto: 0 } : dev.monto > 0 ? { e: "hecha", monto: Math.min(ref, dev.monto) } : { e: "nada", monto: 0, cuadrar: true }; return r; }
  return { e: "fallida", monto: dev.monto > 0 ? Math.min(dev.monto, falta) : falta };
}
/* 25 nov (revisión de 483a3af) · «cobrada» por relectura (devolverAlCancelar): otro (el barrido) soltó primero, encontró la retención cobrada y aplicó la
   regla (reglaTardeConLoCobrado). Aquí se LEE lo que aplicó, sin volver a mover dinero: viaje → lo que se queda (lo que queda cobrado, amt − ref,
   hasta la mitad del total: la misma cuenta que reglaTardeConLoCobrado) y lo que pasó con la devolución de la llave vcx-<número>
   (hecha · en camino · fallida; sin fila todavía: null, su aviso pay_refund sale al cerrarla); evento privado → lo que queda cobrado. cobroMitad se vuelve
   a escribir con lo que se queda: la cancelación que perdió la carrera lo había dejado en 0 (leyó el cobro retenido). Cualquier otra cosa: null. */
async function reglaTardeLeida(opId: string): Promise<import("./devolucion-cancelar").ReglaTarde | null> {
  const o = (await qAcceso<{ kind: string; st: string; cr: string | null; by: string | null; tot: number; amt: number; ref: number; pst: string; rst: string | null; ramt: number | null; rmano: boolean | null; atascada: number | null }>({ sistema: "cobros" }, 
    `select o.kind, o.status as st, o.cancel_reason as cr, o.cancelled_by as by, o.total_cents as tot, p.amount_cents as amt, p.refunded_cents as ref, p.status as pst,
            d.st as rst, d.amt as ramt, d.mano as rmano,
            (select a.amount_cents::int from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'cancelacion:vcx-' || o.number) as atascada
       from operations o join payments p on p.operation_id = o.id and p.kind in ('full', 'deposit')
       left join lateral (select r.status as st, r.amount_cents as amt, r.manual_at is not null as mano from refunds r
                           where r.payment_id = p.id and split_part(r.idem_key, '~fallida-', 1) = 'vcx-' || o.number order by r.id desc limit 1) d on true
      where o.id = $1::bigint order by p.id desc limit 1`, [opId])).rows[0];
  if (!o || o.st !== "cancelled" || o.by !== "user" || o.cr !== "tarde" || !["captured", "partially_refunded"].includes(o.pst)) return null;
  if (o.kind === "private_event") return { queda: Math.max(0, o.amt - o.ref), dev: null };
  if (o.kind !== "trip") return null;
  const queda = Math.min(Math.floor(o.tot / 2), Math.max(0, o.amt - o.ref));
  await db().query(`update operations set details = details || jsonb_build_object('cobroMitad', $2::int) where id = $1::bigint`, [opId, queda]);
  const m = o.ramt ?? 0;
  // 25 nov (revisión de 90170a1) · Sin fila pero con su refund_stuck (no se pudo ni anotar): fallida, con lo que faltaba devolver.
  // 26 nov (revisión de 5255ce2, M1) · Lo que se pidió es el monto de su refund_stuck (segunLoDevuelto acota «hecha» y «fallida» con él).
  const dev: import("./devolucion-cancelar").DevCancelar | null = !o.rst ? (o.atascada !== null ? { e: "fallida", monto: Math.max(0, o.atascada) } : null) : o.rst === "done" || o.rmano ? { e: "hecha", monto: m } : o.rst === "pending" ? { e: "en_camino", monto: m } : { e: "fallida", monto: m };
  // 25 nov (revisión de 51a794d) · Lo que «no salió» según lo que de verdad falta devolver (segunLoDevuelto), como la regla.
  return { queda, dev: dev && segunLoDevuelto(dev, o.amt - o.ref - queda, o.ref) };
}
/* 25 nov (revisión de 483a3af) · El aviso que dice lo cobrado de una cancelación tarde (lo que se queda el negocio), UNA vez por operación: lo reclama quien
   lo va a mandar (la cancelación misma, o el barrido que aplicó la regla después); el que llega segundo no lo manda. Lo que no dice lo cobrado («No se
   cobró nada, pero la retención todavía no se soltó») no lo reclama: después de ese, el barrido todavía dice lo que pasó.
   25 nov (revisión de efe56b9) · Solo si el barrido nunca lo reclamó (sin avisoCobroAt): si ya lo reclamó, el aviso es suyo aunque haya devuelto el reclamo
   (avisoCobro false con lo que falta): la parte que ya llegó (quien pagó) no se repite y lo que falta lo reintenta él (barrerCobradasTarde). Antes la
   cancelación que llegaba después de un reclamo devuelto mandaba los dos otra vez. */
export async function reclamarAvisoCobro(opId: string): Promise<boolean> {
  return !!(await db().query(`update operations set details = details || '{"avisoCobro":true}'::jsonb
     where id = $1::bigint and not coalesce((details->>'avisoCobro')::boolean, false) and not (details ? 'avisoCobroAt')`, [opId])).rowCount;
}
/* 25 nov (revisión de efe56b9) · Cuánto espera el barrido antes de cada reintento del aviso de lo que aplicó (minutos, cada vez más: el que no llegó en un
   minuto no llega por insistir cada minuto) y cuántos reintentos hay (uno por espera). Agotados, la alerta aviso:<cobro> (alertarAvisoTarde): el equipo de
   dinero se lo dice a la persona. Guardián liberarMira. */
export const AVISO_TARDE_ESPERA_MIN = [1, 5, 15, 60, 240];
export const AVISO_TARDE_INTENTOS = AVISO_TARDE_ESPERA_MIN.length;
/* 25 nov (revisión de 621f214) · El reclamo del aviso que manda el barrido, con lo que falta mandar (avisoCobroFalta: "cli" quien pagó, "neg" el negocio;
   la primera vez, los dos) y cuándo se reclamó (avisoCobroAt). Devuelve lo que falta, o null si otro lo tiene.
   25 nov (revisión de efe56b9) · La primera vez, solo si nadie lo reclamó nunca (ni la cancelación ni el barrido). retomar (el reintento de
   barrerCobradasTarde): el reclamo devuelto (avisoCobro false) con su espera cumplida (AVISO_TARDE_ESPERA_MIN[intentos]) y reintentos por delante, o el
   reclamado hace más de 10 minutos que sigue con algo pendiente (el proceso murió entre el reclamo y el envío: cuenta como un intento). Devuelve también
   avisoCobroAt tal como quedó: la escritura del resultado (devolverReclamo) solo se aplica si sigue igual (si otro lo retomó, el resultado es suyo).
   26 nov (revisión de efe56b9, e) · El reclamo atascado espera como los demás intentos: el intento que murió es el número intentos + 1 y se retoma pasada
   su espera, AVISO_TARDE_ESPERA_MIN[intentos + 1] desde que se reclamó (nunca menos de 10 minutos: antes no se sabe si murió). Cuenta UNA vez, al
   retomarlo (+1 aquí; el que retoma, si falla, suma el suyo en devolverReclamo). Si el que murió era el último (intentos ya en AVISO_TARDE_INTENTOS) no se
   retoma para mandarlo otra vez: barrerCobradasTarde lo da por agotado (atascadoAgotado) y abre la alerta aviso:<cobro>. Guardián liberarMira. */
type ReclamoAviso = { cli: boolean; neg: boolean; at: string };
async function reclamarAvisoTarde(opId: string, retomar: boolean): Promise<ReclamoAviso | null> {
  const r = (await db().query<{ falta: unknown; at: string }>(
    `update operations set details = details || jsonb_build_object('avisoCobro', true, 'avisoCobroAt', clock_timestamp(), 'avisoCobroFalta', coalesce(details->'avisoCobroFalta', '["cli","neg"]'::jsonb),
            'avisoCobroIntentos', coalesce((details->>'avisoCobroIntentos')::int, 0) + case when coalesce((details->>'avisoCobro')::boolean, false) then 1 else 0 end)
      where id = $1::bigint and ((not coalesce((details->>'avisoCobro')::boolean, false) and not (details ? 'avisoCobroAt'))
             or ($2::boolean and details ? 'avisoCobroFalta' and coalesce((details->>'avisoCobroIntentos')::int, 0) <= $3::int
                 and ((not coalesce((details->>'avisoCobro')::boolean, false)
                       and coalesce((details->>'avisoCobroAt')::timestamptz, '-infinity'::timestamptz) < now() - make_interval(mins => coalesce(($4::int[])[coalesce((details->>'avisoCobroIntentos')::int, 0)], 0)))
                   or (coalesce((details->>'avisoCobro')::boolean, false) and coalesce((details->>'avisoCobroIntentos')::int, 0) < $3::int
                       and coalesce((details->>'avisoCobroAt')::timestamptz, '-infinity'::timestamptz) < now() - make_interval(mins => greatest(10, coalesce(($4::int[])[coalesce((details->>'avisoCobroIntentos')::int, 0) + 1], 0)))))))
      returning details->'avisoCobroFalta' as falta, details->>'avisoCobroAt' as at`, [opId, retomar, AVISO_TARDE_INTENTOS, AVISO_TARDE_ESPERA_MIN])).rows[0];
  if (!r) return null;
  const f = Array.isArray(r.falta) ? r.falta : [];
  return { cli: f.includes("cli"), neg: f.includes("neg"), at: r.at };
}
/* 25 nov (revisión de efe56b9) · El resultado del aviso reclamado, SOLO si el reclamo sigue siendo el suyo (avisoCobroAt igual al del reclamo): todo quedó →
   sin nada pendiente; algo no quedó → devuelve el reclamo (avisoCobro false) con lo que falta y un intento más. Agotados los reintentos (o sin la regla
   para armar el aviso: sinRegla), la alerta aviso:<cobro>. Nunca tira. */
async function devolverReclamo(opId: string, num: string, c: ReclamoAviso, hecho: { cli: boolean; neg: boolean }, sinRegla = false) {
  try {
    if (hecho.cli && hecho.neg) {
      const u = await db().query(`update operations set details = details - 'avisoCobroFalta' where id = $1::bigint and details->>'avisoCobroAt' = $2::text`, [opId, c.at]);
      if (!u.rowCount) console.error(`[cobrada] ${num}: el aviso de lo que aplicó el barrido quedó, pero otro retomó el reclamo mientras tanto (no se anotó)`);
      return;
    }
    const quedan = [...(hecho.cli ? [] : ["cli"]), ...(hecho.neg ? [] : ["neg"])];
    const r = (await db().query<{ n: number }>(
      `update operations set details = details || jsonb_build_object('avisoCobro', false, 'avisoCobroFalta', $3::jsonb, 'avisoCobroIntentos', coalesce((details->>'avisoCobroIntentos')::int, 0) + 1)
        where id = $1::bigint and details->>'avisoCobroAt' = $2::text returning (details->>'avisoCobroIntentos')::int as n`, [opId, c.at, JSON.stringify(quedan)])).rows[0];
    if (!r) { console.error(`[cobrada] ${num}: el aviso de lo que aplicó el barrido no quedó (${quedan.join(", ")}) y otro retomó el reclamo mientras tanto`); return; }
    const agotado = r.n > AVISO_TARDE_INTENTOS;
    console.error(`[cobrada] ${num}: el aviso de lo que aplicó el barrido no quedó (${quedan.join(", ")}${sinRegla ? "; sin la regla para armarlo" : ""}): ${agotado ? "sin más reintentos (alerta aviso:)" : `el barrido lo vuelve a mandar en ${AVISO_TARDE_ESPERA_MIN[r.n - 1]} min`}`);
    if (agotado || sinRegla) await alertarAvisoTarde(opId, num, quedan, sinRegla ? "sin_regla" : "agotado");
  } catch (e) { console.error(`[cobrada] ${num}: lo que quedó del aviso no se anotó: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}
/* 25 nov (revisión de efe56b9) · La alerta propia del aviso de lo aplicado que no llegó (aviso:<cobro>, una vez por cobro, no se cierra sola): los
   reintentos se agotaron, o el aviso ya no se puede armar porque el cobro no está como lo dejó la regla (se devolvió o cambió después). Dice a quién no le
   llegó y remite a la alerta cobrada:<cobro> (lo aplicado). Nunca tira: lo que falla queda en el registro y el barrido la vuelve a intentar
   (barrerCobradasTarde: agotado sin su alerta).
   26 nov (revisión de efe56b9, d) · Se cierra sola (dinero-alertas › cerrarAlertasResueltas) si el aviso sale después: un reintento lo mandó (avisoCobro sin
   avisoCobroFalta; pasa con «sin_regla», que alerta en el primer intento y sigue reintentando). Agotada, no hay estado que mirar (lo que el equipo le dice
   a la persona no pasa por la app): quien se lo dijo la marca resuelta a mano, con su nota (docs/ayuda/admin-conciliacion.md).
   28 nov (0239) · Su tipo es notice_stuck («un aviso que no llegó»; antes hold_stuck, «una retención atascada», que no decía lo que pasó). */
async function alertarAvisoTarde(opId: string, num: string, quedan: string[], por: "agotado" | "sin_regla") {
  try {
    const p = (await qAcceso<{ id: string; amt: number; biz: string | null; city: string | null }>({ sistema: "cobros" }, 
      `select y.id::text, y.amount_cents as amt, y.business_id as biz, y.city_id as city from payments y where y.operation_id = $1::bigint and y.kind in ('full', 'deposit') order by y.id desc limit 1`, [opId])).rows[0];
    if (!p) return;
    const cli = quedan.includes("cli"), neg = quedan.includes("neg");
    const a: Msg = cli && neg ? { es: "ni a quien pagó ni al negocio", en: "neither the payer nor the business" } : cli ? { es: "a quien pagó", en: "the payer" } : { es: "al negocio", en: "the business" };
    const detalle: Msg = por === "agotado" ? {
      es: `${num}: el aviso con lo que aplicó el barrido en la cancelación tarde no le llegó ${a.es} después de ${AVISO_TARDE_INTENTOS} reintentos, y el barrido ya no lo manda. Díselo tú: lo aplicado está en la alerta cobrada:${p.id}.`,
      en: `${num}: the notice with what the sweep applied to the late cancellation did not reach ${a.en} after ${AVISO_TARDE_INTENTOS} retries, and the sweep no longer sends it. Tell them yourself: what was applied is in the cobrada:${p.id} alert.` } : {
      es: `${num}: el aviso con lo que aplicó el barrido en la cancelación tarde no se pudo armar: el cobro ya no está como lo dejó la regla (se devolvió o cambió después). No le llegó ${a.es}: revisa el cobro y díselo tú (lo aplicado: alerta cobrada:${p.id}).`,
      en: `${num}: the notice with what the sweep applied to the late cancellation could not be built: the charge is no longer as the rule left it (refunded or changed later). It did not reach ${a.en}: check the charge and tell them yourself (what was applied: the cobrada:${p.id} alert).` };
    await (await import("./dinero-alertas")).alertar("notice_stuck", `aviso:${p.id}`, { monto: p.amt, negocio: p.biz, ciudad: p.city, detalle });
  } catch (e) { console.error(`[cobrada] ${num}: la alerta aviso: no se anotó (el barrido la vuelve a intentar): ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}
/* 25 nov (revisión de 483a3af) · La regla de la cancelación tarde la aplicó el BARRIDO (repararPagos: la retención resultó cobrada después de que la
   cancelación avisara «No se cobró nada, pero la retención todavía no se soltó»): quien pagó y el negocio reciben su aviso de la cancelación otra vez, con
   lo aplicado (viaje: viaje_cx y biz_viaje_cx; evento privado: evp_cancelado y evp_biz_cx; las plantillas y los campos de siempre). Una vez por operación
   (el reclamo). Nunca tira: lo que falla queda en el registro. Guardián liberarMira.
   25 nov (revisión de 621f214) · El reclamo ya no se pierde si el envío falla: lo que no quedó (avisos › avisar dice si quedó) devuelve el reclamo
   (avisoCobro false) con lo que falta (avisoCobroFalta) y su intento (avisoCobroIntentos); barrerCobradasTarde lo reintenta, solo lo que falta. Devuelve lo
   que quedó ({ cli, neg }) para la alerta cobrada:, o null si no es de aquí (otro lo manda: la cancelación).
   25 nov (revisión de efe56b9) · El resultado se escribe solo con el reclamo propio (devolverReclamo), los reintentos se espacian y, agotados, alerta. */
async function avisarTardeCobrada(opId: string, num: string, kind: string, cobrado: number, regla: import("./devolucion-cancelar").ReglaTarde, retomar = false): Promise<{ cli: boolean; neg: boolean } | null> {
  if (kind !== "trip" && kind !== "private_event") return null;
  const falta = await reclamarAvisoTarde(opId, retomar).catch((e) => { console.error(`[cobrada] ${num}: el aviso de lo que aplicó el barrido no se pudo reclamar: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return null; });
  if (!falta) return null;
  let hecho = { cli: !falta.cli, neg: !falta.neg };
  try {
    const s = kind === "trip" ? await (await import("./viajes")).avisarViajeTardeCobrado(num, regla, falta) : await (await import("./evento-privado")).avisarEvpTardeCobrado(num, regla.queda, cobrado, falta);
    hecho = { cli: hecho.cli || s.cli, neg: hecho.neg || s.neg };
  } catch (e) { console.error(`[cobrada] ${num}: el aviso de lo que aplicó el barrido no salió: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
  await devolverReclamo(opId, num, falta, hecho);
  return hecho;
}
/* 25 nov (revisión de efe56b9) · El reintento cuyo aviso ya no se puede armar (reglaTardeLeida: null, el cobro ya no está como lo dejó la regla): se reclama
   como cualquier reintento, se devuelve con su intento y se abre la alerta aviso:<cobro> (antes se reintentaba cada minuto, en silencio). */
async function avisoSinRegla(opId: string, num: string) {
  const c = await reclamarAvisoTarde(opId, true).catch((e) => { console.error(`[cobrada] ${num}: el aviso sin regla no se pudo reclamar: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return null; });
  if (c) await devolverReclamo(opId, num, c, { cli: !c.cli, neg: !c.neg }, true);
}
/* 26 nov (revisión de efe56b9, e) · El reclamo atascado del ÚLTIMO intento (avisoCobroIntentos ya en AVISO_TARDE_INTENTOS: el que murió era el último que
   tocaba): no se manda otra vez. Se devuelve agotado (avisoCobro false, su intento contado una vez, solo si el reclamo sigue siendo el mismo: avisoCobroAt)
   y se abre la alerta aviso:<cobro>, como el que agota sus reintentos. */
async function atascadoAgotado(opId: string, num: string, at: string | null) {
  const r = (await db().query<{ falta: unknown }>(
    `update operations set details = details || jsonb_build_object('avisoCobro', false, 'avisoCobroIntentos', coalesce((details->>'avisoCobroIntentos')::int, 0) + 1)
      where id = $1::bigint and coalesce((details->>'avisoCobro')::boolean, false) and details->>'avisoCobroAt' = $2::text and coalesce((details->>'avisoCobroIntentos')::int, 0) >= $3::int
      returning details->'avisoCobroFalta' as falta`, [opId, at, AVISO_TARDE_INTENTOS])).rows[0];
  if (!r) return;
  console.error(`[cobrada] ${num}: el último reintento del aviso de lo que aplicó el barrido se cortó con el reclamo tomado: sin más reintentos (alerta aviso:)`);
  await alertarAvisoTarde(opId, num, Array.isArray(r.falta) ? r.falta.map(String) : [], "agotado");
}
/* 25 nov (regla 13, LAUNCH g) · «cobrada»: Stripe ya la había cobrado (liberarOperacion la anotó 'captured' con su monto real). UNA alerta hold_stuck por
   cobro con sujeto cobrada:<cobro>, que NO se cierra sola (cerrarAlertasResueltas solo mira liberar:): alguien mira en Stripe si ese cobro correspondía y,
   si no, lo devuelve. Quien avisa lo dice (devolucion-cancelar › soltadaO / dineroAlCancelar). La regla, el aviso y la alerta: cobradaConSuRegla. */
export async function soltarRetencion(opId: string, motivo: Msg): Promise<import("./devolucion-cancelar").Soltada> {
  const l = await liberarOperacion(opId);
  if (l === "cobrada") return cobradaConSuRegla(opId, motivo, motivo === SWEEP ? "barrido" : "soltar");
  if (l !== "fallo") return { e: l, monto: 0 };
  // La pasarela no soltó la retención: sigue en la tarjeta (el barrido, repararPagos, la vuelve a soltar). El equipo de dinero lo sabe, una vez por cobro.
  const h = (await qAcceso<{ id: string; amt: number; biz: string | null; city: string | null }>({ sistema: "cobros" }, 
    `select y.id::text, y.amount_cents as amt, y.business_id as biz, y.city_id as city from payments y where y.operation_id = $1::bigint and y.kind in ('full', 'deposit') and y.status = 'held' order by y.id limit 1`, [opId])).rows[0];
  if (!h) return { e: "liberada", monto: 0 };
  await (await import("./dinero-alertas")).alertar("hold_stuck", `liberar:${h.id}`, { monto: h.amt, negocio: h.biz, ciudad: h.city, detalle: {
    es: `${motivo.es}: no se pudo soltar la retención de ${money(h.amt)} (Stripe no la soltó). No se cobró nada; el barrido la sigue soltando: si no se suelta, suéltala desde Stripe.`,
    en: `${motivo.en}: the ${money(h.amt)} hold could not be released (Stripe did not release it). Nothing was charged; the sweep keeps releasing it: if it does not come off, release it from Stripe.` } }).catch(() => undefined);
  return { e: "retenida", monto: h.amt };
}

/* 26 nov (LAUNCH «el dinero dice lo que pasó» (1), Opus) · Soltar una retención que NO es la de una operación ya guardada con su regla (liberarOperacion /
   soltarRetencion): el rollback de una retención recién creada en la misma petición (nadie más sabe de ella), el depósito o el extra que se liquida, la
   verificación del banco vencida, la autorización de unos boletos que nunca fueron orden. Antes cada uno llamaba pasarela.liberar directo y tiraba el
   resultado (.catch(() => undefined)) o miraba `ok` y reintentaba sin fin en silencio: si Stripe no la soltaba (o ya la había cobrado), la persona quedaba
   con el dinero retenido o cobrado y nadie lo sabía. Ahora dice lo que pasó:
   - «liberada»: se soltó (si tenía su alerta abierta de una vuelta anterior, se cierra sola).
   - «cobrada»: Stripe ya la había cobrado. Con fila de pago (pago), el libro la anota 'captured' con lo que Stripe capturó (nunca 'released'). Alerta siempre.
   - «retenida»: Stripe no la soltó o no contestó. Con fila de pago, su failure_code. Alerta en la última vuelta: siempre en un rollback (nadie más la va a
     soltar); en un barrido que la sigue soltando («sigue», con su fila de pago), al tope (SUELTA_INTENTOS vueltas, contadas en la operación); o lo que diga
     quien llama (ultimo: p. ej. el barrido que la deja de intentar, «deja», pasado SUELTA_ESPERA_MIN).
   UNA alerta hold_stuck por retención, sujeto propio suelta:<pi> (idempotente: alertar no la repite), ES/EN, con qué retención, de quién y con qué negocio,
   cuánto y qué hacer en Stripe. A la persona no le dice nada (quien llama nunca afirma que se soltó). Nunca tira: lo que falla queda en el registro.
   Fuera de aquí y de liberarOperacion nadie llama pasarela.liberar: guardián liberarSoloPorLaRegla. */
export type ContextoSuelta = {
  que: Msg; monto: number; persona?: string | null; negocio?: string | null; ciudad?: string | null; pago?: string | null;
  // Qué pasa con ella después: nadie la vuelve a intentar (rollback) · el barrido la sigue soltando · el barrido la deja de intentar con la alerta abierta.
  luego?: "nadie" | "sigue" | "deja"; ultimo?: boolean;
  // 24 dic · La llave con la que se retuvo (la que se le dio a pasarela.retener): queda gastada ANTES de soltar, así un envío repetido retiene de nuevo y nunca toma la que se soltó.
  llave?: string;
  // 24 dic · Quien la retuvo no llegó a pedir que se guardara la operación: no existe, y se suelta aunque la base no conteste.
  sinGuardar?: boolean;
};
/* S-82 (24 dic) · sola: ese depósito de una renta no se debía y se le devuelve solo al cliente (devolverDepositoDeMas); sin ella, lo revisa el equipo (también
   si Stripe dijo que no a esa devolución). falta: esa devolución no quedó anotada (la base falló): quien la tomó no la da por cerrada y el barrido la retoma
   (cobro-fuera › finDeposito, rentas › noVerifico). */
export type Suelta = { e: "liberada" } | { e: "retenida"; alertada: boolean } | { e: "cobrada"; cobrado: number; sola?: true; falta?: true };
/* La retención recién creada en una petición, con lo que dirá su alerta si al deshacer la petición Stripe no la suelta: soltarSuelta(r.pi, r). */
export type Retenida = ContextoSuelta & { pi: string };
/* Las vueltas de un barrido que la sigue soltando antes de su alerta; y los minutos de gracia de uno que la deja de intentar cuando abre la alerta. */
export const SUELTA_INTENTOS = 3;
export const SUELTA_ESPERA_MIN = 30;
/* 24 dic · Con `llave`: primero se mira el libro (una retención que ya es de una operación guardada no se suelta por aquí: el «commit» pudo quedar aunque su respuesta se perdiera) y
   se anota la llave gastada, salga o no la suelta. Si la base no contesta: con `sinGuardar` (no se llegó a pedir el commit: la operación no existe) se suelta igual, que la pasarela no
   vuelve a dar por retenido un intento cancelado; sin él no se sabe de quién es: se pregunta tres veces y, si sigue sin contestar, no se suelta y queda la alerta. */
async function gastarLlave(pi: string, x: ContextoSuelta & { llave: string }): Promise<"suelta" | "guardada" | "no_se_sabe"> {
  for (let i = 0; ; i++) {
    try {
      if (!x.pago && (await qAcceso({ sistema: "cobros" }, `select 1 from payments where stripe_payment_intent = $1::text limit 1`, [pi])).rowCount) return "guardada";
      if (x.persona && x.monto > 0) await pasarela.gastarLlave({ pi, base: x.llave, quien: { id: x.persona, negocio: x.negocio ?? undefined, ciudad: x.ciudad ?? undefined }, monto: x.monto });
      if (!x.pago && (await seGuardoMientras(pi))) return "guardada";
      return "suelta";
    } catch (e) {
      console.error(`[suelta] ${pi}: no se pudo mirar el libro ni gastar su llave: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
      if (x.sinGuardar) return "suelta";
      if (i >= 2) return "no_se_sabe";
      await new Promise((r) => setTimeout(r, 300 * 4 ** i));
    }
  }
}
/* 25 dic · Un doble toque comparte la retención: el otro envío pudo estar guardándola en este instante. Con la llave ya gastada se espera su candado (el mismo que toma guardia-retencion ›
   guardar antes de su commit) y se mira el libro otra vez: o ya la guardó y no se suelta, o todavía no y al llegar verá la llave gastada y no la guardará. */
export const candadoRetencion = (pi: string) => `retencion:${pi}`;
const seGuardoMientras = (pi: string) => tx(async (c) => {
  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "cobros" });
  await c.query("select pg_advisory_xact_lock(hashtext($1))", [candadoRetencion(pi)]);
  return !!(await c.query(`select 1 from payments where stripe_payment_intent = $1::text limit 1`, [pi])).rowCount;
});
/* No se sabe si la operación quedó guardada: no se suelta a ciegas (podría ser el depósito de una cita que sí está). Lo mira una persona. */
export async function noSeSabe(pi: string, x: ContextoSuelta): Promise<Suelta> {
  const monto = x.monto > 0 ? money(x.monto) : null;
  const detalle: Msg = { es: `${x.que.es}: la base no contestó y no se sabe si se guardó. Su retención es ${pi}${monto ? ` de ${monto}` : ""}. Busca si esa operación existe: si existe, déjala como está; si no, suéltala en Stripe (cancela el intento).`,
    en: `${x.que.en}: the database did not answer and it isn’t known whether it was saved. Its hold is ${pi}${monto ? ` for ${monto}` : ""}. Check whether that operation exists: if it does, leave it as is; if not, release it in Stripe (cancel the intent).` };
  try { await (await import("./dinero-alertas")).alertar("hold_stuck", `suelta:${pi}`, { monto: x.monto, negocio: x.negocio ?? null, ciudad: x.ciudad ?? null, detalle }); return { e: "retenida", alertada: true }; }
  catch (e) { console.error(`[suelta] ${pi}: no se sabe si se guardó y la alerta no se anotó: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return { e: "retenida", alertada: false }; }
}
/* S-119 · La petición que se deshizo pudo ser el segundo envío de lo mismo: la pasarela le contesta con la retención del primero, que ya es de una operación guardada.
   Esa no se suelta. Solo pregunta quien deshace una petición (sin fila de pago y sin barrido detrás); con `llave` lo mira gastarLlave. Si no se pudo preguntar, no se suelta: queda retenida y con su alerta (noSeSabe).
   La del depósito que salió cobrado de más y ya se está devolviendo (S-82, SU_LLAVE) no cuenta: no es de nadie que la espere, y decir «retenida» le contaría al negocio que no se cobró nada. */
async function yaEsDeUnaOperacion(pi: string): Promise<boolean> {
  return !!(await qAcceso({ sistema: "cobros" }, `select 1 from payments p where p.stripe_payment_intent = $1 and p.operation_id is not null and p.status in ('held', 'captured', 'partially_refunded')
    and not exists (select 1 from refunds d where d.payment_id = p.id and ${SU_LLAVE}) limit 1`, [pi])).rowCount;
}
export async function soltarSuelta(pi: string, x: ContextoSuelta): Promise<Suelta> {
  if (x.luego === undefined && !x.pago && !x.llave) {
    try { if (await yaEsDeUnaOperacion(pi)) return { e: "retenida", alertada: false }; }
    catch (e) { console.error(`[suelta] ${pi}: no se pudo mirar si ya es de una operación: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return noSeSabe(pi, x); }
  }
  const libro = x.llave ? await gastarLlave(pi, { ...x, llave: x.llave }) : "suelta";
  if (libro === "guardada") return { e: "retenida", alertada: false };
  if (libro === "no_se_sabe") return noSeSabe(pi, x);
  const r = await pasarela.liberar(pi).catch((e): Liberacion => { console.error(`[suelta] ${pi}: la pasarela tiró al soltar: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return { ok: false, codigo: "error" }; });
  const sujeto = `suelta:${pi}`, luego = x.luego ?? "nadie";
  if (r.ok) {
    if (luego === "sigue") await (await import("./dinero-alertas")).cerrarAlertaSola("hold_stuck", sujeto, { es: "Se soltó en un reintento del barrido.", en: "It was released on a sweep retry." })
      .catch((e) => console.error(`[suelta] ${pi}: la alerta ${sujeto} no se cerró: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
    return { e: "liberada" };
  }
  const cobrado = r.cobrado;
  let anotada = false, ultimo = x.ultimo ?? true;
  try {
    if (cobrado !== undefined && x.pago) {
      anotada = await tx(async (c) => {
        if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "cobros" }); // Seguridad · S-02 (0471)
        const u = await c.query<{ op: string | null }>(`update payments set status = 'captured', amount_cents = $2, fee_cents = least(fee_cents, $2), captured_at = coalesce(captured_at, now()), released_at = null, failure_code = null, updated_at = now()
                                                          where id = $1::bigint and (status = 'held' or failure_code = 'soltar') returning operation_id::text as op`, [x.pago, cobrado]);
        if (!u.rowCount) return false;
        const op = u.rows[0]?.op;
        if (op) await evento(c, op, "payment_captured", { es: `No se pudo soltar la retención: Stripe ya había cobrado ${money(cobrado)} en la tarjeta`, en: `The hold could not be released: Stripe had already charged ${money(cobrado)} to the card` });
        return true;
      });
    } else if (cobrado === undefined && x.pago) {
      const u = await qAcceso<{ op: string | null }>({ sistema: "cobros" }, `update payments set failure_code = case when status = 'held' then left($2, 120) else failure_code end, updated_at = now() where id = $1::bigint and (status = 'held' or failure_code = 'soltar') returning operation_id::text as op`, [x.pago, `liberar:${r.codigo}`]);
      // La vuelta de un barrido que la sigue soltando se cuenta en su operación (como reglaCompletarIntentos): la alerta, al tope.
      const op = u.rows[0]?.op;
      if (luego === "sigue" && x.ultimo === undefined) {
        const n = op ? (await db().query<{ n: number }>(
          `update operations set details = details || jsonb_build_object('soltarIntentos', coalesce(details->'soltarIntentos', '{}'::jsonb) || jsonb_build_object($2::text, coalesce((details->'soltarIntentos'->>$2::text)::int, 0) + 1))
            where id = $1::bigint returning (details->'soltarIntentos'->>$2::text)::int as n`, [op, x.pago])).rows[0]?.n : undefined;
        ultimo = n === undefined || n >= SUELTA_INTENTOS;
      }
    }
  } catch (e) { console.error(`[suelta] ${pi}: no se pudo anotar en el libro: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
  if (cobrado === undefined && !ultimo) return { e: "retenida", alertada: false };
  // S-82 · Con su deuda abierta (lib/devolucion-sola.ts), lo cobrado vuelve solo: «devuélvelo desde Stripe» lo devolvería dos veces. La que se había abierto por retenida se cierra.
  if (cobrado !== undefined && x.pago && (await qAcceso({ sistema: "cobros" }, `select 1 from payments p join refund_dues d on d.operation_id = p.operation_id and d.status = 'open' and (cardinality(d.kinds) = 0 or p.kind = any(d.kinds))
      where p.id = $1::bigint and p.status = 'captured' limit 1`, [x.pago]).catch(() => null))?.rowCount) {
    await (await import("./dinero-alertas")).cerrarAlertaSola("hold_stuck", sujeto, { es: "Stripe ya la había cobrado: vuelve sola a quien pagó.", en: "Stripe had already charged it: it goes back to the payer by itself." }).catch(() => false);
    return { e: "cobrada", cobrado };
  }
  let alertada = false;
  // S-82 (24 dic) · El depósito de una renta que no se debía: se le devuelve solo al cliente. La alerta queda como rastro y lo dice.
  const sola = cobrado !== undefined && cobrado > 0 && (await depositoDeMas(pi, x.pago ?? null).catch((e) => { console.error(`[suelta] ${pi}: no se pudo mirar si se devuelve sola: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return false; }));
  const mira: Msg = cobrado !== undefined && !sola && (await disputaAbierta(pi)) ? { es: `${CON_DISPUTA.es} Cuando se cierre, mira`, en: `${CON_DISPUTA.en} Once it closes, check` } : { es: "Mira", en: "Check" };
  try {
    const q = (await db().query<{ quien: string | null; neg: string | null }>(
      `select (select nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') from users u where u.id = $1::uuid) as quien, (select b.name from businesses b where b.id = $2::text) as neg`,
      [x.persona ?? null, x.negocio ?? null])).rows[0];
    const de: Msg = q?.quien && q.neg ? { es: ` de ${q.quien} con ${q.neg}`, en: ` of ${q.quien} with ${q.neg}` } : q?.quien ? { es: ` de ${q.quien}`, en: ` of ${q.quien}` }
      : q?.neg ? { es: ` con ${q.neg}`, en: ` with ${q.neg}` } : { es: "", en: "" };
    const sigue: Msg = luego === "sigue" ? { es: "El barrido la sigue soltando y esta alerta se cierra sola si lo logra. Si no, búscala en Stripe y suéltala (cancela el intento).", en: "The sweep keeps releasing it and this alert closes by itself if it succeeds. If not, find it in Stripe and release it (cancel the intent)." }
      : luego === "deja" ? { es: "El barrido ya no la vuelve a intentar: búscala en Stripe; si sigue retenida, suéltala (cancela el intento); si aparece cobrada, devuélvela desde Stripe.", en: "The sweep no longer retries it: find it in Stripe; if it is still held, release it (cancel the intent); if it shows as charged, refund it from Stripe." }
      : { es: "Nadie más la va a soltar: búscala en Stripe; si sigue retenida, suéltala (cancela el intento); si aparece cobrada, devuélvela desde Stripe.", en: "Nobody else will release it: find it in Stripe; if it is still held, release it (cancel the intent); if it shows as charged, refund it from Stripe." };
    // Sin el monto a mano (0), la retención por su intento, sin cifra (nunca «$0»).
    const ret: Msg = x.monto > 0 ? { es: `la retención ${pi} de ${money(x.monto)}${de.es}`, en: `the ${money(x.monto)} hold ${pi}${de.en}` } : { es: `la retención ${pi}${de.es}`, en: `the hold ${pi}${de.en}` };
    const detalle: Msg = cobrado !== undefined
      ? { es: `${x.que.es}: se iba a soltar ${ret.es}, pero Stripe ya la había cobrado (${money(cobrado)}).${anotada ? " La base ya la dice cobrada." : ""} ${sola ? SE_DEVUELVE_SOLO.es : `${mira.es} en Stripe si ese cobro correspondía y, si no, devuélvelo desde Stripe.`}`,
          en: `${x.que.en}: ${ret.en} was going to be released, but Stripe had already charged it (${money(cobrado)}).${anotada ? " The books now show it as charged." : ""} ${sola ? SE_DEVUELVE_SOLO.en : `${mira.en} in Stripe whether that charge was due and, if not, refund it from Stripe.`}` }
      : { es: `${x.que.es}: no se pudo soltar ${ret.es} (Stripe no la soltó o no contestó: ${r.codigo}). ${sigue.es}`,
          en: `${x.que.en}: ${ret.en} could not be released (Stripe did not release it or did not answer: ${r.codigo}). ${sigue.en}` };
    const nueva = await (await import("./dinero-alertas")).alertar("hold_stuck", sujeto, { monto: cobrado ?? x.monto, negocio: x.negocio ?? null, ciudad: x.ciudad ?? null, detalle });
    if (!nueva && sola) await anotarQueVuelve(sujeto, cobrado!);
    alertada = true;
  } catch (e) { console.error(`[suelta] ${pi}: la alerta ${sujeto} no se anotó: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
  if (cobrado === undefined) return { e: "retenida", alertada };
  if (!sola) return { e: "cobrada", cobrado };
  const hecha = await devolverDepositoDeMas(pi, cobrado, x.pago ?? null).catch((e) => { console.error(`[suelta] ${pi}: la devolución no quedó anotada: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return "falta" as const; });
  return { e: "cobrada", cobrado, ...(hecha === "no" ? {} : { sola: true as const }), ...(hecha === "falta" ? { falta: true as const } : {}) };
}

/* S-82 (24 dic) · Lo que una renta cobró y el cliente no debía se le devuelve solo, entero, una vez, por el motor de las devoluciones (anotarDevolucionPago y
   ejecutarDevolucionPago: comisión, libro, aviso pay_refund, el reintento con la misma llave y, si Stripe dice que no, su alerta refund_stuck).
   Vuelve solo, y nada más:
   - la renta cobrada cuando el apartado ya estaba cancelado o vencido y nadie se la llevó (RENTA_NO_SALIO);
   - el depósito que al soltarlo ya estaba cobrado: el de un «La recogió» que no se cobró, el de una renta que no salió, o el de una que volvió a tiempo, sin
     daño ni días tarde, ni nada de eso por decidir (S-86: los días tarde pedidos o en desacuerdo, la diferencia entre las dos versiones) (RENTA_SIN_DEUDA);
   - el día de más cobrado cuando ya la había devuelto así (por «dia»: lo dice el cierre, que no lo aplicó);
   - la renta que el cliente confirmó con su banco cuando ese cobro ya se había dado por no hecho y sigue sin llevársela (por «tarde»).
   Con algo que decidir (sigue fuera, llegó tarde, hay un daño, el cobro ya hecho que la renta todavía espera) o con una disputa del banco abierta, no: es del
   equipo, con su alerta, y lo sigue siendo aunque después cambie (la renta vuelve limpia, la disputa se gana): el barrido no se le adelanta a quien ya lo
   está mirando (DEL_EQUIPO). Tampoco si alguien ya le devolvió algo de ese cobro. La llave es del cobro (rdv-<cobro>): el flujo, el barrido y otro toque son la
   misma devolución. Se anota en la MISMA transacción que pone el cobro en el libro; si el proceso se corta después, la termina barrerDevolucionesPago.
   Guardián rentaDeMasSeDevuelve. Con la base: pruebas/e2e/renta-devuelve.cjs. */
const RENTA_NO_SALIO = "(r.status in ('cancelled', 'expired') and r.out_at is null)";
const RENTA_SIN_DEUDA = "(r.status = 'back' and r.late_days = 0 and r.late_cents = 0 and (r.damage_status is null or r.damage_status = 'waived') and not (r.gap_cents > 0 and r.gap_decided_cents is null) and coalesce(r.late_status, '') not in ('asked', 'disputed', 'accepted'))";
const SE_DEVUELVE_SOLO: Msg = { es: "Se le devuelve solo al cliente. No devuelvas nada a mano mientras tanto; si esa devolución falla, abre su propia alerta.",
  en: "It is refunded to the customer automatically. Do not refund anything by hand meanwhile; if that refund fails, it opens its own alert." };
/* Con una disputa abierta, la alerta que le deja el cobro al equipo dice que espere a que se cierre. */
const CON_DISPUTA: Msg = { es: "Tiene una disputa abierta en el banco: no devuelvas nada hasta que se cierre. Si se gana, no se devuelve solo.",
  en: "There is an open bank dispute: do not refund anything until it closes. If it is won, it is not refunded automatically." };
const disputaAbierta = async (pi: string) => !!(await qAcceso({ sistema: "cobros" }, `select 1 from disputes di where di.payment_intent = $1::text and di.status in ('needs_response', 'under_review') limit 1`, [pi]).catch(() => null))?.rowCount;
export const SU_LLAVE = "split_part(d.idem_key, '~fallida-', 1) = 'rdv-' || p.id";
/* ¿Ese cobro (p) de verdad vuelve? Una devolución en camino o hecha, o la que el equipo dejó resuelta. La que Stripe rechazó no cuenta: no se le dice a nadie
   que el dinero vuelve solo. */
export const VUELVE = "exists (select 1 from refunds b where b.payment_id = p.id and (b.status in ('pending', 'done') or b.manual_at is not null or b.outside_at is not null or b.chargeback_at is not null))";
/* Lo que una alerta (a) ya le dice al equipo, en su texto o en una nota: que se devuelve solo. */
const YA_LO_DICE = (n: string) => `(position(${n}::text in a.detail->>'es') > 0 or exists (select 1 from money_alert_notes w where w.alert_id = a.id and position(${n}::text in w.note) > 0))`;
/* Un cobro que ya se le dejó al equipo con su alerta: lo decide él. */
const DEL_EQUIPO = (n: string) => `(exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'suelta:' || p.stripe_payment_intent and not ${YA_LO_DICE(n)})
  or exists (select 1 from offsession_charges q join money_alerts a on a.kind = 'offsession_unapplied' and a.subject_id = q.idem_key where q.kind = 'renta' and q.ref_id = r.id::text
    and (q.stripe_pi = p.stripe_payment_intent or exists (select 1 from payment_actions v where v.pi = p.stripe_payment_intent and v.base_idem = q.idem_key || '-cobro')) and not ${YA_LO_DICE(n)}))`;
// El depósito retenido para un cobro que no se hizo (o para una renta que no salió), que no está en el libro de la renta.
const DEPOSITO_DE_MAS = `q.kind = 'renta' and q.purpose = 'recoger' and q.hold_end is distinct from 'booked' and (q.status = 'failed' or ${RENTA_NO_SALIO})`;
const DE_MAS_SIEMPRE = `((p.kind = 'rental' and ${RENTA_NO_SALIO}) or (p.kind = 'security' and (${RENTA_SIN_DEUDA}
     or exists (select 1 from offsession_charges q where q.kind = 'renta' and q.ref_id = r.id::text and q.hold_pi = p.stripe_payment_intent and ${DEPOSITO_DE_MAS}))))`;
const DE_MAS_DIA = `(p.kind = 'rental' and ${RENTA_SIN_DEUDA})`;
const DE_MAS_TARDE = `(p.kind = 'rental' and (${RENTA_NO_SALIO} or (r.status = 'held' and r.out_at is null)))`;
const LIBRE_DE_MAS = `p.status = 'captured' and coalesce(p.refunded_cents, 0) = 0 and not exists (select 1 from refunds d where d.payment_id = p.id and (d.status in ('pending', 'done') or ${SU_LLAVE}))
  and not exists (select 1 from disputes di where (di.payment_id = p.id or di.payment_intent = p.stripe_payment_intent) and di.status <> 'won')`;
/* La alerta de esa retención ya estaba (se seguía intentando soltar y pedía devolverla a mano si aparecía cobrada): queda en ella que vuelve sola, una vez. */
async function anotarQueVuelve(sujeto: string, cobrado: number): Promise<void> {
  const DA = await import("./dinero-alertas");
  await tx(async (c) => {
    if ((await c.query(`select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = $2::text and ${YA_LO_DICE("$1")} for update`, [SE_DEVUELVE_SOLO.es, sujeto])).rowCount) return;
    await DA.alertarEnTx(c, "hold_stuck", sujeto, { monto: cobrado, detalle: { es: `Stripe ya la había cobrado (${money(cobrado)}). ${SE_DEVUELVE_SOLO.es}`, en: `Stripe had already charged it (${money(cobrado)}). ${SE_DEVUELVE_SOLO.en}` } });
  });
}
/* En la transacción de quien pone el cobro en el libro. Primero el cobro (como todo el motor) y después, en otra consulta, lo que se decide. */
export async function anotarRentaDeMas(c: PoolClient, pi: string, por: "siempre" | "dia" | "tarde" | "deposito" = "siempre"): Promise<string | null> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "cobros" });
  const id = (await c.query<{ id: string }>(`select id::text from payments where stripe_payment_intent = $1::text for update`, [pi])).rows[0]?.id;
  if (!id) return null;
  const p = (await c.query<{ amt: number; kind: string }>(`select p.amount_cents as amt, p.kind from payments p join rentals r on r.operation_id = p.operation_id where p.id = $1::bigint and ${LIBRE_DE_MAS}
      and case $2::text when 'siempre' then ${DE_MAS_SIEMPRE} when 'dia' then ${DE_MAS_DIA} when 'tarde' then ${DE_MAS_TARDE} when 'deposito' then p.kind = 'security' else false end`, [id, por])).rows[0];
  if (!p) return null;
  const d = await anotarDevolucionPago(c, { paymentId: id, centavos: p.amt, por: "policy", actorId: null, idem: `rdv-${id}`,
    motivo: p.kind === "security" ? "El depósito de la renta se cobró en vez de soltarse" : por === "dia" ? "Un día de más cobrado cuando ya la había devuelto" : "La renta se cobró y no se la llevó" });
  return d.ok ? d.id : null;
}
/* ¿Se devuelve solo ese depósito? (pago: su fila en el libro, si la tiene). Lo pregunta soltarSuelta, para que su alerta diga lo que va a pasar. */
const DEPOSITO_POR_PI = `(q.hold_pi = $1::text or q.idem_key = (select left(v.base_idem, -4) from payment_actions v where v.pi = $1::text and v.kind = 'renta' and v.base_idem like '%-dep'))`;
const DEPOSITO_LIBRE = `${DEPOSITO_POR_PI} and (${DEPOSITO_DE_MAS} or (q.kind = 'renta' and q.purpose = 'recoger' and q.status = 'pending' and q.sent_at is null and q.hold_pi is null))
  and not exists (select 1 from disputes di where di.payment_intent = $1::text and di.status <> 'won')`;
async function depositoDeMas(pi: string, pago: string | null): Promise<boolean> {
  return !!(pago ? await qAcceso({ sistema: "cobros" }, `select 1 from payments p join rentals r on r.operation_id = p.operation_id where p.id = $1::bigint and ${LIBRE_DE_MAS} and ${DE_MAS_SIEMPRE}`, [pago])
    : await qAcceso({ sistema: "cobros" }, `select 1 from offsession_charges q join rentals r on r.id = q.ref_id::bigint where ${DEPOSITO_LIBRE}
        and not exists (select 1 from payments p join refunds d on d.payment_id = p.id and ${SU_LLAVE} where p.stripe_payment_intent = $1::text and d.status = 'failed')`, [pi])).rowCount; // su devolución ya falló: no se promete que vuelve solo
}
/* El depósito cobrado que no se debía: al libro con lo que Stripe cobró, su intención cerrada («alert») y su devolución anotada, todo en una transacción; y se
   manda. Quien llega segundo (otro barrido, o el mismo si el proceso se cortó antes de cerrar «La recogió») encuentra la fila (una por intento) y la misma
   devolución: es «vuelve», nunca «falta». «no»: Stripe dijo que no, o ya no tocaba devolverlo solo; lo tiene el equipo. */
async function devolverDepositoDeMas(pi: string, cobrado: number, pago: string | null): Promise<"vuelve" | "no"> {
  const t = pago ? null : await pasarela.intento(pi).catch(() => null);
  const id = await txAcceso({ sistema: "cobros" }, async (c) => {
    if (!pago) {
      const q = (await c.query<{ id: string; op: string; suyo: boolean }>(`select q.id::text, q.operation_id::text as op, q.hold_pi is not null as suyo from offsession_charges q join rentals r on r.id = q.ref_id::bigint where ${DEPOSITO_LIBRE} for update of q`, [pi])).rows[0];
      if (!q) return null;
      const u = await c.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated, payment_method)
        select q.operation_id, q.payer_user_id, q.business_id, q.city_id, 'security', (select coalesce(max(z.seq), 0) + 1 from payments z where z.operation_id = q.operation_id and z.kind = 'security'), 'card', $2::text, $3::int, $3::int, 0, 'captured', $4, $5, now(), $6, q.pm
          from offsession_charges q where q.id = $1::bigint on conflict (stripe_payment_intent) do nothing`, [q.id, pi, cobrado, t?.marca ?? null, t?.ultimos4 ?? null, pi.startsWith("pi_sim_")]);
      if (q.suyo) await c.query(`update offsession_charges set hold_end = 'alert' where id = $1::bigint and hold_end is null`, [q.id]);
      if (u.rowCount) await evento(c, q.op, "payment_captured", { es: `El depósito de ${money(cobrado)} salió cobrado en vez de soltarse: se le devuelve solo al cliente`, en: `The ${money(cobrado)} deposit was charged instead of released: it is refunded to the customer automatically` });
    }
    return anotarRentaDeMas(c, pi, pago ? "siempre" : "deposito");
  });
  if (id) await ejecutarDevolucionPago(id, { nadieMira: true }).catch((e) => console.error(`[devolver] ${pi}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  return (await qAcceso({ sistema: "cobros" }, `select 1 from payments p where p.stripe_payment_intent = $1::text and ${VUELVE}`, [pi])).rowCount ? "vuelve" : "no";
}
/* La devolución de un cobro de más de una renta (la renta o el día), con lo que hace falta para el aviso al negocio. */
type DeMas = { dev: string; vuelve: boolean; que: string; amt: number; biz: string; numero: string; n: Msg; cliente: string | null };
const rentaDeMasDe = async (intencion: string) => (await qAcceso<DeMas>({ sistema: "cobros" },
  `select d.id::text as dev, ${VUELVE} as vuelve, coalesce(q.detail->>'que', 'recoger') as que, p.amount_cents as amt, r.business_id as biz, o.number as numero, r.item_name as n, nullif(u.first_name, '') as cliente
     from offsession_charges q join payments p on p.operation_id = q.operation_id and p.kind = 'rental'
       and (p.stripe_payment_intent = q.stripe_pi or exists (select 1 from payment_actions v where v.pi = p.stripe_payment_intent and v.base_idem = q.idem_key || '-cobro'))
     join refunds d on d.payment_id = p.id and ${SU_LLAVE} join rentals r on r.operation_id = p.operation_id join operations o on o.id = p.operation_id join users u on u.id = p.user_id
    where q.id = $1::bigint and q.kind = 'renta' order by d.id desc limit 1`, [intencion])).rows[0] ?? null;
/* Qué se le dice al equipo de lo cobrado por esta intención (la alerta de cobro-fuera › alertaSinAplicar): que se devuelve solo, o que lo decide él (con una
   disputa abierta, cuándo). */
const DECIDE: Msg = { es: "Decide si se devuelve.", en: "Decide whether to refund it." };
export async function rentaDeMasDicho(intencion: string): Promise<Msg> {
  if ((await rentaDeMasDe(intencion))?.vuelve) return SE_DEVUELVE_SOLO;
  const pi = (await qAcceso<{ pi: string | null }>({ sistema: "cobros" }, `select stripe_pi as pi from offsession_charges where id = $1::bigint`, [intencion])).rows[0]?.pi;
  return pi && (await disputaAbierta(pi)) ? { es: `${CON_DISPUTA.es} ${DECIDE.es}`, en: `${CON_DISPUTA.en} ${DECIDE.en}` } : DECIDE;
}
/* Después de la transacción: se manda a Stripe y el negocio sabe que ese cobro no es suyo, una vez (el cliente, con pay_refund cuando queda hecha). «vuelve»:
   se le devuelve solo. «no»: Stripe dijo que no; a nadie se le dice que vuelve, lo revisa To'Latino (y si el negocio ya había leído que volvía, se le corrige,
   una vez). null: no se devuelve solo, lo decide el equipo. */
export type FinDeMas = "vuelve" | "no" | null;
export async function terminarRentaDeMas(intencion: string): Promise<FinDeMas> {
  const x0 = await rentaDeMasDe(intencion);
  if (!x0) return null;
  await ejecutarDevolucionPago(x0.dev, { nadieMira: true }).catch((e) => console.error(`[devolver] renta ${x0.numero}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  const x = (await rentaDeMasDe(intencion)) ?? x0, llave = `renta_de_mas${x.vuelve ? "" : "_no"}:${x.dev}`;
  const que: Msg = !x.vuelve ? (x.que === "dia" ? { es: `el día de más de ${money(x.amt)} se cobró cuando ya la había devuelto · la devolución al cliente no salió: la revisa To'Latino`, en: `the extra day of ${money(x.amt)} was charged after they returned it · the refund to the customer did not go through: To'Latino is reviewing it` }
    : { es: `la renta de ${money(x.amt)} se cobró sin que se la llevara · la devolución al cliente no salió: la revisa To'Latino. No la entregues con ese cobro`, en: `the ${money(x.amt)} rent was charged but they did not take it · the refund to the customer did not go through: To'Latino is reviewing it. Do not hand it over with that charge` })
    : x.que === "dia" ? { es: `el día de más de ${money(x.amt)} se cobró cuando ya la había devuelto · se le devuelve solo: ese día no se te paga`, en: `the extra day of ${money(x.amt)} was charged after they returned it · it is refunded to them automatically: you are not paid for that day` }
    : { es: `la renta de ${money(x.amt)} se cobró sin que se la llevara · se le devuelve sola: no se te paga y no la entregues con ese cobro`, en: `the ${money(x.amt)} rent was charged but they did not take it · it is refunded to them automatically: you are not paid, so do not hand it over with that charge` };
  const quedo = await (await import("./avisos")).avisarNegocio(x.biz, "biz_renta", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: soloCobros(que, x.que === "dia" ? { es: "ya la había devuelto · no hay nada que hacer", en: "had already returned it · nothing to do" } : { es: "no se la llevó · no la entregues con ese cobro", en: "did not take it · do not hand it over with that charge" }), articulo: x.n }, { href: `/panel/${x.biz}/hoy?det=renta:${x.numero}`, ref: ["renta", x.numero], unaVez: llave }).catch(() => false);
  if (quedo) await db().query(`insert into notif_once (key) values ($1::text) on conflict do nothing`, [llave]);
  return x.vuelve ? "vuelve" : "no";
}
/* El barrido (rentas › barrerRentas): lo cobrado de más que quedó sin devolución porque el proceso se cortó, y el aviso al negocio que no salió (o que
   hay que corregir: Stripe rechazó la devolución después). Con otra devolución de ese cobro, de quien sea, no se toca; lo que ya se le dejó al equipo con su
   alerta, tampoco. */
export async function repararRentasDeMas(f: { negocio?: string; numero?: string } = {}): Promise<void> {
  const B = new (await import("./barrido-uno")).Fallos("rentasDeMas"), A = [f.negocio ?? null, f.numero ?? null];
  const L = (await qAcceso<{ pi: string }>({ sistema: "cobros" }, `select p.stripe_payment_intent as pi from payments p join rentals r on r.operation_id = p.operation_id join operations o on o.id = p.operation_id
      where p.kind in ('rental', 'security') and p.captured_at between now() - interval '40 days' and now() - interval '5 minutes' and greatest(p.captured_at, r.back_at) between now() - interval '10 days' and now() - interval '5 minutes'
        and ($1::text is null or p.business_id = $1) and ($2::text is null or o.number = $2) and ${LIBRE_DE_MAS} and ${DE_MAS_SIEMPRE} and not ${DEL_EQUIPO("$3")} order by p.captured_at limit 50`, [...A, SE_DEVUELVE_SOLO.es])).rows;
  await B.cada(L, (x) => x.pi, async (x) => { const id = await txAcceso({ sistema: "cobros" }, (c) => anotarRentaDeMas(c, x.pi)); if (id) await ejecutarDevolucionPago(id, { barrido: true }); });
  const N = (await qAcceso<{ id: string }>({ sistema: "cobros" }, `select q.id::text from payments p join operations o on o.id = p.operation_id join refunds d on d.payment_id = p.id and ${SU_LLAVE}
       join offsession_charges q on q.kind = 'renta' and q.ref_id = (select r.id::text from rentals r where r.operation_id = p.operation_id)
         and (q.stripe_pi = p.stripe_payment_intent or exists (select 1 from payment_actions v where v.pi = p.stripe_payment_intent and v.base_idem = q.idem_key || '-cobro'))
      where p.kind = 'rental' and p.captured_at > now() - interval '10 days' and d.created_at between now() - interval '1 day' and now() - interval '2 minutes' and ($1::text is null or p.business_id = $1) and ($2::text is null or o.number = $2)
        and not exists (select 1 from notif_once k where k.key = case when ${VUELVE} then 'renta_de_mas:' else 'renta_de_mas_no:' end || d.id) order by d.id limit 50`, A)).rows;
  await B.cada(N, (x) => `cobro ${x.id}`, async (x) => { const CF = await import("./cobro-fuera"), a = await CF.intencion(x.id);
    if (a) await CF.alertaSinAplicar(a, { es: "la renta ya no esperaba ese cobro.", en: "the rental no longer expected that charge." });
    await terminarRentaDeMas(x.id); });
  B.fin();
}

/* 9dd-10 · Soltar la retención de una verificación del banco (3-D Secure, payment_actions) que ya no se va a usar, y anotarlo: por soltarSuelta (si Stripe no la
   suelta, el barrido de las verificaciones la sigue soltando al vencer) y, suelta, la verificación queda 'soltada' (0434: de pendiente o verificada; no
   vuelve). Lo llaman la pasarela (la misma llave con otro monto: verificacionPrevia) y el pedido (soltarVerificacionVieja). Guardián claveNuevaConOtroMonto. */
export async function soltarVerificacion(pi: string, x: ContextoSuelta): Promise<Suelta> {
  const r = await soltarSuelta(pi, x);
  if (r.e === "liberada") await db().query(`update payment_actions set status = 'soltada' where pi = $1::text and status in ('pendiente', 'verificada')`, [pi]);
  return r;
}
/* 23 dic (S-48) · Lo mismo que ya hace el pedido (retenerPedido), para una reserva con su misma llave: si el banco verificó OTRO monto (la matrícula cambió entre el
   primer toque y el que sigue a la hoja del banco), esa retención se suelta y no se reusa: daría por retenido un monto que no lo está. false = no se soltó: no se sigue. prefijo: con cualquier
   tarjeta (ahora no se retiene nada y la pantalla ya no manda cuál). */
export async function soltarOtroMonto(c: Q, x: { base: string; prefijo?: boolean; monto: number; userId: string; negocio: string; ciudad: string | null; numero: string }): Promise<boolean> {
  const v = (await c.query<{ pi: string; amt: number }>(
    `select a.pi, a.amount_cents as amt from payment_actions a where (a.base_idem = $1::text or ($4::boolean and left(a.base_idem, length($1::text)) = $1::text)) and a.user_id = $2::uuid and a.kind = 'en_sesion' and a.status in ('pendiente', 'verificada')
        and a.amount_cents <> $3::int and not exists (select 1 from payments p where p.stripe_payment_intent = a.pi) order by a.created_at desc limit 1`, [x.base, x.userId, x.monto, x.prefijo === true])).rows[0];
  return !v || (await soltarVerificacion(v.pi, { que: { es: `Verificación del banco de ${x.numero} con otro monto (${money(v.amt)}; ahora ${money(x.monto)})`, en: `Bank verification of ${x.numero} for another amount (${money(v.amt)}; now ${money(x.monto)})` },
    monto: v.amt, persona: x.userId, negocio: x.negocio, ciudad: x.ciudad, luego: "sigue", ultimo: false })).e === "liberada";
}
/* 9dd-10 · El pedido cuyo monto cambió (la pantalla manda otra clave y la del intento anterior): la verificación del banco que ese intento dejó retenida a
   nombre de quien pide (ord-<clave>-…, sin cobro en el libro) se suelta ya, si ese intento no llegó a ser un pedido. Antes quedaba retenida hasta que la
   soltaba el barrido (verificacion_min). Dentro de la transacción del pedido, con el candado del negocio puesto: un envío con la clave vieja espera detrás. */
const CLAVE_PEDIDO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* 23 dic · El número del pedido que nació de un envío anterior sin respuesta (otra clave, otro monto), o null. Con el candado del negocio puesto; solo los de quien pide. */
export async function pedidoDeOtroIntento(c: Q, userId: string, clave: string, otras: unknown): Promise<string | null> {
  const L = (Array.isArray(otras) ? otras : []).filter((x): x is string => typeof x === "string" && CLAVE_PEDIDO.test(x) && x !== clave).slice(-5);
  if (!L.length) return null;
  return (await c.query<{ n: string }>(`select number as n from operations where user_id = $1::uuid and client_key = any($2::uuid[]) order by operations.id limit 1`, [userId, L])).rows[0]?.n ?? null;
}
export async function soltarVerificacionVieja(c: Q, userId: string, clave: string): Promise<number> {
  if (!CLAVE_PEDIDO.test(clave)) return 0;
  if ((await c.query(`select 1 from operations where user_id = $1::uuid and client_key = $2`, [userId, clave])).rowCount) return 0; // ese intento sí es un pedido
  const L = (await c.query<{ pi: string; amt: number; biz: string | null; city: string | null }>(
    `select a.pi, a.amount_cents as amt, a.business_id as biz, a.city_id as city from payment_actions a
      where a.user_id = $1::uuid and a.kind = 'en_sesion' and a.status in ('pendiente', 'verificada') and left(a.base_idem, 41) = $2::text
        and not exists (select 1 from payments p where p.stripe_payment_intent = a.pi)
      order by a.created_at`, [userId, `ord-${clave}-`])).rows;
  let n = 0;
  for (const a of L) {
    const r = await soltarVerificacion(a.pi, { que: { es: "Verificación del banco de un pedido cuyo monto cambió antes de enviarse (se volvió a enviar con otra clave)", en: "Bank verification of an order whose amount changed before it was placed (it was sent again with another key)" },
      monto: a.amt, persona: userId, negocio: a.biz, ciudad: a.city, luego: "sigue", ultimo: false });
    if (r.e === "liberada") n++;
  }
  return n;
}

/* 25 nov (revisión de 621f214) · Lo cobrado de una retención que se iba a soltar (o de una cancelación tarde que quedó cobrada entera: «reparar»): la
   cancelación tarde de quien pagó (viaje, evento privado) sigue su regla con lo cobrado (reglaTardeConLoCobrado); lo demás lo decide el equipo. Si lo hace
   un barrido («barrido», «reparar»), quien pagó y el negocio reciben el aviso con lo aplicado ANTES de la alerta, y la alerta dice si le llegó a quien
   pagó. UNA alerta hold_stuck cobrada:<cobro>. Guardián liberarMira. */
/* 25 nov (revisión de ae940a7) · «completar»: la regla ya se había empezado a aplicar (reglaCobradaAt) y el proceso murió antes del aviso o de la alerta:
   se vuelve a aplicar (idempotente: la misma llave vcx-, perdio) y se completa lo que falta, con su propio texto. */
async function cobradaConSuRegla(opId: string, motivo: Msg, como: "soltar" | "barrido" | "reparar" | "completar"): Promise<import("./devolucion-cancelar").Soltada> {
  const c = (await qAcceso<{ id: string; amt: number; biz: string | null; city: string | null; num: string; kind: string; tarde: boolean; sola: boolean; debe: boolean }>({ sistema: "cobros" }, 
    `select y.id::text, y.amount_cents as amt, y.business_id as biz, y.city_id as city, o.number as num, o.kind, exists (select 1 from refund_dues rd where rd.operation_id = o.id and rd.status = 'open') as debe,
            coalesce(o.kind = 'appointment' and o.status = 'cancelled' and o.cancelled_by = 'user' and o.cancel_reason in ('a_tiempo', 'solicitud', 'tarde') and o.details->>'perdio' = 'false'
              and o.cancelled_at > now() - interval '9 days' and o.scheduled_at > now() - interval '9 days' and not exists (select 1 from disputes di where di.operation_id = o.id and di.status <> 'won'), false) as sola,
            coalesce(o.cancel_reason = 'tarde' and o.cancelled_by = 'user' and not (o.kind = 'appointment' and o.details->>'perdio' = 'false'), false) as tarde from payments y join operations o on o.id = y.operation_id
      where y.operation_id = $1::bigint and y.kind in ('full', 'deposit') and y.status in ('captured', 'partially_refunded', 'refunded') order by y.id desc limit 1`, [opId])).rows[0];
  if (!c) return { e: "nada", monto: 0 };
  // S-82 · Con su deuda abierta (lib/devolucion-sola.ts) vuelve solo: el equipo se entera solo si Stripe falla. La cancelación tarde de quien pagó sigue su regla de siempre.
  if (c.debe && !c.tarde) return { e: "cobrada", monto: c.amt };
  // 25 nov (revisión de 90170a1) · «completar» con la devolución de la llave ya pedida (su fila, aunque haya fallado, o su refund_stuck): se LEE lo aplicado
  // (reglaTardeLeida), nunca se vuelve a pedir dinero.
  const pedida = como === "completar" && !!(await db().query(
    `select 1 from refunds r where r.payment_id = $1::bigint and split_part(r.idem_key, '~fallida-', 1) = $2
      union all select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'cancelacion:' || $2`, [c.id, `vcx-${c.num}`])).rowCount;
  const regla = await (pedida ? reglaTardeLeida(opId) : reglaTardeConLoCobrado(opId)).catch((e) => { console.error(`[cobrada] ${c.num}: la regla de la cancelación tarde no se aplicó: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return null; });
  // 25 nov (revisión de 90170a1) · «completar» sin regla (devolvió null o lanzó): se reintenta hasta COMPLETAR_INTENTOS veces (reglaCompletarIntentos, una por
  // pasada del barrido) y, agotadas, la alerta dice que no se pudo completar; nunca «Se completó». Antes volvía cada minuto sin fin.
  if (como === "completar" && !regla) {
    const n = (await db().query<{ n: number }>(`update operations set details = details || jsonb_build_object('reglaCompletarIntentos', coalesce((details->>'reglaCompletarIntentos')::int, 0) + 1)
      where id = $1::bigint returning (details->>'reglaCompletarIntentos')::int as n`, [opId]).catch(() => ({ rows: [] as { n: number }[] }))).rows[0]?.n ?? COMPLETAR_INTENTOS;
    if (n < COMPLETAR_INTENTOS) { console.error(`[cobrada] ${c.num}: la cancelación a medias no se pudo completar (intento ${n} de ${COMPLETAR_INTENTOS}): el barrido lo vuelve a intentar`); return { e: "cobrada", monto: c.amt }; }
  }
  // 26 nov (revisión de 5255ce2, M2) · Lo que pide devolver a mano (viaje) dice antes que se mire en Stripe la devolución de la llave vcx-<número>: pudo
  // salir o ir en camino aunque la base no lo sepa (el proceso se cortó, Stripe no contestó), y se devolvería dos veces.
  const ojo: Msg = ojoLlave(c.tarde ? c.kind : "", c.num);
  const yaEs: Msg = como === "completar"
    ? { es: `${c.num} · ${motivo.es}: la cancelación tarde quedó a medias (${money(c.amt)} cobrados): el proceso se cortó mientras se aplicaba su regla, antes de su aviso o de esta alerta.${regla ? " Se completó." : ""}`,
        en: `${c.num} · ${motivo.en}: the late cancellation was left halfway (${money(c.amt)} charged): the process stopped while its rule was being applied, before its notice or this alert.${regla ? " It was completed." : ""}` }
    : como === "reparar"
    ? { es: `${c.num} · ${motivo.es}: la cancelación tarde quedó cobrada (${money(c.amt)}) sin aplicar su regla (el proceso se cortó a mitad).`,
        en: `${c.num} · ${motivo.en}: the late cancellation was left charged (${money(c.amt)}) without its rule applied (the process stopped halfway).` }
    : { es: `${c.num} · ${motivo.es}: se iba a soltar la retención, pero Stripe ya la había cobrado (${money(c.amt)}) y la base no lo sabía. La base ya la dice cobrada.`,
        en: `${c.num} · ${motivo.en}: the hold was going to be released, but Stripe had already charged it (${money(c.amt)}) and the books did not know. The books now show it as charged.` };
  // 26 nov (revisión de 5255ce2, M1) · Ya devuelta a mano sin saber cuánto tocaba por esta cancelación (segunLoDevuelto: «nada» con cuadrar): sin cifra.
  const dev = regla?.dev, devT: Msg = dev && (dev as DevCuadrar).cuadrar ? { es: " y ya no falta nada por devolver: revisa que cuadre", en: " and nothing is left to refund: check that it matches" }
    : !dev || dev.e === "nada" ? { es: "", en: "" } : dev.e === "hecha" ? { es: ` y se devolvieron ${money(dev.monto)}`, en: ` and ${money(dev.monto)} was refunded` }
    : dev.e === "en_camino" ? { es: ` y la devolución de ${money(dev.monto)} va en camino`, en: ` and the ${money(dev.monto)} refund is on its way` }
    : { es: ` y la devolución de ${money(dev.monto)} no salió (tiene su propia alerta)`, en: ` and the ${money(dev.monto)} refund did not go through (it has its own alert)` };
  // 25 nov (revisión de 483a3af) · La regla la aplicó un barrido: a quien pagó le habíamos dicho «No se cobró nada…» (o nada); el aviso dice lo aplicado (una vez).
  // 25 nov (revisión de 621f214) · Antes de la alerta, para que diga si le llegó (si no, el barrido lo reintenta: barrerCobradasTarde).
  const av = regla && como !== "soltar" ? await avisarTardeCobrada(opId, c.num, c.kind, c.amt, regla) : null;
  // 25 nov (revisión de efe56b9) · Lo que no quedó lo reintenta el barrido, cada vez más espaciado; si se agotan, se abre la alerta aviso:<cobro> y ESA dice
  // que hay que decírselo a la persona (esta no lo afirma sin saberlo).
  const sigue: Msg = { es: `el barrido lo vuelve a mandar (hasta ${AVISO_TARDE_INTENTOS} veces, cada vez más espaciado); si no llega, se abre la alerta aviso:${c.id}.`,
    en: `the sweep sends it again (up to ${AVISO_TARDE_INTENTOS} times, further apart each time); if it never arrives, the aviso:${c.id} alert opens.` };
  const avT: Msg = !av ? { es: "", en: "" } : av.cli && av.neg ? { es: " Quien pagó y el negocio ya tienen el aviso con lo aplicado.", en: " The payer and the business already have the notice with what was applied." }
    : av.cli ? { es: ` Quien pagó ya tiene el aviso con lo aplicado; el del negocio no quedó: ${sigue.es}`, en: ` The payer already has the notice with what was applied; the business notice did not go out: ${sigue.en}` }
    : { es: ` El aviso con lo aplicado NO le llegó a quien pagó: ${sigue.es}`, en: ` The notice with what was applied did NOT reach the payer: ${sigue.en}` };
  const detalle: Msg = regla ? { es: `${yaEs.es} Se aplicó la cancelación tarde: se quedó ${money(regla.queda)}${devT.es}. Revisa en Stripe que cuadre; no devuelvas nada más.${avT.es}`,
    en: `${yaEs.en} The late cancellation was applied: ${money(regla.queda)} was kept${devT.en}. Check in Stripe that it matches; do not refund anything else.${avT.en}` }
    : como === "completar" ? { es: `${yaEs.es} No se pudo completar: aplícala a mano (viaje: devuelve lo que pasa de la mitad; evento privado: el depósito se queda con el restaurante) y díselo a quien pagó y al negocio.${ojo.es}`,
        en: `${yaEs.en} It could not be completed: apply it by hand (trip: refund what is over half; private event: the deposit stays with the restaurant) and tell the payer and the business.${ojo.en}` }
    // S-82 · La cita que el cliente canceló sin perder nada: su devolución la pide sola citas-salidas › anotarDeAntes (llave cx-<número>-p<cobro>). Esta alerta es el rastro.
    : c.sola ? { es: `${yaEs.es} El cliente no perdía nada: se le devuelve solo en la próxima hora (llave cx-${c.num}-p${c.id}). No devuelvas nada a mano mientras tanto; si esa devolución falla, abre su propia alerta.`, en: `${yaEs.en} The client owed nothing: it is refunded automatically within the hour (key cx-${c.num}-p${c.id}). Do not refund anything by hand meanwhile; if that refund fails, it opens its own alert.` }
    : { es: `${yaEs.es} Revisa en Stripe si ese cobro correspondía: si no, devuélveselo al cliente.${ojo.es}`, en: `${yaEs.en} Check in Stripe whether that charge was due: if not, refund the client.${ojo.en}` };
  const nueva = await (await import("./dinero-alertas")).alertar("hold_stuck", `cobrada:${c.id}`, { monto: c.amt, negocio: c.biz, ciudad: c.city, detalle })
    .catch((e) => { console.error(`[cobrada] ${c.num}: la alerta cobrada:${c.id} no se anotó: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return null; });
  // 25 nov (revisión de 51a794d) · «completar» que agotó su tope sin regla: si su alerta cobrada: ya estaba (el barrido la eligió por el aviso sin reclamar),
  // alertar no la reescribe y «No se pudo completar» se perdía; con el tope cumplido el barrido ya no la elige: quien pagó y el negocio, sin aviso y sin
  // alerta. Su alerta propia completar:<cobro> lo dice. Si esa (o la cobrada:) no se anota, el tope vuelve un paso atrás: la próxima pasada lo intenta otra
  // vez (nunca en silencio). Guardián liberarMira.
  // 26 nov (revisión de 5255ce2, M3) · «ya estaba abierta y no lo dice» se apoya en nueva === false: la única que llega aquí con «completar» es
  // barrerCobradasTarde, que en la app solo corre dentro del barrido central (lib/barrido.ts, pg_try_advisory_lock: una sola pasada a la vez); dos pasadas no se pisan.
  const aMano: Msg = { es: `Aplícala a mano (viaje: devuelve lo que pasa de la mitad; evento privado: el depósito se queda con el restaurante) y díselo a quien pagó y al negocio.${ojo.es}`,
    en: `Apply it by hand (trip: refund what is over half; private event: the deposit stays with the restaurant) and tell the payer and the business.${ojo.en}` };
  if (como === "completar" && !regla && nueva !== true) {
    const dicha = nueva === false && await (await import("./dinero-alertas")).alertar("hold_stuck", `completar:${c.id}`, { monto: c.amt, negocio: c.biz, ciudad: c.city, detalle: {
      es: `${yaEs.es} No se pudo completar después de ${COMPLETAR_INTENTOS} pasadas del barrido y nadie mandó su aviso: ni quien pagó ni el negocio saben lo aplicado (la alerta cobrada:${c.id} ya estaba abierta y no lo dice). ${aMano.es}`,
      en: `${yaEs.en} It could not be completed after ${COMPLETAR_INTENTOS} sweep passes and nobody sent its notice: neither the payer nor the business knows what was applied (the cobrada:${c.id} alert was already open and does not say so). ${aMano.en}` } })
      .then(() => true, (e) => { console.error(`[cobrada] ${c.num}: la alerta completar:${c.id} no se anotó: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return false; });
    // 26 nov (revisión de 5255ce2, M4) · Si tampoco vuelve el tope atrás: nunca solo en el registro. Su alerta completar:<cobro> otra vez, con lo que de
    // verdad pasa: con la cobrada: ya abierta (nueva false), el barrido ya no la elige; sin ella (nueva null: lanzó), la vuelve a elegir mientras falte, y
    // el aviso pudo haberlo mandado otro (no se afirma que nadie lo mandó). Si esa también falla, el registro.
    if (!dicha) await db().query(`update operations set details = details || jsonb_build_object('reglaCompletarIntentos', $2::int) where id = $1::bigint`, [opId, COMPLETAR_INTENTOS - 1])
      .catch(async (e) => {
        console.error(`[cobrada] ${c.num}: «No se pudo completar» no se anotó y el tope no volvió atrás: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
        await (await import("./dinero-alertas")).alertar("hold_stuck", `completar:${c.id}`, { monto: c.amt, negocio: c.biz, ciudad: c.city, detalle: {
          es: nueva === false ? `${yaEs.es} No se pudo completar después de ${COMPLETAR_INTENTOS} pasadas del barrido y el barrido ya no lo vuelve a intentar (no se pudo anotar su alerta ni volver atrás su tope). Nadie mandó su aviso: ni quien pagó ni el negocio saben lo aplicado. ${aMano.es}`
            : `${yaEs.es} No se pudo completar después de ${COMPLETAR_INTENTOS} pasadas del barrido y no se pudieron anotar su alerta cobrada:${c.id} ni volver atrás su tope (el barrido lo vuelve a intentar mientras falte esa alerta). Mira si quien pagó y el negocio tienen el aviso con lo aplicado. ${aMano.es}`,
          en: nueva === false ? `${yaEs.en} It could not be completed after ${COMPLETAR_INTENTOS} sweep passes and the sweep no longer retries it (its alert could not be recorded nor its cap turned back). Nobody sent its notice: neither the payer nor the business knows what was applied. ${aMano.en}`
            : `${yaEs.en} It could not be completed after ${COMPLETAR_INTENTOS} sweep passes and neither its cobrada:${c.id} alert could be recorded nor its cap turned back (the sweep retries it while that alert is missing). Check whether the payer and the business have the notice with what was applied. ${aMano.en}` } })
          .catch((e2) => { console.error(`[cobrada] ${c.num}: tampoco se anotó la alerta completar:${c.id}: ${String((e2 as Error)?.message ?? e2).slice(0, 200)}`); });
      });
  }
  return { e: "cobrada", monto: c.amt, ...(regla ? { regla } : {}) };
}
/* 26 nov (revisión de 5255ce2, M2) · Lo que la alerta al equipo dice antes de devolver a mano lo de un viaje cancelado tarde: la devolución de la llave
   vcx-<número> pudo salir o ir en camino aunque la base no lo sepa; devolverla otra vez a mano la devolvería dos veces. Evento privado, o lo que no es una
   cancelación tarde de quien pagó: nada (no tiene esa llave; quien llama pasa kind vacío). */
function ojoLlave(kind: string, num: string): Msg {
  return kind === "trip" ? { es: ` Antes de devolver nada a mano, mira en Stripe si la devolución con la llave vcx-${num} ya salió o va en camino: si es así, no la devuelvas otra vez.`,
    en: ` Before refunding anything by hand, check in Stripe whether the refund with key vcx-${num} already went out or is on its way: if so, do not refund it again.` } : { es: "", en: "" };
}
/* 25 nov (revisión de 621f214) · El motivo de la alerta cobrada: cuando la encuentra barrerCobradasTarde (nadie la soltó: el proceso se cortó). */
const REPARA: Msg = { es: "El barrido de cobros", en: "The charges sweep" };
/* 25 nov (revisión de 90170a1) · Cuántas pasadas del barrido intenta completar una cancelación a medias sin regla antes de su alerta «no se pudo completar». */
export const COMPLETAR_INTENTOS = 3;
/* 25 nov (revisión de 621f214) · Lo que una cancelación tarde cobrada deja a medias, cada minuto (lib/barrido.ts):
   1) La cancelación tarde de quien pagó (viaje, evento privado) cuyo cobro quedó cobrado SIN su regla: el proceso murió entre que liberarOperacion (o la
      captura) lo anotó cobrado y que se aplicara la regla (viaje: sin la devolución vcx-<número> y con más de la mitad cobrada; evento privado: perdio en
      false), sin su alerta cobrada:. Se aplica la regla (idempotente por la llave vcx-), el aviso y la alerta, como si la soltara el barrido. Solo lo que
      lleva más de 5 minutos cobrado y cancelado (la cancelación que sigue en curso termina antes).
   2) El aviso de lo aplicado que no quedó (avisoCobroFalta), solo lo que falta (quien pagó, el negocio). f.negocio: solo ese negocio (la prueba din9x).
   25 nov (revisión de efe56b9) · La ventana es la de la CANCELACIÓN (o.cancelled_at, los últimos BARRIDO_TARDE_DIAS días), no la del cobro: un viaje se
   cobra al aceptarse, días antes de cancelarse tarde, y la ventana de captured_at (dos días) no lo veía nunca. Índice parcial operations_cancelada_tarde_idx
   (0225). Lo que sale de la ventana sin repararse no cae en silencio: UNA alerta hold_stuck reparar:<cobro> (hasta 30 días). El aviso (2) se busca por la
   operación (avisoCobroFalta), no por su alerta cobrada: (si la alerta no se anotó, el aviso igual se reintenta), con su espera (AVISO_TARDE_ESPERA_MIN);
   agotado sin su alerta aviso:, se vuelve a intentar la alerta; sin la regla para armarlo (reglaTardeLeida null), su alerta y su intento.
   25 nov (revisión de ae940a7) · 3) La que quedó a medias DESPUÉS de empezar a aplicar la regla (reglaCobradaAt hace más de 5 minutos): sin su alerta
   cobrada:, o sin que nadie reclamara su aviso (ni avisoCobro ni avisoCobroAt): se completa («completar»: la regla otra vez, idempotente, el aviso si
   nadie lo reclamó y la alerta si falta). La marca solo la pone la regla por lo cobrado (reglaTardeConLoCobrado): una cancelación normal no la tiene.
   26 nov (revisión de efe56b9, c) · Nada sale de la ventana en silencio: la ventana mira 30 días antes de la ÚLTIMA PASADA COMPLETA del barrido
   (DESDE_TARDE: system_jobs barrido.cobradasTarde, last_ok_at; sin ninguna, desde siempre), no 30 días antes de ahora: si el barrido no corre (o falla)
   más de 23 días, la primera pasada que corre todavía ve lo que en ese tiempo pasó de los 30 días y le abre su alerta reparar:. Lo de fuera de la ventana
   de reparo (más de BARRIDO_TARDE_DIAS días: solo su alerta, sin Stripe) se recorre entero, por tandas (porTandas, FUERA_TANDA); si aun así quedan más,
   la tarea sale fallida («quedan más…») para que su last_ok_at no avance y la próxima pasada siga desde la misma ventana. Lo de dentro (la regla con
   Stripe) sigue en tajadas de 20: lo que no entra es de los últimos 7 días, lejos del borde. El aviso (2) mira la misma ventana.
   26 nov (revisión de efe56b9, d) · reparar:<cobro> y completar:<cobro> se cierran solas (dinero-alertas › cerrarAlertasResueltas) cuando ya está todo lo
   que piden, hecho por la app: la regla aplicada (reglaCobradaAt; viaje: lo que queda cobrado no pasa de la mitad del total; evento privado: perdio), su
   alerta cobrada:<cobro> (lo aplicado, para mirarlo en Stripe) y el aviso a quien pagó y al negocio (avisoCobro sin avisoCobroFalta). Lo que el equipo
   hace a mano (devolver por fuera, decírselo a la persona) no deja ese estado: quien lo hizo la marca resuelta a mano, con su nota.
   Guardián liberarMira. */
export const BARRIDO_TARDE_DIAS = 7;
const FUERA_TANDA = 100;
const DESDE_TARDE = `(select least(now(), coalesce(max(j.last_ok_at), '-infinity'::timestamptz)) - interval '30 days' from system_jobs j where j.name = 'barrido.cobradasTarde')`;
/* Lo que pide repararse: cobrada sin su regla (sin alerta cobrada: ni devolución de la llave; evento privado: perdio en false) o a medias (reglaCobradaAt sin
   alerta cobrada:, o sin aviso reclamado bajo el tope), sin su alerta reparar:. $1 el negocio (o todos), $3 COMPLETAR_INTENTOS. */
const SIN_REPARAR = `o.cancel_reason = 'tarde' and o.kind in ('trip', 'private_event') and o.cancelled_at > ${DESDE_TARDE} and o.cancelled_at < now() - interval '5 minutes'
        and o.status = 'cancelled' and o.cancelled_by = 'user'
        and p.kind in ('full', 'deposit') and p.status in ('captured', 'partially_refunded') and p.captured_at < now() - interval '5 minutes'
        and ($1::text is null or p.business_id = $1::text)
        and not exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'reparar:' || p.id::text)
        and ((not exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'cobrada:' || p.id::text)
              and case when o.kind = 'trip' then p.amount_cents - p.refunded_cents > o.total_cents / 2
                         and not exists (select 1 from refunds r where r.payment_id = p.id and split_part(r.idem_key, '~fallida-', 1) = 'vcx-' || o.number)
                         and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'cancelacion:vcx-' || o.number)
                       else coalesce(o.details->>'perdio', '') = 'false' end)
          or (coalesce((o.details->>'reglaCobradaAt')::timestamptz, 'infinity'::timestamptz) < now() - interval '5 minutes'
              and (not exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'cobrada:' || p.id::text)
                   or (coalesce((o.details->>'reglaCompletarIntentos')::int, 0) < $3::int and not coalesce((o.details->>'avisoCobro')::boolean, false) and not (o.details ? 'avisoCobroAt')))))`;
export async function barrerCobradasTarde(f: { negocio?: string } = {}): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("cobradasTarde");
  const L = (await qAcceso<{ op: string; aplicada: boolean }>({ sistema: "cobros" }, 
    `select o.id::text as op, o.details ? 'reglaCobradaAt' as aplicada
       from operations o join payments p on p.operation_id = o.id
      where ${SIN_REPARAR} and o.cancelled_at > now() - make_interval(days => $2::int)
      order by o.cancelled_at, o.id limit 20`, [f.negocio ?? null, BARRIDO_TARDE_DIAS, COMPLETAR_INTENTOS])).rows;
  await B.cada(L, (x) => `${x.aplicada ? "a medias" : "sin regla"} ${x.op}`, async (x) => { await cobradaConSuRegla(x.op, REPARA, x.aplicada ? "completar" : "reparar"); });
  let nF = 0, quedan = false;
  await U.porTandas(B, FUERA_TANDA, async (vistos) => {
    const r = (await qAcceso<{ op: string; num: string; kind: string; pid: string; amt: number; biz: string | null; city: string | null; aplicada: boolean }>({ sistema: "cobros" }, 
      `select o.id::text as op, o.number as num, o.kind, p.id::text as pid, p.amount_cents as amt, p.business_id as biz, p.city_id as city, o.details ? 'reglaCobradaAt' as aplicada
         from operations o join payments p on p.operation_id = o.id
        where ${SIN_REPARAR} and o.cancelled_at <= now() - make_interval(days => $2::int) and not (o.id = any($4::bigint[]))
        order by o.cancelled_at, o.id limit ${FUERA_TANDA}`, [f.negocio ?? null, BARRIDO_TARDE_DIAS, COMPLETAR_INTENTOS, vistos])).rows;
    nF += r.length; quedan = r.length === FUERA_TANDA;
    return r;
  }, (x) => `fuera de la ventana ${x.op}`, async (x) => {
    const que: Msg = x.aplicada ? { es: "quedó a medias (su regla se empezó a aplicar, sin su aviso o su alerta)", en: "was left halfway (its rule was started, without its notice or its alert)" }
      : { es: "quedó cobrada sin aplicar su regla", en: "was left charged without its rule applied" };
    const ojo = ojoLlave(x.kind, x.num);
    await (await import("./dinero-alertas")).alertar("hold_stuck", `reparar:${x.pid}`, { monto: x.amt, negocio: x.biz, ciudad: x.city, detalle: {
      es: `${x.num}: la cancelación tarde (${money(x.amt)} cobrados) ${que.es} y lleva más de ${BARRIDO_TARDE_DIAS} días así: el barrido ya no la repara. Revisa el cobro y aplícala a mano (viaje: devuelve lo que pasa de la mitad; evento privado: el depósito se queda con el restaurante) y díselo a quien pagó y al negocio.${ojo.es}`,
      en: `${x.num}: the late cancellation (${money(x.amt)} charged) ${que.en} for more than ${BARRIDO_TARDE_DIAS} days: the sweep no longer repairs it. Check the charge and apply it by hand (trip: refund what is over half; private event: the deposit stays with the restaurant) and tell the payer and the business.${ojo.en}` } });
  }, { clave: (x) => x.op });
  const A = (await qAcceso<{ op: string; num: string; kind: string; amt: number; agotado: boolean; atascado: boolean; at: string | null; falta: unknown }>({ sistema: "cobros" }, 
    `select o.id::text as op, o.number as num, o.kind, p.amount_cents as amt, coalesce((o.details->>'avisoCobroIntentos')::int, 0) > $2::int as agotado,
            coalesce((o.details->>'avisoCobro')::boolean, false) and coalesce((o.details->>'avisoCobroIntentos')::int, 0) >= $2::int as atascado,
            o.details->>'avisoCobroAt' as at, o.details->'avisoCobroFalta' as falta
       from operations o join lateral (select y.id, y.amount_cents from payments y where y.operation_id = o.id and y.kind in ('full', 'deposit') order by y.id desc limit 1) p on true
      where o.cancel_reason = 'tarde' and o.kind in ('trip', 'private_event') and o.cancelled_at > ${DESDE_TARDE} and o.details ? 'avisoCobroFalta'
        and ($1::text is null or o.business_id = $1::text)
        and case when coalesce((o.details->>'avisoCobroIntentos')::int, 0) > $2::int
                 then not exists (select 1 from money_alerts a where a.kind in ('notice_stuck', 'hold_stuck') and a.subject_id = 'aviso:' || p.id::text)
                 when coalesce((o.details->>'avisoCobro')::boolean, false)
                 then coalesce((o.details->>'avisoCobroAt')::timestamptz, '-infinity'::timestamptz) < now() - make_interval(mins => greatest(10, coalesce(($3::int[])[coalesce((o.details->>'avisoCobroIntentos')::int, 0) + 1], 0)))
                 else coalesce((o.details->>'avisoCobroAt')::timestamptz, '-infinity'::timestamptz) < now() - make_interval(mins => coalesce(($3::int[])[coalesce((o.details->>'avisoCobroIntentos')::int, 0)], 0)) end
      order by o.cancelled_at, o.id limit 20`, [f.negocio ?? null, AVISO_TARDE_INTENTOS, AVISO_TARDE_ESPERA_MIN])).rows;
  await B.cada(A, (x) => `aviso ${x.num}`, async (x) => {
    if (x.agotado) { await alertarAvisoTarde(x.op, x.num, Array.isArray(x.falta) ? x.falta.map(String) : [], "agotado"); return; }
    if (x.atascado) { await atascadoAgotado(x.op, x.num, x.at); return; }
    const regla = await reglaTardeLeida(x.op);
    if (regla) await avisarTardeCobrada(x.op, x.num, x.kind, x.amt, regla, true);
    else await avisoSinRegla(x.op, x.num);
  });
  B.fin();
  // La ventana no avanza mientras quede algo de fuera sin su alerta (la tarea sale fallida: su last_ok_at se queda donde estaba).
  if (quedan) throw new Error(`cobradasTarde: quedan más de ${nF} cancelaciones tarde fuera de la ventana sin su alerta reparar: (la próxima pasada sigue desde la misma ventana)`);
  return L.length + nF + A.length;
}

/* 25 nov (regla 13) · La captura de una cancelación TARDE de lo retenido (el viaje, el evento privado) LANZÓ o NO TUVO RESPUESTA. pasarela.cobrar no
   lanza: un «no» claro de Stripe vuelve como ok:false y no pasa por aquí (no se cobró); lo que lanza es la base, y puede ser DESPUÉS de un «sí» de Stripe;
   y una captura sin respuesta (red, error de Stripe: capturaSinRespuesta) pudo salir o no. Por eso nada de esto afirma que la captura no salió: el
   llamador ya dejó su rastro en el registro (console.error), leyó la base y soltó la retención (o lo intentó: si Stripe dice que ya estaba cobrada, la
   base la anota cobrada y hay otra alerta, cobrada:<cobro>); aquí solo la alerta al equipo de dinero, una vez por cobro: hold_stuck con sujeto
   captura:<cobro>, que no se cierra sola (alguien mira en Stripe si la captura salió: si salió y la base la da por soltada, el cliente pagó y hay que
   devolverle). El cobro lo pasa el llamador (pid). causa: { err } (lanzó) o { codigo } (sin respuesta). Nunca tira. Guardián capturaTardeAlerta. */
export type CausaCaptura = { err: unknown } | { codigo: string };
export async function alertarCapturaTarde(numero: string, pid: string | null, causa: CausaCaptura, d: import("./devolucion-cancelar").DevCancelar | null) {
  const lanzo = "err" in causa, msg = (lanzo ? String((causa.err as Error)?.message ?? causa.err) : causa.codigo).slice(0, 200);
  try {
    if (!pid) { console.error(`[captura tarde] ${numero}: sin cobro para la alerta (${msg})`); return; }
    // 25 nov (revisión de 00ac9b7) · Si al soltar Stripe dijo que ya estaba cobrada, ya se sabe que la captura salió: la alerta es UNA, la cobrada:<cobro>
    // de soltarRetencion (dice lo cobrado y la regla que se aplicó); otra aquí invitaría a devolver de más.
    if (d?.e === "cobrada") { console.error(`[captura tarde] ${numero}: la captura sí salió (${msg}); la alerta es cobrada:${pid}`); return; }
    const p = (await qAcceso<{ id: string; amt: number; biz: string | null; city: string | null }>({ sistema: "cobros" }, 
      `select y.id::text, y.amount_cents as amt, y.business_id as biz, y.city_id as city from payments y where y.id = $1::bigint`, [pid])).rows[0];
    if (!p) return;
    // Lo que pasó con la captura, dicho como se sabe: dio error (lanzó) o Stripe no contestó; en ningún caso se sabe si salió.
    const que: Msg = lanzo ? { es: `la captura tarde dio error (${msg})`, en: `the late capture failed (${msg})` }
      : { es: `Stripe no contestó a la captura tarde (${msg}): no se sabe si salió`, en: `Stripe did not answer the late capture (${msg}): it is not known whether it went through` };
    const detalle: Msg = d?.e === "liberada" ? {
      es: `${numero}: ${que.es}. Después la retención se soltó (${money(p.amt)}): la base la da por soltada y al cliente se le dijo que se soltó. Revisa en Stripe: si la captura salió, el cliente pagó y hay que devolverle.`,
      en: `${numero}: ${que.en}. The ${money(p.amt)} hold was released afterwards: the books show it as released and the client was told it was released. Check in Stripe: if the capture went through, the client paid and must be refunded.` }
      : d?.e === "retenida" ? {
      es: `${numero}: ${que.es}, y la retención de ${money(p.amt)} no se soltó todavía: el barrido la sigue soltando (mira también la alerta liberar:${p.id} del mismo cobro). Revisa el cobro en Stripe.`,
      en: `${numero}: ${que.en}, and the ${money(p.amt)} hold has not been released yet: the sweep keeps releasing it (see also the liberar:${p.id} alert for the same charge). Check the charge in Stripe.` } : {
      es: `${numero}: ${que.es}; la base dice que el cobro de ${money(p.amt)} ya no está retenido. Revisa en Stripe qué pasó con él.`,
      en: `${numero}: ${que.en}; the books say the ${money(p.amt)} charge is no longer on hold. Check in Stripe what happened to it.` };
    await (await import("./dinero-alertas")).alertar("hold_stuck", `captura:${p.id}`, { monto: p.amt, negocio: p.biz, ciudad: p.city, detalle });
  } catch (e) { console.error(`[captura tarde] ${numero}: la alerta no se anotó: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}

/* El motivo de la alerta hold_stuck cuando la suelta un barrido (nadie la pidió en ese momento). */
export const SWEEP: Msg = { es: "El barrido de pagos", en: "The payments sweep" };

/* Repara lo que quedó a medias (una llamada a la pasarela que falló): retenido de un pedido que ya no se da → liberar;
   retenido de uno aceptado → cobrar. Una solicitud con otra hora propuesta (change_proposed) sigue VIVA: su retención no se
   toca (4v: se liberaba el depósito mientras el cliente decidía; guardián reparaVivas). Barato: índice por negocio y solo los retenidos.
   25 nov · Uno aceptado cuyo intento Stripe ya no deja cobrar (failure_code en CAPTURA_TERMINAL: tiene su alerta cobrar:) no se reintenta: antes se
   reintentaba sin fin y, con el límite de 20, dejaba sin barrer a los nuevos. Guardián liberarMira.
   25 nov (revisión de 483a3af) · Solo si su alerta cobrar:<cobro> quedó anotada: si alertar fallaba, el código terminal ya estaba escrito y el cobro quedaba
   retenido para siempre sin que nadie lo supiera; así el barrido lo vuelve a intentar (y a alertar) hasta que la alerta exista. */
export async function repararPagos(negocio: string) {
  if (soloLectura()) return; // 9n-23 · la vista del equipo (solo lectura) no cobra ni libera nada al mirar: lo hace el barrido de cada minuto
  // No-1 (Noche) · Una mesa que falta aclarar o que decide el equipo no se cobra ni se suelta; la que nadie aclaró, o que el equipo decidió a favor del cliente, se suelta: nunca se cobra.
  const L = (await qAcceso<{ op: string; st: string; suelta: boolean }>({ sistema: "cobros" }, 
    `select p.operation_id::text as op, o.status as st, (o.kind = 'night' and (coalesce(o.status_detail, '') = 'nadie_dijo' or coalesce(o.details->>'a_favor', '') = 'cliente')) as suelta from payments p join operations o on o.id = p.operation_id
      where p.business_id = $1 and not (o.status in ('confirmed', 'done') and coalesce(p.failure_code, '') = any($2::text[])
                                         and exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'cobrar:' || p.id::text))
        and not (o.kind = 'night' and o.status = 'done' and coalesce(o.status_detail, '') in ('por_aclarar', 'en_ayuda'))
        and p.status = 'held' and o.status not in ('pending', 'change_proposed') and o.kind not in ('market_order', 'hold', 'tickets')
      order by p.held_at nulls first, p.id limit 20`, [negocio, [...CAPTURA_TERMINAL]])).rows;
  // 9t9 · Cada cobro y cada paso por su cuenta (lib/barrido-uno.ts), lo más viejo primero: uno que falla no deja a los demás (ni al mercado, la tienda o
  // los estimados) sin reparar; al final, un solo error que dice cuáles.
  const B = new (await import("./barrido-uno")).Fallos(`pagos.reparar ${negocio}`);
  await B.cada(L, (x) => `op ${x.op}`, async (x) => {
    if (!x.suelta && (x.st === "confirmed" || x.st === "done")) await cobrarOperacion(x.op);
    // Sigue retenida: la alerta hold_stuck ya la tiene el equipo (soltarRetencion) y el próximo barrido la vuelve a soltar.
    else if ((await soltarRetencion(x.op, SWEEP)).e === "retenida") return;
  });
  // Pedido del mercado (4p): nunca se captura lo retenido completo; se cobra lo que pesó (liquidarMercado) o se libera.
  await B.uno("mercado", async () => (await import("./mercado")).repararMercado(negocio));
  // Envío de la tienda (4q-2): se cobra lo que se envió (cobrarApartado), nunca lo retenido completo; o se libera.
  await B.uno("apartados", async () => (await import("./apartados")).repararApartados(negocio));
  // Auto y Hogar (4d): estimado y «algo más» (liquidaciones a medias, retenciones que vencen).
  await B.uno("estimados", async () => (await import("./estimados")).repararEstimados(negocio));
  B.fin();
}

/* Devolver dinero de un cobro (total o parcial). Lo hace el negocio (desde su pedido) o To'Latino (Soporte o
   Transacciones) o una política (cancelar a tiempo). Idempotente por `idem`. La comisión baja en proporción.
   21 nov (9t) · SIEMPRE en dos pasos, como los boletos (6d) y Soporte (support_refunds): la pasarela nunca va antes que la base.
   (1) anotarDevolucionPago, en una transacción con el cobro bloqueado: la devolución queda 'pending' con su llave (la base no deja que lo
       pendiente + lo hecho pase de lo cobrado: refunds_tope) y la auditoría de quien decide (alGuardar) entra ahí mismo.
   (2) ejecutarDevolucionPago: la pasarela con la MISMA llave (la misma llave nunca devuelve dos veces). El «sí» se cierra en otra transacción
       ('done', payments, la operación, una vez: update … where status = 'pending'). Un «no» de la pasarela la deja 'failed' y su saldo libre
       (la llave queda libre para otro intento). Sin respuesta (red, error de Stripe), sigue 'pending' y el barrido la vuelve a preguntar.
   Si el proceso muere entre (1) y (2) o entre el «sí» y el cierre, barrerDevolucionesPago la termina con la misma llave. */
type Msg = { es: string; en: string };
/* otra: ese intento terminó sin que saliera nada; la hoja pide otra llave y el siguiente toque es un intento nuevo (SOP-1). */
export type ResDevolucion = { ok: true } | { ok: false; msg: Msg; enCamino?: true; disputa?: true; otra?: true };
export type DevueltoVisto = { devuelto: number; kinds?: string[] };
type InDevolver = { paymentId: string; centavos: number; por: "business" | "admin" | "policy"; actorId: string | null; motivo: string; idem: string;
  /* 0209 · «Devolver otra vez» unos boletos: la devolución fallida de la que es (la base lo comprueba: refunds_otra_vez). */
  otraVezDe?: string;
  /* Seguridad · S-65 */
  visto?: DevueltoVisto;
  /* Seguridad · S-65 · Lo que la persona mandó devolver, si esta es una parte (devolverOperacion). */
  total?: number;
  /* 9v · Nadie mira una pantalla que la pueda repetir (el negocio canceló y el sistema devuelve: devolverAlCancelar): un «no» de Stripe alerta al equipo. */
  nadieMira?: boolean;
  /* 9dd-2 (0423 refunds.keep_transfer) · La paga To'Latino sin tocar la transferencia del negocio (Stripe: sin reverse_transfer). Solo el cierre de Drive
     (lib/drive-dinero.ts) después de su recobro: culpa de DoorDash o pedido perdido (§4.8). */
  conservar?: boolean;
  /* 9dd-6 (cuarta revisión, 0432) · La devolución del PROPIO cierre de Drive (lib/drive-dinero.ts › cerrarDrive, llave «drive-dev-<entrega>»): su plan ya la
     contó antes de su reverso, así que va estándar. Nadie más la pide: cualquier otra devolución de un pedido con reverso de Drive la paga To'Latino
     (una fila keep_transfer) y lo del negocio va aparte (parteTrasDrive). La base lo exige (refunds_conserva_drive). */
  delCierre?: boolean;
  /* KG + JP · La visita de un plan que ese cobro pagaba se quita en ESTA transacción (cancelar el plan): su mes no pasa a revisión (plan-meses › mesSegunPago). */
  sinVisita?: boolean };
const STRIPE_NO: Msg = { es: "Stripe no pudo hacer la devolución. Prueba de nuevo en un momento.", en: "Stripe could not make the refund. Try again in a moment." };
const enCamino = (n: number): Msg => ({ es: `Stripe no contestó. La devolución de ${money(n)} quedó en camino y se termina sola en unos minutos: no la repitas.`,
  en: `Stripe did not answer. The ${money(n)} refund is on its way and finishes by itself in a few minutes: do not repeat it.` });
/* Lo que la pasarela contesta SIN decir si devolvió (sin respuesta, error de Stripe, otra llamada con la misma llave en curso): la devolución
   sigue pendiente y se vuelve a preguntar con la misma llave. Cualquier otro código es un «no» de verdad. */
const SIN_RESPUESTA = new Set(["red", "api_error", "error", "rate_limit", "rate_limit_error", "lock_timeout", "idempotency_key_in_use", "idempotency_error"]);
export const sinRespuesta = (codigo: string): boolean => SIN_RESPUESTA.has(codigo);
/* Stripe guarda la respuesta de una llave 24 h: después, preguntar con la misma llave ya no es seguro (podría devolver otra vez). */
const HORAS_LLAVE = 23;

/* Seguridad · S-65 */
export const yaDevuelto = (n: number): Msg => (n > 0
  ? { es: `Ya hay una devolución de ${money(n)} hecha hace un momento. Revísala antes de hacer otra.`, en: `There is already a ${money(n)} refund made a moment ago. Review it before making another.` }
  : { es: "Lo devuelto cambió mientras lo mirabas. Actualiza la pantalla antes de devolver.", en: "The refunded amount changed while you were looking at it. Refresh the screen before refunding." });
/* KG + JP · El dinero de un cobro cambió: si es la mensualidad de un plan del Hogar, el estado de su mes lo sigue (plan-meses › mesSegunPago), en la transacción de quien lo cambia y con
   el cobro ya tomado. */
async function mesDelCobro(c: PoolClient, pago: string, x: { sinVisita?: boolean } = {}): Promise<void> {
  if ((await c.query(`select 1 from payments where id = $1::bigint and kind = 'plan'`, [pago])).rows.length) await (await import("./plan-meses")).mesSegunPago(c, pago, x);
}
/* SOP-1 · Con esa llave (todas sus partes) hay algo hecho o en camino. Si la pasarela lo rechazó todo, no se devolvió nada: el monto corregido va con otra llave, entero (la cerrada no cambia). */
const algoVivo = async (c: PoolClient, pago: string, idem: string) => !!(await c.query(`select 1 from refunds r join payments p on p.id = r.payment_id
   where p.operation_id = (select operation_id from payments where id = $1::bigint) and r.status <> 'failed' and (r.idem_key = $2 or r.idem_key = $2 || '-p' || p.id::text) limit 1`, [pago, idem.replace(/-p\d{1,18}$/, "")])).rowCount;
/* Paso 1, dentro de la transacción de quien llama. Devuelve la devolución (nueva o la que ya tenía esa llave). */
export async function anotarDevolucionPago(c: PoolClient, x: InDevolver, alGuardar?: AlGuardar<{ pago: string; centavos: number }>):
  Promise<{ ok: true; id: string; monto: number; estado: "pending" | "done" | "manual" } | { ok: false; msg: Msg; disputa?: true; otra?: true }> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "cobros" }); // Seguridad · S-02 (0471): el motor de devoluciones; respeta lo ya declarado
  // Primero el candado del cobro; lo pendiente se suma DESPUÉS, en otra consulta: la que espera el candado ve así lo que la otra acaba de anotar
  // (una subconsulta en la misma sentencia del `for update` miraría la foto de antes de esperar).
  const p0 = (await c.query<{ id: string; amount: number; refunded: number; status: string }>(
    `select p.id::text, p.amount_cents as amount, p.refunded_cents as refunded, p.status from payments p where p.id = $1::bigint for update`, [x.paymentId])).rows[0];
  if (!p0) return { ok: false, msg: { es: "Ese cobro no existe.", en: "That charge does not exist." } };
  const q0 = await quedaDe(c, p0.id), p = { ...p0, refunded: q0.devuelto + q0.banco }; // S-95 (0612) · S-98: lo que ya devolvió el banco, también
  // La misma llave = la misma devolución (hecha, en camino o resuelta a mano): no se anota ni se audita otra vez.
  const ya = (await c.query<{ id: string; st: string; amt: number; pid: string; mano: boolean }>(
    `select id::text, status as st, amount_cents as amt, payment_id::text as pid, manual_at is not null as mano from refunds where idem_key = $1`, [x.idem])).rows[0];
  const lla = x.actorId ? llaveDentro(x.idem) : null; // Seguridad · S-65
  if (ya) {
    if (lla && ya.pid === p.id && ya.amt !== Math.round(x.centavos)) return { ok: false, msg: otroMonto(ya.amt) };
    if (ya.pid !== p.id || ya.st === "failed") return { ok: false, msg: { es: "Esa devolución ya no vale. Actualiza la pantalla.", en: "That refund is no longer valid. Refresh the screen." } };
    return { ok: true, id: ya.id, monto: ya.amt, estado: ya.mano ? "manual" : ya.st === "done" ? "done" : "pending" };
  }
  // Seguridad · S-65 · la llave es de esta operación (la de Soporte, de su caso: la mira resolverYDevolver) y de este monto
  const de = lla && lla.clase !== "devolucion_caso" ? (await c.query<{ n: string }>(`select o.number as n from payments p join operations o on o.id = p.operation_id where p.id = $1::bigint`, [p.id])).rows[0]?.n ?? "" : null;
  if (lla && x.actorId) {
    const cb = await llaveCambiada(c, x.actorId, lla.clave, lla.clase, de); if (cb) return { ok: false, msg: cb };
    const h = await llaveHecha(c, x.actorId, lla.clave);
    if (h?.monto != null && h.monto !== Math.round(x.total ?? x.centavos) && !(await algoVivo(c, p.id, x.idem))) return { ok: false, msg: NO_SALIO, otra: true };
    if (h?.monto != null && h.monto !== Math.round(x.total ?? x.centavos)) return { ok: false, msg: otroMonto(h.monto) };
  }
  if (x.visto) {
    const h = (await c.query<{ hecho: number; camino: number }>(
      `select coalesce(sum(z.refunded_cents), 0)::int as hecho, coalesce(sum(cobro_devuelto(z.id) - z.refunded_cents), 0)::int as camino
         from payments z where z.operation_id = (select operation_id from payments where id = $1::bigint) and ($2::text[] is null or z.kind = any($2::text[]))`, [p.id, x.visto.kinds ?? null])).rows[0]!;
    if (h.hecho !== x.visto.devuelto || (h.camino > 0 && p.refunded === p0.refunded)) return { ok: false, msg: yaDevuelto(h.hecho - x.visto.devuelto + h.camino) };
  }
  if (!["captured", "partially_refunded"].includes(p.status)) return { ok: false, msg: { es: "Solo se devuelve lo que ya se cobró.", en: "Only charged money can be refunded." } };
  const n = Math.round(x.centavos);
  // S-98 · Con el cobro tomado: una disputa que entra a la vez espera, o ya se ve aquí. Abierta, no sale nada; lo que el banco ya devolvió, tampoco.
  if (q0.disputa) return { ok: false, msg: EN_DISPUTA, disputa: true };
  if (q0.banco > 0 && p.amount - p.refunded <= 0) return { ok: false, msg: DEL_BANCO };
  // S-95 · Mientras no se sepa cuánto queda, no sale otra. Una resuelta a mano no se aclara sola: la decide una persona del equipo (Stripe y refunds_tope ponen el tope).
  if (q0.duda === "mano" && x.por === "admin") p.refunded = p0.amount - q0.equipo;
  else if (q0.duda) return { ok: false, msg: msgDuda(q0.duda) };
  // 6d · Lo pendiente ya cuenta (refunded suma las pendientes, también las de boletos).
  if (!(n > 0) || n > p.amount - p.refunded) return { ok: false, msg: { es: `Puedes devolver hasta ${money(p.amount - p.refunded)}.`, en: `You can refund up to ${money(p.amount - p.refunded)}.` } };
  // Otra devolución de este cobro (no de boletos) sigue en camino: hasta que termine no sale otra con otra llave (sin respuesta de Stripe, la
  // pantalla puede repetir con otra llave: sería devolver dos veces).
  const otra = (await c.query<{ amt: number }>(
    `select r.amount_cents as amt from refunds r where r.payment_id = $1::bigint and r.status = 'pending' and r.manual_at is null
        and not exists (select 1 from ticket_refund_lines l where l.refund_id = r.id) order by r.id limit 1`, [p.id])).rows[0];
  if (otra) return { ok: false, msg: { es: `Hay una devolución de ${money(otra.amt)} en camino para este cobro. Espera a que termine y vuelve a intentarlo.`, en: `A ${money(otra.amt)} refund is on its way for this charge. Wait for it to finish and try again.` } };
  // 9dd-6 (cuarta revisión, 0432) · Con un reverso de Drive en el pedido, al cliente se le hace UNA devolución (esta fila, esta llave) que paga To'Latino
  // (keep_transfer, por el total) y la parte del negocio se anota AQUÍ, en la misma transacción, en el libro de los recobros (drive_recoveries
  // 'refund_share'): se le revierte de su transferencia aparte, cuando la devolución quedó hecha. Sin pareja y sin segunda llave: reintentos, barrido,
  // consulta, Colas, Soporte, ayuda y cancelación la tratan como cualquier devolución. Guardián devolucionUnaTrasDrive.
  // La del propio cierre va estándar SOLO la primera vez: si ya falló una con esa llave, la que se hace otra vez es como cualquier otra (la paga To'Latino
  // con la parte del negocio hasta lo que quede): otra devolución pudo usar entretanto el hueco de la transferencia y el cliente no se queda sin la suya.
  const drive = x.conservar || (x.delCierre && !(await cierreYaFallo(c, p.id, x.idem))) ? null : await parteTrasDrive(c, p.id, n);
  const id = (await c.query<{ id: string }>(
    `insert into refunds (payment_id, amount_cents, reason, initiated_by, actor_id, status, idem_key, retry_of, keep_transfer) values ($1::bigint, $2, $3, $4, $5, 'pending', $6, $7::bigint, $8) returning id::text`,
    [p.id, n, x.motivo.slice(0, 300), x.por, x.actorId, x.idem, x.otraVezDe ?? null, !!x.conservar || !!drive])).rows[0]!.id;
  if (drive && drive.parte + drive.credito > 0) await (await import("./drive-dinero")).anotarParteDevolucion(c, { entrega: drive.entrega, devolucion: id, centavos: drive.parte, credito: drive.credito, actorId: x.actorId });
  await alGuardar?.(c, { pago: p.id, centavos: n });
  await mesDelCobro(c, p.id, { sinVisita: x.sinVisita }); // KG + JP · el mes del plan que ese cobro pagaba
  if (lla) await cerrarLlave(c, x.actorId, lla.clave, lla.clase, de, { ref: `refunds:${id}`, monto: Math.round(x.total ?? x.centavos) }); // Seguridad · S-65
  return { ok: true, id, monto: n, estado: "pending" };
}
/* KG + JP · Todo lo que queda de un pago, en la transacción de quien llama (el cierre de un cobro que llegó cuando ya no aplicaba): declara quién pide ANTES de leer el pago (S-02), y no anota
   nada si el pago está en disputa o ya tiene una devolución en camino o sin resolver (plan_pago_en_duda): null, decide el equipo. ejecutarDevolucionPago, después del commit. */
export async function devolverPagoEntero(c: PoolClient, quien: { sistema: "planes" }, x: { paymentId: string; motivo: string; idem: string; nadieMira: true; sinVisita: true }): Promise<string | null> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, quien);
  const p = (await c.query<{ queda: number }>(`select amount_cents - refunded_cents as queda from payments where id = $1::bigint for update`, [x.paymentId])).rows[0];
  if (!p || (await c.query<{ d: string | null }>(`select plan_pago_en_duda($1::bigint) as d`, [x.paymentId])).rows[0]?.d) return null;
  const r = await anotarDevolucionPago(c, { ...x, centavos: p.queda, por: "policy", actorId: null });
  return r.ok ? r.id : null;
}

/* Paso 2: la pasarela con la llave de la devolución y su cierre. Lo llama devolverPago (y quien anotó en su propia transacción) y el barrido.
   21 nov (9t2) · Pasadas HORAS_LLAVE desde que se anotó, Stripe ya no recuerda la llave: preguntar otra vez podría devolver dos veces. Desde ahí
   nadie la vuelve a mandar (ni el barrido ni un segundo toque de Colas o Soporte): queda en camino y el equipo de dinero la resuelve (alerta).
   alCerrar: lo que quien la pidió escribe en la MISMA transacción que la cierra (la respuesta de Soporte). */
export type AlCerrar = (c: PoolClient) => Promise<void>;
const VIEJA: Msg = { es: "Esta devolución lleva más de un día sin respuesta de Stripe: el equipo de dinero la revisa y la resuelve. No la repitas.",
  en: "This refund has had no answer from Stripe for over a day: the money team reviews and resolves it. Do not repeat it." };
/* 9t7 (0206) · La llave que va a Stripe: la de la fila la primera vez; si la consulta dijo que nunca llegó y la llave volvió a valer (key_n), OTRA llave
   (Stripe pudo guardar la respuesta de la anterior): la misma intención, con sus líneas, su caso y su auditoría. */
/* 24 dic · Una devolución rechazada suelta su llave en la base, pero la pasarela recuerda la suya (con el «no», o con otro monto): el intento siguiente con la misma base manda OTRA.
   Se cuentan las llaves que gastaron las fallidas anteriores (cada una, la suya y las que volvieron a valer); no cambian más, así que un reintento de esta manda siempre la misma. Con una
   en camino o en duda no hay otra fila con su llave (idem_key es única), y nada cambia. */
const LLAVES_GASTADAS = `(select coalesce(sum(x.key_n + 1), 0)::int from refunds x where x.payment_id = r.payment_id and x.id < r.id and x.status = 'failed' and split_part(x.idem_key, '~fallida-', 1) = left(r.idem_key, 180))`;
/* Seguridad · S-124 (0774) · Ya mandada por la app de antes (sin sent_key_n) y con llaves gastadas: no se sabe con cuál salió. Nadie la manda sola; la revisa el equipo de dinero (alias r). */
export const LLAVE_SIN_SABER = `(r.sent_at is not null and r.sent_key_n is null and ${LLAVES_GASTADAS} > 0 and not exists (select 1 from ticket_refund_lines l where l.refund_id = r.id))`;
export const llaveDe = (idem: string, n: number) => (n > 0 ? `${idem}-r${n}` : idem);
/* S-124 · A revisión: la alerta del equipo de dinero (una por devolución; la de una que ya estaba la puso la 0774) y nada más. */
async function aRevision(r: { id: string; amt: number; biz: string | null; city: string | null }): Promise<ResDevolucion> {
  await (await import("./dinero-alertas")).alertar("refund_stuck", r.id, { monto: r.amt, negocio: r.biz, ciudad: r.city, detalle: {
    es: `Una devolución de ${money(r.amt)} quedó a medias al actualizar la app: no se manda sola. Pregúntale a Stripe desde esta alerta: si salió, se cierra sola; si no, decide el equipo.`,
    en: `A ${money(r.amt)} refund was left halfway by an app update: it is not sent by itself. Ask Stripe from this alert: if it went out, it closes by itself; if not, the team decides.` } });
  return { ok: false, msg: A_REVISION, enCamino: true };
}
const A_REVISION: Msg = { es: "Esta devolución la revisa el equipo de dinero antes de seguir. No la repitas.", en: "The money team reviews this refund before it continues. Do not repeat it." };
/* S-98 · Con «refunds»: el cobro está en disputa, o el banco ya devolvió tanto que esta no cabe. */
export async function ejecutarDevolucionPago(id: string, o: { barrido?: boolean; alCerrar?: AlCerrar; nadieMira?: boolean } = {}): Promise<ResDevolucion> {
  const r = (await qAcceso<{ id: string; amt: number; idem: string; kn: number; st: string; mano: boolean; vieja: boolean; sinsaber: boolean; gast: number; pi: string; plataforma: boolean; sincom: boolean; biz: string | null; city: string | null; por: string }>({ sistema: "cobros" }, 
    `select r.id::text, r.amount_cents as amt, r.idem_key as idem, r.key_n + ${LLAVES_GASTADAS} as kn, r.status as st, r.manual_at is not null as mano, coalesce(r.key_from, r.created_at) <= now() - make_interval(hours => $2::int) as vieja, ${LLAVE_SIN_SABER} as sinsaber, ${LLAVES_GASTADAS} as gast,
            p.stripe_payment_intent as pi, (p.transfer_group is not null or r.keep_transfer) as plataforma, p.fee_cents = 0 as sincom, r.initiated_by as por, p.business_id as biz, p.city_id as city
       from refunds r join payments p on p.id = r.payment_id where r.id = $1::bigint`, [id, HORAS_LLAVE])).rows[0];
  if (!r) return { ok: false, msg: STRIPE_NO };
  // Resuelta a mano (el cliente recibió su dinero fuera de Stripe): nunca se vuelve a pedir a Stripe (sería pagar dos veces).
  if (r.st === "done" || r.mano) return { ok: true };
  if (r.st !== "pending") return { ok: false, msg: STRIPE_NO };
  if (r.vieja) return { ok: false, msg: VIEJA, enCamino: true };
  if (r.sinsaber) return aRevision(r);
  // S-98 · Si el banco abrió (o cerró) una disputa entre anotarla y mandarla, no se manda. Queda fallida, como si Stripe hubiera dicho que no: libera el saldo y, si nadie mira, alerta al equipo.
  const d = (await qAcceso<{ abierta: boolean }>({ sistema: "cobros" }, `select cobro_en_disputa(refunds.payment_id) as abierta from refunds where id = $1::bigint and status = 'pending' and manual_at is null and sent_at is null and (cobro_en_disputa(refunds.payment_id) or (cobro_al_banco(refunds.payment_id) > 0 and (select p.amount_cents from payments p where p.id = refunds.payment_id) - cobro_devuelto_al_mandar(refunds.id) < cobro_al_banco(refunds.payment_id)))`, [r.id])).rows[0];
  if (d) {
    if (!(await fallarDevolucionPago(r, "charge_disputed", o.barrido || o.nadieMira || r.por === "policy" ? "stuck" : null, false, true))) return { ok: false, msg: enCamino(r.amt), enCamino: true }; // otro la mandó mientras tanto
    return { ok: false, msg: d.abierta ? EN_DISPUTA : DEL_BANCO, ...(d.abierta ? { disputa: true as const } : {}) };
  }
  // 9t7 · Que se manda (sent_at) y con qué dato buscable (gateway_ref), ANTES de la llamada y en una sentencia; el dato, solo la primera vez (un reintento de
  // una que salió sin él va sin él: la misma llave con otros parámetros, Stripe la rechaza).
  const m = (await db().query<{ gref: string | null; skn: number | null }>(`update refunds set gateway_ref = case when sent_at is null then 'refunds:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()), last_sent_at = greatest(last_sent_at, now()), sent_key_n = case when sent_at is null then $2::int else sent_key_n end where id = $1::bigint and status = 'pending' and manual_at is null returning gateway_ref as gref, sent_key_n as skn`, [r.id, r.kn])).rows[0];
  if (!m) return { ok: false, msg: STRIPE_NO };
  if (m.skn === null && r.gast > 0) return aRevision(r); // S-124 · la app de antes la mandó entre leerla y tomarla
  // Un cobro de la plataforma (boletos) no tiene transferencia ni comisión de destino que revertir; 9dd-2 · la de Drive con keep_transfer no la toca.
  const g = await pasarela.devolver(r.pi, r.amt, llaveDe(r.idem, r.kn), { plataforma: r.plataforma, ...(r.sincom && !r.plataforma ? { sinComision: true } : {}), ...(m.gref ? { meta: { tl_intencion: m.gref } } : {}) }).catch(() => ({ ok: false as const, id: undefined, codigo: "error" }));
  if (g.ok) return cerrarDevolucionPago(r.id, g.id ?? null, o.alCerrar);
  const codigo = String(g.codigo ?? "error").slice(0, 60);
  if (SIN_RESPUESTA.has(codigo)) {
    await db().query(`update refunds set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending' and manual_at is null`, [r.id, codigo]);
    return { ok: false, msg: enCamino(r.amt), enCamino: true };
  }
  await fallarDevolucionPago(r, codigo, o.barrido || o.nadieMira || r.por === "policy" ? "stuck" : null);
  return { ok: false, msg: STRIPE_NO, otra: true };
}
/* El «no» de Stripe (al mandarla, o lo que dijo la consulta pasada la llave: 9t7), una vez: 'failed' libera el saldo (el tope cuenta solo lo pendiente y lo
   hecho) y su llave, con la fila del caso de Soporte en la misma transacción. alerta: «stuck» cuando nadie mira la pantalla (el barrido, una política);
   «fallida» cuando lo dijo la consulta (alerta refund_failed, con la auditoría del cierre). nunca: la consulta dijo que nunca llegó y el cobro cambió. */
export async function fallarDevolucionPago(r: { id: string; amt: number; idem: string; biz: string | null; city: string | null }, codigo: string, alerta: "stuck" | "fallida" | null, nunca = false, sinMandar = false): Promise<boolean> {
  const f = await tx(async (c) => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "cobros" }); // Seguridad · S-02 (0471)
    // (Revisión de Fable de d46aac2, M3) El cobro PRIMERO: al pasar a 'failed', la base (refunds_fallida_al_banco, 0266) pide el cobro; el cierre de una
    // disputa lo toma antes que las devoluciones. Con este orden no hay bloqueo mutuo. Guardián martesMiraFallidas.
    if (AL_MOMENTO.test(r.idem)) await bloquearCaso(c as PoolClient, r.idem); // 1514 · su solicitud vuelve a abrirse: se toma antes que el cobro
    await c.query(`select 1 from payments p where p.id = (select r.payment_id from refunds r where r.id = $1::bigint) for update`, [r.id]);
    // 'failed' libera el saldo (el tope cuenta solo lo pendiente y lo hecho) y su llave (la fila guarda la original con «~fallida-<id>»): el
    // mismo toque otra vez es otro intento, como antes, sin una fila que diga «hecha».
    const u = (await c.query<{ op: string; pid: string; otra: string | null; raiz: string | null }>(
      `update refunds r set status = 'failed', attempts = least(10000, r.attempts + 1), last_error = left($2, 120), idem_key = left(r.idem_key, 180) || '~fallida-' || r.id::text
         from payments p where r.id = $1::bigint and r.status = 'pending' and r.manual_at is null and (not $3::boolean or r.sent_at is null) and p.id = r.payment_id
       returning p.operation_id::text as op, p.id::text as pid, r.retry_of::text as otra, (select split_part(x.idem_key, '~fallida-', 1) from refunds x where x.id = r.lines_of) as raiz`, [r.id, codigo, sinMandar])).rows[0];
    if (u?.otra) {
      // 0209 · La de otra vez de unos boletos: lo que la cancelación del evento contaba vuelve a restarse (devolverOtraVez lo había sumado).
      const cx = /^evtcx-(\d{1,18})-\d{1,18}$/.exec(u.raiz ?? "");
      if (cx) await c.query(`update event_cancellations set refunded_cents = greatest(0, refunded_cents - $2::int) where id = $1::bigint`, [cx[1], r.amt]);
    }
    if (u) {
      await mesDelCobro(c, u.pid);
      await evento(c, u.op, "refund_failed", { es: `Stripe no hizo la devolución de ${money(r.amt)}`, en: `Stripe did not make the ${money(r.amt)} refund` });
      // 9t2 · La fila del caso de Soporte (la misma llave) queda fallida con ella, en la misma transacción: nadie tiene que volver a tocar.
      await c.query(`update support_refunds set status = 'failed', fail_reason = left($2, 200), done_at = now() where idem_key = $1 and status = 'pending'`, [r.idem, STRIPE_NO.es]);
      if (alerta === "fallida") await (await import("./consulta-pasarela")).auditarCierre(c, "refunds", r.id, r.city, { estado: nunca ? "nunca llegó a Stripe: no se volvió a mandar" : "fallida", monto: money(r.amt) });
    }
    return u ? { otra: u.otra } : null;
  });
  // 0209 · Una devolución de otra vez de unos boletos que falla tiene SU alerta refund_failed (desde ella se puede devolver otra vez) y la de antes se reabre.
  if (f?.otra) {
    const { alertar, reabrirOtraVez } = await import("./dinero-alertas");
    await alertar("refund_failed", r.id, { monto: r.amt, negocio: r.biz, ciudad: r.city, detalle: {
      es: `La devolución de otra vez de ${money(r.amt)} de unos boletos (la fallida de antes: ${f.otra}) también falló: Stripe dijo que no (${codigo}). Los boletos siguen devueltos y su saldo volvió al cobro: decide con la persona si se le devuelve otra vez.`,
      en: `The ${money(r.amt)} refund made again for some tickets (the earlier failed one: ${f.otra}) also failed: Stripe said no (${codigo}). The tickets stay refunded and the balance is back on the charge: decide with the person whether to refund again.` } }).catch(() => undefined);
    await reabrirOtraVez(f.otra, r.id).catch(() => false);
    if (alerta === "stuck" || alerta === "fallida") return true;
  }
  if (f && AL_MOMENTO.test(r.idem)) { await avisaMomento(r.id); if (await (await import("./ayuda-momento")).volvioAlNegocio(r.id).catch(() => false)) return true; } // 1514 · la contesta el negocio, con plazo nuevo; si no volvió a él, sigue la alerta al equipo
  // Desde el barrido, o en una devolución por política (cancelar a tiempo: la hace el sistema), nadie está mirando la pantalla: el equipo de dinero
  // lo sabe (una vez por devolución).
  if (f && alerta === "stuck") await (await import("./dinero-alertas")).alertar("refund_stuck", r.id, { monto: r.amt, negocio: r.biz, ciudad: r.city,
    detalle: codigo === "charge_disputed" ? { es: `Devolución de ${money(r.amt)}: no se mandó, porque el banco tiene, o ya resolvió, una disputa de ese cobro. Cuando la cierre, mira si todavía falta algo.`,
      en: `Refund of ${money(r.amt)}: it was not sent, because the bank has, or already closed, a dispute on that charge. Once it closes, check whether anything is still due.` } : { es: `Devolución de ${money(r.amt)}: al terminarla, Stripe dijo que no (${codigo}). Quedó fallida y su saldo libre: si todavía se debe, devuélvela otra vez.`,
      en: `Refund of ${money(r.amt)}: when finishing it, Stripe said no (${codigo}). It is now failed and its balance free: if it is still owed, refund it again.` } }).catch(() => undefined);
  // 9t7 · Lo dijo la consulta a la pasarela (pasada la llave): la alerta de una devolución que Stripe dio por fallida, una vez.
  if (f && alerta === "fallida") await (await import("./dinero-alertas")).alertar("refund_failed", r.id, { monto: r.amt, negocio: r.biz, ciudad: r.city, detalle: nunca
    ? { es: `Devolución de ${money(r.amt)}: nunca llegó a Stripe y no se volvió a mandar sola (el cobro cambió mientras tanto o quedó a medias al actualizar la app). Quedó fallida y su saldo libre: si todavía se debe, devuélvela otra vez.`,
        en: `Refund of ${money(r.amt)}: it never reached Stripe and was not sent again by itself (the charge changed meanwhile or an app update left it halfway). It is now failed and its balance free: if it is still owed, refund it again.` }
    : { es: `Devolución de ${money(r.amt)}: Stripe la tiene como fallida (lo dijo la consulta). Quedó fallida y su saldo libre: si todavía se debe, devuélvela otra vez.`,
        en: `Refund of ${money(r.amt)}: Stripe has it as failed (the query said so). It is now failed and its balance free: if it is still owed, refund it again.` } }).catch(() => undefined);
  return !!f;
}

/* 9v (25 nov) · Lo que de verdad pasa con las devoluciones de una operación, para que su pantalla no diga «Te devolvemos todo» sin mirar: en camino (pendiente:
   Stripe no contestó y el barrido la sigue mandando con la misma llave) y fallida (Stripe dijo que no y nadie la volvió a hacer ni la resolvió a mano). Lo
   hecho ya lo dice refunded_cents (devueltoDelLibro). Guardián devueltoSoloSiSalio. */
export async function devolucionesDe(opId: string): Promise<{ camino: number; fallida: number }> {
  return (await qAcceso<{ camino: number; fallida: number }>({ sistema: "cobros" }, 
    `select coalesce(sum(r.amount_cents) filter (where r.status = 'pending'), 0)::int as camino,
            coalesce(sum(r.amount_cents) filter (where r.status = 'failed' and r.manual_at is null and r.outside_at is null and r.chargeback_at is null and not exists (select 1 from refunds y where y.retry_of = r.id)), 0)::int as fallida
       from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint`, [opId])).rows[0] ?? { camino: 0, fallida: 0 };
}

/* Lo devuelto de un cobro sale del libro (la suma de las devoluciones hechas), nunca de sumar otra vez: si el webhook charge.refunded ya lo había
   contado (greatest), no se cuenta dos veces. La usan el cierre de aquí y el de los boletos (lib/boletos-despues.ts). */
export async function devueltoDelLibro(c: Q, pid: string): Promise<{ st: string; op: string }> {
  return (await c.query<{ st: string; op: string }>(
    `with x as (select coalesce(sum(amount_cents), 0)::int as hecho from refunds where payment_id = $1::bigint and status = 'done')
     update payments p set refunded_cents = least(p.amount_cents, greatest(p.refunded_cents, x.hecho)),
            status = case when least(p.amount_cents, greatest(p.refunded_cents, x.hecho)) >= p.amount_cents then 'refunded' else 'partially_refunded' end, updated_at = now()
       from x where p.id = $1::bigint returning p.status as st, p.operation_id::text as op`, [pid])).rows[0]!;
}

/* El «sí» de la pasarela, en su transacción y una sola vez (lo devuelto, de devueltoDelLibro). Avisa a la persona solo quien la cierra.
   9t2 · En la MISMA transacción se cierra lo que esa devolución deja hecho en su caso (cerrarDelCaso, por su llave), la cierre quien la cierre:
   quien la pidió o el barrido. Lo del caso se cierra con el caso ya tomado (bloquearCaso, antes del cobro: el orden de quien la anota con caso). */
/* 9t7 · porConsulta: la cerró lo que dijo la consulta a la pasarela (pasada la llave): su auditoría de sistema en la misma transacción. */
export async function cerrarDevolucionPago(id: string, stripeId: string | null, alCerrar?: AlCerrar, porConsulta = false): Promise<ResDevolucion> {
  const guardar = async () => { const h = await tx(async (c) => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "cobros" }); // Seguridad · S-02 (0471)
    // (Revisión de Fable de c6b39c6, b) El caso, el cobro y DESPUÉS la devolución: el orden de quien la anota con caso (Soporte `tk-` y la respuesta del
    // negocio en Ayuda con la cita `ayb-h`: el caso y después el cobro; `ayc-` y `sop-q` anotan sin tomar la solicitud) y el de quien la da por fallida
    // (fallarDevolucionPago, refunds_al_banco: el cobro y después la devolución). Antes tomaba la devolución primero y el cobro al final: contra
    // fallarDevolucionPago sobre la misma devolución, bloqueo mutuo. Guardián martesMiraFallidas.
    const k = (await c.query<{ idem: string }>(`select idem_key as idem from refunds where id = $1::bigint`, [id])).rows[0];
    if (k) await bloquearCaso(c, k.idem);
    await c.query(`select 1 from payments p where p.id = (select r.payment_id from refunds r where r.id = $1::bigint) for update`, [id]);
    const u = (await c.query<{ pid: string; amt: number; idem: string; city: string | null; otra: string | null; conserva: boolean }>(
      `update refunds set status = 'done', stripe_refund_id = coalesce(stripe_refund_id, $2), done_at = now(), last_error = null
        where id = $1::bigint and status = 'pending' and manual_at is null returning payment_id::text as pid, amount_cents as amt, idem_key as idem, (select y.city_id from payments y where y.id = payment_id) as city, retry_of::text as otra, keep_transfer as conserva`, [id, stripeId])).rows[0];
    if (!u) return null;
    if (porConsulta) await (await import("./consulta-pasarela")).auditarCierre(c, "refunds", id, u.city, { estado: "hecha", devolucion: stripeId, monto: money(u.amt) });
    await alCerrar?.(c);
    const caso = await cerrarDelCaso(c, { idem: u.idem, amt: u.amt }, !!alCerrar);
    const l = await devueltoDelLibro(c, u.pid);
    const p = (await c.query<{ uid: string; num: string; kind: string; brand: string | null; l4: string | null }>(
      `select p.user_id::text as uid, o.number as num, o.kind, p.card_brand as brand, p.card_last4 as l4 from payments p join operations o on o.id = p.operation_id where p.id = $1::bigint`, [u.pid])).rows[0]!;
    // S-82 (24 dic) · Una renta con otro cobro vivo (la que sí se llevó, o su depósito) dice el de ese: no pasa a «devuelta» porque volvió uno que no se debía.
    await c.query(`update operations o set pay_status = coalesce(case when o.kind = 'rental' then (select max(z.status) from payments z where z.operation_id = o.id and z.status in ('held', 'captured')) end, $2::text) where o.id = $1::bigint and not exists (select 1 from payments t where t.id = $3::bigint and t.kind = 'tip')`, [l.op, l.st, u.pid]); // C-7a · la propina de después no es el cobro del pedido
    await mesDelCobro(c, u.pid);
    await evento(c, l.op, "refunded", { es: `Devolución de ${money(u.amt)}`, en: `Refund of ${money(u.amt)}` });
    return { ...p, amt: u.amt, caso, otra: u.otra, op: l.op, conserva: u.conserva, idem: u.idem };
  }); return h; };
  // S-141 · El dinero ya salió: si se cruza con quien amplía esa ayuda (la operación y después la solicitud) y la base tumba esta, se guarda otra vez.
  const h = await guardar().catch((e) => { if ((e as { code?: string })?.code !== "40P01") throw e; return guardar(); });
  if (!h) {
    const st = (await db().query<{ st: string; mano: boolean }>(`select status as st, manual_at is not null as mano from refunds where id = $1::bigint`, [id])).rows[0];
    return st && (st.st === "done" || st.mano) ? { ok: true } : { ok: false, msg: STRIPE_NO };
  }
  const tarjeta = h.brand && h.l4 ? `${({ visa: "Visa", mastercard: "Mastercard", mc: "Mastercard", amex: "Amex", discover: "Discover", disc: "Discover" } as Record<string, string>)[h.brand] ?? h.brand} ·· ${h.l4}` : { es: "tarjeta", en: "card" };
  const R = refDe(h.kind, h.num);
  // 23 dic · La que hizo el equipo por unos boletos lleva un solo aviso, con quién la paga y qué pasó con el boleto (lib/boletos-devolucion-equipo).
  const equipo = h.kind === "tickets" && await deEquipo(id);
  if (h.kind === "tickets" && /^evt(dsp|sob)-\d{1,18}(-parte)?$/.test(h.idem)) await (await import("./boletos-deuda")).avisarDeuda(id).catch(() => undefined); // 24 dic · disputa ganada o segundo cobro de una fecha cancelada: dice por qué le vuelve
  else if (equipo) await (await import("./boletos-devolucion-equipo")).avisarHecha(id, h.caso);
  else if (!(await sinDecir(h.op))) await (await import("./avisos")).avisar(h.uid, "pay_refund", { monto: money(h.amt), num: R.num, tarjeta }, { href: R.href, ref: R.ref }).catch(() => undefined);
  if (h.caso && !equipo) await (await import("./soporte")).avisarCaso(h.caso, "sop_resuelto").catch(() => undefined);
  if (h.kind === "plan") await (await import("./ayuda-plan")).avisarDevueltoAlNegocio(h.idem, h.amt).catch(() => undefined); // S-111
  // 0209 · La devolución de otra vez de unos boletos quedó hecha: la alerta de la fallida de antes se cierra sola, ya (el barrido también la cierra).
  // 9dd-6 (cuarta revisión, 0432) · La devolución que pagó To'Latino quedó hecha: ahora (y no antes) se le revierte al negocio su parte, con su llave
  // (lib/drive-dinero.ts, el único que escribe y manda lo del recobro). Si esto no llega a correr, su barrido la manda; un «no» de Stripe alerta al
  // equipo de dinero y al cliente no le toca nada.
  if (h.conserva) {
    try { await (await import("./drive-dinero")).mandarPartesDevolucion(h.op); }
    catch (e) { console.error(`[drive] parte del negocio de la devolución ${id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
  }
  if (AL_MOMENTO.test(h.idem)) await avisaMomento(id);
  if (h.otra) await (await import("./dinero-alertas")).cerrarAlertaSola("refund_failed", h.otra, { es: `Cerrada sola: la devolución de otra vez quedó hecha (${money(h.amt)}).`, en: `Closed by itself: the refund made again is done (${money(h.amt)}).` }).catch(() => false);
  return { ok: true };
}

/* 1514 · El aviso al negocio de una devolución al momento; si falla, queda en el registro y el dinero no se toca. */
const avisaMomento = async (id: string) => (await import("./ayuda-momento")).avisarAlMomento(id).catch((e) => console.error(`[al momento] aviso de la devolución ${id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
/* 23 dic · ¿La hizo el equipo diciendo quién la paga (operation_events 'team_refund')? Entonces su aviso es el de lib/boletos-devolucion-equipo. */
/* 24 dic (Seguridad · S-02) · Se pregunta después del commit, fuera de la transacción: declara quién pregunta (el cobro tiene RLS y, sin declararlo, la app diría siempre que no). */
export async function deEquipo(id: string): Promise<boolean> {
  return !!(await qAcceso({ sistema: "cobros" }, `select 1 from refunds r join payments p on p.id = r.payment_id join operation_events v on v.operation_id = p.operation_id and v.kind = 'team_refund' and v.note->>'devolucion' = r.id::text where r.id = $1::bigint limit 1`, [id])).rowCount;
}
/* 9t2 · Lo que una devolución hecha cierra en su caso, por su llave, en la transacción que la marca 'done' (una sola vez, la cierre quien la cierre):
   - Soporte (`tk-<clave>`, resolverYDevolver): la fila de support_refunds pasa a hecha, el caso suma lo devuelto y queda resuelto con «Te devolvimos»
     (y la respuesta del equipo: la pone quien la pidió con alCerrar o, si la cerró el barrido, la que quedó guardada al ir en camino), y su auditoría.
   - Ayuda de la cita (`ayb-h<solicitud>-p<cobro>`, el negocio devuelve; `ayc-<solicitud>-p<cobro>`, la persona acepta lo que el negocio propuso):
     help_requests.refunded_cents suma lo que de verdad salió. Nadie más lo suma. Devuelve el número del caso de Soporte (para avisar después). */
/* (Revisión de Fable de c6b39c6, b; y de ce1ad99, 1) El candado del caso de una devolución, por su llave, ANTES del cobro: el caso de Soporte (`tk-…`) o la
   solicitud de Ayuda con la cita (`ayb-h…`, `ayc-…`, y la de la cola `sop-q<cola>`), lo que su cierre o su fallo tocan después. Quien anota `tk-` y
   `ayb-h` toma el caso antes del cobro (este es su orden); `ayc-` y `sop-q` anotan sin tomar la solicitud (y la tocan sin el cobro), así que tomarla aquí
   primero no invierte nada. Sin caso, nada. */
/* 22 dic (S4) · La segunda vuelta de una solicitud ampliada lleva sus propias llaves («ayb-v», «ayc-v»: con las de la primera, lo que se decide después contaría como ya devuelto), y la
   rebaja acordada a media cita y «No me atendieron», la suya («ayr-»). Cierran y fallan como las de siempre. */
/* 1514 · Comida, devolver al momento: la solicitud la sigue la base (refunds_al_momento); aquí solo se toma antes que el cobro y se avisa después. */
const AL_MOMENTO = /^aym-(\d{1,18})-p\d{1,18}(?:~fallida-\d{1,18})?$/;
const AYUDA_2 = /^(?:ayb-v|ayc-v|ayr-)(\d{1,18})(?:-p\d{1,18}){1,2}$/; // dos: la que termina lo que se debe añade la suya (lib/devolucion-sola.ts)
export async function bloquearCaso(c: PoolClient, idem: string): Promise<void> {
  const ay = /^(?:ayb-h|ayc-)(\d{1,18})-p\d{1,18}$/.exec(idem) ?? AYUDA_2.exec(idem) ?? AL_MOMENTO.exec(idem);
  if (ay) { await c.query(`select 1 from help_requests where id = $1::bigint for update`, [ay[1]]); return; }
  const sq = /^sop-q(\d{1,18})(?:-p\d{1,18})?$/.exec(idem);
  if (sq) { await c.query(`select 1 from help_requests h where h.id = (select q.subject_id::bigint from queue_items q where q.id = $1::bigint and q.subject_kind = 'help_request') for update`, [sq[1]]); return; }
  if (/^tk-[0-9a-f-]{36}(?:-p\d{1,18})?$/.test(idem)) await c.query(`select 1 from support_cases c join support_refunds r on r.case_id = c.id where r.idem_key = $1 for update of c`, [idem]);
}
export async function cerrarDelCaso(c: PoolClient, r: { idem: string; amt: number }, conRespuesta: boolean): Promise<string | null> {
  const ay = /^(?:ayb-h|ayc-)(\d{1,18})-p\d{1,18}$/.exec(r.idem) ?? AYUDA_2.exec(r.idem);
  if (ay) { await c.query(`update help_requests set refunded_cents = refunded_cents + $2, updated_at = now() where id = $1::bigint`, [ay[1], r.amt]); return null; }
  // Soporte: lo cierra lib/soporte-equipo (la respuesta guardada, tapada, y el caso) en esta misma transacción.
  if (/^tk-[0-9a-f-]{36}(?:-p\d{1,18})?$/.test(r.idem)) {
    // Seguridad · S-02 · support_messages tiene RLS: si la transacción no trae quién pide (el webhook o el barrido), la devolución la cierra el sistema.
    if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "devolucion" });
    return (await import("./soporte-equipo")).cerrarCasoDevuelto(c, r.idem, r.amt, conRespuesta);
  }
  return null;
}

export async function devolverPago(x: InDevolver, alGuardar?: AlGuardar<{ pago: string; centavos: number }>): Promise<ResDevolucion> {
  const a = await tx((c) => anotarDevolucionPago(c, x, alGuardar));
  if (!a.ok) return a;
  if (a.estado !== "pending") return { ok: true };
  return ejecutarDevolucionPago(a.id, { nadieMira: x.nadieMira });
}

/* 9v (25 nov, tercera tanda) · El NEGOCIO cancela (la salida de un viaje, una mesa de la noche, una inscripción o el grupo, una fecha de fiesta) y el sistema
   devuelve todo lo cobrado. Antes se tiraba lo que devolvía devolverPago y el aviso decía «Te devolvemos todo» con lo decidido; y como la pide el negocio
   (por 'business'), un «no» de Stripe no avisaba a nadie. Ahora nadie mira una pantalla que la repita (nadieMira: el «no» alerta al equipo de dinero, como
   una política; sin respuesta, el barrido la sigue y alerta si falla) y lo que pasó se lee de la base por su llave: hecha · en camino · fallida. Si ni
   siquiera se pudo anotar (otra devolución de ese cobro sigue en camino), también alerta. Lo retenido se libera; lo que no se cobró no se devuelve. Los
   textos (aviso y panel): lib/devolucion-cancelar.ts. Guardián devueltoSoloSiSalio.
   25 nov (cuarta tanda) · También cuando cancela QUIEN PAGÓ (por la regla: por "policy") y el evento privado: por y seQueda (lo que el negocio se queda por la
   regla, p. ej. la mitad de un viaje cancelado tarde; se devuelve el resto). Y la retención se mira: si la pasarela no la soltó, «retenida» y alerta
   hold_stuck al equipo (una vez por cobro; el barrido la sigue soltando), como el resto de lo que nadie mira. */
export async function devolverAlCancelar(o: { id: string; pay: string | null; pid: string | null; amount: number | null; refunded: number | null },
  x: { actorId: string | null; motivo: string; idem: string; por?: "business" | "policy" | "admin"; seQueda?: number }): Promise<import("./devolucion-cancelar").DevCancelar> {
  const por = x.por ?? "business", quien = por === "business" ? { es: "lo canceló el negocio", en: "The business cancelled" } : por === "admin" ? { es: "lo canceló el equipo de To'Latino", en: "The To'Latino team cancelled" } : { es: "lo canceló el cliente", en: "The client cancelled" };
  if (o.pay === "held") {
    // La retención se mira (soltarRetencion): la que la pasarela no soltó es «retenida» y alerta hold_stuck al equipo, una vez por cobro; la que Stripe
    // ya había cobrado es «cobrada» (la base la anota cobrada y alerta cobrada:<cobro>, que no se cierra sola): nunca «liberada» con el dinero cobrado.
    const s = await soltarRetencion(o.id, { es: `${x.motivo} (${quien.es})`, en: quien.en });
    if (s.e === "retenida" || s.e === "cobrada") return { e: s.e, monto: s.monto, ...(s.regla ? { regla: s.regla } : {}) };
    // «liberada» o «nada» (otro la soltó, o la cambió, mientras tanto): se relee el cobro antes de afirmar; nunca «se soltó $0».
    const y = (await qAcceso<{ st: string; amt: number; ref: number }>({ sistema: "cobros" }, `select status as st, coalesce(nullif(held_cents, 0), amount_cents) as amt, refunded_cents as ref from payments where operation_id = $1::bigint and kind in ('full', 'deposit') order by id desc limit 1`, [o.id])).rows[0];
    if (!y) return { e: "nada", monto: 0 };
    if (y.st === "released") return y.amt > 0 ? { e: "liberada", monto: y.amt } : { e: "nada", monto: 0 };
    // 25 nov (revisión de 483a3af) · Si el barrido ganó la carrera y aplicó la regla de la cancelación tarde, se dice lo que aplicó (reglaTardeLeida).
    if (y.st === "captured" || y.st === "partially_refunded") {
      const regla = await reglaTardeLeida(o.id).catch((e) => { console.error(`[cobrada] operación ${o.id}: la regla aplicada no se pudo leer: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return null; });
      return { e: "cobrada", monto: Math.max(0, y.amt - y.ref), ...(regla ? { regla } : {}) };
    }
    if (y.st === "held") return { e: "retenida", monto: y.amt };
    return { e: "nada", monto: 0 };
  }
  if (!o.pid || !o.amount || !["captured", "partially_refunded", "refunded"].includes(o.pay ?? "")) return { e: "nada", monto: 0 };
  // S-95 · Lo que de verdad queda, de la base. En duda solo sirve para decirlo: no sale nada hasta saberlo (la deuda, abajo).
  const q = await txAcceso({ sistema: "cobros" }, (c) => quedaDe(c, o.pid!)), seQueda = Math.max(0, Math.round(x.seQueda ?? 0));
  const falta = (q.duda ? o.amount - (o.refunded ?? 0) : q.queda) - seQueda;
  // 25 nov (revisión de 621f214) · Nada más que devolver y algo se queda: si la devolución de esta llave ya existe (la pidió otro: la cancelación y el barrido
  // la encontraron cobrada los dos), se dice lo que pasó con ella; sin ella, «nada». Guardián liberarMira.
  // 26 nov (revisión de 5255ce2, a) · Sin seQueda (cancela el negocio, o la regla devuelve todo) y nada que devolver: «hecha» dice lo que tocaba por ESTA
  // cancelación, la devolución de su llave (la pidió otro intento de la misma cancelación), nunca refunded_cents del cobro entero (incluye lo devuelto antes por
  // otro motivo). Sin ella no se puede saber cuánto fue por esta: «hecha» sin cifra (monto 0: devolucion-cancelar dice «ya se había devuelto todo lo cobrado»).
  // Todo lo que falta va en una que todavía no termina: no se dice «hecha». Si esa no llega, la deuda lo termina.
  const deber = () => txAcceso({ sistema: "cobros" }, (c) => deberResto(c, { opId: o.id, pago: o.pid!, idem: x.idem, motivo: { es: x.motivo, en: quien.en }, por, actorId: x.actorId, seQueda }));
  const vuela = o.amount - (o.refunded ?? 0) - seQueda;
  if (falta <= 0 && q.camino && vuela > 0 && !(await devDeLaLlave(o.pid, x.idem))) { await deber(); return { e: "en_camino", monto: vuela }; }
  if (falta <= 0 && q.banco > 0) return (await devDeLaLlave(o.pid, x.idem)) ?? { e: "banco", monto: q.banco }; // S-98
  if (falta <= 0) return (await devDeLaLlave(o.pid, x.idem)) ?? (x.seQueda ? { e: "nada", monto: 0 } : { e: "hecha", monto: 0 });
  // S-98 · Con una disputa abierta no sale nada: lo que toque queda como deuda, que espera a que el banco la cierre (lib/devolucion-sola.ts) y devuelve solo lo que falte.
  if (q.disputa) {
    const k = await devDeLaLlave(o.pid, x.idem);
    if (k && k.e !== "fallida") return k;
    await deber();
    return { e: "disputada", monto: falta };
  }
  // En duda no sale nada, lo pida quien lo pida: aquí el monto lo calcula el servidor, no una persona. «mano»: no sale sola; el equipo tiene su alerta (mano:<devolución>).
  if (q.duda) {
    const k = await devDeLaLlave(o.pid, x.idem);
    if (k && k.e !== "fallida") return k;
    await deber();
    return { e: q.duda === "mano" ? "fallida" : "en_camino", monto: falta };
  }
  // 9dd-6 (cuarta revisión) · UNA devolución con su llave, también tras un recobro de Drive (anotarDevolucionPago decide quién la paga): sin partes.
  const r = await devolverPago({ paymentId: o.pid, centavos: falta, por, actorId: x.actorId, motivo: x.motivo, idem: x.idem, nadieMira: true });
  if (r.ok) return { e: "hecha", monto: falta };
  // Lo que quedó en la base con esa llave (una fallida guarda la suya con «~fallida-<id>»).
  const f = (await db().query<{ st: string; amt: number; mano: boolean }>(
    `select status as st, amount_cents as amt, manual_at is not null as mano from refunds where payment_id = $1::bigint and split_part(idem_key, '~fallida-', 1) = $2 order by id desc limit 1`, [o.pid, x.idem])).rows[0];
  if (f && (f.st === "done" || f.mano)) return { e: "hecha", monto: f.amt };
  if (f?.st === "pending") return { e: "en_camino", monto: f.amt };
  // Hay otra en camino: lo que falta queda escrito como deuda y vuelve solo, exacto, cuando la otra termine (lib/devolucion-sola.ts). Quien canceló ya lo dice.
  if (!f && q.camino) {
    await deber();
    return { e: "en_camino", monto: falta };
  }
  if (!f && r.disputa) { await deber(); return { e: "disputada", monto: falta }; } // la disputa entró entre mirar y anotar
  if (!f) {
    const p = (await qAcceso<{ biz: string | null; city: string | null }>({ sistema: "cobros" }, `select business_id as biz, city_id as city from payments where id = $1::bigint`, [o.pid])).rows[0];
    await (await import("./dinero-alertas")).alertar("refund_stuck", `cancelacion:${x.idem}`.slice(0, 200), { monto: falta, negocio: p?.biz ?? null, ciudad: p?.city ?? null, detalle: {
      es: `${x.motivo} (${quien.es}): la devolución de ${money(falta)} no se pudo anotar (${r.msg.es}). El cliente no la recibió: revisa el cobro en Stripe y devuélvela.`,
      en: `${quien.en}: the ${money(falta)} refund could not be recorded (${r.msg.en}). The client did not get it: check the charge in Stripe and refund it.` } }).catch(() => undefined);
  }
  return { e: "fallida", monto: f?.amt ?? falta };
}

/* S-95 · La deuda de lo que falta de UN cobro cuando ahora no puede salir. Dicha desde que nace: la cancelación que la abre ya avisa; al llegar el dinero sale el aviso de toda devolución. */
export async function deberResto(c: PoolClient, x: { opId: string; pago: string; idem: string; motivo: Msg; por: "business" | "policy" | "admin"; actorId: string | null; seQueda?: number }): Promise<void> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "cobros" });
  await c.query(`insert into refund_dues (operation_id, idem_key, keep_cents, kinds, reason, initiated_by, actor_id, told_at)
           select $1::bigint, $3, $4::int, array[p.kind], $5::jsonb, $6, $7::uuid, now() from payments p where p.id = $2::bigint on conflict (idem_key) do nothing`,
    [x.opId, x.pago, x.idem, Math.max(0, Math.round(x.seQueda ?? 0)), JSON.stringify(x.motivo), x.por === "admin" ? "policy" : x.por, x.actorId]);
}

/* 25 nov (revisión de 621f214) · Lo que pasó con la devolución de una llave de este cobro (una fallida guarda la suya con «~fallida-<id>»): hecha (o resuelta
   a mano) · en camino · fallida; sin fila, null. */
export async function devDeLaLlave(pid: string, idem: string): Promise<import("./devolucion-cancelar").DevCancelar | null> {
  const f = (await db().query<{ st: string; amt: number; mano: boolean }>(
    `select status as st, amount_cents as amt, manual_at is not null as mano from refunds where payment_id = $1::bigint and split_part(idem_key, '~fallida-', 1) in ($2, $2 || '-p' || payment_id) order by id desc limit 1`, [pid, idem])).rows[0];
  if (!f) return null;
  return f.st === "done" || f.mano ? { e: "hecha", monto: f.amt } : f.st === "pending" ? { e: "en_camino", monto: f.amt } : { e: "fallida", monto: f.amt };
}

/* 9dd-6 (cuarta revisión, 0432) · ¿Este cobro es de un pedido con un reverso de Drive? Entonces la devolución al cliente la paga To'Latino entera (una fila
   keep_transfer) y esto dice la PARTE DEL NEGOCIO que se anota con ella: lo que una devolución estándar le habría quitado (en proporción y hacia abajo,
   como Stripe: lib/drive-dinero-calculo › parteDelNegocio), nunca más de lo que queda de su transferencia (drive_transferencia_resta, 0432: lo transferido
   menos las estándar, menos lo revertido por Drive, menos las partes de devoluciones vivas). Lo que no cabe lo pone To'Latino (el negocio queda en cero por
   este cobro, no en negativo). Se llama con el candado del cobro tomado (anotarDevolucionPago). null = sin reverso de Drive (lo de siempre). */
/* ¿Ya falló una devolución de este cobro con esa llave? (la fallida guarda su llave con «~fallida-<id>»). */
async function cierreYaFallo(c: Q, pid: string, idem: string): Promise<boolean> {
  return (await c.query(`select 1 from refunds where payment_id = $1::bigint and status = 'failed' and split_part(idem_key, '~fallida-', 1) = $2 limit 1`, [pid, idem])).rows.length > 0;
}
/* credito: lo que de esa parte YA se le cobró al negocio por una parte huérfana (la de una devolución que Stripe dio por fallida con su parte ya
   revertida: drive_parte_huerfana); cuenta para esta devolución y no se le cobra otra vez. */
async function parteTrasDrive(c: Q, pid: string, centavos: number): Promise<{ entrega: string; parte: number; credito: number } | null> {
  const r = (await c.query<{ t: number; f: number; entrega: string; resta: number; huerfana: number }>(
    `select p.amount_cents as t, p.fee_cents as f, x.delivery_id::text as entrega, drive_transferencia_resta(p.id) as resta, greatest(0, drive_parte_huerfana(p.id)) as huerfana
       from payments p join drive_recoveries x on x.operation_id = p.operation_id and x.kind = 'reverse' where p.id = $1::bigint and p.transfer_group is null`, [pid])).rows[0];
  if (!r) return null;
  const todo = Math.max(0, Math.min(parteDelNegocio(centavos, r.t, r.f), r.resta + r.huerfana)), credito = Math.min(todo, r.huerfana);
  return { entrega: r.entrega, parte: todo - credito, credito };
}

/* Barrido: las devoluciones de un cobro (no de boletos: esas las termina barrerDevolucionesBoletos) que quedaron pendientes (el proceso murió
   entre la intención y la pasarela, o entre el «sí» y el cierre, o Stripe no contestó) se preguntan otra vez con la MISMA llave mientras Stripe
   la recuerda; pasado eso no se pregunta más (podría devolver dos veces): el equipo de dinero lo revisa en Stripe y la resuelve a mano. */
export async function barrerDevolucionesPago(): Promise<number> {
  // 9t7 · Desde que su llave vale (created_at, o key_from si la consulta dijo que nunca llegó y la llave volvió a valer).
  const L = (await db().query<{ id: string }>(
    `select r.id::text from refunds r where r.status = 'pending' and r.manual_at is null and r.created_at < now() - interval '2 minutes'
        and coalesce(r.key_from, r.created_at) > now() - make_interval(hours => $1::int) and not exists (select 1 from ticket_refund_lines l where l.refund_id = r.id)
      order by r.created_at limit 50`, [HORAS_LLAVE])).rows;
  let n = 0;
  // 9t9 · Cada devolución por su cuenta (lib/barrido-uno.ts): antes el error de una se tragaba sin rastro; ahora queda en el registro y la tarea sale fallida.
  const B = new (await import("./barrido-uno")).Fallos("devolucionesPago");
  await B.cada(L, (r) => `devolucion ${r.id}`, async (r) => { if ((await ejecutarDevolucionPago(r.id, { barrido: true })).ok) n++; });
  // 9t7 · Las viejas: se le pregunta a la pasarela (lib/devolucion-consulta.ts, una vez cada CADA_MIN por devolución) y se cierran con lo que dijo, sin
  // llamar a Stripe con una llave de más de HORAS_LLAVE; las que no cierran (y las anotadas sin el dato buscable), la alerta refund_stuck, una vez.
  await B.uno("viejas", async () => { n += await (await import("./devolucion-consulta")).preguntarViejas(false); });
  B.fin();
  return n;
}
/* La alerta de una devolución que pasó HORAS_LLAVE sin respuesta (la usan este barrido y el de los boletos): una vez por devolución. 9t7 · conDato: se
   mandó con su dato buscable (el servidor le sigue preguntando a Stripe y la cierra con lo que diga); sin él (anotada antes de 0206), se mira en Stripe y
   se resuelve a mano (antes de marcarla, el servidor vuelve a preguntar). */
export async function alertaVieja(r: { id: string; amt: number; biz: string | null; city: string | null; n: number; err: string | null }, conDato = false) {
  await (await import("./dinero-alertas")).alertar("refund_stuck", r.id, { monto: r.amt, negocio: r.biz, ciudad: r.city, detalle: conDato
    ? { es: `Devolución de ${money(r.amt)} sin respuesta de Stripe en ${HORAS_LLAVE} h (${r.n} intentos, ${r.err ?? "sin motivo"}): ya no se manda con esa llave. El servidor le pregunta a Stripe y la cierra con lo que diga.`,
        en: `Refund of ${money(r.amt)} with no answer from Stripe in ${HORAS_LLAVE} h (${r.n} attempts, ${r.err ?? "no reason"}): it is not sent with that key again. The server asks Stripe and closes it with the answer.` }
    : { es: `Devolución de ${money(r.amt)} sin respuesta de Stripe en ${HORAS_LLAVE} h (${r.n} intentos, ${r.err ?? "sin motivo"}): se anotó sin el dato para buscarla en Stripe. Mira en Stripe si salió y resuélvela a mano (antes de marcarla, el servidor vuelve a preguntar).`,
        en: `Refund of ${money(r.amt)} with no answer from Stripe in ${HORAS_LLAVE} h (${r.n} attempts, ${r.err ?? "no reason"}): it was recorded without the data to find it in Stripe. Check in Stripe whether it went out and resolve it by hand (the server asks again before marking it).` } }).catch(() => undefined);
}
export const HORAS_LLAVE_STRIPE = HORAS_LLAVE;

/* 9t2 · Webhook charge.refund.updated: Stripe dio por fallida una devolución que ya estaba hecha (días después: la tarjeta se cerró, el banco la
   rechazó). En UNA transacción: la devolución pasa a 'failed' (su llave queda libre, como un «no»), lo devuelto del cobro vuelve a salir del libro
   (sin bajar de lo que el libro todavía cuenta como hecho), la operación lo dice y lo que el caso había sumado se resta. Después, la alerta al
   equipo de dinero (una vez): si todavía se debe, se devuelve otra vez. Una que no está en el libro (hecha desde Stripe) solo alerta. */
export async function devolucionFallidaEnStripe(stripeRefundId: string, motivo: string, monto: number): Promise<"anotada" | "fuera" | "ya"> {
  const why = String(motivo || "failed").slice(0, 60);
  const h = await tx(async (c) => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "cobros" }); // Seguridad · S-02 (0471)
    // (Revisión de Fable de ce1ad99, 1) El caso PRIMERO (lo de abajo toca help_requests y support_cases), como cerrarDevolucionPago: por la llave de la
    // devolución (la de los boletos si es de otra vez), la misma que lee el update. Se lee sin candado: si otra entrega la deja fallida en medio, el update
    // de abajo ya no la encuentra 'done' y no hace nada (el caso de más se suelta con la transacción); la llave no cambia (split_part quita «~fallida-»).
    const k = (await c.query<{ idem: string }>(`select split_part(coalesce((select x.idem_key from refunds x where x.id = r.lines_of), r.idem_key), '~fallida-', 1) as idem
                                                  from refunds r where r.status = 'done' and r.stripe_refund_id = $1`, [stripeRefundId])).rows[0];
    if (k) await bloquearCaso(c, k.idem);
    // (Revisión de Fable de d46aac2, M3) Después el cobro (como fallarDevolucionPago): ver allí.
    await c.query(`select 1 from payments p where p.id = (select r.payment_id from refunds r where r.status = 'done' and r.stripe_refund_id = $1) for update`, [stripeRefundId]);
    const r = (await c.query<{ id: string; amt: number; pid: string; idem: string; biz: string | null; city: string | null; otra: string | null; lineas: string }>(
      `update refunds r set status = 'failed', last_error = left($2, 120), idem_key = left(r.idem_key, 180) || '~fallida-' || r.id::text
         from payments p where r.stripe_refund_id = $1 and r.status = 'done' and p.id = r.payment_id
       returning r.id::text, r.amount_cents as amt, r.payment_id::text as pid, r.retry_of::text as otra, coalesce(r.lines_of, r.id)::text as lineas,
                 -- 0209 · Una devolución de otra vez de unos boletos lleva la llave de la de los boletos (la cancelación del evento se reconoce por ella).
                 split_part(coalesce((select x.idem_key from refunds x where x.id = r.lines_of), r.idem_key), '~fallida-', 1) as idem, p.business_id as biz, p.city_id as city`, [stripeRefundId, `stripe:${why}`])).rows[0];
    if (!r) return null;
    // S-82 · La deuda que esta devolución había cerrado vuelve a faltar: el equipo tiene su alerta (refund_failed) y se cierra cuando el dinero vuelva de verdad.
    await c.query(`update refund_dues set status = 'stuck', done_at = null, next_at = now() + interval '1 hour' where status = 'done' and $1 = idem_key || '-p' || $2`, [r.idem, r.pid]);
    const ay = /^(?:ayb-h|ayc-)(\d{1,18})-p\d{1,18}$/.exec(r.idem) ?? AYUDA_2.exec(r.idem), sq = /^sop-q(\d{1,18})(?:-p\d{1,18})?$/.exec(r.idem);
    if (ay) await c.query(`update help_requests set refunded_cents = greatest(0, refunded_cents - $2), updated_at = now() where id = $1::bigint`, [ay[1], r.amt]);
    // E2 (0380, LAUNCH 9t «la devolución de la cola de Soporte (sop-q) que Stripe da por fallida resta lo que quizá nunca se sumó») · La de la cola la suma
    // el paso 3 de Colas (acciones-colas › decidirSop), con su marca en help_queue_refunds: se resta SOLO si esta devolución está ahí (si Stripe la dio por
    // fallida antes del paso 3, o el paso nunca corrió, no hay nada que restar; antes restaba lo de otra devolución de la misma solicitud). Guardián
    // disputaSinCobro.
    if (sq) await c.query(`update help_requests set refunded_cents = greatest(0, refunded_cents - $2), updated_at = now()
                            where id = (select q.subject_id::bigint from queue_items q where q.id = $1::bigint and q.subject_kind = 'help_request') and exists (select 1 from help_queue_refunds z where z.refund_id = $3::bigint)`, [sq[1], r.amt, r.id]);
    if (/^tk-/.test(r.idem)) await c.query(`update support_cases set refunded_cents = greatest(0, refunded_cents - $2) where id = (select case_id from support_refunds where idem_key = $1)`, [r.idem, r.amt]);
    // 9t3 · Boletos: los boletos se quedan devueltos (no se reponen solos ni se devuelve otra vez solo: lo decide una persona del equipo desde la
    // alerta) y lo que la cancelación del evento contaba como devuelto lo resta, aquí mismo (la llave de esa devolución: evtcx-<cancelación>-<orden>).
    // Lo que To'Latino había cedido de su comisión en esos boletos deja de contar con la devolución fallida (evt_liq_calc, 0199).
    const cx = /^evtcx-(\d{1,18})-\d{1,18}$/.exec(r.idem);
    if (cx) await c.query(`update event_cancellations set refunded_cents = greatest(0, refunded_cents - $2) where id = $1::bigint`, [cx[1], r.amt]);
    const bol = await boletosDeFallida(c, r.lineas);
    const l = (await c.query<{ st: string; op: string }>(
      `with x as (select coalesce(sum(amount_cents), 0)::int as hecho from refunds where payment_id = $1::bigint and status = 'done'),
            y as (select p.id, least(p.amount_cents, greatest(x.hecho, p.refunded_cents - $2::int)) as dev from payments p, x where p.id = $1::bigint)
       update payments p set refunded_cents = y.dev, status = case when y.dev >= p.amount_cents then 'refunded' when y.dev > 0 then 'partially_refunded' else 'captured' end, updated_at = now()
         from y where p.id = y.id and p.status in ('captured', 'partially_refunded', 'refunded') returning p.status as st, p.operation_id::text as op`, [r.pid, r.amt])).rows[0];
    await mesDelCobro(c, r.pid);
    if (l) {
      await c.query(`update operations set pay_status = $2 where id = $1::bigint and not exists (select 1 from payments t where t.id = $3::bigint and t.kind = 'tip')`, [l.op, l.st, r.pid]);
      await evento(c, l.op, "refund_failed", { es: `Stripe no pudo completar la devolución de ${money(r.amt)}: el dinero no llegó a la tarjeta`, en: `Stripe could not complete the ${money(r.amt)} refund: the money did not reach the card` });
    }
    return { ...r, bol };
  });
  if (h) { await avisarFallida(h, why, false); return "anotada"; }
  const ya = (await qAcceso<{ id: string; amt: number; otra: string | null; lineas: string; biz: string | null; city: string | null }>({ sistema: "cobros" }, 
    `select r.id::text, r.amount_cents as amt, r.retry_of::text as otra, coalesce(r.lines_of, r.id)::text as lineas, p.business_id as biz, p.city_id as city
       from refunds r join payments p on p.id = r.payment_id where r.stripe_refund_id = $1 and r.status = 'failed'`, [stripeRefundId])).rows[0];
  if (ya) {
    // 3 dic (0267, webhook que se reprocesa) · Ya estaba fallida: si la entrega que la marcó se cortó antes de su alerta (o la alerta falló), esta la abre;
    // la alerta es una por devolución (alertar no abre otra), así que el evento repetido de una que ya la tiene no hace nada. Guardián webhookSeReprocesa.
    await avisarFallida({ ...ya, bol: await boletosDeFallida(db(), ya.lineas) }, why, true);
    return "ya";
  }
  await (await import("./dinero-alertas")).alertar("refund_failed", stripeRefundId, { monto, detalle: { es: `Stripe dio por fallida la devolución ${stripeRefundId} de ${money(monto)} (${why}), que no está en nuestro libro: mírala en Stripe.`,
    en: `Stripe marked refund ${stripeRefundId} of ${money(monto)} as failed (${why}); it is not in our ledger: check it in Stripe.` } });
  return "fuera";
}
/* 9dd-6 (cuarta revisión, 0432) · Stripe dio por fallida una devolución que pagó To'Latino tras un recobro de Drive y al negocio YA se le había revertido
   su parte: esa parte dejó de contar (su devolución ya no vive), pero el dinero salió de su transferencia. El equipo de dinero lo sabe, una vez: se le
   devuelve al negocio o se deja para la devolución que se haga otra vez. Al cliente no le cambia nada. */
export async function parteDeFallida(h: { id: string; biz: string | null; city: string | null }): Promise<void> {
  const x = (await db().query<{ id: string; n: number }>(
    `select r.id::text, r.amount_cents as n from drive_recoveries r where r.refund_id = $1::bigint and r.kind = 'refund_share'
        and exists (select 1 from drive_recovery_results z where z.recovery_id = r.id and z.outcome = 'done')`, [h.id]).catch(() => ({ rows: [] }))).rows[0];
  if (!x) return;
  await (await import("./dinero-alertas")).alertar("transfer_reversal_stuck", `drive-parte-de-fallida:${x.id}`, { monto: x.n, negocio: h.biz, ciudad: h.city, detalle: {
    es: `Al negocio se le revirtieron ${money(x.n)} (su parte de una devolución que pagó To'Latino tras un recobro de DoorDash) y Stripe dio después esa devolución por fallida: el cliente no la recibió. Si la devolución se hace otra vez, esta parte debe contar para la nueva: revisa que la devolución nueva ya la contó (si se anotó antes de que esta parte quedara hecha, no la contó y hay que devolvérsela al negocio). Si no se hace otra vez, devuélvesela al negocio. Cuando la resuelvas por fuera, marca la devolución fallida como resuelta a mano (manual_at) para que esta parte no se acredite otra vez.`,
    en: `The business had ${money(x.n)} reversed (its share of a refund To'Latino paid after a DoorDash recovery) and Stripe later marked that refund as failed: the customer did not get it. If the refund is made again, this share should count toward the new one: check that the new refund already counted it (if it was recorded before this share was done, it did not, and the share must be returned to the business). If it is not made again, return it to the business. When you settle it outside the system, mark the failed refund as resolved by hand (manual_at) so this share is not credited again.` } }).catch(() => undefined);
}
type FallidaEnStripe = { idem?: string; id: string; amt: number; biz: string | null; city: string | null; otra: string | null; bol: { num: string; quien: string | null; codes: string | null; titulares: string | null } | null };
/* 9t3 · Qué boletos y de quién (la alerta de una devolución de boletos que Stripe dio por fallida). */
async function boletosDeFallida(c: Pick<PoolClient, "query">, lineas: string): Promise<FallidaEnStripe["bol"]> {
  return (await c.query<{ num: string; quien: string | null; codes: string | null; titulares: string | null }>(
      `select o.number as num, nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as quien,
              string_agg(t.code, ', ' order by t.id) as codes,
              string_agg(distinct nullif(trim(coalesce(h.first_name, '') || ' ' || left(coalesce(h.last_name, ''), 1)), ''), ', ') as titulares
         from ticket_refund_lines l join operations o on o.id = l.operation_id left join users u on u.id = o.user_id
         left join tickets t on t.id = l.ticket_id left join users h on h.id = t.holder_user_id
        where l.refund_id = $1::bigint group by o.number, u.first_name, u.last_name`, [lineas])).rows[0] ?? null;
}
/* La alerta refund_failed de una devolución que Stripe dio por fallida (una por devolución: alertar no abre otra) y, si era la de otra vez de unos boletos,
   la de antes se reabre. reintento: la llama una entrega que la encontró ya fallida; solo reabre si la alerta se abrió ahora (si ya estaba, la primera
   entrega llegó hasta aquí). 3 dic (0267) · Si la alerta no se anota, el error SALE (antes se tragaba): la entrega del webhook falla (500), Stripe o el
   barrido la reprocesan y la encuentran ya fallida («ya»): entonces se abre. Guardián webhookSeReprocesa. */
async function avisarFallida(h: FallidaEnStripe, why: string, reintento: boolean): Promise<void> {
  // 0432 · Si al negocio ya se le había revertido su parte de esta devolución (Drive), el equipo de dinero lo sabe (una vez por parte).
  await parteDeFallida(h);
  if (AL_MOMENTO.test(h.idem ?? "")) await avisaMomento(h.id);
  const { alertar, reabrirOtraVez } = await import("./dinero-alertas");
  if (h.bol) {
    // 9t3 · Qué boletos y de quién: una persona del equipo decide con eso (devolver otra vez o reponer el boleto); nada de eso pasa solo.
    const b = h.bol, quien = b.quien ?? "sin nombre", tit = b.titulares && b.titulares !== b.quien ? ` (a nombre de ${b.titulares})` : "", titEn = b.titulares && b.titulares !== b.quien ? ` (held by ${b.titulares})` : "";
    const nueva = await alertar("refund_failed", h.id, { monto: h.amt, negocio: h.biz, ciudad: h.city, detalle: {
      es: `Stripe dio por fallida la devolución de ${money(h.amt)} de la orden de boletos ${b.num} de ${quien} (${why}): el dinero no llegó a la tarjeta. Boletos: ${b.codes ?? "solo extras"}${tit}. Siguen devueltos (no entran) y su saldo volvió al cobro: decide con la persona si se le devuelve otra vez o se le repone el boleto.`,
      en: `Stripe marked the ${money(h.amt)} refund of ticket order ${b.num} from ${quien} as failed (${why}): the money did not reach the card. Tickets: ${b.codes ?? "extras only"}${titEn}. They stay refunded (no entry) and the balance is back on the charge: decide with the person whether to refund again or reissue the ticket.` } });
    // 0209 · Era la devolución de otra vez: la alerta de la fallida de antes se reabre y dice dónde sigue.
    if (h.otra && (!reintento || nueva)) await reabrirOtraVez(h.otra, h.id).catch(() => false);
    return;
  }
  await alertar("refund_failed", h.id, { monto: h.amt, negocio: h.biz, ciudad: h.city, detalle: { es: `Stripe dio por fallida una devolución de ${money(h.amt)} que ya estaba hecha (${why}): el dinero no llegó a la tarjeta. Quedó fallida y su saldo volvió al cobro: si todavía se debe, devuélvela otra vez.`,
    en: `Stripe marked an already made ${money(h.amt)} refund as failed (${why}): the money did not reach the card. It is now failed and its balance is back on the charge: if it is still owed, refund it again.` } });
}

const enDisputaHasta = (n: number): Msg => ({ es: `El banco tiene una disputa de uno de estos cobros. De los demás puedes devolver hasta ${money(n)}.`, en: `The bank has a dispute on one of these charges. You can refund up to ${money(n)} from the others.` });
/* 9k · Devolver de una operación con varios cobros (L448: estimado + «algo más» + visita; L455: planes y rentas, un cobro por período). Se reparte entre
   los cobros con saldo, del de más saldo al de menos, y cada parte va por devolverPago con su propia llave (`<idem>-p<cobro>`): reintentar con la misma
   llave no devuelve dos veces lo que ya salió (las partes hechas se saltan y cuentan). El tope es lo que queda por devolver en esos cobros: lo decide el
   servidor. Si una parte falla, lo hecho queda hecho y el mensaje lo dice; el mismo toque otra vez sigue donde quedó.
   20 nov · alGuardar: la auditoría de quien decide entra con CADA parte, en la transacción que la anota (devolverPago): cada dinero que sale tiene
   su renglón en la misma transacción; una parte ya hecha (el reintento la salta) no se vuelve a auditar porque no se vuelve a mover. */
const devueltoDe = async (opId: string, kinds?: string[]): Promise<number> => (await qAcceso<{ n: number }>({ sistema: "cobros" },
  `select coalesce(sum(refunded_cents), 0)::int as n from payments where operation_id = $1::bigint and ($2::text[] is null or kind = any($2::text[]))`, [opId, kinds ?? null])).rows[0]!.n;
export async function devolverOperacion(x: { opId: string; centavos: number; kinds: string[]; por: "business" | "admin" | "policy"; actorId: string | null; motivo: string; idem: string; conservar?: boolean; delCierre?: boolean; visto?: DevueltoVisto }, alGuardar?: AlGuardar<{ pago: string; centavos: number; parte: number }>): Promise<{ ok: true; partes: number } | { ok: false; msg: { es: string; en: string }; enCamino?: true; disputa?: true; otra?: true }> {
  const P = (await qAcceso<{ id: string; resto: number; duda: Duda; disputa: boolean; banco: number }>({ sistema: "cobros" }, 
    // También los ya devueltos del todo: una parte hecha con esta llave cuenta aunque su cobro ya no tenga saldo (el reintento no la repite).
    `select p.id::text, case when p.status in ('captured', 'partially_refunded')
                             and not cobro_en_disputa(p.id) then case when $3::boolean then cobro_tope_equipo(p.id) else cobro_queda(p.id) end else 0 end as resto, cobro_en_duda(p.id) as duda, cobro_en_disputa(p.id) as disputa, cobro_al_banco(p.id) as banco
       from payments p where p.operation_id = $1::bigint and p.kind = any($2::text[]) and p.status in ('captured', 'partially_refunded', 'refunded')
      order by 2 desc, p.id desc limit 200`, [x.opId, x.kinds, x.por === "admin"])).rows;
  const llaves = P.map((p) => `${x.idem}-p${p.id}`);
  const hechas = (await db().query<{ k: string; n: number }>(`select idem_key as k, amount_cents as n from refunds where idem_key = any($1::text[])`, [llaves])).rows;
  const ya = hechas.reduce((s, r) => s + r.n, 0), conLlave = new Set(hechas.map((r) => r.k));
  const n = Math.round(x.centavos);
  let falta = n - ya;
  if (!(n > 0)) return { ok: false, msg: { es: "Escribe cuánto se devuelve.", en: "Write how much to refund." } };
  // Seguridad · S-65 · la llave de una persona ya devolvió con otro monto: no
  const lla = x.actorId && hechas.length ? llaveDentro(x.idem) : null;
  if (lla) { const h = await txAcceso({ sistema: "cobros" }, (c) => llaveHecha(c, x.actorId!, lla.clave)); if (falta < 0 || (h?.monto != null && h.monto !== n)) return { ok: false, msg: otroMonto(ya) }; }
  if (falta <= 0) return { ok: true, partes: hechas.length };
  const libre = P.filter((p) => !conLlave.has(`${x.idem}-p${p.id}`)).reduce((s, p) => s + Math.max(0, p.resto), 0);
  const duda = P.find((p) => p.duda && !conLlave.has(`${x.idem}-p${p.id}`))?.duda;
  if (falta > libre && P.some((p) => p.disputa && !conLlave.has(`${x.idem}-p${p.id}`))) return { ok: false, msg: libre > 0 ? enDisputaHasta(libre + ya) : EN_DISPUTA, disputa: true }; // S-98
  if (falta > libre && libre <= 0 && P.some((p) => p.banco > 0)) return { ok: false, msg: DEL_BANCO };
  if (falta > libre && duda) return { ok: false, msg: msgDuda(duda) };
  if (falta > libre && x.visto && !ya) { const h = await devueltoDe(x.opId, x.visto.kinds); if (h !== x.visto.devuelto) return { ok: false, msg: yaDevuelto(h - x.visto.devuelto) }; }
  if (falta > libre) return { ok: false, msg: { es: `Puedes devolver hasta ${money(libre + ya)}.`, en: `You can refund up to ${money(libre + ya)}.` } };
  let partes = hechas.length;
  for (const p of P) {
    if (falta <= 0) break;
    if (conLlave.has(`${x.idem}-p${p.id}`) || p.resto <= 0) continue;
    const q = Math.min(falta, p.resto);
    const parte = partes + 1;
    const d = await devolverPago({ paymentId: p.id, centavos: q, por: x.por, actorId: x.actorId, motivo: x.motivo, idem: `${x.idem}-p${p.id}`, ...(x.visto && !partes ? { visto: x.visto } : {}), total: n, conservar: x.conservar, delCierre: x.delCierre },
      alGuardar ? (c, h) => alGuardar(c, { ...h, parte }) : undefined);
    // 9t · Sin respuesta de Stripe, esa parte sigue en camino (cuenta como hecha para la llave: el mismo toque no la repite) y el barrido la termina.
    if (!d.ok && d.enCamino) return { ok: false, enCamino: true, msg: partes ? { es: `Se devolvieron ${money(n - falta)} de ${money(n)}; ${money(q)} quedó en camino (Stripe no contestó) y se termina sola.`, en: `${money(n - falta)} of ${money(n)} refunded; ${money(q)} is on its way (Stripe did not answer) and finishes by itself.` } : d.msg };
    if (!d.ok) {
      // 9dd-6 (tercera revisión, H3) · Lo que de verdad salió con esta llave, DEL LIBRO (lo hecho y lo que va en camino; una parte fallida suelta su
      // llave y no cuenta): el mensaje dice lo mismo que el siguiente toque va a encontrar, con lo que falta.
      const salio = (await db().query<{ n: number }>(`select coalesce(sum(amount_cents), 0)::int as n from refunds where idem_key = any($1::text[])`, [llaves])).rows[0]!.n;
      return { ok: false, msg: salio > 0 ? { es: `Se devolvieron ${money(salio)} de ${money(n)}; Stripe no pudo con el resto (${money(n - salio)}). Toca otra vez para seguir.`, en: `${money(salio)} of ${money(n)} refunded; Stripe could not do the rest (${money(n - salio)}). Tap again to continue.` } : d.msg, ...(d.otra && !salio ? { otra: true as const } : {}) };
    }
    falta -= q; partes++;
  }
  return { ok: true, partes };
}

/* 9t2 · Lo mismo que devolverOperacion, pero SOLO el paso 1 y dentro de la transacción de quien llama (la que bloquea su caso): cada parte queda
   'pending' con su llave (`<idem>-p<cobro>`) y su auditoría, todas juntas o ninguna. Devuelve las devoluciones que falta mandar a la pasarela
   (las nuevas y las de esta llave que siguen en camino); quien llama las manda después con ejecutarDevolucionPago. Las partes ya hechas con esta
   llave cuentan (repetir no devuelve dos veces). */
export async function anotarDevolucionOperacion(c: PoolClient, x: { opId: string; centavos: number; kinds: string[]; por: "business" | "admin" | "policy"; actorId: string | null; motivo: string; idem: string; mas?: string | null /* S-111 · el cobro del mes del plan que pagó esta visita (lib/ayuda-plan) */ },
  alGuardar?: AlGuardar<{ pago: string; centavos: number; parte: number }>): Promise<{ ok: true; ids: string[] } | { ok: false; msg: Msg; disputa?: true }> {
  // Los cobros se toman todos y por id antes de leer lo que queda: dos que devuelven a la vez de la misma operación esperan (nunca se bloquean entre sí) y la segunda lee lo que
  // dejó la primera. Quien llama toma antes su caso, nunca un cobro. Guardián devolverDiceLoQueQueda.
  await c.query(`select 1 from payments where operation_id = $1::bigint and kind = any($2::text[]) order by id for update`, [x.opId, x.kinds]);
  const P = (await c.query<{ id: string; resto: number; duda: Duda; disputa: boolean; banco: number }>(
    `select p.id::text, case when p.status in ('captured', 'partially_refunded')
                             and not cobro_en_disputa(p.id) then case when $3::boolean then cobro_tope_equipo(p.id) else cobro_queda(p.id) end else 0 end as resto, cobro_en_duda(p.id) as duda, cobro_en_disputa(p.id) as disputa, cobro_al_banco(p.id) as banco
       from payments p where (p.operation_id = $1::bigint and p.kind = any($2::text[]) or p.id = $4::bigint) and p.status in ('captured', 'partially_refunded', 'refunded')
      order by 2 desc, p.id desc limit 200`, [x.opId, x.kinds, x.por === "admin", x.mas ?? null])).rows;
  const llaves = P.map((p) => `${x.idem}-p${p.id}`);
  const hechas = (await c.query<{ id: string; k: string; n: number; pend: boolean }>(
    `select id::text, idem_key as k, amount_cents as n, status = 'pending' and manual_at is null as pend from refunds where idem_key = any($1::text[])`, [llaves])).rows;
  const ya = hechas.reduce((s, r) => s + r.n, 0), conLlave = new Set(hechas.map((r) => r.k)), ids = hechas.filter((r) => r.pend).map((r) => r.id);
  const n = Math.round(x.centavos);
  if (!(n > 0)) return { ok: false, msg: { es: "Escribe cuánto se devuelve.", en: "Write how much to refund." } };
  let falta = n - ya;
  if (falta <= 0) return { ok: true, ids };
  const libre = P.filter((p) => !conLlave.has(`${x.idem}-p${p.id}`)).reduce((s, p) => s + Math.max(0, p.resto), 0);
  const duda = P.find((p) => p.duda && !conLlave.has(`${x.idem}-p${p.id}`))?.duda;
  if (falta > libre && P.some((p) => p.disputa && !conLlave.has(`${x.idem}-p${p.id}`))) return { ok: false, msg: libre > 0 ? enDisputaHasta(libre + ya) : EN_DISPUTA, disputa: true }; // S-98
  if (falta > libre && libre <= 0 && P.some((p) => p.banco > 0)) return { ok: false, msg: DEL_BANCO };
  if (falta > libre && duda) return { ok: false, msg: msgDuda(duda) };
  if (falta > libre) return { ok: false, msg: { es: `Puedes devolver hasta ${money(libre + ya)}.`, en: `You can refund up to ${money(libre + ya)}.` } };
  let partes = hechas.length;
  for (const p of P) {
    if (falta <= 0) break;
    if (conLlave.has(`${x.idem}-p${p.id}`) || p.resto <= 0) continue;
    const q = Math.min(falta, p.resto), parte = ++partes;
    const a = await anotarDevolucionPago(c, { paymentId: p.id, centavos: q, por: x.por, actorId: x.actorId, motivo: x.motivo, idem: `${x.idem}-p${p.id}`, total: n },
      alGuardar ? (c2, h) => alGuardar(c2, { ...h, parte }) : undefined);
    if (!a.ok) return a;
    if (a.estado === "pending") ids.push(a.id);
    falta -= q;
  }
  return { ok: true, ids };
}

/* Un pedido de comida cuya tarjeta no se dejó cobrar y pasó a pagarse en persona (otra-tarjeta › cobrarEnPersona): lo de la tarjeta ya no es su pago. */
export const EN_PERSONA_SQL = `(o.kind = 'order' and o.pay_mode <> 'app' and p.status = 'released')`;
/* El pago de una operación, para mostrarlo (cliente, panel, admin). */
export type PagoVista = { id: string; estado: string; monto: number; devuelto: number; marca: string | null; ultimos4: string | null; simulado: boolean; disputa: boolean; banco: number /* S-98 */ };
/* Seguridad · S-02 (0471) · quien: el que mira (el panel del negocio, la persona, o el sistema en el cobro de fondo); nunca más de lo necesario. */
export async function pagoDe(opId: string, quien: Acceso): Promise<PagoVista | null> {
  const r = (await qAcceso<PagoVista & { codigo: string | null; st: string }>(quien, 
    `select p.id::text, p.status as estado, p.amount_cents as monto, p.refunded_cents as devuelto, p.card_brand as marca, p.card_last4 as ultimos4, p.simulated as simulado, cobro_en_disputa(p.id) as disputa, cobro_al_banco(p.id) as banco,
            p.failure_code as codigo, o.status as st from payments p join operations o on o.id = p.operation_id where p.operation_id = $1::bigint and p.kind = 'full' and not ${EN_PERSONA_SQL}`, [opId])).rows[0];
  if (!r) return null;
  const { codigo, st, ...v } = r;
  return { ...v, estado: pagoDicho(st, v.estado, codigo)! }; // aceptado y ya no se deja cobrar: «failed», nunca «retenido»
}

/* Panel › Cobros (DASH-COBROS): la cuenta de cobro, lo de esta semana (lunes a domingo) y los últimos cobros con tarjeta. */
export type CobrosPanel = {
  modo: "stripe" | "simulador" | "apagado";
  cuenta: { estado: "none" | "pending" | "enabled" | "restricted"; banco: string | null; pide: string[]; pausado: boolean; motivo: string | null; simulado: boolean; anterior?: boolean; dueno?: boolean; protegida?: boolean };
  /* 0313 · arrastre: lo que quedó debiendo de semanas anteriores (lo cubierto de viajes pasó lo cobrado) y se descuenta este martes; pasa: lo que esta
     semana todavía no alcanza a pagar y se descuenta el martes siguiente. Nunca se pierde: neto = max(0, lo de la semana − arrastre). */
  /* BO · servicio: el cargo de servicio + pedido pequeño que pagaron los clientes con tarjeta (de To'Latino, no del negocio, no es comisión): va dentro de lo
     cobrado y no llega el martes. comision = solo la comisión del negocio. neto = cobrado − devuelto − comisión − servicio − viajes.
     9dd-6 (revisión, A) · devuelto y la comisión en proporción cuentan SOLO las devoluciones que salen de la transferencia del negocio: las de keep_transfer
     (pedido perdido, culpa de DoorDash, y toda devolución después de un recobro de Drive) las paga To'Latino; el negocio conserva su transferencia y su
     comisión se cobró entera. Lo que al negocio le toca de una devolución tras un recobro se le revierte aparte (drive: driveDev), una sola vez. */
  semana: null /* S-99 */ | { n: number; cobrado: number; comision: number; servicio: number; devuelto: number; neto: number; martes: string; arrastre: number; pasa: number;
    /* 9dd-6 (BV) · DoorDash: lo que se le recobró al negocio esta semana (reverso de su transferencia: costo del viaje + propina entera, R = C + P) menos lo
       que se le devolvió (transferencia nueva). Sale de su transferencia en Stripe, así que «Te llega» lo resta (como el resumen de pago de Square/DoorDash). */
    drive: number;
    /* 9dd-6 (cuarta revisión, 0432) · De esa cifra, lo que es TU PARTE de devoluciones a clientes que To'Latino pagó después de un recobro de DoorDash
       (el cliente recibió todo de To'Latino; a ti se te descuenta solo lo que una devolución normal te habría quitado). Esas devoluciones no salen en
       «devuelto» (no tocaron tu transferencia): salen aquí, una sola vez. */
    driveDev: number };
  cobros: { tapada: boolean /* S-99 */; num: string; tipo: string; quien: string; monto: number; comision: number; servicio: number; devuelto: number; estado: string; at: string; tarjeta: string | null; disputa: string | null; silla: SillaVista | null /* S-105 · el depósito es de quien renta la silla */ }[];
  tasa: number;
  /* IV (POR-7) · La comisión de cada cosa que ESTE negocio cobra (lib/cobro-panel.ts); la pone la página del panel. */
  tasas?: Array<import("./cobro-panel").TasaCobro>;
  /* 6e · Los pagos de eventos por fecha (lib/evt-liquidacion.ts); los pone la página del panel. */
  eventos?: import("./evt-liquidacion").LiqPanel;
  /* F-3 · Lo de las ventas con fecha: lo que falta por recibir y lo ya transferido (lib/fogon-liquidacion.ts). */
  fogon?: import("./fogon-liquidacion").FogonCobros;
  /* Encargo «paga» (BI) · La línea propia de los viajes de repartidores independientes que el negocio cubre (lib/reparto-paga.ts › viajesDeLaSemana): se
     resta de lo que le llega el martes (semana.neto ya la descuenta; una devolución de otra semana la suma). */
  viajes: import("./reparto-paga").ViajesSemana;
};
/* 0313 · El arrastre de una semana negativa (encargo «paga»): desde la semana del primer viaje que el negocio cubrió, semana por semana (lunes a domingo
   en la hora de su ciudad, como Cobros), lo que le llegaba menos lo que cubrió de viajes; si da negativo, la diferencia pasa a la semana siguiente y se
   descuenta de ella (y así, hasta que alcance). Sale del libro y de los cobros, nunca de un saldo guardado. Sin viajes cubiertos, 0 (lo de siempre).
   9dd-6 (BV) · Lo recobrado de DoorDash (reverso de la transferencia) menos lo devuelto también sale de lo que llega: cuenta igual, semana por semana. */
export async function arrastreDeViajes(negocio: string): Promise<number> {
  const r = (await qAcceso<{ neto: number }>({ negocio }, 
    `with c as (select timezone as tz from cities where id = (select city_id from businesses where id = $1)),
          w as (select date_trunc('week', now() at time zone c.tz) as ini from c),
          p0 as (select date_trunc('week', least((select min(l.created_at) from business_trip_ledger l where l.business_id = $1),
                                                 (select min(r.created_at) from drive_recoveries r where r.business_id = $1 and r.kind in ('reverse', 'return', 'refund_share'))) at time zone c.tz) as ini from c),
          sem as (select g as ini from p0, w, generate_series(p0.ini, w.ini - interval '1 week', interval '1 week') g where p0.ini is not null),
          pg as (select date_trunc('week', p.captured_at at time zone c.tz) as ini, sum(p.amount_cents)::bigint as cob, sum(kt.dev)::bigint as dev,
                        sum(kt.com + kt.serv)::bigint as com
                   from payments p cross join ${QUEDA("p")} kt, c, p0, w where p.business_id = $1 and p.status in ('captured', 'partially_refunded', 'refunded') and p.transfer_group is null and not ${PAGO_DE_SILLA("p.operation_id")} and not cuenta_de_dueno_anterior($1, p.cuenta_cobro)
                    and p.captured_at at time zone c.tz >= p0.ini and p.captured_at at time zone c.tz < w.ini group by 1),
          lv as (select date_trunc('week', l.created_at at time zone c.tz) as ini, sum(case when l.kind = 'cover' then l.amount_cents else -l.amount_cents end)::bigint as via
                   from business_trip_ledger l, c, w where l.business_id = $1 and (not (select negocio_tuvo_otro_dueno($1)) or not operacion_de_banco_anterior($1, l.operation_id)) and l.created_at at time zone c.tz < w.ini group by 1),
          dd as (select date_trunc('week', r.created_at at time zone c.tz) as ini, sum(case r.kind when 'return' then -r.amount_cents else r.amount_cents end)::bigint as dd
                   from drive_recoveries r, c, w where r.business_id = $1 and (r.kind in ('reverse', 'return') or (r.kind = 'refund_share' and (exists (select 1 from drive_recovery_results z where z.recovery_id = r.id and z.outcome = 'done') or (exists (select 1 from refunds k where k.id = r.refund_id and k.status = 'done') and not exists (select 1 from drive_recovery_results z where z.recovery_id = r.id and z.code <> all ($2::text[]))))))
                    and r.created_at at time zone c.tz < w.ini and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(r.operation_id)) group by 1)
     select (coalesce(pg.cob, 0) - coalesce(pg.dev, 0) - coalesce(pg.com, 0) - coalesce(lv.via, 0) - coalesce(dd.dd, 0))::int as neto
       from sem left join pg on pg.ini = sem.ini left join lv on lv.ini = sem.ini left join dd on dd.ini = sem.ini order by sem.ini`, [negocio, [...SIN_RESPUESTA]])).rows;
  let arrastre = 0;
  for (const x of r) arrastre = Math.max(0, arrastre - x.neto);
  return arrastre;
}
/* S-105 · El depósito que está en la cuenta de quien renta la silla no es dinero del negocio: no entra en la semana ni en el arrastre. En la lista queda su fila, con de quién es; su comisión,
   su tarjeta y su disputa solo las recibe esa persona (`mira`: quien abre la pantalla). Guardián dineroDeLaSilla. */
const RESERVADA_PANEL = `(coalesce(o.details->>'rubro', '') = 'salud' or ${OPERACION_DELICADA("o")})`; // Seguridad · S-99
/* Seguridad · S-99 · Si las cifras de la semana salen en la vista del equipo. Lo dice una consulta propia, nunca la lista de cobros, que se corta en 30. */
async function semanaTapada(negocio: string, arrastre: number): Promise<boolean> {
  if (!soloLectura()) return false;
  return (await qAcceso<{ si: boolean }>({ negocio },
    `select exists (select 1 from payments p join operations o on o.id = p.operation_id join businesses b on b.id = p.business_id join cities c on c.id = b.city_id
       where p.business_id = $1 and p.status in ('captured', 'partially_refunded', 'refunded') and ${RESERVADA_PANEL} is not false
         and ($2::boolean or p.captured_at at time zone c.timezone >= date_trunc('week', now() at time zone c.timezone))) as si`, [negocio, arrastre > 0])).rows[0]?.si !== false;
}
export async function cobrosPanel(negocio: string, mira: string | null = null): Promise<CobrosPanel> {
  await repararPagos(negocio).catch(() => undefined);
  const reservada = soloLectura() ? RESERVADA_PANEL : "false"; // Seguridad · S-99
  const [a, s, L, f, viajes, arrastre, dd] = await Promise.all([
    qAcceso<{ status: string; bank: string | null; req: string[]; paused: boolean; why: string | null; sim: boolean; acct: string }>({ negocio },
      `select status, bank_last4 as bank, requirements as req, payouts_paused as paused, paused_reason as why, simulated as sim, stripe_account_id as acct from stripe_accounts where business_id = $1`, [negocio]),
    qAcceso<{ n: number; cobrado: number; comision: number; servicio: number; devuelto: number; martes: string }>({ negocio }, 
      `with c as (select timezone as tz from cities where id = (select city_id from businesses where id = $1)),
            w as (select date_trunc('week', now() at time zone c.tz) as ini from c)
       select count(*)::int as n, coalesce(sum(p.amount_cents), 0)::int as cobrado, coalesce(sum(kt.com + kt.serv), 0)::int as comision,
              coalesce(sum(kt.serv), 0)::int as servicio,
              coalesce(sum(kt.dev), 0)::int as devuelto, to_char((select ini from w) + interval '8 days', 'YYYY-MM-DD') as martes
         from payments p cross join ${QUEDA("p")} kt, c, w where p.business_id = $1 and p.status in ('captured', 'partially_refunded', 'refunded') and p.captured_at at time zone c.tz >= w.ini and p.transfer_group is null and not ${PAGO_DE_SILLA("p.operation_id")}
          -- 24 dic (1144) · Lo que cobró la cuenta de un dueño anterior esta semana le llega a él, no a este banco.
          and not cuenta_de_dueno_anterior($1, p.cuenta_cobro)`, [negocio]),
    qAcceso<{ num: string; tipo: string; quien: string; monto: number; comision: number; servicio: number; devuelto: number; estado: string; at: string; brand: string | null; l4: string | null; disputa: string | null; silla: SillaVista | null; reservada: boolean; dia: string }>({ negocio }, 
      `select ${reservada} is not false as reservada, o.number as num, o.kind as tipo, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '—') as quien, p.amount_cents as monto, kq.com as comision, kq.serv as servicio,
              p.refunded_cents as devuelto, p.status as estado, to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, to_char(p.created_at at time zone zona_negocio($1), 'YYYY-MM-DD') as dia, p.card_brand as brand, p.card_last4 as l4,
              (select d.status from disputes d where d.payment_id = p.id order by d.id desc limit 1) as disputa, ${SILLA_VISTA("o", "m", "$2")} as silla
         from payments p join operations o on o.id = p.operation_id join users u on u.id = p.user_id left join business_members m on m.id = o.member_id cross join ${QUEDA("p")} kq
        where (not (select negocio_tuvo_otro_dueno($1)) or cobro_de_otro_dueno(p.id) is false or o.member_id in (select e.member_id from equipo_hoy e where e.business_id = $1 and e.user_id = $2::uuid) and ${PAGO_DE_SILLA("p.operation_id")}) and p.business_id = $1 and p.transfer_group is null and not cuenta_de_otra_persona($1, p.cuenta_cobro) order by p.id desc limit 30`, [negocio, mira]), // 6e: los boletos (cobro de la plataforma) van en PAGOS DE EVENTOS
    // BO · La comisión de pedidos que rige en SU ciudad (Márgenes; sin regla de la ciudad, la de fee_rules).
    db().query<{ r: number }>(`select margen_comision_hoy((select city_id from businesses where id = $1)) as r`, [negocio]),
    (await import("./reparto-paga")).viajesDeLaSemana(negocio),
    arrastreDeViajes(negocio),
    // 9dd-6 (BV) · DoorDash de la semana: lo recobrado (reverso de la transferencia) menos lo devuelto al negocio. Todos los movimientos anotados de la semana,
    // hechos o por hacer en Stripe (el barrido los manda con su llave): salen de esta transferencia.
    // 9dd-6 (cuarta revisión, 0432) · Y la parte del negocio de las devoluciones que pagó To'Latino tras un recobro (refund_share): la que Stripe ya
    // revirtió, o la de una devolución hecha que está por mandarse. La de una devolución fallida no se manda ni se resta, y la que Stripe no dejó revertir
    // (o no contestó) tampoco se resta: no salió de esta transferencia (la lleva la alerta del equipo de dinero). Va en la misma línea, con su cifra aparte.
    db().query<{ dd: number; dev: number }>(
      `with c as (select timezone as tz from cities where id = (select city_id from businesses where id = $1)), w as (select date_trunc('week', now() at time zone c.tz) as ini from c)
       select coalesce(sum(case r.kind when 'return' then -r.amount_cents else r.amount_cents end), 0)::int as dd, coalesce(sum(r.amount_cents) filter (where r.kind = 'refund_share'), 0)::int as dev
         from drive_recoveries r, c, w where r.business_id = $1 and (r.kind in ('reverse', 'return') or (r.kind = 'refund_share' and (exists (select 1 from drive_recovery_results z where z.recovery_id = r.id and z.outcome = 'done') or (exists (select 1 from refunds k where k.id = r.refund_id and k.status = 'done') and not exists (select 1 from drive_recovery_results z where z.recovery_id = r.id and z.code <> all ($2::text[]))))))
          and r.created_at at time zone c.tz >= w.ini and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(r.operation_id))`, [negocio, [...SIN_RESPUESTA]]),
  ]);
  const x = a.rows[0], k = s.rows[0]!;
  const drive = dd.rows[0]?.dd ?? 0;
  const neto = k.cobrado - k.devuelto - k.comision - viajes.neto - drive; // k.comision = todo el application_fee (comisión + cargo de servicio del cliente)
  const queda = neto - arrastre;
  const tapada = await semanaTapada(negocio, arrastre); // Seguridad · S-99
  if (soloLectura()) L.rows.sort((x, y) => (x.dia === y.dia ? Number(x.reservada) - Number(y.reservada) : x.dia < y.dia ? 1 : -1)); // Seguridad · S-99
  return {
    modo: x ? pasarela.modoDe(x.acct) : pasarela.modo(), // 9 dic (modo por cuenta) · el de SU cuenta; sin cuenta, el de lo nuevo
    cuenta: x ? { estado: x.status as CobrosPanel["cuenta"]["estado"], banco: x.bank, pide: x.req ?? [], pausado: x.paused, motivo: x.why, simulado: x.sim } : { estado: "none", banco: null, pide: [], pausado: false, motivo: null, simulado: false, anterior: await (await import("./cuenta-cobro-dueno")).huboCuentaAnterior(negocio) },
    semana: tapada ? null : { n: k.n, cobrado: k.cobrado, comision: k.comision - k.servicio, servicio: k.servicio, devuelto: k.devuelto, driveDev: dd.rows[0]?.dev ?? 0, neto: Math.max(0, queda), martes: k.martes, arrastre, pasa: Math.max(0, -queda), drive },
    cobros: L.rows.map((r) => {
      // Seguridad · S-99 · En la vista del equipo. Guardián inscripcionReservadaAlEquipo.
      if (r.reservada) return { tapada: true, num: "", tipo: "", quien: "", monto: 0, comision: 0, servicio: 0, devuelto: 0, estado: r.estado, at: r.dia, tarjeta: null, disputa: null, silla: null };
      const ajena = !!r.silla && !r.silla.mia; return { tapada: false, num: r.num, tipo: r.tipo, quien: r.quien, monto: r.monto, comision: ajena ? 0 : r.comision, servicio: ajena ? 0 : r.servicio, devuelto: r.devuelto, estado: r.estado, at: r.at, tarjeta: !ajena && r.brand && r.l4 ? `${r.brand.toUpperCase()} ·· ${r.l4}` : null, disputa: ajena ? null : r.disputa, silla: r.silla }; }),
    tasa: f.rows[0]?.r ?? 1000,
    viajes,
  };
}

/* Lee el estado real de la cuenta en Stripe y lo guarda (al volver de Stripe y desde el webhook). */
export async function actualizarCuenta(negocio: string) {
  const acct = (await qAcceso<{ a: string; on: boolean }>({ negocio }, `select stripe_account_id as a, charges_enabled as on from stripe_accounts where business_id = $1`, [negocio])).rows[0];
  if (!acct) return;
  const e = await pasarela.cuentaLeer(acct.a);
  if (!e) return;
  await qAcceso({ negocio }, `update stripe_accounts set charges_enabled = $2, payouts_enabled = $3, requirements = $4::jsonb, bank_last4 = coalesce($5, bank_last4),
                           status = case when $2 and $3 and jsonb_array_length($4::jsonb) = 0 then 'enabled' when $2 or jsonb_array_length($4::jsonb) > 0 then 'restricted' else 'pending' end, updated_at = now()
                     where business_id = $1 and stripe_account_id = $6`, [negocio, e.cargos, e.pagos, JSON.stringify(e.pide.slice(0, 20)), e.banco, acct.a]); // la que se leyó: si el negocio cambió de dueño entre medias, la nueva no hereda su estado
}

/* Las tarjetas guardadas de una persona (solo las del modo que corre: simuladas en el sandbox, reales con Stripe). 9 dic (modo por cuenta) · `modo`: el
   del cobro de esa pantalla (el de la cuenta del negocio: tarjetaDe › modo); sin él, el de lo nuevo. */
export async function misTarjetas(userId: string, modo: ModoPago = pasarela.modo()) {
  const sim = modo === "simulador";
  return (await qAcceso<{ pm: string; marca: string; ultimos4: string; vence: string; def: boolean }>({ usuario: userId }, 
    `select stripe_pm_id as pm, brand as marca, last4 as ultimos4, exp as vence, is_default as def from payment_methods where user_id = $1 and status = 'active' and simulated = $2 order by is_default desc, id desc limit 10`, [userId, sim])).rows;
}

/* HGR-65 (27 dic) · LA regla de «lo que queda» de un cobro con tarjeta: cuánto se quedó To'Latino, cuánto volvió por cuenta del negocio y cuánto le toca al negocio. Una sola, para el panel del negocio y para
   Super Admin: ninguna pantalla vuelve a hacer la cuenta. Son tres clases de cobro y cada una dice lo mismo que SU liquidación, al centavo:
   · El de siempre (el dinero va a la cuenta del negocio y la comisión, a To'Latino): la pasarela devuelve la comisión en la misma proporción que el cobro. Lo que To'Latino devolvió de su bolsillo
     (refunds.keep_transfer) no la baja.
   · Boletos (transfer_group evt-…): el cobro se queda en la plataforma y su devolución no toca la comisión. Quien cancela pierde su cargo de servicio, que se queda entero; lo que devuelve el organizador lo
     perdona. La misma cuenta que evt_tramo_calc (1372), cobro por cobro.
   · Ventas con fecha (transfer_group fog-…): fogon_dinero (1415), que ya la hace por pedido.
   De un cobro que se soltó o no se dejó cobrar no queda comisión. Solo texto SQL, sin entrada de nadie: `p` es el alias de payments que pone quien llama. Guardián comisionQuedaUna; pruebas/e2e/comision-queda.cjs. */

/* Lo devuelto de un pago que sí salió del negocio: lo que To'Latino devolvió de su bolsillo (keep_transfer) no cuenta. */
export const DEV_NEGOCIO = (p: string) => `(${p}.refunded_cents - least(${p}.refunded_cents, coalesce((select sum(kt.amount_cents) from refunds kt where kt.payment_id = ${p}.id and kt.keep_transfer and kt.status = 'done'), 0)))`;

const DEV_VIVA = (dv: string) => `(${dv}.status in ('pending', 'done') or (${dv}.status = 'failed' and ${dv}.outside_at is not null))`;

/* Un cobro de boletos. Sin fila si no es de boletos o no se cobró. */
const COBRO_BOLETOS = (p: string) => `select z.com, z.dev, greatest(0, ${p}.amount_cents - z.dev - z.perdido - z.com) as neto
      from (select y.dev, y.perdido, case when y.lost > 0 then 0 else least(greatest(0, ${p}.fee_cents - y.waived), greatest(0, ${p}.amount_cents - y.dev)) end as com
        from (select w.lost, w.waived, w.perdido, w.dev0 + least(case when w.sobra then ${p}.amount_cents else w.sin_saldo end, ${p}.amount_cents - w.dev0 - w.perdido) as dev
          from (select x.*, least(case when x.lost > 0 then x.lost + x.nuestro else 0 end, ${p}.amount_cents - x.dev0) as perdido
            from (select
                least(${p}.amount_cents,
                  coalesce((select sum(greatest(0, coalesce(t.price_cents, n.line_total_cents, 0) - l.fee_kept_cents)) from ticket_refund_lines l join refunds r on r.id = l.refund_id left join tickets t on t.id = l.ticket_id left join operation_lines n on n.id = l.line_id
                             where l.operation_id = ${p}.operation_id and r.payment_id = ${p}.id and exists (select 1 from refunds v where (v.id = r.id or v.lines_of = r.id) and ${DEV_VIVA("v")})), 0)
                  + coalesce((select sum(v.amount_cents) from refunds v where v.payment_id = ${p}.id and ${DEV_VIVA("v")} and not v.keep_transfer and v.lines_of is null and not exists (select 1 from ticket_refund_lines l where l.refund_id = v.id)), 0)) as dev0,
                coalesce((select sum(v.amount_cents) from refunds v where v.payment_id = ${p}.id and ${DEV_VIVA("v")} and v.keep_transfer), 0) as nuestro,
                coalesce((select sum(d.amount_cents) from disputes d where d.payment_id = ${p}.id and d.status in ('lost', 'accepted')), 0) as lost,
                coalesce((select sum(greatest(0, coalesce(t.price_cents, n.line_total_cents, 0) - l.fee_kept_cents)) from ticket_refund_lines l left join tickets t on t.id = l.ticket_id left join operation_lines n on n.id = l.line_id
                           where l.operation_id = ${p}.operation_id and l.refund_id is null), 0) as sin_saldo,
                coalesce((select sum(l.fee_waived_cents) from ticket_refund_lines l left join refunds r on r.id = l.refund_id where l.operation_id = ${p}.operation_id
                           and (l.refund_id is null or ${DEV_VIVA("r")} or exists (select 1 from refunds v where v.lines_of = r.id and ${DEV_VIVA("v")}))), 0) as waived,
                -- Fecha cancelada y segundo cobro de la misma compra (el primero es siempre el 1): sobra entero.
                ${p}.seq > 1 and exists (select 1 from operations o join event_dates d on d.id = (o.details->>'event_date_id')::bigint where o.id = ${p}.operation_id and d.status = 'cancelled') as sobra) x) w) y) z
     where ${p}.transfer_group like 'evt-%' and ${p}.kind = 'full' and ${p}.status in ('captured', 'partially_refunded', 'refunded')`;

/* Para un from: «cross join ${QUEDA("p")} k». k.com, la comisión que queda; k.serv, lo que queda de los cargos que pagó el cliente (también de To'Latino); k.dev, lo devuelto por cuenta del negocio; k.neto, lo suyo (de lo soltado o que no salió, nada).
   Quien la lee ya ve el cobro: de las tablas que mira, solo payments tiene política por quien pide, y por eso la cifra no cambia con el permiso. Si un día se le pone a refunds, disputes o a las de boletos, esto se revisa.
   Una disputa perdida de un cobro de siempre todavía no baja k.neto: lo decide C-5b (LAUNCH). */
export const QUEDA = (p: string) => `lateral (
  select coalesce(f.com, e.com, n.tot - n.ser, 0)::int as com, coalesce(f.ser, case when e.com is null then n.ser else 0 end, 0)::int as serv, coalesce(f.dev, e.dev, d.dev)::int as dev,
         coalesce(f.neto, e.neto, case when ${p}.status in ('released', 'failed') then 0 else ${p}.amount_cents - d.dev - coalesce(n.tot, 0) end)::int as neto
    from (select ${DEV_NEGOCIO(p)}::bigint as dev) d
    cross join lateral (select case when ${p}.status in ('released', 'failed') then 0 else ${p}.fee_cents::bigint * (${p}.amount_cents - d.dev) / nullif(${p}.amount_cents, 0) end as tot,
                               case when ${p}.status in ('released', 'failed') then 0 else coalesce(${p}.service_cents, 0)::bigint * (${p}.amount_cents - d.dev) / nullif(${p}.amount_cents, 0) end as ser) n
    left join lateral (select m.comision as com, m.cargos as ser, m.devuelto as dev, m.neto from fogon_dinero(${p}.operation_id) m where ${p}.transfer_group like 'fog-%' and ${p}.kind = 'full') f on true
    left join lateral (${COBRO_BOLETOS(p)}) e on true)`;
/* C-4b (31 dic) · Lo que movió UNA devolución ya hecha, para el cierre del día y los informes de Comida. Para un from: «cross join ${VOLVIO("r", "p")} w». w.dev, lo que salió del negocio (sin los cargos que pagó el
   cliente, que son de To'Latino); w.com, la comisión que volvió con ella (y el impuesto que To'Latino entrega, en una venta con fecha). Es QUEDA antes menos QUEDA después de esa devolución, con el mismo
   redondeo: las de varios días suman lo que dice Cobros. La que pagó To'Latino (keep_transfer) no movió nada del negocio: 0. */
export const VOLVIO = (r: string, p: string) => `lateral (select case when ${r}.keep_transfer then 0 else ${r}.amount_cents - z.ser end as dev, case when ${r}.keep_transfer then 0 else z.com end as com
      from (select case when f.dev > 0 then round((${p}.amount_cents - f.cobrado + coalesce(${p}.service_cents, 0) - f.cargos)::numeric * ${r}.amount_cents / f.dev) else k.ser end as ser,
                   case when f.dev > 0 then round((greatest(0, ${p}.fee_cents - coalesce(${p}.service_cents, 0)) - f.comision + f.tax0 - f.impuesto)::numeric * ${r}.amount_cents / f.dev) else k.tot - k.ser end as com
        from (select coalesce(sum(b.amount_cents), 0)::bigint as b from refunds b where b.payment_id = ${p}.id and b.status = 'done' and not b.keep_transfer
                and (coalesce(b.done_at, b.created_at), b.id) < (coalesce(${r}.done_at, ${r}.created_at), ${r}.id)) a
        cross join lateral (select ${p}.fee_cents::bigint * (${p}.amount_cents - a.b) / nullif(${p}.amount_cents, 0) - ${p}.fee_cents::bigint * (${p}.amount_cents - a.b - ${r}.amount_cents) / nullif(${p}.amount_cents, 0) as tot,
                                   coalesce(${p}.service_cents, 0)::bigint * (${p}.amount_cents - a.b) / nullif(${p}.amount_cents, 0) - coalesce(${p}.service_cents, 0)::bigint * (${p}.amount_cents - a.b - ${r}.amount_cents) / nullif(${p}.amount_cents, 0) as ser) k
        left join lateral (select m.cobrado, m.comision, m.impuesto, m.cargos, m.devuelto as dev, case when impuesto_lo_paga(ci.state, ${p}.created_at) = 'plataforma' then fo.tax_cents else 0 end as tax0
                             from operations fo join cities ci on ci.id = fo.city_id cross join lateral fogon_dinero(fo.id) m where fo.id = ${p}.operation_id and ${p}.transfer_group like 'fog-%' and ${p}.kind = 'full') f on true) z)`;

/* 1514 · Lo que de verdad le costó al negocio una devolución hecha: lo que salió de lo suyo menos la comisión que volvió. Tras un reverso de DoorDash la paga To'Latino y al negocio se le cobra su parte aparte. */
export async function costoParaElNegocio(c: PoolClient, devolucion: string): Promise<number> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "cobros" });
  return (await c.query<{ n: number }>(
    `select case when r.status <> 'done' then 0 when r.keep_transfer then (select coalesce(sum(x.amount_cents), 0) from drive_recoveries x where x.refund_id = r.id and x.kind in ('refund_share', 'share_credit')) else greatest(0, w.dev - w.com) end::int as n
       from refunds r join payments p on p.id = r.payment_id cross join ${VOLVIO("r", "p")} w where r.id = $1::bigint`, [devolucion])).rows[0]?.n ?? 0;
}

/* «Vendido hoy»: la cuenta y sus reglas, en lib/vendido-hoy.ts. */
export async function vendidoHoy(negocio: string): Promise<{ cents: number | null; n: number }> {
  // Seguridad · S-99
  if (soloLectura() && (await qAcceso<{ si: boolean }>({ negocio }, `select exists (select 1 from operations o where o.business_id = $1 and o.kind not in ('plan', 'quote', 'tickets') and greatest(o.done_at, o.cancelled_at) > now() - interval '26 hours' and ${RESERVADA_PANEL} is not false) as si`, [negocio])).rows[0]?.si !== false) return { cents: null, n: 0 };
  return (await import("./vendido-hoy")).vendidoHoy(negocio);
}
/* 31 dic (Panel nuevo) · Lo vendido hace siete días a esta hora. La vista del equipo no la lee: puede llevar lo reservado (S-99). */
export async function semanaPasadaHoy(negocio: string): Promise<number | null> {
  return soloLectura() ? null : (await import("./vendido-hoy")).semanaPasadaHoy(negocio);
}
