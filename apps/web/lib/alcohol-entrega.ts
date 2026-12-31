import "server-only";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { RESULTADOS_ID, type ResultadoId } from "./alcohol-id";
import { db, tx, type AlGuardar } from "./db";
import { impuestoDeGrupo } from "./dinero-comun";
import { usd as money } from "./dinero-comun";
import { detPanel, hrefCliente, NUM_REPARTO, repartoSql } from "./reparto-comun";

/* 9al-6 · La ENTREGA del alcohol (decisión BQ; CA F1/F2; plan docs/diseno/plan/alcohol.md §3.5, §4.3, §4.4, §4.6, §4.7; migración 0443). Sin pantallas:
   el panel y el Super Admin (9al-7) y la app del repartidor (9al-8) llaman aquí.
   Como DoorDash (el Dasher revisa la ID; sin ID, «return to store» y no toma otro pedido hasta devolverlo), Uber Eats (ID en la puerta, nunca en la
   puerta sin nadie) e Instacart (sin ID el alcohol vuelve a la tienda y se reembolsa; lo demás se cobra):
   - Quién lo lleva: el repartidor DEL NEGOCIO con su constancia RAMP aprobada y vigente (la sube el negocio, la aprueba el equipo de la ciudad; vence
     sola por fecha). La base lo decide (repartidor_puede_alcohol, alcohol_quien_lleva / alcohol_quien_lleva_op) y no deja asignar un pedido con alcohol a nadie más
     (operations_alcohol_repartidor). Drive y Uber, todavía no (9al-12, BR); el independiente, Mandao y Envíos, nunca.
   - «Entregado» / «Lo recogió»: solo con la revisión «ok» (alcohol_entrega_motivo, en la base, en la misma transacción; el disparador
     operations_alcohol_entregado lo repite para todo camino). Aquí, el motivo en palabras.
   - Sin ID (cualquiera de los 7 resultados que no entregan): el repartidor vuelve con el pedido (volverConAlcohol), el negocio confirma «Volvió a la
     tienda» (volvioALaTienda, solo el equipo del negocio con pedidos y solo tras el aviso del repartidor; en el mostrador, con el «no» del equipo) y
     se cierra como devuelto (devueltoSinId): el alcohol se devuelve al cliente (menos alcohol_reposicion_cents, $0 de fábrica), lo demás se cobra
     (comida, entrega, servicio, propina; F2). Con tarjeta, se cobra como entregado (mercado: liquidarMercado, también si el cliente aprobó un monto
     mayor; comida: al aceptar) y vuelve lo del alcohol de lo cobrado (devolverOperacion, llave alc-vuelta-<pedido>: una sola vez); en efectivo no se
     cobró el alcohol y el aviso no promete devolución. Las líneas no cambian de estado (solo returned_at). Si el proceso cae después de cerrar, el
     barrido (barrerVueltasAlcohol) termina el dinero; a los 7 días sin terminar, abre su alerta de dinero. */
type Bi = { es: string; en: string };
export type ResE = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID = /^\d{1,18}$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;

/* Lo que dice la base (alcohol_entrega_motivo) en palabras para quien entrega o despacha. */
export const MOTIVO_ENTREGA: Record<string, Bi> = {
  sin_revision: { es: "Este pedido lleva alcohol: primero revisa la identificación de la persona del pedido.", en: "This order has alcohol: first check the ID of the person who ordered." },
  vencida: { es: "La revisión de la identificación ya no vale (pasó mucho tiempo). Revísala otra vez.", en: "The ID check is no longer valid (too much time passed). Check it again." },
  sin_ubicacion: { es: "La revisión de la identificación no tiene tu ubicación. Activa la ubicación y revísala otra vez en la puerta.", en: "The ID check has no location. Turn on location and check the ID again at the door." },
  sin_direccion: { es: "No podemos ubicar la dirección de este pedido: el alcohol no se entrega. Llama al negocio.", en: "We cannot locate this order's address: the alcohol is not handed over. Call the business." },
  lejos: { es: "La identificación se revisó lejos de la dirección del pedido. Revísala otra vez en la puerta.", en: "The ID was checked far from the order address. Check it again at the door." },
};
const enPalabras = (m: string | null | undefined): Bi => MOTIVO_ENTREGA[m ?? ""] ?? MOTIVO_ENTREGA.sin_revision!;

/* ¿Se puede marcar entregado / recogido? (null = sí). Con el pedido ya bloqueado por quien llama, en SU transacción. */
export async function motivoEntrega(c: PoolClient, opId: string): Promise<Bi | null> {
  const r = (await c.query<{ alc: boolean; m: string | null }>(
    `select o.alcohol as alc, case when o.alcohol then alcohol_entrega_motivo(o.id, coalesce(o.mode, 'pickup'), o.driver_id, o.details) end as m from operations o where o.id = $1::bigint`, [opId])).rows[0];
  if (!r || !r.alc) return null;
  return r.m ? enPalabras(r.m) : null;
}

