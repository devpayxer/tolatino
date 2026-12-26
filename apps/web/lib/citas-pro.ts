import "server-only";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import type { PoolClient } from "pg";
import { cifrar, descifrar } from "./cifrado";
import { formaExigir } from "./formas-lugar";
import { FORMA_CERRADA } from "./formas-lugar-comun";
import { textoParteFuera } from "./partes-vivas";
import { fecha, huecos } from "./citas";
import { DIAS_S, filtroHoy, porLicencia, prepararSP } from "./citas-salud";
import { db } from "./db";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { soloLectura } from "./vista-equipo";
import { precioPro } from "./pro-comun";
import { cambiaAlgo, conOpciones, vioLoMismo, type VistoOpc } from "./pro-opciones";
import { herramientaSP } from "./salud-pro";
import { precioCambio, subioLoVisto, type Visto } from "./total-servicio";
import { EN, PLAZO_CITA } from "./plazo-negocio";
import { topeSolicitudes } from "./citas-tope";
import { ES_UNA_SQL, GOV_APARTE_SQL, UNA_VEZ_SQL } from "./pro-camino";
import { askServicio, respuestasDe, type Respuesta } from "./catalogo-sub";

/* La consulta con un profesional (Fase 4 · 4l-1 · neg-pro-flow.js APP-NEG-PRO-BOOKING: 1 Tu trámite (quién puede por ley,
   cómo quieres la consulta, tu situación, nota) → 2 Día y hora → 3 Revisa y envía). Mismo motor que Doctores (agenda de quien
   tiene licencia verificada, candado por negocio). Nada se cobra en la app (Preguntas #1): pay_mode 'local', sin tarjeta ni
   comisión. La situación (clave) y la nota (cifrada) van a op_private; los avisos al negocio no dicen el trámite. */
