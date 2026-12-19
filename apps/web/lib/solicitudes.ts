import "server-only";
import type { PoolClient } from "pg";
import { cfgSql, valor, valores } from "./config";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { PAUSA_COT } from "./modulo-pausa";
import { horasTxt } from "./plazo-txt";
import { soloLectura } from "./vista-equipo";
import { askServicio, pidePlacaVin, respuestasDe, type Pide, type Respuesta } from "./catalogo-sub";
import { PRE_K, puedePre } from "./oficios-texto";
import { entradaLugar, lugarCita, lugarDe, lugarMio, type EntradaLugar, type Lugar, type LugarVista } from "./lugar-auto";
import { ZONA_GRADOS } from "./punto";

/* Solicitudes de servicio (Fase 4 · bloque 4e). Un solo motor para tres cosas del diseño:
   - pre: pre-estimado con fotos (neg-auto-pre.js / neg-hogar-pre.js): un negocio responde con un RANGO (rng), «hay que
     verlo» (see) o «no lo hacemos» (no); sol_pre_h para responder (24 h de fábrica); el rango vale 7 días y se reserva con un toque.
   - pq: presupuesto a hasta 3 negocios (Hogar, servicios «presupuesto»); sol_pq_h (48 h); elegir uno cierra los otros.
   - em: emergencia 24/7 (Hogar): a todos los Pro 24/7 que llegan a tu casa; el primero que acepta la toma; sol_em_min (15 min).
   9n-6: los tres plazos son de Sistema › Configuración (Hogar y Auto): el motor los lee con cfgSql al enviar (respond_by) y cada
   texto y aviso dice el valor (guardián plazoAbiertoSeLee).
   El servidor decide todo (quién puede, zona, plazos); la pantalla solo muestra. Nada se borra: estados. */
type Q = PoolClient | ReturnType<typeof db>;
type Bi = { es: string; en: string };
type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, NUM = /^[PQE]-\d{1,10}$/;
/* Fechas en los dos idiomas (to_char de Postgres solo sabe inglés: «Fri 13 Nov» saldría en la pantalla en español). */
function fechaBi(iso: string | Date | null, tz: string, hora: boolean): Bi | null {
  if (!iso) return null;
  const d = new Date(iso), o: Intl.DateTimeFormatOptions = { timeZone: tz, weekday: "short", day: "numeric", month: "short", ...(hora ? { hour: "numeric", minute: "2-digit" } : {}) };
  const es = new Intl.DateTimeFormat("es-US", o).formatToParts(d), en = new Intl.DateTimeFormat("en-US", o).formatToParts(d), g = (P: Intl.DateTimeFormatPart[], t: string) => P.find((x) => x.type === t)?.value ?? "";
  const hEs = hora ? ` · ${g(es, "hour")}:${g(es, "minute")} ${g(en, "dayPeriod")}` : "", hEn = hora ? ` · ${g(en, "hour")}:${g(en, "minute")} ${g(en, "dayPeriod")}` : "";
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  return { es: `${cap(g(es, "weekday").replace(".", ""))} ${g(es, "day")} ${g(es, "month").replace(".", "")}${hEs}`, en: `${g(en, "weekday")}, ${g(en, "month")} ${g(en, "day")}${hEn}` };
}
const money = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
export const LUCES = ["ce", "bat", "temp", "abs", "oil", "tpms"];
export const AREAS = ["cocina", "bano", "sotano", "cuarto", "sala", "afuera", "toda"];
export const CUANDO = ["hoy", "sem", "nada"];
/* Qué servicios admiten pre-estimado: la regla común vive en lib/oficios-texto.ts (PRE_K y puedePre, sin server-only). */
export { PRE_K };
const TEL = /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/;

/* El plazo del presupuesto para el aviso al negocio (biz_pq: «responde en {horas}» / «reply within {hours}»). */
async function plazoPq() { const h = await valor("sol_pq_h"); return { horas: horasTxt(h, true), hours: horasTxt(h, false) }; }

/* ── El vehículo o la casa de la persona, y que el negocio trabaje con ellos (lo mismo que el Booking) ── */
type CopiaPV = { placa: string | null; vin: string | null };
async function suyo(c: Q, userId: string, negocio: string, rubro: "auto" | "hogar", pideVeh: Pide = "req", z: number | null = null): Promise<Res<{ veh: { id: string; t: string; mi: number | null } | null; casa: { id: string; dir: string; tenure: string } | null; pv: CopiaPV }>> {
  const at = (await c.query<{ at: Record<string, unknown> | null; fv: string[] | null; name: string }>(`select category_attrs as at, filter_values as fv, name from businesses where id = $1`, [negocio])).rows[0];
  if (!at) return no("Ese negocio no existe.", "That business does not exist.");
  const sinPV: CopiaPV = { placa: null, vin: null };
  if (rubro === "auto") {
    const V = at.at?.veh as string[] | undefined, MK = at.at?.mk as string[] | undefined, noTrabaja = no(`${at.name} no trabaja con tu vehículo.`, `${at.name} does not work on your vehicle.`);
    // B3 · El perfil de la subcategoría del servicio puede pedir el vehículo como opcional o no pedirlo (si no lo pide, no se liga).
    const v = pideVeh === "no" ? undefined : (await c.query<{ id: string; t: string; size: string; make: string; mi: number | null; placa: string | null; vin: string | null }>(
      `select id::text, year || ' ' || make || ' ' || model as t, size, make, mileage as mi, plate as placa, vin from user_vehicles where user_id = $1 and removed_at is null order by is_default desc, created_at desc limit 1`, [userId])).rows[0];
    if (!v) {
      if (pideVeh === "req") return no("Agrega tu vehículo.", "Add your vehicle.");
      // Sin vehículo guardado: el tamaño que eligió (z: 0 carro, 1 SUV o pickup, 2 van) se traduce a su clase y pasa la misma compatibilidad del negocio.
      const tam = z != null ? (["c", "s", "v"] as const)[z] : undefined, cls = tam === "v" ? "s" : tam;
      if (cls && V && !V.includes(cls)) return noTrabaja;
      return { ok: true, veh: null, casa: null, pv: sinPV };
    }
    const cls = v.size === "v" ? "s" : v.size;
    if ((V && !V.includes(cls)) || (MK && v.make !== "otra" && !MK.includes(v.make))) return noTrabaja;
    return { ok: true, veh: { id: v.id, t: v.t, mi: v.mi }, casa: null, pv: { placa: v.placa, vin: v.vin } };
  }
  const h = (await c.query<{ id: string; dir: string; tenure: string; enZona: boolean }>(
    `select h.id::text, concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip) as dir, h.tenure,
            coalesce(a.geo is null or b.geo_publico is null or ST_DWithin(a.geo, b.geo_publico, coalesce(b.service_radius_mi, 20) * 1609.344), true) as "enZona"
       from user_homes h join user_addresses a on a.id = h.address_id join businesses b on b.id = $2
      where h.user_id = $1 and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1`, [userId, negocio])).rows[0];
  if (!h) return no("Agrega tu casa.", "Add your home.");
  if (!h.enZona) return no(`Tu casa queda fuera de la zona de ${at.name}.`, `Your home is outside ${at.name}'s area.`);
  const fv = at.fv ?? [];
  if (h.tenure === "inq" && (fv.includes("dueno") || fv.includes("land")) && !fv.includes("inq")) return no(`${at.name} solo trabaja con dueños de casa.`, `${at.name} only works with homeowners.`);
  return { ok: true, veh: null, casa: { id: h.id, dir: h.dir, tenure: h.tenure }, pv: sinPV };
}

/* ── Pedir un pre-estimado ── */
export type PreIn = { negocio: string; svc: string; luces?: string[]; nota: string; code?: string; cuando: string; area?: string | null; marca?: string; edad?: string; fotos: string[]; clave: string;
  /* B3 · Con perfil de subcategoría: las respuestas a las preguntas del servicio, por posición (la pregunta la pone el servidor), y «va por seguro». */
  resp?: string[]; seguro?: boolean | null;
  /* Sin vehículo guardado: el tamaño elegido en la hoja (0 carro, 1 SUV o pickup, 2 van), para la compatibilidad con el negocio. */
  z?: number | null;
  /* Auto C1 · Servicio a domicilio: dónde está el carro (una dirección guardada suya o una nueva); el servidor la resuelve y mira la zona del negocio. */
  lugar?: EntradaLugar | null };