/* El error del disparador (si un camino llegó sin preguntar antes) en palabras. */
export function errorDeEntrega(e: unknown): Bi | null {
  const m = String((e as Error)?.message ?? e);
  const k = /no se entrega sin la identificación revisada \((\w+)\)/.exec(m)?.[1];
  if (k) return enPalabras(k);
  if (/este repartidor no puede llevar alcohol/.test(m)) return { es: "Ese repartidor no puede llevar alcohol: no tiene su constancia RAMP vigente.", en: "That driver cannot carry alcohol: no current RAMP certificate." };
  if (/vuelve a la tienda solo con la revisión/.test(m)) return { es: "Solo vuelve a la tienda un pedido cuya identificación no pasó la revisión.", en: "Only an order whose ID check failed goes back to the store." };
  return null;
}

/* ── Quién lo puede llevar ── */
/* «repartidor» (el del negocio con RAMP vigente) o null. Con pedido: sus clases y, si ya tiene repartidor, ESE (alcohol_quien_lleva_op); sin pedido, para
   las clases dadas (alcohol_quien_lleva, la misma que usa la decisión de venta de 0442). */
export async function quienLlevaAlcohol(negocio: string, opId?: string | null, clases: string[] = []): Promise<"repartidor" | null> {
  if (opId != null && !ID.test(opId)) return null;
  const r = opId != null
    ? (await db().query<{ q: string | null }>(`select alcohol_quien_lleva_op($1, $2::bigint) as q`, [negocio, opId])).rows[0]
    : (await db().query<{ q: string | null }>(`select alcohol_quien_lleva($1, $2::text[]) as q`, [negocio, clases])).rows[0];
  return r?.q === "repartidor" ? "repartidor" : null;
}
export async function puedeLlevarAlcohol(userId: string, negocio: string): Promise<boolean> {
  if (!UUID.test(userId)) return false;
  return (await db().query<{ x: boolean }>(`select repartidor_puede_alcohol($1::uuid, $2) as x`, [userId, negocio])).rows[0]?.x === true;
}

/* ── La constancia RAMP ── */
export const RECHAZOS_RAMP: Record<string, Bi> = {
  ilegible: { es: "No se puede leer", en: "Cannot be read" }, vencida: { es: "Está vencida", en: "It is expired" },
  no_coincide: { es: "No es de este repartidor", en: "It is not this driver's" }, incompleta: { es: "Está incompleta", en: "It is incomplete" },
  otro_documento: { es: "No es una constancia RAMP", en: "It is not a RAMP certificate" },
};
export type Ramp = { id: string; repartidor: string; usuario: string; estado: "review" | "approved" | "rejected" | "expired" | "withdrawn"; rechazo: string | null; vence: string; vigente: boolean; subida: string; revisada: string | null };
const filaRamp = (x: { id: string; driver_id: string; user_id: string; status: Ramp["estado"]; reject_code: string | null; expires_on: string; vigente: boolean; created_at: string; reviewed_at: string | null }): Ramp =>
  ({ id: x.id, repartidor: x.driver_id, usuario: x.user_id, estado: x.status, rechazo: x.reject_code, vence: x.expires_on, vigente: x.vigente, subida: x.created_at, revisada: x.reviewed_at });
const RAMP_SQL = `select id::text, driver_id::text, user_id::text, status, reject_code, to_char(expires_on, 'YYYY-MM-DD') as expires_on, vigente,
                         to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as created_at, to_char(reviewed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as reviewed_at`;

/* Panel › Entrega › Tus repartidores (o el Super Admin): las constancias del negocio. Quien llama ya comprobó el permiso; la base lo repite (acceso). */
export async function rampDeNegocio(negocio: string, quien: { negocio: string } | { equipo: string }): Promise<Ramp[]> {
  return txAcceso(quien, async (c) => (await c.query(`${RAMP_SQL} from alcohol_ramp_de($1)`, [negocio])).rows.map(filaRamp));
}
/* La app del repartidor (Mi cuenta): las suyas. */
export async function misRamp(userId: string): Promise<(Ramp & { negocio: string })[]> {
  if (!UUID.test(userId)) return [];
  return txAcceso({ usuario: userId }, async (c) => (await c.query(
    `select r.id::text, r.driver_id::text, r.user_id::text, r.status, r.reject_code, to_char(r.expires_on, 'YYYY-MM-DD') as expires_on,
            r.status = 'approved' and r.expires_on >= fecha_en_ciudad(r.city_id, now()) as vigente,
            to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as created_at, to_char(r.reviewed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as reviewed_at, r.business_id
       from driver_alcohol_certs r where r.user_id = $1::uuid and r.status in ('review', 'approved', 'rejected') order by r.id desc limit 20`, [userId])).rows
    .map((x) => ({ ...filaRamp(x), negocio: x.business_id as string })));
}

