import "server-only";
import { SIN_QUIEN, sinNadie } from "./cita-por-asignar";
import { cfgSql } from "./config";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { cierrePrivado, guardarCierre } from "./citas-pro";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { cambiaIgual, MOT_CAMBIO, MOT_CLIENTE, MOT_OFICINA, totalPro, usd, type MotCambio, type MotOficina } from "./pro-comun";

/* «El total, por escrito» (Fase 4 · 4l-2 · fase4-salud-pro.md §4l) y las salidas de una consulta (PR-1 · docs/diseno/plan/profesionales-1.md). La consulta de un profesional (C-…, rubro 'pro'):
   confirmada → «Pasó la consulta» ('consulted', nunca antes de su hora) → la oficina manda el total ('quote'; versión 1, 2…; la nueva reemplaza) → el cliente lo acepta con los extras que
   quiera ('hired': su acuerdo con hora, versión e IP) o no ('nohire', status done) → «Terminó el trámite» ('done'). Nada se cobra en la app (Preguntas #1): se paga a la oficina, y lo del
   gobierno a la agencia. El servidor calcula el total (pro-comun › totalPro).
   - Vigente = el último ACEPTADO; si no hay, el último mandado. Cambio = el mandado después de aceptar uno: vale el anterior hasta que el cliente lo acepte, y ni su «no» ni que venza
     cierran el caso.
   - Salidas: 'nohire' (no contrató), 'sintotal' (la oficina no mandó total), 'sinterminar' (contratado y cerrado antes de terminar). details.cierre dice quién (por), si hay
     pidió copia de su expediente el cliente (copia); el motivo y si hay una fecha cerca son privados (citas-pro › guardarCierre). Ninguna dice cuánto se debe.
   - Se reabre solo: un total que venció (por 'vencio'), una consulta que nadie marcó («Sí pasó») y un «No llegó» («Sí estuve»), cada una en su plazo de Configuración.
   Todo cambio toma el candado del negocio, bloquea la cita y después el total, y mira otra vez con el candado puesto. Los trozos que leen otros: total-sql.ts. Guardián proSalidas. Prueba: pruebas/e2e/pro-salidas.cjs. */
import { conGob, ES_UNA_SQL, esUna, GOB_COMO, gobDe, gobHecho, llevaGob, type GobComo } from "./pro-camino";
type Bi = { es: string; en: string };
const NUM = /^C-\d{1,10}$/;
export type Extra = { name: Bi; cents: number };
export type TotalVista = { version: number; fee: number; gov: number; /* 1188: lo que dijo la oficina de la tarifa (pro-camino › gobDe) */ como: GobComo | null; gobIn: number; credit: number; hours: string | null; extras: Extra[]; note: Bi | null; total: number; status: string; vence: Bi; aceptado: Bi | null; extrasOk: number[]; kept: number; motivo: MotCambio | null };
export type TotalDe = TotalVista & { cambio: TotalVista | null };
type Res = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string): Res => ({ ok: false, msg: { es, en } });
const NO_ES = no("Esa consulta no existe.", "That consultation does not exist."), YA = no("Esta consulta ya cambió. Actualiza la pantalla.", "This consultation already changed. Refresh the screen.");
const EN_AYUDA = no("El cliente dice que no lo atendieron. Contéstale primero en la Ayuda.", "The client says they were not seen. Answer them in Help first.");
const NO_PARTE = no("No se puede reabrir: la oficina o el cliente ya no están activos.", "It cannot be reopened: the office or the client is no longer active.");

export async function totalDe(opId: string, c?: PoolClient): Promise<TotalDe | null> {
  const L = (await (c ?? db()).query<TotalVista>(
    `select t.version, t.fee_cents as fee, t.gov_cents as gov, t.gov_como as como, t.gov_in_cents as "gobIn", t.credit_cents as credit, t.hours, t.extras, t.note, t.total_cents as total, t.status, t.kept, t.change_reason as motivo,
            jsonb_build_object('es', to_char(t.valid_until at time zone ci.timezone, 'FMDD/FMMM/YYYY'), 'en', to_char(t.valid_until at time zone ci.timezone, 'FMMM/FMDD/YYYY')) as vence,
            case when t.accepted_at is not null then jsonb_build_object('es', to_char(t.accepted_at at time zone ci.timezone, 'FMDD/FMMM/YYYY FMHH12:MI AM'), 'en', to_char(t.accepted_at at time zone ci.timezone, 'FMMM/FMDD/YYYY FMHH12:MI AM')) end as aceptado,
            coalesce(t.accepted_extras, '{}') as "extrasOk"
       from written_totals t join cities ci on ci.id = t.city_id where t.operation_id = $1::bigint and t.status <> 'superseded' order by t.version desc`, [opId])).rows;
  const v = L.find((t) => t.status === "accepted") ?? L[0];
  return v ? { ...v, cambio: v.status === "accepted" ? L.find((t) => t.status === "sent" && t.version > v.version) ?? null : null } : null;
}

