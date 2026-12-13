import "server-only";
import type { PoolClient } from "pg";
import { txAcceso } from "./acceso-db";
import { RESULTADOS_ID, type ResultadoId } from "./alcohol-id";
import { db, tx, type AlGuardar } from "./db";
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
     tienda» (volvioALaTienda) y se cierra como devuelto (devueltoSinId): el alcohol se devuelve al cliente (menos alcohol_reposicion_cents, $0 de
     fábrica), lo demás se cobra (comida, entrega, servicio, propina; F2). Mercado: las líneas de alcohol no se cobran (liquidarMercado cobra lo real);
     comida: se devuelve lo del alcohol de lo ya cobrado (devolverOperacion, con su llave: una sola vez). Si el proceso cae después de cerrar, el barrido
     (barrerVueltasAlcohol) termina el dinero una vez. */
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
  if (/no existe/.test(m)) return { es: "Esa constancia no existe.", en: "That certificate does not exist." };
  return { es: "No pudimos guardar la constancia. Inténtalo otra vez.", en: "We could not save the certificate. Try again." };
}
/* El negocio sube la constancia RAMP de un repartidor de su equipo (el archivo ya está en privado/ramp/ por la subida privada). */
export async function subirRamp(userId: string, driverId: string, llave: string, vence: string, alGuardar?: AlGuardar<{ id: string }>): Promise<ResE & { id?: string }> {
  if (!UUID.test(userId) || !ID.test(driverId)) return no("Ese repartidor no existe.", "That driver does not exist.");
  if (!RAMP_LLAVE.test(llave)) return no("Sube la constancia otra vez (foto o PDF).", "Upload the certificate again (photo or PDF).");
  if (!DIA.test(vence) || Number.isNaN(Date.parse(`${vence}T12:00:00Z`))) return no("Escribe la fecha de vencimiento de la constancia.", "Enter the certificate's expiration date.");
  try {
    return await txAcceso({ usuario: userId }, async (c) => {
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
export async function volverConAlcohol(userId: string, numero: string, motivo?: ResultadoId): Promise<ResE & { aviso?: { negocio: string; vars: Record<string, string | Bi> } }> {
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

/* ── «Volvió a la tienda» (panel del negocio) → cerrado como devuelto ── */
export async function volvioALaTienda(negocio: string, numero: string, actorId: string, alGuardar?: AlGuardar): Promise<ResE & { devuelto?: number }> {
  if (!NUM_REPARTO.test(numero) || !UUID.test(actorId)) return no("Ese pedido no existe.", "That order does not exist.");
  const o = (await db().query<{ id: string; k: string | null }>(
    `select o.id::text, (select v.id::text from alcohol_vuelta_de(o.id, null) v) as k
       from operations o where o.business_id = $1 and o.number = $2 and o.alcohol and ${repartoSql("o")}`, [negocio, numero])).rows[0];
  if (!o) return no("Ese pedido no existe.", "That order does not exist.");
  if (!o.k) return no("Este pedido no tiene una revisión de identificación que no pasó: no vuelve a la tienda.", "This order has no failed ID check: it does not go back to the store.");
  const r = await devueltoSinId(o.id, o.k, actorId, alGuardar);
  return r.ok ? { ok: true, devuelto: r.devuelto } : r;
}

/* Cerrar como devuelto un pedido con alcohol que no se entregó por la identificación (checkId: el «no» de la revisión). Idempotente: un pedido ya cerrado
   no se vuelve a cerrar; el dinero va con su llave (alc-vuelta-<pedido>) y, si falla, lo termina el barrido. */
export async function devueltoSinId(opId: string, checkId: string, actorId: string | null, alGuardar?: AlGuardar): Promise<ResE & { devuelto: number; cerro: boolean }> {
  if (!ID.test(opId) || !ID.test(checkId) || (actorId !== null && !UUID.test(actorId))) return { ...no("Ese pedido no existe.", "That order does not exist."), devuelto: 0, cerro: false };
  const r = await tx(async (c) => {
    const o = (await c.query<{ id: string; num: string; kind: string; status: string; detail: string | null; alc: boolean }>(
      `select o.id::text, o.number as num, o.kind, o.status, o.status_detail as detail, o.alcohol as alc from operations o where o.id = $1::bigint and ${repartoSql("o")} for update`, [opId])).rows[0];
    if (!o || !o.alc) return no("Ese pedido no existe.", "That order does not exist.");
    if (o.status === "done" && o.detail === "devuelto") return { ok: true as const, cerro: false, kind: o.kind, num: o.num };
    if (o.status !== "confirmed") return no("Este pedido ya no está activo.", "This order is no longer active.");
    const k = (await c.query<{ ok: boolean }>(`select exists (select 1 from alcohol_vuelta_de($1::bigint, null) v where v.id = $2::bigint) as ok`, [o.id, checkId])).rows[0];
    if (!k?.ok) return no("Este pedido no tiene una revisión de identificación que no pasó: no vuelve a la tienda.", "This order has no failed ID check: it does not go back to the store.");
    // Las líneas de alcohol vuelven cerradas al estante. En el mercado no se cobran (lo real lo cuenta la base: final_cents = 0 de una línea quitada).
    await c.query(`update operation_lines l set returned_at = now(), status = case when $2 then 'removed' else l.status end
                    from operation_lines x left join items i on i.id = x.item_id
                   where l.id = x.id and l.operation_id = $1::bigint and l.returned_at is null and l.status = 'ok' and coalesce(x.alcohol_class, i.alcohol_class) is not null`, [o.id, o.kind === "market_order"]);
    await c.query(`update operations set status = 'done', status_detail = 'devuelto', done_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'alc_devuelto', $2, $3, $4::jsonb)`,
      [o.id, actorId ? "member" : "system", actorId, JSON.stringify({ es: "Volvió a la tienda: el alcohol se devuelve al cliente, lo demás se cobra", en: "Back at the store: the alcohol is refunded, the rest is charged" })]);
    if (alGuardar) await alGuardar(c);
    return { ok: true as const, cerro: true, kind: o.kind, num: o.num };
  });
  if (!r.ok) return { ...r, devuelto: 0, cerro: false };
  const devuelto = await dineroDeLaVuelta(opId);
  if (r.cerro) {
    const { avisar, avisarNegocio } = await import("./avisos");
    const x = (await db().query<{ uid: string; biz: string; negocio: string; cliente: string | null }>(
      `select o.user_id::text as uid, b.id as biz, b.name as negocio, u.first_name as cliente from operations o join businesses b on b.id = o.business_id join users u on u.id = o.user_id where o.id = $1::bigint`, [opId])).rows[0];
    if (x) {
      await avisar(x.uid, "alc_devuelto", { negocio: x.negocio, num: r.num, monto: money(devuelto) }, { href: hrefCliente(r.num), ref: ["order", r.num] }).catch(() => undefined);
      await avisarNegocio(x.biz, "biz_alc_devuelto", { cliente: x.cliente ?? "", num: r.num }, { href: `/panel/${x.biz}/hoy?det=${detPanel(r.num)}`, ref: ["order", r.num] }).catch(() => undefined);
    }
  }
  return { ok: true, devuelto, cerro: r.cerro };
}

/* Lo que vuelve al cliente por el alcohol devuelto, en centavos: cada línea de alcohol con su impuesto (redondeo por línea, como el recibo), menos el
   cargo por reponer (alcohol_reposicion_cents, $0 de fábrica). Lo calcula la base con lo que se pidió. */
export async function alcoholDevuelto(opId: string): Promise<number> {
  return (await db().query<{ n: number }>(
    `select greatest(0, coalesce(sum(l.line_total_cents + round(l.line_total_cents * l.tax_pct / 100)), 0) - case when count(*) > 0 then cfg_int('alcohol_reposicion_cents') else 0 end)::int as n
       from operation_lines l left join items i on i.id = l.item_id
      where l.operation_id = $1::bigint and l.returned_at is not null and coalesce(l.alcohol_class, i.alcohol_class) is not null`, [opId])).rows[0]?.n ?? 0;
}

/* El dinero de la vuelta (idempotente). Mercado: se cobra lo real (sin el alcohol) y se libera el resto. Comida con tarjeta: se devuelve lo del alcohol de
   lo cobrado, con su llave. En efectivo no se cobró nada con tarjeta: nada que devolver. Devuelve lo que vuelve al cliente por el alcohol. */
async function dineroDeLaVuelta(opId: string, tragar = true): Promise<number> {
  const o = (await db().query<{ kind: string; pay: string | null }>(`select kind, pay_mode as pay from operations where id = $1::bigint`, [opId])).rows[0];
  if (!o) return 0;
  const n = await alcoholDevuelto(opId);
  // En la vuelta, un fallo de la pasarela no deshace el cierre (ya quedó): lo termina el barrido, que sí lo deja ver (tragar = false).
  const hecho = (p: Promise<unknown>) => (tragar ? p.catch(() => undefined) : p);
  if (o.kind === "market_order") { await hecho((await import("./repartidor")).liquidarVueltaMercado(opId)); return n; }
  if (o.pay !== "app" || n <= 0) return n;
  // Comida con tarjeta: se cobró al aceptar (cobrarOperacion solo repara uno que quedó retenido); de lo cobrado vuelve lo del alcohol, con su llave.
  const cb = await import("./cobros");
  await hecho((async () => {
    await cb.cobrarOperacion(opId);
    const d = await cb.devolverOperacion({ opId, centavos: n, kinds: ["full"], por: "policy", actorId: null, motivo: "Alcohol devuelto a la tienda: no se pudo revisar la identificación", idem: `alc-vuelta-${opId}` });
    if (!d.ok) throw new Error(`la devolución del alcohol no salió: ${d.msg.es}`);
  })());
  return n;
}

/* Barrido: la vuelta cerrada cuyo dinero no terminó (el proceso cayó después de cerrar, o la pasarela falló): mercado con lo retenido sin cobrar, comida
   con tarjeta sin su devolución. Cada una una vez (las llaves y liquidarMercado no repiten). */
export async function barrerVueltasAlcohol(): Promise<number> {
  const P = (await db().query<{ id: string }>(
    `select o.id::text from operations o
      where o.alcohol and o.status = 'done' and o.status_detail = 'devuelto' and o.done_at > now() - interval '7 days' and ${repartoSql("o")}
        and exists (select 1 from operation_lines l where l.operation_id = o.id and l.returned_at is not null)
        and ((o.kind = 'market_order' and exists (select 1 from payments p where p.operation_id = o.id and p.kind in ('full', 'extra') and p.status = 'held'))
          or (o.kind = 'order' and o.pay_mode = 'app' and not exists (select 1 from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.idem_key like 'alc-vuelta-' || o.id || '-p%')))
      order by o.done_at limit 100`)).rows;
  const B = new (await import("./barrido-uno")).Fallos("alcoholVueltas");
  await B.cada(P, (p) => p.id, (p) => dineroDeLaVuelta(p.id, false));
  B.fin();
  return P.length;
}