const RAMP_LLAVE = /^privado\/ramp\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$/;
function rampEnPalabras(e: unknown): Bi {
  const m = String((e as Error)?.message ?? e);
  if (/no está activo/.test(m)) return { es: "Ese repartidor no está activo.", en: "That driver is not active." };
  if (/no es del negocio/.test(m)) return { es: "No eres parte del equipo de este negocio.", en: "You are not on this business's team." };
  if (/la revisa el equipo de la ciudad/.test(m)) return { es: "Esta constancia es de otra ciudad.", en: "This certificate is from another city." };
  if (/su propio negocio/.test(m)) return { es: "No puedes revisar la constancia de tu propio negocio.", en: "You cannot review your own business's certificate." };
  if (/su propia constancia|ni la suya/.test(m)) return { es: "No puedes revisar tu propia constancia.", en: "You cannot review your own certificate." };
  if (/la revoca el equipo de la ciudad/.test(m)) return { es: "Esta constancia es de otra ciudad.", en: "This certificate is from another city." };
  if (/no existe/.test(m)) return { es: "Esa constancia no existe.", en: "That certificate does not exist." };
  return { es: "No pudimos guardar la constancia. Inténtalo otra vez.", en: "We could not save the certificate. Try again." };
}
/* El negocio sube la constancia RAMP de un repartidor de su equipo (el archivo ya está en privado/ramp/ por la subida privada). */
export async function subirRamp(userId: string, driverId: string, llave: string, vence: string, alGuardar?: AlGuardar<{ id: string }>, antes?: (c: PoolClient) => Promise<void>): Promise<ResE & { id?: string }> {
  if (!UUID.test(userId) || !ID.test(driverId)) return no("Ese repartidor no existe.", "That driver does not exist.");
  if (!RAMP_LLAVE.test(llave)) return no("Sube la constancia otra vez (foto o PDF).", "Upload the certificate again (photo or PDF).");
  if (!DIA.test(vence) || Number.isNaN(Date.parse(`${vence}T12:00:00Z`))) return no("Escribe la fecha de vencimiento de la constancia.", "Enter the certificate's expiration date.");
  try {
    return await txAcceso({ usuario: userId }, async (c) => {
      if (antes) await antes(c); // S-47 · su contenido, antes de su fila
      const r = (await c.query<{ r: { ok: boolean; id?: number; motivo?: string } }>(`select alcohol_ramp_subir($1::uuid, $2::bigint, $3, $4::date) as r`, [userId, driverId, llave, vence])).rows[0]?.r;
      if (!r?.ok) return r?.motivo === "vencida" ? no("Esa constancia ya venció. Sube la vigente.", "That certificate is expired. Upload the current one.") : no(rampEnPalabras(null).es, rampEnPalabras(null).en);
      if (alGuardar) await alGuardar(c, { id: String(r.id) });
      return { ok: true as const, id: String(r.id) };
    });
  } catch (e) { return { ok: false, msg: rampEnPalabras(e) }; }
}
/* El equipo de To'Latino la aprueba o la rechaza (con motivo). */
export async function revisarRamp(staffId: string, certId: string, aprobar: boolean, motivo: string | null, alGuardar?: AlGuardar<{ id: string; estado: string }>): Promise<ResE> {
  if (!UUID.test(staffId) || !ID.test(certId)) return no("Esa constancia no existe.", "That certificate does not exist.");
  if (!aprobar && !(motivo && RECHAZOS_RAMP[motivo])) return no("Elige por qué se rechaza.", "Choose why it is rejected.");
  try {
    return await txAcceso({ equipo: staffId }, async (c) => {
      const r = (await c.query<{ r: { ok: boolean; motivo?: string; estado?: string } }>(`select alcohol_ramp_revisar($1::uuid, $2::bigint, $3, $4) as r`, [staffId, certId, !!aprobar, aprobar ? null : motivo])).rows[0]?.r;
      if (!r?.ok) return r?.motivo === "vencida" ? no("La constancia ya venció: recházala como vencida.", "The certificate is expired: reject it as expired.") : no("Esa constancia ya se revisó.", "That certificate was already reviewed.");
      if (alGuardar) await alGuardar(c, { id: certId, estado: String(r.estado) });
      return { ok: true as const };
    });
  } catch (e) { return { ok: false, msg: rampEnPalabras(e) }; }
}
/* El equipo de To'Latino revoca una aprobada (resultó falsa o la anularon): desde ya ese repartidor no lleva alcohol de ese negocio. Queda quién y cuándo. */
export async function revocarRamp(staffId: string, certId: string, alGuardar?: AlGuardar<{ id: string }>): Promise<ResE> {
  if (!UUID.test(staffId) || !ID.test(certId)) return no("Esa constancia no existe.", "That certificate does not exist.");
  try {
    return await txAcceso({ equipo: staffId }, async (c) => {
      const r = (await c.query<{ r: { ok: boolean } }>(`select alcohol_ramp_revocar($1::uuid, $2::bigint) as r`, [staffId, certId])).rows[0]?.r;
      if (!r?.ok) return no("Esa constancia no está aprobada.", "That certificate is not approved.");
      if (alGuardar) await alGuardar(c, { id: certId });
      return { ok: true as const };
    });
  } catch (e) { return { ok: false, msg: rampEnPalabras(e) }; }
}
/* El negocio la retira (ese repartidor ya no lleva alcohol desde ya). */
export async function retirarRamp(userId: string, certId: string, alGuardar?: AlGuardar<{ id: string }>): Promise<ResE> {
  if (!UUID.test(userId) || !ID.test(certId)) return no("Esa constancia no existe.", "That certificate does not exist.");
  try {
    return await txAcceso({ usuario: userId }, async (c) => {
      const r = (await c.query<{ r: { ok: boolean } }>(`select alcohol_ramp_retirar($1::uuid, $2::bigint) as r`, [userId, certId])).rows[0]?.r;
      if (!r?.ok) return no("Esa constancia ya no está vigente.", "That certificate is no longer active.");
      if (alGuardar) await alGuardar(c, { id: certId });
      return { ok: true as const };
    });
  } catch (e) { return { ok: false, msg: rampEnPalabras(e) }; }
}