/* ── Qué se puede ahora ── Las mismas condiciones para la pantalla (vistaPro) y para la acción, que las repite con la cita bloqueada. Con alias o. */
const SIN_AYUDA_AT = `not exists (select 1 from help_requests h where h.operation_id = o.id and h.reason = 'noatendio')`;
const AYUDA_AT_VIVA = `exists (select 1 from help_requests h where h.operation_id = o.id and h.reason = 'noatendio' and h.status <> 'resolved')`;
const VENCIO_AT = `(select max(t.valid_until) from written_totals t where t.operation_id = o.id and t.status = 'expired')`;
const RENUEVA_SQL = `coalesce(o.status = 'done' and o.status_detail = 'nohire' and o.details->'cierre'->>'por' = 'vencio' and ${VENCIO_AT} > now() - make_interval(days => ${cfgSql("pro_total_renueva_d")}), false)`;
const SIPASO_SQL = `coalesce(o.status = 'expired' and o.status_detail = 'sinmarcar' and ${SIN_AYUDA_AT}
    and (select max(e.at) from operation_events e where e.operation_id = o.id and e.kind = 'expired') > now() - make_interval(days => ${cfgSql("pro_sipaso_d")})
    and not exists (select 1 from operations p where p.user_id = o.user_id and p.business_id = o.business_id and p.kind = 'appointment' and p.id > o.id and p.status in ('pending', 'change_proposed', 'confirmed', 'done')), false)`;
const SIESTUVE_SQL = `coalesce(o.status = 'done' and o.status_detail = 'noshow' and o.done_at > now() - make_interval(days => ${cfgSql("pro_sipaso_d")}), false)`;
export type Cierre = { por: "cliente" | "oficina" | "vencio" | "sistema"; copia?: boolean };
export type VistaPro = { una: boolean; total: TotalDe | null; cierre: Cierre | null; pasoHora: boolean; renueva: boolean; siPaso: boolean; siEstuve: boolean; disputa: boolean; motivo: string | null; fecha: string | null };
export async function vistaPro(quien: { negocio: string } | { usuario: string }, opId: string): Promise<VistaPro> {
  const [total, r] = await Promise.all([totalDe(opId), db().query<Omit<VistaPro, "total" | "motivo" | "fecha">>(
    `select ${ES_UNA_SQL("o")} as una, o.details->'cierre' as cierre, o.scheduled_at <= now() as "pasoHora", ${RENUEVA_SQL} as renueva, ${SIPASO_SQL} as "siPaso", ${SIESTUVE_SQL} as "siEstuve", coalesce(o.details->>'disputa' = 'true', false) as disputa
       from operations o where o.id = $1::bigint`, [opId])]);
  const x = r.rows[0]!, p = x.cierre ? await cierrePrivado(quien, opId) : { m: null, fecha: null };
  // «No puedo tomarlo» es de la oficina: al cliente solo se le dice que no puede seguir. Y al revés, el motivo del cliente lo ve la oficina.
  return { total, ...x, motivo: "usuario" in quien && p.m === "notomar" ? null : p.m, fecha: p.fecha };
}

type OpPro = { id: string; number: string; status: string; detail: string | null; biz: string; city: string; uid: string; det: Record<string, unknown>; negocio: string; cliente: string; dia: Bi; paso_hora: boolean; ayuda_at: boolean; renueva: boolean; si_paso: boolean; si_estuve: boolean; partes: boolean; hoy: string };
/* El candado del negocio, el acceso de quien toca y la cita bloqueada, en ese orden: el mismo de todos los pasos de una cita. */
async function abrir(c: PoolClient, quien: { negocio: string } | { usuario: string }, numero: string): Promise<OpPro | null> {
  if (!NUM.test(numero)) return null;
  const [col, id] = "negocio" in quien ? ["business_id", quien.negocio] : ["user_id::text", quien.usuario];
  const z = (await c.query<{ id: string; biz: string }>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — la columna es una de las dos fijas de la línea de arriba
    `select o.id::text, o.business_id as biz from operations o where o.number = $1 and o.${col} = $2 and o.kind = 'appointment' and o.details->>'rubro' = 'pro'`, [numero, id])).rows[0];
  if (!z) return null;
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [z.biz]);
  await ponerAcceso(c, quien);
  return leer(c, z.id);
}
async function leer(c: PoolClient, id: string): Promise<OpPro | null> {
  await c.query(`select 1 from operations where id = $1::bigint for update`, [id]);
  return (await c.query<OpPro>(
    `select o.id::text, o.number, o.status, o.status_detail as detail, o.business_id as biz, o.city_id as city, o.user_id::text as uid, o.details as det, b.name as negocio, coalesce(u.first_name, '') as cliente,
            jsonb_build_object('es', to_char(o.scheduled_at at time zone ci.timezone, 'FMDD/FMMM'), 'en', to_char(o.scheduled_at at time zone ci.timezone, 'FMMM/FMDD')) as dia, (now() at time zone ci.timezone)::date::text as hoy,
            o.scheduled_at <= now() as paso_hora, ${AYUDA_AT_VIVA} as ayuda_at, ${RENUEVA_SQL} as renueva, ${SIPASO_SQL} as si_paso, ${SIESTUVE_SQL} as si_estuve, negocio_recibe(o.business_id) and persona_recibe(o.user_id) as partes
       from operations o join businesses b on b.id = o.business_id join users u on u.id = o.user_id join cities ci on ci.id = o.city_id where o.id = $1::bigint`, [id])).rows[0] ?? null;
}
const ev = (c: PoolClient, op: string, kind: string, actor: "user" | "member" | "system", actorId: string | null, note?: Bi) =>
  c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, actorId, note ? JSON.stringify(note) : null]);
