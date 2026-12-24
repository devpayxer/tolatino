import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { db } from "./db";
import { CLAVE_LICENCIA_ALCOHOL, esTipoLicenciaAlcohol, type EstadoLicenciaAlcohol, type EventoLicenciaAlcohol, type TipoLicenciaAlcohol } from "./alcohol-comun";

/* 9al-1 (decisión BQ; plan docs/diseno/plan/alcohol.md §3.1 y §4.1) · La LICENCIA de licor del negocio: enviarla, renovarla, verificarla contra el registro
   público del PLCB, rechazarla, revocarla y su estado. La regla que importa vive en la base y se pregunta aquí:
   · alcohol_licencia_vigente(negocio, momento) (0438) decide si hay licencia para vender, COMPARANDO FECHAS en cada consulta (vence a la medianoche de la
     ciudad). No depende del barrido ni del derivado business_stats_cache.alcohol_ok (ese solo pinta).
   · La base pone el negocio y la ciudad, exige que la licencia sea del negocio (no de una persona del equipo), que la verifique una persona del equipo
     activa que no sea dueña ni equipo del negocio, y que lo verificado no cambie sin verificarlo otra vez (alcohol_licenses_antes). Aquí se repite antes
     para dar el mensaje; la base es la que no deja pasar.
   · La renovación va aparte (renew_*): el negocio sigue vendiendo con la fecha vieja hasta que el equipo verifique la nueva (como DoorDash y Fresha, que
     no apagan al negocio mientras revisan un papel renovado).
   Quien llama (la acción del panel o del Super Admin) ya comprobó la sesión y el permiso; aquí no se lee la sesión. Cada escritura deja su evento
   (alcohol_license_events, solo inserción) y su renglón de auditoría en la MISMA transacción. Sin la fecha de nacimiento ni datos de ninguna persona. */