type Bi = { es: string; en: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/;
export const SITUACION = ["primera", "caso", "carta", "fecha"] as const;
export const MODOS = ["oficina", "video", "telefono"] as const;
/* visto: lo que la persona tenía delante al enviar (el precio, lo del gobierno y si era de una vez). */
export type CitaProIn = { visto?: (Visto & { gov?: number; gx?: boolean; una?: boolean; opc?: VistoOpc }) | null; /* la posición elegida en cada grupo de opciones; la app anterior no lo manda */ opts?: unknown; vistoGratis?: boolean; svc: string; con: string; i: number; m: number; modo: string; sit?: string | null; nota?: string; resp?: unknown; sms?: boolean; clave: string };
type Res = { ok: true; numero: string; st: "pend" | "ok" } | { ok: false; msg: Bi; precio?: true; hora?: true };
const no = (es: string, en: string, extra?: { hora?: true; precio?: true }): Res => ({ ok: false, msg: { es, en }, ...extra });

async function attrs(negocio: string, svc: string, c: Pick<PoolClient, "query"> = db()) {
  return (await c.query<{ una: boolean; rem: boolean; gov: number; gx: boolean; mes: boolean; hrs: string | null; unit: string | null; cred: boolean; u: Bi | null }>(
    `select ${UNA_VEZ_SQL("items")} as una, coalesce((svc_attrs->>'rem')::boolean, false) as rem, coalesce((svc_attrs->>'gov')::int, 0) as gov, ${GOV_APARTE_SQL("items")} as gx, coalesce((svc_attrs->>'mes')::boolean, false) as mes,
            svc_attrs->>'hrs' as hrs, svc_attrs->>'unit' as unit, svc_attrs->'u' as u, coalesce((svc_attrs->>'cred')::boolean, false) as cred
       from items where id = $1::bigint and business_id = $2`, [svc, negocio])).rows[0] ?? null;
}

const CASO_R = /\bA[\s-]?\d{8,9}\b|\b[A-Z]{3}\d{10}\b/i; // A-number y número de recibo de USCIS
export async function enviarCitaPro(userId: string, negocio: string, f: CitaProIn, entorno: string): Promise<Res> {
  if (!UUID.test(String(f?.clave)) || !ID.test(String(f?.svc)) || !(f?.con === "any" || UUID.test(String(f?.con)))) return no("Revisa tu consulta y vuelve a intentarlo.", "Check your consultation and try again.");
  const modo = (MODOS as readonly string[]).includes(String(f.modo)) ? String(f.modo) : null;
  if (!modo) return no("Elige cómo quieres la consulta.", "Choose how you want the consultation.");
  const sit = f.sit == null || f.sit === "" ? null : (SITUACION as readonly string[]).includes(String(f.sit)) ? String(f.sit) : null;
  // Nunca números de caso, A-number ni teléfonos en la nota (Preguntas #5).
  const nota = String(f.nota ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 300);
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(nota)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  if (CASO_R.test(nota)) return no("No escribas números de caso, A-number ni documentos en la nota.", "Do not write case numbers, A-numbers or documents in the note.");
  const m = Math.floor(Number(f.m)), i = Math.floor(Number(f.i));
  if (!(m >= 0 && m < 1440 && i >= 0 && i < DIAS_S)) return no("Elige día y hora.", "Choose day and time.");
  const A0 = await attrs(negocio, String(f.svc));
  if (!A0) return no("Ese servicio ya no está disponible.", "That service is no longer available.");
  if (modo !== "oficina" && !A0.rem) return no("Este servicio es solo en la oficina.", "This service is in the office only.");
  const c = await db().connect();
  try {
    await c.query("begin");
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]); // Seguridad · S-65
    const ya = (await c.query<{ number: string; status: string }>(`select number, status from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
    if (ya) { await c.query("rollback"); return { ok: true, numero: ya.number, st: ya.status === "confirmed" ? "ok" : "pend" }; }
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, userId, f.clave, "cita", negocio); if (cb) { await c.query("rollback"); return no(cb.es, cb.en); } } // Seguridad · S-65
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    const P = await prepararSP(c, negocio, f.svc, f.con, "NEG-PRO");
    if (!P || (!P.cand.length && !P.sinLic)) { await c.query("rollback"); return no("Ese servicio no se pide en línea.", "That service is not booked online."); }
    const { x, s } = P;
    const subio = subioLoVisto(f.visto, { total: s.cents, pct: s.k === "pct" });
    if (subio) { await c.query("rollback"); return no(subio.es, subio.en, { precio: true }); }
    // PR-2a D · El camino y lo del gobierno se leen aquí dentro. De una vez el precio es el acuerdo: si no es el que vio, no se reserva y se le enseña el nuevo. En los demás frena lo que subió (subioLoVisto) y un cambio en lo del gobierno (la app anterior no lo manda).
    const A = await attrs(negocio, String(f.svc), c), V = f.visto && typeof f.visto === "object" ? f.visto : null;
    if (!A || (A.una ? !V || V.una !== true || Number(V.total) !== s.cents : V?.una === true) || (V && ((V.gov !== undefined && Number(V.gov) !== A.gov) || (V.gx !== undefined && V.gx !== A.gx)))) { await c.query("rollback"); return no("El precio cambió mientras lo mirabas. Revísalo y envía otra vez.", "The price changed while you were looking. Check it and send again.", { precio: true }); }
    // PR-2b H2 · Las opciones: posiciones de la pantalla, precios y minutos del servicio. La app anterior no las pide: reserva igual solo si ninguna cambia el precio ni el tiempo.
    const B = { ...s, gov: A.gov, gx: A.gx }, elige = Array.isArray(f.opts) ? f.opts : [];
    const O = conOpciones(B, elige), sinPedir = f.opts === undefined && !cambiaAlgo(B);
    if (!O || (O.falta !== null && !sinPedir)) { await c.query("rollback"); return no("Elige las opciones de este servicio. Si no las ves, recarga la página.", "Choose this service’s options. If you don’t see them, reload the page.", { precio: true }); }
    if (O.ol.length && !vioLoMismo(O, V?.opc)) { await c.query("rollback"); return no("El precio o el tiempo de lo que elegiste cambió. Revísalo y envía otra vez.", "The price or time of what you chose changed. Check it and send again.", { precio: true }); }
    const cambio = precioCambio(f.vistoGratis, s);
    if (cambio) { await c.query("rollback"); return no(cambio.es, cambio.en, { precio: true }); }
    if (!x.mods.includes("citas") || x.off.citas || x.off.svc) { await c.query("rollback"); return no(`${x.name} no toma consultas en línea por ahora: llama a la oficina.`, `${x.name} is not taking online consultations right now: call the office.`); }
    if (x.plan !== "pro") {
      const r = (await c.query<{ cap: number; usados: number }>(`select cfg_int('free_ops_cap') as cap, (select count(*)::int from operations where business_id = $1 and kind <> 'table' and free_quota_month = $2) as usados`, [x.id, x.mes])).rows[0];
      if (r && r.usados >= r.cap) { await c.query("rollback"); return no(`${x.name} no recibe más consultas en línea este mes. Llama a la oficina.`, `${x.name} takes no more online consultations this month. Call the office.`); }
    }
    if (modo === "video" && !(await formaExigir(c, "cita_video", negocio))) { await c.query("rollback"); return { ok: false, msg: FORMA_CERRADA }; } // DI (0787) · por teléfono y en la oficina, igual
    const H = await herramientaSP(negocio, "pro", c);
    const dur = O.dur;
    const lic = porLicencia(P, i);
    if (lic) { await c.query("rollback"); return no(lic.es, lic.en, { hora: true }); }
    const h = huecos(x, P.cand, i, dur, 0, P.occ).filter(filtroHoy(x, i, modo !== "oficina")).find((z) => z.m === m);
    if (!h?.free || !h.who) { await c.query("rollback"); return no("Esa hora ya no está libre. Elige otra.", "That time is no longer open. Pick another.", { hora: true }); }
    // PR-2b H1 · Las preguntas salen del catálogo, aquí dentro y por posición; la pantalla solo manda respuestas. Mismos filtros que la nota.
    const R = respuestasDe(f.resp, (await askServicio(negocio, String(f.svc), c))?.preguntas ?? []);
    if (!R.ok) { await c.query("rollback"); return no(R.msg.es, R.msg.en); }
    if (R.v?.some((z) => CASO_R.test(z.a))) { await c.query("rollback"); return no("No escribas números de caso, A-number ni documentos en tus respuestas.", "Do not write case numbers, A-numbers or documents in your answers."); }
    const tope = await topeSolicitudes(c, userId, x);
    if (tope) { await c.query("rollback"); return { ok: false, msg: tope }; }
    const pr = { k: s.k, cents: O.cents, gratis: s.gratis, gov: O.gov, gx: O.gx, mes: A.mes, hrs: A.hrs, unit: A.unit, cred: A.cred, u: A.u };
    const P0 = precioPro(pr, true, H?.rubro === "pro" ? H.kind : null), P1 = precioPro(pr, false, H?.rubro === "pro" ? H.kind : null);
    // Lo de la consulta: si es una consulta con precio, ese precio (se paga en la oficina); lo demás llega por escrito (4l-2).
    const total = s.k === "cons" || s.k === "walk" || A.una ? O.cents : 0, auto = x.pol.auto, ymd = fecha(x.hoy, i);
    const numero = `C-${(await c.query<{ n: string }>(`select nextval('operations_appt_seq')::text as n`)).rows[0]!.n}`;
    const det = {
      ...(s.gratis ? { gratis: true } : {}), rubro: "pro", camino: A.una ? "una_vez" : "caso", legal: !!(H && H.rubro === "pro" && H.legal), svc: s.name, svcId: s.id, k: s.k, modo, sms: f.sms !== false, cualquiera: f.con === "any",
      precio: { es: `${P0.l}${P0.s ? ` · ${P0.s}` : ""}`, en: `${P1.l}${P1.s ? ` · ${P1.s}` : ""}` }, honorario: O.cents, gov: O.gov, ...(O.gx ? { gx: true } : {}), ...(O.ol.length ? { opts: O.ol } : {}), cred: A.cred, hrs: A.hrs,
    };
    const op = (await c.query<{ id: string }>(
      `${PLAZO_CITA("$3", EN("$7", "$8", "$9"))}
       insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, buffer_min, customer_note, details,
                               subtotal_cents, total_cents, deposit_cents, pay_mode, respond_by, answer_from, answer_h, confirmed_at, answered_at, free_quota_month, client_key, is_test)
       values ($1, 'appointment', $2, $3, $4, $5, $6, ($7::date + make_interval(mins => $8::int)) at time zone $9, $10, 0, null, $11::jsonb,
               $12, $12, 0, 'local', case when $6 = 'pending' then (select vence from z) end, case when $6 = 'pending' then (select abre from z) end, case when $6 = 'pending' then (select horas from z) end,
               case when $6 = 'confirmed' then now() end, case when $6 = 'confirmed' then now() end, $13, $14, $15) returning id::text`,
      [numero, x.city, x.id, userId, h.who, auto ? "confirmed" : "pending", ymd, m, x.tz, dur, JSON.stringify(det), total, x.plan === "pro" ? null : x.mes, f.clave, entorno !== "produccion"])).rows[0]!.id;
    await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2, $3::jsonb, 1, $4, $4, 0, $5::jsonb)`, [op, s.id, JSON.stringify(s.name), total, JSON.stringify(O.ol.map((o) => ({ g: o.g, o: o.o, cents: o.p })))]);
    await ponerAcceso(c, { usuario: userId }); // E5 (BM) · op_private tiene RLS: la escribe quien pide la consulta
    await c.query(`insert into op_private (operation_id, reason, note_enc, answers_enc) values ($1::bigint, $2, $3, $4)`, [op, A.una ? null : sit, nota ? cifrar(nota) : null, R.v ? cifrar(JSON.stringify(R.v)) : null]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'sent', 'user', $2)`, [op, userId]);
    if (auto) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1, 'accepted', 'system', $2::jsonb)`, [op, JSON.stringify({ es: "Confirmada al instante", en: "Confirmed instantly" })]);
    await cerrarLlave(c, userId, f.clave, "cita", negocio, { numero }); // Seguridad · S-65
    await c.query("commit");
    return { ok: true, numero, st: auto ? "ok" : "pend" };
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    const fuera = textoParteFuera(e, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw e;
  } finally {
    c.release();
  }
}

