import "server-only";
import { CAPTURA_TERMINAL_SQL } from "./deposito-comun";
import type { PoolClient } from "pg";
import { db, tx } from "./db";
import { HORAS_LLAVE_STRIPE as HORAS_LLAVE, soltarSuelta, type ContextoSuelta, type Suelta } from "./cobros";
import { pasarela } from "./pagos/pasarela";
import { SIN_RESPUESTA } from "./cobro-fuera";
import { tarjetaParaCobrar } from "./tarjeta-viva";

/* 9t6 (21 nov, 0204) · Renovar una retención (el depósito de una renta: lib/rentas.ts › barrerRentas; lo retenido de un estimado o de «algo más»:
   lib/estimados.ts › renovarRetenciones). La tarjeta suelta una autorización a los 7 días (HORAS_VIVE); a las HORAS_RENOVAR se vuelve a retener fuera de
   sesión con la misma tarjeta. Antes, si Stripe no contestaba, se soltaba la vieja y se avisaba «el banco ya no deja», aunque Stripe pudo crear la nueva
   (quedaba suelta y el aviso era falso). Ahora, la misma clase que los cobros de 9t4/9t5:
   (1) La INTENCIÓN se anota antes de mandar (hold_renewals, una por retención vieja; la base lo impone) con su llave; al mandar, en UNA sentencia y solo la
       primera vez, «se mandó» (sent_at) y el dato buscable (gateway_ref), que va en la metadata de la retención nueva (tl_intencion).
   (2) «Sin respuesta» (SIN_RESPUESTA) NO es un «no»: no se suelta nada ni se avisa a nadie; la renovación sigue en camino y se reintenta con la MISMA llave
       solo mientras Stripe la recuerda (HORAS_LLAVE desde que se mandó) Y la vieja sigue viva (old_held_at + HORAS_VIVE). Como se renueva a las 164 h, la
       ventana real es de unas 4 h (la vieja muere antes de que Stripe olvide la llave).
   (3) Pasado eso, se le PREGUNTA a la pasarela (lib/consulta-pasarela.ts, la retención por su dato) y se cierra con esa verdad, una vez (where status =
       'pending'): retenida → la nueva queda anotada (y la vieja, soltada después); el banco dijo que no, o nunca llegó (con el dato y pasado el margen), o el
       equipo decidió que ninguna vale → no hay nueva: la vieja se suelta y se avisa con el motivo verdadero; en curso, sin respuesta, varias u otro monto →
       sigue en camino y alerta hold_stuck al equipo (una vez; las dos retenciones posibles quedan a la vista en Super Admin).
   (4) La vieja se suelta SOLO con la nueva confirmada y anotada, o con un «no» de verdad. Si la renta o la cita se cerraron mientras tanto (la vieja ya no
       está retenida en el libro), la nueva que haya salido se suelta (dropped): nunca dos retenciones vivas por lo mismo sin que quede a la vista. */