type Q = Pick<PoolClient, "query">;
type Bi = { es: string; en: string };
export type ResLic = { ok: true; licencia: string } | { ok: false; msg: Bi };
const no = (es: string, en: string): ResLic => ({ ok: false, msg: { es, en } });
const FECHA = /^\d{4}-\d{2}-\d{2}$/, NUMERO = /^[A-Za-z0-9 #./-]{1,40}$/, LID = /^[0-9]{3,10}$/, DOC = /^privado\/docs\/[0-9a-f-]{36}\.(jpg|pdf)$/;
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fechaValida = (s: unknown): s is string => typeof s === "string" && FECHA.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s;
const motivoOk = (m: unknown) => (typeof m === "string" && m.trim().length >= 3 && m.trim().length <= 300 ? m.trim() : null);

/* ── LA pregunta ── el id de la licencia vigente del negocio en ese momento, o null. */
export async function licenciaAlcoholVigente(c: Q, negocio: string, en?: Date): Promise<string | null> {
  return (await c.query<{ id: string | null }>(`select alcohol_licencia_vigente($1, coalesce($2::timestamptz, now()))::text as id`, [negocio, en ? en.toISOString() : null])).rows[0]?.id ?? null;
}

/* ── La licencia de licor del negocio y su estado ── la viva (no retirada), con lo que añade alcohol_licenses. */
export type LicenciaAlcohol = {
  licencia: string; kind: string; status: string; numero: string | null; tipo: TipoLicenciaAlcohol; lid: string | null; vence: string; dias: number;
  vino: boolean; rtd: boolean; domingo: boolean; transportista: boolean; transportistaVence: string | null;
  verificada: string | null; renovacion: { vence: string; enviada: string } | null; vigente: boolean; estado: EstadoLicenciaAlcohol;
};
const SELECT_LIC = `select l.id::text as licencia, l.kind, l.status, l.number as numero, al.type_key as tipo, al.lid, al.expires_on::text as vence,
                           (al.expires_on - fecha_en_ciudad(al.city_id, now()))::int as dias, al.permiso_vino as vino, al.permiso_rtd as rtd,
                           al.permiso_domingo as domingo, al.transportista, al.transportista_expires_on::text as "transportistaVence", al.verified_at as verificada,
                           al.renew_expires_on::text as rv, al.renew_sent_at as rs, alcohol_licencia_vigente(l.business_id) = l.id as vigente
                      from licenses l join license_kinds k on k.key = l.kind and k.alcohol join alcohol_licenses al on al.license_id = l.id`;
type Crudo = Omit<LicenciaAlcohol, "renovacion" | "estado"> & { rv: string | null; rs: string | null };
/* El estado con la misma regla que la base: vende en verificada y por_vencer (30 días o menos); vencida por fecha aunque nadie la haya marcado. */
export function estadoDe(x: { status: string; verificada: string | null; dias: number; vigente: boolean }): EstadoLicenciaAlcohol {
  if (x.vigente) return x.dias <= 30 ? "por_vencer" : "verificada";
  if (x.status === "expired" || (x.status === "valid" && x.dias < 0)) return "vencida";
  if (x.status === "not_found" || x.status === "revoked") return "no_vale";
  return "revision";
}
const armar = (r: Crudo): LicenciaAlcohol => {
  const { rv, rs, ...x } = r;
  return { ...x, renovacion: rv && rs ? { vence: rv, enviada: rs } : null, estado: estadoDe(x) };
};
export async function licenciaAlcoholDe(c: Q, negocio: string): Promise<LicenciaAlcohol | null> {
  const r = (await c.query<Crudo>(`${SELECT_LIC} where l.business_id = $1 and l.member_id is null and l.status <> 'withdrawn' order by l.created_at desc limit 1`, [negocio])).rows[0];
  return r ? armar(r) : null;
}
/* Para el panel: el estado y, si no hay licencia, «sin». */
export async function estadoLicenciaAlcohol(negocio: string): Promise<{ estado: EstadoLicenciaAlcohol; licencia: LicenciaAlcohol | null }> {
  const l = await licenciaAlcoholDe(db(), negocio);
  return { estado: l ? l.estado : "sin", licencia: l };
}

/* La historia de una licencia (más nueva primero), por cursor: «antes» es el id del último evento de la página anterior. */
export type EventoLic = { id: string; kind: EventoLicenciaAlcohol; actor: "negocio" | "equipo" | "sistema"; motivo: string | null; vence: string | null; dias: number | null; at: string };
export async function historialLicenciaAlcohol(c: Q, licencia: string, o: { antes?: string | null; limite?: number } = {}): Promise<EventoLic[]> {
  if (!ID.test(licencia) || (o.antes != null && !ID.test(o.antes))) return [];
  const n = Math.min(Math.max(o.limite ?? 20, 1), 50);
  return (await c.query<EventoLic>(
    `select e.id::text, e.kind, e.actor, e.reason as motivo, e.expires_on::text as vence, e.dias, e.at from alcohol_license_events e
      where e.license_id = $1::bigint and ($2::bigint is null or e.id < $2::bigint) order by e.id desc limit $3`, [licencia, o.antes ?? null, n])).rows;
}

async function evento(c: Q, licencia: string, kind: EventoLicenciaAlcohol, actor: "negocio" | "equipo", actorId: string, motivo: string | null, snapshot: Record<string, unknown>) {
  await c.query(`insert into alcohol_license_events (license_id, business_id, city_id, kind, actor, actor_id, reason, snapshot)
                 select l.id, l.business_id, l.city_id, $2, $3, $4::uuid, $5, $6::jsonb from licenses l where l.id = $1::bigint`,
    [licencia, kind, actor, actorId, motivo, JSON.stringify(snapshot)]);
}
/* El caso de la cola «Licencias» queda decidido (como en Tus licencias del Super Admin). */
async function cerrarCaso(c: Q, licencia: string, decision: string, motivo: string, staff: string) {
  await c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4::uuid, decided_at = now() where queue = 'lic' and subject_id = $1 and status = 'open'`,
    [licencia, decision, motivo, staff]);
}
async function auditar(c: Q, quien: "user" | "staff", actor: string, action: string, negocio: string, ciudad: string, before: unknown, after: unknown, reason: string | null) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ($1, $2, $3, 'business', $4, $5, $6::jsonb, $7::jsonb, $8)`,
    [quien, actor, action, negocio, ciudad, before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after), reason]);
}
/* Lo que dice la base cuando no deja pasar (hint de alcohol_licenses_antes), en palabras. */
function errorDeLaBase(e: unknown): ResLic | null {
  const h = String((e as { hint?: string })?.hint ?? "");
  if (h === "alc_verifica_suyo") return no("Este negocio es tuyo: la licencia la verifica otra persona del equipo.", "This business is yours: another team member verifies the license.");
  if (h === "alc_verifica_equipo") return no("La licencia la verifica una persona del equipo de To'Latino.", "A To'Latino team member verifies the license.");
  if (h === "alc_verifica_ciudad") return no("La licencia la verifica el equipo de la ciudad del negocio.", "The team for the business's city verifies the license.");
  if (h === "alc_vencida") return no("Esa licencia ya venció.", "That license has already expired.");
  if (h === "alc_licencia_persona") return no("La licencia de licor es del negocio, no de una persona del equipo.", "The liquor license belongs to the business, not to a team member.");
  if (h === "alc_verificado") return no("Lo verificado no cambia sin verificarlo otra vez.", "What was verified does not change without verifying it again.");
  if (h.startsWith("alc_")) return no("Esa licencia no se puede guardar así.", "That license can't be saved like that.");
  return null;
}
async function conError(c: PoolClient, f: () => Promise<ResLic>): Promise<ResLic> {
  await c.query("savepoint alc_lic");
  try { const r = await f(); await c.query("release savepoint alc_lic"); return r; }
  catch (e) { await c.query("rollback to savepoint alc_lic"); const r = errorDeLaBase(e); if (r) return r; throw e; }
}