const limpio = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");
/* Un total mandado y sin contestar no sobrevive a la salida: se retira en la misma transacción. */
const retirarMandado = (c: PoolClient, op: string, como: "superseded" | "declined" = "superseded") => c.query(`update written_totals set status = $2 where operation_id = $1::bigint and status = 'sent'`, [op, como]);
const cerrar = async (c: PoolClient, op: string, detalle: "nohire" | "sintotal" | "sinterminar", cierre: Cierre) => {
  await c.query(`update operations set status = 'done', status_detail = $2, done_at = now(), details = details || jsonb_build_object('cierre', $3::jsonb), updated_at = now() where id = $1::bigint and status = 'confirmed'`, [op, detalle, JSON.stringify(cierre)]);
};
/* PR-2a D · Una cita de una vez termina aquí (done/done), venga de «Ya se hizo», de «Sí pasó» o de «Sí estuve»: no espera ningún total y no se reabre (a las 48 h se volvería a cerrar). */
const terminarUna = async (c: PoolClient, op: string, marca: Record<string, unknown> = {}) => {
  await c.query(`update operations set status = 'done', status_detail = 'done', done_at = now(), free_quota_month = coalesce(free_quota_month, details->>'qmes'), details = (details - 'qmes') || $2::jsonb, updated_at = now() where id = $1::bigint`, [op, JSON.stringify(marca)]);
  await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [op]);
};
const ES_UNA = no("Esta cita es de una vez: no lleva total por escrito.", "This is a one-time appointment: it has no written total.");
/* Vuelve a «confirmada», sin las huellas del cierre anterior. */
const reabrir = async (c: PoolClient, op: string, detalle: "consulted" | "quote", marca: Record<string, unknown> = {}) => {
  await c.query(`update operations set status = 'confirmed', status_detail = $2, done_at = null, free_quota_month = coalesce(free_quota_month, details->>'qmes'),
                        details = (details - 'cierre' - 'qmes' - 'faltaTotal') || $3::jsonb, updated_at = now() where id = $1::bigint`, [op, detalle, JSON.stringify(marca)]);
};
const aCliente = async (o: OpPro, tpl: string, v: Record<string, string | Bi> = {}, unaVez?: string) => { const { avisar } = await import("./avisos"); await avisar(o.uid, tpl, { negocio: o.negocio, dia: o.dia, ...v }, { href: `/cita/${o.number}`, ref: ["appointment", o.number], ...(unaVez ? { unaVez } : {}) }); };
const aOficina = async (o: OpPro, tpl: string, v: import("./aviso-dinero").VarsNegocio = {}, unaVez?: string) => { const { avisarNegocio } = await import("./avisos"); await avisarNegocio(o.biz, tpl, { cliente: o.cliente, dia: o.dia, ...v }, { href: `/panel/${o.biz}/hoy?det=cita:${o.number}`, ref: ["appointment", o.number], ...(unaVez ? { unaVez } : {}) }); };
type Despues = (() => Promise<void>) | null;