export const HORAS_RENOVAR = 164;
export const HORAS_VIVE = 168;
type Bi = { es: string; en: string };
export type Motivo = "banco" | "nunca_llego" | "devuelto" | "sin_tarjeta";
export type Renovar = {
  kind: "renta" | "estimado"; pago: string; pi: string; op: string; negocio: string; ciudad: string | null; uid: string; monto: number; fee: number;
  destino: string | null; pm: string | null; idem: string; meta: Record<string, string>;
  /* 29 nov (LAUNCH 9q «La renovación del depósito de una renta no toma el candado de los cobros») · La renta del depósito (rentals.id): la renovación se
     anota con la renta tomada y el candado de sus cobros, y la tarjeta se lee bajo él (anotar). Sin ella (un estimado), pm es la del flujo. */
  renta?: string;
  /* En la transacción que la cierra: la fila de la retención nueva (y su evento). Devuelve el id del pago nuevo. pm: la tarjeta con la que se mandó (la que
     se leyó bajo el candado); cerrada por la consulta no la trae. */
  nueva: (c: PoolClient, r: { pi: string; marca: string | null; l4: string | null; pm?: string | null }) => Promise<string>;
  /* En la transacción que la cierra sin nueva: el evento con el motivo verdadero. */
  fallo: (c: PoolClient, m: Motivo) => Promise<void>;
  /* Después: el aviso (al negocio, y en un estimado también a la persona), con el motivo verdadero y lo que de verdad pasó con la vieja (s: soltarVieja):
     «ya no hay depósito retenido» solo con «liberada»; «retenida» y «cobrada» lo dicen (26 nov, LAUNCH (i)). */
  avisar: (m: Motivo, s: Suelta) => Promise<void>;
};
type Fila = { id: string; st: string; enviada: boolean; llave: boolean; viva: boolean; muerta: boolean; n: number; err: string | null; ciudad: string | null };
export type Quedo = "hecha" | "fallida" | "no_llego" | "devuelto" | "soltada" | "sigue" | "ya_no_estaba";
import { usd as money } from "./dinero-comun";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "@/lib/acceso-db";
/* viva: la vieja todavía sirve por su hora. */
const SEL = `id::text, status as st, sent_at is not null as enviada, coalesce(sent_at > now() - make_interval(hours => ${HORAS_LLAVE}), true) as llave,
             old_held_at + make_interval(hours => ${HORAS_VIVE}) > now() as viva, attempts as n, last_error as err, city_id as ciudad`;

/* 25 dic · La de una cita que el banco ya soltó: su renovación en camino no se manda otra vez. Lee los cobros: solo donde ya se dijo quién pide. */
const VIEJA_MUERTA_SQL = `(kind = 'estimado' and exists (select 1 from payments vp where vp.id = payment_id and vp.failure_code in ${CAPTURA_TERMINAL_SQL})) as muerta`;

/* Paso 1 (idempotente): la intención de renovar ESTA retención (o la que ya estaba).
   29 nov (LAUNCH 9q «La renovación del depósito de una renta no toma el candado de los cobros», Opus y Fable al hacer 10bd5c9) · La de una renta se anota
   con la renta tomada (for update) y el candado de los cobros de la renta (cobro-fuera:renta:<id>), en ese orden, el mismo del cambio de tarjeta del cliente
   (rentas › rentaCliente) y de «La devolvió» (sin bloqueo mutuo), y lee la tarjeta de la renta bajo ellos: un cambio de tarjeta que llegó antes ya está en la
   renta (la renovación sale con la nueva) y uno que llega después encuentra esta renovación en camino y no cambia la tarjeta (rentaCliente › «camino»).
   Antes la tarjeta se leía sin candado (rentas › renovacionDeposito) y una renovación que arrancaba en el mismo instante que el cambio podía salir con la
   anterior. pm: la tarjeta con la que se manda (la de la renta, leída bajo el candado; sin renta, la del flujo). */
async function anotar(x: Renovar): Promise<Fila & { pm: string | null }> {
  return tx(async (c) => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "renovar" }); // Seguridad · S-02 (0471)
    let pm = x.pm;
    if (x.renta) {
      const r = (await c.query<{ pm: string | null }>(`select payment_method as pm from rentals where id = $1::bigint for update`, [x.renta])).rows[0];
      await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:renta:' || $1))`, [x.renta]);
      pm = r ? r.pm : null;
    }
    await c.query(
      `insert into hold_renewals (payment_id, kind, operation_id, business_id, city_id, amount_cents, fee_cents, idem_key, old_held_at)
       select p.id, $2, $3::bigint, $4, $5, $6, $7, $8, p.held_at from payments p where p.id = $1::bigint on conflict (payment_id) do nothing`,
      [x.pago, x.kind, x.op, x.negocio, x.ciudad, x.monto, Math.min(x.fee, x.monto), x.idem]);
    return { ...(await c.query<Fila>(`select ${SEL}, ${VIEJA_MUERTA_SQL} from hold_renewals where payment_id = $1::bigint`, [x.pago])).rows[0]!, pm };
  });
}