/* ── El negocio la envía ── número de licencia, tipo, LID (opcional), vencimiento y el documento (privado/docs/, nunca una identificación personal).
   Entra «en revisión» con su caso en la cola «Licencias» y NO vende hasta que el equipo la verifica. Si el negocio ya tenía la licencia como sello (sin
   datos de alcohol), se le añaden; si ya tiene una de licor con datos, eso es renovar. */
export async function enviarLicenciaAlcohol(c: PoolClient, x: { negocio: string; usuario: string; tipo: string; numero: string; lid?: string | null; vence: string; doc?: string | null }): Promise<ResLic> {
  const numero = typeof x.numero === "string" ? x.numero.trim() : "", lid = typeof x.lid === "string" && x.lid.trim() ? x.lid.trim() : null, doc = x.doc ?? null;
  if (!UUID.test(x.usuario)) return no("No encontré tu cuenta.", "I couldn't find your account.");
  if (!esTipoLicenciaAlcohol(x.tipo)) return no("Elige el tipo de licencia.", "Choose the license type.");
  if (!NUMERO.test(numero)) return no("Escribe el número como sale en tu licencia.", "Type the number as it appears on your license.");
  if (lid !== null && !LID.test(lid)) return no("El LID son solo números, como sale en el registro del PLCB.", "The LID is numbers only, as shown in the PLCB registry.");
  if (!fechaValida(x.vence)) return no("Escribe la fecha en que vence la licencia.", "Enter the license expiration date.");
  if (doc !== null && !DOC.test(doc)) return no("Sube otra vez la foto o el PDF de la licencia.", "Upload the license photo or PDF again.");
  return conError(c, async () => {
    const b = (await c.query<{ cat: string; ciudad: string; activa: boolean; hoy: string; tipo_ok: boolean }>(
      `select b.category_id as cat, b.city_id as ciudad, b.status = 'active' as activa, fecha_en_ciudad(b.city_id, now())::text as hoy,
              exists (select 1 from alcohol_license_types t where t.key = $2 and t.status = 'active') as tipo_ok
         from businesses b where b.id = $1 for update`, [x.negocio, x.tipo])).rows[0];
    if (!b || !b.activa) return no("Ese negocio no está activo.", "That business is not active.");
    const kind = CLAVE_LICENCIA_ALCOHOL[b.cat];
    if (!kind) return no("Tu categoría no vende alcohol por la app.", "Your category does not sell alcohol in the app.");
    if (!b.tipo_ok) return no("Elige el tipo de licencia.", "Choose the license type.");
    if (x.vence < b.hoy) return no("Esa licencia ya venció. Sube la vigente.", "That license has already expired. Upload the current one.");
    const ya = (await c.query<{ id: string; status: string; number: string | null; con: boolean }>(
      `select l.id::text, l.status, l.number, exists (select 1 from alcohol_licenses al where al.license_id = l.id) as con
         from licenses l where l.business_id = $1 and l.kind = $2 and l.member_id is null and l.status <> 'withdrawn' for update`, [x.negocio, kind])).rows[0];
    if (ya?.con) return no("Ya tienes tu licencia de licor. Si la renovaste, usa Renovar.", "You already have your liquor license. If you renewed it, use Renew.");
    let id: string;
    if (ya) {
      // El sello que ya tenía (Noche, 0081): se le añaden los datos de alcohol. Un número distinto vuelve a revisión, como en Tus licencias.
      id = ya.id;
      if (ya.number !== numero) await c.query(`update licenses set number = $2, status = 'review', updated_at = now() where id = $1::bigint`, [id, numero]);
    } else {
      id = (await c.query<{ id: string }>(
        `insert into licenses (business_id, city_id, kind, title, can, cannot, issuer, registry_url, status, source, sort, number)
         select $1, $2, k.key, k.title, k.can, coalesce(k.cannot, '[]'::jsonb), k.issuer->>'es', k.registry_url, 'review', 'panel',
                (select coalesce(max(sort), 0) + 1 from licenses where business_id = $1), $4
           from license_kinds k where k.key = $3 returning id::text`, [x.negocio, b.ciudad, kind, numero])).rows[0]!.id;
    }
    await c.query(`insert into alcohol_licenses (license_id, business_id, city_id, type_key, lid, expires_on, doc_key) values ($1::bigint, $2, $3, $4, $5, $6::date, $7)`,
      [id, x.negocio, b.ciudad, x.tipo, lid, x.vence, doc]);
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('lic', 'license', $1, $2, $3) on conflict do nothing`, [id, x.negocio, b.ciudad]);
    await evento(c, id, "enviada", "negocio", x.usuario, null, { tipo: x.tipo, vence: x.vence, doc: !!doc });
    await auditar(c, "user", x.usuario, "panel.licencia_alcohol_enviar", x.negocio, b.ciudad, null, { licencia: "licencia de licor", tipo: x.tipo, vence: x.vence, ref: { licencia: id } }, null);
    return { ok: true, licencia: id };
  });
}

/* ── El negocio sube la renovada ── la nueva fecha (y su documento) quedan aparte hasta que el equipo las verifica; mientras, vende con la vieja. */
export async function renovarLicenciaAlcohol(c: PoolClient, x: { negocio: string; usuario: string; vence: string; doc?: string | null }): Promise<ResLic> {
  const doc = x.doc ?? null;
  if (!UUID.test(x.usuario)) return no("No encontré tu cuenta.", "I couldn't find your account.");
  if (!fechaValida(x.vence)) return no("Escribe la nueva fecha de vencimiento.", "Enter the new expiration date.");
  if (doc !== null && !DOC.test(doc)) return no("Sube otra vez la foto o el PDF de la licencia.", "Upload the license photo or PDF again.");
  return conError(c, async () => {
    const l = (await c.query<{ id: string; ciudad: string; vence: string; verificada: boolean; hoy: string }>(
      `select l.id::text, l.city_id as ciudad, al.expires_on::text as vence, al.verified_at is not null as verificada, fecha_en_ciudad(l.city_id, now())::text as hoy
         from licenses l join license_kinds k on k.key = l.kind and k.alcohol join alcohol_licenses al on al.license_id = l.id
        where l.business_id = $1 and l.member_id is null and l.status <> 'withdrawn' for update of al`, [x.negocio])).rows[0];
    if (!l) return no("Primero sube tu licencia de licor.", "First upload your liquor license.");
    // Renovar la verificada: vence después de la que tiene. Enviar otra vez la que no está verificada (en revisión, revocada, vencida o «no aparece»):
    // un envío nuevo, puede ser la misma fecha, pero no una que ya pasó.
    if (l.verificada && x.vence <= l.vence) return no("La renovada vence después de la que tienes.", "The renewal expires after the one you have.");
    if (!l.verificada && x.vence < l.hoy) return no("Esa licencia ya venció. Sube la vigente.", "That license has already expired. Upload the current one.");
    if (!l.verificada) {
      // Todavía en revisión (o anulada): se corrige la misma, sin renovación aparte.
      await c.query(`update alcohol_licenses set expires_on = $2::date, doc_key = coalesce($3, doc_key) where license_id = $1::bigint`, [l.id, x.vence, doc]);
      // Una que el equipo dejó revocada, vencida o «no aparece» vuelve a revisión con lo nuevo (es un envío nuevo; nada se verifica solo).
      await c.query(`update licenses set status = 'review', updated_at = now() where id = $1::bigint and status in ('not_found', 'expired', 'revoked')`, [l.id]);
    } else {
      await c.query(`update alcohol_licenses set renew_expires_on = $2::date, renew_doc_key = $3, renew_sent_at = now() where license_id = $1::bigint`, [l.id, x.vence, doc]);
    }
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('lic', 'license', $1, $2, $3) on conflict do nothing`, [l.id, x.negocio, l.ciudad]);
    await evento(c, l.id, "enviada", "negocio", x.usuario, null, { renovacion: l.verificada, vence: x.vence, doc: !!doc });
    await auditar(c, "user", x.usuario, "panel.licencia_alcohol_renovar", x.negocio, l.ciudad, { vence: l.vence }, { vence: x.vence, ref: { licencia: l.id } }, null);
    return { ok: true, licencia: l.id };
  });
}