/* Avisos al enviar: al negocio sin el trámite; al cliente, si quedó confirmada (puede llevar la oficina, nunca el trámite). */
export async function avisarCitaPro(numero: string, cliente: string) {
  const o = (await db().query<{ biz: string; uid: string; negocio: string; st: string; dia: string; dia_en: string; hora: string; con: string | null; resp: number; una: boolean }>(
    `select ${ES_UNA_SQL("o")} as una, o.business_id as biz, o.user_id::text as uid, b.name as negocio, o.status as st, to_char(o.scheduled_at at time zone c.timezone, 'FMDD/FMMM') as dia, to_char(o.scheduled_at at time zone c.timezone, 'FMMM/FMDD') as dia_en,
            to_char(o.scheduled_at at time zone c.timezone, 'FMHH12:MI AM') as hora, m.display_name as con, coalesce(p.response_min, 30) as resp
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id left join business_members m on m.id = o.member_id
       left join booking_policies p on p.business_id = o.business_id where o.number = $1 and o.kind = 'appointment'`, [numero]).catch(() => ({ rows: [] }))).rows[0];
  if (!o) return;
  const { avisar, avisarNegocio } = await import("./avisos");
  const { primerNombre } = await import("./nombre");
  const dia = { es: o.dia, en: o.dia_en };
  await avisarNegocio(o.biz, o.una ? "biz_pro_una_cita" : "biz_pro_cita", { cliente, dia, hora: o.hora, con: o.con ? { es: ` con ${primerNombre(o.con)}`, en: ` with ${primerNombre(o.con)}` } : { es: "", en: "" }, min: o.resp, ...(await (await import("./plazo-negocio")).venceDeAviso(numero)) }, { href: `/panel/${o.biz}/hoy?det=cita:${numero}`, ref: ["appointment", numero] });
  if (o.st === "confirmed") await avisar(o.uid, "cita_ok", { negocio: o.negocio, dia, hora: o.hora }, { href: `/cita/${numero}`, ref: ["appointment", numero] });
}