/* Renovar (lo llaman los barridos de rentas y estimados por cada retención vieja todavía retenida en el libro). */
export async function renovarRetencion(x: Renovar): Promise<Quedo> {
  const f = await anotar(x);
  if (f.st !== "pending") return "ya_no_estaba";
  // Nunca se mandó y la vieja ya no está retenida en el libro (la renta volvió, la cita se cerró): ya no hace falta; nada salió.
  if (!f.enviada && !(await qAcceso({ sistema: "renovar" }, `select 1 from payments where id = $1::bigint and status = 'held'`, [x.pago])).rowCount) {
    await db().query(`update hold_renewals set status = 'failed', last_error = 'ya_no_hacia_falta' where id = $1::bigint and status = 'pending' and sent_at is null`, [f.id]);
    return "ya_no_estaba";
  }
  // Sin tarjeta, sin cuenta de cobro o con la tarjeta apagada: nada se manda (y nunca se mandó): no hay nueva.
  // 29 nov · La tarjeta es la que anotar leyó bajo el candado de los cobros de la renta (f.pm), no la que el flujo leyó antes.
  const pm = f.pm;
  if (!f.enviada && (!x.destino || !pm)) return cerrarSin(x, f.id, "sin_tarjeta", false);
  // 23 dic (TAR-1) · Y la que su dueña ya quitó tampoco se manda: es no tener tarjeta.
  if (!f.enviada && !(await tarjetaParaCobrar(x.uid, pm!)).ok) return cerrarSin(x, f.id, "sin_tarjeta", false);
  if (f.enviada && f.muerta) return (await resolverRenovacion(f.id, { origen: "barrido" }, x)).quedo; // 25 dic · la vieja ya no se cobra: no se manda otra, se pregunta cómo quedó la que salió
  // (2) Se manda (o se reintenta con la MISMA llave) solo si nunca se mandó, o si Stripe todavía la recuerda Y la vieja sigue viva.
  if (!f.enviada || (f.llave && f.viva)) {
    const m = (await db().query<{ gref: string | null }>(`update hold_renewals set gateway_ref = case when sent_at is null then 'hold_renewals:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()) where id = $1::bigint and status = 'pending' returning gateway_ref as gref`, [f.id])).rows[0];
    if (!m) return "ya_no_estaba";
    const cliente = await pasarela.cliente(x.uid, pm).catch(() => null);
    // 9al-3 (BQ) · La renovación HEREDA el vendedor de la retención vieja (on_behalf_of): un pedido no cambia de vendedor a mitad. Sin él (todo lo de hoy),
    // no se pasa: lo que se manda es lo de siempre, byte a byte. cerrarNueva lo anota en la fila nueva; la base lo comprueba (0441).
    const aNombreDe = await vendedorDelPago(x.pago);
    const r = await pasarela.retener({ centavos: x.monto, comision: x.fee, destino: x.destino!, pm: pm!, cliente, idem: x.idem, ...(aNombreDe ? { aNombreDe } : {}), meta: { ...x.meta, renews: x.pi, ...(m.gref ? { tl_intencion: m.gref } : {}) }, fuera: true })
      .catch(() => ({ ok: false as const, codigo: "error", mensaje: { es: "", en: "" } }));
    if (r.ok && r.estado === "retenido") return cerrarNueva(x, f.id, { pi: r.pi, marca: r.marca, l4: r.ultimos4, pm }, false);
    if (!r.ok && SIN_RESPUESTA.has(String(r.codigo))) {
      // Sin respuesta: NO es un «no». Nada se suelta ni se avisa; sigue en camino con la misma llave.
      await db().query(`update hold_renewals set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending'`, [f.id, String(r.codigo).slice(0, 60)]);
      return "sigue";
    }
    // Un «no» de verdad (también el banco que pide verificar fuera de sesión: la persona no está; esa retención se cancela).
    if (r.ok) await soltarSuelta(r.pi, suelta(x, { es: "la renovación pidió verificación del banco fuera de sesión", en: "the renewal asked for bank verification off-session" }));
    await db().query(`update hold_renewals set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending'`, [f.id, r.ok ? "authentication_required" : String(r.codigo).slice(0, 60)]);
    return cerrarSin(x, f.id, "banco", false);
  }
  // (3) Ya no se manda con su llave: se le pregunta a la pasarela (una vez cada CADA_MIN; la decisión del equipo, si la hay, manda) y se cierra con eso.
  return (await resolverRenovacion(f.id, { origen: "barrido" }, x)).quedo;
}