/* ── El equipo la verifica ── contra el registro público del PLCB (license_kinds.registry_url): tipo, vencimiento y permisos como salen ahí. Si había
   una renovación esperando, su fecha pasa a ser la vigente (evento «renovada»). La base vuelve a exigir: equipo activo, no es su negocio, licencia del
   negocio y sin vencer. Quien llama ya revisó el permiso del Super Admin y los dos pasos. */
export async function verificarLicenciaAlcohol(c: PoolClient, x: {
  licencia: string; staff: string; tipo: string; vence: string;
  permisos: { vino: boolean; rtd: boolean; domingo: boolean; transportista: boolean; transportistaVence?: string | null };
}): Promise<ResLic> {
  if (!ID.test(x.licencia) || !UUID.test(x.staff)) return no("Esa licencia no existe.", "That license does not exist.");
  if (!esTipoLicenciaAlcohol(x.tipo)) return no("Elige el tipo de licencia como sale en el registro.", "Choose the license type as shown in the registry.");
  if (!fechaValida(x.vence)) return no("Escribe el vencimiento como sale en el registro.", "Enter the expiration as shown in the registry.");
  const p = x.permisos, tv = p.transportista ? p.transportistaVence ?? null : null;
  if (typeof p.vino !== "boolean" || typeof p.rtd !== "boolean" || typeof p.domingo !== "boolean" || typeof p.transportista !== "boolean") return no("Marca los permisos como salen en el registro.", "Mark the permits as shown in the registry.");
  if (p.transportista && !fechaValida(tv)) return no("Escribe el vencimiento de la licencia de transportista.", "Enter the transporter license expiration.");
  return conError(c, async () => {
    const l = (await c.query<{ negocio: string; ciudad: string; status: string; antes: string; renov: string | null; verificada: boolean; tipo: string; tipo_ok: boolean }>(
      `select l.business_id as negocio, l.city_id as ciudad, l.status, al.expires_on::text as antes, al.renew_expires_on::text as renov,
              al.verified_at is not null as verificada, al.type_key as tipo,
              exists (select 1 from alcohol_license_types t where t.key = $2 and t.status = 'active') as tipo_ok
         from licenses l join license_kinds k on k.key = l.kind and k.alcohol join alcohol_licenses al on al.license_id = l.id
        where l.id = $1::bigint and l.member_id is null for update of l, al`, [x.licencia, x.tipo])).rows[0];
    if (!l || l.status === "withdrawn") return no("El negocio retiró esa licencia.", "The business withdrew that license.");
    if (!l.tipo_ok) return no("Elige el tipo de licencia como sale en el registro.", "Choose the license type as shown in the registry.");
    if ((await c.query<{ s: boolean }>(`select es_su_negocio($1::uuid, array[$2]) as s`, [x.staff, l.negocio])).rows[0]?.s)
      return no("Este negocio es tuyo: la licencia la verifica otra persona del equipo.", "This business is yours: another team member verifies the license.");
    const renovacion = l.verificada && l.renov !== null;
    if (l.verificada && !renovacion) {
      // Ya verificada y sin renovación: lo verificado no se re-escribe (un cambio de permisos es otra verificación: primero se anula).
      return no("Esa licencia ya está verificada.", "That license is already verified.");
    }
    // Solo lo que espera al equipo: la enviada (en revisión; o «valid» en Licencias sin la verificación de alcohol, p. ej. tras cambiar el número) o una
    // renovación. Una revocada, vencida o «no aparece» no revive sin que el negocio la envíe otra vez (Renovar la devuelve a revisión).
    if (!renovacion && l.status !== "review" && l.status !== "valid")
      return no("Esa licencia no está esperando verificación: el negocio tiene que enviarla otra vez.", "That license is not waiting for verification: the business has to send it again.");
    // La misma persona que ya pasó puede() queda declarada para la base (alcohol_licenses_antes exige que quien verifica sea quien declaró).
    await ponerAcceso(c, { equipo: x.staff });
    await c.query(`update licenses set status = 'valid', status_reason = 'Coincide con el registro del PLCB', checked_at = now(), checked_by = $2::uuid,
                          verified_at = now(), verified_by = $2::uuid, next_review = $3::date, updated_at = now() where id = $1::bigint`, [x.licencia, x.staff, x.vence]);
    // Primero se quita la verificación anterior (si la había) y después se pone la nueva: la base exige que una verificación NUEVA traiga equipo y registro.
    if (renovacion) await c.query(`update alcohol_licenses set verified_at = null, verified_by = null, verified_how = null where license_id = $1::bigint`, [x.licencia]);
    await c.query(
      `update alcohol_licenses set type_key = $2, expires_on = $3::date, permiso_vino = $4, permiso_rtd = $5, permiso_domingo = $6, transportista = $7,
              transportista_expires_on = $8::date, doc_key = coalesce(renew_doc_key, doc_key), renew_expires_on = null, renew_doc_key = null, renew_sent_at = null,
              verified_at = clock_timestamp(), verified_by = $9::uuid, verified_how = 'registro_plcb'
        where license_id = $1::bigint`, [x.licencia, x.tipo, x.vence, p.vino, p.rtd, p.domingo, p.transportista, tv, x.staff]);
    const k = renovacion ? "renovada" : "verificada";
    await evento(c, x.licencia, k, "equipo", x.staff, null, { tipo: x.tipo, vence: x.vence, vino: p.vino, rtd: p.rtd, domingo: p.domingo, transportista: p.transportista });
    await c.query(`select licencias_refrescar($1)`, [l.negocio]);
    await (await import("./escrito-a-mano")).revisarAbiertos(c, l.negocio); // 1146 · lo escrito a mano que la esperaba
    await cerrarCaso(c, x.licencia, "valid", "Coincide con el registro del PLCB", x.staff);
    await auditar(c, "staff", x.staff, renovacion ? "licencia_alcohol.renovar" : "licencia_alcohol.verificar", l.negocio, l.ciudad,
      { licencia: "licencia de licor", estado: renovacion ? `verificada hasta ${l.antes}` : "en revisión" },
      { licencia: "licencia de licor", estado: `verificada hasta ${x.vence}`, ref: { licencia: x.licencia } }, "Coincide con el registro del PLCB");
    return { ok: true, licencia: x.licencia };
  });
}