/* ── La oficina ── «Pasó la consulta» · «Sí pasó» (se cerró sola) · «Cerrar sin total» · «Retirar el cambio» · «No puedo seguir» · «Terminó el trámite». */
export const PASOS_PRO = ["hecha", "consulta", "sipaso", "sintotal", "retirar", "nopuedo", "terminado"] as const;
export type PasoPro = (typeof PASOS_PRO)[number];
export type NoPuedo = { m: MotOficina; cerca: boolean; fecha?: string | null; hable?: boolean };
export async function pasoPro(negocio: string, numero: string, paso: PasoPro, actorId: string, alGuardar?: AlGuardar, x?: NoPuedo): Promise<Res> {
  let despues: Despues = null;
  const r = await txAuditada(alGuardar, async (c): Promise<Res> => {
    const o = await abrir(c, { negocio }, numero);
    if (!o) return NO_ES;
    const conf = o.status === "confirmed", d = o.detail ?? "", una = esUna(o.det);
    if (await sinNadie(c, o.id)) return SIN_QUIEN;
    if (una && paso !== "hecha" && paso !== "sipaso") return ES_UNA;
    if (paso === "hecha") {
      // Si la app de antes la dejó en «consulta hecha» o con un total mandado, también se termina por aquí.
      if (!una || !conf || (d && d !== "consulted" && d !== "quote")) return YA;
      if (!o.paso_hora) return no("Todavía no es la hora de la cita.", "It is not time for the appointment yet.");
      if (o.ayuda_at) return EN_AYUDA;
      await retirarMandado(c, o.id);
      await terminarUna(c, o.id);
      await ev(c, o.id, "done", "member", actorId, { es: "Ya se hizo", en: "Done" });
      despues = () => aCliente(o, "pro_una_hecha");
      return { ok: true };
    }
    if (paso === "consulta") {
      if (!conf || d) return YA;
      if (!o.paso_hora) return no("Todavía no es la hora de la consulta.", "It is not time for the consultation yet.");
      if (o.ayuda_at) return EN_AYUDA;
      await c.query(`update operations set status_detail = 'consulted', updated_at = now() where id = $1::bigint`, [o.id]);
      await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await ev(c, o.id, "consulted", "member", actorId, { es: "Pasó la consulta", en: "Consultation done" });
      return { ok: true };
    }
    if (paso === "sipaso") {
      if (!o.si_paso) return no("Ya no se puede corregir esta consulta.", "This consultation can no longer be fixed.");
      if (!o.partes) return NO_PARTE;
      if (una) {
        await terminarUna(c, o.id);
        await ev(c, o.id, "done", "member", actorId, { es: "La oficina dijo que la cita sí se hizo", en: "The office said the appointment did happen" });
        despues = () => aCliente(o, "pro_una_hecha");
        return { ok: true };
      }
      await reabrir(c, o.id, "consulted");
      await ev(c, o.id, "consulted", "member", actorId, { es: "La oficina dijo que la consulta sí pasó", en: "The office said the consultation did happen" });
      despues = () => aCliente(o, "pro_reabre");
      return { ok: true };
    }
    if (paso === "sintotal") {
      if (!conf || !["consulted", "quote"].includes(d)) return YA;
      if (o.ayuda_at) return EN_AYUDA;
      await retirarMandado(c, o.id);
      await cerrar(c, o.id, "sintotal", { por: "oficina" });
      await ev(c, o.id, "no_total", "member", actorId, { es: "Cerró la consulta sin total", en: "Closed the consultation with no total" });
      despues = () => aCliente(o, "pro_sintotal");
      return { ok: true };
    }
    if (!conf || d !== "hired") return paso === "terminado" ? no("Primero el cliente acepta el total por escrito.", "First the client accepts the written total.") : YA;
    const cambio = (await c.query<{ id: string }>(`select id::text from written_totals where operation_id = $1::bigint and status = 'sent' for update`, [o.id])).rows[0];
    if (paso === "retirar") {
      if (!cambio) return YA;
      await retirarMandado(c, o.id);
      await ev(c, o.id, "change_withdrawn", "member", actorId, { es: "Retiró el cambio de precio", en: "Withdrew the price change" });
      despues = () => aCliente(o, "pro_cambio_fin");
      return { ok: true };
    }
    if (paso === "nopuedo") {
      if (!x || !Object.hasOwn(MOT_OFICINA, String(x.m)) || typeof x.cerca !== "boolean") return no("Elige el motivo y di si hay una fecha cerca.", "Pick the reason and say whether there is a near date.");
      const f = String(x.fecha ?? ""), dias = /^\d{4}-\d{2}-\d{2}$/.test(f) ? Math.round((Date.parse(f) - Date.parse(o.hoy)) / 864e5) : NaN;
      if (x.cerca && !(dias >= 0 && dias <= 7)) return no("Pon la fecha: hoy o en los próximos 7 días.", "Enter the date: today or within the next 7 days.");
      if (x.cerca && x.hable !== true) return no("Con una fecha tan cerca, habla primero con el cliente y confírmalo aquí.", "With a date this close, talk to the client first and confirm it here.");
      await retirarMandado(c, o.id);
      await cerrar(c, o.id, "sinterminar", { por: "oficina" });
      await ponerAcceso(c, { negocio });
      await guardarCierre(c, o.id, { m: x.m, fecha: x.cerca ? f : null });
      await ev(c, o.id, "case_dropped", "member", actorId, x.hable === true ? { es: "La oficina no puede seguir. Dijo que ya habló con el cliente", en: "The office cannot continue. It said it already talked to the client" } : { es: "La oficina no puede seguir", en: "The office cannot continue" });
      despues = () => aCliente(o, "pro_nosigue");
      return { ok: true };
    }
    if (paso !== "terminado") return YA;
    if (cambio) return no("Tienes un cambio de precio sin contestar. Espera la respuesta o retíralo.", "You have a price change waiting for an answer. Wait for the reply or withdraw it.");
    await c.query(`update operations set status = 'done', status_detail = 'done', done_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);
    await ev(c, o.id, "case_done", "member", actorId, { es: "Terminó el trámite", en: "Case finished" });
    despues = () => aCliente(o, "pro_terminado");
    return { ok: true };
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* ── El cliente ── «Cerrar» en cualquier paso después de la consulta, y «Sí estuve». */
export async function casoCliente(userId: string, numero: string, que: "cerrar" | "siestuve", x?: { m?: string; copia?: boolean }): Promise<Res> {
  let despues: Despues = null;
  const r = await tx(async (c): Promise<Res> => {
    const o = await abrir(c, { usuario: userId }, numero);
    if (!o) return NO_ES;
    if (que === "siestuve") {
      if (!o.si_estuve) return no("Pasó el tiempo para decirlo.", "The time to say so has passed.");
      if (!o.partes) return NO_PARTE;
      if (esUna(o.det)) {
        await terminarUna(c, o.id, { disputa: true });
        await ev(c, o.id, "done", "user", userId, { es: "El cliente dice que sí estuvo", en: "The client says they were there" });
        despues = () => aOficina(o, "biz_pro_una_siestuve");
        return { ok: true };
      }
      await reabrir(c, o.id, "consulted", { disputa: true });
      await ev(c, o.id, "consulted", "user", userId, { es: "El cliente dice que sí estuvo", en: "The client says they were there" });
      despues = () => aOficina(o, "biz_pro_siestuve");
      return { ok: true };
    }
    const d = o.detail ?? "";
    if (que !== "cerrar" || o.status !== "confirmed" || !["consulted", "quote", "hired"].includes(d)) return YA;
    const m = String(x?.m ?? "");
    if (d === "hired" && !Object.hasOwn(MOT_CLIENTE, m)) return no("Elige el motivo.", "Pick the reason.");
    await retirarMandado(c, o.id, d === "quote" ? "declined" : "superseded");
    await cerrar(c, o.id, d === "hired" ? "sinterminar" : "nohire", { por: "cliente", ...(d === "hired" ? { copia: x?.copia === true } : {}) });
    if (d === "hired") { await ponerAcceso(c, { usuario: userId }); await guardarCierre(c, o.id, { m }); }
    if (d === "hired") await ev(c, o.id, "case_closed", "user", userId, x?.copia === true ? { es: "El cliente cerró el trámite y pidió copia de su expediente", en: "The client closed the case and asked for a copy of their file" } : { es: "El cliente cerró el trámite", en: "The client closed the case" });
    else await ev(c, o.id, "no_hire", "user", userId, { es: "No contrató: solo la consulta", en: "Did not hire: consultation only" });
    despues = () => aOficina(o, d === "hired" ? "biz_pro_cierra" : "biz_pro_no");
    return { ok: true };
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

export type TotalIn = { fee: number; gov: number; /* qué pasa con la tarifa del gobierno; sin decirlo, lo que diga el trámite */ como?: string | null; gobIn?: number; hours?: string | null; extras?: { es: string; en?: string; cents: number }[]; note?: string; motivo?: string | null };
export async function mandarTotal(negocio: string, numero: string, f: TotalIn, actorId: string, alGuardar?: AlGuardar): Promise<Res> {
  if (!NUM.test(numero)) return no("Esa consulta no existe.", "That consultation does not exist.");
  const fee = Math.round(Number(f?.fee)), gov = Math.round(Number(f?.gov ?? 0));
  if (!(fee >= 0 && fee <= 10_000_000 && fee % 100 === 0)) return no("El honorario va en dólares enteros.", "The fee goes in whole dollars.");
  if (!(gov >= 0 && gov <= 5_000_000 && gov % 100 === 0)) return no("Lo del gobierno va en dólares enteros.", "The government fee goes in whole dollars.");
  if (fee + gov <= 0) return no("Pon el honorario.", "Set the fee.");
  const dijo = f?.como ? GOB_COMO.find((k) => k === f.como) : null, gobPuso = Math.round(Number(f?.gobIn ?? 0));
  if (dijo === undefined) return no("Di si la tarifa del gobierno va aparte, ya está incluida o no lleva.", "Say whether the government fee is separate, already included or does not apply.");
  if (gov > 0 && dijo && dijo !== "aparte") return no("Esa cantidad se suma al total solo si la tarifa del gobierno va aparte.", "That amount is added to the total only if the government fee is separate.");
  if (!(gobPuso >= 0 && gobPuso % 100 === 0) || (gobPuso > 0 && dijo !== "incluida")) return no("Lo del gobierno va en dólares enteros.", "The government fee goes in whole dollars.");
  if (gobPuso > fee) return no("La tarifa incluida no puede ser más que tu honorario.", "The included fee cannot be more than your own fee.");
  const hours = f?.hours ? limpio(f.hours, 9).replace("-", "–") : null;
  if (hours && !/^\d{1,3}(–\d{1,3})?$/.test(hours)) return no("Las horas estimadas van así: 8–15.", "Estimated hours go like this: 8–15.");
  const extras: Extra[] = [];
  for (const x of (Array.isArray(f?.extras) ? f.extras : []).slice(0, 3)) {
    const es = limpio(x?.es, 60), en = limpio(x?.en, 60) || es, cents = Math.round(Number(x?.cents));
    if (!es) continue;
    if (!(cents > 0 && cents <= 1_000_000 && cents % 100 === 0)) return no("Cada extra lleva su precio en dólares enteros.", "Each extra needs its price in whole dollars.");
    extras.push({ name: { es, en }, cents });
  }
  const nota = limpio(f?.note, 200);
  let despues: Despues = null;
  const r = await txAuditada(alGuardar, async (c): Promise<Res> => {
    const o = await abrir(c, { negocio }, numero);
    if (!o) return NO_ES;
    if (esUna(o.det)) return ES_UNA;
    // Contratado: es un cambio (vale el aceptado hasta su OK). Vencido hace poco: otro total reabre la misma consulta. Si no, después de la consulta.
    const cambia = o.status === "confirmed" && o.detail === "hired";
    if (await sinNadie(c, o.id)) return SIN_QUIEN;
    if (!cambia && !o.renueva && !(o.status === "confirmed" && ["consulted", "quote"].includes(o.detail ?? ""))) return no("El total se manda después de la consulta.", "The total is sent after the consultation.");
    if (o.renueva && !o.partes) return NO_PARTE;
    if (o.ayuda_at) return EN_AYUDA;
    const lleva = llevaGob(o.det);
    let gobIn = gobPuso, como: GobComo | null = dijo ?? (gov > 0 || lleva ? "aparte" : null);
    const { credit, total } = totalPro(o.det, fee, gov); // la misma cuenta que vio la oficina antes de mandarlo
    let kept: Extra[] = [], motivo: MotCambio | null = null;
    if (cambia) {
      const t = (await c.query<{ total: number; fee: number; gov: number; como: GobComo | null; gobIn: number; hours: string | null; extras: Extra[]; ok: number[] }>(
        `select total_cents as total, fee_cents as fee, gov_cents as gov, gov_como as como, gov_in_cents as "gobIn", hours, extras, coalesce(accepted_extras, '{}') as ok from written_totals where operation_id = $1::bigint and status = 'accepted' order by version desc limit 1 for update`, [o.id])).rows[0];
      if (!t) return YA;
      if (!Object.hasOwn(MOT_CAMBIO, String(f?.motivo ?? ""))) return no("Di por qué cambia el precio.", "Say why the price changes.");
      motivo = f.motivo as MotCambio;
      kept = t.extras.filter((_, k) => t.ok.includes(k)); // lo que ya aceptó sigue, con su precio
      if (!dijo && !gov && t.como) { como = t.como; gobIn = t.como === "incluida" ? Math.min(t.gobIn, fee) : 0; } // un panel de antes no manda la marca: sigue la que ya aceptó
      if (cambiaIgual({ fee, gov, como, gobIn, hours, nuevos: extras.length }, { ...t, como: t.como ?? (t.gov > 0 || lleva ? "aparte" : null) })) return no("Es el mismo total que ya aceptó.", "It is the same total they already accepted.");
      if (motivo === "baja" && total >= t.total) return no("Dijiste que sale en menos, pero el total no baja.", "You said it costs less, but the total does not go down.");
    }
    const v = (await c.query<{ v: number }>(`select coalesce(max(version), 0) + 1 as v from written_totals where operation_id = $1::bigint`, [o.id])).rows[0]!.v;
    if (kept.length > 17) return no("Este trámite ya lleva muchos extras. Súmalos al honorario.", "This case already has many extras. Add them to the fee.");
    if (v > 20) return no("Ya mandaste muchas versiones de este total.", "You already sent many versions of this total.");
    await retirarMandado(c, o.id);
    await c.query(
      `insert into written_totals (operation_id, business_id, city_id, version, fee_cents, gov_cents, credit_cents, hours, extras, note, total_cents, valid_until, created_by, kept, change_reason, gov_como, gov_in_cents)
       values ($1::bigint, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, now() + make_interval(days => ${cfgSql("sp_total_escrito_dias")}), $12, $13, $14, $15, $16)`,
      [o.id, o.biz, o.city, v, fee, gov, credit, hours, JSON.stringify([...kept, ...extras]), nota ? JSON.stringify({ es: nota, en: nota }) : null, total, actorId, kept.length, motivo, como, gobIn]);
    if (o.renueva) await reabrir(c, o.id, "quote");
    else if (!cambia) await c.query(`update operations set status_detail = 'quote', updated_at = now() where id = $1::bigint`, [o.id]);
    const conKept = usd(total + kept.reduce((n, z) => n + z.cents, 0));
    await ev(c, o.id, cambia ? "change_sent" : "total_sent", "member", actorId, cambia ? { es: `Propuso un total nuevo (versión ${v}): ${conKept}`, en: `Proposed a new total (version ${v}): ${conKept}` } : { es: `Mandó el total por escrito (versión ${v}): ${usd(total)}`, en: `Sent the written total (version ${v}): ${usd(total)}` });
    const g = conGob(gobDe({ gov, como, gobIn }, lleva), usd); // el aviso no llama «total» a algo a lo que le falta la tarifa, y dice si va dentro
    despues = () => aCliente(o, cambia ? "pro_cambio" : "pro_total", { total: g.es ? { es: `${conKept}${g.es}`, en: `${conKept}${g.en}` } : conKept });
    return { ok: true };
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* El cliente: aceptar (con los extras que quiera) o no. La aceptación queda con hora, versión e IP. Contratado, decir que no deja el caso con el total de antes. */
export async function decidirTotal(userId: string, numero: string, acepta: boolean, version: number, extrasOk: number[], ip: string | null): Promise<Res> {
  let despues: Despues = null;
  const r = await tx(async (c): Promise<Res> => {
    const o = await abrir(c, { usuario: userId }, numero);
    if (!o) return NO_ES;
    if (esUna(o.det)) return ES_UNA;
    const cambio = o.detail === "hired";
    if (o.status !== "confirmed" || !(cambio || o.detail === "quote")) return no("Este total ya cambió. Actualiza la pantalla.", "This total already changed. Refresh the screen.");
    const t = (await c.query<{ id: string; version: number; total: number; fee: number; credit: number; gov: number; como: GobComo | null; gobIn: number; extras: Extra[]; kept: number; vencido: boolean }>(
      `select id::text, version, total_cents as total, fee_cents as fee, credit_cents as credit, gov_cents as gov, gov_como as como, gov_in_cents as "gobIn", extras, kept, valid_until < now() as vencido from written_totals
        where operation_id = $1::bigint and status = 'sent' order by version desc limit 1 for update`, [o.id])).rows[0];
    if (!t) return no("Este total ya no está vigente.", "This total is no longer valid.");
    // Aceptas lo que viste: si la oficina mandó una versión nueva mientras mirabas, la tienes que revisar.
    if (t.version !== Math.round(Number(version))) return no("La oficina mandó una versión nueva del total. Revísala.", "The office sent a new version of the total. Review it.");
    if (t.vencido) return no("Este total venció. Pídele uno nuevo a la oficina.", "This total expired. Ask the office for a new one.");
    if (!acepta) {
      await retirarMandado(c, o.id, "declined");
      if (cambio) {
        await ev(c, o.id, "change_declined", "user", userId, { es: "No aceptó el total nuevo: sigue el de antes", en: "Declined the new total: the earlier one stands" });
        despues = () => aOficina(o, "biz_pro_cambio_no");
        return { ok: true };
      }
      await cerrar(c, o.id, "nohire", { por: "cliente" });
      await ev(c, o.id, "no_hire", "user", userId, { es: "No contrató: solo la consulta", en: "Did not hire: consultation only" });
      despues = () => aOficina(o, "biz_pro_no");
      return { ok: true };
    }
    // Los que ya había aceptado (kept) van siempre; los nuevos, solo los que marcó.
    const ok = t.extras.map((_, i) => i).filter((i) => i < t.kept || (Array.isArray(extrasOk) && extrasOk.map(Number).includes(i)));
    const extra = ok.reduce((n, i) => n + (t.extras[i]?.cents ?? 0), 0), nuevos = ok.filter((i) => i >= t.kept).length;
    await c.query(`update written_totals set status = 'accepted', accepted_at = now(), accepted_ip = $2, accepted_extras = $3 where id = $1::bigint`, [t.id, ip ? ip.slice(0, 64) : null, ok]);
    // Lo que se paga a la oficina: honorario − crédito + extras aceptados (lo del gobierno nunca pasa por To'Latino).
    await c.query(`update operations set status_detail = 'hired', total_cents = $2, subtotal_cents = $2, details = details - 'disputa', updated_at = now() where id = $1::bigint`, [o.id, t.fee - t.credit + extra]);
    // Una reseña escrita mientras la consulta estaba cerrada decía «no contrató»: ahora sí.
    await c.query(`update reviews set facts = (facts - 'sinGob' - 'gobIn') || $2::jsonb where operation_id = $1::bigint`, [o.id, JSON.stringify({ tot: t.total + extra, hired: true, ...gobHecho(gobDe(t, llevaGob(o.det))) })]);
    await ev(c, o.id, cambio ? "change_accepted" : "total_accepted", "user", userId, { es: `Aceptó el total por escrito (versión ${t.version})${nuevos ? ` con ${nuevos} extra(s)` : ""}`, en: `Accepted the written total (version ${t.version})${nuevos ? ` with ${nuevos} extra(s)` : ""}` });
    despues = () => aOficina(o, cambio ? "biz_pro_cambio_ok" : "biz_pro_ok", { total: usd(t.total + extra), extras: nuevos ? { es: ` (con ${nuevos} extra)`, en: ` (with ${nuevos} extra)` } : "" });
    return { ok: true };
  });
  if (r.ok && despues) await (despues as () => Promise<void>)();
  return r;
}

/* ── El barrido ── Primero lo de los demás motores (envíos, mudanzas, viajes, fiestas): como siempre. Después Profesionales, cita por cita, cada una en su transacción y con sus candados. */
export async function vencerTotales() {
  const L = (await db().query<{ op: string }>(
    `with v as (update written_totals t set status = 'expired' from operations p where p.id = t.operation_id and coalesce(p.details->>'rubro', '') <> 'pro' and t.status = 'sent' and t.valid_until < now() returning t.operation_id)
     update operations o set status = 'done', status_detail = 'nohire', done_at = now(), updated_at = now() from v where o.id = v.operation_id and o.status = 'confirmed' returning o.id::text as op`)).rows;
  for (const x of L) await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'no_hire', 'system', $2::jsonb)`, [x.op, JSON.stringify({ es: "Venció el total sin aceptarlo", en: "The total expired without acceptance" })]);
  await barrerPro();
}
/* Lo que espera el total cuenta desde la última vez que la consulta quedó hecha (una reabierta empieza otra vez). */
const DESDE_CONSULTA = `coalesce((select max(e.at) from operation_events e where e.operation_id = o.id and e.kind = 'consulted'), o.updated_at)`;
const ESPERA_TOTAL = `o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail = 'consulted' and o.details->>'rubro' = 'pro' and not ${ES_UNA_SQL("o")}`;
async function barrerPro() {
  const uno = async (id: string, biz: string, fn: (c: PoolClient, o: OpPro) => Promise<Despues>) => {
    try {
      const despues = await tx(async (c): Promise<Despues> => {
        await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [biz]);
        await ponerAcceso(c, { sistema: "barrido-citas" });
        const o = await leer(c, id);
        return o ? fn(c, o) : null;
      });
      if (despues) await despues();
    } catch (e) { console.error(`[profesionales] ${id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
  };
  type Fila = { id: string; biz: string };
  const [venc, pronto, espera] = await Promise.all([
    db().query<Fila>(`select o.id::text, o.business_id as biz from written_totals t join operations o on o.id = t.operation_id where t.status = 'sent' and t.valid_until < now() and o.details->>'rubro' = 'pro' order by t.valid_until limit 200`),
    db().query<Fila>(`select o.id::text, o.business_id as biz from written_totals t join operations o on o.id = t.operation_id where t.status = 'sent' and t.reminded_at is null and o.details->>'rubro' = 'pro' and o.status = 'confirmed'
        and t.valid_until > now() and t.valid_until < now() + make_interval(days => ${cfgSql("pro_total_aviso_d")}) order by t.valid_until limit 200`),
    db().query<Fila>(`select o.id::text, o.business_id as biz from operations o where o.kind = 'appointment' and ${ESPERA_TOTAL} and (${DESDE_CONSULTA} < now() - make_interval(days => ${cfgSql("pro_sintotal_cierra_d")})
        or not (o.details ? 'faltaTotal') and ${DESDE_CONSULTA} < now() - make_interval(days => ${cfgSql("pro_sintotal_aviso_d")})) order by o.id limit 200`),
  ]);
  for (const x of venc.rows) await uno(x.id, x.biz, async (c, o) => {
    const t = (await c.query<{ id: string }>(`update written_totals set status = 'expired' where operation_id = $1::bigint and status = 'sent' and valid_until < now() returning id::text`, [o.id])).rows[0];
    if (!t || o.status !== "confirmed") return null;
    if (o.detail === "hired") { // un cambio que nadie contestó: el caso sigue con el de antes
      await ev(c, o.id, "change_expired", "system", null, { es: "Venció el total nuevo: sigue el de antes", en: "The new total expired: the earlier one stands" });
      return async () => { await aCliente(o, "pro_cambio_fin", {}, `pro_cambio_fin:${t.id}`); await aOficina(o, "biz_pro_cambio_fin", {}, `biz_pro_cambio_fin:${t.id}`); };
    }
    if (o.detail !== "quote") return null;
    await cerrar(c, o.id, "nohire", { por: "vencio" });
    await ev(c, o.id, "no_hire", "system", null, { es: "Venció el total sin aceptarlo", en: "The total expired without acceptance" });
    const n = (await c.query<{ n: number }>(`select ${cfgSql("pro_total_renueva_d")} as n`)).rows[0]!.n;
    return async () => { await aCliente(o, "pro_total_fin", {}, `pro_total_fin:${t.id}`); await aOficina(o, "biz_pro_total_fin", { n }, `biz_pro_total_fin:${t.id}`); };
  });
  for (const x of pronto.rows) await uno(x.id, x.biz, async (c, o) => {
    const t = (await c.query<{ id: string; es: string; en: string }>(
      `update written_totals t set reminded_at = now() from cities ci where ci.id = t.city_id and t.operation_id = $1::bigint and t.status = 'sent' and t.reminded_at is null and t.valid_until > now()
        returning t.id::text, to_char(t.valid_until at time zone ci.timezone, 'FMDD/FMMM') as es, to_char(t.valid_until at time zone ci.timezone, 'FMMM/FMDD') as en`, [o.id])).rows[0];
    return t && o.status === "confirmed" ? () => aCliente(o, "pro_total_vence", { vence: { es: t.es, en: t.en } }, `pro_total_vence:${t.id}`) : null;
  });
  for (const x of espera.rows) await uno(x.id, x.biz, async (c, o) => {
    const z = (await c.query<{ fin: boolean; aviso: boolean }>(`select ${DESDE_CONSULTA} < now() - make_interval(days => ${cfgSql("pro_sintotal_cierra_d")}) as fin,
        not (o.details ? 'faltaTotal') and ${DESDE_CONSULTA} < now() - make_interval(days => ${cfgSql("pro_sintotal_aviso_d")}) as aviso from operations o where o.id = $1::bigint and ${ESPERA_TOTAL}`, [o.id])).rows[0];
    if (z?.fin && !o.ayuda_at) {
      await cerrar(c, o.id, "sintotal", { por: "sistema" });
      await ev(c, o.id, "no_total", "system", null, { es: "Se cerró sola: la oficina no mandó el total", en: "Closed automatically: the office did not send the total" });
      return async () => { await aCliente(o, "pro_sintotal"); await aOficina(o, "biz_pro_sintotal"); };
    }
    if (!z?.aviso) return null;
    await c.query(`update operations set details = details || jsonb_build_object('faltaTotal', now()) where id = $1::bigint`, [o.id]);
    return () => aOficina(o, "biz_pro_falta");
  });
}