/* (3) La consulta y el cierre con lo que dijo: el barrido, «Preguntar a Stripe ahora» del Super Admin o la decisión del equipo (sin x: el flujo se arma
   desde la base). La consulta va FUERA de cualquier transacción; el cierre, una vez. */
export async function resolverRenovacion(id: string, o: import("./consulta-pasarela").Origen, x0?: Renovar): Promise<{ resultado: import("./consulta-pasarela").Resultado | null; quedo: Quedo }> {
  const K = await import("./consulta-pasarela");
  const h = await txAcceso({ sistema: "renovar" }, async (c) => (await c.query<Fila & { monto: number; biz: string; pago: string; kind: "renta" | "estimado" }>(
    `select ${SEL}, ${VIEJA_MUERTA_SQL}, amount_cents as monto, business_id as biz, payment_id::text as pago, kind from hold_renewals where id = $1::bigint`, [id])).rows[0]);
  if (!h || h.st !== "pending" || !h.enviada || (h.llave && h.viva && !h.muerta)) return { resultado: null, quedo: "ya_no_estaba" };
  const x = x0 ?? await flujoDe(h.kind, h.pago);
  if (!x) return { resultado: null, quedo: "ya_no_estaba" };
  const rev = await K.revisada("hold_renewals", id);
  let resultado: import("./consulta-pasarela").Resultado | null = null;
  if (rev) resultado = (await K.veredicto("hold_renewals", id))!.resultado;
  else if (o.origen === "equipo" || (await K.tocaConsultar("hold_renewals", id))) resultado = await K.consultar({ tabla: "hold_renewals", id, monto: h.monto, ciudad: h.ciudad, negocio: h.biz, via: x.destino ?? null }, o);
  const v = await K.veredicto("hold_renewals", id);
  let quedo: Quedo = "sigue";
  if (v?.revisado === "ninguno") quedo = await cerrarSin(x, id, "devuelto", true);
  else if (v?.resultado === "hecho" && v.stripe) quedo = await cerrarNueva(x, id, { pi: v.stripe, marca: null, l4: null }, true);
  else if (v?.resultado === "fallido") quedo = await cerrarSin(x, id, "banco", true);
  else if (v?.noLlego) quedo = await cerrarSin(x, id, "nunca_llego", true);
  if (quedo === "sigue") await alertaSigue(x, h);
  else await K.cerrarAlertaSola("hold_stuck", id, rev ? { es: "Cerrada sola: el equipo decidió qué retención vale (gateway_review).", en: "Closed by itself: the team decided which hold counts (gateway_review)." }
    : { es: `Cerrada sola: la consulta a Stripe dijo que ${K.RESULTADO[v?.resultado ?? "sin_respuesta"].es}.`, en: `Closed by itself: the Stripe query said ${K.RESULTADO[v?.resultado ?? "sin_respuesta"].en}.` });
  return { resultado: resultado ?? v?.resultado ?? null, quedo };
}

/* Seguridad · S-86 · ¿La renta ya fijó lo que se cobra del depósito (rentas › fijarCierre)? Se toma la renta primero (el orden de anotar y de fijarCierre: renta, renovación, pagos): la
   renovación y la captura no se cruzan. Con el cierre fijado se cobra la retención vieja, y la nueva, si salió, se suelta. */
async function cierreFijado(c: import("pg").PoolClient, x: Renovar): Promise<boolean> {
  return !!x.renta && !!(await c.query<{ fijo: boolean }>(`select settle_cents is not null as fijo from rentals where id = $1::bigint for update`, [x.renta])).rows[0]?.fijo;
}