/* ── El equipo no la pudo verificar ── la que estaba en revisión queda «no aparece»; una RENOVACIÓN que no coincide se descarta y la licencia sigue con
   su fecha vieja (vende hasta que venza). Con motivo (3 a 300). */
export async function rechazarLicenciaAlcohol(c: PoolClient, x: { licencia: string; staff: string; motivo: string }): Promise<ResLic> {
  const m = motivoOk(x.motivo);
  if (!ID.test(x.licencia) || !UUID.test(x.staff)) return no("Esa licencia no existe.", "That license does not exist.");
  if (!m) return no("Escribe el motivo.", "Write the reason.");
  return conError(c, async () => {
    await ponerAcceso(c, { equipo: x.staff });
    const l = (await c.query<{ negocio: string; ciudad: string; status: string; renov: string | null; verificada: boolean }>(
      `select l.business_id as negocio, l.city_id as ciudad, l.status, al.renew_expires_on::text as renov, al.verified_at is not null as verificada
         from licenses l join alcohol_licenses al on al.license_id = l.id where l.id = $1::bigint for update of l, al`, [x.licencia])).rows[0];
    if (!l || l.status === "withdrawn") return no("El negocio retiró esa licencia.", "The business withdrew that license.");
    if ((await c.query<{ s: boolean }>(`select es_su_negocio($1::uuid, array[$2]) as s`, [x.staff, l.negocio])).rows[0]?.s)
      return no("Este negocio es tuyo: la licencia la revisa otra persona del equipo.", "This business is yours: another team member reviews the license.");
    if (l.verificada && !l.renov) return no("Esa licencia está verificada: para quitarla, revócala.", "That license is verified: to remove it, revoke it.");
    if (l.verificada) {
      await c.query(`update alcohol_licenses set renew_expires_on = null, renew_doc_key = null, renew_sent_at = null where license_id = $1::bigint`, [x.licencia]);
    } else {
      await c.query(`update licenses set status = 'not_found', status_reason = $2, checked_at = now(), checked_by = $3::uuid, updated_at = now() where id = $1::bigint`, [x.licencia, m, x.staff]);
    }
    await evento(c, x.licencia, "rechazada", "equipo", x.staff, m, { renovacion: !!(l.verificada && l.renov) });
    await c.query(`select licencias_refrescar($1)`, [l.negocio]);
    await cerrarCaso(c, x.licencia, "not_found", m, x.staff);
    await auditar(c, "staff", x.staff, "licencia_alcohol.rechazar", l.negocio, l.ciudad, { licencia: "licencia de licor", estado: "en revisión" },
      { licencia: "licencia de licor", estado: l.verificada ? "renovación no verificada" : "no se pudo verificar", ref: { licencia: x.licencia } }, m);
    return { ok: true, licencia: x.licencia };
  });
}