/* PR-2b H1 · Las respuestas, ya descifradas, para la oficina de esa cita. Algo que no se puede leer no rompe la pantalla: no sale. */
export function respuestasPro(t: string | null): Respuesta[] {
  if (!t) return [];
  try { const l = JSON.parse(t) as Respuesta[]; return Array.isArray(l) ? l.filter((x) => typeof x?.a === "string" && typeof x?.q?.es === "string").slice(0, 3) : []; } catch { return []; }
}

/* PR-1 · Lo privado de un cierre: el motivo de la lista y la fecha cercana que dijo la oficina (cifrada). Vive con la nota (op_private, con su RLS) y se borra con ella; nunca va a
   operations, a los avisos ni al Super Admin. Quien guarda ya declaró su acceso; quien lee es el cliente o la oficina de ESA consulta, y la vista del equipo no lo abre. */
export async function guardarCierre(c: PoolClient, opId: string, x: { m: string; fecha?: string | null }): Promise<void> {
  await c.query(`insert into op_private (operation_id, close_code, near_enc) values ($1::bigint, $2, $3) on conflict (operation_id) do update set close_code = excluded.close_code, near_enc = excluded.near_enc, purge_at = null`,
    [opId, x.m, x.fecha ? cifrar(x.fecha) : null]);
}
export async function cierrePrivado(quien: { negocio: string } | { usuario: string }, opId: string): Promise<{ m: string | null; fecha: string | null }> {
  if (soloLectura()) return { m: null, fecha: null };
  const p = (await qAcceso<{ m: string | null; enc: Buffer | null }>(quien, `select close_code as m, near_enc as enc from op_private where operation_id = $1::bigint`, [opId])).rows[0];
  return { m: p?.m ?? null, fecha: descifrar(p?.enc) };
}