/* 25 dic · La de una cita se cierra con el candado de la cita, antes que nada: quien aprueba lee lo retenido y puede cambiarlo por otra retención, y no puede aparecer una nueva en medio. */
async function tomarCita(c: import("pg").PoolClient, x: Renovar): Promise<void> {
  if (x.kind === "estimado") await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.negocio]);
}

/* La nueva quedó retenida: en UNA transacción, una vez, la nueva se anota (y la renovación queda hecha); después se suelta la vieja en Stripe.
   Si la vieja ya no estaba retenida (la renta volvió o la cita se cerró mientras tanto), la nueva no hace falta: se suelta (dropped).
   26 nov (LAUNCH «el dinero dice lo que pasó» (i), Opus) · La vieja ya NO se marca 'released' en esta transacción (antes de que Stripe la suelte): el libro
   la dice soltada solo con lo que contestó Stripe (soltarVieja). Mientras tanto (y si Stripe no la suelta) sigue 'held' en el libro, pero ya no cuenta como
   la retención de la renta o la cita: su renovación está cerrada (hold_renewals done/failed) y las consultas que eligen la retención con la que se cobra o
   que se renueva la dejan fuera (rentas › liquidarDeposito y barrerRentas, estimados › planLiquidar, vivoRetenido y renovarRetenciones). */
async function cerrarNueva(x: Renovar, id: string, r: { pi: string; marca: string | null; l4: string | null; pm?: string | null }, porConsulta: boolean): Promise<Quedo> {
  const h = await tx(async (c) => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "renovar" }); // Seguridad · S-02 (0471)
    await tomarCita(c, x);
    const fijo = await cierreFijado(c, x);
    const f = (await c.query<{ ciudad: string | null }>(`select city_id as ciudad from hold_renewals where id = $1::bigint and status = 'pending' for update`, [id])).rows[0];
    if (!f) return null;
    // 25 dic (dinero) · La de una cita que el banco ya soltó y se dijo (cobro-dicho): ese monto se paga en persona, así que la nueva tampoco hace falta.
    const v = await c.query(`select 1 from payments where id = $1::bigint and not ($2::boolean and coalesce(failure_code, '') in ${CAPTURA_TERMINAL_SQL}) and status = 'held' for update`, [x.pago, x.kind === "estimado"]);
    if (!v.rowCount || fijo) {
      await c.query(`update hold_renewals set status = 'dropped', stripe_pi = $2, last_error = 'ya_no_hacia_falta' where id = $1::bigint and status = 'pending'`, [id, r.pi]);
      if (porConsulta) await (await import("./consulta-pasarela")).auditarCierre(c, "hold_renewals", id, f.ciudad, { estado: "soltada: la retención vieja ya no estaba retenida", pi: r.pi });
      return "soltada" as const;
    }
    const nuevo = await x.nueva(c, r);
    // 9al-3 · La fila nueva lleva el vendedor de la vieja (el mismo con que se mandó: renovarRetencion › vendedorDelPago). Sin vendedor, no toca nada.
    await c.query(`update payments n set stripe_on_behalf_of = v.stripe_on_behalf_of from payments v where n.id = $1::bigint and v.id = $2::bigint and v.stripe_on_behalf_of is not null and n.stripe_on_behalf_of is null`, [nuevo, x.pago]);
    await c.query(`update hold_renewals set status = 'done', stripe_pi = $2, new_payment_id = $3::bigint, last_error = null where id = $1::bigint and status = 'pending'`, [id, r.pi, nuevo]);
    if (porConsulta) await (await import("./consulta-pasarela")).auditarCierre(c, "hold_renewals", id, f.ciudad, { estado: "renovada", pi: r.pi, pago: nuevo });
    return "hecha" as const;
  });
  if (!h) return "ya_no_estaba";
  // La vieja, DESPUÉS de anotar la nueva (o la nueva, si ya no hacía falta). Si Stripe no contesta, se suelta sola a los 7 días (horas, no días).
  // 26 nov (LAUNCH «el dinero dice lo que pasó» (1)) · Por cobros › soltarSuelta: si Stripe no la suelta (o ya la había cobrado), el equipo de dinero tiene su alerta.
  if (h === "hecha") await soltarVieja(x, { es: "la retención vieja, ya renovada", en: "the old hold, already renewed" });
  else await anotarSoltada(id, await soltarSuelta(r.pi, suelta(x, { es: "la renovación que ya no hacía falta (la retención vieja ya no estaba retenida)", en: "the renewal that was no longer needed (the old hold was no longer held)" })));
  return h;
}