/* ── Sin ID: el repartidor vuelve con el pedido ──
   Solo después de un «no» de la revisión (sin «ok» después) que registró ESTE repartidor en ESTE pedido. Una vez (un segundo toque no repite). El pedido
   sigue suyo y activo hasta que el negocio confirme que volvió (no toma otro viaje mientras: repartidor_ocupado). */
export async function volverConAlcohol(userId: string, numero: string, motivo?: ResultadoId): Promise<ResE & { aviso?: { negocio: string; vars: import("./aviso-dinero").VarsNegocio } }> {
  if (!UUID.test(userId) || !NUM_REPARTO.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  return tx(async (c) => {
    const o = (await c.query<{ id: string; negocio: string; rep: string; alc: boolean; stage: string | null }>(
      `select o.id::text, o.business_id as negocio, d.display_name as rep, o.alcohol as alc, o.stage from operations o join delivery_drivers d on d.id = o.driver_id and d.business_id = o.business_id
        where o.number = $2 and d.user_id = $1::uuid and d.status = 'active' and d.kind = 'fixed' and o.status = 'confirmed' and ${repartoSql("o")} for update of o`, [userId, numero])).rows[0];
    if (!o) return no("Este pedido ya no es tuyo.", "This order is no longer yours.");
    if (!o.alc) return no("Este pedido no lleva alcohol.", "This order has no alcohol.");
    const k = (await c.query<{ id: string; result: ResultadoId }>(`select id::text, result from alcohol_vuelta_de($1::bigint, $2::uuid)`, [o.id, userId])).rows[0];
    if (!k) return no("Primero revisa la identificación y anota qué pasó.", "First check the ID and record what happened.");
    if (motivo && motivo !== k.result) return no("Lo que elegiste no es lo que anotaste en la revisión. Revisa otra vez.", "What you chose is not what you recorded in the check. Check again.");
    const ya = await c.query(`select 1 from operation_events where operation_id = $1::bigint and kind = 'alc_vuelta'`, [o.id]);
    if (ya.rowCount) return { ok: true as const };
    const m = RESULTADOS_ID[k.result];
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'alc_vuelta', 'member', $2, $3::jsonb)`,
      [o.id, userId, JSON.stringify({ es: `No se entregó el alcohol: ${corto(m.es)}. Vuelve a la tienda`, en: `Alcohol not handed over: ${corto(m.en)}. Going back to the store` })]);
    return { ok: true as const, aviso: { negocio: o.negocio, vars: { repartidor: o.rep, num: numero, motivo: { es: corto(m.es).toLowerCase(), en: corto(m.en).toLowerCase() } } } };
  });
}
/* «Tiene menos de 21 años. No entregues el alcohol.» → «Tiene menos de 21 años». */
const corto = (s: string) => s.split(/\.\s/)[0]!.replace(/\.$/, "");

/* ── «Volvió a la tienda» / «Se queda en la tienda» (panel del negocio) → cerrado como devuelto ──
   Lo confirma una persona del EQUIPO DEL NEGOCIO con «Hoy y pedidos» (dueña, o miembro activo con la parte 'ord'); nadie más (ni el cliente, ni otro
   negocio). A domicilio, solo después de que SU repartidor avisó que vuelve (alc_vuelta: la más estricta; el negocio no cierra una vuelta que el repartidor
   no declaró), salvo que ya no tenga quien lo avise: el repartidor ya no está asignado o activo, o la revisión que no pasó tiene más de
   alcohol_vuelta_espera_min minutos (un pedido no se queda atascado). En el mostrador (pickup), con el «no» de la revisión del equipo: el alcohol se queda
   en la tienda y lo demás se entrega y se cobra. */
export async function volvioALaTienda(negocio: string, numero: string, actorId: string, alGuardar?: AlGuardar, soloMirar = false): Promise<ResE & { devuelto?: number }> {
  if (typeof negocio !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(negocio) || !NUM_REPARTO.test(numero) || !UUID.test(actorId)) return no("Ese pedido no existe.", "That order does not exist.");
  const o = (await db().query<{ id: string; mode: string | null; drv: boolean; cli: string; puede: boolean; vuelta: boolean; k: string | null; vieja: boolean }>(
    `select o.id::text, o.mode, o.user_id::text as cli,
            exists (select 1 from delivery_drivers d where d.id = o.driver_id and d.business_id = o.business_id and d.status = 'active' and d.kind = 'fixed') as drv,
            equipo_hoy_puede(o.business_id, $3::uuid, array['ord']) as puede,
            exists (select 1 from operation_events e where e.operation_id = o.id and e.kind = 'alc_vuelta') as vuelta,
            (select v.id::text from alcohol_vuelta_de(o.id, null) v) as k,
            coalesce((select v.checked_at < now() - make_interval(mins => cfg_int('alcohol_vuelta_espera_min')) from alcohol_vuelta_de(o.id, null) v), false) as vieja
       from operations o where o.business_id = $1 and o.number = $2 and o.alcohol and o.kind in ('order', 'market_order')`, [negocio, numero, actorId])).rows[0];
  if (!o) return no("Ese pedido no existe.", "That order does not exist.");
  if (!o.puede || o.cli === actorId) return no("Solo el equipo del negocio con acceso a los pedidos confirma la vuelta.", "Only the business team with access to orders confirms the return.");
  if (!o.k) return no("Este pedido no tiene una revisión de identificación que no pasó: no vuelve a la tienda.", "This order has no failed ID check: it does not go back to the store.");
  if (o.mode === "delivery" && o.drv && !o.vuelta && !o.vieja) return no("Todavía no vuelve: el repartidor no ha avisado que lo trae de vuelta.", "Not back yet: the driver has not said they are bringing it back.");
  // 9al-13 · soloMirar: la MISMA regla, sin cerrar nada (el panel la pregunta para mostrar el botón; quien decide sigue siendo este camino).
  if (soloMirar) return { ok: true };
  const r = await devueltoSinId(o.id, o.k, actorId, alGuardar);
  return r.ok ? { ok: true, devuelto: r.devuelto } : r;
}

/* 9al-13 · Lo que el panel muestra de la vuelta de un pedido con alcohol activo con una revisión que no pasó (null si no la hay): si el botón sale (la misma
   regla de volvioALaTienda, preguntada con soloMirar) y, si no, por qué todavía no (el aviso del repartidor o los minutos de alcohol_vuelta_espera_min). */
export type EstadoVuelta = { puede: boolean; modo: "delivery" | "pickup"; avisada: boolean; motivo: Bi | null; esperaMin: number; desde: string | null };
export async function estadoVuelta(negocio: string, numero: string, actorId: string): Promise<EstadoVuelta | null> {
  if (typeof negocio !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(negocio) || !NUM_REPARTO.test(numero) || !UUID.test(actorId)) return null;
  // 9al-13 (revisión B4) · Solo para quien confirma la vuelta (el equipo del negocio con «Hoy y pedidos»): a nadie más le dice nada, quien sea que la llame.
  const x = (await db().query<{ modo: string | null; avisada: boolean; espera: number; desde: string | null; puede: boolean }>(
    `select o.mode as modo, o.user_id <> $3::uuid and equipo_hoy_puede(o.business_id, $3::uuid, array['ord']) as puede, exists (select 1 from operation_events e where e.operation_id = o.id and e.kind = 'alc_vuelta') as avisada,
            cfg_int('alcohol_vuelta_espera_min') as espera, to_char(v.checked_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde
       from operations o join lateral alcohol_vuelta_de(o.id, null) v on true
      where o.business_id = $1 and o.number = $2 and o.alcohol and o.status = 'confirmed' and o.kind in ('order', 'market_order')`, [negocio, numero, actorId])).rows[0];
  if (!x || !x.puede) return null;
  const r = await volvioALaTienda(negocio, numero, actorId, undefined, true);
  return { puede: r.ok, modo: x.modo === "delivery" ? "delivery" : "pickup", avisada: x.avisada, motivo: r.ok ? null : r.msg, esperaMin: x.espera, desde: x.desde };
}

/* Cerrar como devuelto un pedido con alcohol que no se entregó por la identificación (checkId: el «no» de la revisión). Idempotente: un pedido ya cerrado
   no se vuelve a cerrar; el dinero va con su llave (alc-vuelta-<pedido>) y, si falla, lo termina el barrido. Las líneas NO cambian de estado (0442 vuelve
   a decidir la venta si cambian): solo se marca returned_at en las de alcohol. Sin líneas de alcohol, no cierra. */
export async function devueltoSinId(opId: string, checkId: string, actorId: string | null, alGuardar?: AlGuardar): Promise<ResE & { devuelto: number; cerro: boolean }> {
  if (!ID.test(opId) || !ID.test(checkId) || (actorId !== null && !UUID.test(actorId))) return { ...no("Ese pedido no existe.", "That order does not exist."), devuelto: 0, cerro: false };
  const r = await tx(async (c) => {
    const o = (await c.query<{ id: string; num: string; kind: string; status: string; detail: string | null; alc: boolean }>(
      `select o.id::text, o.number as num, o.kind, o.status, o.status_detail as detail, o.alcohol as alc from operations o where o.id = $1::bigint and o.kind in ('order', 'market_order') for update`, [opId])).rows[0];
    if (!o || !o.alc) return no("Ese pedido no existe.", "That order does not exist.");
    if (o.status === "done" && o.detail === "devuelto") return { ok: true as const, cerro: false, kind: o.kind, num: o.num };
    if (o.status !== "confirmed") return no("Este pedido ya no está activo.", "This order is no longer active.");
    const k = (await c.query<{ ok: boolean }>(`select exists (select 1 from alcohol_vuelta_de($1::bigint, null) v where v.id = $2::bigint) as ok`, [o.id, checkId])).rows[0];
    if (!k?.ok) return no("Este pedido no tiene una revisión de identificación que no pasó: no vuelve a la tienda.", "This order has no failed ID check: it does not go back to the store.");
    const L = await c.query(`select 1 from operation_lines l left join items i on i.id = l.item_id
                               where l.operation_id = $1::bigint and l.returned_at is null and l.status = 'ok' and coalesce(l.alcohol_class, i.alcohol_class) is not null`, [o.id]);
    if (!L.rowCount) return no("Este pedido no tiene alcohol que devolver.", "This order has no alcohol to return.");
    // Las líneas de alcohol vuelven cerradas al estante: solo returned_at (su estado no cambia: lo que se cobró se cobra y el alcohol vuelve por devolución).
    await c.query(`update operation_lines l set returned_at = now()
                    from operation_lines x left join items i on i.id = x.item_id
                   where l.id = x.id and l.operation_id = $1::bigint and l.returned_at is null and l.status = 'ok' and coalesce(x.alcohol_class, i.alcohol_class) is not null`, [o.id]);
    await c.query(`update operations set status = 'done', status_detail = 'devuelto', done_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'alc_devuelto', $2, $3, $4::jsonb)`,
      [o.id, actorId ? "member" : "system", actorId, JSON.stringify({ es: "El alcohol volvió a la tienda: no se le cobra al cliente; lo demás se cobra", en: "The alcohol is back at the store: the customer is not charged for it; the rest is charged" })]);
    if (alGuardar) await alGuardar(c);
    return { ok: true as const, cerro: true, kind: o.kind, num: o.num };
  });
  if (!r.ok) return { ...r, devuelto: 0, cerro: false };
  const devuelto = await dineroDeLaVuelta(opId);
  if (r.cerro) {
    const { avisarNegocio } = await import("./avisos");
    const x = (await db().query<{ biz: string; cliente: string | null }>(
      `select b.id as biz, u.first_name as cliente from operations o join businesses b on b.id = o.business_id join users u on u.id = o.user_id where o.id = $1::bigint`, [opId])).rows[0];
    if (x) {
      // El aviso al cliente sale por la forma de pago y lo que TOCA devolver (alcoholDevuelto), no por lo que salió de la pasarela en este momento.
      await avisarVuelta(opId, null);
      await avisarNegocio(x.biz, "biz_alc_devuelto", { cliente: x.cliente ?? { es: "Un cliente", en: "A customer" }, num: r.num }, { href: `/panel/${x.biz}/hoy?det=${detPanel(r.num)}`, ref: ["order", r.num] }).catch(() => undefined);
    }
  }
  return { ok: true, devuelto, cerro: r.cerro };
}

/* El aviso al cliente de la vuelta. Con tarjeta y algo que devolver: «te devolvemos el alcohol (monto)», con lo que toca devolver; en efectivo o sin nada
   que devolver: «ese alcohol no se te cobra». A domicilio «volvió a la tienda»; en el mostrador «se quedó en la tienda». El barrido, cuando termina una
   devolución que no salió al cerrar, avisa otra vez con lo que de verdad volvió (hecho). */
async function avisarVuelta(opId: string, hecho: number | null): Promise<void> {
  const x = (await db().query<{ uid: string; num: string; negocio: string; pay: string | null; mode: string | null }>(
    `select o.user_id::text as uid, o.number as num, b.name as negocio, o.pay_mode as pay, o.mode from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint`, [opId])).rows[0];
  if (!x) return;
  const { avisar } = await import("./avisos");
  const donde: Bi = x.mode === "delivery" ? { es: "el alcohol volvió a la tienda", en: "the alcohol went back to the store" } : { es: "el alcohol se quedó en la tienda", en: "the alcohol stayed at the store" };
  const toca = hecho ?? (x.pay === "app" ? await alcoholDevuelto(opId) : 0);
  // S-98 · Con una disputa no se promete el dinero: se dice que lo está viendo el banco, o que ya lo devolvió.
  if (toca > 0 && hecho === null) {
    const b = (await qAcceso<{ disputa: boolean; banco: number }>({ sistema: "alcohol-vuelta" }, `select coalesce(bool_or(cobro_en_disputa(p.id)), false) as disputa, coalesce(sum(cobro_al_banco(p.id)), 0)::int as banco
         from payments p where p.operation_id = $1::bigint and p.kind in ('full', 'extra')`, [opId])).rows[0]!;
    if (b.disputa || b.banco > 0) {
      const { dineroAlCancelar } = await import("./devolucion-cancelar");
      const dinero: Bi = dineroAlCancelar(b.disputa ? { e: "disputada", monto: toca } : { e: "banco", monto: b.banco });
      return void await avisar(x.uid, "alc_devuelto_banco", { negocio: x.negocio, num: x.num, donde, dinero }, { href: hrefCliente(x.num), ref: ["order", x.num] }).catch(() => undefined);
    }
  }
  const unaVez = `alc_devuelto:${hecho === null ? "cierre" : "dinero"}:${opId}`; // dos barridos a la vez no lo dicen dos veces
  await (toca > 0
    ? avisar(x.uid, "alc_devuelto", { negocio: x.negocio, num: x.num, donde, monto: money(toca) }, { href: hrefCliente(x.num), ref: ["order", x.num], unaVez })
    : avisar(x.uid, "alc_devuelto_sin_cobro", { negocio: x.negocio, num: x.num, donde }, { href: hrefCliente(x.num), ref: ["order", x.num], unaVez })).catch(() => undefined);
}

/* La cuenta de lo que vuelve por el alcohol, al centavo: lo que se cobró por él, entero. El cupón nunca toca el alcohol (lib/pedir.ts: su base y su descuento son de lo
   demás), así que aquí NO entra ningún descuento. Su impuesto, como se cobró: en comida, la suma de sus líneas redondeada una vez (impuestoDeGrupo); en el mercado, cada
   línea redondeada (porLinea). Menos el cargo por reponer (alcohol_reposicion_cents); nunca negativa. Una línea sin tasa no se calcula: error, nunca 0.
   Pura (la miden pruebas/e2e/alc9al6.cjs e impuesto-cobro.cjs). */
export function cuentaDeLaVuelta(L: { total: number; tax: number }[], reposicion: number, porLinea = false): number {
  if (!L.length) return 0;
  const base = L.reduce((a, x) => a + x.total, 0), G = L.map((x) => ({ c: x.total, pct: x.tax }));
  const imp = porLinea ? G.reduce<number | null>((a, x) => { const i = impuestoDeGrupo([x]); return a === null || i === null ? null : a + i; }, 0) : impuestoDeGrupo(G);
  if (imp === null) throw new Error("alcohol: una línea devuelta sin tasa");
  return Math.max(0, base + imp - Math.max(0, reposicion));
}

/* Lo que vuelve al cliente por el alcohol devuelto, en centavos (solo las líneas de alcohol marcadas como devueltas). */
export async function alcoholDevuelto(opId: string, c: Pick<PoolClient, "query"> = db()): Promise<number> {
  const L = (await c.query<{ total: number; tax: number; merc: boolean; rep: number }>(
    `select l.line_total_cents as total, tasa_de_linea(l)::float8 as tax, o.kind = 'market_order' as merc, cfg_int('alcohol_reposicion_cents') as rep
       from operation_lines l join operations o on o.id = l.operation_id left join items i on i.id = l.item_id
      where l.operation_id = $1::bigint and l.returned_at is not null and coalesce(l.alcohol_class, i.alcohol_class) is not null`, [opId])).rows;
  return L.length ? cuentaDeLaVuelta(L, L[0]!.rep, L[0]!.merc) : 0;
}

/* El dinero de la vuelta (idempotente; lo que de verdad vuelve al cliente, en centavos). Solo un pedido con alcohol CERRADO como devuelto.
   Primero se cobra como si se hubiera entregado (mercado: liquidarMercado cobra lo real —el alcohol incluido— y libera lo demás, también si el cliente
   aprobó un monto mayor; comida: se cobró al aceptar), y después vuelve lo del alcohol de lo cobrado, con su llave (alc-vuelta-<pedido>), nunca más de
   lo cobrado. En efectivo no se cobró el alcohol: nada vuelve. Al terminar deja alc_dinero (el barrido ya no lo busca). */
async function dineroDeLaVuelta(opId: string, tragar = true): Promise<number> {
  const o = (await db().query<{ kind: string; pay: string | null; ok: boolean }>(
    `select kind, pay_mode as pay, (alcohol and status = 'done' and status_detail = 'devuelto') as ok from operations where id = $1::bigint`, [opId])).rows[0];
  if (!o?.ok || o.pay !== "app") return 0;
  const n = await alcoholDevuelto(opId);
  // La vuelta ya quedó cerrada: un fallo de la pasarela no la deshace; lo termina el barrido, que sí lo deja ver (tragar = false).
  const hecho = (p: Promise<number>) => (tragar ? p.catch(() => 0) : p);
  return hecho((async () => {
    const cb = await import("./cobros");
    if (o.kind === "market_order") await (await import("./repartidor")).liquidarVueltaMercado(opId);
    else await cb.cobrarOperacion(opId);
    const t = (await qAcceso<{ held: number; neto: number }>({ sistema: "alcohol-vuelta" }, 
      `select count(*) filter (where p.status = 'held')::int as held,
              -- S-98 · sin lo que ya devolvió el banco
              greatest(0, coalesce(sum(p.amount_cents - p.refunded_cents) filter (where p.status in ('captured', 'partially_refunded')), 0) - coalesce(sum(cobro_al_banco(p.id)) filter (where p.status in ('captured', 'partially_refunded')), 0)
               + coalesce((select sum(r.amount_cents) from refunds r join payments q on q.id = r.payment_id where q.operation_id = $1::bigint and r.idem_key like 'alc-vuelta-' || $1 || '-p%'), 0))::int as neto
         from payments p where p.operation_id = $1::bigint and p.kind in ('full', 'extra')`, [opId])).rows[0]!;
    if (t.held > 0) throw new Error("la vuelta del alcohol: el cobro sigue retenido");
    const m = Math.min(n, t.neto);
    let espera = false;
    if (m > 0) {
      const d = await cb.devolverOperacion({ opId, centavos: m, kinds: ["full", "extra"], por: "policy", actorId: null, motivo: "Alcohol devuelto a la tienda: no se pudo revisar la identificación", idem: `alc-vuelta-${opId}` })
        .catch((e: unknown) => ({ ok: false as const, msg: { es: String((e as Error)?.message ?? e), en: String((e as Error)?.message ?? e) } }));
      // Carrera (el segundo toque y el barrido a la vez): antes de dar error se releen las llaves; si el otro ya la hizo entera, quien perdió no falla.
      // S-98 · En disputa con el banco: queda como deuda, con estas mismas llaves; vuelve sola cuando la cierre, si todavía falta (lib/devolucion-sola.ts).
      if (!d.ok && "disputa" in d && d.disputa) {
        const { seDebe, dicho } = await import("./devolucion-sola"), idem = `alc-vuelta-${opId}`;
        await txAcceso({ sistema: "alcohol-vuelta" }, (c) => seDebe(c, { opId, idem, motivo: { es: "Alcohol devuelto a la tienda", en: "Alcohol returned to the store" }, por: "policy", actorId: null, seQueda: t.neto - m, kinds: ["full", "extra"] }));
        await dicho(idem); // lo dice el aviso de la vuelta (alc_devuelto_banco)
        espera = true;
      } else if (!d.ok && !(await yaDevuelto(opId, m))) throw new Error(`la devolución del alcohol no salió: ${d.msg.es}`);
    }
    await db().query(`insert into operation_events (operation_id, kind, actor, note) select $1::bigint, 'alc_dinero', 'system', $2::jsonb
                       where not exists (select 1 from operation_events e where e.operation_id = $1::bigint and e.kind = 'alc_dinero')`,
      [opId, JSON.stringify(espera ? { es: `Alcohol devuelto: ${money(m)} esperan a que el banco cierre la disputa del cobro`, en: `Alcohol returned: ${money(m)} wait for the bank to close the dispute on the charge` } : { es: `Alcohol devuelto: vuelven ${money(m)} al cliente`, en: `Alcohol returned: ${money(m)} back to the customer` })]);
    return espera ? 0 : m;
  })());
}

/* Lo que ya salió (o va en camino) con la llave de la vuelta cubre lo que toca: otro proceso la hizo. */
async function yaDevuelto(opId: string, m: number): Promise<boolean> {
  const n = (await qAcceso<{ n: number }>({ sistema: "alcohol-vuelta" }, 
    `select coalesce(sum(r.amount_cents), 0)::int as n from refunds r join payments p on p.id = r.payment_id
      where p.operation_id = $1::bigint and r.idem_key like 'alc-vuelta-' || $1 || '-p%' and r.status in ('pending', 'done')`, [opId])).rows[0]!.n;
  return n >= m;
}

/* Barrido: la vuelta cerrada (con tarjeta) cuyo dinero no terminó (el proceso cayó después de cerrar, o la pasarela falló): la que no tiene alc_dinero.
   Se reintenta 7 días; la que sigue sin terminar después no se suelta en silencio: abre su alerta de dinero (refund_stuck, sujeto alc-vuelta:<pedido>,
   una por pedido) y la sigue el equipo; las ya alertadas van al final (las nuevas siempre entran en el tope de 100). Las llaves y liquidarMercado no
   repiten nada. Si la devolución sale ahora (no salió al cerrar), el cliente recibe su aviso con lo que volvió. */
export async function barrerVueltasAlcohol(): Promise<number> {
  const P = (await db().query<{ id: string; num: string; biz: string; city: string; viejo: boolean; n: number }>(
    `select o.id::text, o.number as num, o.business_id as biz, o.city_id as city, o.done_at <= now() - interval '7 days' as viejo, o.total_cents as n from operations o
      where o.alcohol and o.status = 'done' and o.status_detail = 'devuelto' and o.kind in ('order', 'market_order') and o.pay_mode = 'app'
        and o.done_at > now() - interval '60 days'
        and exists (select 1 from operation_lines l where l.operation_id = o.id and l.returned_at is not null)
        and not exists (select 1 from operation_events e where e.operation_id = o.id and e.kind = 'alc_dinero')
      order by exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'alc-vuelta:' || o.id), o.done_at limit 100`)).rows;
  const B = new (await import("./barrido-uno")).Fallos("alcoholVueltas");
  await B.cada(P, (p) => p.id, async (p) => {
    if (!p.viejo) {
      const m = await dineroDeLaVuelta(p.id, false);
      if (m > 0) await avisarVuelta(p.id, m); // S-98 · en disputa vuelve 0: ya se lo dijo el aviso del cierre
      return;
    }
    await (await import("./dinero-alertas")).alertar("refund_stuck", `alc-vuelta:${p.id}`, { monto: p.n, negocio: p.biz, ciudad: p.city,
      detalle: { es: `El alcohol del pedido ${p.num} volvió a la tienda hace más de 7 días y su dinero no terminó (cobro o devolución): revísalo a mano.`,
                 en: `The alcohol of order ${p.num} went back to the store over 7 days ago and its money did not finish (charge or refund): check it by hand.` } });
  });
  B.fin();
  return P.length;
}