export async function pedirPre(userId: string, f: PreIn): Promise<Res<{ numero: string }>> {
  if (!UUID.test(String(f?.clave)) || !/^\d{1,18}$/.test(String(f?.svc)) || typeof f.negocio !== "string") return no("Revisa tu solicitud y vuelve a intentarlo.", "Check your request and try again.");
  const nota = String(f.nota ?? "").trim().replace(/\s+/g, " ").slice(0, 400);
  if (TEL.test(nota)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const luces0 = (Array.isArray(f.luces) ? f.luces : []).map(String).filter((z) => LUCES.includes(z)).slice(0, 6);
  const fotos = Array.isArray(f.fotos) ? [...new Set(f.fotos.map(String).filter((x) => UUID.test(x)))] : [];
  if (fotos.length > 6) return no("Hasta 6 fotos.", "Up to 6 photos.");
  const cuando = CUANDO.includes(String(f.cuando)) ? String(f.cuando) : "sem";
  let numero = "", biz = "", svcN: { es: string; en: string } = { es: "", en: "" };
  const r = await tx(async (c): Promise<Res<{ numero: string }>> => {
    const ya = (await c.query<{ number: string }>(`select number from service_requests where user_id = $1 and form->>'clave' = $2`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    const s = (await c.query<{ id: string; k: string; name: Bi; cat: string; city: string; bstatus: string; pausa: boolean; w: string | null }>(
      `select i.id::text, coalesce(i.svc_kind, 'fijo') as k, i.name, i.svc_attrs->>'w' as w, b.category_id as cat, b.city_id as city, b.status as bstatus, coalesce(b.modules_off, '{}'::jsonb) ? 'cot' as pausa from items i join businesses b on b.id = i.business_id
        where i.id = $1::bigint and i.business_id = $2 and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live'`, [f.svc, f.negocio])).rows[0];
    if (!s || s.bstatus !== "active") return no("Ese servicio ya no está.", "That service is no longer available.");
    // 9n · Cotizaciones en pausa (Negocios 360° o el Catálogo por ciudad): el servidor no recibe la solicitud aunque la pantalla vieja siga abierta.
    if (s.pausa) return no(PAUSA_COT.es, PAUSA_COT.en);
    const rubro = s.cat === "NEG-AUTO" ? "auto" : s.cat === "NEG-HOGAR" ? "hogar" : null;
    if (!rubro || !puedePre(rubro, s.k)) return no("Ese servicio tiene precio: resérvalo directo.", "That service has a price: book it directly.");
    // B3 · Lo que pide el perfil de la subcategoría del servicio (del servidor). Sin perfil, como antes: fotos obligatorias y luces del tablero.
    const A = await askServicio(f.negocio, s.id, c);
    if ((A ? A.ask.fotos === "req" : true) && !fotos.length) return no("Agrega al menos una foto o video.", "Add at least one photo or video.");
    const R = respuestasDe(f.resp, A?.preguntas ?? []);
    if (!R.ok) return R;
    const luces = A?.ask.sintomas === false ? [] : luces0;
    if (rubro === "auto" ? !luces.length && nota.length < 10 : nota.length < 10) return no("Cuéntanos qué pasa (al menos 10 letras).", "Tell us what is going on (at least 10 characters).");
    const area = rubro === "hogar" && AREAS.includes(String(f.area)) ? String(f.area) : null;
    if (rubro === "hogar" && !area) return no("Elige dónde es.", "Choose where it is.");
    const z = Number.isInteger(f.z) && (f.z as number) >= 0 && (f.z as number) <= 2 ? (f.z as number) : null;
    const u = await suyo(c, userId, f.negocio, rubro, A?.ask.veh ?? "req", z);
    if (!u.ok) return u;
    // Auto C1 · A domicilio (lo dice el servicio): dónde está el carro, resuelto en el servidor y dentro de la zona del negocio. Va en las columnas de la
    // solicitud (el borrado de cuenta las anula), nunca dentro de form.
    let lugar: Lugar | null = null;
    if (rubro === "auto" && s.w === "dom") {
      if (!f.lugar) return no("Dinos dónde está tu carro.", "Tell us where your car is.");
      const l = await lugarDe(c, userId, f.lugar, f.negocio);
      if (!l.ok) return l;
      lugar = l.lugar;
    }
    // Uno abierto por servicio: si ya lo pediste y está esperando, se abre ese.
    const abierto = (await c.query<{ number: string }>(
      `select r.number from service_requests r join request_targets t on t.request_id = r.id where r.user_id = $1 and r.mode = 'pre' and r.status = 'sent' and t.item_id = $2::bigint`, [userId, s.id])).rows[0];
    if (abierto) return { ok: true, numero: abierto.number };
    numero = `P-${(await c.query<{ n: string }>(`select nextval('service_request_seq')::text as n`)).rows[0]!.n}`;
    const form = { clave: f.clave, svc: s.name, k: s.k, nota, luces, code: rubro === "auto" ? String(f.code ?? "").toUpperCase().replace(/[^A-Z0-9 ,]/g, "").slice(0, 20) || null : null, cuando, area,
      marca: rubro === "hogar" ? String(f.marca ?? "").trim().slice(0, 40) || null : null, edad: rubro === "hogar" ? String(f.edad ?? "").trim().slice(0, 20) || null : null,
      veh: u.veh, casa: u.casa ? { dir: u.casa.dir, tenure: u.casa.tenure } : null,
      ...(A?.ask.seguro && typeof f.seguro === "boolean" ? { seguro: f.seguro } : {}) };
    // Las respuestas y la copia de placa y VIN van en sus columnas (no dentro de form): el borrado de cuenta las anula (mapa de datos). La copia, solo
    // si el perfil del servicio las pide y el vehículo las tiene.
    const pv = pidePlacaVin(A) ? u.pv : { placa: null, vin: null };
    const id = (await c.query<{ id: string }>(
      `insert into service_requests (number, mode, user_id, city_id, category_id, rubro, vehicle_id, home_id, form, respond_by, customer_answers, customer_plate, customer_vin,
                                     address_text, address_ref, address_geom)
       values ($1, 'pre', $2, $3, $4, $5, $6::uuid, $7::uuid, $8::jsonb, now() + make_interval(hours => ${cfgSql("sol_pre_h")}), $9::jsonb, $10, $11,
               $12, $13, case when $14::float8 is not null then st_setsrid(st_point($14::float8, $15::float8), 4326)::geography end) returning id::text`,
      [numero, userId, s.city, s.cat, rubro, u.veh?.id ?? null, u.casa?.id ?? null, JSON.stringify(form), R.v ? JSON.stringify(R.v) : null, pv.placa, pv.vin,
       lugar?.texto ?? null, lugar?.ref ?? null, lugar?.lng ?? null, lugar?.lat ?? null])).rows[0]!.id;
    await c.query(`insert into request_targets (request_id, business_id, item_id) values ($1::bigint, $2, $3::bigint)`, [id, f.negocio, s.id]);
    const ok = await c.query(`update media set owner_kind = 'request', owner_id = $1, sort = array_position($3::uuid[], id) where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [id, userId, fotos]);
    if (ok.rowCount !== fotos.length) { await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
    biz = f.negocio; svcN = { es: s.name.es, en: s.name.en || s.name.es };
    return { ok: true, numero };
  });
  if (r.ok && biz) {
    const cl = (await db().query<{ n: string }>(`select nullif(first_name, '') as n from users where id = $1`, [userId])).rows[0]?.n || { es: "Un cliente", en: "A customer" };
    await (await import("./avisos")).avisarNegocio(biz, "biz_preest", { cliente: cl, svc: svcN }, { href: `/panel/${biz}/hoy?det=sol:${r.numero}`, ref: ["request", r.numero] });
  }
  return r;
}

/* ── Vencer: lo que nadie contestó a tiempo (se llama al mirar la solicitud o el panel; barato: índice parcial) ── */
export async function vencerSolicitudes(f: { userId?: string; negocio?: string } = {}) {
  const L = (await db().query<{ id: string; number: string; uid: string; mode: string; biz: string; negocio: string }>(
    `with v as (update request_targets t set status = 'expired' from service_requests r
                where t.request_id = r.id and t.status = 'sent' and r.status in ('sent', 'answered') and r.mode in ('pre', 'pq') and r.respond_by < now()
                  ${f.userId ? "and r.user_id = $1" : f.negocio ? "and t.business_id = $1" : ""}
                returning t.request_id, t.business_id)
     select r.id::text, r.number, r.user_id::text as uid, r.mode, v.business_id as biz, b.name as negocio from v join service_requests r on r.id = v.request_id join businesses b on b.id = v.business_id`,
    f.userId ? [f.userId] : f.negocio ? [f.negocio] : [])).rows;
  for (const x of L) {
    // La solicitud vence si nadie respondió; si alguno respondió, sigue (presupuesto).
    await db().query(`update service_requests set status = 'expired', updated_at = now() where id = $1::bigint and status = 'sent' and not exists (select 1 from request_targets where request_id = $1::bigint and status in ('rng', 'see', 'no'))`, [x.id]);
    if (x.mode === "pre") await (await import("./avisos")).avisar(x.uid, "preest_exp", { negocio: x.negocio, num: x.number }, { href: `/pre/${x.number}`, ref: ["request", x.number] });
  }
}

/* ── El negocio responde (pre y presupuesto) ── */
export type RespIn = { que: string; lo?: number; hi?: number; inc?: string[]; chg?: string[]; nota?: string; visita?: number | null; dias?: string | null };
export async function responderSolicitud(negocio: string, numero: string, actorId: string, f: RespIn, alGuardar?: AlGuardar): Promise<Res> {
  if (!NUM.test(numero)) return no("Esa solicitud no existe.", "That request does not exist.");
  await vencerSolicitudes({ negocio });
  const que = ["rng", "see", "no"].includes(String(f?.que)) ? (f.que as "rng" | "see" | "no") : null;
  if (!que) return no("Elige qué le respondes.", "Choose your reply.");
  const lo = Math.round(Number(f.lo)), hi = Math.round(Number(f.hi));
  if (que !== "no" && !(lo > 0 && hi >= lo && hi <= 10000000)) return no("Pon el rango: desde y hasta (el «hasta» no puede ser menor).", "Enter the range: from and to (“to” cannot be lower).");
  if (que === "rng" && hi > lo * 4) return no("El rango es muy amplio para un pre-estimado: si no lo puedes cerrar, usa «Hay que verlo».", "The range is too wide: if you cannot narrow it, use “Needs an inspection”.");
  const lim = (L: unknown) => (Array.isArray(L) ? L : []).map((x) => String(x ?? "").trim().replace(/\s+/g, " ").slice(0, 120)).filter((x) => x.length >= 2).slice(0, 5);
  const nota = String(f.nota ?? "").trim().replace(/\s+/g, " ").slice(0, 300);
  if (TEL.test(nota)) return no("Sin teléfonos en la respuesta: el cliente te escribe por Mensajes.", "No phone numbers in the reply: the client writes through Messages.");
  const visita = f.visita == null || f.visita === ("" as never) ? null : Math.round(Number(f.visita));
  if (visita != null && !(visita >= 0 && visita <= 100000)) return no("Revisa el costo de la visita.", "Check the visit fee.");
  let aviso: { uid: string; mode: string; negocio: string } | null = null;
  const r = await txAuditada(alGuardar, async (c): Promise<Res> => {
    const t = (await c.query<{ tid: string; rid: string; st: string; rst: string; mode: string; uid: string; negocio: string }>(
      `select t.id::text as tid, r.id::text as rid, t.status as st, r.status as rst, r.mode, r.user_id::text as uid, b.name as negocio
         from request_targets t join service_requests r on r.id = t.request_id join businesses b on b.id = t.business_id
        where t.business_id = $1 and r.number = $2 for update of t, r`, [negocio, numero])).rows[0];
    if (!t || t.mode === "em") return no("Esa solicitud no existe.", "That request does not exist.");
    if (t.st === "expired") return no("Pasó el plazo para responder.", "The time to reply has passed.");
    if (t.st !== "sent" || !["sent", "answered"].includes(t.rst)) return no("Esta solicitud ya cambió. Actualiza la pantalla.", "This request already changed. Refresh the screen.");
    const reply = que === "no" ? { nota } : { lo, hi, inc: lim(f.inc), chg: lim(f.chg), nota, visita, dias: f.dias ? String(f.dias).slice(0, 20) : null };
    await c.query(`update request_targets set status = $2, reply = $3::jsonb, answered_at = now(), answered_by = $4 where id = $1::bigint`, [t.tid, que, JSON.stringify(reply), actorId]);
    await c.query(`update service_requests set status = 'answered', valid_until = coalesce(valid_until, now() + interval '7 days'), updated_at = now() where id = $1::bigint and status = 'sent'`, [t.rid]);
    aviso = { uid: t.uid, mode: t.mode, negocio: t.negocio };
    return { ok: true };
  });
  if (r.ok && aviso) {
    const a = aviso as { uid: string; mode: string; negocio: string };
    await (await import("./avisos")).avisar(a.uid, a.mode === "pq" ? "pq_resp" : `preest_${que}`, { negocio: a.negocio, num: numero, rango: que === "no" ? "" : `${money(lo)}–${money(hi)}` }, { href: `/pre/${numero}`, ref: ["request", numero] });
  }
  return r;
}

/* ── La persona: cancelar, mandar otra vez ── */
export async function solicitudCliente(userId: string, numero: string, que: "cancelar" | "reenviar"): Promise<Res> {
  if (!NUM.test(numero)) return no("Esa solicitud no existe.", "That request does not exist.");
  await vencerSolicitudes({ userId });
  const r = await tx(async (c): Promise<Res & { biz?: string[]; mode?: string; svc?: { es: string; en: string }; cl?: string; mi?: Record<string, string> }> => {
    const s = (await c.query<{ id: string; st: string; mode: string; svc: string; svc_en: string; cl: string | null; rubro: string; ek: string; lat: number | null; lng: number | null; ciudad: string }>(`select r.id::text, r.status as st, r.mode, coalesce(r.form#>>'{svc,es}', '') as svc, coalesce(nullif(r.form#>>'{svc,en}', ''), r.form#>>'{svc,es}', '') as svc_en, nullif(u.first_name, '') as cl,
      r.rubro, coalesce(r.form->>'ek', '') as ek, st_y(r.address_geom::geometry) as lat, st_x(r.address_geom::geometry) as lng, r.city_id as ciudad
      from service_requests r join users u on u.id = r.user_id where r.user_id = $1 and r.number = $2 for update of r`, [userId, numero])).rows[0];
    if (!s) return no("Esa solicitud no existe.", "That request does not exist.");
    if (que === "cancelar") {
      if (!["sent", "answered"].includes(s.st)) return no("Esta solicitud ya cambió.", "This request already changed.");
      await c.query(`update service_requests set status = 'cancelled', updated_at = now() where id = $1::bigint`, [s.id]);
      await c.query(`update request_targets set status = 'cancelled' where request_id = $1::bigint and status in ('sent', 'rng', 'see')`, [s.id]);
      return { ok: true };
    }
    if (!(s.st === "expired" || (s.mode === "em" && s.st === "nobody"))) return no("Solo se manda otra vez lo que venció.", "Only an expired request can be sent again.");
    // Urgencia (Hogar o Auto, MOTOR_EM): cuenta para el tope del día y los candidatos se calculan otra vez (quien ya no cumple no recibe el aviso; entra
    // quien ahora sí). En Auto desde el punto de la solicitud; en Hogar desde la casa de la persona.
    const rEm = s.mode === "em" ? rubroEm(s.ek) : null;
    if (s.mode === "em" && rEm && rEm === s.rubro) {
      await c.query(`select pg_advisory_xact_lock(hashtext('em:' || $1::text))`, [userId]);
      if ((await c.query(`select 1 from service_requests where user_id = $1 and mode = 'em' and rubro = $2 and status = 'sent' and respond_by > now()`, [userId, rEm])).rowCount) return no("Ya tienes una urgencia buscando quién vaya.", "You already have an emergency looking for help.");
      const tope = await valor("sol_em_dia");
      if ((await urgenciasHoy(c, userId, rEm)) >= tope) return topeDia(tope, rEm);
      const L = MOTOR_EM[rEm].lugar === "casa" ? await candEm(c, userId, s.ek)
        : s.lat != null && s.lng != null ? await candEm(c, userId, s.ek, { lat: Number(s.lat), lng: Number(s.lng), ciudad: s.ciudad }) : [];
      if (!L.length) return rEm === "auto" ? NADIE_AUTO : NADIE_HOGAR;
      await c.query(`update service_requests set status = 'sent', respond_by = now() + make_interval(mins => ${cfgSql("sol_em_min")}), updated_at = now(),
                       form = jsonb_set(form, '{re}', (case when jsonb_typeof(form->'re') = 'array' then form->'re' else '[]'::jsonb end) || to_jsonb(now())) where id = $1::bigint`, [s.id]);
      let k = (await c.query<{ n: number }>(`select count(*)::int as n from request_targets where request_id = $1::bigint`, [s.id])).rows[0]!.n;
      const B: string[] = [];
      for (const x of L) {
        const u = await c.query(`update request_targets set status = 'sent', notified_at = now(), item_id = $3::bigint where request_id = $1::bigint and business_id = $2 and status = 'expired'`, [s.id, x.id, x.item]);
        if (!u.rowCount) {
          const n = await c.query(`insert into request_targets (request_id, business_id, item_id, sort) select $1::bigint, $2, $3::bigint, $4 where not exists (select 1 from request_targets where request_id = $1::bigint and business_id = $2)`, [s.id, x.id, x.item, k++]);
          if (!n.rowCount) continue;
        }
        B.push(x.id);
      }
      return { ok: true, biz: B, mode: s.mode, svc: { es: s.svc, en: s.svc_en }, cl: s.cl ?? undefined, mi: Object.fromEntries(L.map((x) => [x.id, x.millas != null ? String(x.millas) : "—"])) };
    }
    await c.query(`update service_requests set status = 'sent', respond_by = now() + case when mode = 'pq' then make_interval(hours => ${cfgSql("sol_pq_h")}) when mode = 'em' then make_interval(mins => ${cfgSql("sol_em_min")}) else make_interval(hours => ${cfgSql("sol_pre_h")}) end, updated_at = now() where id = $1::bigint`, [s.id]);
    const B = (await c.query<{ b: string }>(`update request_targets set status = 'sent', notified_at = now() where request_id = $1::bigint and status = 'expired' returning business_id as b`, [s.id])).rows.map((x) => x.b);
    return { ok: true, biz: B, mode: s.mode, svc: { es: s.svc, en: s.svc_en }, cl: s.cl ?? undefined };
  });
  const millasDe: Record<string, string> = (r.ok && "mi" in r && r.mi) || {};
  if (r.ok && "biz" in r && r.biz?.length) for (const b of r.biz) await (await import("./avisos")).avisarNegocio(b, r.mode === "pq" ? "biz_pq" : r.mode === "em" ? "biz_em" : "biz_preest", { cliente: r.cl ?? { es: "Un cliente", en: "A customer" }, svc: r.svc ?? { es: "", en: "" }, que: r.svc ?? { es: "", en: "" }, mi: millasDe[b] ?? "—", ...(r.mode === "pq" ? await plazoPq() : {}) }, { href: `/panel/${b}/hoy?det=sol:${numero}`, ref: ["request", numero] });
  return r.ok ? { ok: true } : r;
}

/* ── Lo que ve la persona ── */
export type Destino = { negocio: { id: string; nombre: string; telefono: string | null; foto: string | null; quien: string | null }; item: string | null; st: string; reply: { lo?: number; hi?: number; inc?: string[]; chg?: string[]; nota?: string; visita?: number | null; dias?: string | null } | null;
  at: string | null; diag: { id: string; name: Bi; cents: number; cred: boolean } | null; resp: number; precio: number | null; dias: [number, number] | null; eta: number | null; recargo: number };
export type SolicitudVista = {
  numero: string; mode: "pre" | "pq" | "em"; rubro: "auto" | "hogar"; st: string; enviada: string; vence: Bi | null; valida: Bi | null; svc: Bi; k: string;
  /* 9n-6 · El plazo de Configuración de este tipo (pre y pq en horas, em en minutos): «Nadie respondió en 48 h», «Nadie aceptó en 15 minutos». */
  plazo: number;
  form: { nota: string; luces: string[]; code: string | null; cuando: string; area: string | null; marca: string | null; edad: string | null; veh: { t: string; mi: number | null } | null; casa: { dir: string } | null; areas?: string[]; medidas?: string | null; acceso?: string | null; ek?: string | null;
    /* B3 · respuestas a las preguntas del servicio y «va por seguro» (null = no se preguntó); placa y VIN: la copia guardada al pedirla (solo si el perfil los pide); la persona siempre ve los suyos, el negocio solo mientras su destino sigue vivo. */
    resp?: Respuesta[]; seguro?: boolean | null; placa?: string | null; vin?: string | null;
    /* Urgencia de Auto: el destino del remolque (texto corto, sin teléfonos), de su columna (service_requests.tow_dest). */
    dest?: string | null };
  linea911: Bi;
  /* Auto: dónde está el carro (la persona dueña lo ve completo; lugarMio). */
  lugar?: Lugar | null;
  fotos: string[]; destinos: Destino[]; otros: { id: string; nombre: string; foto: string | null; meta: string }[]; cita: string | null;
};
export async function solicitudVista(userId: string, numero: string): Promise<SolicitudVista | null> {
  if (!NUM.test(numero)) return null;
  await vencerSolicitudes({ userId });
  await vencerEmergencias({ userId });
  const s = (await db().query<{ id: string; mode: SolicitudVista["mode"]; rubro: SolicitudVista["rubro"]; st: string; enviada: string; vence: Date | null; valida: Date | null; tz: string; form: Record<string, unknown>; cat: string; city: string; cita: string | null;
    resp: Respuesta[] | null; placa: string | null; vin: string | null; dest: string | null }>(
    `select r.id::text, r.mode, r.rubro, r.status as st, to_char(r.created_at at time zone c.timezone, 'FMHH12:MI AM') as enviada,
            r.respond_by as vence, r.valid_until as valida, c.timezone as tz, r.form, r.category_id as cat, r.city_id as city,
            r.customer_answers as resp, r.customer_plate as placa, r.customer_vin as vin, r.tow_dest as dest,
            (select number from operations where id = r.operation_id) as cita
       from service_requests r join cities c on c.id = r.city_id where r.user_id = $1 and r.number = $2`, [userId, numero])).rows[0];
  if (!s) return null;
  const D = (await db().query<Destino & { bid: string; k: string; svc: Bi }>(
    `select jsonb_build_object('id', b.id, 'nombre', b.name, 'telefono', b.phone, 'foto', b.logo_url,
              'quien', (select display_name from business_members m where m.business_id = b.id and m.kind = 'owner' and m.status = 'active' limit 1)) as negocio,
            t.item_id::text as item, t.status as st, t.reply, to_char(t.answered_at at time zone 'America/New_York', 'FMHH12:MI AM') as at, i.svc_kind as k, i.name as svc,
            (select jsonb_build_object('id', d.id::text, 'name', d.name, 'cents', d.price_cents, 'cred', coalesce((d.svc_attrs->>'cred')::boolean, false)) from items d
              where d.business_id = b.id and d.module = 'svc' and d.removed_at is null and d.sell and d.status = 'live' and d.svc_kind in ('diag', 'visita') order by d.price_cents limit 1) as diag,
            coalesce((select response_min from booking_policies where business_id = b.id), 30) as resp, i.price_cents as precio,
            case when i.svc_attrs ? 'days' then array[(i.svc_attrs->'days'->>0)::int, (i.svc_attrs->'days'->>1)::int] end as dias,
            (select emergency_eta_min from trade_settings where business_id = b.id) as eta, coalesce((i.svc_attrs->>'sur')::int, 0) as recargo
       from request_targets t join businesses b on b.id = t.business_id left join items i on i.id = t.item_id where t.request_id = $1::bigint order by t.sort, t.id`, [s.id])).rows;
  const f = s.form as Record<string, never>;
  const fotos = (await db().query<{ url: string }>(`select url from media where owner_kind = 'request' and owner_id = $1 and status = 'visible' order by sort`, [s.id])).rows.map((x) => x.url);
  // «No lo hacen» o sin respuesta: otros negocios de la ciudad que sí lo hacen (Pro primero, con servicios de estimado).
  const otros = D.every((d) => ["no", "expired"].includes(d.st)) ? (await db().query<{ id: string; nombre: string; foto: string | null; meta: string }>(
    `select b.id, b.name as nombre, b.logo_url as foto, coalesce(case when b.works_from_home then null else b.address end, '') as meta from businesses b left join business_stats_cache st on st.business_id = b.id
      where b.category_id = $1 and b.city_id = $2 and b.status = 'active' and not (b.id = any($3::text[]))
        and exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.svc_kind = any($4::text[]))
      order by (coalesce(st.plan, 'free') = 'pro') desc, b.name limit 3`, [s.cat, s.city, D.map((d) => d.negocio.id), PRE_K[s.rubro]])).rows : [];
  const P = await valores("sol_pre_h", "sol_pq_h", "sol_em_min");
  return { numero, mode: s.mode, rubro: s.rubro, st: s.st, enviada: s.enviada, plazo: s.mode === "em" ? P.sol_em_min : s.mode === "pq" ? P.sol_pq_h : P.sol_pre_h, vence: fechaBi(s.vence, s.tz, true), valida: fechaBi(s.valida, s.tz, false), svc: (f.svc as unknown as Bi) ?? { es: "", en: "" }, k: String(f.k ?? ""),
    form: { nota: String(f.nota ?? ""), luces: (f.luces as unknown as string[]) ?? [], code: (f.code as unknown as string) ?? null, cuando: String(f.cuando ?? "sem"), area: (f.area as unknown as string) ?? null, marca: (f.marca as unknown as string) ?? null, edad: (f.edad as unknown as string) ?? null,
      veh: (f.veh as unknown as { t: string; mi: number | null }) ?? null, casa: (f.casa as unknown as { dir: string }) ?? null, areas: (f.areas as unknown as string[]) ?? [], medidas: (f.medidas as unknown as string) ?? null, acceso: (f.acceso as unknown as string) ?? null, ek: (f.ek as unknown as string) ?? null,
      resp: s.resp ?? [], seguro: typeof f.seguro === "boolean" ? f.seguro : null, placa: s.placa, vin: s.vin, dest: s.dest },
    linea911: s.rubro === "auto" && s.mode === "em" ? LINE911_AUTO : LINE911,
    lugar: s.rubro === "auto" ? await lugarMio(db(), userId, { solicitudId: s.id }) : null,
    fotos, destinos: D.map(({ bid: _b, k: _k, svc: _s, ...d }) => d), otros, cita: s.cita };
}

/* ── El panel: las que esperan respuesta (Hoy) y el detalle ── */
export type SolFila = { numero: string; mode: string; quien: string; svc: Bi; st: string; hace: number; vence: Bi; veh: string | null; casa: string | null };
export async function solicitudesPanel(negocio: string): Promise<SolFila[]> {
  await vencerSolicitudes({ negocio });
  return (await db().query<Omit<SolFila, "vence"> & { vence: Date; tz: string }>(
    `select /* pantalla */ r.number as numero, r.mode, coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as quien, r.form->'svc' as svc, t.status as st,
            floor(extract(epoch from now() - t.notified_at) / 60)::int as hace, r.respond_by as vence, ci.timezone as tz,
            r.form#>>'{veh,t}' as veh, r.form#>>'{casa,dir}' as casa
       from request_targets t join service_requests r on r.id = t.request_id join users u on u.id = r.user_id join cities ci on ci.id = r.city_id
      where t.business_id = $1 and t.status = 'sent' and r.status in ('sent', 'answered') and r.mode in ('pre', 'pq') order by r.respond_by limit 30`, [negocio])).rows
    .map(({ tz, vence, ...x }) => ({ ...x, vence: fechaBi(vence, tz, true)! }));
}
/* Auto C1 · lugar: dónde está el carro de un pre-estimado a domicilio, por lugarCita (zona aproximada y millas; exacto solo con la cita confirmada de
   este negocio y fuera de la vista del equipo). null = no es a domicilio. */
export type SolPanel = SolFila & { form: SolicitudVista["form"]; fotos: string[]; reply: Destino["reply"]; otros: number; lugar: LugarVista | null };
export async function solicitudPanel(negocio: string, numero: string): Promise<SolPanel | null> {
  if (!NUM.test(numero)) return null;
  await vencerSolicitudes({ negocio });
  const r = (await db().query<Omit<SolFila, "vence"> & { vence: Date; tz: string; id: string; form: Record<string, unknown>; reply: Destino["reply"]; otros: number; resp: Respuesta[] | null; placa: string | null; vin: string | null }>(
    `select /* pantalla */ r.id::text, r.number as numero, r.mode, coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as quien, r.form->'svc' as svc, t.status as st,
            floor(extract(epoch from now() - t.notified_at) / 60)::int as hace, r.respond_by as vence, ci.timezone as tz,
            r.form#>>'{veh,t}' as veh, r.form#>>'{casa,dir}' as casa, r.form, t.reply, (select count(*)::int - 1 from request_targets x where x.request_id = r.id) as otros,
            r.customer_answers as resp,
            -- La copia de placa y VIN solo para el negocio cuyo destino sigue vivo (no el que quedó cerrado, vencido o fuera) y nunca en la vista del equipo.
            case when t.status in ('sent', 'rng', 'see') and not $3::boolean then r.customer_plate end as placa,
            case when t.status in ('sent', 'rng', 'see') and not $3::boolean then r.customer_vin end as vin
       from request_targets t join service_requests r on r.id = t.request_id join users u on u.id = r.user_id join cities ci on ci.id = r.city_id
      where t.business_id = $1 and r.number = $2 and r.mode in ('pre', 'pq')`, [negocio, numero, soloLectura()])).rows[0];
  if (!r) return null;
  // 9n-23 · En la vista del equipo (solo lectura) mirarla no la marca vista por el negocio.
  if (!soloLectura()) await db().query(`update request_targets set seen_at = coalesce(seen_at, now()) where business_id = $1 and request_id = $2::bigint`, [negocio, r.id]);
  const f = r.form as Record<string, never>;
  const fotos = (await db().query<{ url: string }>(`select url from media where owner_kind = 'request' and owner_id = $1 and status = 'visible' order by sort`, [r.id])).rows.map((x) => x.url);
  const lugar = r.mode === "pre" ? await lugarCita(db(), { negocio, solicitudId: r.id }) : null;
  const { id: _i, form: _f, tz, vence, resp, placa, vin, ...rest } = r;
  return { ...rest, vence: fechaBi(vence, tz, true)!, fotos, lugar, form: { nota: String(f.nota ?? ""), luces: (f.luces as unknown as string[]) ?? [], code: (f.code as unknown as string) ?? null, cuando: String(f.cuando ?? "sem"), area: (f.area as unknown as string) ?? null, marca: (f.marca as unknown as string) ?? null, edad: (f.edad as unknown as string) ?? null,
    veh: (f.veh as unknown as { t: string; mi: number | null }) ?? null, casa: (f.casa as unknown as { dir: string }) ?? null,
    // 9n-23 · En la vista del equipo (solo lectura) las respuestas libres no salen, como la nota privada.
    resp: soloLectura() ? [] : resp ?? [], seguro: typeof f.seguro === "boolean" ? f.seguro : null, placa, vin } };
}

/* ── Reservar con el pre-estimado (lo llama el Booking dentro de su transacción): debe ser de la persona, de ese negocio,
   con rango o «hay que verlo», y vigente. Marca la solicitud como usada y deja el rango en la cita. ── */
export async function usarPre(c: PoolClient, userId: string, numero: string, negocio: string): Promise<{ num: string; lo: number; hi: number; fotos: string[]; nota: string; lugar: Lugar | null } | null> {
  if (!NUM.test(numero)) return null;
  // Auto C1 · El lugar del carro de un pre-estimado a domicilio viaja a la cita (de la persona dueña: es la misma solicitud).
  const t = (await c.query<{ rid: string; tid: string; reply: { lo: number; hi: number }; nota: string; texto: string | null; ref: string | null; lat: number | null; lng: number | null; ciudad: string | null }>(
    `select r.id::text as rid, t.id::text as tid, t.reply, coalesce(r.form->>'nota', '') as nota, r.address_text as texto, r.address_ref as ref,
            st_y(r.address_geom::geometry) as lat, st_x(r.address_geom::geometry) as lng, r.city_id as ciudad from service_requests r join request_targets t on t.request_id = r.id
      where r.user_id = $1 and r.number = $2 and t.business_id = $3 and t.status in ('rng', 'see') and r.status = 'answered' and r.valid_until > now() for update of r, t`, [userId, numero, negocio])).rows[0];
  if (!t) return null;
  await c.query(`update request_targets set status = 'used' where id = $1::bigint`, [t.tid]);
  await c.query(`update service_requests set status = 'used', updated_at = now() where id = $1::bigint`, [t.rid]);
  // Presupuesto: los otros negocios se cierran (y se les avisa después).
  await c.query(`update request_targets set status = 'closed' where request_id = $1::bigint and id <> $2::bigint and status in ('sent', 'rng', 'see')`, [t.rid, t.tid]);
  const fotos = (await c.query<{ url: string }>(`select url from media where owner_kind = 'request' and owner_id = $1 and status = 'visible' order by sort`, [t.rid])).rows.map((x) => x.url);
  const lugar = t.texto != null && t.lat != null && t.lng != null ? { texto: t.texto, ref: t.ref, lat: Number(t.lat), lng: Number(t.lng), ciudad: t.ciudad } : null;
  return { num: numero, lo: t.reply.lo, hi: t.reply.hi, fotos, nota: t.nota, lugar };
}
export async function ligarCita(numero: string, opNumero: string) {
  await db().query(`update service_requests set operation_id = (select id from operations where number = $2) where number = $1`, [numero, opNumero]);
  const L = (await db().query<{ b: string; cl: string | null }>(`select t.business_id as b, nullif(u.first_name, '') as cl from request_targets t join service_requests r on r.id = t.request_id join users u on u.id = r.user_id
    where r.number = $1 and r.mode = 'pq' and t.status = 'closed'`, [numero])).rows;
  for (const x of L) await (await import("./avisos")).avisarNegocio(x.b, "pq_cerrado", { cliente: x.cl ?? { es: "El cliente", en: "The customer" }, num: numero }, { ref: ["request", numero] });
}

/* Para el Booking: el pre-estimado o presupuesto vigente que la persona trae (solo lectura; usarPre lo confirma al enviar). */
export async function preVigente(userId: string, numero: string, negocio: string): Promise<{ num: string; lo: number; hi: number; nota: string; mode: string; lugar: boolean } | null> {
  if (!NUM.test(numero)) return null;
  // lugar: el pre-estimado ya trae dónde está el carro (a domicilio); al reservar con él, el servidor lo reutiliza (usarPre) y la pantalla no lo vuelve a pedir.
  return (await db().query<{ num: string; lo: number; hi: number; nota: string; mode: string; lugar: boolean }>(
    `select r.number as num, (t.reply->>'lo')::int as lo, (t.reply->>'hi')::int as hi, coalesce(r.form->>'nota', '') as nota, r.mode, (r.address_geom is not null) as lugar from service_requests r join request_targets t on t.request_id = r.id
      where r.user_id = $1 and r.number = $2 and t.business_id = $3 and t.status in ('rng', 'see') and r.status = 'answered' and r.valid_until > now()`, [userId, numero, negocio])).rows[0] ?? null;
}

/* ── Presupuesto a hasta 3 (Hogar, servicios «presupuesto»): candidatos y pedir ── */
export const AREAS_PQ = ["cocina", "bano", "sotano", "techo", "afuera", "toda"];
export type CandPq = { id: string; nombre: string; foto: string | null; item: string; visita: number; ok: boolean; millas: number | null; dias: [number, number] | null };
/* Negocios Pro de Hogar con un servicio «presupuesto» del mismo tipo de trabajo (comparten subcategoría con el de la ficha);
   el de la ficha primero; los que no llegan a la casa salen marcados y no se pueden elegir. */
export async function candidatosPq(userId: string | null, negocio: string, svc: string): Promise<CandPq[]> {
  if (!/^\d{1,18}$/.test(svc)) return [];
  return (await db().query<CandPq>(
    `with o as (select b.subcategory_ids as subs, b.city_id from businesses b join items i on i.business_id = b.id where b.id = $1 and i.id = $2::bigint and i.svc_kind = 'pres' and b.category_id = 'NEG-HOGAR'),
          casa as (select a.geo from user_homes h join user_addresses a on a.id = h.address_id where h.user_id = $3::uuid and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1)
     select b.id, b.name as nombre, b.logo_url as foto, p.id::text as item, p.price_cents as visita,
            coalesce((select a.geo is null or b.geo_publico is null or ST_DWithin(a.geo, b.geo_publico, coalesce(b.service_radius_mi, 20) * 1609.344) from casa a), true) as ok,
            (select round((ST_Distance(a.geo, b.geo_publico) / 1609.344)::numeric, 1)::float from casa a where a.geo is not null and b.geo_publico is not null) as millas,
            case when p.svc_attrs ? 'days' then array[(p.svc_attrs->'days'->>0)::int, (p.svc_attrs->'days'->>1)::int] end as dias
       from o, businesses b left join business_stats_cache st on st.business_id = b.id
       join lateral (select i.id, i.price_cents, i.svc_attrs from items i where i.business_id = b.id and i.module = 'svc' and i.svc_kind = 'pres' and i.removed_at is null and i.sell and i.status = 'live'
                      order by (i.id = $2::bigint) desc, i.sort, i.id limit 1) p on true
      where b.category_id = 'NEG-HOGAR' and b.status = 'active' and b.city_id = o.city_id and not (coalesce(b.modules_off, '{}'::jsonb) ? 'cot') and (b.id = $1 or (coalesce(st.plan, 'free') = 'pro' and b.subcategory_ids && o.subs))
      order by (b.id = $1) desc, ok desc, b.name limit 12`, [negocio, svc, userId])).rows;
}

export type PqIn = { negocio: string; svc: string; negocios: string[]; areas?: string[]; nota: string; medidas?: string; fotos: string[]; clave: string };
export async function pedirPq(userId: string, f: PqIn): Promise<Res<{ numero: string }>> {
  if (!UUID.test(String(f?.clave)) || !/^\d{1,18}$/.test(String(f?.svc)) || typeof f.negocio !== "string") return no("Revisa tu solicitud y vuelve a intentarlo.", "Check your request and try again.");
  const nota = String(f.nota ?? "").trim().replace(/\s+/g, " ").slice(0, 500), medidas = String(f.medidas ?? "").trim().slice(0, 60);
  if (TEL.test(nota) || TEL.test(medidas)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  if (nota.length < 10) return no("Cuéntales qué quieres hacer (al menos 10 letras).", "Tell them what you want done (at least 10 characters).");
  const fotos = Array.isArray(f.fotos) ? [...new Set(f.fotos.map(String).filter((x) => UUID.test(x)))] : [];
  if (!fotos.length) return no("Agrega al menos una foto.", "Add at least one photo.");
  if (fotos.length > 6) return no("Hasta 6 fotos.", "Up to 6 photos.");
  const sel = Array.isArray(f.negocios) ? [...new Set(f.negocios.map(String))] : [];
  if (!sel.length) return no("Elige al menos un negocio.", "Pick at least one business.");
  if (sel.length > 3) return no("Hasta 3 negocios.", "Up to 3 businesses.");
  const areas = (Array.isArray(f.areas) ? f.areas : []).map(String).filter((x) => AREAS_PQ.includes(x)).slice(0, 6);
  if ((await db().query(`select 1 from businesses where id = $1 and coalesce(modules_off, '{}'::jsonb) ? 'cot'`, [f.negocio])).rowCount) return no(PAUSA_COT.es, PAUSA_COT.en);
  const C = await candidatosPq(userId, f.negocio, f.svc);
  const elegidos = sel.map((id) => C.find((x) => x.id === id));
  if (elegidos.some((x) => !x)) return no("Uno de esos negocios ya no recibe presupuestos.", "One of those businesses no longer takes estimate requests.");
  if (elegidos.some((x) => !x!.ok)) return no("Uno de esos negocios no llega hasta tu casa.", "One of those businesses does not reach your home.");
  let numero = "";
  const r = await tx(async (c): Promise<Res<{ numero: string }>> => {
    const ya = (await c.query<{ number: string }>(`select number from service_requests where user_id = $1 and form->>'clave' = $2`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    const s = (await c.query<{ id: string; name: Bi; city: string }>(`select i.id::text, i.name, b.city_id as city from items i join businesses b on b.id = i.business_id where i.id = $1::bigint and i.business_id = $2`, [f.svc, f.negocio])).rows[0];
    if (!s) return no("Ese servicio ya no está.", "That service is no longer available.");
    // 9n · Cotizaciones: ninguno de los elegidos la tiene en pausa (puede haberse pausado entre elegir y enviar).
    if ((await c.query(`select 1 from businesses where id = any($1::text[]) and coalesce(modules_off, '{}'::jsonb) ? 'cot'`, [elegidos.map((x) => x!.id)])).rowCount) return no("Uno de esos negocios ya no recibe presupuestos.", "One of those businesses no longer takes estimate requests.");
    const casa = (await c.query<{ id: string; dir: string; tenure: string }>(
      `select h.id::text, concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip) as dir, h.tenure from user_homes h join user_addresses a on a.id = h.address_id
        where h.user_id = $1 and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1`, [userId])).rows[0];
    if (!casa) return no("Agrega tu casa.", "Add your home.");
    numero = `Q-${(await c.query<{ n: string }>(`select nextval('service_request_seq')::text as n`)).rows[0]!.n}`;
    const form = { clave: f.clave, svc: s.name, k: "pres", nota, areas, medidas: medidas || null, cuando: "sem", casa: { dir: casa.dir, tenure: casa.tenure } };
    const id = (await c.query<{ id: string }>(
      `insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, respond_by) values ($1, 'pq', $2, $3, 'NEG-HOGAR', 'hogar', $4::uuid, $5::jsonb, now() + make_interval(hours => ${cfgSql("sol_pq_h")})) returning id::text`,
      [numero, userId, s.city, casa.id, JSON.stringify(form)])).rows[0]!.id;
    let k = 0;
    for (const x of elegidos) await c.query(`insert into request_targets (request_id, business_id, item_id, sort) values ($1::bigint, $2, $3::bigint, $4)`, [id, x!.id, x!.item, k++]);
    const ok = await c.query(`update media set owner_kind = 'request', owner_id = $1, sort = array_position($3::uuid[], id) where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [id, userId, fotos]);
    if (ok.rowCount !== fotos.length) { await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
    return { ok: true, numero };
  });
  if (r.ok && numero) {
    const cl = (await db().query<{ n: string }>(`select nullif(first_name, '') as n from users where id = $1`, [userId])).rows[0]?.n || { es: "Un cliente", en: "A customer" };
    const svc = (await db().query<{ s: string; e: string }>(`select form#>>'{svc,es}' as s, coalesce(nullif(form#>>'{svc,en}', ''), form#>>'{svc,es}', '') as e from service_requests where number = $1`, [numero])).rows[0];
    for (const x of elegidos) await (await import("./avisos")).avisarNegocio(x!.id, "biz_pq", { cliente: cl, svc: { es: svc?.s ?? "", en: svc?.e ?? "" }, ...(await plazoPq()) }, { href: `/panel/${x!.id}/hoy?det=sol:${numero}`, ref: ["request", numero] });
  }
  return r;
}

/* ── Emergencia 24/7: un solo motor para Hogar y Auto. Diseño neg-hogar-mas.js (Hogar) y, para Auto, como Urgently y Honk (la grúa o el auxilio
   que llega a donde está el carro; el candidato ve la zona y las millas, el punto exacto solo el que acepta) y el despacho de Uber (los más cerca
   primero, el primero que acepta la toma). A TODOS los Pro con 24/7 que hacen ese trabajo y llegan al lugar; el primero que acepta la toma
   (update … where accepted_business_id is null: gana uno, sin carreras) y se vuelve una visita «va en camino»; nadie a tiempo → «nadie disponible».
   No se retiene tarjeta: se paga al negocio al terminar, al precio de su servicio. La línea del 911 nunca se suaviza. ── */
export const LINE911: Bi = { es: "Si huele a gas, hay chispas o humo, sal de la casa y llama al 911.", en: "If you smell gas, see sparks or smoke, leave the house and call 911." };
export const LINE911_AUTO: Bi = { es: "Si hay heridos o el carro estorba en la vía, llama primero al 911.", en: "If anyone is hurt or the car is blocking traffic, call 911 first." };
export const EMER: Record<string, [string, string, string[]]> = {
  "e:fuga": ["Fuga que no para", "Leak that won’t stop", ["NEG-HOGAR-02", "NEG-HOGAR-03", "NEG-HOGAR-04"]],
  "e:calef": ["Sin calefacción", "No heat", ["NEG-HOGAR-06", "NEG-HOGAR-07"]],
  "e:luz": ["Chispas o sin luz", "Sparks or no power", ["NEG-HOGAR-05"]],
  "e:tapado": ["Inodoro o drenaje desbordado", "Toilet or drain overflowing", ["NEG-HOGAR-03", "NEG-HOGAR-02"]],
  "e:cerrado": ["Te quedaste afuera", "Locked out", ["NEG-HOGAR-52"]],
  "e:tormenta": ["Daño por tormenta", "Storm damage", ["NEG-HOGAR-01", "NEG-HOGAR-23", "NEG-HOGAR-36"]],
};
/* Urgencias de Auto: la clave (el negocio las marca en su servicio de grúa con svc_attrs.sym), el rótulo y las subcategorías que las atienden. */
export const EMER_AUTO: Record<string, [string, string, string[]]> = {
  "u:grua": ["Remolque", "Tow", ["NEG-AUTO-34"]],
  "u:ponch": ["Ponchadura", "Flat tire", ["NEG-AUTO-35"]],
  "u:gas": ["Sin gasolina", "Out of gas", ["NEG-AUTO-35"]],
  "u:corr": ["Paso de corriente", "Jump start", ["NEG-AUTO-15", "NEG-AUTO-35"]],
  "u:llave": ["Abrir el carro", "Car lockout", ["NEG-AUTO-33"]],
};
/* El registro del motor por rubro: el rubro sale del prefijo de la clave del tipo («e:» Hogar, «u:» Auto). */
export type RubroEm = "hogar" | "auto";
export const MOTOR_EM: Record<RubroEm, { cat: string; k: string; tipos: Record<string, [string, string, string[]]>; linea: Bi; lugar: "casa" | "punto" }> = {
  hogar: { cat: "NEG-HOGAR", k: "emer", tipos: EMER, linea: LINE911, lugar: "casa" },
  auto: { cat: "NEG-AUTO", k: "grua", tipos: EMER_AUTO, linea: LINE911_AUTO, lugar: "punto" },
};
export const rubroEm = (ek: unknown): RubroEm | null => {
  const k = String(ek ?? "");
  return k.startsWith("e:") && EMER[k] ? "hogar" : k.startsWith("u:") && EMER_AUTO[k] ? "auto" : null;
};
const tipoEm = (ek: string) => { const r = rubroEm(ek); return r ? MOTOR_EM[r].tipos[ek]! : null; };
const NADIE_AUTO = no("Nadie 24/7 llega a donde estás. Llama directo.", "No 24/7 business reaches where you are. Call one directly.");

export type CandEm = { id: string; nombre: string; foto: string | null; telefono: string | null; item: string; salida: number; recargo: number; eta: number; millas: number | null };
type PuntoEm = { lat: number; lng: number; ciudad: string | null };
async function candEm(c: Q, userId: string, ek: string, punto?: PuntoEm | null): Promise<CandEm[]> {
  const r = rubroEm(ek);
  if (!r) return [];
  if (r === "auto") {
    // Auto: activos, Pro, con 24/7, con ubicación, de la misma ciudad que el punto, cuya zona lo cubre y con un servicio de grúa vivo, con precio de salida, que atiende
    // ese tipo (sus claves «u:»; sin ninguna, los de sus subcategorías). Los más cerca primero, luego el tiempo estimado; como mucho sol_em_max_neg.
    if (!punto?.ciudad) return [];
    return (await c.query<CandEm>(
      `with p as (select st_setsrid(st_point($1::float8, $2::float8), 4326)::geography as g)
       select b.id, b.name as nombre, b.logo_url as foto, b.phone as telefono, i.id::text as item, i.price_cents as salida, coalesce((i.svc_attrs->>'sur')::int, 0) as recargo,
              coalesce(t.emergency_eta_min, 60) as eta, round((ST_Distance(p.g, b.geo_publico) / 1609.344)::numeric, 1)::float as millas
         from p, businesses b join trade_settings t on t.business_id = b.id left join business_stats_cache st on st.business_id = b.id
         join lateral (select i.id, i.price_cents, i.svc_attrs from items i
                        where i.business_id = b.id and i.module = 'svc' and i.svc_kind = 'grua' and i.removed_at is null and i.sell and i.status = 'live' and i.price_cents > 0
                          and case when exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(i.svc_attrs->'sym') = 'array' then i.svc_attrs->'sym' else '[]'::jsonb end) s where s like 'u:%')
                                   then i.svc_attrs->'sym' ? $3 else b.subcategory_ids && $4::text[] end
                        order by (coalesce(i.svc_attrs->'sym', '[]'::jsonb) ? $3) desc, i.price_cents limit 1) i on true
        where b.category_id = 'NEG-AUTO' and b.status = 'active' and t.h24 and coalesce(st.plan, 'free') = 'pro' and b.geo is not null and b.city_id = $5
          and ST_DWithin(p.g, b.geo_publico, coalesce(b.service_radius_mi, 20) * 1609.344)
        order by millas, eta, b.id limit ${cfgSql("sol_em_max_neg")}`, [punto.lng, punto.lat, ek, EMER_AUTO[ek]![2], punto.ciudad])).rows;
  }
  const e = EMER[ek]!;
  return (await c.query<CandEm>(
    `with casa as (select a.geo, a.city_id from user_homes h join user_addresses a on a.id = h.address_id where h.user_id = $1 and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1)
     select b.id, b.name as nombre, b.logo_url as foto, b.phone as telefono, i.id::text as item, i.price_cents as salida, coalesce((i.svc_attrs->>'sur')::int, 0) as recargo, coalesce(t.emergency_eta_min, 60) as eta,
            (select round((ST_Distance(a.geo, b.geo_publico) / 1609.344)::numeric, 1)::float from casa a where a.geo is not null and b.geo_publico is not null) as millas
       from businesses b join trade_settings t on t.business_id = b.id left join business_stats_cache st on st.business_id = b.id
       join lateral (select i.id, i.price_cents, i.svc_attrs from items i where i.business_id = b.id and i.module = 'svc' and i.svc_kind = 'emer' and i.removed_at is null and i.sell and i.status = 'live'
                       and (not (i.svc_attrs ? 'sym') or i.svc_attrs->'sym' ? $2) order by i.price_cents limit 1) i on true
      where b.category_id = 'NEG-HOGAR' and b.status = 'active' and t.h24 and coalesce(st.plan, 'free') = 'pro' and b.subcategory_ids && $3::text[]
        and exists (select 1 from casa a where a.geo is null or b.geo_publico is null or ST_DWithin(a.geo, b.geo_publico, coalesce(b.service_radius_mi, 20) * 1609.344))
      order by eta, salida limit ${cfgSql("sol_em_max_neg")}`, [userId, ek, e[2]])).rows;
}
/* Para la pantalla: los candidatos de un tipo. En Auto hace falta el punto (sin él, ninguno: la pantalla lo pide primero). */
export async function candidatosEm(userId: string | null, ek: string, punto?: PuntoEm | null): Promise<CandEm[]> { return userId && rubroEm(ek) ? candEm(db(), userId, ek, punto) : []; }

/* Cuántas urgencias de ese rubro (Hogar o Auto) pidió la persona en el último día, contando cada «mandar otra vez» (form.re guarda cuándo se reenvió).
   El tope (sol_em_dia) vale igual para los dos rubros, cada uno con su cuenta. */
async function urgenciasHoy(c: Q, userId: string, rubro: RubroEm): Promise<number> {
  return (await c.query<{ n: number }>(
    `select coalesce(sum((r.created_at > now() - interval '1 day')::int
              + (select count(*) from jsonb_array_elements_text(case when jsonb_typeof(r.form->'re') = 'array' then r.form->'re' else '[]'::jsonb end) x where x::timestamptz > now() - interval '1 day')), 0)::int as n
       from service_requests r where r.user_id = $1 and r.mode = 'em' and r.rubro = $2 and r.updated_at > now() - interval '1 day'`, [userId, rubro])).rows[0]!.n;
}
const topeDia = (n: number, rubro: RubroEm) => rubro === "auto"
  ? no(`Llegaste a ${n} urgencias de auto hoy. Si es grave, llama al 911 o a un negocio directo.`, `You reached ${n} roadside requests today. If it is serious, call 911 or a business directly.`)
  : no(`Llegaste a ${n} urgencias del hogar hoy. Si es grave, llama al 911 o a un negocio directo.`, `You reached ${n} home emergency requests today. If it is serious, call 911 or a business directly.`);
const NADIE_HOGAR = no("Nadie 24/7 llega hasta tu casa para esto. Llama a uno directo.", "No 24/7 business reaches your home for this. Call one directly.");

export type EmIn = { ek: string; nota?: string; acceso?: string; cuando: string; fotos?: string[]; clave: string;
  /* Auto: dónde está el carro (mapa o dirección, con referencia corta), el vehículo (uno suyo; si no llega, el de siempre) y el destino del remolque. */
  lugar?: EntradaLugar | null; veh?: string | null; dest?: string | null };
export async function pedirEm(userId: string, f: EmIn): Promise<Res<{ numero: string }>> {
  const rubro = rubroEm(f?.ek);
  if (!UUID.test(String(f?.clave)) || !rubro) return no("Elige qué pasa.", "Pick what is going on.");
  const tipo = MOTOR_EM[rubro].tipos[f.ek]!;
  const nota = String(f.nota ?? "").trim().replace(/\s+/g, " ").slice(0, 300), acceso = rubro === "hogar" ? String(f.acceso ?? "").trim().slice(0, 80) : "";
  const dest = rubro === "auto" ? String(f.dest ?? "").trim().replace(/\s+/g, " ").slice(0, 120) : "";
  if (TEL.test(nota) || TEL.test(acceso) || TEL.test(dest)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const fotos = Array.isArray(f.fotos) ? [...new Set(f.fotos.map(String).filter((x) => UUID.test(x)))] : [];
  if (fotos.length > 3) return no("Hasta 3 fotos.", "Up to 3 photos.");
  const entrada = rubro === "auto" ? entradaLugar(f.lugar) : null;
  if (rubro === "auto" && !entrada) return no("Dinos dónde está tu carro.", "Tell us where your car is.");
  let numero = "", L: CandEm[] = [];
  const r = await tx(async (c): Promise<Res<{ numero: string }>> => {
    // Un candado por persona: dos toques seguidos no crean dos urgencias (se libera al terminar la transacción).
    await c.query(`select pg_advisory_xact_lock(hashtext('em:' || $1::text))`, [userId]);
    const ya = (await c.query<{ number: string }>(`select number from service_requests where user_id = $1 and form->>'clave' = $2`, [userId, f.clave])).rows[0];
    if (ya) return { ok: true, numero: ya.number };
    // Una emergencia abierta a la vez por rubro (Hogar y Auto cuentan aparte): si ya hay una de ese rubro buscando, se abre esa.
    const abierta = (await c.query<{ number: string }>(`select number from service_requests where user_id = $1 and mode = 'em' and rubro = $2 and status = 'sent' and respond_by > now()`, [userId, rubro])).rows[0];
    if (abierta) return { ok: true, numero: abierta.number };
    // El tope por persona y día vale para los dos rubros (MOTOR_EM), contando los reenvíos.
    const tope = await valor("sol_em_dia");
    if ((await urgenciasHoy(c, userId, rubro)) >= tope) return topeDia(tope, rubro);
    if (rubro === "auto") {
      const l = await lugarDe(c, userId, entrada!);
      if (!l.ok) return l;
      const v = (await c.query<{ id: string; t: string; mi: number | null }>(
        `select id::text, year || ' ' || make || ' ' || model as t, mileage as mi from user_vehicles where user_id = $1 and removed_at is null and ($2::uuid is null or id = $2::uuid)
          order by is_default desc, created_at desc limit 1`, [userId, f.veh && UUID.test(String(f.veh)) ? f.veh : null])).rows[0] ?? null;
      if (f.veh && !v) return no("Ese vehículo no está en tu cuenta.", "That vehicle is not in your account.");
      L = await candEm(c, userId, f.ek, l.lugar);
      if (!L.length) return NADIE_AUTO;
      numero = `E-${(await c.query<{ n: string }>(`select nextval('service_request_seq')::text as n`)).rows[0]!.n}`;
      // El lugar va en las columnas de la solicitud (el borrado de cuenta las anula), nunca dentro de form.
      // El destino del remolque también es dato personal: va en su columna (tow_dest), no en form.
      const form = { clave: f.clave, svc: { es: tipo[0], en: tipo[1] }, k: "grua", ek: f.ek, nota, cuando: "now", veh: v ? { t: v.t, mi: v.mi } : null };
      const id = (await c.query<{ id: string }>(
        `insert into service_requests (number, mode, user_id, city_id, category_id, rubro, vehicle_id, form, respond_by, address_text, address_ref, address_geom, tow_dest)
         values ($1, 'em', $2, $3, 'NEG-AUTO', 'auto', $4::uuid, $5::jsonb, now() + make_interval(mins => ${cfgSql("sol_em_min")}), $6, $7, st_setsrid(st_point($8::float8, $9::float8), 4326)::geography, nullif($10, '')) returning id::text`,
        [numero, userId, l.lugar.ciudad, v?.id ?? null, JSON.stringify(form), l.lugar.texto, l.lugar.ref, l.lugar.lng, l.lugar.lat, dest])).rows[0]!.id;
      let k = 0;
      for (const x of L) await c.query(`insert into request_targets (request_id, business_id, item_id, sort) values ($1::bigint, $2, $3::bigint, $4)`, [id, x.id, x.item, k++]);
      if (fotos.length) {
        const ok = await c.query(`update media set owner_kind = 'request', owner_id = $1, sort = array_position($3::uuid[], id) where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [id, userId, fotos]);
        if (ok.rowCount !== fotos.length) { await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
      }
      return { ok: true, numero };
    }
    const casa = (await c.query<{ id: string; dir: string; tenure: string; city: string | null }>(
      `select h.id::text, concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip) as dir, h.tenure, a.city_id as city from user_homes h join user_addresses a on a.id = h.address_id
        where h.user_id = $1 and h.removed_at is null and a.removed_at is null order by h.is_default desc, h.created_at desc limit 1`, [userId])).rows[0];
    if (!casa) return no("Agrega tu casa.", "Add your home.");
    L = await candEm(c, userId, f.ek);
    if (!L.length) return NADIE_HOGAR;
    const city = casa.city ?? (await c.query<{ c: string }>(`select city_id as c from businesses where id = $1`, [L[0]!.id])).rows[0]!.c;
    numero = `E-${(await c.query<{ n: string }>(`select nextval('service_request_seq')::text as n`)).rows[0]!.n}`;
    const form = { clave: f.clave, svc: { es: tipo[0], en: tipo[1] }, k: "emer", ek: f.ek, nota, acceso: acceso || null, cuando: f.cuando === "3h" ? "3h" : "now", casa: { dir: casa.dir, tenure: casa.tenure } };
    const id = (await c.query<{ id: string }>(
      `insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, respond_by) values ($1, 'em', $2, $3, 'NEG-HOGAR', 'hogar', $4::uuid, $5::jsonb, now() + make_interval(mins => ${cfgSql("sol_em_min")})) returning id::text`,
      [numero, userId, city, casa.id, JSON.stringify(form)])).rows[0]!.id;
    let k = 0;
    for (const x of L) await c.query(`insert into request_targets (request_id, business_id, item_id, sort) values ($1::bigint, $2, $3::bigint, $4)`, [id, x.id, x.item, k++]);
    if (fotos.length) {
      const ok = await c.query(`update media set owner_kind = 'request', owner_id = $1, sort = array_position($3::uuid[], id) where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [id, userId, fotos]);
      if (ok.rowCount !== fotos.length) { await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
    }
    return { ok: true, numero };
  });
  // El aviso al negocio dice el tipo y las millas, nunca el lugar.
  if (r.ok && numero) for (const x of L) await (await import("./avisos")).avisarNegocio(x.id, "biz_em", { que: { es: tipo[0], en: tipo[1] }, mi: x.millas != null ? String(x.millas) : "—" }, { href: `/panel/${x.id}/hoy?det=sol:${numero}`, ref: ["request", numero] });
  return r;
}

/* El negocio acepta: gana el primero, y solo si sigue activo, Pro y con 24/7 y su aviso de esta ronda sigue vivo. Se crea la visita (confirmada, «va en camino») con el precio de su
   servicio; sin depósito ni pasarela: se paga al negocio al terminar. En Auto el lugar se copia de la solicitud a la cita en la misma transacción. */
export async function aceptarEm(negocio: string, numero: string, actorId: string, entorno: string, alGuardar?: AlGuardar<{ ok: true; cita: string }>): Promise<Res<{ cita: string }>> {
  if (!/^E-\d{1,10}$/.test(numero)) return no("Esa emergencia no existe.", "That emergency does not exist.");
  await vencerEmergencias();
  let aviso: { uid: string; negocio: string; eta: number; otros: string[] } | null = null;
  const r = await txAuditada(alGuardar, async (c): Promise<Res<{ cita: string }>> => {
    const t = (await c.query<{ rid: string; tid: string; item: string; st: string }>(
      `select r.id::text as rid, t.id::text as tid, t.item_id::text as item, t.status as st from request_targets t join service_requests r on r.id = t.request_id where t.business_id = $1 and r.number = $2 and r.mode = 'em'`, [negocio, numero])).rows[0];
    if (!t) return no("Esa emergencia no existe.", "That emergency does not exist.");
    const gana = (await c.query<{ uid: string; home: string | null; veh: string | null; form: Record<string, unknown>; city: string; rubro: RubroEm }>(
      `update service_requests set accepted_business_id = $2, accepted_at = now(), status = 'taken', updated_at = now()
        where id = $1::bigint and accepted_business_id is null and status = 'sent' and respond_by > now()
          and exists (select 1 from request_targets t where t.request_id = $1::bigint and t.business_id = $2 and t.status = 'sent')
          and exists (select 1 from businesses b join trade_settings ts on ts.business_id = b.id left join business_stats_cache st on st.business_id = b.id
                       where b.id = $2 and b.status = 'active' and ts.h24 and coalesce(st.plan, 'free') = 'pro')
        returning user_id::text as uid, home_id::text as home, vehicle_id::text as veh, form, city_id as city, rubro`, [t.rid, negocio])).rows[0];
    if (!gana) {
      const x = (await c.query<{ st: string; acc: string | null; puede: boolean; abierta: boolean; vivo: boolean }>(
        `select r.status as st, r.accepted_business_id as acc, r.status = 'sent' and r.respond_by > now() as abierta,
                exists (select 1 from request_targets t where t.request_id = r.id and t.business_id = $2 and t.status = 'sent') as vivo,
                exists (select 1 from businesses b join trade_settings ts on ts.business_id = b.id left join business_stats_cache st on st.business_id = b.id
                         where b.id = $2 and b.status = 'active' and ts.h24 and coalesce(st.plan, 'free') = 'pro') as puede
           from service_requests r where r.id = $1::bigint`, [t.rid, negocio])).rows[0]!;
      if (x.acc) return no("Ya la tomó otro negocio.", "Another business already took it.");
      if (!x.puede) return no("Para tomar urgencias necesitas el plan Pro con 24/7 encendido.", "To take emergencies you need the Pro plan with 24/7 on.");
      if (x.abierta && !x.vivo) return no("Esta urgencia ya no está disponible para tu negocio.", "This emergency is no longer available to your business.");
      const m = await valor("sol_em_min");
      return no(`Pasaron los ${m} minutos: la emergencia se cerró.`, `The ${m} minutes passed: the emergency closed.`);
    }
    await c.query(`update request_targets set status = case when business_id = $2 then 'taken' else 'lost' end, answered_at = case when business_id = $2 then now() else answered_at end, answered_by = case when business_id = $2 then $3::uuid else answered_by end where request_id = $1::bigint`, [t.rid, negocio, actorId]);
    const it = (await c.query<{ name: Bi; cents: number; eta: number; mem: string | null; tz: string; m: number }>(
      `select i.name, i.price_cents as cents, coalesce(ts.emergency_eta_min, 60) as eta,
              (select id::text from business_members where business_id = $2 and user_id = $3 and status = 'active' limit 1) as mem, ci.timezone as tz,
              (extract(hour from now() at time zone ci.timezone) * 60 + extract(minute from now() at time zone ci.timezone))::int as m
         from items i join businesses b on b.id = i.business_id join cities ci on ci.id = b.city_id left join trade_settings ts on ts.business_id = b.id where i.id = $1::bigint`, [t.item, negocio, actorId])).rows[0]!;
    const mem = it.mem ?? (await c.query<{ id: string }>(`select id::text from business_members where business_id = $1 and kind = 'owner' and status = 'active' limit 1`, [negocio])).rows[0]?.id ?? null;
    const cita = `C-${(await c.query<{ n: string }>(`select nextval('operations_appt_seq')::text as n`)).rows[0]!.n}`;
    let det: Record<string, unknown>;
    if (gana.rubro === "auto") {
      const f = gana.form as { ek: string; nota: string };
      const veh = gana.veh ? (await c.query<{ id: string; t: string; size: string; mi: number | null }>(
        `select id::text, year || ' ' || make || ' ' || model as t, size, mileage as mi from user_vehicles where id = $1::uuid`, [gana.veh])).rows[0] ?? null : null;
      det = { rubro: "auto", svc: it.name, svcId: t.item, k: "grua", w: "dom", dom: true, sel: {}, opts: [], adds: [], sms: true, emer: { num: numero, ek: f.ek, eta: it.eta },
        ...(veh ? { veh: { id: veh.id, t: veh.t, size: veh.size, mi: veh.mi } } : {}), win: Math.min(1439, it.m + it.eta) };
    } else {
      const f = gana.form as { ek: string; nota: string; acceso: string | null; casa: { dir: string; tenure: string } };
      det = { rubro: "hogar", svc: it.name, svcId: t.item, k: "emer", sel: {}, opts: [], adds: [], sms: true, emer: { num: numero, ek: f.ek, eta: it.eta },
        casa: { id: gana.home, dir: f.casa.dir, tenure: f.casa.tenure }, win: Math.min(1439, it.m + it.eta), area: null, acceso: f.acceso ? "llave" : "casa", accesoNota: f.acceso, landlord: f.casa.tenure === "inq" ? true : null };
    }
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, buffer_min, customer_note, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
       values ($1, 'appointment', $2, $3, $4, $5, 'confirmed', 'road', now(), 120, 0, nullif($6, ''), $7::jsonb, $8, $8, 0, 'local', now(), now(), gen_random_uuid(), $9) returning id::text`,
      [cita, gana.city, negocio, gana.uid, mem, String(gana.form.nota ?? ""), JSON.stringify(det), it.cents, entorno !== "produccion"])).rows[0]!.id;
    // Auto: el lugar del carro y el destino del remolque pasan de la solicitud a la cita en sus columnas (la misma transacción; nunca dentro de details).
    if (gana.rubro === "auto") await c.query(`update operations o set address_text = r.address_text, address_ref = r.address_ref, address_geom = r.address_geom, tow_dest = r.tow_dest from service_requests r where o.id = $1::bigint and r.id = $2::bigint`, [op, t.rid]);
    await c.query(`update service_requests set operation_id = $2::bigint where id = $1::bigint`, [t.rid, op]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'sent', 'user', $2, $3::jsonb), ($1::bigint, 'accepted', 'member', $4, $5::jsonb), ($1::bigint, 'on_the_way', 'member', $4, null)`,
      [op, gana.uid, JSON.stringify({ es: `Emergencia ${numero}`, en: `Emergency ${numero}` }), actorId, JSON.stringify({ es: "Tomó la emergencia", en: "Took the emergency" })]);
    const otros = (await c.query<{ b: string }>(`select business_id as b from request_targets where request_id = $1::bigint and status = 'lost'`, [t.rid])).rows.map((x) => x.b);
    const nb = (await c.query<{ n: string }>(`select name as n from businesses where id = $1`, [negocio])).rows[0]!.n;
    aviso = { uid: gana.uid, negocio: nb, eta: it.eta, otros };
    return { ok: true, cita };
  });
  if (r.ok && aviso) {
    const a = aviso as { uid: string; negocio: string; eta: number; otros: string[] }, av = await import("./avisos");
    await av.avisar(a.uid, "em_ok", { negocio: a.negocio, eta: String(a.eta) }, { href: `/cita/${r.cita}`, ref: ["appointment", r.cita] });
    for (const b of a.otros) await av.avisarNegocio(b, "em_tomada", { num: numero }, { ref: ["request", numero] });
  }
  return r;
}

/* Nadie aceptó a tiempo: «nadie disponible» (no se cobró nada). */
export async function vencerEmergencias(f: { userId?: string } = {}) {
  const L = (await db().query<{ id: string; number: string; uid: string }>(
    `update service_requests set status = 'nobody', updated_at = now() where mode = 'em' and status = 'sent' and respond_by < now() ${f.userId ? "and user_id = $1" : ""}
     returning id::text, number, user_id::text as uid`, f.userId ? [f.userId] : [])).rows;
  for (const x of L) {
    await db().query(`update request_targets set status = 'expired' where request_id = $1::bigint and status = 'sent'`, [x.id]);
    await (await import("./avisos")).avisar(x.uid, "em_nadie", { num: x.number, min: String(await valor("sol_em_min")) }, { href: `/pre/${x.number}`, ref: ["request", x.number] });
  }
}

/* El panel: las emergencias abiertas que este negocio puede tomar (arriba en Hoy) y el detalle. Antes de aceptar: la zona aproximada y las millas
   (ZONA_PUNTO), nunca la dirección, el punto, la referencia, el acceso ni el destino. Después, solo para el que la tomó y mientras su cita siga
   confirmada, todo (Auto por lugarCita). La lista de Hoy solo llega a negocios activos, Pro y con 24/7 (la condición del despacho).
   La vista de solo lectura del equipo nunca recibe el lugar exacto, la referencia, la nota, el acceso ni el destino. */
export type EmFila = { numero: string; rubro: RubroEm; que: Bi; ek: string; casa: string; zona: { lat: number; lng: number } | null; lugar: LugarVista | null; millas: number | null; min: number;
  nota: string; acceso: string | null; dest: string | null; veh: string | null; fotos: string[]; salida: number; st: string; cita: string | null; quien: string };
/* La zona aproximada (~500 m, el redondeo de ZONA_PUNTO) del punto de la urgencia, escrita fija para que la consulta se pueda comprobar de antemano. */
const ZONA_PG = `case when p.g is null then null else round(st_y(p.g::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS} end as zona_lat,
   case when p.g is null then null else round(st_x(p.g::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS} end as zona_lng`;
/* Las millas que ve el negocio antes de confirmar se miden desde esa misma zona (su centro), no desde el punto exacto. */
const ZONA_PG_GEO = `st_setsrid(st_makepoint(round(st_x(p.g::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}, round(st_y(p.g::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}), 4326)::geography`;
export async function emergenciasPanel(negocio: string, numero?: string): Promise<EmFila[]> {
  await vencerEmergencias();
  const ro = soloLectura();
  const L = (await db().query<Omit<EmFila, "zona" | "lugar"> & { id: string; zona_lat: number | null; zona_lng: number | null }>(
    `select /* pantalla */ r.id::text, r.number as numero, r.rubro, r.form->'svc' as que, r.form->>'ek' as ek,
            case when x.ok and r.rubro = 'hogar' then coalesce(r.form#>>'{casa,dir}', '') else '' end as casa, greatest(0, ceil(extract(epoch from r.respond_by - now()) / 60))::int as min,
            case when $3::boolean then '' else coalesce(r.form->>'nota', '') end as nota, case when x.ok then r.form->>'acceso' end as acceso, case when x.ok then r.tow_dest end as dest,
            r.form#>>'{veh,t}' as veh, t.status as st, (select number from operations where id = r.operation_id) as cita,
            coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as quien, i.price_cents as salida,
            case when p.g is not null and b.geo is not null then round((ST_Distance(case when x.ok then p.g else ${ZONA_PG_GEO} end, b.geo) / 1609.344)::numeric, 1)::float end as millas, ${ZONA_PG},
            array(select m.url from media m where m.owner_kind = 'request' and m.owner_id = r.id::text and m.status = 'visible' order by m.sort) as fotos
       from request_targets t join service_requests r on r.id = t.request_id join businesses b on b.id = t.business_id join users u on u.id = r.user_id left join items i on i.id = t.item_id
       cross join lateral (select not $3::boolean and r.accepted_business_id = $1 and t.status = 'taken'
                             and exists (select 1 from operations o where o.id = r.operation_id and o.business_id = $1 and o.status = 'confirmed') as ok) x
       left join lateral (select coalesce(r.address_geom, (select a.geo from user_homes h join user_addresses a on a.id = h.address_id where h.id = r.home_id)) as g) p on true
      where t.business_id = $1 and r.mode = 'em' and ${numero ? "r.number = $2" : `t.status = 'sent' and r.status = 'sent' and $2::text is null and b.status = 'active'
          and exists (select 1 from trade_settings ts left join business_stats_cache st on st.business_id = ts.business_id where ts.business_id = b.id and ts.h24 and coalesce(st.plan, 'free') = 'pro')`} order by r.respond_by limit 10`, [negocio, numero ?? null, ro])).rows;
  const out: EmFila[] = [];
  for (const { id, zona_lat, zona_lng, ...x } of L) {
    const zona = zona_lat != null && zona_lng != null ? { lat: Number(zona_lat), lng: Number(zona_lng) } : null;
    // El detalle (una sola fila) de una urgencia de Auto: el lugar sale de lugarCita (exacto solo para el que la tomó y fuera de la vista del equipo).
    const lugar = x.rubro !== "auto" ? null : numero ? await lugarCita(db(), { negocio, solicitudId: id }) : zona ? { exacto: false as const, zona, millas: x.millas } : null;
    out.push({ ...x, casa: lugar?.exacto ? lugar.texto : x.casa, zona, lugar });
  }
  return out;
}