/* 9al-3 · El vendedor de registro de una retención (on_behalf_of; null = To'Latino, lo de siempre). */
async function vendedorDelPago(pago: string): Promise<string | null> {
  return (await qAcceso<{ obo: string | null }>({ sistema: "renovar" }, `select stripe_on_behalf_of as obo from payments where id = $1::bigint`, [pago])).rows[0]?.obo ?? null;
}

/* 26 nov · De quién es la retención que se suelta y cuánto, para la alerta de cobros › soltarSuelta (nadie más la va a soltar). */
const suelta = (x: Pick<Renovar, "kind" | "op" | "monto" | "uid" | "negocio" | "ciudad">, por: { es: string; en: string }): ContextoSuelta => ({ que: { es: `Renovación de la retención ${x.kind === "renta" ? "del depósito de una renta" : "de una cita con estimado"} (operación ${x.op}; ${por.es})`,
  en: `Renewal of the hold ${x.kind === "renta" ? "on a rental deposit" : "on a booking with an estimate"} (operation ${x.op}; ${por.en})` }, monto: x.monto, persona: x.uid, negocio: x.negocio, ciudad: x.ciudad });

/* 26 nov (LAUNCH «el dinero dice lo que pasó» (i), Opus) · Soltar la retención VIEJA (renovada, o sin nueva) y anotar en el libro lo que de verdad pasó:
   «liberada» → 'released' (aquí, solo con eso); «cobrada» → 'captured' con lo que Stripe capturó (lo anota soltarSuelta con su fila); «retenida» → sigue
   'held' con su failure_code y su alerta hold_stuck suelta:<pi> desde la primera vuelta (ultimo: el aviso al negocio ya dice que el equipo la tiene), y el
   barrido la sigue soltando (barrerRenovaciones › reintentarViejas, «sigue» con su fila: la alerta se cierra sola cuando Stripe la suelta). */