/* ── El equipo la revoca ── ya no es válida (el PLCB la suspendió o la revocó, o el registro no coincide). Deja de vender al instante: la base anula la
   verificación de alcohol en la misma transacción (licenses_alcohol_estado) y deja el evento «revocada». */
export async function revocarLicenciaAlcohol(c: PoolClient, x: { licencia: string; staff: string; motivo: string }): Promise<ResLic> {
  const m = motivoOk(x.motivo);
  if (!ID.test(x.licencia) || !UUID.test(x.staff)) return no("Esa licencia no existe.", "That license does not exist.");
  if (!m) return no("Escribe el motivo.", "Write the reason.");
  return conError(c, async () => {
    await ponerAcceso(c, { equipo: x.staff });
    const l = (await c.query<{ negocio: string; ciudad: string; status: string }>(
      `select l.business_id as negocio, l.city_id as ciudad, l.status from licenses l join license_kinds k on k.key = l.kind and k.alcohol
        where l.id = $1::bigint for update of l`, [x.licencia])).rows[0];
    if (!l || l.status === "withdrawn") return no("El negocio retiró esa licencia.", "The business withdrew that license.");
    if (l.status === "revoked") return no("Esa licencia ya está revocada.", "That license is already revoked.");
    if ((await c.query<{ s: boolean }>(`select es_su_negocio($1::uuid, array[$2]) as s`, [x.staff, l.negocio])).rows[0]?.s)
      return no("Este negocio es tuyo: la licencia la revisa otra persona del equipo.", "This business is yours: another team member reviews the license.");
    await c.query(`update licenses set status = 'revoked', status_reason = $2, checked_at = now(), checked_by = $3::uuid, updated_at = now() where id = $1::bigint`, [x.licencia, m, x.staff]);
    // Si no estaba verificada para alcohol, el disparador no deja evento: se deja aquí.
    if (!(await c.query(`select 1 from alcohol_license_events where license_id = $1::bigint and kind = 'revocada' and at = now()`, [x.licencia])).rowCount)
      await evento(c, x.licencia, "revocada", "equipo", x.staff, m, { antes: l.status });
    await c.query(`select licencias_refrescar($1)`, [l.negocio]);
    await cerrarCaso(c, x.licencia, "revoked", m, x.staff);
    await auditar(c, "staff", x.staff, "licencia_alcohol.revocar", l.negocio, l.ciudad, { licencia: "licencia de licor", estado: "vigente" },
      { licencia: "licencia de licor", estado: "revocada", ref: { licencia: x.licencia } }, m);
    return { ok: true, licencia: x.licencia };
  });
}