type Vieja = { pago: string; pi: string; monto: number; uid: string; negocio: string; ciudad: string | null; op: string; kind: "renta" | "estimado" };
async function soltarVieja(v: Vieja, por: Bi, primera = true): Promise<Suelta> {
  const s = await soltarSuelta(v.pi, { ...suelta(v, por), pago: v.pago, luego: "sigue", ...(primera ? { ultimo: true } : {}) });
  if (s.e === "liberada") await qAcceso({ sistema: "renovar" }, `update payments set status = 'released', released_at = now(), updated_at = now() where id = $1::bigint and status = 'held'`, [v.pago])
    .catch((e) => console.error(`[renovar] la retención vieja ${v.pi} se soltó en Stripe, pero el libro no la anotó (el barrido lo vuelve a intentar): ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  return s;
}

/* No hay nueva (el banco dijo que no, nunca llegó, ninguna vale, sin tarjeta): una vez, la renovación queda fallida; después se suelta la vieja y se avisa
   con el motivo verdadero y con lo que pasó con ella (26 nov, LAUNCH (i): el libro la dice soltada solo si Stripe la soltó; el aviso, igual). */
async function cerrarSin(x: Renovar, id: string, m: Motivo, porConsulta: boolean): Promise<Quedo> {
  const h = await tx(async (c) => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "renovar" }); // Seguridad · S-02 (0471)
    await tomarCita(c, x);
    // S-86 · Con el cierre de la renta fijado, la vieja se está cobrando: no se suelta. La renovación se cierra sola cuando la vieja deje de estar retenida (barrerRenovaciones).
    if ((await cierreFijado(c, x)) && (await c.query(`select 1 from payments where id = $1::bigint and status = 'held'`, [x.pago])).rowCount) return null;
    const f = (await c.query<{ ciudad: string | null }>(`update hold_renewals set status = 'failed', last_error = coalesce($2, last_error) where id = $1::bigint and status = 'pending' returning city_id as ciudad`,
      [id, m === "banco" ? (porConsulta ? "consulta_fallido" : null) : m])).rows[0];
    if (!f) return null;
    const u = await c.query(`select 1 from payments where id = $1::bigint and status = 'held' for update`, [x.pago]);
    if (u.rowCount) await x.fallo(c, m);
    if (porConsulta) await (await import("./consulta-pasarela")).auditarCierre(c, "hold_renewals", id, f.ciudad, { estado: m === "banco" ? "el banco dijo que no" : m === "nunca_llego" ? "nunca llegó a Stripe" : "ninguna vale (equipo)" });
    return { soltar: !!u.rowCount };
  });
  if (!h) return "ya_no_estaba";
  if (h.soltar) {
    const s = await soltarVieja(x, { es: "la retención vieja que no se pudo renovar", en: "the old hold that could not be renewed" });
    await x.avisar(m, s).catch((e) => console.error(`[renovar] el aviso de la renovación ${id} no salió: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  }
  return m === "nunca_llego" ? "no_llego" : m === "devuelto" ? "devuelto" : "fallida";
}

/* Lo que no se cierra solo: al equipo, una vez (las dos retenciones posibles quedan a la vista: la vieja en el libro y la renovación en camino). */
async function alertaSigue(x: Renovar, h: Fila) {
  await (await import("./dinero-alertas")).alertar("hold_stuck", h.id, { monto: x.monto, negocio: x.negocio, ciudad: x.ciudad, detalle: {
    es: `Renovar la retención de ${money(x.monto)} (${x.kind === "renta" ? "depósito de una renta" : "cita"}, ${x.pi}): Stripe no contestó (${h.n} intentos, ${h.err ?? "sin motivo"}) y la consulta no la cerró. No se soltó la vieja ni se avisó a nadie; se sigue preguntando.`,
    en: `Renewing the ${money(x.monto)} hold (${x.kind === "renta" ? "rental deposit" : "booking"}, ${x.pi}): Stripe did not answer (${h.n} attempts, ${h.err ?? "no reason"}) and the query did not close it. The old hold was not released and nobody was notified; it keeps being asked.` } }).catch(() => undefined);
}

/* El flujo de una renovación desde la base (para «Preguntar a Stripe ahora» y la decisión del equipo, que no vienen de un barrido). */
async function flujoDe(kind: "renta" | "estimado", pago: string): Promise<Renovar | null> {
  return kind === "renta" ? (await import("./rentas")).renovacionDeposito(pago) : (await import("./estimados")).renovacionRetencion(pago);
}

/* 26 nov (LAUNCH «el dinero dice lo que pasó» (i), Opus) · Las retenciones viejas que Stripe no soltó al cerrar su renovación (cerrarNueva / cerrarSin):
   siguen 'held' en el libro con su alerta; el barrido las vuelve a soltar (una pasada por minuto, la menos intentada primero) hasta que Stripe las suelta
   (la vieja vence sola en horas) o aparecen cobradas. Las de hace menos de 2 minutos son las que se están cerrando ahora: se dejan a quien las cierra. */
async function reintentarViejas(): Promise<number> {
  const V = (await qAcceso<Vieja>({ sistema: "renovar" }, 
    `select p.id::text as pago, p.stripe_payment_intent as pi, coalesce(p.held_cents, p.amount_cents) as monto, p.user_id::text as uid, p.business_id as negocio,
            p.city_id as ciudad, p.operation_id::text as op, h.kind
       from payments p join hold_renewals h on h.payment_id = p.id and h.status in ('done', 'failed') and h.done_at < now() - interval '2 minutes'
      where p.status = 'held' and p.held_at < now() - make_interval(hours => ${HORAS_RENOVAR})
      order by p.updated_at, p.id limit 20`)).rows;
  let n = 0;
  await (await import("./barrido-uno")).cadaUno("renovaciones-viejas", V, (v) => `${v.kind} ${v.pago}`, async (v) => {
    if ((await soltarVieja(v, { es: "la retención vieja, reintento del barrido", en: "the old hold, sweep retry" }, false)).e === "liberada") n++;
  });
  return n;
}

/* El barrido central: las renovaciones en camino cuya retención vieja YA NO está retenida en el libro (la renta volvió o la cita se cerró mientras tanto)
   no las recorre el barrido de su flujo (que mira las retenidas): aquí se terminan igual (con la misma llave dentro de la ventana; después, preguntando),
   y la nueva que haya salido se suelta (dropped). Las demás las recorre su propio barrido (rentas, estimados) cada minuto. */
export async function barrerRenovaciones(): Promise<number> {
  const K = await import("./consulta-pasarela");
  const L = (await qAcceso<{ kind: "renta" | "estimado"; pago: string }>({ sistema: "renovar" }, 
    `select h.kind, h.payment_id::text as pago from hold_renewals h join payments p on p.id = h.payment_id
       left join lateral (select max(y.at) as ult from gateway_checks y where y.subject_kind = 'hold_renewals' and y.subject_id = h.id) g on true
      where h.status = 'pending' and p.status <> 'held' and h.created_at < now() - interval '2 minutes'
        and (g.ult is null or g.ult <= now() - make_interval(mins => $1::int))
      order by g.ult nulls first, h.created_at limit 20`, [K.CADA_MIN])).rows;
  let n = 0;
  // 9t9 · Cada renovación por su cuenta (lib/barrido-uno.ts): una que falla no deja a las demás sin terminar; la tarea sale fallida diciendo cuál.
  await (await import("./barrido-uno")).cadaUno("renovaciones", L, (h) => `${h.kind} ${h.pago}`, async (h) => {
    const x = await flujoDe(h.kind, h.pago);
    if (x && (await renovarRetencion(x)) === "soltada") n++;
  });
  n += await soltarSobrantes();
  return n + (await reintentarViejas());
}
/* 25 dic (dinero) · La nueva que ya no hacía falta se suelta DESPUÉS de anotarla «dropped»: si el proceso muere en medio, nadie más la conoce y quedaría retenida hasta vencer. El barrido
   vuelve a soltar las que no dicen cómo quedaron (soltar dos veces no hace nada). */
const anotarSoltada = async (id: string, s: Suelta) => { if (s.e !== "retenida") await db().query(`insert into notif_once (key) values ('renov_suelta:' || $1::text) on conflict do nothing`, [id]); }; // la renovación cerrada ya no cambia (0204)
async function soltarSobrantes(): Promise<number> {
  const L = (await qAcceso<{ id: string; pi: string; kind: "renta" | "estimado"; op: string; negocio: string; ciudad: string | null; monto: number }>({ sistema: "renovar" },
    `select h.id::text, h.stripe_pi as pi, h.kind, h.operation_id::text as op, h.business_id as negocio, h.city_id as ciudad, h.amount_cents as monto from hold_renewals h
      where h.status = 'dropped' and h.stripe_pi is not null and not exists (select 1 from notif_once n where n.key = 'renov_suelta:' || h.id::text) and h.created_at between now() - interval '14 days' and now() - interval '2 minutes' order by h.id limit 20`)).rows;
  let n = 0;
  await (await import("./barrido-uno")).cadaUno("renovaciones sobrantes", L, (h) => h.id, async (h) => {
    const uid = (await qAcceso<{ uid: string }>({ sistema: "renovar" }, `select user_id::text as uid from operations where id = $1::bigint`, [h.op])).rows[0]?.uid ?? "";
    const s = await soltarSuelta(h.pi, suelta({ ...h, uid }, { es: "la renovación que ya no hacía falta", en: "the renewal that was no longer needed" }));
    await anotarSoltada(h.id, s);
    if (s.e === "liberada") n++;
  });
  return n;
}
export type { Bi };
